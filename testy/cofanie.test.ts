import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import type { Drzewo, Zmiana } from '../src/wspolne/typy.ts';
import { postaw, type Postawiona } from './postaw.ts';
import { maliszewscy } from './zmyslone.ts';

let p: Postawiona;
let jj: string;
let tata: string;
const ciastko = async (l: string, h: string) => (await p.zaloguj(l, h)).headers.get('set-cookie')!.split(';')[0]!;
beforeEach(async () => { p = await postaw(maliszewscy(), 900, null, true); jj = await ciastko('jj', 'krzaczek-test'); tata = await ciastko('tata', 'ogrod-test'); });
afterEach(() => p.zamknij());
const zapytaj = async (metoda: string, sciezka: string, x?: unknown, c = jj) => {
  const r = await p.pytaj(sciezka, c, { method: metoda, ...(x !== undefined && { body: typeof x === 'string' ? x : JSON.stringify(x), headers: { 'Content-Type': 'application/json' } }) });
  return { kod: r.status, d: (await r.json().catch(() => null)) as any };
};
const drzewo = async () => (await zapytaj('GET', '/api/drzewo?swieze')).d as Drzewo;
/** Kolejność list po przywróceniu nie ma znaczenia, więc układamy je tak samo. */
const poId = (a: { id?: string }, b: { id?: string }) => (a?.id && b?.id ? (a.id < b.id ? -1 : 1) : 0);
const bezCzasu = (x: Drzewo) => JSON.parse(JSON.stringify(x), (k, v) => (k === 'zmiana' ? 0 : Array.isArray(v) ? v.toSorted(poId) : v));
const zmiany = async (c = jj) => (await zapytaj('GET', '/api/zmiany', undefined, c)).d as Zmiana[];
const cofnij = (id: string, c = jj) => zapytaj('POST', `/api/zmiany/${id}/cofnij`, {}, c);
const nowa = { imie: 'Hanna', nazwisko: 'Maliszewska', poMezu: '', plec: 'k', ur: '1997', urMiejsce: 'Nowa Wieś', nieZyje: false, zm: '' };
const dodaj = (o = {}) => zapytaj('POST', '/api/osoby', { klucz: 'c1', przy: 'and', jako: 'dziecko', zwiazek: 'r6', slub: 'nie wiadomo', slubData: '', osoba: nowa, ...o });
const zawod = (osoba: string, klucz: string, opis = 'Kucharz') => zapytaj('POST', '/api/fakty', { u: { osoba }, klucz, typ: 'Occupation', data: '', miejsce: '', opis });

