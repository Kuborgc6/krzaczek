import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { straznikAccess, zamkniete } from './access.ts';
import { sprawdzZmianeDowodu } from './dowody.ts';
import { sprawdzKomu, sprawdzPropozycje } from './propozycje.ts';
import { dodajDomownika, domownicy, sprawdzNoweKonto, sprawdzZmianeKonta, zmienDomownika } from './domownicy.ts';
import { Dziennik, type Kto } from './dziennik.ts';
import { BladGrampsa, type Gramps, type Konto, type RodzajPliku } from './gramps.ts';
import type { Konfiguracja } from './konfiguracja.ts';
import { HASLO_MIN } from '../wspolne/haslo.ts';
import { DNI_SESJI, type Sesje } from './sesje.ts';
import { komuZAdresu, Osoby, sprawdzDane, sprawdzDodanie, sprawdzFakt, sprawdzNowyFakt } from './osoby.ts';
import { Zapas } from './zapas.ts';
import { BladZapisu, jestId, sprawdzFolder, sprawdzOpis, sprawdzZgloszenie, Zapis, obiekt, zle } from './zapis.ts';

export type Zaleznosci = { wersja: string; strona: string; access: Konfiguracja['access']; gramps: Gramps; sesje: Sesje; zapis: boolean; katalog: string };
type Srodowisko = { Variables: { login: string; konto: Konto ; kto?: Kto } };

const CSP = "default-src 'self'; img-src 'self' blob: https://raw.githubusercontent.com/kuborgc6/krzaczek/main/src/strona/public/apple-touch-icon.png; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'";
const CIASTKO = 'krzaczek';
const NIEDOSTEPNE = 'Drzewo jest chwilowo niedostępne. Spróbuj za kilka minut.';
const WYSWIETLANE = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'application/pdf']);
const PROB = 5;
const BLOKADA = 15 * 60_000;

/** Tyle zmian oddajemy, gdy strona nie powie, ile chce. */
const NA_RAZ = 20;
const wydajCiastko = (c: Context, id: string) =>
  setCookie(c, CIASTKO, id, { prefix: 'host', httpOnly: true, secure: true, sameSite: 'Lax', path: '/', maxAge: DNI_SESJI * 86400 });

