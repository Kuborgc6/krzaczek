import type { Material, Ramka } from '../wspolne/typy.ts';
import { rdzen } from './rodzina.ts';

/** Początek słowa z opisu i folder, który z niego wynika. */
const Z_OPISU: [RegExp, string][] = [
  [/ (slub|wesel|zaslubin)/, 'Śluby'],
  [/ (wigili|boze narodz|wielkanoc|swieta |swiat |choink)/, 'Święta'],
  [/ (chrzest|chrzcin|chrztu)/, 'Chrzciny'],
  [/ komuni/, 'Komunie'],
  [/ (wojsk|front|mundur|zolnierz)/, 'Wojsko'],
  [/ (szkol|klasa |klasy |matur|swiadectw)/, 'Szkoła'],
  [/ (pogrzeb|cmentarz|nagrob)/, 'Pogrzeby'],
  [/ (wakacj|wczas|urlop)/, 'Wakacje'],
  [/ (listy |list do |list od |pocztowk|kartka z )/, 'Listy'],
  [/ (akt |metryk|dowod osob|legitymacj|paszport)/, 'Akty i metryki'],
];
const NAJWIECEJ = 6;
const rowne = (a: string, b: string) => a.toLocaleLowerCase('pl') === b.toLocaleLowerCase('pl');

/** Etykiety do stuknięcia: wynikające z opisu, własne foldery (zawsze wszystkie), potem najczęściej używane w rodzinie. */
export function podpowiedzi(opis: string, uzywane: string[], wybrane: string[], foldery: string[] = []): string[] {
  const ile = new Map<string, number>();
  for (const e of uzywane) ile.set(e, (ile.get(e) ?? 0) + 1);
  const tekst = `${rdzen(opis)} `;
  const zOpisu = Z_OPISU.filter(([w]) => w.test(tekst)).map(([, e]) => [...foldery, ...uzywane].find((u) => rowne(u, e)) ?? e);
  const czeste = [...ile].sort((a, b) => b[1] - a[1]).map(([e]) => e);
  const wynik: string[] = [];
  const dodaj = (l: string[], limit = Infinity) => { for (const e of l) if (wynik.length < limit && ![...wybrane, ...wynik].some((x) => rowne(x, e))) wynik.push(e); };
  dodaj(zOpisu, NAJWIECEJ);
  dodaj(foldery);
  dodaj(czeste, NAJWIECEJ);
  return wynik;
}

/** Kwadrat wokół miejsca dotknięcia, w procentach zdjęcia, tak jak zapisuje to Gramps. `rozmiar` to procent krótszego boku. */
export function kadrTwarzy(x: number, y: number, w: number, h: number, rozmiar: number): Ramka {
  const bok = (Math.min(w, h) * rozmiar) / 100;
  const os = (srodek: number, dl: number): [number, number] => {
    const n = Math.max(1, Math.min(100, Math.round((bok / dl) * 100)));
    const od = Math.round(Math.max(0, Math.min(100 - n, srodek - n / 2)));
    return [od, od + n];
  };
  const [[x1, x2], [y1, y2]] = [os(x, w), os(y, h)];
  return [x1, y1, x2, y2];
}

export type Szkic = {
  zmiana: number; opis: string; data: string; dataBylo: string; rodzaj: Material['rodzaj']; etykiety: string[];
  osoby: { id: string; rect: Ramka | null; stala?: true }[];
  /** Zaznaczone potwierdzenia. Brak znaczy, że nikt ich nie ruszał. */
  dowody?: string[];
};
export const nowySzkic = (m: Material): Szkic => ({
  zmiana: m.zmiana, opis: m.opis, data: m.data?.tekst ?? '', dataBylo: m.data?.tekst ?? '', rodzaj: m.rodzaj, etykiety: m.etykiety,
  osoby: m.osoby.map(({ id, rect, posrednio }) => ({ id, rect, ...(posrednio && { stala: true as const }) })),
});
/** Niezapisane opisy czekają tu do zamknięcia strony, więc przypadkowe „wstecz” niczego nie kasuje. */
export const szkice = new Map<string, Szkic>();

/** Do serwera idzie tylko to, co się zmieniło u osób, a data tylko wtedy, gdy ktoś ją ruszył. */
export function doWyslania(m: Material, s: Szkic) {
  const przed = new Map(m.osoby.map((o) => [o.id, o]));
  return {
    zmiana: s.zmiana, opis: s.opis, rodzaj: s.rodzaj, etykiety: s.etykiety,
    data: s.data.trim() === s.dataBylo ? null : s.data.trim(),
    dodane: s.osoby.filter((o) => !przed.has(o.id) || String(przed.get(o.id)!.rect) !== String(o.rect)).map(({ id, rect }) => ({ id, rect })),
    usuniete: m.osoby.filter((o) => !o.posrednio && !s.osoby.some((x) => x.id === o.id)).map((o) => o.id),
  };
}
