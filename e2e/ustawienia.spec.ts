import { expect, test } from '@playwright/test';
import { bezPrzewijania, osoba, wejdz } from './pomoc.ts';

test('wielkość tekstu zmienia się od razu i zostaje', async ({ page }) => {
  const bledy = await wejdz(page);
  const litera = () => page.getByRole('navigation').getByRole('button').first().evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  const srednia = await litera();
  await page.getByRole('button', { name: 'Ustawienia' }).click();
  await expect(page.getByRole('button', { name: 'Średni' })).toHaveAttribute('aria-pressed', 'true');
  for (const t of ['Największy', 'Mały', 'Duży']) {
    await page.getByRole('button', { name: t, exact: true }).click();
    await bezPrzewijania(page);
    const wystaje = await page.evaluate(() => [...document.querySelectorAll('.nav button,.tabs button')].filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent));
    expect(wystaje, t).toEqual([]);
  }
  expect(await litera()).toBeGreaterThan(srednia);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Duży', exact: true })).toHaveAttribute('aria-pressed', 'true');
  expect(await litera()).toBeGreaterThan(srednia);
  await expect(page.getByText('tata')).toBeVisible();
  await expect(page.getByText('Domownik')).toBeVisible();
  expect(bledy).toEqual([]);
});
test('paski zostawiają drzewu większość telefonu', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await wejdz(page);
  const [g, m] = await page.evaluate(() => ['.gora', '.mini'].map((s) => document.querySelector(s)!.getBoundingClientRect()));
  expect((m!.top - g!.bottom) / 664).toBeGreaterThan(0.64);
});
test('oddalenie pokazuje pradziadków i rodzeństwo rodziców, wybór osoby wraca do bliska', async ({ page }) => {
  await wejdz(page, '/#/drzewo/mic');
  await expect(osoba(page, 'and')).toHaveCount(1);
  await expect(osoba(page, 'ewa')).toHaveCount(0);
  await page.getByRole('button', { name: 'Pokaż całość' }).click();
  for (const id of ['ewa', 'ant', 'hel']) await expect(osoba(page, id)).toBeInViewport({ ratio: 0.99 });
  await osoba(page, 'and').focus();
  await page.keyboard.press('Enter');
  await expect(osoba(page, 'wan')).toHaveCount(0);
  await page.waitForTimeout(500);
  await page.mouse.move(200, 350);
  await page.mouse.wheel(0, 400);
  await expect(osoba(page, 'wan')).toHaveCount(1);
});
test('lupa w polach szukania', async ({ page }) => {
  await wejdz(page);
  await expect(page.locator('.lupa svg')).toBeVisible();
  await page.getByRole('button', { name: 'Dokumenty' }).click();
  await expect(page.locator('.lupa svg')).toBeVisible();
});
