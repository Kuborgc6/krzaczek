import { expect, test } from 'vitest';
import { zbudujDrzewo } from '../src/serwer/model.ts';
import { foldery, szukajSkanow, wFolderze } from '../src/strona/foldery.ts';
import { Rodzina } from '../src/strona/rodzina.ts';
import { maliszewscy } from './zmyslone.ts';

const r = new Rodzina(zbudujDrzewo(maliszewscy(), 'and'));
const m = r.drzewo.materialy;
const id = (q: string) => szukajSkanow(r, m, q).map((x) => x.id);

test('folder od czterech rzeczy, tematy przed osobami', () => {
  expect(foldery(r)).toEqual([
    { klucz: 'l:Śluby', tytul: 'Śluby', ile: 4 },
    { klucz: 'p:zyg', tytul: 'Zygmunt Maliszewski', osoba: 'zyg', ile: 4 },
  ]);
  expect(foldery(r, 5)).toEqual([]);
  expect(foldery(r, 3).map((f) => f.klucz)).toContain('p:and');
});
test('jeden skan w kilku folderach', () => {
  for (const k of ['l:Śluby', 'p:zyg']) expect(wFolderze(m, k).map((x) => x.id)).toContain('m1');
});
test('szukanie po opisie, osobie, roku, rodzaju i etykiecie', () => {
  expect(id('wigilia')).toEqual(['m2']);
  expect(id('lis')).toEqual(['m5']);
  expect(id('1948')).toEqual(['m4']);
  expect(id('dokument')).toEqual(['m3', 'm4']);
  expect(id('swieta')).toEqual(['m2']);
  expect(id('')).toHaveLength(8);
});
test('własny folder widać od razu, pusty też, i nie dubluje się z tym, który powstał sam', () => {
  const s = maliszewscy();
  for (const n of ['krzaczek:folder:Listy z wojska', 'krzaczek:folder:Śluby']) s.tags.push({ handle: n.length.toString(), name: n });
  const x = new Rodzina(zbudujDrzewo(s, 'and'));
  expect(x.drzewo.foldery.toSorted()).toEqual(['Listy z wojska', 'Śluby']);
  expect(foldery(x)).toEqual([
    { klucz: 'l:Śluby', tytul: 'Śluby', ile: 4 },
    { klucz: 'l:Listy z wojska', tytul: 'Listy z wojska', ile: 0 },
    { klucz: 'p:zyg', tytul: 'Zygmunt Maliszewski', osoba: 'zyg', ile: 4 },
  ]);
});
