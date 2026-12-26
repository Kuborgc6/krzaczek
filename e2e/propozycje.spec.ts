import { expect, test as baza, type Browser, type Page } from '@playwright/test';
import { bezPrzewijania, karta, wejdz } from './pomoc.ts';
import { postawRodzine } from './rodzina.ts';

type Serwer = Awaited<ReturnType<typeof postawRodzine>>;
const test = baza.extend<{ serwer: Serwer }>({
  serwer: async ({}, use) => { const s = await postawRodzine({ zapis: true }); await use(s); await s.zamknij(); },
  baseURL: async ({ serwer }, use) => { await use(serwer.url); },
});
const okno = (page: Page) => page.getByRole('dialog');
const propozycja = (page: Page) => page.getByTestId('propozycja');
const wyslij = async (page: Page) => { await okno(page).getByRole('button', { name: 'Wyślij propozycję' }).click(); await expect(okno(page)).toBeHidden(); };
const administrator = async (browser: Browser, page: Page, serwer: Serwer, adres: string) => {
  const c = await browser.newContext({ baseURL: serwer.url, viewport: page.viewportSize() });
  const adm = await c.newPage();
  return { adm, bledy: await wejdz(adm, adres, 'jj', 'krzaczek-test'), zamknij: () => c.close() };
};

