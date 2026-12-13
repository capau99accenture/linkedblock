import { expect, test } from "@playwright/test";

test("alta de candidato en 5 pasos hasta solicitar la verificación", async ({ page }) => {
  const ts = Date.now();
  await page.goto("/onboarding/candidate");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Nombre (ficticio)").fill("Carmen Demo");
  // Real-looking e-mail domains are refused; typed values are kept after the error.
  await page.getByLabel("Correo (ficticio)").fill(`carmen${ts}@gmail.com`);
  await page.getByRole("button", { name: "Crear cuenta y continuar" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Revisa los datos" })).toContainText(/ficticio/i);
  await expect(page.getByLabel("Nombre (ficticio)")).toHaveValue("Carmen Demo");

  await page.getByLabel("Correo (ficticio)").fill(`carmen${ts}@demo.test`);
  await page.getByRole("button", { name: "Crear cuenta y continuar" }).click();
  await expect(page).toHaveURL(/paso=2/);

  await page.getByRole("button", { name: "Simular comprobación de identidad" }).click();
  await expect(page).toHaveURL(/paso=3/);
  await page.getByRole("link", { name: "Continuar" }).click();
  await expect(page).toHaveURL(/paso=4/);

  await page.getByLabel("Empresa (si no está registrada)").fill("Estudio Ficticio");
  await page.getByLabel("Cargo").fill("Diseñadora de producto");
  await page.getByLabel("Fecha de inicio").fill("2019-01-07");
  await page.getByLabel("Trabajo aquí actualmente").check();
  await page.getByRole("button", { name: "Añadir y continuar" }).click();
  await expect(page).toHaveURL(/paso=5&claim=[0-9a-f-]+/);
  await expect(page.getByText("Diseñadora de producto")).toBeVisible();

  await page.getByRole("link", { name: /Elegir método/ }).click();
  await expect(page).toHaveURL(/\/app\/credentials\/[0-9a-f-]+$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Diseñadora de producto");
});

test("alta de empresa: queda pendiente de verificación (KYB)", async ({ page }) => {
  const ts = Date.now();
  await page.goto("/onboarding/company");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Nombre (ficticio)").fill("Teresa Demo");
  await page.getByLabel("Correo corporativo (ficticio)").fill(`teresa@estudio${ts}.example`);
  await page.getByRole("button", { name: "Crear cuenta y continuar" }).click();
  await expect(page).toHaveURL(/paso=2/);

  await page.getByLabel("Razón social").fill(`Estudio ${ts}`);
  await page.getByLabel("Identificador registral (ficticio)").fill(`DEMO-${ts}`);
  await page.getByLabel("Dominio corporativo").fill(`estudio${ts}.example`);
  await page.getByRole("button", { name: "Enviar a verificación" }).click();
  await expect(page).toHaveURL(/paso=3/);
  await expect(page.getByText(/Mientras la verificación esté pendiente/)).toBeVisible();
});
