import { expect, test } from '@playwright/test';
import { karta, wejdz } from './pomoc.ts';

const krok = (p: import('@playwright/test').Page) => p.evaluate(() => (history.state as { krok?: number } | null)?.krok ?? 0);

test('jedno kliknięcie zamyka kartę, choć obejrzano kilku krewnych', async ({ page }, t) => {
  const telefon = t.project.name === 'telefon';
  await wejdz(page, '/#/drzewo/and');
  await page.getByTestId('mini').getByRole('button', { name: 'Otwórz' }).click();
  await karta(page).getByRole('button', { name: /Zygmunt Maliszewski ?ojciec/ }).click();
  await karta(page).getByRole('button', { name: /Irena Kalinowska ?żona/ }).click();
  await expect(karta(page).getByRole('heading', { level: 1 })).toHaveText('Irena Kalinowska');
  await karta(page).getByRole('button', { name: telefon ? 'Wróć' : 'Zamknij kartę', exact: true }).click();
  await expect(karta(page)).toBeHidden();
  // Na komputerze drzewo cały czas stało obok karty, więc zostaje na osobie, którą pokazywało.
  await expect(page.getByTestId('mini')).toContainText(telefon ? 'Andrzej' : 'Irena');
});
test('po zamknięciu karty znalezionej osoby drzewo stoi na niej', async ({ page }) => {
  await wejdz(page, '/#/drzewo/and');
  await page.getByPlaceholder('Szukaj osoby').fill('Helena');
  await page.locator('.hits').getByRole('button', { name: /Helena Wrona/ }).click();
  await expect(karta(page)).toBeVisible();
  await page.goBack();
  await expect(karta(page)).toBeHidden();
  await expect(page.getByTestId('mini')).toContainText('Helena');
});
test('domek wraca do drzewa z każdego ekranu i czyści drogę', async ({ page }, t) => {
  const bledy = await wejdz(page, '/#/drzewo/and');
  const dom = () => page.getByRole('button', { name: 'Wróć do drzewa' });
  const wDrzewie = async () => {
    await expect(page.getByTestId('mini')).toContainText('Andrzej');
    await expect(karta(page)).toBeHidden();
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect.poll(() => krok(page)).toBe(0);
  };
  const menu = (n: string) => page.getByRole('navigation').getByRole('button', { name: n }).click();

  await expect(dom()).toHaveCount(0);
  await page.getByTestId('mini').getByRole('button', { name: 'Otwórz' }).click();
  if (t.project.name === 'telefon') {
    await karta(page).getByRole('button', { name: /Zygmunt Maliszewski ?ojciec/ }).click();
    await dom().click();
  } else await menu('Krzaczek');
  await wDrzewie();
  await menu('Ustawienia');
  await dom().click();
  await wDrzewie();
  await menu('Dokumenty');
  await dom().click();
  await wDrzewie();
  await menu('Dokumenty');
  await page.getByRole('button', { name: /Śluby/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Śluby');
  await dom().click();
  await wDrzewie();
  await menu('Dokumenty');
  await page.getByRole('button', { name: /Śluby/ }).click();
  await page.getByRole('button', { name: /Ślub Zygmunta i Ireny/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Wróć do drzewa' }).click();
  await wDrzewie();
  await menu('Dokumenty');
  await menu('Drzewo');
  await wDrzewie();
  expect(bledy).toEqual([]);
});
test('domek działa też po wejściu prosto z linku', async ({ page }) => {
  await wejdz(page, '/#/dokumenty/l:Śluby/skan/m1');
  await page.getByRole('dialog').getByRole('button', { name: 'Wróć do drzewa' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByTestId('mini')).toBeVisible();
});
