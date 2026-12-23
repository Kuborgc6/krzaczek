import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  timeout: 20_000,
  expect: { timeout: 4000 },
  reporter: 'line',
  use: { baseURL: 'http://localhost:4173', trace: 'off', locale: 'pl-PL', actionTimeout: 4000 },
  projects: [
    { name: 'komputer', use: { viewport: { width: 1280, height: 800 } } },
    { name: 'telefon', use: { viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true } },
  ],
  webServer: { command: 'node e2e/serwer.ts', url: 'http://localhost:4173/zdrowie', reuseExistingServer: false },
});
