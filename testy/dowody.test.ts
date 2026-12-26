import { afterEach, beforeEach, expect, test } from 'vitest';
import { faktySkanu, faktyOsob, zmianyDowodow } from '../src/strona/dowody.ts';
import { rozpisz } from '../src/strona/propozycje.ts';
import { Rodzina } from '../src/strona/rodzina.ts';
import type { Drzewo, Propozycja, Zgloszenie, Zmiana } from '../src/wspolne/typy.ts';
import { postaw, type Postawiona } from './postaw.ts';
import { maliszewscy } from './zmyslone.ts';

let p: Postawiona;
let jj: string;
let tata: string;
const ciastko = async (l: string, h: string) => (await p.zaloguj(l, h)).headers.get('set-cookie')!.split(';')[0]!;
beforeEach(async () => { p = await postaw(maliszewscy(), 900, null, true); jj = await ciastko('jj', 'krzaczek-test'); tata = await ciastko('tata', 'ogrod-test'); });
afterEach(() => p.zamknij());
const zapytaj = async (c: string, metoda: string, sciezka: string, x?: unknown) => {
  const r = await p.pytaj(sciezka, c, { method: metoda, ...(x !== undefined && { body: JSON.stringify(x), headers: { 'Content-Type': 'application/json' } }) });
  return { kod: r.status, d: (await r.json().catch(() => null)) as any };
};
const rodzina = async () => new Rodzina((await zapytaj(jj, 'GET', '/api/drzewo?swieze')).d as Drzewo);
const ur = async () => (await rodzina()).osoba('mic').ur!;
const u = { osoba: 'mic' };
const potwierdz = async (o: object = {}, c = jj) => { const f = await ur(); return zapytaj(c, 'PUT', '/api/dowody', { skan: 'm1', u, fakt: f.id, zmiana: f.zmiana, ma: true, ...o }); };
const opisz = async (dowody: object[], c = jj, o: object = {}) => {
  const m = (await rodzina()).drzewo.materialy.find((x) => x.id === 'm1')!;
  return zapytaj(c, 'PUT', '/api/skany/m1', { zmiana: m.zmiana, opis: 'Metryka', data: null, rodzaj: 'dokument', etykiety: [], dodane: [{ id: 'mic', rect: null }], usuniete: [], dowody, ...o });
};

