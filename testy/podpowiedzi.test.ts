import { expect, test } from 'vitest';
import { kadrTwarzy, podpowiedzi } from '../src/strona/opisywanie.ts';

test.each([
  ['Wesele Zygmunta', ['Śluby']], ['ŚLUB w Lipnicy', ['Śluby']], ['Wigilia u babci', ['Święta']], ['Pierwsza komunia Ewy', ['Komunie']],
  ['Tata w wojsku', ['Wojsko']], ['Klasa 3b, szkoła', ['Szkoła']], ['Akt urodzenia', ['Akty i metryki']], ['Lista gości', []], ['Fakty', []], ['', []],
])('%s', (opis, etykiety) => { expect(podpowiedzi(opis, [], [])).toEqual(etykiety); });
test('najpierw z opisu, potem najczęstsze, bez już wybranych i bez powtórek', () => {
  expect(podpowiedzi('Ślub i Wigilia', ['Album', 'Dom', 'Album', 'śluby'], ['Święta'])).toEqual(['śluby', 'Album', 'Dom']);
});
test('ramka wokół twarzy: kwadrat w pikselach, liczby całkowite, nie wychodzi za zdjęcie', () => {
  expect(kadrTwarzy(50, 50, 400, 200, 20)).toEqual([45, 40, 55, 60]);
  expect(kadrTwarzy(0, 100, 400, 200, 20)).toEqual([0, 80, 10, 100]);
  for (const p of [6, 20, 90]) for (const x of [0, 33.3, 100]) {
    const r = kadrTwarzy(x, x, 777, 1234, p);
    expect(r.every((n) => Number.isInteger(n) && n >= 0 && n <= 100) && r[0] < r[2] && r[1] < r[3]).toBe(true);
  }
});
test('własne foldery są zawsze pod ręką, także puste', () => {
  const uzywane = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
  expect(podpowiedzi('Ślub', uzywane, ['Listy z wojska'], ['Listy z wojska', 'Album'])).toEqual(['Śluby', 'Album', 'A', 'B', 'C', 'D']);
  const duzo = uzywane.map((x) => `Folder ${x}`);
  expect(podpowiedzi('', [], [], duzo)).toEqual(duzo);
});
