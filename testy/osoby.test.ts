import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import type { Drzewo } from '../src/wspolne/typy.ts';
import { postaw, type Postawiona } from './postaw.ts';
import { maliszewscy } from './zmyslone.ts';

let p: Postawiona;
let jj: string;
let tata: string;
const ciastko = async (l: string, h: string) => (await p.zaloguj(l, h)).headers.get('set-cookie')!.split(';')[0]!;
beforeEach(async () => { p = await postaw(maliszewscy(), 900, null, true); jj = await ciastko('jj', 'krzaczek-test'); tata = await ciastko('tata', 'ogrod-test'); });
afterEach(() => p.zamknij());
const zapytaj = async (metoda: string, sciezka: string, x?: unknown, c = jj) => {
  const r = await p.pytaj(sciezka, c, { method: metoda, ...(x !== undefined && { body: JSON.stringify(x), headers: { 'Content-Type': 'application/json' } }) });
  return { kod: r.status, d: (await r.json().catch(() => null)) as any };
};
const drzewo = async () => (await zapytaj('GET', '/api/drzewo')).d as Drzewo;
const os = async (id: string) => (await drzewo()).osoby.find((o) => o.id === id)!;
const zw = async (id: string) => (await drzewo()).zwiazki.find((z) => z.id === id)!;
const zmiany = () => p.gramps.stan.zapytania.filter((x) => !x.startsWith('GET') && !x.includes('/token/'));
let nr = 0;
const nowa = (o = {}) => ({ imie: 'Nowa', nazwisko: 'Osoba', poMezu: '', plec: 'k', ur: '', urMiejsce: '', nieZyje: false, zm: '', ...o });
const dodaj = (przy: string, jako: string, o: object = {}) => zapytaj('POST', '/api/osoby', { klucz: `proba${++nr}`, przy, jako, zwiazek: '', slub: 'nie wiadomo', slubData: '', osoba: nowa(), ...o });

