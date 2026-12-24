import { expect, test } from '@playwright/test';
import { bezPrzewijania, karta, wejdz } from './pomoc.ts';

test('foldery, szukanie, zakładki', async ({ page }) => {
  const bledy = await wejdz(page);
  await page.getByRole('button', { name: 'Dokumenty' }).click();
  await expect(page.getByRole('button', { name: /Śluby/ })).toContainText('4');
  await expect(page.getByRole('button', { name: /^\D*4\D*Zygmunt Maliszewski/ })).toBeVisible();
  const pole = page.getByPlaceholder('Szukaj w dokumentach');
  await pole.pressSequentially('irena kalinowska');
  await expect(pole).toBeFocused();
  await expect(page.getByTestId('skan')).toHaveCount(2);
  await pole.fill('wojsk');
  await expect(page.getByTestId('skan')).toHaveCount(1);
  await pole.fill('dokument 1927');
  await expect(page.getByTestId('skan')).toHaveCount(1);
  await pole.fill('qqq');
  await expect(page.getByText('Nic nie pasuje.')).toBeVisible();
  await pole.fill('');
  await page.getByRole('group', { name: 'Rodzaj' }).getByRole('button', { name: 'Dokumenty' }).click();
  await expect(page.getByTestId('skan')).toHaveCount(2);
  await bezPrzewijania(page);
  expect(bledy).toEqual([]);
});
test('folder szuka tylko w sobie, wstecz wraca', async ({ page }) => {
  await wejdz(page, '/#/dokumenty');
  await page.getByRole('button', { name: /Śluby/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Śluby');
  await expect(page.getByTestId('skan')).toHaveCount(4);
  await page.getByPlaceholder('Szukaj w tym folderze').fill('andrzej');
  await expect(page.getByTestId('skan')).toHaveCount(2);
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dokumenty');
  await expect(page.getByPlaceholder('Szukaj w dokumentach')).toHaveValue('');
});
test('podgląd: imiona na twarzach, osoba, pdf, brak opisu', async ({ page }) => {
  await wejdz(page, '/#/dokumenty/l:Śluby');
  await page.getByRole('button', { name: /Ślub Zygmunta i Ireny/ }).click();
  const okno = page.getByRole('dialog');
  await expect(okno.locator('.ramka')).toHaveText(['Zygmunt', 'Irena']);
  await okno.getByRole('button', { name: /Irena Kalinowska/ }).click();
  await expect(karta(page).getByRole('heading', { level: 1 })).toHaveText('Irena Kalinowska');
  await page.goto('/#/dokumenty/-/skan/m3');
  await expect(okno.getByRole('link', { name: 'Otwórz dokument' })).toHaveAttribute('href', '/api/plik/m3/oryginal');
  await page.goto('/#/dokumenty/-/skan/m8');
  await expect(okno.getByRole('heading')).toHaveText('Bez opisu');
  await page.keyboard.press('Escape');
  await expect(okno).toBeHidden();
});
test('zgubiony plik ma podpis zamiast dziury', async ({ page }) => {
  await wejdz(page, '/#/dokumenty');
  await page.getByPlaceholder('Szukaj w dokumentach').fill('bez pliku');
  await expect(page.getByTestId('skan')).toContainText('Nie ma pliku');
  await page.getByTestId('skan').click();
  await expect(page.getByRole('dialog')).toContainText('Nie ma pliku');
});
test('miniatury ładują się dopiero przy przewijaniu', async ({ page }) => {
  let ile = 0;
  page.on('request', (r) => { if (r.url().includes('/api/plik/')) ile++; });
  await wejdz(page, '/#/dokumenty/l:Album');
  await expect(page.getByTestId('skan').first()).toBeVisible();
  await page.waitForTimeout(400);
  expect(ile).toBeGreaterThan(0);
  expect(ile).toBeLessThanOrEqual(60);
  await page.getByRole('button', { name: /Pokaż kolejne/ }).click();
  await expect(page.getByTestId('skan')).toHaveCount(90);
});
test('wylogowanie', async ({ page }) => {
  await wejdz(page, '/#/ustawienia');
  await page.getByRole('button', { name: 'Wyloguj' }).click();
  await expect(page.getByLabel('Login')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Login')).toBeVisible();
});
test('chwilowy błąd to nie „Nie ma pliku”', async ({ page }) => {
  let awaria = true;
  await page.route('**/api/plik/**', (r) => (awaria ? r.fulfill({ status: 503, json: { blad: 'x' } }) : r.continue()));
  await wejdz(page, '/#/dokumenty/l:Śluby');
  await expect(page.getByText('Nie udało się wczytać').first()).toBeVisible();
  await expect(page.getByText('Nie ma pliku')).toHaveCount(0);
  awaria = false;
  await page.getByTestId('skan').first().click();
  await expect(page.getByRole('dialog').locator('.photo img')).toBeVisible();
});
test('nieudane wylogowanie mówi o tym wprost', async ({ page }) => {
  await wejdz(page, '/#/ustawienia');
  await page.route('**/api/wylogowanie', (r) => r.abort());
  await page.getByRole('button', { name: 'Wyloguj' }).click();
  await expect(page.getByRole('alert').filter({ hasText: /./ })).toContainText('Nie udało się wylogować');
  await expect(page.getByRole('heading', { name: 'Ustawienia', level: 1 })).toBeVisible();
});
