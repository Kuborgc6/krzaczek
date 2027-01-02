import { expect, test } from '@playwright/test';
import { bezPrzewijania, karta, wejdz } from './pomoc.ts';

test('wyszukiwarka', async ({ page }) => {
  await wejdz(page);
  const pole = page.getByPlaceholder('Szukaj osoby');
  await pole.fill('lucja');
  await expect(page.getByRole('button', { name: /Łucja Wilk/ })).toBeVisible();
  await pole.fill('rutkowska');
  await expect(page.getByRole('button', { name: /Stefania Maliszewska.*z domu Rutkowska.*1903–1985/ })).toBeVisible();
  await pole.fill('qqq');
  await expect(page.getByText('Nie ma takiej osoby. Sprawdź pisownię albo wpisz samo nazwisko.')).toBeVisible();
  await pole.fill('maliszewska irena');
  await page.getByRole('button', { name: /Irena Kalinowska.*żona: Zygmunt Maliszewski/ }).click();
  await expect(karta(page).getByRole('heading', { level: 1 })).toHaveText('Irena Kalinowska');
  await expect(karta(page).getByText('żona: Zygmunt Maliszewski')).toBeVisible();
});
test('dwa śluby, rozwód, nic do zmieniania', async ({ page }) => {
  const bledy = await wejdz(page, '/#/drzewo/and/osoba/and');
  const k = karta(page);
  await expect(k.getByText('1. ślub, 28 grudnia 1978')).toBeVisible();
  await expect(k.getByText('rozwód w 1990')).toBeVisible();
  await expect(k.getByText(/była żona/)).toHaveCount(1);
  await expect(k.getByText('2. ślub, 5 czerwca 1993')).toBeVisible();
  await expect(k.getByRole('button', { name: /Dodaj|Popraw|Usuń|Zgłoś/ })).toHaveCount(0);
  const t = await k.innerText();
  expect(t.indexOf('Piotr')).toBeLessThan(t.indexOf('2. ślub'));
  expect(t.indexOf('2. ślub')).toBeLessThan(t.indexOf('Michał'));
  await bezPrzewijania(page);
  expect(bledy).toEqual([]);
});
test('braki są nazwane, nie puste', async ({ page }) => {
  await wejdz(page, '/#/drzewo/zuz/osoba/zuz');
  await expect(karta(page).getByText('Drugi rodzic nieznany')).toBeVisible();
  await page.goto('/#/drzewo/luc/osoba/luc');
  await expect(karta(page).getByRole('heading', { level: 1 })).toHaveText('Łucja Wilk');
  await expect(karta(page).getByText('data nieznana').first()).toBeVisible();
});
test('fakty, rodzeństwo przyrodnie, związek bez ślubu', async ({ page }) => {
  await wejdz(page, '/#/drzewo/zyg/osoba/zyg');
  const k = karta(page);
  for (const x of ['Stolarz', 'Służba zasadnicza', 'brat przyrodni, 1922–1990']) await expect(k.getByText(x)).toBeVisible();
  await page.goto('/#/drzewo/mic/osoba/mic');
  await expect(k.getByText('Związek bez ślubu')).toBeVisible();
  await expect(k.getByText(/partnerka/)).toBeVisible();
});
test('z karty do krewnego, do drzewa i z powrotem', async ({ page }, t) => {
  await wejdz(page, '/#/drzewo/and');
  await page.getByTestId('mini').getByRole('button', { name: 'Otwórz' }).click();
  await karta(page).getByRole('button', { name: /Zygmunt Maliszewski ?ojciec/ }).click();
  await expect(karta(page).getByRole('heading', { level: 1 })).toHaveText('Zygmunt Maliszewski');
  await page.goBack();
  await expect(karta(page)).toBeHidden();
  await expect(page.getByTestId('mini')).toContainText('Andrzej');
  await page.goForward();
  await expect(karta(page).getByRole('heading', { level: 1 })).toHaveText('Zygmunt Maliszewski');
  // Na komputerze drzewo stoi obok i samo idzie za kartą.
  await karta(page).getByRole('button', { name: t.project.name === 'telefon' ? 'Pokaż w drzewie' : 'Zamknij kartę' }).click();
  await expect(karta(page)).toBeHidden();
  await expect(page.getByTestId('mini')).toContainText('Zygmunt');
});
test('karta wjeżdża przy otwarciu, a przy przejściu do krewnego stoi', async ({ page }, t) => {
  await wejdz(page, '/#/drzewo/and');
  await page.evaluate(() => { const w = window as unknown as { ruch: string[] }; w.ruch = []; document.addEventListener('animationstart', (e) => { if (e.animationName.startsWith('karta-')) w.ruch.push(e.animationName); }); });
  const ruch = () => page.evaluate(() => (window as unknown as { ruch: string[] }).ruch);
  await page.getByTestId('mini').getByRole('button', { name: 'Otwórz' }).click();
  await expect.poll(ruch).toEqual([t.project.name === 'telefon' ? 'karta-dol' : 'karta-bok']);
  await karta(page).getByRole('button', { name: /Zygmunt Maliszewski ?ojciec/ }).click();
  await expect(karta(page).getByRole('heading', { level: 1 })).toHaveText('Zygmunt Maliszewski');
  expect(await ruch()).toHaveLength(1);
  expect(await page.evaluate(() => [document.scrollingElement!.scrollLeft, document.scrollingElement!.scrollTop, document.body.scrollLeft, document.body.scrollTop])).toEqual([0, 0, 0, 0]);
});
