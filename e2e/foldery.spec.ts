import { expect, test as baza, type Page } from '@playwright/test';
import { bezPrzewijania, karta, wejdz } from './pomoc.ts';
import { postawRodzine } from './rodzina.ts';

type Serwer = Awaited<ReturnType<typeof postawRodzine>>;
const test = baza.extend<{ serwer: Serwer }>({
  serwer: async ({}, use) => { const s = await postawRodzine({ zapis: true }); await use(s); await s.zamknij(); },
  baseURL: async ({ serwer }, use) => { await use(serwer.url); },
});
const okno = (page: Page) => page.getByRole('dialog');
const tytul = (page: Page) => page.getByRole('heading', { level: 1 });
const zaloz = async (page: Page, nazwa: string) => {
  await page.getByRole('button', { name: 'Nowy folder' }).click();
  await expect(page.getByLabel('Nazwa folderu')).toBeFocused();
  await page.getByLabel('Nazwa folderu').fill(nazwa);
  await bezPrzewijania(page);
  await page.getByRole('button', { name: 'Załóż folder' }).click();
  await expect(tytul(page)).toHaveText(nazwa);
};

test('własny folder: założenie, nowy skan do środka, stary przez opis', async ({ page }) => {
  const bledy = await wejdz(page, '/#/dokumenty');
  await zaloz(page, 'Listy z wojska');
  await expect(page.getByText('Ten folder jest pusty.')).toBeVisible();
  await bezPrzewijania(page);

  await page.getByRole('button', { name: 'Dodaj', exact: true }).click();
  await expect(page.getByText('Od razu trafią do folderu: Listy z wojska')).toBeVisible();
  await page.locator('input[type=file]').setInputFiles([{ name: 'list.jpg', mimeType: 'image/jpeg', buffer: Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('list')]) }]);
  await expect(page.getByText('Zapisane: 1')).toBeVisible();
  await page.getByRole('button', { name: 'Wróć', exact: true }).click();
  await expect(tytul(page)).toHaveText('Listy z wojska');
  await expect(page.getByTestId('skan')).toHaveCount(1);

  await page.goto('/#/dokumenty/-/skan/m1');
  await okno(page).getByRole('button', { name: 'Popraw opis' }).click();
  await okno(page).getByRole('button', { name: 'Listy z wojska' }).click();
  await okno(page).getByRole('button', { name: 'Zapisz', exact: true }).click();
  // Dopiero po zapisie wraca podgląd, a etykieta prowadzi wtedy do folderu.
  await expect(okno(page).getByRole('button', { name: 'Popraw opis' })).toBeVisible();
  await okno(page).getByRole('button', { name: 'Listy z wojska' }).click();
  await expect(page.getByTestId('skan')).toHaveCount(2);
  await page.goto('/#/dokumenty');
  await expect(page.getByRole('button', { name: /Listy z wojska/ })).toContainText('2');
  expect(bledy).toEqual([]);
});
test('domownik folderu nie usunie', async ({ page }) => {
  await wejdz(page, '/#/dokumenty');
  await zaloz(page, 'Listy');
  await expect(page.getByRole('button', { name: 'Usuń folder' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Zmień nazwę' })).toHaveCount(0);
});
test('administrator usuwa folder i może to cofnąć', async ({ page }) => {
  await wejdz(page, '/#/dokumenty', 'jj', 'krzaczek-test');
  await zaloz(page, 'Listy');
  await page.getByRole('button', { name: 'Usuń folder' }).click();
  await page.getByRole('button', { name: 'Tak, usuń' }).click();
  await expect(tytul(page)).toHaveText('Dokumenty');
  await expect(page.locator('.kafel', { hasText: 'Listy' })).toHaveCount(0);
  await page.getByTestId('pasek').getByRole('button', { name: 'Cofnij' }).click();
  await expect(page.getByTestId('pasek')).toContainText('Cofnięte');
  await expect(page.locator('.kafel', { hasText: 'Listy' })).toBeVisible();
});
test('folderu, który i tak powstał sam, nie proponujemy usunąć', async ({ page }) => {
  await wejdz(page, '/#/dokumenty/l:Śluby', 'jj', 'krzaczek-test');
  await expect(tytul(page)).toHaveText('Śluby');
  await expect(page.getByRole('button', { name: 'Usuń folder' })).toHaveCount(0);
});
test('na karcie nie powtarzamy, czyja to żona, gdy mąż jest obok', async ({ page }) => {
  await wejdz(page, '/#/drzewo/and/osoba/and');
  await expect(karta(page).getByRole('button', { name: /Irena/ }).first()).toContainText('matka');
  await expect(karta(page).getByText('żona: Zygmunt')).toHaveCount(0);
  await page.goto('/#/drzewo/zyg/osoba/zyg');
  await expect(karta(page).getByRole('button', { name: /Irena/ }).first()).toContainText('żona, 1');
});
test('zmiana nazwy folderu: skany i niezapisany opis idą za nią, cofnięcie mówi, że folderu nie ma', async ({ page }) => {
  const bledy = await wejdz(page, '/#/dokumenty/l:Śluby', 'jj', 'krzaczek-test');
  await page.getByRole('button', { name: /Ślub Zygmunta i Ireny/ }).click();
  await okno(page).getByRole('button', { name: 'Popraw opis' }).click();
  await okno(page).getByLabel('Opis').fill('Niedokończone');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Zmień nazwę' }).click();
  const pole = page.getByLabel('Nazwa folderu');
  await expect(pole).toHaveValue('Śluby');
  await pole.fill('Święta');
  await page.getByRole('button', { name: 'Zapisz nazwę' }).click();
  await expect(page.getByRole('alert').filter({ hasText: /./ })).toContainText('już jest');
  await bezPrzewijania(page);
  await pole.fill('Śluby i wesela');
  await page.getByRole('button', { name: 'Zapisz nazwę' }).click();
  await expect(tytul(page)).toHaveText('Śluby i wesela');
  await expect(page.getByTestId('skan')).toHaveCount(4);
  await page.getByRole('button', { name: /Ślub Zygmunta i Ireny/ }).click();
  await expect(okno(page).getByLabel('Opis')).toHaveValue('Niedokończone');
  await expect(okno(page).getByRole('button', { name: 'Zdejmij etykietę' })).toHaveText(['Śluby i wesela']);
  await page.keyboard.press('Escape');
  await page.getByTestId('pasek').getByRole('button', { name: 'Cofnij' }).click();
  await expect(page.getByText('Tego folderu już nie ma.')).toBeVisible();
  expect(bledy).toEqual([]);
});
test('folderu osoby nie da się przemianować', async ({ page }) => {
  await wejdz(page, '/#/dokumenty/p:zyg', 'jj', 'krzaczek-test');
  await expect(tytul(page)).toHaveText('Zygmunt Maliszewski');
  await expect(page.getByRole('button', { name: 'Zmień nazwę' })).toHaveCount(0);
});
