import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

/* iPhone pobiera ikonę bez ciasteczek, więc z naszego adresu zatrzymałby ją Cloudflare Access,
   a wbudowanej w stronę nie pokazuje. Leży więc w publicznym repozytorium, a strona wpuszcza stamtąd tylko ten plik. */
const PLIK = 'src/strona/public/apple-touch-icon.png';
const ADRES = `https://raw.githubusercontent.com/kuborgc6/krzaczek/main/${PLIK}`;

test('ikona na ekran telefonu jest spoza Cloudflare, kwadratowa i bez przezroczystości', async ({ page }) => {
  await page.route('https://raw.githubusercontent.com/**', (r) =>
    r.fulfill({ body: readFileSync(PLIK), contentType: 'image/png', headers: { 'Access-Control-Allow-Origin': '*' } }));
  await page.goto('/');
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('href', ADRES);
  const wczytaj = (src: string) => page.evaluate(async (s) => {
    const i = new Image();
    i.crossOrigin = 'anonymous';
    i.src = s;
    try { await i.decode(); } catch { return null; }
    const c = Object.assign(document.createElement('canvas'), { width: i.width, height: i.height }).getContext('2d')!;
    c.drawImage(i, 0, 0);
    const d = c.getImageData(0, 0, i.width, i.height).data;
    let dziury = 0;
    for (let k = 3; k < d.length; k += 4) if (d[k] !== 255) dziury++;
    return [i.width, i.height, dziury];
  }, src);
  expect(await wczytaj(ADRES)).toEqual([180, 180, 0]);
  expect(await wczytaj(ADRES.replace('apple-touch-icon', 'inny'))).toBeNull();
});
