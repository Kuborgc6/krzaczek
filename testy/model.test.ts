import { describe, expect, test } from 'vitest';
import { zbudujDrzewo } from '../src/serwer/model.ts';
import { plain } from '../src/wspolne/tekst.ts';
import { Budowa, maliszewscy, nazwa } from './zmyslone.ts';

const d = zbudujDrzewo(maliszewscy(), 'and');
const os = (id: string, z = d) => z.osoby.find((o) => o.id === id)!;
const zw = (id: string, z = d) => z.zwiazki.find((o) => o.id === id)!;
const mat = (id: string, z = d) => z.materialy.find((o) => o.id === id)!;

describe('nazwiska', () => {
  test('nazwisko po mężu z Grampsa jest pierwsze, rodowe obok', () => {
    expect(os('ste')).toMatchObject({ nazwisko: 'Maliszewska', panienskie: 'Rutkowska' });
  });
  test('bez nazwiska po mężu zostaje rodowe i nic nie jest odmieniane', () => {
    expect(os('ire')).toMatchObject({ nazwisko: 'Kalinowska', panienskie: '' });
  });
  test('główne nazwisko po mężu, rodowe w dodatkowych', () => {
    const b = new Budowa();
    const p = b.os('x', 'Ada', 'Mazur', 'k');
    p.primary_name = nazwa('Ada', 'Mazur', 'Married Name');
    p.alternate_names = [nazwa('Ada', 'Lis', 'Birth Name'), nazwa('Ada', 'Lisowa', 'Also Known As')];
    expect(os('x', zbudujDrzewo(b.l, null))).toMatchObject({ nazwisko: 'Mazur', panienskie: 'Lis', inne: ['Lisowa'] });
  });
  test('braki i przedrostki', () => {
    const b = new Budowa();
    b.os('x', '', '', '?');
    b.os('y', 'Karl', 'Ball', 'm').primary_name.surname_list[0]!.prefix = 'von';
    const z = zbudujDrzewo(b.l, null);
    expect(os('x', z)).toMatchObject({ imie: 'Imię nieznane', nazwisko: '', plec: '?' });
    expect(os('y', z).nazwisko).toBe('von Ball');
  });
});

describe('życie i fakty', () => {
  test('urodziny z miejscem, brak urodzin to null', () => {
    expect(os('and').ur).toMatchObject({ data: { tekst: '30 listopada 1954' }, miejsce: 'Borki' });
    expect(os('luc')).toMatchObject({ ur: null, zm: null, nieZyje: false });
  });
  test('sam pogrzeb znaczy, że osoba nie żyje', () => {
    const b = new Budowa();
    b.os('x', 'Jan', 'Lis', 'm', { zdarzenia: [{ type: 'Burial', kiedy: 1950 }] });
    expect(os('x', zbudujDrzewo(b.l, null))).toMatchObject({ zm: null, nieZyje: true });
  });
  test('fakty po polsku, po dacie, bez daty na końcu, tylko własne', () => {
    const b = new Budowa();
    b.os('x', 'Jan', 'Lis', 'm', { ur: 1900, zm: 1980, zdarzenia: [
      { type: 'Occupation', opis: 'Zecer' }, { type: 'Residence', kiedy: 1930 }, { type: 'Baptism', kiedy: 1901 },
      { type: 'Baptism', kiedy: 1925, rola: 'Godfather' }, { type: 'LVG', kiedy: 1940 }] });
    expect(os('x', zbudujDrzewo(b.l, null)).fakty.map((f) => f.typ)).toEqual(['Chrzest', 'Zamieszkanie', 'LVG', 'Zawód']);
  });
});

describe('związki', () => {
  test('po dacie ślubu, z rozwodem', () => {
    expect(os('and').zwiazki).toEqual(['r5', 'r6']);
    expect(zw('r5')).toMatchObject({ a: 'and', b: 'bar', bezSlubu: false, koniec: 'rozwód w 1990', slub: { data: { r: 1978 } } });
  });
  test('bez ślubu i nieznany rodzic', () => {
    expect(zw('r9')).toMatchObject({ bezSlubu: true, malzenstwo: false, slub: null });
    expect(zw('r8')).toMatchObject({ a: null, b: 'ola', bezSlubu: false, malzenstwo: false });
    expect(zw('r5').malzenstwo).toBe(true);
  });
  test('Unmarried ze zdarzeniem ślubu to jednak ślub', () => {
    const b = new Budowa();
    b.os('x', 'A', 'B', 'm');
    b.rodz('r', 'x', null, [], { type: 'Unmarried', slub: 1950 });
    expect(zw('r', zbudujDrzewo(b.l, null)).bezSlubu).toBe(false);
  });
  test('rodzice biologiczni przed adopcyjnymi', () => {
    const b = new Budowa();
    for (const i of ['a', 'b', 'c']) b.os(i, i, 'X', 'm');
    b.rodz('adopcyjna', 'a', null, ['c'], { relacja: 'Adopted' });
    b.rodz('rodzona', 'b', null, ['c']);
    const z = zbudujDrzewo(b.l, null);
    expect(os('c', z).rodzice).toBe('rodzona');
    expect(zw('adopcyjna', z).dzieci).toEqual([{ id: 'c', adopcja: true }]);
  });
  test('odwołania do ukrytych rekordów znikają bez błędu', () => {
    const l = maliszewscy();
    l.people = l.people.filter((p) => p.handle !== 'zyg');
    l.events = l.events.slice(5);
    l.media = l.media.filter((m) => m.handle !== 'm1');
    const z = zbudujDrzewo(l, 'zyg');
    expect(zw('r4', z)).toMatchObject({ a: null, b: 'ire' });
    expect(zw('r2', z).dzieci).toEqual([{ id: 'wan', adopcja: false }]);
    expect(z.materialy.flatMap((m) => m.osoby).some((o) => o.id === 'zyg')).toBe(false);
    expect(z.start).not.toBe('zyg');
  });
});

