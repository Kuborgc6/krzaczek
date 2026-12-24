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
describe('kosz: usunięte wraca mimo późniejszych zmian', () => {
  const zw = async (id: string) => (await drzewo()).zwiazki.find((z) => z.id === id);
  const os = async (id: string) => (await drzewo()).osoby.find((o) => o.id === id);
  const skan = async (id: string) => (await drzewo()).materialy.find((m) => m.id === id);
  const usunieta = async (co: string) => (await zmiany()).find((z) => z.co.startsWith(`Usunięto ${co}`) && !z.cofnieta)!.id;

  test('osoba na swoje miejsce w obu rodzinach, a dopisane w międzyczasie dzieci zostają', async () => {
    const przed = bezCzasu((await os('ewa')) as never);
    await zapytaj('DELETE', '/api/osoby/ewa');
    const a = (await dodaj({ klucz: 'k1', przy: 'zyg', zwiazek: 'r4' })).d.id;
    const b = (await dodaj({ klucz: 'k2', przy: 'mrk', zwiazek: 'r7', osoba: { ...nowa, imie: 'Iga' } })).d.id;
    expect(await cofnij(await usunieta('osobę'))).toEqual({ kod: 200, d: { ok: true, uwagi: [] } });
    expect(bezCzasu((await os('ewa')) as never)).toEqual(przed);
    expect((await zw('r4'))!.dzieci.map((d) => d.id)).toEqual(['and', 'ewa', a]);
    expect(await zw('r7')).toMatchObject({ a: 'mrk', b: 'ewa', dzieci: [{ id: 'ola' }, { id: b }] });
    expect((await skan('m2'))!.osoby.map((o) => o.id)).toContain('ewa');
  });
  test('miejsce zajęte: osoba wraca bez związku, a my mówimy, czego nie połączyliśmy', async () => {
    await zapytaj('DELETE', '/api/osoby/joa');
    const nowaMama = (await dodaj({ przy: 'mic', jako: 'matka', zwiazek: '' })).d.id;
    const r = await cofnij(await usunieta('osobę'));
    expect(r.kod).toBe(200);
    expect(r.d.uwagi).toEqual([expect.stringMatching(/Joanna Maliszewska.*Andrzej Maliszewski/)]);
    expect(await os('joa')).toMatchObject({ zwiazki: [], ur: { data: { rok: '1961' } } });
    expect(await zw('r6')).toMatchObject({ a: 'and', b: nowaMama, dzieci: [{ id: 'mic' }] });
  });
  test('związek, który zniknął razem z osobą, wraca ze ślubem', async () => {
    await zapytaj('DELETE', '/api/zwiazki/r6/osoby/mic');
    const przed = await zw('r6');
    await zapytaj('DELETE', '/api/osoby/joa');
    await zawod('and', 'p1');
    expect((await cofnij(await usunieta('osobę'))).d).toEqual({ ok: true, uwagi: [] });
    expect((await zw('r6'))!.slub!.data).toEqual(przed!.slub!.data);
    expect((await os('and'))!.zwiazki).toContain('r6');
    expect((await os('and'))!.fakty).toHaveLength(1);
  });
  test('gdy drugiej osoby też już nie ma, związek nie wraca', async () => {
    await zapytaj('DELETE', '/api/zwiazki/r9/osoby/tym');
    await zapytaj('DELETE', '/api/osoby/kar');
    const kar = await usunieta('osobę');
    await zapytaj('DELETE', '/api/osoby/mic');
    const r = await cofnij(kar);
    expect(r.kod).toBe(200);
    expect(await zw('r9')).toBeUndefined();
    expect((await os('kar'))!.zwiazki).toEqual([]);
  });
  test('dziecko, które ma już innych rodziców, zostaje przy nich', async () => {
    // Łucja jest jedynym znanym rodzicem Karoliny, więc jej usunięcie kasuje związek.
    await zapytaj('DELETE', '/api/osoby/luc');
    const nowy = (await dodaj({ klucz: 'x9', przy: 'kar', jako: 'matka', zwiazek: '' })).d.id;
    const r = await cofnij(await usunieta('osobę'));
    expect([r.kod, r.d.uwagi]).toEqual([200, [expect.stringContaining('Karolina Wilk')]]);
    const kar = (await os('kar'))!;
    expect((await zw(kar.rodzice!))!.b).toBe(nowy);
    expect((await os('luc'))!.zwiazki).toEqual([]);
  });
  test('skan z podpisami, choć osoby ze zdjęcia zmieniły się później', async () => {
    const przed = await skan('m1');
    await zapytaj('DELETE', '/api/skany/m1');
    await zawod('zyg', 'p2');
    await zapytaj('DELETE', '/api/osoby/ire');
    expect((await cofnij(await usunieta('skan'))).d).toEqual({ ok: true, uwagi: [] });
    expect(await skan('m1')).toMatchObject({ opis: przed!.opis, etykiety: ['Śluby'], osoby: [{ id: 'zyg', rect: [20, 20, 40, 50] }] });
    expect((await os('zyg'))!.fakty).toHaveLength(3);
  });
  test('osoba wraca bez skanu, który usunięto później', async () => {
    await zapytaj('DELETE', '/api/osoby/zyg');
    await zapytaj('DELETE', '/api/skany/m1');
    const r = await cofnij(await usunieta('osobę'));
    expect([r.kod, r.d.uwagi]).toEqual([200, [expect.stringContaining('skan')]]);
    expect((await os('zyg'))!.zwiazki).toEqual(['r4']);
    expect(p.gramps.stan.listy.people.find((o) => o.handle === 'zyg')!.media_list.map((m) => m.ref)).not.toContain('m1');
  });
  test('fakt i data urodzenia, ale nie drugi raz to samo urodzenie', async () => {
    const ur = (await os('mic'))!.ur!;
    await zapytaj('DELETE', `/api/fakty/${ur.id}?osoba=mic`);
    await zawod('mic', 'p3');
    const id = await usunieta('fakt');
    expect((await cofnij(id)).kod).toBe(200);
    expect(await os('mic')).toMatchObject({ ur: { data: { rok: '1995' } }, fakty: [{ typ: 'Zawód' }] });
    const surowa = p.gramps.stan.listy.people.find((o) => o.handle === 'mic')!;
    expect(surowa.event_ref_list[surowa.birth_ref_index!]!.ref).toBe(ur.id);
    await zapytaj('DELETE', `/api/fakty/${ur.id}?osoba=mic`);
    const drugi = await usunieta('fakt');
    await zapytaj('POST', '/api/fakty', { u: { osoba: 'mic' }, klucz: 'nowe', typ: 'Birth', data: '1996', miejsce: '', opis: '' });
    const r = await cofnij(drugi);
    expect([r.kod, r.d.blad]).toEqual([409, expect.stringContaining('na nowo')]);
    expect((await os('mic'))!.ur!.data!.rok).toBe('1996');
  });
  test('fakt osoby, której już nie ma, czeka na nią w koszu', async () => {
    await zawod('luc', 'p5');
    await zapytaj('DELETE', '/api/fakty/krzp5?osoba=luc');
    const fakt = await usunieta('fakt');
    await zapytaj('DELETE', '/api/osoby/luc');
    const r = await cofnij(fakt);
    expect([r.kod, r.d.blad]).toEqual([409, expect.stringContaining('Najpierw przywróć osobę')]);
    await cofnij(await usunieta('osobę'));
    expect((await cofnij(fakt)).kod).toBe(200);
    expect((await os('luc'))!.fakty).toMatchObject([{ typ: 'Zawód' }]);
  });
  test('nikt nie zostaje własnym przodkiem', async () => {
    // Michał znika spomiędzy dziadka i Tymona, a potem Tymon zostaje ojcem dziadka.
    await zapytaj('DELETE', '/api/zwiazki/r4/osoby/and');
    await zapytaj('DELETE', '/api/osoby/mic');
    expect((await dodaj({ przy: 'and', jako: 'ojciec', zwiazek: '', osoba: null, istniejaca: 'tym' })).kod).toBe(201);
    const bez = bezCzasu(await drzewo());
    const r = await cofnij(await usunieta('osobę'));
    expect([r.kod, r.d.blad]).toEqual([409, expect.stringContaining('własnym przodkiem')]);
    expect(bezCzasu(await drzewo())).toEqual(bez);
  });
  test('przywrócenie też da się cofnąć', async () => {
    await zapytaj('DELETE', '/api/osoby/ewa');
    await dodaj({ przy: 'zyg', zwiazek: 'r4' });
    const bez = bezCzasu(await drzewo());
    await cofnij(await usunieta('osobę'));
    expect((await cofnij((await zmiany())[0]!.id)).kod).toBe(200);
    expect(bezCzasu(await drzewo())).toEqual(bez);
  });
  test('zwykłej zmiany nadal nie cofa ponad nowszą', async () => {
    await zapytaj('DELETE', '/api/zwiazki/r6/osoby/mic');
    await zawod('mic', 'p4');
    expect((await cofnij((await zmiany())[1]!.id)).kod).toBe(409);
  });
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
  test('lista jest bez limitu, oddawana po kawałku, a kosz osobno', async () => {
    for (let i = 0; i < 25; i++) await zawod('mic', `w${i}`);
    await zapytaj('DELETE', '/api/osoby/luc');
    expect(await zmiany()).toHaveLength(20);
    expect((await zapytaj('GET', '/api/zmiany?ile=100')).d).toHaveLength(26);
    const kosz = async () => (await zapytaj('GET', '/api/zmiany?kosz')).d as Zmiana[];
    expect((await kosz()).map((z) => z.co)).toEqual(['Usunięto osobę: Łucja Wilk']);
    await cofnij((await kosz())[0]!.id);
    expect(await kosz()).toEqual([]);
  });
  test('odpowiedź po zapisie podaje numer zmiany do paska „Cofnij”', async () => {
    const r = await p.pytaj('/api/fakty', jj, { method: 'POST', body: JSON.stringify({ u: { osoba: 'mic' }, klucz: 'h', typ: 'Occupation', data: '', miejsce: '', opis: 'x' }) });
    expect(r.headers.get('X-Zmiana')).toBe((await zmiany())[0]!.id);
    expect((await p.pytaj('/api/zmiany', jj)).headers.has('X-Zmiana')).toBe(false);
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
