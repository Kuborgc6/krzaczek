import type { SuroweListy } from './model.ts';

export type RodzajBledu = 'haslo' | 'konto' | 'sesja' | 'niedostepny' | 'brak' | 'podglad' | 'zmieniono' | 'uprawnienia';
export class BladGrampsa extends Error {
  rodzaj: RodzajBledu;
  constructor(rodzaj: RodzajBledu) {
    super(`Gramps: ${rodzaj}`);
    this.rodzaj = rodzaj;
  }
}

export type Konto = { dostep: string; wygasa: number; admin: boolean; prywatne: boolean; edycja: boolean };
export type KontoGrampsa = { name: string; full_name: string | null; role: number };
export type RodzajPliku = 'miniatura' | 'duza' | 'oryginal';

const PLIK: Record<RodzajPliku, string> = { miniatura: 'thumbnail/400', duza: 'thumbnail/1600', oryginal: 'file' };
const LISTY = ['people', 'families', 'events', 'places', 'media', 'tags'] as const;
async function nowyUchwyt(r: Response): Promise<string> {
  const zmiany = (await r.json().catch(() => null)) as { type: string; handle: string }[] | null;
  const nowy = zmiany?.find((z) => z.type === 'add')?.handle;
  if (!nowy) throw new BladGrampsa('niedostepny');
  return nowy;
}
const czekaj = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

function konto(token: string): Konto {
  const p = JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString()) as { exp: number; permissions: string[] };
  return {
    dostep: token,
    wygasa: p.exp * 1000,
    admin: p.permissions.includes('EditOtherUser'),
    prywatne: p.permissions.includes('ViewPrivate'),
    edycja: ['AddObject', 'EditObject'].every((x) => p.permissions.includes(x)),
  };
}

export type Zbior = 'people' | 'families' | 'events' | 'places' | 'media' | 'tags' | 'notes' | 'citations';
type Dane = Record<string, unknown> | null;
/** Wpis historii Grampsa. `trans_type`: 0 dodanie, 1 zmiana, 2 usunięcie. */
export type Transakcja = {
  id: number; timestamp: number; connection: { user: { name: string } | null };
  changes: { obj_class: string; trans_type: 0 | 1 | 2; obj_handle: string; old_data?: Dane; new_data?: Dane }[];
};
export const ZBIORY: Record<string, Zbior> = { Person: 'people', Family: 'families', Event: 'events', Place: 'places', Media: 'media', Tag: 'tags', Note: 'notes' };
export type Wpis = { type: 'add' | 'update' | 'delete'; _class: string; handle: string; old: Dane; new: Dane };
const NA_WYSYLKE = 5 * 60_000;

/** Jedyne miejsce, które rozmawia z Grampsem. Zmian w drzewie używa tylko Zapis. */
export class Gramps {
  #url: string;
  #odstep: number;
  #limit: number;
  #kolejka: Promise<unknown> = Promise.resolve();

  constructor(url: string, o: { odstepMs?: number; limitCzasuMs?: number } = {}) {
    this.#url = url;
    this.#odstep = o.odstepMs ?? 1100;
    this.#limit = o.limitCzasuMs ?? 15_000;
  }

  async zaloguj(login: string, haslo: string): Promise<{ konto: Konto; odswiezanie: string }> {
    const d = await this.#token('/api/token/', { 'Content-Type': 'application/json' }, JSON.stringify({ username: login, password: haslo }));
    return { konto: konto(d.access_token), odswiezanie: d.refresh_token! };
  }

  /** Gramps bez tokenu odpowiada 401. Cokolwiek innego to nie on albo jeszcze nie działa. */
  async odpowiada(): Promise<boolean> {
    const r = await this.#zapytaj('/api/metadata/', {}).catch(() => null);
    await r?.body?.cancel();
    return r?.status === 401;
  }

