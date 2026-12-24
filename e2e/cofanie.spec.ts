import { expect, test as baza, type Page } from '@playwright/test';
import { bezPrzewijania, karta, wejdz } from './pomoc.ts';
import { postawRodzine } from './rodzina.ts';

type Serwer = Awaited<ReturnType<typeof postawRodzine>>;
const test = baza.extend<{ serwer: Serwer }>({
  serwer: async ({}, use) => { const s = await postawRodzine({ zapis: true }); await use(s); await s.zamknij(); },
  baseURL: async ({ serwer }, use) => { await use(serwer.url); },
});
const okno = (page: Page) => page.getByRole('dialog');
const zmiana = (page: Page) => page.getByTestId('zmiana');

test('usunięta osoba wraca jednym przyciskiem', async ({ page }) => {
  const bledy = await wejdz(page, '/#/drzewo/luc/osoba/luc/forma/dane', 'jj', 'krzaczek-test');
  await okno(page).getByRole('button', { name: 'Usuń osobę z drzewa' }).click();
  await expect(okno(page)).toContainText('„Ostatnich zmianach”');
  await okno(page).getByRole('button', { name: 'Tak, usuń' }).click();
  await expect(okno(page)).toBeHidden();
  await page.goto('/#/ustawienia');
  await expect(zmiana(page)).toHaveCount(1);
  await expect(zmiana(page)).toContainText('Usunięto osobę: Łucja Wilk');
  await expect(zmiana(page)).toContainText('jj, dzisiaj');
  await zmiana(page).getByRole('button', { name: 'Cofnij' }).click();
  await expect(zmiana(page)).toHaveCount(2);
  await expect(zmiana(page).last()).toContainText('Cofnięte');
  await expect(zmiana(page).last().getByRole('button')).toHaveCount(0);
  await expect(zmiana(page).first().getByRole('button', { name: 'Cofnij cofnięcie' })).toBeVisible();
  await bezPrzewijania(page);
  await page.goto('/#/drzewo/luc/osoba/luc');
  await expect(karta(page).getByRole('heading', { level: 1 })).toHaveText('Łucja Wilk');
  await expect(karta(page).getByRole('button', { name: /Karolina/ })).toBeVisible();
  expect(bledy).toEqual([]);
});
test('konflikt mówi, co zrobić, a długa lista się rozwija', async ({ page, serwer }) => {
  await wejdz(page, '/#/ustawienia', 'jj', 'krzaczek-test');
  await expect(page.getByText('Nikt jeszcze niczego nie zmienił')).toBeVisible();
  for (let i = 0; i < 7; i++) {
    const kod = await page.evaluate(async (n) => (await fetch('/api/fakty', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ u: { osoba: 'mic' }, klucz: `k${n}`, typ: 'Occupation', data: '', miejsce: '', opis: `Zawód ${n}` }) })).status, i);
    expect(kod).toBe(201);
  }
  await page.reload();
  await expect(zmiana(page)).toHaveCount(5);
  await page.getByRole('button', { name: 'Pokaż starsze' }).click();
  await expect(zmiana(page)).toHaveCount(7);
  await zmiana(page).last().getByRole('button', { name: 'Cofnij' }).click();
  await expect(page.getByRole('alert').filter({ hasText: /./ })).toContainText('Najpierw cofnij późniejsze');
  expect(serwer.stan.listy.people.find((o) => o.handle === 'mic')!.event_ref_list).toHaveLength(8);
});
test('domownik nie widzi ostatnich zmian', async ({ page }) => {
  await wejdz(page, '/#/ustawienia');
  await expect(page.getByRole('heading', { name: 'Konto' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Ostatnie zmiany' })).toHaveCount(0);
});
