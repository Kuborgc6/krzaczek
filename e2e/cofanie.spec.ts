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

const kosz = (page: Page) => page.getByTestId('kosz');
const pasek = (page: Page) => page.getByTestId('pasek');
const fakt = (page: Page, osoba: string, n: number) => page.evaluate(async ([u, k]) => (await fetch('/api/fakty', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ u: { osoba: u }, klucz: `k${k}`, typ: 'Occupation', data: '', miejsce: '', opis: `Zawód ${k}` }) })).status, [osoba, n] as const);

test('pomyłka: pasek „Cofnij” zaraz po usunięciu', async ({ page }) => {
  const bledy = await wejdz(page, '/#/drzewo/luc/osoba/luc/forma/dane', 'jj', 'krzaczek-test');
  await okno(page).getByRole('button', { name: 'Usuń osobę z drzewa' }).click();
  await expect(okno(page)).toContainText('Trafi do kosza');
  await okno(page).getByRole('button', { name: 'Tak, usuń' }).click();
  await expect(okno(page)).toBeHidden();
  await expect(pasek(page)).toContainText('Zapisano');
  const [a, b] = [await pasek(page).boundingBox(), await page.getByRole('navigation').boundingBox()];
  expect(a!.y + a!.height <= b!.y || a!.y >= b!.y + b!.height || a!.x + a!.width <= b!.x).toBe(true);
  await bezPrzewijania(page);
  await pasek(page).getByRole('button', { name: 'Cofnij' }).click();
  await expect(pasek(page)).toContainText('Cofnięte');
  await expect(pasek(page).getByRole('button', { name: 'Cofnij' })).toHaveCount(0);
  await page.goto('/#/drzewo/luc/osoba/luc');
  await expect(karta(page).getByRole('heading', { level: 1 })).toHaveText('Łucja Wilk');
  expect(bledy).toEqual([]);
});
test('pasek da się zamknąć i sam znika', async ({ page }) => {
  await page.clock.install();
  await wejdz(page, '/#/drzewo/mic/osoba/mic/forma/dane', 'jj', 'krzaczek-test');
  await okno(page).getByLabel('Imię', { exact: true }).fill('Michałek');
  await okno(page).getByRole('button', { name: 'Zapisz', exact: true }).click();
  await expect(pasek(page)).toBeVisible();
  await page.clock.runFor(10_000);
  await expect(pasek(page)).toBeVisible();
  await page.clock.runFor(12_000);
  await expect(pasek(page)).toBeHidden();
});
test('kosz: osoba wraca mimo późniejszych zmian, a my mówimy, czego nie połączyliśmy', async ({ page }) => {
  await wejdz(page, '/#/ustawienia', 'jj', 'krzaczek-test');
  await expect(page.getByText('Kosz jest pusty')).toBeVisible();
  await page.evaluate(async () => {
    const j = (metoda: string, u: string, x?: object) => fetch(u, { method: metoda, ...(x && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(x) }) });
    await j('DELETE', '/api/osoby/joa');
    const osoba = { imie: 'Nowa', nazwisko: 'Mama', poMezu: '', plec: 'k', ur: '', urMiejsce: '', nieZyje: false, zm: '' };
    await j('POST', '/api/osoby', { klucz: 'n1', przy: 'mic', jako: 'matka', zwiazek: '', slub: 'nie wiadomo', slubData: '', osoba, istniejaca: '' });
  });
  await page.reload();
  await expect(kosz(page)).toHaveCount(1);
  await expect(kosz(page)).toContainText('Joanna Maliszewska');
  await kosz(page).getByRole('button', { name: 'Przywróć' }).click();
  await expect(page.getByText('Kosz jest pusty')).toBeVisible();
  await expect(pasek(page)).toContainText('to miejsce jest już zajęte');
  await bezPrzewijania(page);
  await expect(zmiana(page)).toHaveCount(3);
  await expect(zmiana(page).last()).toContainText('Cofnięte');
  await expect(zmiana(page).first().getByRole('button', { name: 'Cofnij cofnięcie' })).toBeVisible();
  await expect(zmiana(page).first()).toContainText('jj, dzisiaj');
  await pasek(page).getByRole('button', { name: 'Zamknij' }).click();
  await expect(pasek(page)).toBeHidden();
});
test('konflikt mówi, co zrobić, a długa lista się rozwija', async ({ page, serwer }) => {
  await wejdz(page, '/#/ustawienia', 'jj', 'krzaczek-test');
  await expect(page.getByText('Nikt jeszcze niczego nie zmienił')).toBeVisible();
  for (let i = 0; i < 7; i++) expect(await fakt(page, 'mic', i)).toBe(201);
  await page.reload();
  await expect(zmiana(page)).toHaveCount(5);
  await page.getByRole('button', { name: 'Pokaż starsze zmiany' }).click();
  await expect(zmiana(page)).toHaveCount(7);
  await zmiana(page).last().getByRole('button', { name: 'Cofnij' }).click();
  await expect(page.getByRole('alert').filter({ hasText: /./ })).toContainText('Najpierw cofnij późniejsze');
  expect(serwer.stan.listy.people.find((o) => o.handle === 'mic')!.event_ref_list).toHaveLength(8);
});
test('domownik nie widzi ostatnich zmian', async ({ page }) => {
  await wejdz(page, '/#/ustawienia');
  await expect(page.getByRole('heading', { name: 'Konto' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Ostatnie zmiany' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Kosz' })).toHaveCount(0);
});
