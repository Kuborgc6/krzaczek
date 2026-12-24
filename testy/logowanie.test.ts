import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { postaw, type Postawiona } from './postaw.ts';

let p: Postawiona;
beforeEach(async () => { p = await postaw(); });
afterEach(() => p.zamknij());

test('logowanie ustawia bezpieczne ciasteczko, wylogowanie kończy sesję', async () => {
  const r = await p.zaloguj('tata', 'ogrod-test');
  expect(r.status).toBe(204);
  const c = r.headers.get('set-cookie')!;
  expect(c).toMatch(/^__Host-krzaczek=[\w-]{43};/);
  for (const x of ['HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/', 'Max-Age=7776000']) expect(c).toContain(x);
  const ciastko = c.split(';')[0]!;
  expect(await (await p.pytaj('/api/ja', ciastko)).json()).toEqual({ login: 'tata', admin: false, zapis: false, wersja: 'test' });
  expect((await p.pytaj('/api/wylogowanie', ciastko, { method: 'POST' })).status).toBe(204);
  expect((await p.pytaj('/api/ja', ciastko)).status).toBe(401);
});
test('każde wejście przedłuża ciasteczko', async () => {
  const c = (await p.zaloguj('tata', 'ogrod-test')).headers.get('set-cookie')!.split(';')[0]!;
  const nowe = (await p.pytaj('/api/ja', c)).headers.get('set-cookie');
  expect(nowe).toContain(`${c};`);
  expect(nowe).toContain('Max-Age=7776000');
  expect((await p.pytaj('/api/ja')).headers.get('set-cookie')).toBeNull();
});
test('strona zawsze sprawdza, czy jest nowsza, a brak pliku programu to 404', async () => {
  for (const s of ['/', '/index.html', '/cokolwiek']) expect([s, (await p.pytaj(s)).headers.get('cache-control')]).toEqual([s, 'no-cache']);
  const r = await p.pytaj('/assets/nie-ma.js');
  expect([r.status, r.headers.get('cache-control')]).toEqual([404, null]);
});
test('bez logowania 401', async () => { expect((await p.pytaj('/api/ja')).status).toBe(401); });
test('złe hasło i wyłączone konto', async () => {
  const r = await p.zaloguj('tata', 'zle');
  expect([r.status, await r.json()]).toEqual([401, { blad: 'Zły login lub hasło. Sprawdź, czy nie jest włączony Caps Lock.' }]);
  const b = await p.zaloguj('byly', 'byly-test');
  expect([b.status, await b.json()]).toEqual([403, { blad: 'To konto jest wyłączone. Odezwij się do administratora.' }]);
});
test('pięć złych prób blokuje jeden login na 15 minut', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  for (let i = 0; i < 5; i++) expect((await p.zaloguj('tata', 'zle')).status).toBe(401);
  const r = await p.zaloguj(' Tata ', 'ogrod-test');
  expect([r.status, await r.json()]).toEqual([429, { blad: 'Za dużo prób. Spróbuj za 15 minut.' }]);
  expect((await p.zaloguj('jj', 'krzaczek-test')).status).toBe(204);
  vi.setSystemTime(Date.now() + 15 * 60_000 + 1);
  expect((await p.zaloguj('tata', 'ogrod-test')).status).toBe(204);
  vi.useRealTimers();
});
test('Gramps nie działa: 503 i sesja zostaje', async () => {
  const ciastko = (await p.zaloguj('tata', 'ogrod-test')).headers.get('set-cookie')!.split(';')[0]!;
  p.gramps.stan.awaria = true;
  const r = await p.zaloguj('jj', 'krzaczek-test');
  expect([r.status, await r.json()]).toEqual([503, { blad: 'Drzewo jest chwilowo niedostępne. Spróbuj za kilka minut.' }]);
  expect((await p.pytaj('/api/ja', ciastko)).status).toBe(200);
});
test('obca strona nie zaloguje ani nie wyloguje', async () => {
  const tresc = JSON.stringify({ login: 'tata', haslo: 'ogrod-test' });
  const obce = { Origin: 'https://zla.example', 'Sec-Fetch-Site': 'cross-site', 'Content-Type': 'application/json' };
  expect((await p.pytaj('/api/logowanie', '', { method: 'POST', body: tresc, headers: obce })).status).toBe(403);
  expect((await p.pytaj('/api/wylogowanie', '', { method: 'POST', headers: obce })).status).toBe(403);
  const przezTunel = { Origin: 'https://drzewo.example', Host: 'drzewo.example', 'Content-Type': 'application/json' };
  expect((await p.pytaj('/api/logowanie', '', { method: 'POST', body: tresc, headers: przezTunel })).status).toBe(204);
});
test('dziwna treść żądania to 400, nie awaria', async () => {
  for (const body of ['{', 'null', '{"login":1,"haslo":[]}', '{"login":"","haslo":""}'])
    expect((await p.pytaj('/api/logowanie', '', { method: 'POST', body, headers: { 'Content-Type': 'application/json' } })).status).toBe(400);
});
test('hasło nie trafia do dziennika', async () => {
  const log = (['log', 'error', 'warn', 'info'] as const).map((k) => vi.spyOn(console, k).mockImplementation(() => {}));
  await p.zaloguj('tata', 'tajne-haslo-1');
  p.gramps.stan.awaria = true;
  await p.zaloguj('tata', 'tajne-haslo-1');
  expect(JSON.stringify(log.map((l) => l.mock.calls))).not.toContain('tajne');
  log.forEach((l) => l.mockRestore());
});
