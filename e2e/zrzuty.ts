/** Zrzuty do obejrzenia okiem: node e2e/zrzuty.ts <katalog>. Wymaga działającego e2e/serwer.ts. */
import { chromium } from '@playwright/test';

const kat = process.argv[2]!;
const b = await chromium.launch();
const strony = ['/#/drzewo/and', '/#/drzewo/and/osoba/ire', '/#/dokumenty', '/#/dokumenty/-/skan/m1', '/#/drzewo/zyg'];
await Promise.all(([['d', 1280, 800], ['m', 390, 780]] as const).map(async ([n, width, height]) => {
  const p = await b.newPage({ viewport: { width, height } });
  await p.goto('http://localhost:4173/');
  await p.screenshot({ path: `${kat}/${n}0.png` });
  await p.getByLabel('Login').fill('tata');
  await p.getByLabel('Hasło').fill('ogrod-test');
  await p.getByRole('button', { name: 'Wejdź' }).click();
  await p.getByRole('navigation').waitFor();
  for (const [i, s] of strony.entries()) {
    await p.goto(`http://localhost:4173${s}`);
    if (i === 4) await p.getByRole('button', { name: 'Klepsydra' }).click();
    await p.waitForTimeout(800);
    await p.screenshot({ path: `${kat}/${n}${i + 1}.png` });
  }
  await p.getByRole('button', { name: 'Wachlarz' }).click();
  await p.waitForTimeout(800);
  await p.screenshot({ path: `${kat}/${n}6.png` });
}));
await b.close();
