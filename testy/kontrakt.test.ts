/** Sprawdza pośrednika na prawdziwym Grampsie z przykładowym drzewem. Uruchom skrypty/gramps-testowy.sh. */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { zbuduj } from '../src/serwer/aplikacja.ts';
import { Gramps } from '../src/serwer/gramps.ts';
import { Sesje } from '../src/serwer/sesje.ts';
import { foldery } from '../src/strona/foldery.ts';
import { rozpisz } from '../src/strona/propozycje.ts';
import { Rodzina } from '../src/strona/rodzina.ts';
import { KARTA, ulozDrzewo } from '../src/strona/uklad.ts';
import { ulozWachlarz } from '../src/strona/wachlarz.ts';
import type { Domownik, Drzewo, Zgloszenie, Zmiana } from '../src/wspolne/typy.ts';

const url = process.env.GRAMPS_TEST_URL;
if (!url) console.warn('Test kontraktu pominięty: brak GRAMPS_TEST_URL.');

const poId = (a: { id?: string }, b: { id?: string }) => (a?.id && b?.id ? (a.id < b.id ? -1 : 1) : 0);
const bezCzasu = (x: Drzewo) => JSON.parse(JSON.stringify(x), (k, v) => (k === 'zmiana' ? 0 : Array.isArray(v) ? v.toSorted(poId) : v));

