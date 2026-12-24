/** Sprawdza pośrednika na prawdziwym Grampsie z przykładowym drzewem. Uruchom skrypty/gramps-testowy.sh. */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { zbuduj } from '../src/serwer/aplikacja.ts';
import { Gramps } from '../src/serwer/gramps.ts';
import { Sesje } from '../src/serwer/sesje.ts';
import { foldery } from '../src/strona/foldery.ts';
import { Rodzina } from '../src/strona/rodzina.ts';
import { KARTA, ulozDrzewo } from '../src/strona/uklad.ts';
import { ulozWachlarz } from '../src/strona/wachlarz.ts';
import type { Drzewo } from '../src/wspolne/typy.ts';

const url = process.env.GRAMPS_TEST_URL;
if (!url) console.warn('Test kontraktu pominięty: brak GRAMPS_TEST_URL.');

describe.skipIf(!url)('prawdziwy Gramps', { timeout: 60_000 }, () => {
  const gramps = new Gramps(url ?? '');
  const app = zbuduj({ wersja: 'k', strona: 'dist/strona', access: null, zapis: true, gramps, sesje: new Sesje(mkdtempSync(join(tmpdir(), 'krz-k-')), 'k'.repeat(32)) });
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
    expect(po.materialy).toEqual(przed.materialy);
    expect(po.osoby).toEqual(przed.osoby);
    expect({ ...(await gramps.wez<object>(konto.dostep, 'people', b)).obiekt, change: 0 }).toEqual({ ...wpis, change: 0 });
  });
});