describe('materiały', () => {
  test('rodzaj, ramki i etykiety', () => {
    expect(mat('m3').rodzaj).toBe('dokument');
    expect(mat('m4')).toMatchObject({ rodzaj: 'dokument', etykiety: ['Wojsko'] });
    expect(mat('m1')).toMatchObject({ rodzaj: 'zdjecie', osoby: [{ id: 'zyg', rect: [20, 20, 40, 50] }, { id: 'ire' }] });
    expect(mat('m7').etykiety).toEqual(['Śluby']);
  });
  test('zdjęcia ze zdarzeń i rodzin należą do osób, bez powtórzeń', () => {
    const b = new Budowa();
    b.os('x', 'A', 'B', 'm', { zdarzenia: [{ type: 'Baptism', media: ['s'] }] });
    b.os('y', 'C', 'D', 'k');
    b.rodz('r', 'x', 'y', [], { media: ['s'] });
    b.skan('s', 'Skan', ['x']);
    expect(mat('s', zbudujDrzewo(b.l, null)).osoby.map((o) => o.id).sort()).toEqual(['x', 'y']);
  });
  test('portret to pierwszy obraz, nie pdf', () => {
    expect(os('zyg').foto).toEqual({ id: 'm1', rect: [20, 20, 40, 50] });
    expect(os('pio').foto).toBeNull();
  });
});

test('osoba startowa', () => {
  expect(d.start).toBe('and');
  expect(zbudujDrzewo(maliszewscy(), 'nie-ma').start).toBe('and');
  expect(zbudujDrzewo(new Budowa().l, null).start).toBeNull();
});
test('porównywanie bez polskich znaków', () => {
  expect(plain('Łucja ZIĘBA-Żółć')).toBe('lucja zieba-zolc');
});
test('5000 osób poniżej sekundy', () => {
  const b = new Budowa();
  for (let i = 0; i < 5000; i++) b.l.people.push({ ...b.os(`o${i}`, 'Jan', 'Lis', 'm'), handle: `q${i}` });
  for (let i = 0; i < 4000; i += 2) b.l.families.push({ handle: `f${i}`, change: 1, father_handle: `o${i}`, mother_handle: null, type: 'Married', child_ref_list: [{ ref: `o${i + 1}`, frel: 'Birth', mrel: 'Birth' }], event_ref_list: [], media_list: [] });
  const t = performance.now();
  zbudujDrzewo(b.l, null);
  expect(performance.now() - t).toBeLessThan(1000);
});
test('techniczne znaczniki z importu i puste fakty nie trafiają na kartę', () => {
  const b = new Budowa();
  b.os('x', 'Jan', 'X', 'm', { ur: 1950, zdarzenia: [
    { type: '_UPD', opis: '6 NOV 2023 10:01:05 GMT -0600' }, { type: 'Residence' }, { type: 'Residence', kiedy: 1980 },
    { type: 'Occupation', opis: 'Stolarz' }, { type: 'Burial' }] });
  const o = zbudujDrzewo(b.l, null).osoby[0]!;
  expect(o.fakty.map((f) => f.typ)).toEqual(['Zamieszkanie', 'Zawód']);
  expect(o.nieZyje).toBe(true);
});
test('osoba na skanie tylko przez ślub jest tak oznaczona', () => {
  const b = new Budowa();
  b.os('a', 'A', 'X', 'm'); b.os('b', 'B', 'X', 'k');
  b.skan('s', 'Ślub', ['a'], { tagi: ['krzaczek:do-opisania'] });
  b.rodz('r', 'a', 'b', [], { slub: 1950, media: ['s'] });
  expect(zbudujDrzewo(b.l, null).materialy[0]).toMatchObject({ zmiana: 1000, doOpisania: true, etykiety: [], osoby: [{ id: 'a', rect: null }, { id: 'b', rect: null, posrednio: true }] });
});
