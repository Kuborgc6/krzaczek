import type { Material } from '../wspolne/typy.ts';
import { nazwa, pasuje, rdzen, slowa, type Rodzina } from './rodzina.ts';

export const PROG = 4;
export type Folder = { klucz: string; tytul: string; osoba?: string; ile: number };

/** Klucz to `l:etykieta` albo `p:osoba`. Folder jest widokiem, ten sam skan może być w kilku. */
export const DO_OPISANIA = 'o:';
export const wFolderze = (m: Material[], klucz: string) => {
  if (klucz === DO_OPISANIA) return m.filter((x) => x.doOpisania);
  const co = klucz.slice(2);
  return m.filter((x) => (klucz.startsWith('p:') ? x.osoby.some((o) => o.id === co) : x.etykiety.includes(co)));
};

export function tytulFolderu(r: Rodzina, klucz: string): string {
  const co = klucz.slice(2);
  if (klucz === DO_OPISANIA) return 'Do opisania';
  if (!klucz.startsWith('p:')) return co;
  return r.jest(co) ? nazwa(r.osoba(co)) : 'Folder';
}

export function foldery(r: Rodzina, prog = PROG): Folder[] {
  // Własny folder jest od razu, nawet pusty.
  const wlasne = new Set(r.drzewo.foldery.map((e) => `l:${e}`));
  const ile = new Map<string, number>([...wlasne].map((k) => [k, 0]));
  for (const m of r.drzewo.materialy)
    for (const k of [...m.etykiety.map((e) => `l:${e}`), ...m.osoby.map((o) => `p:${o.id}`)]) ile.set(k, (ile.get(k) ?? 0) + 1);
  return [...ile].filter(([k, n]) => n >= prog || wlasne.has(k))
    .map(([klucz, n]) => ({ klucz, tytul: tytulFolderu(r, klucz), ...(klucz.startsWith('p:') && { osoba: klucz.slice(2) }), ile: n }))
    .sort((a, b) => Number(!!a.osoba) - Number(!!b.osoba) || b.ile - a.ile || a.tytul.localeCompare(b.tytul, 'pl'));
}

export const RODZAJ = { zdjecie: 'Zdjęcie', dokument: 'Dokument' } as const;

export function szukajSkanow(r: Rodzina, m: Material[], q: string): Material[] {
  const t = slowa(q);
  if (!t.length) return m;
  return m.filter((x) => {
    const tekst = `${rdzen([x.opis, x.data?.tekst ?? '', RODZAJ[x.rodzaj], ...x.etykiety].join(' '))}${x.osoby.map((o) => r.tekst(o.id)).join('')}`;
    return pasuje(tekst, t);
  });
}
