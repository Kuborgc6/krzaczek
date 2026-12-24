import { describe, expect, test } from 'vitest';
import { czytajDate, naPolski, type GrampsData } from '../src/wspolne/daty.ts';

const d = (modifier: number, dateval: (number | boolean)[], o: Partial<GrampsData> = {}): GrampsData =>
  ({ modifier, dateval, quality: 0, calendar: 0, text: '', sortval: 5, ...o });

test.each<[string, GrampsData, string, string, number]>([
  ['pełna', d(0, [12, 5, 1920, false]), '12 maja 1920', '1920', 1920],
  ['miesiąc', d(0, [0, 5, 1945, false]), 'maj 1945', '1945', 1945],
  ['rok', d(0, [0, 0, 1920, false]), '1920', '1920', 1920],
  ['przed', d(1, [0, 0, 1939, false]), 'przed 1939', 'przed 1939', 1939],
  ['po', d(2, [3, 4, 1700, false]), 'po 3 kwietnia 1700', 'po 1700', 1700],
  ['około', d(3, [0, 0, 1920, false]), 'ok. 1920', 'ok. 1920', 1920],
  ['między', d(4, [0, 0, 1746, false, 0, 0, 1755, false]), 'między 1746 a 1755', 'ok. 1746', 1746],
  ['okres', d(5, [0, 0, 1800, false, 0, 0, 1805, false]), '1800–1805', '1800', 1800],
  ['od', d(7, [0, 0, 1950, false]), 'od 1950', '1950', 1950],
  ['do', d(8, [0, 0, 1950, false]), 'do 1950', '1950', 1950],
  ['szacunkowa', d(0, [0, 0, 1850, false], { quality: 1 }), '1850 (szacunkowo)', 'ok. 1850', 1850],
  ['wyliczona', d(0, [0, 0, 1850, false], { quality: 2 }), '1850 (wyliczone)', 'ok. 1850', 1850],
  ['juliańska', d(0, [24, 4, 1827, true], { calendar: 1 }), '24 kwietnia 1827 (kalendarz juliański)', '1827', 1827],
  ['opisowa', d(6, [0, 0, 0, false], { text: 'na Wielkanoc' }), 'na Wielkanoc', '', 0],
  ['dzień i miesiąc bez roku', d(0, [12, 5, 0, false]), '12 maja', '', 0],
  ['dokładny okres', d(5, [1, 9, 1939, false, 5, 10, 1939, false]), '1 września 1939 – 5 października 1939', '1939', 1939],
  ['inny kalendarz', d(0, [0, 3, 164, false], { calendar: 5 }), '164 (inny kalendarz)', '', 0],
])('%s', (_, wejscie, tekst, rok, r) => {
  expect(naPolski(wejscie)).toEqual({ tekst, rok, r, kolejnosc: 5 });
});

test('brak daty', () => {
  expect(naPolski(d(0, [0, 0, 0, false]))).toBeNull();
  expect(naPolski(null)).toBeNull();
  expect(naPolski(undefined)).toBeNull();
});

describe('czytanie dat wpisanych ręcznie', () => {
  const po = (s: string) => { const d = czytajDate(s); return d && naPolski(d)?.tekst; };
  test.each([
    ['1920', '1920'], [' 1920 r. ', '1920'], ['w 1920 roku', '1920'], ['maj 1920', 'maj 1920'], ['12 maja 1920', '12 maja 1920'], ['12 Maj 1920r', '12 maja 1920'],
    ['12.05.1920', '12 maja 1920'], ['12/5/1920', '12 maja 1920'], ['1920-05-12', '12 maja 1920'], ['05.1920', 'maj 1920'], ['12 V 1920', '12 maja 1920'],
    ['ok. 1920', 'ok. 1920'], ['około maja 1920', 'ok. maj 1920'], ['przed 1939', 'przed 1939'], ['po 12.05.1920', 'po 12 maja 1920'], ['Po 1945', 'po 1945'],
    ['1914-1918', '1914–1918'], ['1914 – 1918', '1914–1918'], ['od 1914 do 1918', '1914–1918'], ['między 1914 a 1918', 'między 1914 a 1918'], ['miedzy 1914 i 1918', 'między 1914 a 1918'],
    ['od 1914', 'od 1914'], ['do 1918', 'do 1918'], ['lata 50.', 'między 1950 a 1959'], ['lata 60-te', 'między 1960 a 1969'], ['lata 1930.', 'między 1930 a 1939'], ['29 lutego 1920', '29 lutego 1920'],
  ])('%s', (wpis, tekst) => { expect(po(wpis)).toBe(tekst); });
  test.each(['', 'nie wiem', '32 maja 1920', '30.02.1920', '29 lutego 1921', '13.13.1920', '20', '12 maja', '3020', '1918-1914', 'między 1918 a 1914', '1920 1921', 'lata 55.'])('nie zgaduje: „%s”', (wpis) => { expect(czytajDate(wpis)).toBeNull(); });
  test('własny zapis czyta się z powrotem tak samo', () => {
    for (const s of ['ok. maj 1920', 'między 1914 a 1918', '1914–1918', 'przed 12 maja 1920', 'od 1914']) expect(po(s)).toBe(s);
  });
});
