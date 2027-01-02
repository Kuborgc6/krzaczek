import { expect, test } from '@playwright/test';
import { bezPrzewijania, karta, osoba, stuknij, wejdz } from './pomoc.ts';

const mini = (p: import('@playwright/test').Page) => p.getByTestId('mini');

test('złe hasło: komunikat, login zostaje', async ({ page }, t) => {
  await page.goto('/');
  await page.getByLabel('Login').fill(`ktos-${t.project.name}`);
  await page.getByLabel('Hasło').fill('zle');
  await page.getByRole('button', { name: 'Wejdź' }).click();
  await expect(page.getByRole('alert')).toContainText('Zły login lub hasło');
  await expect(page.getByLabel('Login')).toHaveValue(`ktos-${t.project.name}`);
  await bezPrzewijania(page);
});
test('chodzenie po drzewie, wstecz i karta', async ({ page }) => {
  const bledy = await wejdz(page);
  await expect(mini(page)).toContainText('Andrzej Maliszewski');
  await stuknij(page, 'zyg');
  await expect(mini(page)).toContainText('Zygmunt Maliszewski');
  await stuknij(page, 'zyg');
  await expect(karta(page)).toBeVisible();
  await page.goBack();
  await expect(karta(page)).toBeHidden();
  await expect(mini(page)).toContainText('Zygmunt Maliszewski');
  await bezPrzewijania(page);
  expect(bledy).toEqual([]);
});
test('przeciągnięcie przesuwa i nikogo nie wybiera', async ({ page }) => {
  await wejdz(page);
  await page.waitForTimeout(500);
  const przed = (await osoba(page, 'and').boundingBox())!;
  await page.mouse.move(przed.x + 40, przed.y + 40);
  await page.mouse.down();
  await page.mouse.move(przed.x + 90, przed.y + 100, { steps: 6 });
  await page.mouse.up();
  const po = (await osoba(page, 'and').boundingBox())!;
  expect(Math.abs(po.x - przed.x - 50)).toBeLessThan(12);
  await expect(mini(page)).toContainText('Andrzej');
  await expect(karta(page)).toBeHidden();
});
test('trzy widoki i strony rodziny', async ({ page }) => {
  await wejdz(page);
  await page.getByRole('button', { name: 'Klepsydra' }).click();
  await expect(osoba(page, 'ant')).toBeVisible();
  await page.getByRole('button', { name: 'Po kądzieli' }).click();
  await expect(osoba(page, 'ant')).toHaveCount(0);
  await expect(osoba(page, 'fra')).toBeVisible();
  await page.getByRole('button', { name: 'Po mieczu' }).click();
  await expect(osoba(page, 'fra')).toHaveCount(0);
  await page.getByRole('button', { name: 'Wachlarz' }).click();
  await expect(osoba(page, 'ant')).toHaveCount(1);
  await expect(page.getByText('Po mieczu')).toBeVisible();
  await bezPrzewijania(page);
});
test('rodzeństwo rozwija się ze stosu', async ({ page }) => {
  await wejdz(page, '/#/drzewo/zyg');
  await expect(osoba(page, 'joz')).toHaveCount(0);
  await page.getByRole('button', { name: /Rodzeństwo/ }).focus();
  await page.keyboard.press('Enter');
  await expect(osoba(page, 'joz')).toHaveCount(1);
});
test('klawiatura wybiera osobę', async ({ page }) => {
  await wejdz(page);
  await osoba(page, 'ire').focus();
  await page.keyboard.press('Enter');
  await expect(mini(page)).toContainText('Irena Kalinowska');
});
test('przyciski mają co najmniej 40 px', async ({ page }) => {
  await wejdz(page);
  const male = await page.evaluate(() => [...document.querySelectorAll('button, input, a')].filter((e) => !e.closest('.scena'))
    .map((e) => [e.textContent || e.getAttribute('aria-label'), e.getBoundingClientRect()] as const)
    .filter(([, r]) => r.width && (r.height < 40 || r.width < 40)).map(([t]) => t));
  expect(male).toEqual([]);
});
test('Gramps nie działa: komunikat i ponowienie bez logowania', async ({ page }) => {
  let awaria = true;
  await page.route('**/api/drzewo', (r) => (awaria ? r.fulfill({ status: 503, json: { blad: 'x' } }) : r.continue()));
  await page.goto('/');
  await page.getByLabel('Login').fill('tata');
  await page.getByLabel('Hasło').fill('ogrod-test');
  await page.getByRole('button', { name: 'Wejdź' }).click();
  await expect(page.getByText('Drzewo jest chwilowo niedostępne')).toBeVisible();
  awaria = false;
  await page.getByRole('button', { name: 'Spróbuj ponownie' }).click();
  await expect(mini(page)).toContainText('Andrzej');
});
test('puste drzewo', async ({ page }) => {
  await page.route('**/api/drzewo', (r) => r.fulfill({ json: { start: null, osoby: [], zwiazki: [], materialy: [], foldery: [] } }));
  await wejdz(page);
  await expect(page.getByText('W drzewie nie ma jeszcze nikogo. Dodaj pierwszą osobę w Grampsie.')).toBeVisible();
});
test('ostatnia osoba jest zapamiętana, a zły adres nie psuje strony', async ({ page }) => {
  await wejdz(page, '/#/drzewo/nie-ma-takiej');
  await expect(mini(page)).toContainText('Andrzej');
  await stuknij(page, 'zyg');
  await expect(mini(page)).toContainText('Zygmunt');
  await page.goto('about:blank');
  await page.goto('/');
  await expect(mini(page)).toContainText('Zygmunt');
});
test('plakietki ślubów leżą pod kartami, każda po swojej stronie', async ({ page }) => {
  await wejdz(page);
  await page.waitForTimeout(500);
  const srodek = (await osoba(page, 'and').boundingBox())!;
  const p1 = (await page.getByText('1. ślub 1978').boundingBox())!;
  const p2 = (await page.getByText('2. ślub 1993').boundingBox())!;
  expect(p1.y).toBeGreaterThanOrEqual(srodek.y + srodek.height - 2);
  expect(p1.x + p1.width).toBeLessThan(p2.x);
});
test('niezalogowany widzi logowanie, nawet gdy najpierw przyjdzie wiadomość o awarii', async ({ page }) => {
  await page.route('**/api/ja', async (r) => { await new Promise((x) => setTimeout(x, 300)); await r.continue(); });
  await page.route('**/api/drzewo', (r) => r.fulfill({ status: 503, json: { blad: 'x' } }));
  await page.goto('/');
  await expect(page.getByLabel('Login')).toBeVisible();
});
test('wygasłe wejście przez Cloudflare: przycisk otwiera stronę od nowa', async ({ page }) => {
  await wejdz(page);
  let wygaslo = true;
  await page.route('**/api/**', (r) => (wygaslo ? r.fulfill({ status: 302, headers: { location: 'https://logowanie.example/' } }) : r.continue()));
  await page.reload();
  await expect(page.getByText('Trzeba jeszcze raz potwierdzić wejście')).toBeVisible();
  let strona = 0;
  page.on('request', (r) => { if (r.isNavigationRequest()) strona++; });
  wygaslo = false;
  await page.getByRole('button', { name: 'Wejdź ponownie' }).click();
  await expect(mini(page)).toContainText('Andrzej');
  expect(strona).toBe(1);
});
test('telefon bokiem: wybrana osoba widoczna i niczym nie zasłonięta', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await wejdz(page);
  for (const typ of ['Klepsydra', 'Drzewo']) {
    await page.getByRole('button', { name: typ, exact: true }).first().click();
    await page.waitForTimeout(500);
    const wolna = await osoba(page, 'and').evaluate((e) => {
      const r = e.getBoundingClientRect();
      return [r.top + 3, r.bottom - 3].every((y) => e.contains(document.elementFromPoint(r.left + r.width / 2, y)));
    });
    expect(wolna, typ).toBe(true);
  }
  await page.screenshot({ path: `.superpowers/bokiem-${test.info().project.name}.png` });
});
test('ponowne stuknięcie w menu nie zapycha przycisku wstecz', async ({ page }) => {
  await wejdz(page);
  await page.getByRole('button', { name: 'Dokumenty' }).click();
  for (let i = 0; i < 3; i++) await page.getByRole('navigation').getByRole('button', { name: 'Dokumenty' }).click();
  await page.goBack();
  await expect(mini(page)).toContainText('Andrzej');
});