describe('nowa osoba', () => {
  test('ojciec: nowy związek z dzieckiem, daty i miejsce', async () => {
    const r = await dodaj('fra', 'ojciec', { osoba: nowa({ imie: 'Wincenty', nazwisko: 'Kalinowski', plec: 'k', ur: 'ok. 1870', urMiejsce: 'Borki', nieZyje: true, zm: '1931' }) });
    expect(r.kod).toBe(201);
    const o = await os(r.d.id);
    expect(o).toMatchObject({ imie: 'Wincenty', nazwisko: 'Kalinowski', plec: 'm', nieZyje: true, ur: { data: { tekst: 'ok. 1870' }, miejsce: 'Borki' }, zm: { data: { tekst: '1931' } } });
    expect(await zw((await os('fra')).rodzice!)).toMatchObject({ a: r.d.id, b: null, dzieci: [{ id: 'fra' }] });
    // Istniejące miejsce, bez dubla.
    expect(p.gramps.stan.listy.places.filter((m) => m.title === 'Borki')).toHaveLength(1);
    const surowa = p.gramps.stan.listy.people.find((x) => x.handle === r.d.id)!;
    expect([surowa.birth_ref_index, surowa.death_ref_index]).toEqual([0, 1]);
  });
  test('matka dołącza do istniejącego związku rodziców', async () => {
    const r = await dodaj('zuz', 'ojciec', { osoba: nowa({ imie: 'Jan' }) });
    expect(await zw('r8')).toMatchObject({ a: r.d.id, b: 'ola', dzieci: [{ id: 'zuz' }] });
  });
  test('drugi ojciec jest niemożliwy i nic nie zostaje', async () => {
    const r = await dodaj('and', 'ojciec');
    expect([r.kod, r.d.blad]).toEqual([409, expect.stringContaining('ma już ojca')]);
    expect(zmiany()).toEqual([]);
  });
  test('dziecko: ze wskazanego związku albo z nieznanym drugim rodzicem', async () => {
    const a = await dodaj('and', 'dziecko', { zwiazek: 'r5' });
    expect((await zw('r5')).dzieci.map((d) => d.id)).toEqual(['pio', 'mag', a.d.id]);
    const b = await dodaj('ewa', 'dziecko');
    expect(await zw((await os(b.d.id)).rodzice!)).toMatchObject({ a: null, b: 'ewa' });
    expect((await dodaj('and', 'dziecko', { zwiazek: 'r3' })).kod).toBe(400);
  });
  test('partner: nowy ślub albo drugi rodzic istniejących dzieci', async () => {
    const a = await dodaj('jozz'.slice(0, 3), 'partner', { slub: 'tak', slubData: '1948', osoba: nowa({ imie: 'Zofia', nazwisko: 'Wrona', poMezu: 'Maliszewska' }) });
    const o = await os(a.d.id);
    expect(o).toMatchObject({ nazwisko: 'Maliszewska', panienskie: 'Wrona' });
    expect(await zw(o.zwiazki[0]!)).toMatchObject({ a: 'joz', b: a.d.id, malzenstwo: true, slub: { data: { tekst: '1948' } } });
    const b = await dodaj('luc', 'partner', { zwiazek: 'r10', osoba: nowa({ plec: 'm' }) });
    expect(await zw('r10')).toMatchObject({ a: b.d.id, b: 'luc', dzieci: [{ id: 'kar' }] });
    const c = await dodaj('tym', 'partner', { slub: 'nie' });
    expect(await zw((await os(c.d.id)).zwiazki[0]!)).toMatchObject({ bezSlubu: true, malzenstwo: false });
  });
  test('rodzeństwo wymaga rodziców', async () => {
    const a = await dodaj('zyg', 'rodzenstwo');
    expect((await zw('r2')).dzieci.map((d) => d.id)).toContain(a.d.id);
    expect((await dodaj('fra', 'rodzenstwo')).kod).toBe(400);
  });
  test('istniejąca osoba zamiast dubla, bez pętli i bez drugich rodziców', async () => {
    const ile = (await drzewo()).osoby.length;
    expect((await dodaj('joz', 'partner', { istniejaca: 'luc', osoba: null })).kod).toBe(201);
    expect((await os('luc')).zwiazki).toHaveLength(2);
    expect((await drzewo()).osoby).toHaveLength(ile);
    const petla = await dodaj('ant', 'ojciec', { istniejaca: 'mic', osoba: null });
    expect([petla.kod, petla.d.blad]).toEqual([400, expect.stringContaining('własnym przodkiem')]);
    expect((await dodaj('hel', 'dziecko', { istniejaca: 'and', osoba: null })).kod).toBe(409);
    expect((await dodaj('hel', 'partner', { istniejaca: 'hel', osoba: null })).kod).toBe(400);
  });
  test('ta sama para nie dostaje drugiego związku', async () => {
    const a = await dodaj('and', 'partner', { istniejaca: 'joa', osoba: null });
    expect([a.kod, a.d.blad]).toEqual([409, expect.stringContaining('są już')]);
    expect(zmiany()).toEqual([]);
  });
  test('przerwane w połowie: ta sama prośba kończy pracę bez dubla', async () => {
    p.gramps.stan.zepsuj = ['PUT families'];
    const x = { klucz: 'stalyklucz', przy: 'and', jako: 'dziecko', zwiazek: 'r6', slub: 'nie wiadomo', slubData: '', osoba: nowa() };
    expect((await zapytaj('POST', '/api/osoby', x)).kod).toBe(503);
    for (let i = 0; i < 2; i++) expect((await zapytaj('POST', '/api/osoby', x)).kod).toBe(201);
    expect((await zw('r6')).dzieci).toHaveLength(2);
    expect((await drzewo()).osoby.filter((o) => o.imie === 'Nowa')).toHaveLength(1);
  });
  test('ktoś w tej samej chwili dodał drugie dziecko: zostają oboje', async () => {
    let raz = true;
    p.gramps.stan.przedZapisem = (s) => { if (s === 'PUT families' && raz) { raz = false; p.gramps.stan.listy.families.find((f) => f.handle === 'r6')!.child_ref_list.push({ ref: 'luc', frel: 'Birth', mrel: 'Birth' }); } };
    const a = await dodaj('and', 'dziecko', { zwiazek: 'r6' });
    expect((await zw('r6')).dzieci.map((d) => d.id)).toEqual(['mic', 'luc', a.d.id]);
  });
  test('złe dane nie dochodzą do Grampsa', async () => {
    for (const o of [{ imie: ' ' , nazwisko: '' }, { plec: 'x' }, { ur: 'kiedyś' }, { ur: '1950', nieZyje: true, zm: '1940' }, { imie: 'x'.repeat(101) }, { imie: 5 }])
      expect([o, (await dodaj('and', 'dziecko', { zwiazek: 'r6', osoba: nowa(o) })).kod]).toEqual([o, 400]);
    for (const x of [{ jako: 'wujek' }, { przy: '../x' }, { klucz: 'a/b' }, { slub: 'może' }, { osoba: null }]) expect([x, (await dodaj('and', 'partner', x)).kod]).toEqual([x, 400]);
    expect((await dodaj('nie-ma', 'ojciec')).kod).toBe(404);
    expect(zmiany()).toEqual([]);
  });
});

