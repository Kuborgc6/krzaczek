import { expect, test } from 'vitest';
import { zbudujDrzewo } from '../src/serwer/model.ts';
import { dopisek, lata, nazwa, Rodzina } from '../src/strona/rodzina.ts';
import { Budowa, maliszewscy } from './zmyslone.ts';

const r = new Rodzina(zbudujDrzewo(maliszewscy(), 'and'));
const kto = (q: string) => r.szukaj(q).map((o) => o.id);

test('pokrewieństwo', () => {
  expect(r.rodzice('and')).toEqual(['zyg', 'ire']);
  expect([r.ojciec('zuz'), r.matka('zuz')]).toEqual([null, 'ola']);
  expect(r.dzieci('and')).toEqual(['pio', 'mag', 'mic']);
  expect(r.partnerzy('and').map((p) => p.osoba)).toEqual(['bar', 'joa']);
  expect(r.rodzenstwo('zyg')).toEqual([{ id: 'joz', przyrodnie: true, wspolny: 'ant' }, { id: 'wan', przyrodnie: false, wspolny: 'ant' }]);
  expect([r.glebokosc('ant'), r.glebokosc('and'), r.glebokosc('zuz')]).toEqual([0, 2, 4]);
});
test('podpisy', () => {
  expect(nazwa(r.osoba('ste'))).toBe('Stefania Maliszewska');
  expect(r.dopisek('ste')).toBe('z domu Rutkowska');
  expect(r.dopisek('ire')).toBe('żona: Zygmunt Maliszewski');
  expect(r.dopisek('ire', ['zyg'])).toBe('');
  expect(r.dopisek('ste', ['ant'])).toBe('z domu Rutkowska');
  expect(r.dopisek('and')).toBe('');
  expect(dopisek(r.osoba('ste'))).toBe('z domu Rutkowska');
  expect([lata(r.osoba('zyg')), lata(r.osoba('and')), lata(r.osoba('luc'))]).toEqual(['1927–1999', 'ur. 1954', 'data nieznana']);
});
test('szukanie bez polskich znaków, po nazwisku męża, miejscu i roku', () => {
  expect(kto('lucja')).toEqual(['luc']);
  expect(kto('maliszewska irena')).toEqual(['ire']);
  expect(kto('kalinowski').sort()).toEqual(['fra', 'hel', 'ire']);
  expect(kto('kalinowska').sort()).toEqual(['fra', 'hel', 'ire']);
  expect(kto('rutkowska')).toEqual(['ste']);
  expect(kto('borki 1954')).toEqual(['and']);
  expect(kto('lis')[0]).toBe('bar'); // dalej mogą być urodzeni w listopadzie
  expect(kto('lis')).not.toContain('ant');
  expect(kto('zzz')).toEqual([]);
  expect(kto('   ')).toEqual([]);
});
test('własne nazwisko przed nazwiskiem męża', () => {
  expect(kto('kalinowska')[0]).not.toBe('hel');
});
test('osoba będąca własnym dziadkiem nie zawiesza', () => {
  const b = new Budowa();
  b.os('a', 'A', 'X', 'm');
  b.os('b', 'B', 'X', 'm');
  b.rodz('r1', 'a', null, ['b']);
  b.rodz('r2', 'b', null, ['a']);
  expect(new Rodzina(zbudujDrzewo(b.l, 'a')).glebokosc('a')).toBe(5);
});
test('nazwisko męża bez wpisanego ślubu: szukanie znajduje, karta nie zgaduje', () => {
  const l = maliszewscy();
  const f = l.families.find((x) => x.mother_handle === 'ire')!;
  Object.assign(f, { type: 'Unknown', event_ref_list: [] });
  const x = new Rodzina(zbudujDrzewo(l, 'and'));
  expect(x.szukaj('irena maliszewska').map((o) => o.id)).toEqual(['ire']);
  expect(x.dopisek('ire')).toBe('');
});
test('po rozwodzie nie piszemy „żona”', () => {
  const b = new Budowa();
  b.os('a', 'Jan', 'X', 'm');
  b.os('b', 'Ewa', 'Y', 'k');
  b.rodz('r', 'a', 'b', [], { slub: 1980, rozwod: 1990 });
  expect(new Rodzina(zbudujDrzewo(b.l, 'a')).dopisek('b')).toBe('');
});
