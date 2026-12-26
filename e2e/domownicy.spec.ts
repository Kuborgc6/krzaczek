import { expect, test as baza, type Page } from '@playwright/test';
import { bezPrzewijania, wejdz } from './pomoc.ts';
import { postawRodzine } from './rodzina.ts';

type Serwer = Awaited<ReturnType<typeof postawRodzine>>;
const test = baza.extend<{ serwer: Serwer }>({
  serwer: async ({}, use) => { const s = await postawRodzine({ zapis: true }); await use(s); await s.zamknij(); },
  baseURL: async ({ serwer }, use) => { await use(serwer.url); },
});
const konto = (page: Page, login: string) => page.locator(`[data-konto="${login}"]`);
const karta = (page: Page) => page.getByTestId('domownicy');

test('nowy domownik: hasło pokazane raz, osoba wchodzi na swoje konto', async ({ page, browser, serwer }) => {
  const bledy = await wejdz(page, '/#/ustawienia', 'jj', 'krzaczek-test');
  await expect(konto(page, 'jj')).toContainText('to Ty');
  await expect(konto(page, 'jj').getByRole('button')).toHaveCount(0);
  await karta(page).getByRole('button', { name: 'Dodaj domownika' }).click();
  await karta(page).getByLabel('Imię').fill('Łucja Żak');
  await expect(karta(page).getByLabel('Login')).toHaveValue('lucja');
  const haslo = await karta(page).getByLabel('Hasło na start').inputValue();
  expect(haslo.length).toBeGreaterThan(10);
  await karta(page).getByRole('button', { name: 'Załóż konto' }).click();
  await expect(karta(page).getByTestId('dane-wejscia')).toContainText(haslo);
  await expect(karta(page).getByTestId('dane-wejscia')).toContainText('Cloudflare');
  await bezPrzewijania(page);
  await karta(page).getByRole('button', { name: 'Gotowe' }).click();
  await expect(page.getByText(haslo)).toHaveCount(0);
  await expect(konto(page, 'lucja')).toContainText('Łucja Żak');
  const c = await browser.newContext({ baseURL: serwer.url, viewport: page.viewportSize() });
  const l = await c.newPage();
  await wejdz(l, '/#/ustawienia', 'lucja', haslo);
  await expect(l.getByTestId('domownicy')).toHaveCount(0);
  await c.close();
  expect(bledy).toEqual([]);
});
test('zapomniane hasło, zmiana roli i wyłączenie w dwóch krokach', async ({ page, serwer }) => {
  await wejdz(page, '/#/ustawienia', 'jj', 'krzaczek-test');
  const tata = konto(page, 'tata');
  await tata.getByRole('button', { name: /^Zmień/ }).click();
  await tata.getByRole('button', { name: 'Ustaw nowe hasło' }).click();
  await tata.getByLabel('Nowe hasło').fill('krotkie');
  await tata.getByRole('button', { name: 'Zapisz hasło' }).click();
  await expect(tata.getByRole('alert').filter({ hasText: /./ })).toContainText('co najmniej 8');
  await tata.getByRole('button', { name: 'Wylosuj inne' }).click();
  const haslo = await tata.getByLabel('Nowe hasło').inputValue();
  await tata.getByRole('button', { name: 'Zapisz hasło' }).click();
  await expect(tata.getByTestId('dane-wejscia')).toContainText(haslo);
  expect(serwer.stan.konta.tata!.haslo).toBe(haslo);
  await tata.getByRole('button', { name: 'Gotowe' }).click();

  await tata.getByRole('button', { name: /^Zmień/ }).click();
  await tata.getByRole('button', { name: 'Tylko ogląda' }).click();
  await expect.poll(() => serwer.stan.konta.tata!.rola).toBe(1);
  await expect(tata).toContainText('Tylko ogląda');
  await tata.getByRole('button', { name: /^Zmień/ }).click();
  await tata.getByRole('button', { name: 'Wyłącz konto' }).click();
  expect(serwer.stan.konta.tata!.rola).toBe(1);
  await tata.getByRole('button', { name: 'Tak, wyłącz' }).click();
  await expect(tata).toContainText('Wyłączone');
  await tata.getByRole('button', { name: /^Zmień/ }).click();
  await tata.getByRole('button', { name: 'Dodaje i proponuje' }).click();
  await expect.poll(() => serwer.stan.konta.tata!.rola).toBe(3);
});
test('konta mieszczą się przy największym tekście', async ({ page }) => {
  await wejdz(page, '/#/ustawienia', 'jj', 'krzaczek-test');
  await page.getByRole('button', { name: 'Największy' }).click();
  await konto(page, 'tata').getByRole('button', { name: /^Zmień/ }).click();
  await bezPrzewijania(page);
  await konto(page, 'tata').getByRole('button', { name: 'Ustaw nowe hasło' }).click();
  await bezPrzewijania(page);
  await karta(page).getByRole('button', { name: 'Dodaj domownika' }).click();
  await bezPrzewijania(page);
  const zle = await karta(page).locator('button').evaluateAll((b) => b.filter((x) => x.getBoundingClientRect().height < 40 || x.scrollWidth > x.clientWidth + 1).map((x) => x.textContent));
  expect(zle).toEqual([]);
});