// Odczyt pamięci w tej samej chwili, w której ekran pokazuje nową osobę.
test('oglądana osoba zapisuje się razem z ekranem, nie chwilę po nim', async ({ page }) => {
  await wejdz(page, '/#/drzewo/and');
  await osoba(page, 'zyg').focus();
  const wynik = page.evaluate(() => new Promise<string>((ok) => {
    new MutationObserver((_, o) => { if (document.querySelector('.mini b')!.textContent!.includes('Zygmunt')) { o.disconnect(); ok(JSON.stringify(Object.values(localStorage))); } })
      .observe(document.querySelector('.mini')!, { subtree: true, characterData: true, childList: true });
  }));
  await page.waitForTimeout(100);
  await page.keyboard.press('Enter');
  expect(await wynik).toContain('zyg');
});

for (const tekst of ['sredni', 'najwiekszy']) test(`dwuczłonowe nazwisko nie chowa roku pod znaczkiem, tekst: ${tekst}`, async ({ page }) => {
  await page.addInitScript((t) => localStorage.setItem('krzaczek:tekst', t), tekst);
  await page.route('**/api/drzewo', async (r) => {
    const o = await r.fetch();
    if (!o.ok()) return r.fulfill({ response: o });
    const d = (await o.json()) as { osoby: { id: string; nazwisko: string }[] };
    d.osoby.find((x) => x.id === 'zyg')!.nazwisko = 'Kwiatkowska-Maliszewska';
    await r.fulfill({ json: d });
  });
  await wejdz(page, '/#/drzewo/and');
  // Znaczek „+N” zakrywa 15 ze 132 px karty.
  const gdzieRok = await osoba(page, 'zyg').evaluate((e) => {
    const k = e.getBoundingClientRect();
    return (e.querySelector('small')!.getBoundingClientRect().bottom - k.top) / k.height;
  });
  expect(gdzieRok).toBeLessThanOrEqual(117.5 / 132);
});
