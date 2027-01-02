import { expect, test, type Page } from '@playwright/test';
import { bezPrzewijania, karta, kartaStoi, osoba, stuknij, wejdz } from './pomoc.ts';

test.beforeEach(({}, t) => test.skip(t.project.name !== 'komputer', 'układ na komputer'));
test.use({ viewport: { width: 1440, height: 900 } });
const pole = async (l: ReturnType<Page['locator']>) => (await l.boundingBox())!;
const tytul = (page: Page) => karta(page).getByRole('heading', { level: 1 });
/** Środek widocznej części osoby naprawdę do niej należy, czyli nic jej nie zasłania. */
const odslonieta = (page: Page, id: string) => osoba(page, id).evaluate((e) => {
  const r = e.getBoundingClientRect();
  return e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
});

test('górna belka: logo i menu z lewej, szukanie z prawej', async ({ page }) => {
  await wejdz(page);
  const logo = page.getByRole('button', { name: 'Krzaczek', exact: true });
  const l = await pole(logo);
  expect([l.x < 30, l.y < 20, l.height >= 40]).toEqual([true, true, true]);
  expect(await logo.locator('img').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  const menu = await pole(page.getByRole('navigation'));
  expect([menu.y, menu.width]).toEqual([0, 1440]);
  const szukaj = await pole(page.getByPlaceholder('Szukaj osoby'));
  expect(szukaj.y + szukaj.height).toBeLessThan(menu.height);
  await page.getByRole('navigation').getByRole('button', { name: 'Ustawienia' }).click();
  await logo.click();
  await expect(page.getByTestId('mini')).toContainText('Andrzej');
});
test('karta zajmuje prawą połowę, a drzewo ustawia się w lewej', async ({ page }) => {
  const bledy = await wejdz(page, '/#/drzewo/and');
  await stuknij(page, 'and');
  await kartaStoi(page);
  const k = await pole(karta(page));
  const belka = await pole(page.getByRole('navigation'));
  expect([k.x, k.width, k.y]).toEqual([720, 720, belka.height]);
  await page.waitForTimeout(600);
  const o = await pole(osoba(page, 'and'));
  expect(Math.abs(o.x + o.width / 2 - 360)).toBeLessThan(3);
  expect(await odslonieta(page, 'and')).toBe(true);
  for (const n of ['Drzewo', 'Klepsydra', 'Wachlarz']) {
    const b = await pole(page.getByRole('group', { name: 'Widok drzewa' }).getByRole('button', { name: n }));
    expect(b.x + b.width).toBeLessThan(720);
  }
  const zoom = await pole(page.getByRole('button', { name: 'Pokaż całość' }));
  expect(zoom.x + zoom.width).toBeLessThan(720);
  await bezPrzewijania(page);
  expect(bledy).toEqual([]);
});
test('drzewo i karta pokazują zawsze tę samą osobę', async ({ page }) => {
  await wejdz(page, '/#/drzewo/and/osoba/and');
  await stuknij(page, 'zyg');
  await expect(tytul(page)).toHaveText('Zygmunt Maliszewski');
  await expect(page.locator('.os.on')).toHaveAttribute('data-p', 'zyg');
  await karta(page).getByRole('button', { name: /Irena Kalinowska ?żona/ }).click();
  await expect(page.locator('.os.on')).toHaveAttribute('data-p', 'ire');
  await page.getByPlaceholder('Szukaj osoby').fill('Helena');
  await page.locator('.hits').getByRole('button', { name: /Helena Wrona/ }).click();
  await expect(tytul(page)).toHaveText('Helena Wrona');
  await expect(page.locator('.os.on')).toHaveAttribute('data-p', 'hel');
  await karta(page).getByRole('button', { name: 'Zamknij kartę' }).click();
  await expect(karta(page)).toBeHidden();
  await expect(page.getByTestId('mini')).toContainText('Helena Wrona');
  await page.waitForTimeout(600);
  const o = await pole(osoba(page, 'hel'));
  expect(Math.abs(o.x + o.width / 2 - 720)).toBeLessThan(3);
});
test('bez karty drzewo bierze całą wysokość, a pasków w rogach nie dotyka', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 760 });
  await wejdz(page, '/#/drzewo/and');
  await page.waitForTimeout(600);
  const osoby = await page.locator('.os').evaluateAll((o) => o.map((x) => { const { left, top, right, bottom } = x.getBoundingClientRect(); return { left, top, right, bottom }; }));
  const wys = Math.max(...osoby.map((o) => o.bottom)) - Math.min(...osoby.map((o) => o.top));
  expect(wys).toBeGreaterThan(590);
  for (const x of [page.getByTestId('mini'), page.getByRole('group', { name: 'Widok drzewa' })]) {
    const b = await pole(x);
    expect(osoby.filter((o) => o.left < b.x + b.width && b.x < o.right && o.top < b.y + b.height && b.y < o.bottom)).toEqual([]);
  }
});
test('Escape zamyka kartę', async ({ page }) => {
  await wejdz(page, '/#/drzewo/and/osoba/and');
  await expect(karta(page)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(karta(page)).toBeHidden();
});
test('Dokumenty i Ustawienia korzystają z szerokości', async ({ page }) => {
  await wejdz(page, '/#/dokumenty/l:Album');
  const kafle = await page.getByTestId('skan').evaluateAll((k) => new Set(k.map((x) => x.getBoundingClientRect().left)).size);
  expect(kafle).toBeGreaterThanOrEqual(6);
  await page.goto('/#/ustawienia');
  const a = await pole(page.locator('.karta', { has: page.getByRole('heading', { name: 'Wielkość tekstu' }) }));
  const b = await pole(page.locator('.karta', { has: page.getByRole('heading', { name: 'Konto', exact: true }) }));
  expect(b.x).toBeGreaterThan(a.x + a.width);
  await bezPrzewijania(page);
});
for (const szer of [1000, 1920]) test(`${szer} px z największym tekstem: nic się nie zderza`, async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('krzaczek:tekst', 'najwiekszy'));
  await page.setViewportSize({ width: szer, height: 700 });
  await wejdz(page, '/#/drzewo/and/osoba/and');
  const zderzenia = await page.evaluate(() => {
    const r = [...document.querySelectorAll('nav button, .gora .pole, .gora .tabs, .zoom button')].map((e) => [e.textContent || e.className, e.getBoundingClientRect()] as const);
    return r.flatMap(([a, x], i) => r.slice(i + 1).filter(([, y]) => x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1).map(([b]) => `${a} / ${b}`));
  });
  expect(zderzenia).toEqual([]);
  expect(await page.locator('nav button, .gora .tabs button, .panel button').evaluateAll((b) => b.filter((x) => x.scrollWidth > x.clientWidth + 1).map((x) => x.textContent))).toEqual([]);
  await bezPrzewijania(page);
});
