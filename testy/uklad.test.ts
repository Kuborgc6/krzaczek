import { expect, test } from 'vitest';
import { zbudujDrzewo } from '../src/serwer/model.ts';
import { Rodzina } from '../src/strona/rodzina.ts';
import { KARTA, ulozDrzewo, type Uklad, type Widok } from '../src/strona/uklad.ts';
import { ulozWachlarz } from '../src/strona/wachlarz.ts';
import { duzaRodzina } from './duze.ts';
import { Budowa, maliszewscy } from './zmyslone.ts';

const mala = new Rodzina(zbudujDrzewo(maliszewscy(), 'and'));
const duza = new Rodzina(zbudujDrzewo(duzaRodzina(), 'and'));
const w = (srodek: string, o: Partial<Widok> = {}): Widok => ({ typ: 'drzewo', srodek, strona: '', rodzenstwoRozwiniete: false, waski: false, szeroki: false, ...o });
const nachodzi = (u: Uklad) => {
  const k = [...u.karty, ...(u.stos ? [{ ...u.stos, id: 'stos' }] : [])];
  return k.some((a, i) => k.slice(i + 1).some((b) => Math.abs(a.x - b.x) < KARTA.w && Math.abs(a.y - b.y) < KARTA.h));
};
const kuzyni = () => {
  const b = new Budowa();
  for (const [i, p] of [['d', 'm'], ['o1', 'm'], ['o2', 'm'], ['k1', 'm'], ['k2', 'k'], ['x', 'm']] as const) b.os(i, i, 'X', p);
  b.rodz('r1', 'd', null, ['o1', 'o2']);
  b.rodz('r2', 'o1', null, ['k1']);
  b.rodz('r3', 'o2', null, ['k2']);
  b.rodz('r4', 'k1', 'k2', ['x']);
  return new Rodzina(zbudujDrzewo(b.l, 'x'));
};

