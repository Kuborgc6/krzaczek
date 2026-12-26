import { czytajDate, naPolski } from '../wspolne/daty.ts';
import type { Relacja } from '../wspolne/fakty.ts';
import { plain } from '../wspolne/tekst.ts';
import { BEZ_IMIENIA } from '../wspolne/fakty.ts';
import type { Osoba, Plec, ZmianaDanych } from '../wspolne/typy.ts';
import type { Rodzina } from './rodzina.ts';

const NAJMLODSZY_RODZIC = 13;
const ROZNICA_LAT = 3;

export const rodowe = (o: Osoba) => o.panienskie || o.nazwisko;

/** Dane osoby w podziale z formularza: nazwisko rodowe osobno od tego po mężu. */
export const daneOsoby = (o: Osoba): ZmianaDanych => ({ imie: o.imie === BEZ_IMIENIA ? '' : o.imie, nazwisko: rodowe(o), poMezu: o.panienskie ? o.nazwisko : '', plec: o.plec });

/** Kowalski i Kowalska. Innych nazwisk nie ruszamy. */
export function odmien(n: string, plec: Plec): string {
  if (plec === '?') return n;
  return n.split('-').map((x) => (plec === 'k' ? x.replace(/(sk|ck|dzk)i$/, '$1a') : x.replace(/(sk|ck|dzk)a$/, '$1i'))).join('-');
}

export function proponowaneNazwisko(r: Rodzina, przy: string, jako: Relacja, zwiazek: string, plec: Plec): string {
  if (jako === 'partner' || jako === 'matka') return '';
  const z = r.drzewo.zwiazki.find((x) => x.id === zwiazek);
  const wzor = jako === 'dziecko' ? (z?.a ?? przy) : przy;
  return odmien(rodowe(r.osoba(wzor)), plec);
}

const rok = (data: string) => naPolski(czytajDate(data))?.r || 0;
const rowne = (s: string) => plain(s.trim());

/** Kandydaci na „to ta sama osoba”. */
export function podobne(r: Rodzina, n: { imie: string; nazwisko: string; poMezu: string; ur: string }): Osoba[] {
  const imie = rowne(n.imie);
  const nazwiska = [n.nazwisko, n.poMezu].map(rowne).filter(Boolean);
  if (!imie || !nazwiska.length) return [];
  const ur = rok(n.ur);
  return r.wszyscy().filter((o) => {
    const jego = o.ur?.data?.r;
    return rowne(o.imie) === imie && [o.nazwisko, o.panienskie, ...o.inne].some((x) => x && nazwiska.includes(rowne(x)))
      && (!ur || !jego || Math.abs(ur - jego) <= ROZNICA_LAT);
  }).slice(0, 4);
}

const lat = (n: number) => `${n} ${n === 1 ? 'rok' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'lata' : 'lat'}`;

/** Pusty tekst znaczy, że wiek rodziców i dzieci wygląda zwyczajnie albo go nie znamy. */
export function ostrzezenie(r: Rodzina, przy: string, jako: Relacja, zwiazek: string, ur: string): string {
  const moj = rok(ur);
  if (!moj || jako === 'partner') return '';
  const urodzony = (id: string | null) => (id ? r.osoba(id).ur?.data?.r || 0 : 0);
  const z = r.drzewo.zwiazki.find((x) => x.id === (jako === 'dziecko' ? zwiazek : r.osoba(przy).rodzice));
  const pary: [number, number][] = jako === 'ojciec' || jako === 'matka'
    ? (z?.dzieci.map((d) => d.id) ?? [przy]).map((d) => [moj, urodzony(d)])
    : (z ? [z.a, z.b] : [przy]).map((p) => [urodzony(p), moj]);
  return zaMlody(pary);
}

/** To samo pytanie, gdy ktoś poprawia datę urodzenia osoby, która już ma rodziców i dzieci. */
export function ostrzezenieDaty(r: Rodzina, id: string, ur: string): string {
  const moj = rok(ur);
  const jego = (x: string) => r.osoba(x).ur?.data?.r || 0;
  return moj ? zaMlody([...r.rodzice(id).map((p): [number, number] => [jego(p), moj]), ...r.dzieci(id).map((d): [number, number] => [moj, jego(d)])]) : '';
}

function zaMlody(pary: [number, number][]): string {
  const roznice = pary.filter(([a, b]) => a && b).map(([a, b]) => b - a).sort((a, b) => a - b);
  const naj = roznice[0];
  if (naj === undefined || naj >= NAJMLODSZY_RODZIC) return '';
  return naj <= 0 ? 'Rodzic byłby młodszy od dziecka albo w tym samym wieku. Na pewno tak ma być?' : `Między rodzicem a dzieckiem byłoby tylko ${lat(naj)}. Na pewno tak ma być?`;
}