test('usunięta osoba wraca z rodziną, faktami i podpisami', async () => {
  const przed = bezCzasu(await drzewo());
  expect((await zapytaj('DELETE', '/api/osoby/zyg')).kod).toBe(200);
  const [z] = await zmiany();
  expect(z).toMatchObject({ kto: 'jj', co: 'Usunięto osobę: Zygmunt Maliszewski', cofnieta: false });
  expect(Date.now() - Date.parse(z!.kiedy)).toBeLessThan(60_000);
  expect((await cofnij(z!.id)).kod).toBe(200);
  expect(bezCzasu(await drzewo())).toEqual(przed);
});
test('usunięcie, które pociągnęło związek i ślub, wraca w całości', async () => {
  await zapytaj('DELETE', '/api/zwiazki/r6/osoby/mic');
  const przed = bezCzasu(await drzewo());
  await zapytaj('DELETE', '/api/osoby/joa');
  expect((await cofnij((await zmiany())[0]!.id)).kod).toBe(200);
  expect(bezCzasu(await drzewo())).toEqual(przed);
});
test('dodana osoba znika, a cofnięcie też da się cofnąć', async () => {
  const przed = bezCzasu(await drzewo());
  const { id } = (await dodaj()).d;
  const po = bezCzasu(await drzewo());
  const [z] = await zmiany();
  expect(z!.co).toBe('Dodano osobę: Hanna Maliszewska (przy: Andrzej Maliszewski)');
  await cofnij(z!.id);
  expect(bezCzasu(await drzewo())).toEqual(przed);
  let l = await zmiany();
  expect(l.map((x) => [x.co, x.cofnieta])).toEqual([[`Cofnięto: ${z!.co}`, false], [z!.co, true]]);
  expect((await cofnij(z!.id)).kod).toBe(409);
  expect((await cofnij(l[0]!.id)).kod).toBe(200);
  expect(bezCzasu(await drzewo())).toEqual(po);
  expect((await drzewo()).osoby.some((o) => o.id === id)).toBe(true);
  l = await zmiany();
  expect(l.map((x) => [x.co, x.cofnieta])).toEqual([[`Przywrócono: ${z!.co}`, false], [`Cofnięto: ${z!.co}`, true], [z!.co, false]]);
  // Po przywróceniu można cofnąć jeszcze raz.
  expect((await cofnij(z!.id)).kod).toBe(200);
});
test('starszej zmiany tej samej osoby nie cofnie, dopóki jest nowsza', async () => {
  await zawod('mic', 'a1');
  await zawod('mic', 'a2', 'Piekarz');
  const [nowsza, starsza] = await zmiany();
  const przed = bezCzasu(await drzewo());
  const r = await cofnij(starsza!.id);
  expect([r.kod, r.d.blad]).toEqual([409, expect.stringContaining('Najpierw cofnij późniejsze')]);
  expect(bezCzasu(await drzewo())).toEqual(przed);
  expect((await zmiany())).toHaveLength(2);
  expect((await cofnij(nowsza!.id)).kod).toBe(200);
  expect((await cofnij(starsza!.id)).kod).toBe(200);
  expect((await drzewo()).osoby.find((o) => o.id === 'mic')!.fakty).toEqual([]);
});
test('usuniętej osoby nie przywróci ze skanem, którego już nie ma', async () => {
  await zapytaj('DELETE', '/api/osoby/zyg');
  await zapytaj('DELETE', '/api/skany/m1');
  const [skan, osoba] = await zmiany();
  expect(skan!.co).toBe('Usunięto skan: Ślub Zygmunta i Ireny');
  const r = await cofnij(osoba!.id);
  expect([r.kod, r.d.blad]).toEqual([409, expect.stringContaining('Najpierw cofnij późniejsze')]);
  expect((await cofnij(skan!.id)).d).toEqual({ ok: true });
  expect((await cofnij(osoba!.id)).kod).toBe(200);
});
test('miejsce z cofniętego wpisu zostaje, bo może już służyć innym', async () => {
  await dodaj();
  await zapytaj('POST', '/api/fakty', { u: { osoba: 'zyg' }, klucz: 'm', typ: 'Residence', data: '', miejsce: 'Nowa Wieś', opis: '' });
  const l = await zmiany();
  expect((await cofnij(l[1]!.id)).kod).toBe(200);
  expect((await drzewo()).osoby.find((o) => o.id === 'zyg')!.fakty.at(-1)!.miejsce).toBe('Nowa Wieś');
});
describe('dziennik', () => {
  test('nazywa każdą czynność i ma nowsze na górze', async () => {
    const d = await drzewo();
    const mic = d.osoby.find((o) => o.id === 'mic')!;
    await zapytaj('PUT', '/api/osoby/mic', { zmiana: mic.zmiana, imie: 'Michał Jan', nazwisko: 'Maliszewski', poMezu: '', plec: 'm' });
    await zawod('mic', 'f1');
    const f = (await drzewo()).osoby.find((o) => o.id === 'mic')!.fakty[0]!;
    await zapytaj('PUT', `/api/fakty/${f.id}`, { u: { osoba: 'mic' }, zmiana: f.zmiana, data: null, miejsce: '', opis: 'Szef' });
    await zapytaj('DELETE', `/api/fakty/${f.id}?osoba=mic`);
    await zapytaj('POST', '/api/fakty', { u: { zwiazek: 'r9' }, klucz: 's1', typ: 'Marriage', data: '2022', miejsce: '', opis: '' });
    await zapytaj('DELETE', '/api/zwiazki/r9/osoby/kar');
    await dodaj({ przy: 'mic', jako: 'partner', zwiazek: 'r9', osoba: null, istniejaca: 'kar' });
    const m = (await drzewo()).materialy.find((x) => x.id === 'm2')!;
    await zapytaj('PUT', '/api/skany/m2', { zmiana: m.zmiana, opis: 'Wigilia', data: null, rodzaj: 'zdjecie', etykiety: [], dodane: [], usuniete: [] }, tata);
    expect((await zmiany()).map((z) => `${z.kto}: ${z.co}`)).toEqual([
      'tata: Opisano skan: Wigilia',
      'jj: Połączono: Karolina Wilk (przy: Michał Jan Maliszewski)',
      'jj: Odłączono: Karolina Wilk (związek: Michał Jan Maliszewski, Karolina Wilk)',
      'jj: Dodano fakt: Ślub (Michał Jan Maliszewski, Karolina Wilk)',
      'jj: Usunięto fakt: Zawód (Michał Jan Maliszewski)',
      'jj: Poprawiono fakt: Zawód (Michał Jan Maliszewski)',
      'jj: Dodano fakt: Zawód (Michał Jan Maliszewski)',
      'jj: Poprawiono dane: Michał Jan Maliszewski (było: Michał Maliszewski)',
    ]);
  });
  test('nieudana prośba nie zostawia wpisu, a przerwana w połowie zostawia i da się cofnąć', async () => {
    const przed = bezCzasu(await drzewo());
    expect((await dodaj({ jako: 'ojciec', zwiazek: '' })).kod).toBe(409);
    expect(await zmiany()).toEqual([]);
    p.gramps.stan.zepsuj = ['PUT families'];
    expect((await dodaj()).kod).toBe(503);
    const [z] = await zmiany();
    expect(z!.co).toContain('(przerwane)');
    expect((await cofnij(z!.id)).kod).toBe(200);
    expect(bezCzasu(await drzewo())).toEqual(przed);
  });
  test('zmiany zrobionej w tej samej chwili prosto w Grampsie nie bierze za swoją', async () => {
    let raz = true;
    p.gramps.stan.przedZapisem = () => { if (raz) { raz = false; p.gramps.stan.zmienPozaKrzaczkiem('brat', () => { p.gramps.stan.listy.people.find((o) => o.handle === 'ewa')!.primary_name.first_name = 'Ewunia'; }); } };
    await zawod('mic', 'z1');
    expect((await cofnij((await zmiany())[0]!.id)).kod).toBe(200);
    expect((await drzewo()).osoby.find((o) => o.id === 'ewa')!.imie).toBe('Ewunia');
  });
  test('po odtworzeniu bazy z kopii numery w historii znaczą co innego, więc odmawia', async () => {
    await zawod('mic', 'z1');
    const [z] = await zmiany();
    for (const t of p.gramps.stan.historia) t.timestamp -= 1000;
    const r = await cofnij(z!.id);
    expect([r.kod, r.d.blad]).toEqual([409, expect.stringContaining('historii Grampsa')]);
  });
  test('przeżywa ponowne uruchomienie', async () => {
    await zawod('mic', 'z1');
    await p.uruchomPonownie();
    jj = await ciastko('jj', 'krzaczek-test');
    const [z] = await zmiany();
    expect((await cofnij(z!.id)).kod).toBe(200);
  });
  test('tylko administrator widzi i cofa', async () => {
    await zawod('mic', 'z1');
    const [z] = await zmiany();
    expect((await zapytaj('GET', '/api/zmiany', undefined, tata)).kod).toBe(403);
    expect((await cofnij(z!.id, tata)).kod).toBe(403);
    expect((await cofnij('nie-ma')).kod).toBe(404);
  });
});
test('osoby startowej Grampsa nie usuwa, bo tego wyboru nie dałoby się przywrócić', async () => {
  const r = await zapytaj('DELETE', '/api/osoby/and');
  expect([r.kod, r.d.blad]).toEqual([409, expect.stringContaining('osoba startowa')]);
  expect(await zmiany()).toEqual([]);
});
