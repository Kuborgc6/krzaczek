import { expect, test } from 'vitest';
import { zbudujDrzewo } from '../src/serwer/model.ts';
import { odmien, ostrzezenie, ostrzezenieDaty, podobne, proponowaneNazwisko } from '../src/strona/nowaosoba.ts';
import { Rodzina } from '../src/strona/rodzina.ts';
import { maliszewscy } from './zmyslone.ts';

const r = new Rodzina(zbudujDrzewo(maliszewscy(), null));
const ids = (imie: string, nazwisko: string, ur = '', poMezu = '') => podobne(r, { imie, nazwisko, poMezu, ur }).map((o) => o.id);

test('nazwisko odmienia się do płci', () => {
  expect(odmien('Maliszewski', 'k')).toBe('Maliszewska');
  expect(odmien('Maliszewska', 'm')).toBe('Maliszewski');
  expect(odmien('Sawicka-Zawadzka', 'm')).toBe('Sawicki-Zawadzki');
  expect(odmien('Duda', 'm')).toBe('Duda');
  expect(odmien('Maliszewski', '?')).toBe('Maliszewski');
});
test('podpowiedź nazwiska: dziecko i rodzeństwo po ojcu, ojciec po dziecku, matka i partner puste', () => {
  expect(proponowaneNazwisko(r, 'and', 'dziecko', 'r5', 'k')).toBe('Maliszewska');
  expect(proponowaneNazwisko(r, 'ewa', 'dziecko', 'r7', 'm')).toBe('Nowicki');
  expect(proponowaneNazwisko(r, 'ola', 'dziecko', 'r8', 'k')).toBe('Nowicka');
  expect(proponowaneNazwisko(r, 'ewa', 'rodzenstwo', '', 'm')).toBe('Maliszewski');
  expect(proponowaneNazwisko(r, 'ste', 'ojciec', '', 'm')).toBe('Rutkowski');
  expect(proponowaneNazwisko(r, 'ste', 'matka', '', 'k')).toBe('');
  expect(proponowaneNazwisko(r, 'joz', 'partner', '', 'k')).toBe('');
});
test('podobna osoba: to samo imię i nazwisko, rok do 3 lat albo nieznany', () => {
  expect(ids('Ewa', 'Maliszewska')).toEqual(['ewa']);
  expect(ids('ewa ', 'nowicka', '1961')).toEqual(['ewa']);
  expect(ids('Ewa', 'Wrona', '', 'Nowicka')).toEqual(['ewa']);
  expect(ids('Ewa', 'Maliszewska', '1970')).toEqual([]);
  expect(ids('Łucja', 'Wilk', '1970')).toEqual(['luc']);
  expect(ids('Ewa', '')).toEqual([]);
});
test('ostrzega o zbyt młodym rodzicu, ale tylko gdy lata są znane', () => {
  expect(ostrzezenie(r, 'and', 'dziecko', '', '1960')).toContain('6 lat');
  expect(ostrzezenie(r, 'and', 'dziecko', 'r5', '1965')).toContain('8 lat');
  expect(ostrzezenie(r, 'and', 'dziecko', 'r5', '1980')).toBe('');
  expect(ostrzezenie(r, 'fra', 'ojciec', '', '1895')).toContain('6 lat');
  expect(ostrzezenie(r, 'fra', 'ojciec', '', '1910')).toContain('młodszy od dziecka');
  expect(ostrzezenie(r, 'fra', 'ojciec', '', '')).toBe('');
  expect(ostrzezenie(r, 'fra', 'partner', '', '1999')).toBe('');
});
test('przy poprawianiu daty liczą się rodzice i dzieci', () => {
  expect(ostrzezenieDaty(r, 'and', '1994')).toContain('młodszy od dziecka');
  expect(ostrzezenieDaty(r, 'and', '1940')).toContain('tylko 9 lat');
  expect(ostrzezenieDaty(r, 'and', '1954')).toBe('');
  expect(ostrzezenieDaty(r, 'and', '')).toBe('');
});
