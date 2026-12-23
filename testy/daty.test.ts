import { expect, test } from 'vitest';
import { naPolski, type GrampsData } from '../src/serwer/daty.ts';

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
