import { gunzipSync } from 'node:zlib';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Drzewo } from '../src/wspolne/typy.ts';
import { postaw, type Postawiona } from './postaw.ts';
import { maliszewscy } from './zmyslone.ts';

let p: Postawiona;
let tata: string;
const ciastko = async (l: string, h: string) => (await p.zaloguj(l, h)).headers.get('set-cookie')!.split(';')[0]!;
const drzewo = async (c: string) => (await (await p.pytaj('/api/drzewo', c)).json()) as Drzewo;
const listPeople = () => p.gramps.stan.zapytania.filter((z) => z === 'GET /api/people/').length;
beforeEach(async () => {
  const l = maliszewscy();
  l.people.find((o) => o.handle === 'joz')!.private = true;
  p = await postaw(l);
  tata = await ciastko('tata', 'ogrod-test');
});
afterEach(async () => { vi.useRealTimers(); await p.zamknij(); });
const przesun = (ms: number) => { vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + ms }); };

test('bez sesji wszystko pod /api/ to 401', async () => {
  for (const s of ['/api/drzewo', '/api/plik/m1/miniatura', '/api/people/', '/api/cokolwiek']) expect((await p.pytaj(s)).status).toBe(401);
});
test('drzewo: spakowane, z ETag i 304', async () => {
  const r = await p.pytaj('/api/drzewo', tata, { headers: { 'Accept-Encoding': 'gzip, br' } });
  expect(r.headers.get('content-encoding')).toBe('gzip');
  expect(r.headers.get('cache-control')).toBe('private, no-cache');
  expect(JSON.parse(gunzipSync(Buffer.from(await r.arrayBuffer())).toString())).toMatchObject({ start: 'and' });
  const etag = r.headers.get('etag')!;
  expect((await p.pytaj('/api/drzewo', tata, { headers: { 'If-None-Match': etag } })).status).toBe(304);
  expect((await p.pytaj('/api/drzewo', tata, { headers: { 'If-None-Match': `W/${etag}` } })).status).toBe(304);
});
test('osoba prywatna nie wycieka do konta bez uprawnień', async () => {
  const gosc = await ciastko('gosc', 'gosc-test');
  expect((await drzewo(tata)).osoby.some((o) => o.id === 'joz')).toBe(true);
  expect((await drzewo(gosc)).osoby.some((o) => o.id === 'joz')).toBe(false);
  expect((await drzewo(tata)).osoby.some((o) => o.id === 'joz')).toBe(true);
});
test('równoległe pytania pobierają raz, po minucie od nowa', async () => {
  await Promise.all([drzewo(tata), drzewo(tata), drzewo(tata)]);
  expect(listPeople()).toBe(1);
  await drzewo(tata);
  expect(listPeople()).toBe(1);
  przesun(61_000);
  await drzewo(tata);
  expect(listPeople()).toBe(2);
});
test('awaria bez zapasu: 503, a potem działa', async () => {
  p.gramps.stan.awaria = true;
  expect((await p.pytaj('/api/drzewo', tata)).status).toBe(503);
  p.gramps.stan.awaria = false;
  expect((await p.pytaj('/api/drzewo', tata)).status).toBe(200);
});
test('awaria z zapasem: starsze drzewo, ale nie starsze niż dobę', async () => {
  const c = tata;
  await drzewo(c);
  p.gramps.stan.awaria = true;
  przesun(120_000);
  expect((await drzewo(c)).osoby.length).toBe(22);
  p.gramps.stan.awaria = false;
  przesun(25 * 3600_000);
  await p.pytaj('/api/ja', c);
  p.gramps.stan.awaria = true;
  expect((await p.pytaj('/api/drzewo', c)).status).toBe(503);
});
test('pliki: typy i nagłówki', async () => {
  const m = await p.pytaj('/api/plik/m1/miniatura', tata);
  expect([m.status, m.headers.get('cache-control')]).toEqual([200, 'private, max-age=86400']);
  expect(m.headers.get('content-security-policy')).toBe('sandbox');
  const o = await p.pytaj('/api/plik/m1/oryginal', tata);
  expect([o.headers.get('content-type'), o.headers.get('content-disposition')]).toEqual(['image/jpeg', 'inline']);
  const pdf = await p.pytaj('/api/plik/m3/oryginal', tata);
  expect([pdf.headers.get('content-type'), pdf.headers.get('content-disposition')]).toEqual(['application/pdf', 'inline']);
  p.gramps.stan.svg.add('m2');
  const svg = await p.pytaj('/api/plik/m2/oryginal', tata);
  expect([svg.headers.get('content-type'), svg.headers.get('content-disposition')]).toEqual(['application/octet-stream', 'attachment']);
  expect(svg.headers.get('content-security-policy')).toBe('sandbox');
});
test('brak pliku', async () => {
  p.gramps.stan.brakPlikow.add('m1');
  const r = await p.pytaj('/api/plik/m1/miniatura', tata);
  expect([r.status, await r.json()]).toEqual([404, { blad: 'Tego już nie ma w drzewie.' }]);
  expect((await p.pytaj('/api/plik/m1/cokolwiek', tata)).status).toBe(404);
  expect((await p.pytaj('/api/plik/..%2F..%2Fpeople/oryginal', tata)).status).toBe(404);
});
test('niczego nie da się zapisać ani usunąć', async () => {
  await drzewo(tata);
  p.gramps.stan.zapytania.length = 0;
  const sciezki = ['/api/drzewo', '/api/plik/m1/miniatura', '/api/plik/m1/oryginal', '/api/people/', '/api/people/and', '/api/media/m1', '/api/objects/', '/api/objects/delete/', '/api/transactions/', '/api/ja', '/'];
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE'])
    for (const s of sciezki) expect([404, 405], `${method} ${s}`).toContain((await p.pytaj(s, tata, { method, body: '{}' })).status);
  expect(p.gramps.stan.zapytania).toEqual([]);
  expect(p.gramps.stan.nieznane).toEqual([]);
});
test('plik, z którego Gramps nie robi podglądu, to nie jest brak pliku', async () => {
  p.gramps.stan.bezPodgladu.add('m1');
  const r = await p.pytaj('/api/plik/m1/miniatura', tata);
  expect([r.status, await r.json()]).toEqual([415, { blad: 'Brak podglądu' }]);
  expect((await p.pytaj('/api/plik/m1/oryginal', tata)).status).toBe(200);
});
test('odświeżenie na życzenie pomija zapas i podaje godzinę pobrania', async () => {
  const pobrano = async (s: string) => { const r = await p.pytaj(s, tata); return [r.status, r.headers.get('x-pobrano')]; };
  const [, przed] = await pobrano('/api/drzewo');
  expect(Math.abs(Date.now() - Date.parse(przed as string))).toBeLessThan(5000);
  przesun(20_000);
  expect(await pobrano('/api/drzewo')).toEqual([200, przed]);
  p.gramps.stan.listy.people.find((o) => o.handle === 'and')!.primary_name.first_name = 'Jędrzej';
  const [, po] = await pobrano('/api/drzewo?swieze');
  expect(Date.parse(po as string)).toBeGreaterThan(Date.parse(przed as string));
  expect((await drzewo(tata)).osoby.find((o) => o.id === 'and')!.imie).toBe('Jędrzej');
  // Przy awarii nie udajemy, że dane są nowe.
  przesun(10_000);
  p.gramps.stan.awaria = true;
  expect((await pobrano('/api/drzewo?swieze'))[0]).toBe(503);
  expect((await pobrano('/api/drzewo'))[0]).toBe(200);
});
test('szybkie powtórki odświeżania nie męczą Grampsa', async () => {
  for (let i = 0; i < 4; i++) await p.pytaj('/api/drzewo?swieze', tata);
  expect(listPeople()).toBe(1);
});