describe('poprawianie', () => {
  const dane = async (id: string, x: object) => zapytaj('PUT', `/api/osoby/${id}`, { zmiana: (await os(id)).zmiana, imie: 'Ewa', nazwisko: 'Maliszewska', poMezu: 'Nowicka', plec: 'k', ...x });
  test('imię, nazwisko rodowe, po mężu, płeć, a reszta wpisu zostaje', async () => {
    const surowa = () => p.gramps.stan.listy.people.find((x) => x.handle === 'ewa')! as any;
    surowa().primary_name.nick = 'Ewcia'; surowa().note_list = ['n1'];
    expect((await dane('ewa', { imie: 'Ewa Maria', poMezu: 'Nowicka-Lis' })).kod).toBe(200);
    expect(await os('ewa')).toMatchObject({ imie: 'Ewa Maria', nazwisko: 'Nowicka-Lis', panienskie: 'Maliszewska', plec: 'k' });
    expect([surowa().primary_name.nick, surowa().note_list]).toEqual(['Ewcia', ['n1']]);
    expect((await dane('ewa', { imie: 'Ewa', nazwisko: 'Malisz', poMezu: '', plec: '?' })).kod).toBe(200);
    expect(await os('ewa')).toMatchObject({ nazwisko: 'Malisz', panienskie: '', plec: '?', inne: [] });
  });
  test('gdy w Grampsie na pierwszym miejscu stoi nazwisko po mężu', async () => {
    const o = p.gramps.stan.listy.people.find((x) => x.handle === 'ewa')!;
    [o.primary_name, o.alternate_names] = [o.alternate_names[0]!, [o.primary_name]];
    expect((await dane('ewa', { nazwisko: 'Malisz' })).kod).toBe(200);
    expect(await os('ewa')).toMatchObject({ nazwisko: 'Nowicka', panienskie: 'Malisz' });
    expect((await dane('ewa', { nazwisko: 'Malisz', poMezu: '' })).kod).toBe(200);
    expect(await os('ewa')).toMatchObject({ nazwisko: 'Malisz', panienskie: '' });
  });
  test('cudza zmiana w międzyczasie zatrzymuje zapis', async () => {
    expect((await dane('ewa', { zmiana: 1 })).kod).toBe(409);
    expect(zmiany()).toEqual([]);
  });
  test('fakt: dodanie, poprawka, usunięcie', async () => {
    const u = { osoba: 'mic' };
    const a = await zapytaj('POST', '/api/fakty', { u, klucz: 'f1', typ: 'Occupation', data: 'od 2019', miejsce: 'Nowe Miasto', opis: 'Kucharz' });
    expect(a.kod).toBe(201);
    let f = (await os('mic')).fakty[0]!;
    expect(f).toMatchObject({ typ: 'Zawód', data: { tekst: 'od 2019' }, miejsce: 'Nowe Miasto', opis: 'Kucharz' });
    expect((await zapytaj('PUT', `/api/fakty/${f.id}`, { u, zmiana: f.zmiana, data: null, miejsce: 'Nowe Miasto', opis: 'Szef kuchni' })).kod).toBe(200);
    f = (await os('mic')).fakty[0]!;
    expect(f).toMatchObject({ data: { tekst: 'od 2019' }, opis: 'Szef kuchni' });
    expect(p.gramps.stan.listy.places.filter((m) => m.title === 'Nowe Miasto')).toHaveLength(1);
    expect((await zapytaj('PUT', `/api/fakty/${f.id}`, { u, zmiana: 1, data: null, miejsce: '', opis: 'x' })).kod).toBe(409);
    expect((await zapytaj('DELETE', `/api/fakty/${f.id}?osoba=mic`)).kod).toBe(200);
    expect((await os('mic')).fakty).toEqual([]);
    expect((await os('mic')).ur?.data?.tekst).toBe('1995');
    expect(p.gramps.stan.listy.events.some((e) => e.handle === f.id)).toBe(false);
  });
  test('śmierć dopisana, ale nie przed urodzeniem i nie dwa razy', async () => {
    const f = (o: object) => zapytaj('POST', '/api/fakty', { u: { osoba: 'and' }, klucz: `s${++nr}`, typ: 'Death', data: '', miejsce: '', opis: '', ...o });
    expect((await f({ data: '1950' })).kod).toBe(400);
    expect((await f({})).kod).toBe(201);
    expect(await os('and')).toMatchObject({ nieZyje: true, zm: { data: null } });
    expect((await f({ data: '2020' })).kod).toBe(409);
    const ur = (await os('zyg')).ur!;
    expect((await zapytaj('PUT', `/api/fakty/${ur.id}`, { u: { osoba: 'zyg' }, zmiana: ur.zmiana, data: '2005', miejsce: '', opis: '' })).kod).toBe(400);
  });
  test('ślub i rozwód przy związku', async () => {
    const u = { zwiazek: 'r9' };
    for (const [typ, data] of [['Marriage', '2022'], ['Divorce', '2024']]) expect((await zapytaj('POST', '/api/fakty', { u, klucz: `z${++nr}`, typ, data, miejsce: '', opis: '' })).kod).toBe(201);
    expect(await zw('r9')).toMatchObject({ malzenstwo: true, slub: { data: { tekst: '2022' } }, rozwod: { data: { tekst: '2024' } }, koniec: 'rozwód w 2024' });
    expect((await zapytaj('POST', '/api/fakty', { u, klucz: 'q', typ: 'Occupation', data: '', miejsce: '', opis: 'x' })).kod).toBe(400);
  });
  test('cudzego faktu nie da się ruszyć pod czyimś imieniem', async () => {
    const f = (await os('zyg')).fakty[0]!;
    expect((await zapytaj('DELETE', `/api/fakty/${f.id}?osoba=and`)).kod).toBe(404);
    expect((await zapytaj('PUT', `/api/fakty/${f.id}`, { u: { osoba: 'and' }, zmiana: f.zmiana, data: null, miejsce: '', opis: 'x' })).kod).toBe(404);
  });
  test('wspólne zdarzenie po usunięciu u jednej osoby zostaje u drugiej', async () => {
    const f = (await os('zyg')).fakty[0]!;
    p.gramps.stan.listy.people.find((x) => x.handle === 'and')!.event_ref_list.push({ ref: f.id, role: 'Primary' });
    expect((await zapytaj('DELETE', `/api/fakty/${f.id}?osoba=and`)).kod).toBe(200);
    expect((await os('zyg')).fakty.some((x) => x.id === f.id)).toBe(true);
    expect((await os('and')).fakty.some((x) => x.id === f.id)).toBe(false);
  });
  test('odłączenie od związku i usunięcie osoby', async () => {
    expect((await zapytaj('DELETE', '/api/zwiazki/r6/osoby/mic')).kod).toBe(200);
    expect((await os('mic')).rodzice).toBeNull();
    expect((await zapytaj('DELETE', '/api/zwiazki/r8/osoby/zuz')).kod).toBe(200);
    expect(await zw('r8')).toBeUndefined();
    expect((await zapytaj('DELETE', '/api/zwiazki/r6/osoby/pio')).kod).toBe(404);
    const zdarzen = p.gramps.stan.listy.events.length;
    expect((await zapytaj('DELETE', '/api/osoby/zyg')).kod).toBe(200);
    expect(await os('zyg')).toBeUndefined();
    expect(await zw('r4')).toMatchObject({ a: null, b: 'ire' });
    expect((await drzewo()).materialy.some((m) => m.id === 'm1')).toBe(true);
    expect(p.gramps.stan.listy.events.length).toBe(zdarzen - 4);
  });
});
test('po usunięciu osoby znika też związek, w którym został ktoś sam, razem ze ślubem', async () => {
  const slub = (await zw('r6')).slub!.id;
  await zapytaj('DELETE', '/api/zwiazki/r6/osoby/mic');
  expect((await zapytaj('DELETE', '/api/osoby/joa')).kod).toBe(200);
  expect(await zw('r6')).toBeUndefined();
  expect((await os('and')).zwiazki).toEqual(['r5']);
  expect(p.gramps.stan.listy.events.some((e) => e.handle === slub)).toBe(false);
});
test('domownik nie zmieni osób ani faktów', async () => {
  const x = { u: { osoba: 'and' }, klucz: 'k', typ: 'Occupation', data: '', miejsce: '', opis: 'x' };
  for (const [m, s] of [['POST', '/api/osoby'], ['PUT', '/api/osoby/and'], ['DELETE', '/api/osoby/and'], ['POST', '/api/fakty'], ['PUT', '/api/fakty/z1'], ['DELETE', '/api/fakty/z1?osoba=and'], ['DELETE', '/api/zwiazki/r6/osoby/mic']] as const)
    expect([m, s, (await zapytaj(m, s, m === 'DELETE' ? undefined : x, tata)).kod]).toEqual([m, s, 403]);
  expect(zmiany()).toEqual([]);
});
