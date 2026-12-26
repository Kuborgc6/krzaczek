import { expect, test } from '@playwright/test';
import { wejdz } from './pomoc.ts';

test.beforeEach(({}, t) => test.skip(t.project.name !== 'telefon', 'układ na telefon'));

test('dolne menu ma trzy równe przyciski, bez logo i napisu', async ({ page }) => {
  await wejdz(page);
  for (const ekran of ['Drzewo', 'Dokumenty', 'Ustawienia']) {
    await page.getByRole('navigation').getByRole('button', { name: ekran }).click();
    await expect(page.locator('.logo')).toBeHidden();
    await expect(page.getByText('Krzaczek', { exact: true })).toBeHidden();
    const b = await page.locator('nav button').evaluateAll((l) => l.map((x) => x.getBoundingClientRect().width).filter(Boolean));
    expect(b.length).toBe(3);
    expect(Math.max(...b) - Math.min(...b)).toBeLessThan(1);
  }
});
