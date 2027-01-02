import { expect, test as baza, type Page } from '@playwright/test';
import { bezPrzewijania, karta, kartaStoi, wejdz } from './pomoc.ts';
import { postawRodzine } from './rodzina.ts';

type Serwer = Awaited<ReturnType<typeof postawRodzine>>;
const test = baza.extend<{ serwer: Serwer }>({
  serwer: async ({}, use) => { const s = await postawRodzine({ zapis: true }); await use(s); await s.zamknij(); },
  baseURL: async ({ serwer }, use) => { await use(serwer.url); },
});
const okno = (page: Page) => page.getByRole('dialog');
const podpisz = async (page: Page) => {
  await okno(page).getByRole('button', { name: 'Popraw opis' }).click();
  await okno(page).getByRole('button', { name: /^Dodaj osobę/ }).click();
  await okno(page).getByPlaceholder('Szukaj osoby').fill('Michał Maliszewski');
  await okno(page).locator('.hits').getByRole('button', { name: /Michał/ }).first().click();
  await okno(page).getByRole('button', { name: 'Dokument', exact: true }).click();
};
const urodziny = (page: Page) => okno(page).getByRole('group', { name: 'Michał Maliszewski' }).getByRole('button', { name: /Urodziny/ });

test('dokument potwierdza datę: ptaszek na karcie otwiera skan, po zmianie daty prosi o sprawdzenie', async ({ page }) => {
  const bledy = await wejdz(page, '/#/dokumenty/-/skan/m1', 'jj', 'krzaczek-test');
  await podpisz(page);
  await urodziny(page).click();
  await expect(urodziny(page)).toHaveAttribute('aria-pressed', 'true');
  await bezPrzewijania(page);
  await okno(page).getByRole('button', { name: 'Zapisz', exact: true }).click();
  await expect(okno(page).getByTestId('dowod')).toContainText('Urodziny, 1995');
  await page.goto('/#/drzewo/mic/osoba/mic');
  const ptaszek = karta(page).getByRole('button', { name: 'Potwierdzone skanem: Urodziny' });
  await expect(ptaszek).toBeVisible();
  await expect(ptaszek).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(ptaszek.locator('svg circle')).toHaveCount(1);
  await ptaszek.click();
  await expect(okno(page).getByTestId('dowod')).toContainText('Urodziny, 1995');

  await page.goto('/#/drzewo/mic/osoba/mic');
  await karta(page).getByRole('button', { name: /^Popraw: Urodziny/ }).click();
  await okno(page).getByLabel('Kiedy').fill('7 lipca 1995');
  await okno(page).getByRole('button', { name: 'Zapisz', exact: true }).click();
  await expect(ptaszek).toHaveCount(0);
  await karta(page).getByRole('button', { name: 'Sprawdź z dokumentem: Urodziny' }).click();
  await okno(page).getByRole('button', { name: 'Nadal się zgadza' }).click();
  await expect(okno(page).getByRole('button', { name: 'Nadal się zgadza' })).toHaveCount(0);
  await page.goto('/#/drzewo/mic/osoba/mic');
  await expect(ptaszek).toBeVisible();
  expect(bledy).toEqual([]);
});
test('domownik wysyła potwierdzenie jako propozycję, administrator ogląda skan i przyjmuje', async ({ page, serwer, browser }) => {
  await wejdz(page, '/#/dokumenty/-/skan/m1');
  await podpisz(page);
  await expect(okno(page).getByText('Administrator sprawdzi')).toBeVisible();
  await urodziny(page).click();
  await okno(page).getByRole('button', { name: 'Zapisz', exact: true }).click();
  await expect(okno(page).getByRole('button', { name: 'Popraw opis' })).toBeVisible();
  await page.goto('/#/drzewo/mic/osoba/mic');
  await expect(karta(page).getByTestId('propozycja')).toContainText('Potwierdzić skanem: Urodziny');
  await expect(karta(page).getByRole('button', { name: /Potwierdzone/ })).toHaveCount(0);
  const c = await browser.newContext({ baseURL: serwer.url, viewport: page.viewportSize() });
  const adm = await c.newPage();
  await wejdz(adm, '/#/ustawienia', 'jj', 'krzaczek-test');
  await adm.getByRole('button', { name: 'Zobacz skan' }).click();
  await expect(okno(adm).locator('.photo img')).toBeVisible();
  await adm.goto('/#/ustawienia');
  await adm.getByRole('button', { name: 'Przyjmij' }).click();
  await expect(adm.getByTestId('propozycja')).toHaveCount(0);
  await adm.goto('/#/drzewo/mic/osoba/mic');
  await expect(karta(adm).getByRole('button', { name: 'Potwierdzone skanem: Urodziny' })).toBeVisible();
  await c.close();
});
test('ptaszek i ołówek mieszczą się przy największym tekście', async ({ page }) => {
  await wejdz(page, '/#/ustawienia', 'jj', 'krzaczek-test');
  await page.getByRole('button', { name: 'Największy' }).click();
  await page.goto('/#/dokumenty/-/skan/m1');
  await podpisz(page);
  await urodziny(page).click();
  await bezPrzewijania(page);
  await okno(page).getByRole('button', { name: 'Zapisz', exact: true }).click();
  await page.goto('/#/drzewo/mic/osoba/mic');
  await kartaStoi(page);
  const p = karta(page).getByRole('button', { name: 'Potwierdzone skanem: Urodziny' });
  const [a, b] = [(await p.boundingBox())!, (await karta(page).getByRole('button', { name: /^Popraw: Urodziny/ }).boundingBox())!];
  expect([a.width >= 40, a.height >= 40, a.x + a.width <= b.x + 0.5 || a.y + a.height <= b.y + 0.5]).toEqual([true, true, true]);
  await bezPrzewijania(page);
});
