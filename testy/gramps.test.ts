import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { BladGrampsa, Gramps } from '../src/serwer/gramps.ts';
import { udawany, type Udawany } from './udawany.ts';
import { maliszewscy } from './zmyslone.ts';

let u: Udawany;
let g: Gramps;
beforeAll(async () => { u = await udawany(maliszewscy(), { startowa: 'and' }); });
beforeEach(() => { Object.assign(u.stan, { awaria: false, wolno: 0, bezLimitu: true }); g = new Gramps(u.url, { odstepMs: 0 }); });
afterAll(async () => {
  expect(u.stan.nieznane).toEqual([]);
  await u.zamknij();
});
const rodzaj = (p: Promise<unknown>) => p.then(() => 'udało się', (e) => (e instanceof BladGrampsa ? e.rodzaj : String(e)));

test('trzy osoby naraz: wszystkie wchodzą, co ponad sekundę, bez odmowy', async () => {
  u.stan.bezLimitu = false;
  u.stan.tokenyO.length = 0;
  const g = new Gramps(u.url);
  const r = await Promise.all([g.zaloguj('jj', 'krzaczek-test'), g.zaloguj('tata', 'ogrod-test'), g.zaloguj('gosc', 'gosc-test')]);
  expect(r.map((x) => [x.konto.admin, x.konto.prywatne])).toEqual([[true, true], [false, true], [false, false]]);
  const [a, b, c] = u.stan.tokenyO as [number, number, number];
  expect(Math.min(b - a, c - b)).toBeGreaterThanOrEqual(1000);
  expect(u.stan.odmowy429).toBe(0);
}, 10_000);
test('odmowa 429 jest ponawiana', async () => {
  u.stan.bezLimitu = false;
  await g.zaloguj('jj', 'krzaczek-test').catch(() => {});
  const g2 = new Gramps(u.url, { odstepMs: 700 });
  expect(await rodzaj(g2.zaloguj('tata', 'ogrod-test'))).toBe('udało się');
}, 10_000);
test('złe hasło, wyłączone konto', async () => {
  expect(await rodzaj(g.zaloguj('jj', 'x'))).toBe('haslo');
  expect(await rodzaj(g.zaloguj('byly', 'byly-test'))).toBe('konto');
});
test('odświeżenie i nieważne tokeny', async () => {
  const { odswiezanie } = await g.zaloguj('jj', 'krzaczek-test');
  expect(await g.odswiez(odswiezanie)).toMatchObject({ admin: true, prywatne: true });
  expect(await rodzaj(g.odswiez('a.b.c'))).toBe('sesja');
  expect(await rodzaj(g.listy('a.b.c'))).toBe('sesja');
});
test('awaria, brak połączenia i zbyt wolna odpowiedź', async () => {
  u.stan.awaria = true;
  expect(await rodzaj(g.zaloguj('jj', 'krzaczek-test'))).toBe('niedostepny');
  u.stan.awaria = false;
  expect(await rodzaj(new Gramps('http://127.0.0.1:1', { odstepMs: 0 }).zaloguj('jj', 'x'))).toBe('niedostepny');
  u.stan.wolno = 300;
  expect(await rodzaj(new Gramps(u.url, { odstepMs: 0, limitCzasuMs: 50 }).zaloguj('jj', 'x'))).toBe('niedostepny');
});
test('listy i osoba startowa', async () => {
  const { konto } = await g.zaloguj('jj', 'krzaczek-test');
  const { listy, startowa } = await g.listy(konto.dostep);
  expect([startowa, listy.people.length, listy.media.length]).toEqual(['and', 22, 8]);
});
test('pliki: rozmiary, brak, dziwny identyfikator', async () => {
  const { konto } = await g.zaloguj('jj', 'krzaczek-test');
  u.stan.zapytania.length = 0;
  for (const r of ['miniatura', 'duza', 'oryginal'] as const) await (await g.plik(konto.dostep, 'm1', r)).arrayBuffer();
  expect(u.stan.zapytania).toEqual(['GET /api/media/m1/thumbnail/400', 'GET /api/media/m1/thumbnail/1600', 'GET /api/media/m1/file']);
  expect(await rodzaj(g.plik(konto.dostep, 'nie-ma', 'miniatura'))).toBe('brak');
  u.stan.zapytania.length = 0;
  for (const id of ['../people', 'a/b', '', 'x'.repeat(65), '%2e%2e']) expect(await rodzaj(g.plik(konto.dostep, id, 'oryginal'))).toBe('brak');
  expect(u.stan.zapytania).toEqual([]);
});