test('domownik proponuje datę, administrator przyjmuje jednym kliknięciem i może cofnąć', async ({ page, serwer, browser }) => {
  const bledy = await wejdz(page, '/#/drzewo/mic/osoba/mic');
  await karta(page).getByRole('button', { name: /Popraw: Urodziny/ }).click();
  await expect(okno(page).getByText('Administrator ją sprawdzi')).toBeVisible();
  await expect(okno(page).getByRole('button', { name: /Usuń/ })).toHaveCount(0);
  await okno(page).getByRole('button', { name: 'Wyślij propozycję' }).click();
  await expect(okno(page).getByRole('alert').filter({ hasText: /./ })).toContainText('Nic się nie zmieniło');
  await okno(page).getByLabel('Kiedy').fill('7 lipca 1995');
  await wyslij(page);
  await expect(propozycja(page)).toContainText('Czeka na administratora');
  await expect(propozycja(page)).toContainText('7 lipca 1995');
  await expect(propozycja(page).getByRole('button', { name: 'Przyjmij' })).toHaveCount(0);
  await bezPrzewijania(page);

  const { adm, bledy: b2, zamknij } = await administrator(browser, page, serwer, '/#/ustawienia');
  await expect(adm.getByRole('navigation').getByRole('button', { name: /Ustawienia/ })).toContainText('1');
  await expect(propozycja(adm)).toContainText('Poprawić: Urodziny (Michał Maliszewski)');
  await expect(propozycja(adm)).toContainText('tata');
  await expect(propozycja(adm).locator('del')).toHaveText('1995');
  await expect(propozycja(adm).locator('ins')).toHaveText('7 lipca 1995');
  // „było” i „ma być” słyszy czytnik ekranu, a na ekranie wystarcza przekreślenie.
  expect((await propozycja(adm).locator('.dla-czytnika').first().boundingBox())!.width).toBeLessThanOrEqual(1);
  await bezPrzewijania(adm);
  await propozycja(adm).getByRole('button', { name: 'Przyjmij' }).click();
  await expect(propozycja(adm)).toHaveCount(0);
  await expect(adm.getByTestId('pasek')).toContainText('Zapisano');
  await expect(adm.getByTestId('zmiana').first()).toContainText('propozycja: tata');
  await adm.goto('/#/drzewo/mic/osoba/mic');
  await expect(karta(adm)).toContainText('7 lipca 1995');
  await page.reload();
  await expect(karta(page)).toContainText('7 lipca 1995');
  await expect(propozycja(page)).toHaveCount(0);
  expect([...bledy, ...b2]).toEqual([]);
  await zamknij();
});
test('nowa osoba: autor może wycofać, a administrator odrzuca w dwóch krokach', async ({ page, serwer, browser }) => {
  await wejdz(page, '/#/drzewo/and/osoba/and');
  const ile = serwer.stan.listy.people.length;
  for (const imie of ['Hanna', 'Zofia']) {
    await karta(page).getByRole('button', { name: 'Dodaj bliskiego' }).click();
    await okno(page).getByRole('button', { name: 'Dziecko' }).click();
    await okno(page).getByRole('button', { name: /Joanna/ }).click();
    await okno(page).getByRole('button', { name: 'Kobieta' }).click();
    await okno(page).getByLabel('Imię').fill(imie);
    await wyslij(page);
  }
  await expect(propozycja(page)).toHaveCount(2);
  await propozycja(page).filter({ hasText: 'Zofia' }).getByRole('button', { name: 'Wycofaj' }).click();
  await expect(propozycja(page)).toHaveCount(1);
  // Na karcie osoby administrator widzi to samo co w Ustawieniach.
  const { adm, zamknij } = await administrator(browser, page, serwer, '/#/drzewo/and/osoba/and');
  await expect(propozycja(adm)).toContainText('córka, drugi rodzic: Joanna Maliszewska');
  await propozycja(adm).getByRole('button', { name: 'Odrzuć' }).click();
  await expect(propozycja(adm)).toHaveCount(1);
  await propozycja(adm).getByRole('button', { name: 'Tak, odrzuć' }).click();
  await expect(propozycja(adm)).toHaveCount(0);
  expect(serwer.stan.listy.people).toHaveLength(ile);
  await zamknij();
});
test('imię i nazwisko: idzie tylko to, co zmienione, a powiązań domownik nie rusza', async ({ page, serwer }) => {
  await wejdz(page, '/#/drzewo/mic/osoba/mic/forma/dane');
  await expect(okno(page).getByRole('button', { name: /Odłącz|Usuń/ })).toHaveCount(0);
  await okno(page).getByLabel('Nazwisko', { exact: true }).fill('Malisz');
  await wyslij(page);
  await expect(propozycja(page).locator('ins')).toHaveText(['Malisz']);
  await expect(karta(page).getByRole('heading', { level: 1 })).toHaveText('Michał Maliszewski');
  expect(serwer.stan.zapytania.filter((x) => /^(PUT|DELETE) /.test(x))).toEqual([]);
});
test('propozycje mieszczą się przy największym tekście', async ({ page, serwer, browser }) => {
  await wejdz(page, '/#/ustawienia');
  await page.getByRole('button', { name: 'Największy' }).click();
  await page.goto('/#/drzewo/mic/osoba/mic/forma/fakt');
  await okno(page).getByRole('button', { name: 'Zawód' }).click();
  await okno(page).getByLabel('Opis').fill('Kucharz w Restauracji Pod Bardzo Długim Szyldem w Lipnicy Wielkiej');
  await wyslij(page);
  const { adm, zamknij } = await administrator(browser, page, serwer, '/#/ustawienia');
  await adm.getByRole('button', { name: 'Największy' }).click();
  for (const [p, adres] of [[page, '/#/drzewo/mic/osoba/mic'], [page, '/#/ustawienia'], [adm, '/#/ustawienia'], [adm, '/#/drzewo/mic/osoba/mic']] as const) {
    await p.goto(adres);
    await expect(propozycja(p)).toHaveCount(1);
    await bezPrzewijania(p);
    const zle = await p.evaluate(() => [...document.querySelectorAll('[data-testid=propozycja] button')].filter((b) => { const r = b.getBoundingClientRect(); return r.height < 40 || b.scrollWidth > b.clientWidth + 1; }).map((b) => b.textContent));
    expect([adres, zle]).toEqual([adres, []]);
  }
  await zamknij();
});
