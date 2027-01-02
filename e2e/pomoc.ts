import { expect, type Page } from '@playwright/test';

export async function wejdz(page: Page, adres = '/', login = 'tata', haslo = 'ogrod-test') {
  const bledy: string[] = [];
  page.on('pageerror', (e) => bledy.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) bledy.push(m.text()); });
  await page.goto(adres);
  await page.getByLabel('Login').fill(login);
  await page.getByLabel('Hasło').fill(haslo);
  await page.getByRole('button', { name: 'Wejdź' }).click();
  await expect(page.getByRole('navigation')).toBeVisible();
  return bledy;
}
export const osoba = (page: Page, id: string) => page.locator(`[data-p="${id}"]`);
export const karta = (page: Page) => page.getByRole('complementary', { name: 'Karta osoby' });
/** Karta wjeżdża przy otwarciu. Przed mierzeniem czekamy, aż stanie. */
export const kartaStoi = async (page: Page) => {
  await expect(karta(page)).toBeVisible();
  await karta(page).evaluate((k) => Promise.all(k.getAnimations().map((a) => a.finished)));
};
/** Kliknięcie w środek karty w drzewie, tak jak palcem. */
export async function stuknij(page: Page, id: string) {
  await page.waitForTimeout(500);
  const b = (await osoba(page, id).boundingBox())!;
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 3);
}
export const bezPrzewijania = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
