import { expect, test } from "@playwright/test";
import { loginAs } from "./helpers";

test("API: sesión, CSRF y enlaces caducados", async ({ page, request }) => {
  const body = { employerLabel: "Empresa Ficticia", role: "Developer", startDate: "2018-01-01", endDate: "2019-01-01" };
  const anon = await request.post("/api/claims", { data: body, headers: { "x-requested-with": "proofcareer" } });
  expect(anon.status()).toBe(401);

  await loginAs(page, "Pablo");
  const noCsrf = await page.request.post("/api/claims", { data: body });
  expect(noCsrf.status()).toBe(403);
  const foreignOrigin = await page.request.post("/api/claims", { data: body, headers: { origin: "https://evil.example" } });
  expect(foreignOrigin.status()).toBe(403);
  const ok = await page.request.post("/api/claims", { data: body, headers: { "x-requested-with": "proofcareer" } });
  expect(ok.status()).toBe(201);
  const invalid = await page.request.post("/api/claims", { data: { role: "x" }, headers: { "x-requested-with": "proofcareer" } });
  expect(invalid.status()).toBe(422);

  expect((await request.get("/api/verify/demo-alejandro-enlace-caducado-0001")).status()).toBe(410);
  expect((await request.get("/api/verify/token-inexistente-0000000000")).status()).toBe(404);
  const valid = await request.get("/api/verify/demo-alejandro-enlace-vigente-0001");
  expect(valid.status()).toBe(200);
  expect(valid.headers()["cache-control"]).toContain("no-store");
  const json = JSON.stringify(await valid.json());
  expect(json).not.toContain("nonce");
  expect(json).not.toContain("mock-object-store");
});

test("un reclutador no ve el tablero ni los datos de otra empresa", async ({ page }) => {
  await loginAs(page, "Marta");
  await page.goto("/company/jobs");
  await page.locator("li", { has: page.getByRole("heading", { name: "Senior Backend Engineer" }) }).getByRole("link", { name: "Ver candidatos" }).click();
  await page.waitForURL(/\/applicants$/);
  const novatechBoard = page.url();
  expect(novatechBoard).toMatch(/\/company\/jobs\/[0-9a-f-]+\/applicants/);
  const jobId = novatechBoard.split("/jobs/")[1]!.split("/")[0]!;

  await loginAs(page, "Irene");
  await page.goto(novatechBoard);
  await expect(page.getByText(/No encontrado/).first()).toBeVisible();
  await expect(page.locator("body")).not.toContainText("Lucía Torres");
  expect((await page.request.get(`/api/jobs/${jobId}/applications`)).status()).toBe(404);

  // The owning tenant gets the snapshots only.
  await loginAs(page, "Marta");
  const own = await page.request.get(`/api/jobs/${jobId}/applications`);
  expect(own.status()).toBe(200);
  const text = await own.text();
  expect(text).toContain("Lucía Torres");
  expect(text).not.toContain("mock-object-store");
  expect(text).not.toContain("lucia.torres@demo.test");

  // Recruiters are not credential issuers.
  await page.goto("/company/credentials");
  await expect(page.getByText("Acceso denegado")).toBeVisible();
});
