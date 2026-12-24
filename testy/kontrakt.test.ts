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
  const app = zbuduj({ wersja: 'k', strona: 'dist/strona', access: null, gramps, sesje: new Sesje(mkdtempSync(join(tmpdir(), 'krz-k-')), 'k'.repeat(32)) });
  const wejdz = async (login: string) => {
    const r = await app.request('/api/logowanie', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login, haslo: `${login}-test` }) });
    expect(r.status, await r.clone().text()).toBe(204);
    const Cookie = r.headers.get('set-cookie')!.split(';')[0]!;
    return (sciezka: string) => app.request(sciezka, { headers: { Cookie } });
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
});
