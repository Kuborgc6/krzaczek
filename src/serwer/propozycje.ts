import type { Komu, Propozycja, TrescFaktu, ZmianaDanych } from '../wspolne/typy.ts';
import { data, sprawdzDodanie, sprawdzNowyFakt, tekst } from './osoby.ts';
import { jestId, obiekt, zle } from './zapis.ts';

const wybierz = <T>(x: unknown, pola: Record<string, (x: unknown) => unknown>): T => {
  const d = obiekt(x);
  return Object.fromEntries(Object.entries(pola).flatMap(([k, sprawdz]) => (d[k] === undefined ? [] : [[k, sprawdz(d[k])]]))) as T;
};
const plec = (x: unknown) => { if (x !== 'm' && x !== 'k' && x !== '?') throw zle(); return x; };
const slowo = (x: unknown) => tekst(x);
const kiedy = (x: unknown) => { const t = tekst(x); if (t) data(t); return t; };
const DANE = { imie: slowo, nazwisko: slowo, poMezu: slowo, plec };
const FAKT = { data: kiedy, miejsce: slowo, opis: (x: unknown) => tekst(x, 500) };
const FAKT_BYLO = { ...FAKT, data: slowo };
export const sprawdzKomu = (x: unknown): Komu => {
  const { osoba, zwiazek } = obiekt(x);
  if (jestId(osoba)) return { osoba };
  if (jestId(zwiazek)) return { zwiazek };
  throw zle();
};
const niepusta = <T extends object>(x: T): T => { if (!Object.keys(x).length) throw zle('Nic się nie zmieniło.'); return x; };

/**
 * Sprawdza propozycję tak samo jak zapis administratora i zostawia tylko znane pola.
 * Daty zostają tak, jak je wpisano, bo dopiero przyjęcie zamieni je na zapis Grampsa.
 */
export function sprawdzPropozycje(x: unknown): { cel: string; propozycja: Propozycja } {
  const { cel, propozycja } = obiekt(x);
  if (!jestId(cel)) throw zle();
  const p = obiekt(propozycja);
  if (p.co === 'osoba') {
    const { osoba: _o, slubData: _s, ...d } = sprawdzDodanie(p.dane);
    if (d.przy !== cel) throw zle();
    const surowe = obiekt(p.dane);
    const osoba = d.istniejaca ? null : { ...wybierz<object>(surowe.osoba, { ...DANE, ur: slowo, urMiejsce: slowo, zm: slowo }), nieZyje: obiekt(surowe.osoba).nieZyje === true };
    return { cel, propozycja: { co: 'osoba', dane: { ...d, slubData: tekst(surowe.slubData), osoba } } as Propozycja };
  }
  if (p.co === 'fakt') {
    const { u, klucz, typ, miejsce, opis } = sprawdzNowyFakt(p.dane);
    return { cel, propozycja: { co: 'fakt', dane: { u, klucz, typ, data: tekst(obiekt(p.dane).data), miejsce, opis } } };
  }
  if (p.co === 'dane') return { cel, propozycja: { co: 'dane', dane: niepusta(wybierz<ZmianaDanych>(p.dane, DANE)), bylo: wybierz(p.bylo, DANE) } };
  if (p.co === 'dowod' && jestId(p.skan) && jestId(p.fakt)) return { cel, propozycja: { co: 'dowod', skan: p.skan, fakt: p.fakt, u: sprawdzKomu(p.u), bylo: tekst(p.bylo) } };
  if (p.co === 'poprawka' && jestId(p.fakt)) {
    const u = sprawdzKomu(p.u);
    return { cel, propozycja: { co: 'poprawka', fakt: p.fakt, u, dane: niepusta(wybierz<TrescFaktu>(p.dane, FAKT)), bylo: wybierz(p.bylo, FAKT_BYLO) } };
  }
  throw zle();
}
