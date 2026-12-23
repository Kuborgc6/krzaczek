import type { DataPL } from '../wspolne/typy.ts';

export type GrampsData = {
  modifier: number;
  quality: number;
  calendar: number;
  dateval: (number | boolean)[];
  text: string;
  sortval: number;
};

const DOPELNIACZ = ['', 'stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
const MIANOWNIK = ['', 'styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];
const [PRZED, PO, OKOLO, MIEDZY, OKRES, OPIS, OD, DO] = [1, 2, 3, 4, 5, 6, 7, 8];

/** Data Grampsa jako polski tekst na kartę osoby i krótki rok na kafelek w drzewie. */
export function naPolski(d: GrampsData | null | undefined): DataPL | null {
  if (!d) return null;
  const kolejnosc = d.sortval || 0;
  if (d.modifier === OPIS) return d.text ? { tekst: d.text, rok: '', r: 0, kolejnosc } : null;

  // Miesiące innych kalendarzy mają inne nazwy, więc pokazujemy sam rok.
  const nasz = d.calendar === 0 || d.calendar === 1;
  const dzien = (od: number) => {
    const [dz, m, r] = [0, 1, 2].map((i) => Number(d.dateval[od + i] ?? 0)) as [number, number, number];
    if (!nasz || !m) return r ? `${r}` : '';
    return [dz || '', (dz ? DOPELNIACZ : MIANOWNIK)[m], r || ''].filter(Boolean).join(' ');
  };
  const a = dzien(0);
  if (!a) return null;
  const b = dzien(4);
  const podwojna = (d.modifier === MIEDZY || d.modifier === OKRES) && b;
  let tekst = a;
  if (d.modifier === PRZED) tekst = `przed ${a}`;
  if (d.modifier === PO) tekst = `po ${a}`;
  if (d.modifier === OKOLO) tekst = `ok. ${a}`;
  if (d.modifier === OD) tekst = `od ${a}`;
  if (d.modifier === DO) tekst = `do ${a}`;
  if (podwojna) tekst = d.modifier === MIEDZY ? `między ${a} a ${b}` : (a + b).includes(' ') ? `${a} – ${b}` : `${a}–${b}`;
  if (d.quality === 1) tekst += ' (szacunkowo)';
  if (d.quality === 2) tekst += ' (wyliczone)';
  if (d.calendar === 1) tekst += ' (kalendarz juliański)';
  if (!nasz) return { tekst: `${tekst} (inny kalendarz)`, rok: '', r: 0, kolejnosc };

  const r = Number(d.dateval[2] ?? 0);
  let przed = '';
  if (d.modifier === PRZED) przed = 'przed ';
  else if (d.modifier === PO) przed = 'po ';
  else if (d.modifier === OKOLO || d.modifier === MIEDZY || d.quality) przed = 'ok. ';
  return { tekst, rok: r ? `${przed}${r}` : '', r, kolejnosc };
}
