import { plain } from './tekst.ts';
import type { DataPL } from './typy.ts';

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

export type DataGrampsa = { _class: 'Date'; calendar: 0; modifier: number; quality: 0; newyear: 0; dateval: (number | boolean)[]; text: ''; format: null; sortval: 0 };
export const zapisDaty = (modifier: number, a: number[] = [0, 0, 0], b?: number[]): DataGrampsa =>
  ({ _class: 'Date', calendar: 0, modifier, quality: 0, newyear: 0, dateval: [...a, false, ...(b ? [...b, false] : [])], text: '', format: null, sortval: 0 });

const RZYMSKIE = ['', 'i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii'];
const NAZWY = [DOPELNIACZ, MIANOWNIK].map((n) => n.map(plain));
const miesiac = (s: string) => Math.max(0, ...[...NAZWY, RZYMSKIE].map((n) => n.indexOf(s)));

/** Jeden dzień, miesiąc albo rok. Miesiąca i dnia brak to zero, tak jak w Grampsie. */
function kiedy(s: string): number[] | null {
  let d = 0, m = 0, r = 0;
  let x: RegExpExecArray | null;
  if ((x = /^(\d{4})$/.exec(s))) r = +x[1]!;
  else if ((x = /^(\d{4})-(\d\d?)-(\d\d?)$/.exec(s))) [r, m, d] = [+x[1]!, +x[2]!, +x[3]!];
  else if ((x = /^(\d\d?)[./](\d\d?)[./](\d{4})$/.exec(s))) [d, m, r] = [+x[1]!, +x[2]!, +x[3]!];
  else if ((x = /^(\d\d?)[./](\d{4})$/.exec(s))) [m, r] = [+x[1]!, +x[2]!];
  else if ((x = /^(?:(\d\d?) )?([a-z]+) (\d{4})$/.exec(s))) {
    [d, m, r] = [+(x[1] ?? 0), miesiac(x[2]!), +x[3]!];
    if (!m) return null;
  } else return null;
  if (r < 1000 || r > new Date().getFullYear()) return null;
  if (s.length > 4 && (m < 1 || m > 12)) return null;
  if (x[0] !== s || (d === 0 && /^(\d\d?[./ ]){2}\d{4}$/.test(s))) return null;
  if (d > new Date(Date.UTC(r, m, 0)).getUTCDate()) return null;
  return [d, m, r];
}

/** Czyta datę wpisaną zwykłym językiem. Gdy nie jest pewne, co znaczy, zwraca null zamiast zgadywać. */
export function czytajDate(tekst: string): DataGrampsa | null {
  const s = plain(tekst).trim().replace(/\s+/g, ' ').replace(/^(w|we) (?=\d)/, '').replace(/(\d{4}) ?(r\.?|roku?|rok)(?= |$)/g, '$1');
  const jedna = (modifier: number, a: string) => { const d = kiedy(a); return d && zapisDaty(modifier, d); };
  const dwie = (modifier: number, a: string, b: string) => {
    const [x, y] = [kiedy(a), kiedy(b)];
    const n = (d: number[]) => d[2]! * 400 + d[1]! * 32 + d[0]!;
    return x && y && n(x) < n(y) ? zapisDaty(modifier, x, y) : null;
  };
  let x: RegExpExecArray | null;
  if ((x = /^lata (\d\d)?(\d0)(\.|-?te|-?tych)?$/.exec(s))) { const od = +`${x[1] ?? 19}${x[2]}`; return dwie(MIEDZY, `${od}`, `${od + 9}`); }
  if ((x = /^miedzy (.+) (?:a|i) (.+)$/.exec(s))) return dwie(MIEDZY, x[1]!, x[2]!);
  if ((x = /^od (.+) do (.+)$/.exec(s))) return dwie(OKRES, x[1]!, x[2]!);
  if ((x = /^(.+?) ?[–—] ?(.+)$/.exec(s) ?? /^(.+) - (.+)$/.exec(s) ?? /^(\d{4})-(\d{4})$/.exec(s))) return dwie(OKRES, x[1]!, x[2]!);
  if ((x = /^(okolo|ok\.?|przed|po|od|do) ?(?=\S)(.+)$/.exec(s))) {
    const jak = { przed: PRZED, po: PO, od: OD, do: DO }[x[1]!] ?? OKOLO;
    // „około maja 1920”: w dopełniaczu, ale bez dnia.
    return jedna(jak, x[2]!);
  }
  return jedna(0, s);
}
