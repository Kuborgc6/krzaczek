import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { Rodzina } from '../src/strona/rodzina.ts';
import { rozpisz } from '../src/strona/propozycje.ts';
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
const lista = async (c = jj) => (await zapytaj(c, 'GET', '/api/zgloszenia')).d as Zgloszenie[];
const zaproponuj = (cel: string, propozycja: unknown, c = tata) => zapytaj(c, 'POST', '/api/propozycje', { cel, propozycja });
/** Przyjęcie tak, jak robi to ekran: administrator zapisuje dokładnie to, co widzi. */
const przyjmij = async (z: Zgloszenie, c = jj) => {
  const { zapis } = rozpisz(await rodzina(), z);
  return zapytaj(c, zapis!.metoda, `${zapis!.sciezka}?propozycja=${z.id}`, zapis!.cialo);
};
const hanna = { imie: 'Hanna', nazwisko: 'Maliszewska', poMezu: '', plec: 'k', ur: '3 maja 1997', urMiejsce: 'Borki', nieZyje: false, zm: '' };
const osoba = (o = {}) => ({ co: 'osoba', dane: { klucz: 'p1', przy: 'and', jako: 'dziecko', zwiazek: 'r6', slub: 'nie wiadomo', slubData: '', osoba: hanna, istniejaca: '', ...o } }) as Propozycja;
const nazwisko = { co: 'dane', dane: { nazwisko: 'Malisz' }, bylo: { nazwisko: 'Maliszewski' } } as Propozycja;
const zawod = { co: 'fakt', dane: { u: { osoba: 'mic' }, klucz: 'p2', typ: 'Occupation', data: '2015', miejsce: '', opis: 'Kucharz' } } as Propozycja;
const poprawka = async (dane: object, bylo: object) => ({ co: 'poprawka', fakt: (await rodzina()).osoba('mic').ur!.id, u: { osoba: 'mic' }, dane, bylo }) as Propozycja;

test('propozycja niczego w drzewie nie zmienia, widzi ją autor i administrator', async () => {
  const przed = JSON.stringify((await rodzina()).drzewo);
  expect((await zaproponuj('and', osoba())).kod).toBe(201);
  expect(JSON.stringify((await rodzina()).drzewo)).toBe(przed);
  expect(await lista()).toEqual([expect.objectContaining({ rodzaj: 'propozycja', cel: 'and', kto: 'tata', propozycja: osoba() })]);
  expect(await lista(tata)).toHaveLength(1);
  p.gramps.stan.konta.mama = { ...p.gramps.stan.konta.tata!, haslo: 'mama-test' };
  const mama = await ciastko('mama', 'mama-test');
  expect(await lista(mama)).toEqual([]);
  expect((await zapytaj(mama, 'DELETE', `/api/zgloszenia/${(await lista())[0]!.id}`)).kod).toBe(403);
  // Ta sama propozycja wysłana dwa razy to jedna.
  await zaproponuj('and', osoba());
  expect(await lista()).toHaveLength(1);
  expect((await zapytaj(tata, 'DELETE', `/api/zgloszenia/${(await lista())[0]!.id}`)).kod).toBe(200);
  expect(await lista()).toEqual([]);
});
test('domownik nie przyjmie własnej propozycji', async () => {
  await zaproponuj('and', osoba());
  const [z] = await lista();
  expect((await przyjmij(z!, tata)).kod).toBe(403);
  expect(await lista()).toHaveLength(1);
});
test('przyjęta osoba powstaje, propozycja znika, a w zmianach widać autora', async () => {
  await zaproponuj('and', osoba());
  const [z] = await lista();
  const { kod, d } = await przyjmij(z!);
  expect(kod).toBe(201);
  expect((await rodzina()).osoba(d.id)).toMatchObject({ imie: 'Hanna', ur: { data: { tekst: '3 maja 1997' }, miejsce: 'Borki' } });
  expect(await lista()).toEqual([]);
  const [zmiana] = (await zapytaj(jj, 'GET', '/api/zmiany')).d as Zmiana[];
  expect(zmiana).toMatchObject({ kto: 'jj', co: 'Dodano osobę: Hanna Maliszewska (przy: Andrzej Maliszewski) (propozycja: tata)' });
  expect((await zapytaj(jj, 'POST', `/api/zmiany/${zmiana!.id}/cofnij`, {})).kod).toBe(200);
  expect((await rodzina()).jest(d.id)).toBe(false);
});
test('drugie przyjęcie albo przyjęcie wycofanej nic nie robi', async () => {
  await zaproponuj('mic', zawod);
  const [z] = await lista();
  await zapytaj(tata, 'DELETE', `/api/zgloszenia/${z!.id}`);
  const r = await przyjmij(z!);
  expect([r.kod, r.d.blad]).toEqual([409, expect.stringContaining('wycofa')]);
  expect((await rodzina()).osoba('mic').fakty).toEqual([]);
});
test('nieudany zapis zostawia propozycję', async () => {
  await zaproponuj('mic', zawod);
  const [z] = await lista();
  p.gramps.stan.zepsuj.push('POST objects');
  expect((await przyjmij(z!)).kod).toBe(503);
  expect(await lista()).toHaveLength(1);
  expect((await przyjmij(z!)).kod).toBe(201);
  expect((await rodzina()).osoba('mic').fakty).toHaveLength(1);
});
test('zmienia tylko te pola, które ruszył autor, nawet gdy inne zmieniły się później', async () => {
  await zaproponuj('mic', nazwisko);
  await zaproponuj('mic', zawod);
  const o = (await rodzina()).osoba('mic');
  await zapytaj(jj, 'PUT', '/api/osoby/mic', { imie: 'Michał Jan', nazwisko: 'Maliszewski', poMezu: '', plec: 'm', zmiana: o.zmiana });
  for (const z of await lista()) expect((await przyjmij(z)).kod).toBeLessThan(300);
  expect((await rodzina()).osoba('mic')).toMatchObject({ imie: 'Michał Jan', nazwisko: 'Malisz', fakty: [{ opis: 'Kucharz' }] });
});
test('poprawka faktu: sama data, miejsce zostaje', async () => {
  await zapytaj(jj, 'PUT', `/api/fakty/${(await rodzina()).osoba('mic').ur!.id}`, { u: { osoba: 'mic' }, zmiana: (await rodzina()).osoba('mic').ur!.zmiana, data: null, miejsce: 'Borki', opis: '' });
  await zaproponuj('mic', await poprawka({ data: '7 lipca 1995' }, { data: '1995' }));
  expect((await przyjmij((await lista())[0]!)).kod).toBe(200);
  expect((await rodzina()).osoba('mic').ur).toMatchObject({ data: { tekst: '7 lipca 1995' }, miejsce: 'Borki' });
});
test('złych propozycji nie przyjmujemy, a dopiski spoza formularza odpadają', async () => {
  for (const [cel, x] of [
    ['and', osoba({ osoba: { ...hanna, ur: 'kiedyś' } })], ['and', osoba({ przy: 'mic' })], ['mic', { co: 'dane', dane: {}, bylo: {} }], ['mic', { co: 'dane', dane: { imie: 5 }, bylo: {} }],
    ['mic', { co: 'dane', dane: { plec: 'x' }, bylo: {} }], ['mic', { co: 'dane', dane: { imie: 'x'.repeat(101) }, bylo: {} }], ['mic', { co: 'usun' }], ['mic', null], ['../x', nazwisko],
    ['mic', { co: 'poprawka', fakt: 'z1', u: { osoba: 'mic' }, dane: { data: 'kiedyś' }, bylo: {} }], ['mic', { co: 'poprawka', fakt: '../z', u: { osoba: 'mic' }, dane: { data: '1995' }, bylo: {} }],
  ] as const) expect([x, (await zaproponuj(cel, x)).kod]).toEqual([x, 400]);
  expect((await zaproponuj('nie-ma', nazwisko)).kod).toBe(404);
  expect((await zaproponuj('mic', { ...nazwisko, obce: 1, dane: { nazwisko: 'Malisz', zmiana: 7 } })).kod).toBe(201);
  expect((await lista())[0]!.propozycja).toEqual(nazwisko);
});
test('bez prawa do zapisu nie ma propozycji', async () => {
  const gosc = await ciastko('gosc', 'gosc-test');
  expect((await zaproponuj('mic', nazwisko, gosc)).kod).toBe(403);
});