test('400 osób: w żadnym widoku karty się nie nakładają ani nie powtarzają', () => {
  const ludzie = duza.wszyscy();
  expect(ludzie.length).toBeGreaterThan(380);
  let najwiecej = 0;
  for (const { id } of ludzie)
    for (const typ of ['drzewo', 'klepsydra'] as const)
      for (const strona of typ === 'klepsydra' ? (['', 'm', 'k'] as const) : ([''] as const))
        for (const waski of [true, false])
          for (const rodzenstwoRozwiniete of [true, false]) {
            const u = ulozDrzewo(duza, w(id, { typ, strona, waski, rodzenstwoRozwiniete }));
            if (nachodzi(u) || new Set(u.karty.map((k) => k.id)).size !== u.karty.length) expect.fail(`${typ} ${strona} ${id}`);
            if (u.karty[0]!.id !== id || u.karty[0]!.x || u.karty[0]!.y) expect.fail(`środek ${id}`);
            najwiecej = Math.max(najwiecej, u.karty.length);
          }
  for (const { id } of ludzie) {
    const u = ulozDrzewo(duza, w(id, { szeroki: true }));
    if (nachodzi(u) || new Set(u.karty.map((k) => k.id)).size !== u.karty.length || u.stos) expect.fail(`szeroki ${id}`);
  }
  expect(najwiecej).toBeLessThanOrEqual(60);
});
test('dwa śluby Andrzeja, dzieci pod właściwym', () => {
  const u = ulozDrzewo(mala, w('and'));
  expect(u.plakietki.map((p) => p.tekst)).toEqual(['1. ślub 1978', '2. ślub 1993']);
  const x = Object.fromEntries(u.karty.map((k) => [k.id, k.x]));
  expect(x.pio! < x.mag! && x.mag! < x.mic!).toBe(true);
  expect(x.bar! < 0 && x.joa! > 0).toBe(true);
});
test('jeden rodzic, związek bez ślubu, nieznany partner', () => {
  expect(ulozDrzewo(mala, w('zuz')).karty.filter((k) => k.y < 0 && k.y > -200).map((k) => k.id)).toEqual(['ola']);
  const b = new Budowa();
  for (const i of ['p', 's1', 's2', 'c']) b.os(i, i, 'X', i === 'p' ? 'm' : 'k');
  b.rodz('a', 'p', 's1', [], { slub: 1950 });
  b.rodz('b', 'p', 's2', [], { type: 'Unmarried' });
  b.rodz('c', 'p', null, ['c'], { type: 'Unknown' });
  const u = ulozDrzewo(new Rodzina(zbudujDrzewo(b.l, 'p')), w('p'));
  expect(u.plakietki.map((p) => p.tekst)).toEqual(['1. ślub 1950', '2. związek', 'rodzic nieznany']);
  expect(nachodzi(u)).toBe(false);
});
test('rodzeństwo jako stos, przyrodnie linią przerywaną', () => {
  expect(ulozDrzewo(mala, w('zyg')).stos).toMatchObject({ ile: 2 });
  const u = ulozDrzewo(mala, w('zyg', { rodzenstwoRozwiniete: true }));
  expect(u.stos).toBeNull();
  expect(u.karty.map((k) => k.id)).toEqual(expect.arrayContaining(['joz', 'wan']));
  expect(u.linie.filter((l) => l.przerywana)).toHaveLength(1);
});
test('znaczek ukrytych bliskich', () => {
  expect(ulozDrzewo(mala, w('and')).karty.find((k) => k.id === 'mic')!.ukryci).toBe(2);
});
test('kuzyni: wspólny przodek raz w klepsydrze, dwa razy w wachlarzu', () => {
  const r = kuzyni();
  const u = ulozDrzewo(r, w('x', { typ: 'klepsydra' }));
  expect(u.karty.filter((k) => k.id === 'd')).toHaveLength(1);
  expect(nachodzi(u)).toBe(false);
  expect(ulozWachlarz(r, 'x', false).pola.filter((p) => p.id === 'd')).toHaveLength(2);
});
test('wachlarz: tyle pokoleń, ile jest, od 1 do 5', () => {
  const ile = (r: Rodzina, id: string) => { const f = ulozWachlarz(r, id, false); return [f.pokolen, f.pola.length]; };
  expect([ile(mala, 'ant'), ile(mala, 'ire'), ile(mala, 'and'), ile(mala, 'ola'), ile(mala, 'zuz')]).toEqual([[1, 2], [1, 2], [2, 6], [3, 14], [4, 30]]);
  const najglebsza = duza.wszyscy().find((o) => duza.glebokosc(o.id) === 5)!;
  expect(ile(duza, najglebsza.id)).toEqual([5, 62]);
  expect(ulozWachlarz(mala, 'zuz', false).pola.filter((p) => p.pokolenie === 1).map((p) => [p.strona, p.id])).toEqual([['m', null], ['k', 'ola']]);
});
test('pętla w danych i osoba samotna', () => {
  const b = new Budowa();
  for (const i of ['a', 'b', 'c']) b.os(i, i, 'X', 'm');
  b.rodz('r1', 'a', null, ['b']);
  b.rodz('r2', 'b', null, ['a']);
  const r = new Rodzina(zbudujDrzewo(b.l, 'a'));
  const t = performance.now();
  for (const typ of ['drzewo', 'klepsydra'] as const) expect(nachodzi(ulozDrzewo(r, w('a', { typ })))).toBe(false);
  ulozWachlarz(r, 'a', true);
  expect(performance.now() - t).toBeLessThan(100);
  expect(ulozDrzewo(r, w('c'))).toMatchObject({ karty: [{ id: 'c' }], linie: [], stos: null });
});
test('szeroki widok: pradziadkowie, rodzeństwo rodziców i swoje', () => {
  const id = (u: Uklad) => u.karty.map((k) => k.id);
  const bliskie = id(ulozDrzewo(mala, w('mic')));
  const u = ulozDrzewo(mala, w('mic', { szeroki: true }));
  for (const x of ['ant', 'ste', 'fra', 'hel', 'ewa']) {
    expect(bliskie).not.toContain(x);
    expect(id(u)).toContain(x);
  }
  const k = Object.fromEntries(u.karty.map((x) => [x.id, x]));
  expect(k.ewa!.y).toBe(k.and!.y);
  expect(k.ewa!.x).toBeLessThan(k.and!.x);
  expect(k.ant!.y).toBeLessThan(k.zyg!.y);
  const a = ulozDrzewo(mala, w('and', { szeroki: true }));
  expect(id(a)).toEqual(expect.arrayContaining(['joz', 'wan', 'ewa']));
  expect(a.linie.filter((l) => l.przerywana)).toHaveLength(1);
});
