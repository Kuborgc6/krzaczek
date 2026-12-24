import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { postaw, type Postawiona } from './postaw.ts';

let p: Postawiona;
beforeEach(async () => { p = await postaw(undefined, 30); });
afterEach(async () => { vi.useRealTimers(); await p.zamknij(); });
const wejdz = async (login: string, haslo: string) => (await p.zaloguj(login, haslo)).headers.get('set-cookie')!.split(';')[0]!;
const zmien = (c: string, obecne: unknown, nowe: unknown, naglowki = {}) =>
  p.pytaj('/api/haslo', c, { method: 'POST', body: JSON.stringify({ obecne, nowe }), headers: { 'Content-Type': 'application/json', ...naglowki } });
const ja = async (c: string) => (await p.pytaj('/api/ja', c)).status;

test('zmiana hasła: to urządzenie zostaje, pozostałe wypadają, inni bez zmian', async () => {
  const [telefon, komputer, brat] = [await wejdz('tata', 'ogrod-test'), await wejdz('tata', 'ogrod-test'), await wejdz('jj', 'krzaczek-test')];
  const r = await zmien(telefon, 'ogrod-test', 'nowe haslo taty');
  expect([r.status, await r.json()]).toEqual([200, { zalogowany: true }]);
  expect(await ja(komputer)).toBe(401);
  expect(await ja(brat)).toBe(200);
  // Dostęp wygasł, więc sesja żyje tylko wtedy, gdy zapisała się z nowym tokenem.
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 3600_000 });
  expect(await ja(telefon)).toBe(200);
  expect((await p.zaloguj('tata', 'ogrod-test')).status).toBe(401);
  expect((await p.zaloguj('tata', 'nowe haslo taty')).status).toBe(204);
});
test('złe obecne hasło niczego nie zmienia i podlega blokadzie', async () => {
  const c = await wejdz('tata', 'ogrod-test');
  for (let i = 0; i < 5; i++) {
    const r = await zmien(c, 'pomylka', 'nowe haslo taty');
    expect(r.status).toBe(400);
    expect((await r.json() as { blad: string }).blad).toContain('Obecne hasło');
  }
  expect((await zmien(c, 'ogrod-test', 'nowe haslo taty')).status).toBe(429);
  expect(p.gramps.stan.konta.tata!.haslo).toBe('ogrod-test');
  expect(await ja(c)).toBe(200);
});
test('za krótkie, takie samo i dziwne hasła nie dochodzą do Grampsa', async () => {
  const c = await wejdz('tata', 'ogrod-test');
  for (const [a, b] of [['ogrod-test', 'krotkie'], ['ogrod-test', 'ogrod-test'], ['', 'nowe haslo taty'], ['ogrod-test', 5], ['ogrod-test', 'x'.repeat(201)]])
    expect((await zmien(c, a, b)).status).toBe(400);
  expect((await p.pytaj('/api/haslo', c, { method: 'POST', body: '{' })).status).toBe(400);
  expect(p.gramps.stan.zapytania.some((x) => x.includes('password'))).toBe(false);
});
test('bez sesji i z obcej strony nie da się zmienić hasła', async () => {
  expect((await zmien('', 'ogrod-test', 'nowe haslo taty')).status).toBe(401);
  expect((await zmien(await wejdz('tata', 'ogrod-test'), 'ogrod-test', 'nowe haslo taty', { 'Sec-Fetch-Site': 'cross-site' })).status).toBe(403);
});
test('starszy Gramps bez nowych tokenów: hasło zmienione, trzeba wejść od nowa', async () => {
  const c = await wejdz('tata', 'ogrod-test');
  p.gramps.stan.bezTokenow = true;
  expect(await (await zmien(c, 'ogrod-test', 'nowe haslo taty')).json()).toEqual({ zalogowany: false });
  expect(await ja(c)).toBe(401);
});
test('awaria w trakcie: mówimy, że nie wiadomo, sesja zostaje', async () => {
  await p.zamknij();
  p = await postaw();
  const c = await wejdz('tata', 'ogrod-test');
  p.gramps.stan.awaria = true;
  const r = await zmien(c, 'ogrod-test', 'nowe haslo taty');
  expect(r.status).toBe(503);
  expect((await r.json() as { blad: string }).blad).toContain('Nie wiadomo');
  p.gramps.stan.awaria = false;
  expect(await ja(c)).toBe(200);
});
test('hasła nie trafiają do dziennika', async () => {
  const wpisy: unknown[] = [];
  for (const k of ['log', 'warn', 'error'] as const) vi.spyOn(console, k).mockImplementation((...a) => void wpisy.push(...a));
  const c = await wejdz('tata', 'ogrod-test');
  await zmien(c, 'pomylka-x', 'nowe haslo taty');
  await zmien(c, 'ogrod-test', 'nowe haslo taty');
  vi.restoreAllMocks();
  expect(JSON.stringify(wpisy)).not.toMatch(/pomylka-x|nowe haslo|ogrod-test/);
});
