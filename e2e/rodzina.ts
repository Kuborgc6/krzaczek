/** Prawdziwy pośrednik i strona na udawanym Grampsie ze zmyśloną rodziną 400 osób. */
import { mkdtempSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve } from '@hono/node-server';
import { zbuduj } from '../src/serwer/aplikacja.ts';
import { Gramps } from '../src/serwer/gramps.ts';
import { Sesje } from '../src/serwer/sesje.ts';
import { duzaRodzina } from '../testy/duze.ts';
import { Budowa } from '../testy/zmyslone.ts';
import { udawany } from '../testy/udawany.ts';

export async function postawRodzine({ port = 0, zapis = false } = {}) {
  const b = new Budowa();
  b.l = duzaRodzina();
  b.skan('zgubiony', 'Zdjęcie bez pliku', ['hel']);
  for (let i = 0; i < 90; i++) b.skan(`s${i}`, `Album strona ${i + 1}`, [], { tagi: ['Album'] });
  const u = await udawany(b.l, { startowa: 'and' });
  u.stan.bezLimitu = true;
  // Zmiana hasła wylogowuje, więc każda próba ma własne konto i nie przeszkadza innym.
  for (const n of ['komputer', 'telefon']) u.stan.konta[`nowy-${n}`] = { ...u.stan.konta.tata!, haslo: 'stare-haslo' };
  u.stan.brakPlikow.add('zgubiony');
  const katalog = mkdtempSync(join(tmpdir(), 'krz-e2e-'));
  const app = zbuduj({
    katalog,
    wersja: 'e2e', strona: 'dist/strona', access: null, zapis,
    gramps: new Gramps(u.url, { odstepMs: 0 }), sesje: new Sesje(katalog, 's'.repeat(32)),
  });
  const s = await new Promise<ReturnType<typeof serve>>((ok) => { const x = serve({ fetch: app.fetch, port }, () => ok(x)); });
  return {
    url: `http://localhost:${(s.address() as AddressInfo).port}`, stan: u.stan,
    zamknij: async () => { (s as import('node:http').Server).closeAllConnections(); s.close(); await u.zamknij(); },
  };
}
