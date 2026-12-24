import { expect, test as baza, type Page } from '@playwright/test';
import { bezPrzewijania, karta, wejdz } from './pomoc.ts';
import { postawRodzine } from './rodzina.ts';

type Serwer = Awaited<ReturnType<typeof postawRodzine>>;
const test = baza.extend<{ serwer: Serwer }>({
  serwer: async ({}, use) => { const s = await postawRodzine({ zapis: true }); await use(s); await s.zamknij(); },
  baseURL: async ({ serwer }, use) => { await use(serwer.url); },
});
const okno = (page: Page) => page.getByRole('dialog');
const admin = (page: Page, adres: string) => wejdz(page, adres, 'jj', 'krzaczek-test');
const zapisz = async (page: Page, nazwa: string) => { await okno(page).getByRole('button', { name: nazwa, exact: true }).click(); await expect(okno(page)).toBeHidden(); };

test('dziecko z drugiego związku, a po chwili jego fakt', async ({ page }) => {
  const bledy = await admin(page, '/#/drzewo/and/osoba/and');
  await karta(page).getByRole('button', { name: 'Dodaj bliskiego' }).click();
  await expect(okno(page).getByRole('button', { name: 'Ojciec' })).toHaveCount(0);
  await okno(page).getByRole('button', { name: 'Dziecko' }).click();
  await okno(page).getByRole('button', { name: 'Dodaj do drzewa' }).click();
  await expect(okno(page).getByRole('alert').filter({ hasText: /./ })).toContainText('z którego związku');
  await okno(page).getByRole('button', { name: /Joanna/ }).click();
  await okno(page).getByRole('button', { name: 'Kobieta' }).click();
  await expect(okno(page).getByLabel('Nazwisko', { exact: true })).toHaveValue('Maliszewska');
  await okno(page).getByLabel('Imię').fill('Hanna');
  await okno(page).getByLabel('Data urodzenia').fill('3 maja 1997');
  await bezPrzewijania(page);
  await zapisz(page, 'Dodaj do drzewa');
  await karta(page).getByRole('button', { name: /Hanna Maliszewska/ }).click();
  await expect(karta(page)).toContainText('3 maja 1997');
  await karta(page).getByRole('button', { name: 'Dodaj fakt' }).click();
  await okno(page).getByRole('button', { name: 'Szkoła' }).click();
  await okno(page).getByLabel('Opis').fill('Liceum w Borkach');
  await okno(page).getByLabel('Kiedy').fill('2012-2015');
  await zapisz(page, 'Zapisz');
  await expect(karta(page)).toContainText('Liceum w Borkach');
  await expect(karta(page)).toContainText('2012–2015');
  await karta(page).getByRole('button', { name: /Popraw: Szkoła/ }).click();
  await okno(page).getByRole('button', { name: 'Usuń fakt' }).click();
  await zapisz(page, 'Tak, usuń na zawsze');
  await expect(karta(page)).not.toContainText('Liceum w Borkach');
  expect(bledy).toEqual([]);
});
test('ta sama osoba: podpowiedź łączy zamiast tworzyć dubel', async ({ page, serwer }) => {
  await admin(page, '/#/drzewo/and/osoba/luc');
  const ile = serwer.stan.listy.people.length;
  await karta(page).getByRole('button', { name: 'Dodaj bliskiego' }).click();
  await okno(page).getByRole('button', { name: 'Mąż, żona, partner' }).click();
  await okno(page).getByRole('button', { name: 'Tak: Karolina' }).click();
  await okno(page).getByLabel('Imię').fill('Józef');
  await okno(page).getByLabel('Nazwisko', { exact: true }).fill('Maliszewski');
  await expect(okno(page).getByText('Czy to ta sama osoba?')).toBeVisible();
  await okno(page).getByRole('button', { name: 'To ta osoba: Józef Maliszewski' }).first().click();
  await zapisz(page, 'Dodaj do drzewa');
  await expect(karta(page).getByRole('button', { name: /Józef Maliszewski/ })).toBeVisible();
  expect(serwer.stan.listy.people).toHaveLength(ile);
});
test('zbyt młody rodzic: ostrzeżenie, które można pominąć', async ({ page }) => {
  await admin(page, '/#/drzewo/tym/osoba/tym');
  await karta(page).getByRole('button', { name: 'Dodaj bliskiego' }).click();
  await okno(page).getByRole('button', { name: 'Dziecko' }).click();
  await okno(page).getByLabel('Imię').fill('Próba');
  await okno(page).getByLabel('Data urodzenia').fill('2025');
  await okno(page).getByRole('button', { name: 'Dodaj do drzewa' }).click();
  await expect(okno(page)).toContainText('tylko 4 lata');
  await zapisz(page, 'Zapisz mimo to');
  await expect(karta(page).getByRole('button', { name: /Próba/ })).toBeVisible();
});
test('poprawa danych, daty, ślubu i odłączenie', async ({ page }) => {
  await admin(page, '/#/drzewo/mic/osoba/mic');
  await karta(page).getByRole('button', { name: 'Popraw imię i nazwisko' }).click();
  await okno(page).getByLabel('Imię').fill('Michał Jan');
  await zapisz(page, 'Zapisz');
  await expect(karta(page).getByRole('heading', { level: 1 })).toHaveText('Michał Jan Maliszewski');
  await karta(page).getByRole('button', { name: /Popraw: Urodziny/ }).click();
  await okno(page).getByLabel('Kiedy').fill('7 lipca 1995');
  await okno(page).getByLabel('Gdzie').fill('Borki');
  await zapisz(page, 'Zapisz');
  await expect(karta(page)).toContainText('7 lipca 1995');
  await karta(page).getByRole('button', { name: 'Dodaj ślub' }).click();
  await okno(page).getByLabel('Kiedy').fill('2023');
  await zapisz(page, 'Zapisz');
  await expect(karta(page)).toContainText('Ślub, 2023');
  await karta(page).getByRole('button', { name: 'Popraw imię i nazwisko' }).click();
  await okno(page).getByRole('button', { name: 'Odłącz: Karolina Wilk' }).click();
  await zapisz(page, 'Tak, odłącz');
  await expect(karta(page).getByRole('button', { name: /Karolina Wilk/ })).toHaveCount(0);
  await expect(karta(page).getByRole('button', { name: /Tymon/ })).toBeVisible();
});
test('usunięcie osoby wymaga dwóch kroków i wraca do drzewa', async ({ page, serwer }) => {
  await admin(page, '/#/drzewo/luc/osoba/luc');
  await karta(page).getByRole('button', { name: 'Popraw imię i nazwisko' }).click();
  await okno(page).getByRole('button', { name: 'Usuń osobę z drzewa' }).click();
  expect(serwer.stan.listy.people.some((o) => o.handle === 'luc')).toBe(true);
  await okno(page).getByRole('button', { name: 'Tak, usuń na zawsze' }).click();
  await expect(okno(page)).toBeHidden();
  await expect(karta(page)).toBeHidden();
  await expect(page.locator('[data-p]').first()).toBeVisible();
  expect(serwer.stan.listy.people.some((o) => o.handle === 'luc')).toBe(false);
});
test('wstecz zamyka formularz i zostaje na karcie, domownik go nie widzi', async ({ page, browser, serwer }) => {
  await admin(page, '/#/drzewo/and/osoba/and');
  await karta(page).getByRole('button', { name: 'Dodaj fakt' }).click();
  await expect(okno(page)).toBeVisible();
  await page.goBack();
  await expect(okno(page)).toBeHidden();
  await expect(karta(page)).toBeVisible();
  const c = await browser.newContext({ baseURL: serwer.url });
  const t = await c.newPage();
  await wejdz(t, '/#/drzewo/and/osoba/and/forma/dane');
  await expect(karta(t)).toBeVisible();
  await expect(okno(t)).toHaveCount(0);
  await expect(karta(t).getByRole('button', { name: /Dodaj bliskiego|Dodaj fakt|Popraw:|Dodaj ślub/ })).toHaveCount(0);
  await expect(karta(t).getByRole('button', { name: 'Zgłoś poprawkę' })).toBeVisible();
  await c.close();
});
test('ktoś zmienił osobę w trakcie: nic nie ginie, a po wczytaniu można dokończyć', async ({ page, serwer }) => {
  await admin(page, '/#/drzewo/mic/osoba/mic/forma/dane');
  const o = serwer.stan.listy.people.find((x) => x.handle === 'mic')!;
  o.primary_name.first_name = 'Mikołaj';
  o.change += 5;
  await okno(page).getByLabel('Nazwisko', { exact: true }).fill('Malisz');
  await okno(page).getByRole('button', { name: 'Zapisz', exact: true }).click();
  await expect(okno(page).getByRole('alert').first()).toContainText('Ktoś zmienił to w tym samym czasie');
  await page.waitForTimeout(5100);
  await okno(page).getByRole('button', { name: 'Wczytaj aktualne dane' }).click();
  await expect(okno(page).getByLabel('Imię')).toHaveValue('Mikołaj');
  await okno(page).getByLabel('Nazwisko', { exact: true }).fill('Malisz');
  await zapisz(page, 'Zapisz');
  await expect(karta(page).getByRole('heading', { level: 1 })).toHaveText('Mikołaj Malisz');
});
test('data, której nie rozumiemy, zostaje w polu i nic się nie zapisuje', async ({ page, serwer }) => {
  await admin(page, '/#/drzewo/mic/osoba/mic/forma/fakt');
  await okno(page).getByRole('button', { name: 'Zawód' }).click();
  await okno(page).getByLabel('Kiedy').fill('kiedyś tam');
  await okno(page).getByRole('button', { name: 'Zapisz', exact: true }).click();
  await expect(okno(page).getByRole('alert').first()).toContainText('Nie rozumiem tej daty');
  await expect(okno(page).getByLabel('Kiedy')).toHaveValue('kiedyś tam');
  expect(serwer.stan.zapytania.filter((x) => /^POST .*(events|objects)/.test(x))).toEqual([]);
});
test('formularze mieszczą się przy największym tekście', async ({ page, serwer }) => {
  await admin(page, '/#/ustawienia');
  await page.getByRole('button', { name: 'Największy' }).click();
  for (const forma of ['bliski', 'dane', 'fakt', 'zwiazek-r6']) {
    await page.goto(`/#/drzewo/and/osoba/and/forma/${forma}`);
    await expect(okno(page)).toBeVisible();
    if (forma === 'bliski') await okno(page).getByRole('button', { name: 'Mąż, żona, partner' }).click();
    await page.waitForTimeout(250);
    await bezPrzewijania(page);
    const zle = await page.evaluate(() => [...document.querySelectorAll('dialog button, .panel button, .in')].filter((b) => b.getClientRects().length)
      .filter((b) => { const r = b.getBoundingClientRect(); return r.height < 40 || b.scrollWidth > b.clientWidth + 1; }).map((b) => b.textContent || b.className));
    expect([forma, zle]).toEqual([forma, []]);
  }
  expect(serwer.stan.nieznane).toEqual([]);
});
