import { expect, test } from '@playwright/test';

// Telefon może pobierać ikonę bez ciasteczek, a wtedy Cloudflare Access by ją zatrzymał. Dlatego jest częścią strony.
test('ikona na ekran telefonu jest wbudowana w stronę, kwadratowa i bez przezroczystości', async ({ page }) => {
  await page.goto('/');
  const ikona = page.locator('link[rel="apple-touch-icon"]');
  await expect(ikona).toHaveAttribute('href', /^data:image\/png;base64,/);
  const x = await page.evaluate(async (src) => {
    const i = new Image();
    i.src = src;
    await i.decode();
    const c = Object.assign(document.createElement('canvas'), { width: i.width, height: i.height }).getContext('2d')!;
    c.drawImage(i, 0, 0);
    const d = c.getImageData(0, 0, i.width, i.height).data;
    let dziury = 0;
    for (let k = 3; k < d.length; k += 4) if (d[k] !== 255) dziury++;
    return [i.width, i.height, dziury];
  }, (await ikona.getAttribute('href', { timeout: 1000 }))!);
  expect(x).toEqual([180, 180, 0]);
});
