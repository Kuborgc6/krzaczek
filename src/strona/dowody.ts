import type { Fakt, Komu } from '../wspolne/typy.ts';
import { nazwa, type Rodzina } from './rodzina.ts';

/** `czyj` to podpis grupy na ekranie, `cel` to karta, na której fakt widać. */
export type FaktOsoby = { f: Fakt; u: Komu; cel: string; czyj: string };
export type ZmianaDowodu = { fakt: string; zmiana: number; ma: boolean; u: Komu; cel: string };

/** Fakty podanych osób, które jest czym potwierdzić. Ślub należy do pary, więc jest na liście raz. */
export function faktyOsob(r: Rodzina, osoby: string[]): FaktOsoby[] {
  const wynik = new Map<string, FaktOsoby>();
  const dodaj = (f: Fakt | null, u: Komu, cel: string, czyj: string) => { if (f && !wynik.has(f.id) && (f.data || f.miejsce || f.opis.trim())) wynik.set(f.id, { f, u, cel, czyj }); };
  for (const id of osoby.filter((x) => r.jest(x))) {
    const o = r.osoba(id);
    for (const f of [o.ur, o.zm, ...o.fakty]) dodaj(f, { osoba: id }, id, nazwa(o));
    for (const { zwiazek: z, osoba: q } of r.partnerzy(id)) for (const f of [z.slub, z.rozwod]) dodaj(f, { zwiazek: z.id }, id, [nazwa(o), q && nazwa(r.osoba(q))].filter(Boolean).join(' i '));
  }
  return [...wynik.values()];
}
export const stanDowodu = (f: Fakt, skan: string) => f.dowody?.find((d) => d.skan === skan);
/** Wszystko, co ten skan potwierdza, także to, co trzeba sprawdzić jeszcze raz. */
export const faktySkanu = (r: Rodzina, skan: string) => faktyOsob(r, r.wszyscy().map((o) => o.id)).filter(({ f }) => stanDowodu(f, skan));

/** Opis urodzin, śmierci i ślubu z importu bywa powtórzeniem nazwiska. */
const bezOpisu = new Set(['Urodziny', 'Śmierć', 'Ślub', 'Rozwód']);
export const opisFaktu = (f: Fakt) => [f.typ, !bezOpisu.has(f.typ) && f.opis, f.data?.tekst, f.miejsce].filter(Boolean).join(', ');

/** Różnica między tym, co skan potwierdza, a tym, co ktoś zaznaczył. Bez podpisu osoby nie ma też potwierdzenia jej faktów. */
export function zmianyDowodow(r: Rodzina, skan: string, osoby: string[], wybrane: string[]): ZmianaDowodu[] {
  const byly = faktySkanu(r, skan);
  const maja = faktyOsob(r, osoby).filter(({ f }) => wybrane.includes(f.id));
  const jest = (a: FaktOsoby[], x: FaktOsoby) => a.some((y) => y.f.id === x.f.id);
  const zmiana = (ma: boolean) => ({ f, u, cel }: FaktOsoby) => ({ fakt: f.id, zmiana: f.zmiana, ma, u, cel });
  return [...maja.filter((x) => !jest(byly, x)).map(zmiana(true)), ...byly.filter((x) => !jest(maja, x)).map(zmiana(false))];
}
