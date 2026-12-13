import { expect, test } from "@playwright/test";
import { loginAs } from "./helpers";

test.describe.configure({ mode: "serial" });

test("Instant Apply → cambio de etapa en el ATS → retirada", async ({ page }) => {
  // Candidate applies sharing only selected data.
  await loginAs(page, "Alejandro");
  await page.goto("/app/jobs");
  await page.getByRole("link", { name: "Senior Backend Engineer" }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Senior Backend Engineer");
  await page.getByRole("button", { name: "Instant Apply" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("¿Dispones de permiso de trabajo en España?").fill("Sí, permiso de trabajo en vigor.");
  await dialog.getByRole("checkbox", { name: /Confirmo que quiero enviar/ }).check();
  await dialog.getByRole("button", { name: "Confirmar candidatura" }).click();
  await expect(page).toHaveURL(/\/app\/applications\/[0-9a-f-]+\?recibo=1/);
  await expect(page.getByText("Candidatura enviada")).toBeVisible();
  const applicationUrl = page.url().replace("?recibo=1", "");

  // Recruiter moves the application on the board.
  await loginAs(page, "Marta");
  await page.goto("/company/jobs");
  await page.locator("li", { has: page.getByRole("heading", { name: "Senior Backend Engineer" }) }).getByRole("link", { name: "Ver candidatos" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Senior Backend Engineer");
  await page.getByLabel("Etapa de Alejandro Martínez").selectOption("INTERVIEW");
  const form = page.locator("form", { has: page.getByLabel("Etapa de Alejandro Martínez") });
  await form.getByRole("button", { name: "Mover" }).click();
  await expect(page.locator("section", { has: page.getByRole("heading", { name: /^Entrevista/ }) })).toContainText("Alejandro Martínez");

  // Candidate sees the change and withdraws.
  await loginAs(page, "Alejandro");
  await page.goto(applicationUrl);
  await expect(page.getByText("Entrevista").first()).toBeVisible();
  await page.getByRole("button", { name: "Retirar candidatura" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Retirar" }).click();
  await expect(page.getByText("Retirada").first()).toBeVisible();
});

test("una empresa con KYB pendiente no puede publicar hasta que la administración la aprueba", async ({ page }) => {
  await loginAs(page, "Óscar");
  await page.goto("/company/jobs");
  await page.getByRole("button", { name: "Publicar" }).first().click();
  await expect(page.getByRole("alert").first()).toContainText(/verificad/i);

  await loginAs(page, "Sofía");
  await page.goto("/admin/organizations");
  // Digital Systems is the only organization whose decision list offers APPROVE.
  const form = page.locator("form", { has: page.locator('select:has(option[value="APPROVE"])') });
  await expect(form).toHaveCount(1);
  await form.locator("select").selectOption("APPROVE");
  await form.getByRole("button", { name: "Registrar decisión" }).click();
  await expect(page.locator('select:has(option[value="APPROVE"])')).toHaveCount(0);

  await loginAs(page, "Óscar");
  await page.goto("/company/jobs");
  await page.getByRole("button", { name: "Publicar" }).first().click();
  await expect(page.getByText(/Publicada/).first()).toBeVisible();
});

test("el reintento de un anclaje fallido lo confirma una sola vez", async ({ page }) => {
  await loginAs(page, "Sofía");
  await page.goto("/admin/ledger");
  const failedRow = page.locator("tr", { hasText: "Fallida" }).first();
  await expect(failedRow).toBeVisible();
  await failedRow.getByRole("button", { name: "Reintentar" }).click();
  await expect(page.locator("tr", { hasText: "Fallida" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Reintentar" })).toHaveCount(0);
});
