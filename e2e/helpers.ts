import { expect, type Page } from "@playwright/test";

/** Uses the visibly-labelled DEMO role switch (never a production auth mechanism). */
export async function loginAs(page: Page, firstName: string) {
  await page.goto("/demo");
  await page.getByRole("button", { name: `Entrar como ${firstName}` }).click();
  await expect(page).not.toHaveURL(/\/demo(\?|$)/);
}

export async function hasHorizontalOverflow(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
}
