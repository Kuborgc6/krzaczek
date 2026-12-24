import { expect, test as baza, type Page } from '@playwright/test';
import { bezPrzewijania, karta, wejdz } from './pomoc.ts';
import { postawRodzine } from './rodzina.ts';

type Serwer = Awaited<ReturnType<typeof postawRodzine>>;
const test = baza.extend<{ serwer: Serwer }>({
  serwer: async ({}, use) => { const s = await postawRodzine({ zapis: true }); await use(s); await s.zamknij(); },
  baseURL: async ({ serwer }, use) => { await use(serwer.url); },
});
const jpg = (name: string, tresc = name) => ({ name, mimeType: 'image/jpeg', buffer: Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from(tresc)]) });
const okno = (page: Page) => page.getByRole('dialog');
const wybierz = (page: Page, pliki: ReturnType<typeof jpg>[]) => page.locator('input[type=file]').setInputFiles(pliki);
const znajdz = async (page: Page, q: string, kto: RegExp) => {
  await okno(page).getByPlaceholder('Szukaj osoby').fill(q);
  await okno(page).locator('.hits').getByRole('button', { name: kto }).first().click();
};
const media = (s: Serwer, desc: string) => s.stan.listy.media.find((m) => m.desc === desc);

test('kilka plików naraz, opis po kolei, osoba na twarzy, folder', async ({ page, serwer }) => {
  const bledy = await wejdz(page);
  await expect(page.getByRole('navigation').getByRole('button')).toHaveText(['Drzewo', 'Dokumenty', 'Ustawienia']);
  await page.getByRole('navigation').getByRole('button', { name: 'Dokumenty' }).click();
  await page.getByRole('button', { name: 'Dodaj', exact: true }).click();
  await expect(page.getByRole('navigation').getByRole('button', { name: 'Dokumenty' })).toHaveAttribute('aria-current', 'page');
  await wybierz(page, [jpg('a.jpg'), jpg('b.jpg')]);
  await expect(page.getByText('Zapisane: 2')).toBeVisible();
  await bezPrzewijania(page);
  await page.getByRole('button', { name: 'Opisz teraz' }).click();
  await okno(page).getByLabel('Opis').fill('Wesele na wsi');
  await okno(page).getByRole('button', { name: 'Śluby' }).click();
  await okno(page).getByLabel('Kiedy').fill('ok. 1950');
  await expect(okno(page).getByText('Zapisze się: ok. 1950')).toBeVisible();
  const foto = okno(page).locator('.photo img');
  await foto.click({ position: { x: 60, y: 60 } });
  await expect(okno(page).locator('.ramka')).toHaveCount(1);
  await znajdz(page, 'Zygmunt', /Zygmunt/);
  await expect(okno(page).locator('.ramka')).toContainText('Zygmunt');
  await okno(page).getByRole('button', { name: 'Zapisz i następny' }).click();
  await expect(okno(page).getByLabel('Opis')).toHaveValue('');
  const m = media(serwer, 'Wesele na wsi')!;
  expect(m.date).toMatchObject({ modifier: 3, dateval: [0, 0, 1950, false] });
  expect(serwer.stan.listy.people.flatMap((o) => o.media_list).find((x) => x.ref === m.handle)!.rect).toHaveLength(4);
  await bezPrzewijania(page);
  await okno(page).getByRole('button', { name: 'Opiszę później' }).click();
  await page.getByRole('navigation').getByRole('button', { name: 'Dokumenty' }).click();
  await page.getByRole('button', { name: /Do opisania/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Do opisania');
  await expect(page.getByTestId('skan').filter({ hasText: 'Bez opisu' }).first()).toBeVisible();
  expect(bledy).toEqual([]);
});
test('„Dodaj” w folderze osoby od razu ją podpisuje, wstecz wraca do folderu', async ({ page }) => {
  await wejdz(page, '/#/dokumenty/p:zyg');
  await page.getByRole('button', { name: 'Dodaj', exact: true }).click();
  await expect(page.getByText('Od razu podpiszę: Zygmunt')).toBeVisible();
  await page.getByRole('button', { name: 'Wróć', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Zygmunt Maliszewski');
});
test('nieudany plik: wiadomo który, ponowienie bez dubla', async ({ page, serwer }) => {
  await wejdz(page, '/#/dodaj');
  serwer.stan.zepsuj = ['PUT media'];
  await wybierz(page, [jpg('dobry-a.jpg'), jpg('dobry-b.jpg'), { ...jpg('film.mp4'), buffer: Buffer.from('to nie jest zdjęcie') }]);
  await expect(page.getByText('Zapisane: 1')).toBeVisible();
  await expect(page.getByTestId('plik').filter({ hasText: 'film.mp4' })).toContainText('Tego rodzaju pliku');
  await page.getByRole('button', { name: 'Wyślij nieudane jeszcze raz' }).click();
  await expect(page.getByText('Zapisane: 2')).toBeVisible();
  expect(serwer.stan.listy.media.filter((m) => m.handle.startsWith('n'))).toHaveLength(2);
  await wybierz(page, [jpg('kopia.jpg', 'dobry-a.jpg')]);
  await expect(page.getByTestId('plik').filter({ hasText: 'kopia.jpg' })).toContainText('Już jest w drzewie');
});
test('dodanie z karty osoby od razu ją podpisuje', async ({ page }) => {
  await wejdz(page, '/#/drzewo/and/osoba/ire');
  await karta(page).getByRole('button', { name: 'Dodaj zdjęcie lub dokument' }).click();
  await expect(page.getByText('Od razu podpiszę: Irena')).toBeVisible();
  await wybierz(page, [jpg('irena.jpg')]);
  await page.getByRole('button', { name: 'Opisz teraz' }).click();
  await expect(okno(page).getByTestId('podpis')).toContainText('Irena');
});
test('poprawianie: niezapisane zmiany nie giną, zdjęcie podpisu, zła data', async ({ page, serwer }) => {
  await wejdz(page, '/#/dokumenty/l:Śluby');
  await page.getByRole('button', { name: /Ślub Zygmunta i Ireny/ }).click();
  await okno(page).getByRole('button', { name: 'Popraw opis' }).click();
  await okno(page).getByLabel('Opis').fill('Ślub w Lipnicy');
  await page.keyboard.press('Escape');
  await expect(okno(page)).toBeHidden();
  await page.getByRole('button', { name: /Ślub Zygmunta i Ireny/ }).click();
  await expect(okno(page).getByLabel('Opis')).toHaveValue('Ślub w Lipnicy');
  await okno(page).getByLabel('Kiedy').fill('dawno temu');
  await okno(page).getByRole('button', { name: 'Zapisz', exact: true }).click();
  await expect(okno(page).getByRole('alert').filter({ hasText: /./ })).toContainText('Nie rozumiem tej daty');
  await okno(page).getByLabel('Kiedy').fill('');
  await okno(page).getByRole('button', { name: 'Zdejmij: Irena' }).click();
  await okno(page).getByRole('button', { name: 'Zapisz', exact: true }).click();
  await expect(okno(page).getByRole('heading', { level: 2 }).first()).toHaveText('Ślub w Lipnicy');
  await expect(okno(page).locator('.ramka')).toHaveText(['Zygmunt']);
  expect(media(serwer, 'Ślub w Lipnicy')!.date!.dateval.slice(0, 3)).toEqual([0, 0, 0]);
});
test('ktoś zmienił opis wcześniej: mówimy o tym i można wczytać nowy', async ({ page, serwer }) => {
  await wejdz(page, '/#/dokumenty/-/skan/m1');
  await okno(page).getByRole('button', { name: 'Popraw opis' }).click();
  Object.assign(serwer.stan.listy.media.find((m) => m.handle === 'm1')!, { desc: 'Cudzy opis', change: 7777 });
  await okno(page).getByLabel('Opis').fill('Mój opis');
  await okno(page).getByRole('button', { name: 'Zapisz', exact: true }).click();
  await expect(okno(page).getByRole('alert').filter({ hasText: /./ })).toContainText('Ktoś zmienił');
  await okno(page).getByRole('button', { name: 'Wczytaj aktualny opis' }).click();
  await expect(okno(page).getByLabel('Opis')).toHaveValue('Cudzy opis');
});
test('zgłoszenie: domownik zgłasza i cofa, administrator ogląda i usuwa', async ({ page, serwer, browser }) => {
  await wejdz(page, '/#/dokumenty/-/skan/m1');
  await expect(okno(page).getByRole('button', { name: 'Usuń skan' })).toHaveCount(0);
  const zglos = async (powod: string) => {
    await okno(page).getByRole('button', { name: 'Zgłoś do usunięcia' }).click();
    await okno(page).getByLabel('Dlaczego').fill(powod);
    await okno(page).getByRole('button', { name: 'Wyślij zgłoszenie' }).click();
    await expect(okno(page).getByText('Zgłoszone do usunięcia')).toBeVisible();
  };
  await zglos('Pomyłka');
  await okno(page).getByRole('button', { name: 'Cofnij zgłoszenie' }).click();
  await expect(okno(page).getByRole('button', { name: 'Zgłoś do usunięcia' })).toBeVisible();
  await zglos('Nieostre');
  expect(serwer.stan.listy.media.some((m) => m.handle === 'm1')).toBe(true);
  await page.goto('/#/drzewo/and/osoba/zyg');
  await karta(page).getByRole('button', { name: 'Zgłoś poprawkę' }).click();
  await karta(page).getByLabel('Co poprawić').fill('Zły rok ślubu');
  await karta(page).getByRole('button', { name: 'Wyślij zgłoszenie' }).click();
  await expect(karta(page).getByText('Zgłoszenie wysłane')).toBeVisible();

  const drugi = await browser.newContext({ baseURL: serwer.url, viewport: page.viewportSize() });
  const adm = await drugi.newPage();
  await wejdz(adm, '/#/ustawienia', 'jj', 'krzaczek-test');
  await expect(adm.getByRole('navigation').getByRole('button', { name: /Ustawienia/ })).toContainText('2');
  await expect(adm.getByTestId('zgloszenie')).toHaveCount(2);
  await adm.getByTestId('zgloszenie').filter({ hasText: 'Zły rok ślubu' }).getByRole('button', { name: 'Załatwione' }).click();
  await expect(adm.getByTestId('zgloszenie')).toHaveCount(1);
  await adm.getByTestId('zgloszenie').getByRole('button', { name: 'Otwórz' }).click();
  await expect(okno(adm)).toContainText('Nieostre');
  await okno(adm).getByRole('button', { name: 'Usuń skan' }).click();
  expect(serwer.stan.listy.media.some((m) => m.handle === 'm1')).toBe(true);
  await okno(adm).getByRole('button', { name: 'Tak, usuń na zawsze' }).click();
  await expect(okno(adm)).toBeHidden();
  await expect(adm.getByTestId('zgloszenie')).toHaveCount(0);
  expect(serwer.stan.listy.media.some((m) => m.handle === 'm1')).toBe(false);
  await drugi.close();
});
test('menu mieści się i przyciski są duże, także przy największym tekście', async ({ page, serwer }) => {
  await wejdz(page, '/#/ustawienia');
  await page.getByRole('button', { name: 'Największy' }).click();
  for (const adres of ['/#/dodaj', '/#/dokumenty', '/#/dokumenty/-/skan/m1', '/#/ustawienia', '/#/drzewo/and/osoba/ire']) {
    await page.goto(adres);
    if (adres.includes('m1')) await okno(page).getByRole('button', { name: 'Popraw opis' }).click();
    await page.waitForTimeout(300);
    await bezPrzewijania(page);
    const zle = await page.evaluate(() => [...document.querySelectorAll('button, label.g, .in')].filter((b) => b.getClientRects().length)
      .filter((b) => { const r = b.getBoundingClientRect(); return r.height < 40 || b.scrollWidth > b.clientWidth + 1; }).map((b) => b.textContent || b.className));
    expect([adres, zle]).toEqual([adres, []]);
  }
  expect(serwer.stan.nieznane).toEqual([]);
});
baza('bez włączonego zapisu nie ma śladu po dodawaniu', async ({ page }) => {
  await wejdz(page, '/#/dokumenty/-/skan/m1');
  await expect(okno(page)).toBeVisible();
  await expect(page.getByRole('button', { name: /Dodaj|Popraw|Zgłoś|Usuń/ })).toHaveCount(0);
  await page.goto('/#/dodaj');
  await expect(page.locator('input[type=file]')).toHaveCount(0);
  await page.goto('/#/drzewo/and/osoba/ire');
  await expect(karta(page).getByRole('button', { name: /Dodaj|Zgłoś/ })).toHaveCount(0);
});

test('przełącznik zdjęcie lub dokument tylko wybiera, nie zapisuje opisu', async ({ page, serwer }) => {
  await wejdz(page, '/#/dokumenty/-/skan/m1');
  await page.getByRole('button', { name: 'Popraw opis' }).click();
  await page.getByRole('button', { name: 'Dokument', exact: true }).click();
  await page.waitForTimeout(400);
  await expect(page.getByRole('button', { name: 'Zapisz', exact: true })).toBeVisible();
  expect(serwer.stan.zapytania.filter((x) => x.startsWith('PUT'))).toEqual([]);
});