describe('co widzi administrator', () => {
  const z = (cel: string, propozycja: Propozycja): Zgloszenie => ({ id: 'n1', rodzaj: 'propozycja', cel, kto: 'tata', kiedy: '2026-12-26T10:00:00Z', tresc: '', propozycja });
  test('nowa osoba: kim jest, z kim, kiedy', async () => {
    const w = rozpisz(await rodzina(), z('and', osoba()));
    expect(w).toMatchObject({ tytul: 'Dodać osobę: Hanna Maliszewska', uwagi: [] });
    expect(w.wiersze.map((x) => [x.pole, x.ma])).toEqual([['Kim jest', 'córka, drugi rodzic: Joanna Maliszewska'], ['Data urodzenia', '3 maja 1997'], ['Miejsce urodzenia', 'Borki']]);
  });
  test('było i ma być, a cudza zmiana po drodze daje uwagę', async () => {
    const r = await rodzina();
    expect(rozpisz(r, z('mic', nazwisko))).toMatchObject({ tytul: 'Poprawić: Michał Maliszewski', wiersze: [{ pole: 'Nazwisko', bylo: 'Maliszewski', ma: 'Malisz' }], uwagi: [] });
    r.osoba('mic').nazwisko = 'Malicki';
    expect(rozpisz(r, z('mic', nazwisko))).toMatchObject({ wiersze: [{ bylo: 'Malicki', ma: 'Malisz' }], uwagi: [expect.stringContaining('zmieni')] });
  });
  test('podobna osoba i zbyt młody rodzic dają uwagę', async () => {
    const r = await rodzina();
    const dubel = rozpisz(r, z('and', osoba({ osoba: { ...hanna, imie: 'Piotr', nazwisko: 'Maliszewski', plec: 'm', ur: '1980' } })));
    expect(dubel.uwagi).toEqual([expect.stringContaining('Piotr Maliszewski')]);
    expect(rozpisz(r, z('and', osoba({ osoba: { ...hanna, ur: '1960' } }))).uwagi.join()).toContain('Rodzic byłby młodszy');
  });
  test('nieaktualnej nie da się przyjąć', async () => {
    const r = await rodzina();
    for (const x of [z('nie-ma', nazwisko), z('and', osoba({ zwiazek: 'nie-ma' })), z('mic', { co: 'poprawka', fakt: 'nie-ma', u: { osoba: 'mic' }, dane: { data: '1990' }, bylo: { data: '' } })]) {
      const w = rozpisz(r, x);
      expect([w.zapis, w.uwagi.length]).toEqual([null, 1]);
    }
    const juz = rozpisz(r, z('mic', { co: 'dane', dane: { nazwisko: 'Maliszewski' }, bylo: { nazwisko: 'Malicki' } }));
    expect([juz.zapis, juz.uwagi]).toEqual([null, [expect.stringContaining('już tak jest')]]);
  });
});
