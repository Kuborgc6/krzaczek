import type { SuroweListy } from './model.ts';

export type RodzajBledu = 'haslo' | 'konto' | 'sesja' | 'niedostepny' | 'brak' | 'podglad';
export class BladGrampsa extends Error {
  rodzaj: RodzajBledu;
  constructor(rodzaj: RodzajBledu) {
    super(`Gramps: ${rodzaj}`);
    this.rodzaj = rodzaj;
  }
}

export type Konto = { dostep: string; wygasa: number; admin: boolean; prywatne: boolean };
export type RodzajPliku = 'miniatura' | 'duza' | 'oryginal';

const PLIK: Record<RodzajPliku, string> = { miniatura: 'thumbnail/400', duza: 'thumbnail/1600', oryginal: 'file' };
const LISTY = ['people', 'families', 'events', 'places', 'media', 'tags'] as const;
const czekaj = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

function konto(token: string): Konto {
  const p = JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString()) as { exp: number; permissions: string[] };
  return {
    dostep: token,
    wygasa: p.exp * 1000,
    admin: p.permissions.includes('EditOtherUser'),
    prywatne: p.permissions.includes('ViewPrivate'),
  };
}

/** Jedyne miejsce, które rozmawia z Grampsem. Poza logowaniem i zmianą własnego hasła wyłącznie czyta. */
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

  /** Limit czasu dotyczy nagłówków, żeby duży plik mógł się spokojnie pobierać. */
  async #zapytaj(sciezka: string, o: RequestInit): Promise<Response> {
    const stop = new AbortController();
    const zegar = setTimeout(() => stop.abort(), this.#limit);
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
