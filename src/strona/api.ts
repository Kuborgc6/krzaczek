import type { Relacja } from '../wspolne/fakty.ts';
import type { Drzewo, Plec, Ramka, Zgloszenie, Zmiana } from '../wspolne/typy.ts';

export const WEJSCIE_WYGASLO = -1;
export class BladApi extends Error {
  kod: number;
  constructor(kod: number, tekst: string) {
    super(tekst);
    this.kod = kod;
  }
}

async function zapytaj(sciezka: string, o?: RequestInit): Promise<Response> {
  let r: Response;
  try {
    r = await fetch(sciezka, { ...o, redirect: 'manual' });
  } catch {
    throw new BladApi(0, 'Nie ma połączenia z internetem. Sprawdź je i spróbuj ponownie.');
  }
  // Nasz serwer nigdy nie przekierowuje, robi to tylko Cloudflare, gdy wejście wygasło.
  if (r.type === 'opaqueredirect') throw new BladApi(WEJSCIE_WYGASLO, 'Co jakiś czas prosimy o ponowne potwierdzenie maila.');
  if (r.ok) return r;
  const d = (await r.json().catch(() => null)) as { blad?: string } | null;
  throw new BladApi(r.status, d?.blad ?? 'Coś poszło nie tak. Spróbuj jeszcze raz.');
}

export const ja = async () => (await zapytaj('/api/ja')).json() as Promise<{ login: string; admin: boolean; zapis: boolean; wersja: string }>;
export async function pobierzDrzewo(swieze = false): Promise<{ drzewo: Drzewo; znak: string; pobrano: number }> {
  const r = await zapytaj(`/api/drzewo${swieze ? '?swieze' : ''}`);
  const drzewo = (await r.json().catch(() => { throw new BladApi(502, 'Drzewo nie dotarło w całości. Spróbuj ponownie.'); })) as Drzewo;
  return { drzewo, znak: r.headers.get('ETag') ?? '', pobrano: Date.parse(r.headers.get('X-Pobrano') ?? '') || Date.now() };
}
export const zaloguj = (login: string, haslo: string) =>
  zapytaj('/api/logowanie', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login, haslo }) });
export const zmienHaslo = async (obecne: string, nowe: string) =>
  (await zapytaj('/api/haslo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ obecne, nowe }) })).json() as Promise<{ zalogowany: boolean }>;
type NowaZmiana = { id: string; uwagi?: string[] };
const sluchacze = new Set<(z: NowaZmiana) => void>();
/** Woła po każdej zmianie w drzewie, którą da się cofnąć. `uwagi` ma tylko samo cofnięcie. */
export const naZmiane = (f: (z: NowaZmiana) => void) => { sluchacze.add(f); return () => void sluchacze.delete(f); };
const wyslijJson = async (metoda: string, sciezka: string, x?: unknown, cofniecie = false) => {
  const r = await zapytaj(sciezka, { method: metoda, ...(x !== undefined && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(x) }) });
  const id = r.headers.get('X-Zmiana');
  const uwagi = cofniecie ? ((await r.json()) as { uwagi: string[] }).uwagi : undefined;
  if (id) for (const f of sluchacze) f({ id, ...(uwagi && { uwagi }) });
  return r;
};

export const wyslijSkan = async (p: File, osoba: string) =>
  (await zapytaj(`/api/skany?${new URLSearchParams({ osoba })}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: p })).json() as Promise<{ id: string; byl: boolean }>;
export type OpisSkanu = {
  zmiana: number; opis: string; data: string | null; rodzaj: 'zdjecie' | 'dokument'; etykiety: string[];
  dodane: { id: string; rect: Ramka | null }[]; usuniete: string[];
};
export const opiszSkan = (id: string, x: OpisSkanu) => wyslijJson('PUT', `/api/skany/${id}`, x);
export const usunSkan = (id: string) => wyslijJson('DELETE', `/api/skany/${id}`);
export const pobierzZgloszenia = async () => (await zapytaj('/api/zgloszenia')).json() as Promise<Zgloszenie[]>;
export const wyslijZgloszenie = (x: Pick<Zgloszenie, 'rodzaj' | 'cel' | 'tresc'>) => wyslijJson('POST', '/api/zgloszenia', x);
export const zamknijZgloszenie = (id: string) => wyslijJson('DELETE', `/api/zgloszenia/${id}`);
export type NowaOsoba = { imie: string; nazwisko: string; poMezu: string; plec: Plec; ur: string; urMiejsce: string; nieZyje: boolean; zm: string };
export type Dodanie = { klucz: string; przy: string; jako: Relacja; zwiazek: string; slub: 'tak' | 'nie' | 'nie wiadomo'; slubData: string; osoba: NowaOsoba | null; istniejaca: string };
export type DaneOsoby = Pick<NowaOsoba, 'imie' | 'nazwisko' | 'poMezu' | 'plec'> & { zmiana: number };
/** Czyj jest fakt: osoby albo związku. */
export type Komu = { osoba: string } | { zwiazek: string };
export const dodajOsobe = (x: Dodanie) => wyslijJson('POST', '/api/osoby', x);
export const poprawOsobe = (id: string, x: DaneOsoby) => wyslijJson('PUT', `/api/osoby/${id}`, x);
export const usunOsobe = (id: string) => wyslijJson('DELETE', `/api/osoby/${id}`);
export const odlacz = (zwiazek: string, osoba: string) => wyslijJson('DELETE', `/api/zwiazki/${zwiazek}/osoby/${osoba}`);
export const dodajFakt = (x: { u: Komu; klucz: string; typ: string; data: string; miejsce: string; opis: string }) => wyslijJson('POST', '/api/fakty', x);
export const poprawFakt = (id: string, x: { u: Komu; zmiana: number; data: string | null; miejsce: string; opis: string }) => wyslijJson('PUT', `/api/fakty/${id}`, x);
export const usunFakt = (id: string, u: Komu) => wyslijJson('DELETE', `/api/fakty/${id}?${new URLSearchParams(u)}`);
export const pobierzZmiany = async (ile: number) => (await zapytaj(`/api/zmiany?ile=${ile}`)).json() as Promise<Zmiana[]>;
export const pobierzKosz = async () => (await zapytaj('/api/zmiany?kosz')).json() as Promise<Zmiana[]>;
export const cofnijZmiane = (id: string) => wyslijJson('POST', `/api/zmiany/${id}/cofnij`, {}, true);
export const wyloguj = () => zapytaj('/api/wylogowanie', { method: 'POST' });
/** Dlaczego obrazek się nie wczytał. Tylko 404 znaczy, że pliku naprawdę nie ma. */
export async function powodBraku(adres: string): Promise<string> {
  const kod = await fetch(adres, { method: 'HEAD', redirect: 'manual' }).then((r) => r.status, () => 0);
  return kod === 404 ? 'Nie ma pliku' : kod === 415 || kod === 200 ? 'Brak podglądu' : NIE_WCZYTANO;
}
export const NIE_WCZYTANO = 'Nie udało się wczytać';
export const plik = (id: string, rodzaj: 'miniatura' | 'duza' | 'oryginal') => `/api/plik/${id}/${rodzaj}`;