  async odswiez(odswiezanie: string): Promise<Konto> {
    return konto((await this.#token('/api/token/refresh/', { Authorization: `Bearer ${odswiezanie}` })).access_token);
  }

  /** Zmienia hasło właściciela tokenu. Gramps kończy przy tym jego pozostałe sesje, a tej daje nowe tokeny. */
  async zmienHaslo(dostep: string, obecne: string, nowe: string): Promise<{ konto: Konto; odswiezanie: string } | null> {
    const r = await this.#zapytaj('/api/users/-/password/change', {
      method: 'POST', headers: { Authorization: `Bearer ${dostep}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ old_password: obecne, new_password: nowe }),
    });
    const d = (await r.json().catch(() => null)) as { access_token?: string; refresh_token?: string; error?: { message?: string } } | null;
    // Starsze wersje zmieniają hasło, ale nie oddają tokenów.
    if (r.ok) return d?.access_token && d.refresh_token ? { konto: konto(d.access_token), odswiezanie: d.refresh_token } : null;
    if (r.status === 401 || r.status === 422) throw new BladGrampsa('sesja');
    if (r.status === 403) throw new BladGrampsa(/password/i.test(d?.error?.message ?? '') ? 'haslo' : 'konto');
    throw new BladGrampsa(r.status === 405 ? 'konto' : 'niedostepny');
  }

  async uzytkownicy(dostep: string): Promise<KontoGrampsa[]> {
    return (await this.#czytaj('/api/users/', dostep)).json() as Promise<KontoGrampsa[]>;
  }
  async dodajUzytkownika(dostep: string, login: string, d: { full_name: string; email: string; role: number; password: string }): Promise<void> {
    await (await this.#pisz('POST', `/api/users/${encodeURIComponent(login)}/`, dostep, JSON.stringify(d))).body?.cancel();
  }
  /** Nowe hasło i wyłączenie konta kończą w Grampsie wszystkie sesje tej osoby. */
  async zmienUzytkownika(dostep: string, login: string, d: { password: string } | { role: number }): Promise<void> {
    await (await this.#pisz('PUT', `/api/users/${encodeURIComponent(login)}/`, dostep, JSON.stringify(d))).body?.cancel();
  }

  async listy(dostep: string): Promise<{ listy: SuroweListy; startowa: string | null }> {
    const wez = async (co: string) => {
      const r = await this.#czytaj(`/api/${co}/`, dostep);
      return r.json().catch(() => { throw new BladGrampsa('niedostepny'); });
    };
    const [meta, ...dane] = await Promise.all([wez('metadata'), ...LISTY.map(wez)]);
    return {
      listy: Object.fromEntries(LISTY.map((k, i) => [k, dane[i]])) as SuroweListy,
      startowa: (meta as { default_person?: string }).default_person || null,
    };
  }

  async plik(dostep: string, id: string, rodzaj: RodzajPliku): Promise<Response> {
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) throw new BladGrampsa('brak');
    return this.#czytaj(`/api/media/${id}/${PLIK[rodzaj]}`, dostep);
  }

  async lista<T>(dostep: string, co: Zbior, pytanie = ''): Promise<T[]> {
    return (await this.#czytaj(`/api/${co}/${pytanie && `?${pytanie}`}`, dostep)).json() as Promise<T[]>;
  }

  async wez<T = unknown>(dostep: string, co: Zbior, id: string, pytanie = ''): Promise<{ obiekt: T; wersja: string }> {
    const r = await this.#czytaj(`/api/${co}/${id}${pytanie && `?${pytanie}`}`, dostep);
    const wersja = r.headers.get('ETag');
    // Bez znaku wersji nie wiedzielibyśmy, czy nie nadpisujemy cudzej zmiany.
    if (!wersja) throw new BladGrampsa('niedostepny');
    return { obiekt: (await r.json()) as T, wersja };
  }

  async zmien(dostep: string, co: Zbior, id: string, obiekt: object, wersja: string): Promise<void> {
    await (await this.#pisz('PUT', `/api/${co}/${id}`, dostep, JSON.stringify(obiekt), { 'If-Match': wersja })).body?.cancel();
  }

  async dodaj(dostep: string, co: Zbior, obiekt: object): Promise<string> {
    return nowyUchwyt(await this.#pisz('POST', `/api/${co}/`, dostep, JSON.stringify(obiekt)));
  }

  /** Wiele nowych wpisów jako jedna zmiana w Grampsie: albo powstaną wszystkie, albo żaden. */
  async dodajPaczke(dostep: string, obiekty: object[]): Promise<void> {
    await (await this.#pisz('POST', '/api/objects/', dostep, JSON.stringify(obiekty))).body?.cancel();
  }

  async wyslijPlik(dostep: string, plik: Blob, mime: string): Promise<string> {
    return nowyUchwyt(await this.#pisz('POST', '/api/media/', dostep, plik, { 'Content-Type': mime }, NA_WYSYLKE));
  }

  async usun(dostep: string, co: Zbior, id: string): Promise<void> {
    await (await this.#pisz('DELETE', `/api/${co}/${id}`, dostep)).body?.cancel();
  }

  async osobaStartowa(dostep: string): Promise<string | null> {
    return ((await (await this.#czytaj('/api/metadata/', dostep)).json()) as { default_person?: string }).default_person || null;
  }

  async ostatniaTransakcja(dostep: string): Promise<number> {
    const [t] = (await (await this.#czytaj('/api/transactions/history/?sort=-id&page=1&pagesize=1', dostep)).json()) as Transakcja[];
    return t?.id ?? 0;
  }
  async transakcjePo(dostep: string, id: number): Promise<Transakcja[]> {
    return (await this.#czytaj(`/api/transactions/history/?after_id=${id}`, dostep)).json() as Promise<Transakcja[]>;
  }
  async transakcja(dostep: string, id: number): Promise<Transakcja> {
    return (await this.#czytaj(`/api/transactions/history/${id}?old=1&new=1`, dostep)).json() as Promise<Transakcja>;
  }

  /** Obecna postać wpisu tak, jak trzyma ją historia. Null, gdy go nie ma. */
  async surowy(dostep: string, klasa: string, id: string): Promise<Dane> {
    const [z] = (await (await this.#czytaj(`/api/transactions/history/objects/${klasa}/${id}?new=1&sort=-id&page=1&pagesize=1`, dostep)).json()) as Transakcja['changes'];
    return z && z.trans_type !== 2 ? (z.new_data ?? null) : null;
  }

  /** Odwraca podane wpisy jako jedną zmianę. Gramps odmawia, gdy któryś zmienił się od tamtej pory. */
  async odwroc(dostep: string, wpisy: Wpis[], message: string): Promise<void> {
    await (await this.#pisz('POST', `/api/transactions/?${new URLSearchParams({ undo: '1', message })}`, dostep, JSON.stringify(wpisy))).body?.cancel();
  }

  async #pisz(method: string, sciezka: string, dostep: string, body?: BodyInit, naglowki: Record<string, string> = {}, limit = this.#limit): Promise<Response> {
    const r = await this.#zapytaj(sciezka, { method, body, headers: { Authorization: `Bearer ${dostep}`, 'Content-Type': 'application/json', ...naglowki } }, limit);
    if (r.ok) return r;
    const powod = r.status === 400 ? await r.text().catch(() => '') : '';
    await (powod ? null : r.body?.cancel());
    if (powod.includes('Object has changed')) throw new BladGrampsa('zmieniono');
    const rodzaj = ({ 401: 'sesja', 403: 'uprawnienia', 404: 'brak', 412: 'zmieniono' } as const)[r.status as 401];
    // Błąd 400 lub 500 przy zapisie to nasza pomyłka albo nieznana wersja, więc zostawiamy ślad bez treści.
    if (!rodzaj && r.status < 502) console.error(`Gramps odrzucił zapis: ${method} ${sciezka.split('/')[2]} ${r.status}`);
    throw new BladGrampsa(rodzaj ?? 'niedostepny');
  }

  /** Limit czasu dotyczy nagłówków, żeby duży plik mógł się spokojnie pobierać. */
  async #zapytaj(sciezka: string, o: RequestInit, limit = this.#limit): Promise<Response> {
    const stop = new AbortController();
    const zegar = setTimeout(() => stop.abort(), limit);
    try {
      return await fetch(this.#url + sciezka, { ...o, signal: stop.signal, redirect: 'error' });
    } catch {
      throw new BladGrampsa('niedostepny');
    } finally {
      clearTimeout(zegar);
    }
  }

  async #czytaj(sciezka: string, dostep: string): Promise<Response> {
    const r = await this.#zapytaj(sciezka, { headers: { Authorization: `Bearer ${dostep}` } });
    if (r.ok) return r;
    await r.body?.cancel();
    if (r.status === 401 || r.status === 422) throw new BladGrampsa('sesja');
    throw new BladGrampsa(r.status === 404 ? 'brak' : r.status === 415 ? 'podglad' : 'niedostepny');
  }

  /** Gramps przyjmuje jedno logowanie na sekundę z jednego adresu, więc ustawiamy je w kolejce. */
  async #token(sciezka: string, headers: Record<string, string>, body?: string) {
    for (let proba = 0; ; proba++) {
      const moje = this.#kolejka.then(() => this.#zapytaj(sciezka, { method: 'POST', headers, body }));
      this.#kolejka = moje.then(() => czekaj(this.#odstep), () => {});
      const r = await moje;
      if (r.ok) {
        try {
          return (await r.json()) as { access_token: string; refresh_token?: string };
        } catch {
          throw new BladGrampsa('niedostepny');
        }
      }
      const d = (await r.json().catch(() => null)) as { error?: { type?: string } } | null;
      if (r.status === 429 && proba < 2) continue;
      if (r.status === 401 || r.status === 422) throw new BladGrampsa('sesja');
      if (r.status === 403) throw new BladGrampsa(d?.error?.type === 'invalid_credentials' ? 'haslo' : 'konto');
      throw new BladGrampsa('niedostepny');
    }
  }
}