test('przy opisywaniu skanu administrator zaznacza, co on potwierdza', async () => {
  const f = await ur();
  expect(f.dowody).toBeUndefined();
  expect((await opisz([{ fakt: f.id, zmiana: f.zmiana, ma: true }])).kod).toBe(200);
  expect((await ur()).dowody).toEqual([{ skan: 'm1', aktualny: true }]);
  const [z] = (await zapytaj(jj, 'GET', '/api/zmiany')).d as Zmiana[];
  expect((await zapytaj(jj, 'POST', `/api/zmiany/${z!.id}/cofnij`, {})).kod).toBe(200);
  expect((await ur()).dowody).toBeUndefined();
});
test('strona sprzed aktualizacji, bez dowodów w prośbie, nadal zapisuje opis', async () => {
  expect((await opisz([], jj, { dowody: undefined })).kod).toBe(200);
});
test('zmiana daty zdejmuje ptaszek, a powrót do niej albo sprawdzenie go przywraca', async () => {
  expect((await potwierdz()).kod).toBe(200);
  const popraw = async (data: string) => { const f = await ur(); expect((await zapytaj(jj, 'PUT', `/api/fakty/${f.id}`, { u, zmiana: f.zmiana, data, miejsce: f.miejsce, opis: f.opis })).kod).toBe(200); };
  await popraw('7 lipca 1995');
  expect((await ur()).dowody).toEqual([{ skan: 'm1', aktualny: false }]);
  await popraw('1995');
  expect((await ur()).dowody).toEqual([{ skan: 'm1', aktualny: true }]);
  await popraw('1996');
  expect((await potwierdz()).kod).toBe(200);
  expect((await ur()).dowody).toEqual([{ skan: 'm1', aktualny: true }]);
});
test('zdjęcie z importu przy wydarzeniu nie jest dowodem i zostaje po zdjęciu potwierdzenia', async () => {
  const z = p.gramps.stan.listy.events.find((e) => e.handle === (p.gramps.stan.listy.people.find((o) => o.handle === 'mic')!.event_ref_list[0]!.ref))!;
  z.media_list.push({ ref: 'm1', rect: [] });
  expect((await ur()).dowody).toBeUndefined();
  await potwierdz();
  await potwierdz();
  expect((await ur()).dowody).toHaveLength(1);
  expect((await potwierdz({ ma: false })).kod).toBe(200);
  expect((await ur()).dowody).toBeUndefined();
  expect(p.gramps.stan.listy.events.find((e) => e.handle === z.handle)!.media_list.map((m) => m.ref)).toEqual(['m1']);
});
test('usunięty skan niczego już nie potwierdza', async () => {
  await potwierdz();
  expect((await zapytaj(jj, 'DELETE', '/api/skany/m1')).kod).toBe(200);
  expect((await ur()).dowody).toBeUndefined();
});
test('nie da się potwierdzić czegoś, co ktoś właśnie zmienił, ani cudzego albo nieistniejącego wpisu', async () => {
  const f = await ur();
  expect((await potwierdz({ zmiana: f.zmiana - 1 })).kod).toBe(409);
  expect((await opisz([{ fakt: f.id, zmiana: f.zmiana - 1, ma: true }])).kod).toBe(409);
  expect((await potwierdz({ skan: 'nie-ma' })).kod).toBe(404);
  expect((await potwierdz({ u: { osoba: 'and' } })).kod).toBe(404);
  for (const x of [{ skan: '../m1' }, { ma: 'tak' }, { zmiana: null }, { u: {} }]) expect([x, (await potwierdz(x)).kod]).toEqual([x, 400]);
  for (const d of [[{ fakt: '../x', zmiana: 1, ma: true }], 'x', [{ fakt: f.id }]]) expect([d, (await opisz(d as object[])).kod]).toEqual([d, 400]);
  expect((await ur()).dowody).toBeUndefined();
});
test('domownik nie potwierdza sam, tylko proponuje', async () => {
  const f = await ur();
  expect((await potwierdz({}, tata)).kod).toBe(403);
  expect((await opisz([{ fakt: f.id, zmiana: f.zmiana, ma: true }], tata)).kod).toBe(403);
  expect((await opisz([], tata)).kod).toBe(200);
  const propozycja: Propozycja = { co: 'dowod', skan: 'm1', fakt: f.id, u, bylo: '1995' };
  expect((await zapytaj(tata, 'POST', '/api/propozycje', { cel: 'mic', propozycja })).kod).toBe(201);
  for (const x of [{ ...propozycja, skan: '../x' }, { ...propozycja, u: {} }, { ...propozycja, bylo: 5 }]) expect((await zapytaj(tata, 'POST', '/api/propozycje', { cel: 'mic', propozycja: x })).kod).toBe(400);
  const [z] = (await zapytaj(jj, 'GET', '/api/zgloszenia')).d as Zgloszenie[];
  const w = rozpisz(await rodzina(), z!);
  expect(w).toMatchObject({ tytul: 'Potwierdzić skanem: Urodziny (Michał Maliszewski)', uwagi: [], skan: 'm1' });
  expect(w.wiersze.map((x) => [x.pole, x.ma])).toEqual([['Kiedy', '1995'], ['Skan', 'Metryka']]);
  expect((await zapytaj(jj, w.zapis!.metoda, `${w.zapis!.sciezka}?propozycja=${z!.id}`, w.zapis!.cialo)).kod).toBe(200);
  expect((await ur()).dowody).toEqual([{ skan: 'm1', aktualny: true }]);
  expect((await zapytaj(jj, 'GET', '/api/zgloszenia')).d).toEqual([]);
  expect(((await zapytaj(jj, 'GET', '/api/zmiany')).d as Zmiana[])[0]!.co).toBe('Potwierdzono skanem „Metryka”: Urodziny (Michał Maliszewski) (propozycja: tata)');
  // Druga taka sama jest już nieaktualna, a po zmianie daty administrator dostaje uwagę.
  expect(rozpisz(await rodzina(), z!)).toMatchObject({ zapis: null, uwagi: [expect.stringContaining('już tak jest')] });
  expect(rozpisz(await rodzina(), { ...z!, propozycja: { ...propozycja, bylo: '1994', skan: 'm2' } }).uwagi).toEqual([expect.stringContaining('zmieni')]);
  expect(rozpisz(await rodzina(), { ...z!, propozycja: { ...propozycja, skan: 'nie-ma' } })).toMatchObject({ zapis: null });
});
test('do wyboru są fakty podpisanych osób, ślub tylko raz, puste wcale', async () => {
  const r = await rodzina();
  const f = faktyOsob(r, ['and', 'joa'].filter((x) => r.jest(x)));
  expect(new Set(f.map((x) => x.f.id)).size).toBe(f.length);
  expect(f.every((x) => x.f.data || x.f.miejsce || x.f.opis)).toBe(true);
  expect(f.map((x) => x.f.typ)).toContain('Ślub');
});
test('zdjęcie podpisu osoby zdejmuje też potwierdzenie jej faktów', async () => {
  await potwierdz();
  const r = await rodzina();
  const f = r.osoba('mic').ur!;
  expect(faktySkanu(r, 'm1').map((x) => x.f.id)).toEqual([f.id]);
  expect(zmianyDowodow(r, 'm1', ['mic'], [f.id])).toEqual([]);
  expect(zmianyDowodow(r, 'm1', [], [f.id])).toMatchObject([{ fakt: f.id, ma: false }]);
  expect(zmianyDowodow(r, 'm2', ['mic'], [f.id])).toMatchObject([{ fakt: f.id, ma: true, u, cel: 'mic', zmiana: f.zmiana }]);
});