describe.skipIf(!url)('prawdziwy Gramps', { timeout: 60_000 }, () => {
  const gramps = new Gramps(url ?? '');
  const katalog = mkdtempSync(join(tmpdir(), 'krz-k-'));
  const app = zbuduj({ katalog, wersja: 'k', strona: 'dist/strona', access: null, zapis: true, gramps, sesje: new Sesje(katalog, 'k'.repeat(32)) });
  const wejdz = async (login: string) => {
    const r = await app.request('/api/logowanie', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login, haslo: `${login}-test` }) });
    expect(r.status, await r.clone().text()).toBe(204);
    const Cookie = r.headers.get('set-cookie')!.split(';')[0]!;
    return (sciezka: string, o: RequestInit = {}) => app.request(sciezka, { ...o, headers: { Cookie, ...(typeof o.body === 'string' && { 'Content-Type': 'application/json' }) } });
  };

  test('role, dane, układ, pliki, a po wszystkim ani jednej zmiany', async () => {
    const owner = await gramps.zaloguj('owner', 'owner-test');
    const zmiany = async () => {
      const r = await fetch(`${url}/api/transactions/history/`, { headers: { Authorization: `Bearer ${owner.konto.dostep}` } });
      expect(r.status).toBe(200);
      return JSON.stringify(await r.json());
    };
    const przed = await zmiany();
    expect(await gramps.odpowiada()).toBe(true);

    expect(owner.konto.admin).toBe(true);
    expect((await gramps.odswiez(owner.odswiezanie)).admin).toBe(true);
    await expect(gramps.zaloguj('owner', 'nie-to')).rejects.toMatchObject({ rodzaj: 'haslo' });

    const editor = await wejdz('editor');
    expect(await (await editor('/api/ja')).json()).toMatchObject({ login: 'editor', admin: false });
    const d = (await (await editor('/api/drzewo')).json()) as Drzewo;
    expect(d.osoby).toHaveLength(2157);
    expect(d.materialy.length).toBeGreaterThan(0);

    const r = new Rodzina(d);
    for (const { id } of d.osoby) {
      for (const typ of ['drzewo', 'klepsydra'] as const) {
        const k = ulozDrzewo(r, { typ, srodek: id, strona: '', rodzenstwoRozwiniete: true, waski: false, szeroki: true }).karty;
        if (k.some((a, i) => k.slice(i + 1).some((b) => Math.abs(a.x - b.x) < KARTA.w && Math.abs(a.y - b.y) < KARTA.h))) expect.fail(`${typ} ${id}`);
      }
      ulozWachlarz(r, id, false);
    }
    foldery(r);
    expect(r.szukaj('garner').length).toBeGreaterThan(0);

    const m = d.materialy.find((x) => x.mime.startsWith('image/'))!;
    for (const rodzaj of ['miniatura', 'duza', 'oryginal']) {
      const p = await editor(`/api/plik/${m.id}/${rodzaj}`);
      expect(p.status).toBe(200);
      expect(p.headers.get('content-type')).toMatch(/^image\//);
      expect((await p.arrayBuffer()).byteLength).toBeGreaterThan(500);
    }

    const gosc = (await (await (await wejdz('guest'))('/api/drzewo')).json()) as Drzewo;
    expect(gosc.osoby.length).toBeLessThanOrEqual(d.osoby.length);

    // Hasło: drugie urządzenie wypada, to zostaje, a po próbie wraca stare.
    const [a, b] = [await gramps.zaloguj('guest', 'guest-test'), await gramps.zaloguj('guest', 'guest-test')];
    await expect(gramps.zmienHaslo(a.konto.dostep, 'pomylka', 'chwilowe-haslo')).rejects.toMatchObject({ rodzaj: 'haslo' });
    const po = await gramps.zmienHaslo(a.konto.dostep, 'guest-test', 'chwilowe-haslo');
    try {
      await expect(gramps.odswiez(b.odswiezanie)).rejects.toMatchObject({ rodzaj: 'konto' });
      expect((await gramps.odswiez(po!.odswiezanie)).admin).toBe(false);
    } finally {
      await gramps.zmienHaslo(po!.konto.dostep, 'chwilowe-haslo', 'guest-test');
    }
    expect((await gramps.zaloguj('guest', 'guest-test')).konto.admin).toBe(false);

    expect(await zmiany()).toBe(przed);
  });

  test('skan: wysłanie, dubel, opis z twarzą, cudza zmiana, zgłoszenie i usunięcie bez śladu', async () => {
    const editor = await wejdz('editor');
    const owner = await wejdz('owner');
    const { konto } = await gramps.zaloguj('owner', 'owner-test');
    const drzewo = async () => (await (await editor('/api/drzewo')).json()) as Drzewo;
    const przed = await drzewo();
    const wzor = przed.materialy.find((x) => x.mime === 'image/jpeg')!;
    // Prawdziwe zdjęcie z dopisanym końcem, żeby Gramps widział nowy plik.
    const body = new Uint8Array(Buffer.concat([Buffer.from(await (await editor(`/api/plik/${wzor.id}/oryginal`)).arrayBuffer()), Buffer.from(`${Date.now()}`)]));
    const [a, b] = [przed.osoby[0]!.id, przed.osoby[1]!.id];
    const wpis = (await gramps.wez<{ media_list: unknown[] }>(konto.dostep, 'people', b)).obiekt;

    const w = await editor(`/api/skany?osoba=${a}`, { method: 'POST', body });
    expect(w.status, await w.clone().text()).toBe(201);
    const { id } = (await w.json()) as { id: string };
    try {
      expect(await (await editor('/api/skany', { method: 'POST', body })).json()).toEqual({ id, byl: true });
      const skan = async () => (await drzewo()).materialy.find((x) => x.id === id)!;
      const nowy = await skan();
      expect(nowy).toMatchObject({ doOpisania: true, osoby: [{ id: a, rect: null }] });
      expect((await editor(`/api/plik/${id}/miniatura`)).status).toBe(200);

      const opis = { zmiana: nowy.zmiana, opis: 'Próba Ąę', data: 'ok. maj 1920', rodzaj: 'dokument', etykiety: ['Próba kontraktu'], dodane: [{ id: b, rect: [10, 20, 30, 40] }], usuniete: [a] };
      const o = await editor(`/api/skany/${id}`, { method: 'PUT', body: JSON.stringify(opis) });
      expect(o.status, await o.text()).toBe(200);
      expect(await skan()).toMatchObject({ opis: 'Próba Ąę', data: { tekst: 'ok. maj 1920' }, rodzaj: 'dokument', doOpisania: false, etykiety: ['Próba kontraktu'], osoby: [{ id: b, rect: [10, 20, 30, 40] }] });

      const { obiekt, wersja } = await gramps.wez<object>(konto.dostep, 'media', id);
      await gramps.zmien(konto.dostep, 'media', id, { ...obiekt, desc: 'Ktoś inny' }, wersja);
      await expect(gramps.zmien(konto.dostep, 'media', id, obiekt, wersja)).rejects.toMatchObject({ rodzaj: 'zmieniono' });

      expect((await editor(`/api/skany/${id}`, { method: 'DELETE' })).status).toBe(403);
      expect((await editor('/api/zgloszenia', { method: 'POST', body: JSON.stringify({ rodzaj: 'skan', cel: id, tresc: 'Pomyłka' }) })).status).toBe(201);
      expect(await (await owner('/api/zgloszenia')).json()).toMatchObject([{ rodzaj: 'skan', cel: id, kto: 'editor', tresc: 'Pomyłka' }]);
    } finally {
      expect((await owner(`/api/skany/${id}`, { method: 'DELETE' })).status).toBe(200);
    }
    expect(await (await owner('/api/zgloszenia')).json()).toEqual([]);
    const po = await drzewo();
    expect(bezCzasu(po)).toEqual(bezCzasu(przed));
    expect({ ...(await gramps.wez<object>(konto.dostep, 'people', b)).obiekt, change: 0 }).toEqual({ ...wpis, change: 0 });
  });

  test('własny folder: założenie przez domownika, skan w środku, usunięcie i cofnięcie', async () => {
    const editor = await wejdz('editor');
    const owner = await wejdz('owner');
    const drzewo = async () => (await (await editor('/api/drzewo?swieze')).json()) as Drzewo;
    const cofnij = async () => {
      const [z] = (await (await owner('/api/zmiany')).json()) as { id: string }[];
      const w = await owner(`/api/zmiany/${z!.id}/cofnij`, { method: 'POST', body: '{}' });
      expect(w.status, await w.text()).toBe(200);
    };
    const przed = await drzewo();
    const w = await editor('/api/foldery', { method: 'POST', body: JSON.stringify({ nazwa: 'Próba folderu Ąę' }) });
    expect([w.status, await w.json()]).toEqual([201, { nazwa: 'Próba folderu Ąę' }]);
    expect((await drzewo()).foldery).toEqual(['Próba folderu Ąę']);

    const wzor = przed.materialy.find((x) => x.mime === 'image/jpeg')!;
    const body = new Uint8Array(Buffer.concat([Buffer.from(await (await editor(`/api/plik/${wzor.id}/oryginal`)).arrayBuffer()), Buffer.from(`folder ${Date.now()}`)]));
    const { id } = (await (await editor(`/api/skany?folder=${encodeURIComponent('Próba folderu Ąę')}`, { method: 'POST', body })).json()) as { id: string };
    try {
      expect((await drzewo()).materialy.find((x) => x.id === id)).toMatchObject({ doOpisania: true, etykiety: ['Próba folderu Ąę'] });
      const nazwij = async (nazwa: string, nowa: string) => {
        const o = await owner(`/api/foldery?${new URLSearchParams({ nazwa })}`, { method: 'PUT', body: JSON.stringify({ nowa }) });
        expect(o.status, await o.text()).toBe(200);
      };
      const stan = async () => { const d = await drzewo(); return [d.foldery, d.materialy.find((x) => x.id === id)!.etykiety]; };
      await nazwij('Próba folderu Ąę', 'Nowa nazwa Żó');
      expect(await stan()).toEqual([['Nowa nazwa Żó'], ['Nowa nazwa Żó']]);
      await cofnij();
      expect(await stan()).toEqual([['Próba folderu Ąę'], ['Próba folderu Ąę']]);
      const adres = `/api/foldery?${new URLSearchParams({ nazwa: 'Próba folderu Ąę' })}`;
      expect((await editor(adres, { method: 'DELETE' })).status).toBe(403);
      expect((await owner(adres, { method: 'DELETE' })).status).toBe(200);
      expect((await drzewo()).foldery).toEqual([]);
      expect((await drzewo()).materialy.find((x) => x.id === id)!.etykiety).toEqual(['Próba folderu Ąę']);
      await cofnij();
      expect((await drzewo()).foldery).toEqual(['Próba folderu Ąę']);
      expect((await owner(adres, { method: 'DELETE' })).status).toBe(200);
    } finally {
      await owner(`/api/skany/${id}`, { method: 'DELETE' });
    }
    expect(bezCzasu(await drzewo())).toEqual(bezCzasu(przed));
  });

  test('osoby i fakty: rodzina powstaje, poprawia się i znika bez śladu', async () => {
    const owner = await wejdz('owner');
    const { konto } = await gramps.zaloguj('owner', 'owner-test');
    const drzewo = async () => (await (await owner('/api/drzewo')).json()) as Drzewo;
    const wyslij = async (method: string, sciezka: string, x?: unknown) => {
      const r = await owner(sciezka, { method, ...(x !== undefined && { body: JSON.stringify(x) }) });
      const d = (await r.json()) as { id: string; blad?: string };
      expect([method, sciezka, r.status, d.blad]).toEqual([method, sciezka, method === 'POST' ? 201 : 200, undefined]);
      return d.id;
    };
    const przed = await drzewo();
    const start = Date.now().toString(36);
    let nr = 0;
    const osoba = (imie: string, plec: string, o = {}) => ({ imie, nazwisko: 'Próbna', poMezu: '', plec, ur: '', urMiejsce: '', nieZyje: false, zm: '', ...o });
    const dodaj = (przy: string, jako: string, o: object) => wyslij('POST', '/api/osoby', { klucz: `${start}${++nr}`, przy, jako, zwiazek: '', slub: 'nie wiadomo', slubData: '', ...o });
    const samotna = przed.osoby.find((o) => !o.zwiazki.length)!;
    const nowe: string[] = [];
    try {
      const zona = await dodaj(samotna.id, 'partner', { slub: 'tak', slubData: '1950', osoba: osoba('Żona', 'k', { poMezu: 'Mężowska', ur: 'ok. 1925', urMiejsce: `Miejsce ${start}`, zm: '1999' }) });
      nowe.push(zona);
      let d = await drzewo();
      const os = (id: string) => d.osoby.find((o) => o.id === id)!;
      const zw = () => d.zwiazki.find((z) => z.id === os(zona).zwiazki[0])!;
      expect(os(zona)).toMatchObject({ imie: 'Żona', nazwisko: 'Mężowska', panienskie: 'Próbna', plec: 'k', nieZyje: true, ur: { data: { tekst: 'ok. 1925' }, miejsce: `Miejsce ${start}` }, zm: { data: { tekst: '1999' } } });
      expect(zw()).toMatchObject({ malzenstwo: true, slub: { data: { tekst: '1950' } } });
      const surowa = (await gramps.wez<{ birth_ref_index: number; death_ref_index: number }>(konto.dostep, 'people', zona)).obiekt;
      expect([surowa.birth_ref_index, surowa.death_ref_index]).toEqual([0, 1]);

      nowe.push(await dodaj(zona, 'dziecko', { zwiazek: zw().id, osoba: osoba('Dziecko', '?') }));
      nowe.push(await dodaj(nowe[1]!, 'rodzenstwo', { osoba: osoba('Brat', 'm') }));
      nowe.push(await dodaj(zona, 'ojciec', { osoba: osoba('Teść', 'm') }));
      nowe.push(await dodaj(zona, 'matka', { osoba: osoba('Teściowa', 'k') }));
      d = await drzewo();
      expect(zw().dzieci.map((x) => x.id)).toEqual([nowe[1], nowe[2]]);
      expect(d.zwiazki.find((z) => z.id === os(zona).rodzice)).toMatchObject({ a: nowe[3], b: nowe[4] });

      await wyslij('PUT', `/api/osoby/${zona}`, { zmiana: os(zona).zmiana, imie: 'Żona Maria', nazwisko: 'Rodowa', poMezu: '', plec: 'k' });
      await wyslij('POST', '/api/fakty', { u: { osoba: zona }, klucz: `${start}f`, typ: 'Przeprowadzka', data: '1960–1970', miejsce: `miejsce ${start}`, opis: 'Do miasta' });
      await wyslij('POST', '/api/fakty', { u: { zwiazek: zw().id }, klucz: `${start}r`, typ: 'Divorce', data: '1980', miejsce: '', opis: '' });
      d = await drzewo();
      expect(os(zona)).toMatchObject({ imie: 'Żona Maria', nazwisko: 'Rodowa', panienskie: '', fakty: [{ typ: 'Przeprowadzka', data: { tekst: '1960–1970' }, miejsce: `Miejsce ${start}`, opis: 'Do miasta' }] });
      expect(zw().koniec).toBe('rozwód w 1980');
      const f = os(zona).fakty[0]!;
      await wyslij('PUT', `/api/fakty/${f.id}`, { u: { osoba: zona }, zmiana: f.zmiana, data: '', miejsce: '', opis: 'Poprawione' });
      d = await drzewo();
      expect(os(zona).fakty).toMatchObject([{ data: null, miejsce: '', opis: 'Poprawione' }]);
      const zdarzenia = [f.id, os(zona).ur!.id, zw().slub!.id, zw().rozwod!.id];
      await wyslij('DELETE', `/api/fakty/${f.id}?osoba=${zona}`);
      for (const id of [nowe[2]!, nowe[1]!]) await wyslij('DELETE', `/api/zwiazki/${zw().id}/osoby/${id}`);
      while (nowe.length) await wyslij('DELETE', `/api/osoby/${nowe.pop()}`);
      for (const id of zdarzenia) await expect(gramps.wez(konto.dostep, 'events', id)).rejects.toMatchObject({ rodzaj: 'brak' });
    } finally {
      for (const id of nowe) await owner(`/api/osoby/${id}`, { method: 'DELETE' });
    }
    const po = await drzewo();
    expect(bezCzasu(po)).toEqual(bezCzasu(przed));
  });

  test('cofanie: usunięta osoba i skan wracają, dodana osoba znika, konflikt niczego nie rusza', async () => {
    const owner = await wejdz('owner');
    const drzewo = async () => (await (await owner('/api/drzewo?swieze')).json()) as Drzewo;
    const zmiany = async () => (await (await owner('/api/zmiany')).json()) as Zmiana[];
    const wyslij = (method: string, sciezka: string, x?: unknown) => owner(sciezka, { method, ...(x !== undefined && { body: JSON.stringify(x) }) });
    const cofnij = async (id: string) => { const r = await wyslij('POST', `/api/zmiany/${id}/cofnij`, {}); return [r.status, ((await r.json()) as { blad?: string }).blad]; };
    const start = Date.now().toString(36);
    const d = await drzewo();
    const przed = bezCzasu(d);
    expect((await wyslij('DELETE', `/api/osoby/${d.start}`)).status).toBe(409);
    const o = d.osoby.find((x) => x.id !== d.start && x.zwiazki.length && x.rodzice && x.fakty.length && d.materialy.some((m) => m.osoby.some((y) => y.id === x.id && !y.posrednio)))!;
    const skan = d.materialy.find((m) => m.osoby.some((y) => y.id === o.id && !y.posrednio))!;

    expect((await wyslij('DELETE', `/api/osoby/${o.id}`)).status).toBe(200);
    expect((await wyslij('DELETE', `/api/skany/${skan.id}`)).status).toBe(200);
    const kosz = async () => (await (await owner('/api/zmiany?kosz')).json()) as Zmiana[];
    const [zSkanu, zOsoby] = await kosz();
    // Osoba była podpisana na skanie, więc skan musi wrócić przed nią.
    expect(await cofnij(zSkanu!.id)).toEqual([200, undefined]);
    // Późniejsza zmiana w związku nie blokuje powrotu osoby i zostaje.
    const z = d.zwiazki.find((x) => x.id === o.rodzice)!;
    const rodzic = [z.a, z.b].find((x) => x)!;
    const dopisana = await wyslij('POST', '/api/osoby', { klucz: `${start}d`, przy: rodzic, jako: 'dziecko', zwiazek: z.id, slub: 'nie wiadomo', slubData: '', osoba: { imie: 'Dopisana', nazwisko: '', poMezu: '', plec: 'k', ur: '', urMiejsce: '', nieZyje: true, zm: '' }, istniejaca: '' });
    expect(dopisana.status).toBe(201);
    expect(await cofnij(zOsoby!.id)).toEqual([200, undefined]);
    expect((await kosz()).map((x) => x.id)).not.toContain(zOsoby!.id);
    const wrocil = bezCzasu(await drzewo());
    expect(wrocil.osoby.find((x: { id: string }) => x.id === o.id)).toEqual(przed.osoby.find((x: { id: string }) => x.id === o.id));
    expect(wrocil.zwiazki.find((x: { id: string }) => x.id === z.id).dzieci).toHaveLength(z.dzieci.length + 1);
    const { id: ona } = (await dopisana.json()) as { id: string };
    expect((await wyslij('DELETE', `/api/osoby/${ona}`)).status).toBe(200);
    expect(bezCzasu(await drzewo())).toEqual(przed);
    expect((await owner(`/api/plik/${skan.id}/oryginal`)).status).toBe(200);

    const nowa = { imie: 'Próba', nazwisko: 'Cofania', poMezu: '', plec: 'k', ur: '1900', urMiejsce: '', nieZyje: true, zm: '' };
    const r = await wyslij('POST', '/api/osoby', { klucz: start, przy: o.id, jako: 'dziecko', zwiazek: o.zwiazki[0], slub: 'nie wiadomo', slubData: '', osoba: nowa, istniejaca: '' });
    expect(r.status).toBe(201);
    const { id } = (await r.json()) as { id: string };
    expect((await wyslij('POST', '/api/fakty', { u: { osoba: id }, klucz: `${start}f`, typ: 'Occupation', data: '', miejsce: '', opis: 'Próba' })).status).toBe(201);
    const po = bezCzasu(await drzewo());
    const [fakt, osoba] = await zmiany();
    // Pierwszy krok byłby możliwy, drugi nie, więc nie może się wydarzyć żaden.
    expect((await cofnij(osoba!.id))[0]).toBe(409);
    expect(bezCzasu(await drzewo())).toEqual(po);
    expect(await cofnij(fakt!.id)).toEqual([200, undefined]);
    expect(await cofnij(osoba!.id)).toEqual([200, undefined]);
    expect(bezCzasu(await drzewo())).toEqual(przed);
    const [cofniecie] = await zmiany();
    expect(await cofnij(cofniecie!.id)).toEqual([200, undefined]);
    expect((await drzewo()).osoby.find((x) => x.id === id)).toMatchObject({ imie: 'Próba', ur: { data: { tekst: '1900' } }, nieZyje: true });
    expect(await cofnij(osoba!.id)).toEqual([200, undefined]);
    expect(bezCzasu(await drzewo())).toEqual(przed);
  });

  test('propozycja: domownik wysyła, administrator przyjmuje i cofa, a po niej nie ma śladu', async () => {
    const editor = await wejdz('editor');
    const owner = await wejdz('owner');
    const wyslij = (kto: typeof owner, method: string, sciezka: string, x: unknown = {}) => kto(sciezka, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(x) });
    const drzewo = async () => (await (await owner('/api/drzewo?swieze')).json()) as Drzewo;
    const lista = async (kto = owner) => (await (await kto('/api/zgloszenia')).json()) as Zgloszenie[];
    const d = await drzewo();
    const przed = bezCzasu(d);
    const o = d.osoby.find((x) => x.ur?.data && x.imie && x.nazwisko && !x.panienskie)!;
    const u = { osoba: o.id };
    const klucz = `p${Date.now()}`;
    for (const propozycja of [
      { co: 'dane', dane: { imie: 'Próbna' }, bylo: { imie: o.imie } },
      { co: 'poprawka', fakt: o.ur!.id, u, dane: { miejsce: 'Próbna Wieś' }, bylo: { miejsce: o.ur!.miejsce } },
      { co: 'fakt', dane: { u, klucz, typ: 'Occupation', data: 'ok. 1920', miejsce: '', opis: 'Zażółć „gęślą” jaźń' } },
    ]) expect((await wyslij(editor, 'POST', '/api/propozycje', { cel: o.id, propozycja })).status).toBe(201);
    expect(bezCzasu(await drzewo())).toEqual(przed);
    expect(await lista(editor)).toHaveLength(3);

    for (const z of await lista()) {
      const { zapis } = rozpisz(new Rodzina(await drzewo()), z);
      const sciezka = `${zapis!.sciezka}?propozycja=${z.id}`;
      expect((await wyslij(editor, zapis!.metoda, sciezka, zapis!.cialo)).status).toBe(403);
      expect((await wyslij(owner, zapis!.metoda, sciezka, zapis!.cialo)).status).toBeLessThan(300);
    }
    expect(await lista()).toEqual([]);
    const po = (await drzewo()).osoby.find((x) => x.id === o.id)!;
    expect(po).toMatchObject({ imie: 'Próbna', ur: { miejsce: 'Próbna Wieś', data: { tekst: o.ur!.data!.tekst } } });
    expect(po.fakty.find((f) => f.id === `krz${klucz}`)).toMatchObject({ opis: 'Zażółć „gęślą” jaźń', data: { tekst: 'ok. 1920' } });
    const zmiany = ((await (await owner('/api/zmiany?ile=3')).json()) as Zmiana[]);
    for (const z of zmiany) {
      expect(z.co).toContain('(propozycja: editor)');
      expect((await wyslij(owner, 'POST', `/api/zmiany/${z.id}/cofnij`)).status).toBe(200);
    }
    expect(bezCzasu(await drzewo())).toEqual(przed);
  });

  test('skan jako dowód: ptaszek, zmiana daty, kosz i cofnięcie bez śladu', async () => {
    const owner = await wejdz('owner');
    const wyslij = async (method: string, sciezka: string, x: unknown = {}) => (await owner(sciezka, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(x) })).status;
    const drzewo = async () => (await (await owner('/api/drzewo?swieze')).json()) as Drzewo;
    const d = await drzewo();
    const przed = bezCzasu(d);
    const o = d.osoby.find((x) => x.ur?.data)!;
    const fakt = async () => (await drzewo()).osoby.find((x) => x.id === o.id)!.ur!;
    const m = d.materialy.find((x) => x.osoby.some((y) => !y.posrednio) && !x.osoby.some((y) => y.id === o.id))!;
    const u = { osoba: o.id };
    const potwierdz = async (ma: boolean) => wyslij('PUT', '/api/dowody', { skan: m.id, u, fakt: o.ur!.id, zmiana: (await fakt()).zmiana, ma });
    const popraw = async (data: string) => { const f = await fakt(); expect(await wyslij('PUT', `/api/fakty/${f.id}`, { u, zmiana: f.zmiana, data, miejsce: f.miejsce, opis: f.opis })).toBe(200); };
    const zmiany = async (ile = '') => (await (await owner(`/api/zmiany${ile}`)).json()) as Zmiana[];

    expect(await potwierdz(true)).toBe(200);
    expect((await fakt()).dowody).toEqual([{ skan: m.id, aktualny: true }]);
    await popraw('ok. 1801');
    expect((await fakt()).dowody).toEqual([{ skan: m.id, aktualny: false }]);
    expect(await wyslij('POST', `/api/zmiany/${(await zmiany())[0]!.id}/cofnij`)).toBe(200);
    expect((await fakt()).dowody).toEqual([{ skan: m.id, aktualny: true }]);
    // Skan z kosza wraca razem z potwierdzeniem.
    expect(await wyslij('DELETE', `/api/skany/${m.id}`)).toBe(200);
    expect((await fakt()).dowody).toBeUndefined();
    expect(await wyslij('POST', `/api/zmiany/${(await zmiany('?kosz'))[0]!.id}/cofnij`)).toBe(200);
    expect((await fakt()).dowody).toEqual([{ skan: m.id, aktualny: true }]);
    expect(await potwierdz(false)).toBe(200);
    expect(bezCzasu(await drzewo())).toEqual(przed);
  });

  test('konto domownika: założenie, role, nowe hasło i wyłączenie', async () => {
    const owner = await wejdz('owner');
    const { konto } = await gramps.zaloguj('owner', 'owner-test');
    const login = `proba${Date.now()}`;
    const adres = `/api/domownicy/${login}`;
    const wyslij = async (method: string, sciezka: string, x: unknown) => (await owner(sciezka, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(x) })).status;
    const jego = async () => ((await (await owner('/api/domownicy')).json()) as Domownik[]).find((d) => d.login === login);
    const wejscie = (haslo: string) => app.request('/api/logowanie', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login, haslo }) });
    try {
      expect(await wyslij('POST', '/api/domownicy', { login, imie: 'Próbna Łucja', rola: 'domownik', haslo: 'pierwsze-haslo' })).toBe(201);
      expect(await jego()).toEqual({ login, imie: 'Próbna Łucja', rola: 'domownik', ja: false, haslo: true, zmiana: true });
      const r = await wejscie('pierwsze-haslo');
      expect(r.status).toBe(204);
      const Cookie = r.headers.get('set-cookie')!.split(';')[0]!;
      const ja = async () => { const o = await app.request('/api/ja', { headers: { Cookie } }); return [o.status, ((await o.json()) as { zapis?: boolean }).zapis]; };
      expect(await ja()).toEqual([200, true]);
      expect((await app.request('/api/domownicy', { headers: { Cookie } })).status).toBe(403);
      expect(await wyslij('PUT', adres, { rola: 'oglada' })).toBe(200);
      expect(await ja()).toEqual([200, false]);
      expect(await wyslij('PUT', adres, { haslo: 'drugie-haslo' })).toBe(200);
      expect((await ja())[0]).toBe(401);
      expect((await wejscie('pierwsze-haslo')).status).toBe(401);
      expect((await wejscie('drugie-haslo')).status).toBe(204);
      expect(await wyslij('PUT', adres, { rola: 'wylaczone' })).toBe(200);
      expect((await wejscie('drugie-haslo')).status).toBe(403);
      expect(await jego()).toMatchObject({ rola: 'wylaczone' });
      expect(await wyslij('PUT', adres, { rola: 'domownik' })).toBe(200);
      expect((await wejscie('drugie-haslo')).status).toBe(204);
    } finally {
      await fetch(`${url}/api/users/${login}/`, { method: 'DELETE', headers: { Authorization: `Bearer ${konto.dostep}` } });
    }
  });
});
