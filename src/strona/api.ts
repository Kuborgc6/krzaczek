import type { Drzewo } from '../wspolne/typy.ts';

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

export const ja = async () => (await zapytaj('/api/ja')).json() as Promise<{ login: string; admin: boolean; wersja: string }>;
export async function pobierzDrzewo(swieze = false): Promise<{ drzewo: Drzewo; znak: string; pobrano: number }> {
  const r = await zapytaj(`/api/drzewo${swieze ? '?swieze' : ''}`);
  const drzewo = (await r.json().catch(() => { throw new BladApi(502, 'Drzewo nie dotarło w całości. Spróbuj ponownie.'); })) as Drzewo;
  return { drzewo, znak: r.headers.get('ETag') ?? '', pobrano: Date.parse(r.headers.get('X-Pobrano') ?? '') || Date.now() };
}
export const zaloguj = (login: string, haslo: string) =>
  zapytaj('/api/logowanie', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login, haslo }) });
export const zmienHaslo = async (obecne: string, nowe: string) =>
  (await zapytaj('/api/haslo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ obecne, nowe }) })).json() as Promise<{ zalogowany: boolean }>;
export const wyloguj = () => zapytaj('/api/wylogowanie', { method: 'POST' });
/** Dlaczego obrazek się nie wczytał. Tylko 404 znaczy, że pliku naprawdę nie ma. */
export async function powodBraku(adres: string): Promise<string> {
  const kod = await fetch(adres, { method: 'HEAD', redirect: 'manual' }).then((r) => r.status, () => 0);
  return kod === 404 ? 'Nie ma pliku' : kod === 415 || kod === 200 ? 'Brak podglądu' : NIE_WCZYTANO;
}
export const NIE_WCZYTANO = 'Nie udało się wczytać';
export const plik = (id: string, rodzaj: 'miniatura' | 'duza' | 'oryginal') => `/api/plik/${id}/${rodzaj}`;