export function zbuduj(z: Zaleznosci): Hono<Srodowisko> {
  const app = new Hono<Srodowisko>();
  const zapas = new Zapas(z.gramps);
  const dziennik = new Dziennik(z.gramps, z.katalog);
  const zapis = new Zapis(z.gramps, dziennik, () => zapas.uniewaznij());
  const osoby = new Osoby(z.gramps, zapis.poKolei);
  const proby = new Map<string, { ile: number; do: number }>();

  /** Liczy próbę z góry, żeby wiele naraz nie obeszło limitu. Zwraca sposób na jej cofnięcie albo null, gdy limit wyczerpany. */
  const proba = (login: string) => {
    const klucz = login.toLowerCase();
    const teraz = Date.now();
    for (const [k, p] of proby) if (p.do < teraz) proby.delete(k);
    const p = proby.get(klucz) ?? { ile: 0, do: 0 };
    if (p.ile >= PROB) return null;
    proby.set(klucz, { ile: p.ile + 1, do: teraz + BLOKADA });
    return { udana: () => void proby.delete(klucz), cofnij: () => { const w = proby.get(klucz); if (w) w.ile--; } };
  };
  const ZA_DUZO = 'Za dużo prób. Spróbuj za 15 minut.';

  app.onError((e, c) => {
    if (e instanceof BladZapisu) return c.json({ blad: e.message }, e.kod);
    if (e instanceof BladGrampsa) {
      if (e.rodzaj === 'sesja') return c.json({ blad: 'Zaloguj się jeszcze raz.' }, 401);
      if (e.rodzaj === 'brak') return c.json({ blad: 'Tego już nie ma w drzewie.' }, 404);
      if (e.rodzaj === 'podglad') return c.json({ blad: 'Brak podglądu' }, 415);
      if (e.rodzaj === 'zmieniono') return c.json({ blad: 'Ktoś zmienił to w tym samym czasie. Spróbuj jeszcze raz.' }, 409);
      if (e.rodzaj === 'uprawnienia') return c.json({ blad: 'Twoje konto nie może tego zrobić.' }, 403);
      return c.json({ blad: NIEDOSTEPNE }, 503);
    }
    console.error('Nieoczekiwany błąd:', e.name, e.stack?.split('\n')[1]?.trim());
    return c.json({ blad: 'Coś poszło nie tak. Spróbuj jeszcze raz.' }, 500);
  });

  app.use(async (c, next) => {
    await next();
    if (c.var.kto?.zmiana) c.header('X-Zmiana', c.var.kto.zmiana);
    if (!c.res.headers.has('Content-Security-Policy')) c.header('Content-Security-Policy', CSP);
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('Referrer-Policy', 'no-referrer');
    // Bez tego przeglądarka potrafi pokazywać starą stronę i pominąć ponowne wejście przez Cloudflare.
    if (c.res.headers.get('Content-Type')?.startsWith('text/html')) c.header('Cache-Control', 'no-cache');
  });

  app.get('/zdrowie', (c) => c.json({ ok: true, wersja: z.wersja }));
  app.use(z.access === 'brak' ? zamkniete(z.gramps) : straznikAccess(z.access));

  /* Żądania zmieniające sesję tylko z naszej strony. Za tunelem adres wewnętrzny jest inny, więc porównujemy hosty. */
  app.use('/api/*', async (c, next) => {
    if (c.req.method !== 'GET' && c.req.method !== 'HEAD') {
      const skad = c.req.header('Sec-Fetch-Site');
      const origin = c.req.header('Origin');
      const nasz = skad === 'same-origin' || (!skad && (!origin || URL.parse(origin)?.host === c.req.header('Host')));
      if (!nasz) return c.json({ blad: 'Otwórz stronę jeszcze raz.' }, 403);
    }
    return next();
  });

  app.post('/api/logowanie', async (c) => {
    const d = (await c.req.json().catch(() => null)) as { login?: unknown; haslo?: unknown } | null;
    const { login, haslo } = d ?? {};
    if (typeof login !== 'string' || typeof haslo !== 'string' || !login.trim() || !haslo || login.length + haslo.length > 1000)
      return c.json({ blad: 'Wpisz login i hasło.' }, 400);
    const kto = login.trim();
    const p = proba(kto);
    if (!p) return c.json({ blad: ZA_DUZO }, 429);
    try {
      const wynik = await z.gramps.zaloguj(kto, haslo);
      p.udana();
      const id = await z.sesje.zaloz({ login: kto, ...wynik });
      wydajCiastko(c, id);
      return c.body(null, 204);
    } catch (e) {
      if (!(e instanceof BladGrampsa)) throw e;
      if (e.rodzaj === 'haslo') return c.json({ blad: 'Zły login lub hasło. Sprawdź, czy nie jest włączony Caps Lock.' }, 401);
      p.cofnij();
      if (e.rodzaj === 'konto') return c.json({ blad: 'To konto jest wyłączone. Odezwij się do administratora.' }, 403);
      throw e;
    }
  });

  app.post('/api/wylogowanie', async (c) => {
    const id = getCookie(c, CIASTKO, 'host');
    if (id) await z.sesje.usun(id);
    deleteCookie(c, CIASTKO, { prefix: 'host', secure: true, path: '/' });
    return c.body(null, 204);
  });

  app.use('/api/*', async (c, next) => {
    const id = getCookie(c, CIASTKO, 'host');
    const s = id ? await z.sesje.konto(id, z.gramps) : null;
    if (!s) return c.json({ blad: 'Zaloguj się.' }, 401);
    c.set('login', s.login);
    c.set('konto', s.konto);
    return next();
  });

  app.get('/api/ja', (c) => {
    // Strona pyta o to przy każdym otwarciu, więc 90 dni liczy się od ostatniego wejścia.
    wydajCiastko(c, getCookie(c, CIASTKO, 'host')!);
    return c.json({ login: c.var.login, admin: c.var.konto.admin, zapis: z.zapis && c.var.konto.edycja, wersja: z.wersja });
  });

  app.post('/api/haslo', async (c) => {
    const d = (await c.req.json().catch(() => null)) as { obecne?: unknown; nowe?: unknown } | null;
    const { obecne, nowe } = d ?? {};
    if (typeof obecne !== 'string' || typeof nowe !== 'string' || !obecne || obecne.length > 1000) return c.json({ blad: 'Wpisz obecne i nowe hasło.' }, 400);
    if (nowe.length < HASLO_MIN) return c.json({ blad: `Nowe hasło musi mieć co najmniej ${HASLO_MIN} znaków.` }, 400);
    if (nowe.length > 200) return c.json({ blad: 'Nowe hasło jest za długie.' }, 400);
    if (nowe === obecne) return c.json({ blad: 'Nowe hasło jest takie samo jak obecne.' }, 400);
    const { login, konto } = c.var;
    const p = proba(login);
    if (!p) return c.json({ blad: ZA_DUZO }, 429);
    const id = getCookie(c, CIASTKO, 'host')!;
    try {
      const nowa = await z.gramps.zmienHaslo(konto.dostep, obecne, nowe);
      p.udana();
      await z.sesje.wymien(id, { login, ...nowa });
      if (!nowa) deleteCookie(c, CIASTKO, { prefix: 'host', secure: true, path: '/' });
      return c.json({ zalogowany: !!nowa });
    } catch (e) {
      if (!(e instanceof BladGrampsa)) throw e;
      if (e.rodzaj === 'haslo') return c.json({ blad: 'Obecne hasło się nie zgadza.' }, 400);
      p.cofnij();
      if (e.rodzaj === 'konto') return c.json({ blad: 'Gramps nie pozwala zmienić hasła tego konta. Odezwij się do administratora.' }, 403);
      if (e.rodzaj === 'niedostepny') return c.json({ blad: 'Nie wiadomo, czy hasło się zmieniło, bo Gramps nie odpowiedział. Przy następnym logowaniu spróbuj nowego, a potem starego.' }, 503);
      throw e;
    }
  });

  const zarzadza: MiddlewareHandler<Srodowisko> = async (c, next) => {
    if (!c.var.konto.admin) return c.json({ blad: 'Kontami zarządza administrator.' }, 403);
    c.header('Cache-Control', 'no-store');
    return next();
  };
  app.get('/api/domownicy', zarzadza, async (c) => c.json(await domownicy(z.gramps, c.var.konto.dostep, c.var.login)));
  app.post('/api/domownicy', zarzadza, async (c) => {
    await dodajDomownika(z.gramps, c.var.konto.dostep, sprawdzNoweKonto(await c.req.json().catch(() => null)));
    return c.json({ ok: true }, 201);
  });
  app.put('/api/domownicy/:login', zarzadza, async (c) => {
    const kogo = c.req.param('login');
    const x = sprawdzZmianeKonta(await c.req.json().catch(() => null));
    await zmienDomownika(z.gramps, c.var.konto.dostep, c.var.login, kogo, x);
    // Kto zapomniał hasła, zwykle wyczerpał już próby.
    if ('haslo' in x) proby.delete(kogo.toLowerCase());
    await z.sesje.odswiezOsobe(kogo, 'haslo' in x || x.rola === 'wylaczone');
    return c.json({ ok: true });
  });

  app.get('/api/drzewo', async (c) => {
    const d = await zapas.pobierz(c.var.konto, c.req.query('swieze') !== undefined);
    c.header('X-Pobrano', new Date(d.pobrano).toISOString());
    c.header('ETag', d.etag);
    c.header('Cache-Control', 'private, no-cache');
    c.header('Vary', 'Accept-Encoding, Cookie');
    // Cloudflare potrafi osłabić ETag przedrostkiem W/.
    if (c.req.header('If-None-Match')?.replace(/^W\//, '') === d.etag) return c.body(null, 304);
    c.header('Content-Type', 'application/json; charset=utf-8');
    if (!/\bgzip\b/.test(c.req.header('Accept-Encoding') ?? '')) return c.body(d.json);
    c.header('Content-Encoding', 'gzip');
    return c.body(d.gz);
  });

  app.get('/api/plik/:id/:rodzaj{miniatura|duza|oryginal}', async (c) => {
    const rodzaj = c.req.param('rodzaj') as RodzajPliku;
    const r = await z.gramps.plik(c.var.konto.dostep, c.req.param('id'), rodzaj);
    const typ = r.headers.get('Content-Type')?.split(';')[0]?.trim().toLowerCase() ?? '';
    const pokaz = WYSWIETLANE.has(typ);
    c.header('Content-Type', pokaz ? typ : 'application/octet-stream');
    c.header('Content-Disposition', pokaz ? 'inline' : 'attachment');
    // Chrome nie pokazuje PDF w piaskownicy, a sam PDF nie ma dostępu do strony.
    c.header('Content-Security-Policy', typ === 'application/pdf' ? "frame-ancestors 'none'" : 'sandbox');
    c.header('Cache-Control', rodzaj === 'oryginal' ? 'private, no-cache' : 'private, max-age=86400');
    return c.body(r.body as ReadableStream<Uint8Array<ArrayBuffer>>);
  });

  /* Zapis: tylko poniższe, wymienione z nazwy czynności. Dowolnych zapytań do Grampsa nie przekazujemy. */
  const pisze: MiddlewareHandler<Srodowisko> = async (c, next) => {
    if (!z.zapis) return c.json({ blad: 'Dodawanie nie jest jeszcze włączone.' }, 403);
    if (!c.var.konto.edycja) return c.json({ blad: 'Twoje konto może tylko oglądać.' }, 403);
    if (Object.values(c.req.param()).some((x) => !jestId(x))) throw new BladGrampsa('brak');
    return next();
  };
  const tylkoAdmin: MiddlewareHandler<Srodowisko> = async (c, next) =>
    c.var.konto.admin ? next() : c.json({ blad: 'Osoby i fakty zmienia administrator. Możesz wysłać propozycję.' }, 403);
  const kto = (c: Context<Srodowisko>): Kto => {
    const k: Kto = { dostep: c.var.konto.dostep, login: c.var.login };
    c.set('kto', k);
    return k;
  };
  const cialo = (c: Context) => c.req.json().catch(() => null) as Promise<unknown>;

  app.post('/api/skany', pisze, async (c) => {
    const osoba = c.req.query('osoba') ?? '';
    if (osoba && !jestId(osoba)) throw new BladGrampsa('brak');
    const f = c.req.query('folder');
    const w = await zapis.wyslij(kto(c), c.req.raw.body, { osoba, opis: c.req.query('opis') ?? '', folder: f ? sprawdzFolder(f) : '' });
    return c.json(w, w.byl ? 200 : 201);
  });
  app.put('/api/skany/:id', pisze, async (c) => {
    const o = sprawdzOpis(await cialo(c));
    if (o.dowody.length && !c.var.konto.admin) return c.json({ blad: 'Fakty potwierdza administrator. Możesz wysłać propozycję.' }, 403);
    await zapis.opisz(kto(c), c.req.param('id'), o);
    return c.json({ ok: true });
  });
  app.post('/api/foldery', pisze, async (c) => {
    const nazwa = sprawdzFolder(obiekt(await cialo(c)).nazwa);
    return c.json({ nazwa: await zapis.zalozFolder(kto(c), nazwa) }, 201);
  });
  app.put('/api/foldery', pisze, tylkoAdmin, async (c) => {
    const nowa = sprawdzFolder(obiekt(await cialo(c)).nowa);
    await zapis.nazwijFolder(kto(c), sprawdzFolder(c.req.query('nazwa')), nowa);
    return c.json({ nazwa: nowa });
  });
  app.delete('/api/foldery', pisze, tylkoAdmin, async (c) => {
    await zapis.usunFolder(kto(c), sprawdzFolder(c.req.query('nazwa')));
    return c.json({ ok: true });
  });
  app.put('/api/dowody', pisze, tylkoAdmin, async (c) => {
    const x = await cialo(c);
    const { skan, u } = obiekt(x);
    if (!jestId(skan)) throw zle();
    const d = { ...sprawdzZmianeDowodu(x), skan, u: sprawdzKomu(u) };
    await przyjmujac(c, (k) => osoby.potwierdz(k, d));
    return c.json({ ok: true });
  });
  app.delete('/api/skany/:id', pisze, async (c) => {
    if (!c.var.konto.admin) return c.json({ blad: 'Usuwa tylko administrator. Możesz zgłosić skan do usunięcia.' }, 403);
    await zapis.usunSkan(kto(c), c.req.param('id'));
    return c.json({ ok: true });
  });
  app.get('/api/zgloszenia', pisze, async (c) => {
    c.header('Cache-Control', 'no-store');
    return c.json(await zapis.zgloszenia(c.var.konto.dostep, c.var.login, c.var.konto.admin));
  });
  app.post('/api/zgloszenia', pisze, async (c) => {
    await zapis.zglos(c.var.konto.dostep, c.var.login, sprawdzZgloszenie(await cialo(c)));
    return c.json({ ok: true }, 201);
  });
  app.delete('/api/zgloszenia/:id', pisze, async (c) => {
    await zapis.zamknijZgloszenie(c.var.konto.dostep, c.req.param('id'), c.var.login, c.var.konto.admin);
    return c.json({ ok: true });
  });

  app.post('/api/propozycje', pisze, async (c) => {
    const { cel, propozycja } = sprawdzPropozycje(await cialo(c));
    await zapis.zaproponuj(c.var.konto.dostep, c.var.login, cel, propozycja);
    return c.json({ ok: true }, 201);
  });
  /** Przyjęcie propozycji to zwykły zapis administratora, po którym propozycja znika. Nieudany ją zostawia. */
  const przyjmujac = async <T>(c: Context<Srodowisko>, praca: (k: Kto) => Promise<T>): Promise<T> => {
    const k = kto(c);
    const id = c.req.query('propozycja');
    if (id === undefined) return praca(k);
    k.propozycja = await zapis.autorPropozycji(k.dostep, id);
    const wynik = await praca(k);
    await zapis.zamknijZgloszenie(k.dostep, id, k.login, true).catch((e: Error) => console.error('Przyjęta propozycja nie dała się zamknąć:', e.message));
    return wynik;
  };

  app.post('/api/osoby', pisze, tylkoAdmin, async (c) => {
    const d = sprawdzDodanie(await cialo(c));
    return c.json({ id: await przyjmujac(c, (k) => osoby.dodaj(k, d)) }, 201);
  });
  app.put('/api/osoby/:id', pisze, tylkoAdmin, async (c) => {
    const d = sprawdzDane(await cialo(c));
    await przyjmujac(c, (k) => osoby.zmienDane(k, c.req.param('id'), d));
    return c.json({ ok: true });
  });
  app.delete('/api/osoby/:id', pisze, tylkoAdmin, async (c) => {
    await osoby.usunOsobe(kto(c), c.req.param('id'));
    return c.json({ ok: true });
  });
  app.delete('/api/zwiazki/:id/osoby/:osoba', pisze, tylkoAdmin, async (c) => {
    await osoby.odlacz(kto(c), c.req.param('id'), c.req.param('osoba'));
    return c.json({ ok: true });
  });
  app.post('/api/fakty', pisze, tylkoAdmin, async (c) => {
    const d = sprawdzNowyFakt(await cialo(c));
    await przyjmujac(c, (k) => osoby.dodajFakt(k, d));
    return c.json({ ok: true }, 201);
  });
  app.put('/api/fakty/:id', pisze, tylkoAdmin, async (c) => {
    const d = sprawdzFakt(await cialo(c));
    await przyjmujac(c, (k) => osoby.zmienFakt(k, c.req.param('id'), d));
    return c.json({ ok: true });
  });
  app.delete('/api/fakty/:id', pisze, tylkoAdmin, async (c) => {
    await osoby.usunFakt(kto(c), c.req.param('id'), komuZAdresu(c.req.query('osoba'), c.req.query('zwiazek')));
    return c.json({ ok: true });
  });

  app.get('/api/zmiany', pisze, tylkoAdmin, (c) => {
    c.header('Cache-Control', 'no-store');
    return c.json(c.req.query('kosz') !== undefined ? dziennik.kosz() : dziennik.lista(Math.max(1, Math.trunc(Number(c.req.query('ile'))) || NA_RAZ)));
  });
  app.post('/api/zmiany/:id/cofnij', pisze, tylkoAdmin, async (c) => {
    return c.json({ ok: true, uwagi: await zapis.cofnij(kto(c), c.req.param('id')) });
  });

  app.all('/api/*', (c) => c.json({ blad: 'Nie ma takiej strony.' }, 404));

  app.use('/assets/*', async (c, next) => {
    await next();
    if (c.res.ok) c.header('Cache-Control', 'public, max-age=31536000, immutable');
  });
  app.get('*', serveStatic({ root: z.strona }));
  app.all('/assets/*', (c) => c.text('Nie ma pliku', 404));
  app.get('*', async (c) => {
    return c.html(await readFile(join(z.strona, 'index.html'), 'utf8'));
  });
  return app;
}
