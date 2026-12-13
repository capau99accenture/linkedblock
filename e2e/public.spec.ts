import { expect, test } from "@playwright/test";
import { loginAs } from "./helpers";

test("la portada y los precios muestran avisos DEMO visibles", async ({ page }) => {
  await page.goto("/");
  const banner = page.getByRole("region", { name: "Aviso de demostración" });
  await expect(banner).toBeVisible();
  await expect(banner).toContainText(/ficticios/i);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.goto("/pricing");
  await expect(banner).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Gratis para candidatos");
});

test("enlace de verificación vigente frente a caducado", async ({ page }) => {
  await page.goto("/verify/demo-alejandro-enlace-vigente-0001");
  await expect(page.getByText("Válida en este momento").first()).toBeVisible();
  await expect(page.getByText(/SIMULAD/i).first()).toBeVisible();
  await page.goto("/verify/demo-alejandro-enlace-caducado-0001");
  await expect(page.getByRole("heading", { name: "Enlace caducado" })).toBeVisible();
  await expect(page.getByText("NovaTech Solutions")).toHaveCount(0);
});

test("navegación por teclado: «Saltar al contenido» y selector de rol", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle"); // interact with the hydrated page
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Saltar al contenido" });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  // The next Tab lands inside the main content, past the banner and header navigation.
  await page.keyboard.press("Tab");
  expect(await page.evaluate(() => Boolean(document.activeElement?.closest("#contenido")))).toBe(true);

  await page.goto("/demo");
  await page.getByRole("button", { name: "Entrar como Alejandro" }).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole("heading", { name: /Hola, Alejandro/ })).toBeVisible();

  // Tab reaches the main navigation links with a visible focus target.
  await page.locator("body").press("Tab");
  for (let i = 0; i < 25; i++) {
    const name = await page.evaluate(() => document.activeElement?.textContent?.trim() ?? "");
    if (/^Ofertas/.test(name)) break;
    await page.keyboard.press("Tab");
  }
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Ofertas");
});

test("los roles ven solo su área", async ({ page }) => {
  await loginAs(page, "Nuria");
  await page.goto("/admin");
  await expect(page.getByText("Acceso denegado")).toBeVisible();
  await page.goto("/admin/reviews");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("revisiones asignadas");
  // The evidence storage reference is never rendered.
  await expect(page.locator("body")).not.toContainText("mock-object-store");
});
