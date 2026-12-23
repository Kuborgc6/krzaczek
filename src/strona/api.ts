import type { Drzewo } from '../wspolne/typy.ts';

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
    r = await fetch(sciezka, o);
  } catch {
    throw new BladApi(0, 'Nie ma połączenia z internetem. Sprawdź je i spróbuj ponownie.');
  }
  if (r.ok) return r;
  const d = (await r.json().catch(() => null)) as { blad?: string } | null;
  throw new BladApi(r.status, d?.blad ?? 'Coś poszło nie tak. Spróbuj jeszcze raz.');
}

export const ja = async () => (await zapytaj('/api/ja')).json() as Promise<{ login: string; admin: boolean }>;
export async function pobierzDrzewo(): Promise<{ drzewo: Drzewo; znak: string }> {
  const r = await zapytaj('/api/drzewo');
  const drzewo = (await r.json().catch(() => { throw new BladApi(502, 'Drzewo nie dotarło w całości. Spróbuj ponownie.'); })) as Drzewo;
  return { drzewo, znak: r.headers.get('ETag') ?? '' };
}
export const zaloguj = (login: string, haslo: string) =>
  zapytaj('/api/logowanie', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login, haslo }) });
export const wyloguj = () => zapytaj('/api/wylogowanie', { method: 'POST' });
export const plik = (id: string, rodzaj: 'miniatura' | 'duza' | 'oryginal') => `/api/plik/${id}/${rodzaj}`;
