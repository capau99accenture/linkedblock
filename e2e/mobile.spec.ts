import { expect, test } from "@playwright/test";
import { hasHorizontalOverflow, loginAs } from "./helpers";

test("navegación móvil con el menú lateral y sin desbordamiento horizontal", async ({ page }) => {
  await page.goto("/");
  expect(await hasHorizontalOverflow(page)).toBe(false);

  await loginAs(page, "Alejandro");
  expect(await hasHorizontalOverflow(page)).toBe(false);
  await page.getByRole("button", { name: "Abrir menú de navegación" }).click();
  const menu = page.getByRole("dialog");
  await expect(menu).toBeVisible();
  await menu.getByRole("link", { name: /Ofertas/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Ofertas");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(await hasHorizontalOverflow(page)).toBe(false);

  await page.getByRole("link", { name: "Senior Backend Engineer" }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Senior Backend Engineer");
  expect(await hasHorizontalOverflow(page)).toBe(false);

  await page.getByRole("button", { name: "Instant Apply" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
