/** Prawdziwy pośrednik i strona na udawanym Grampsie ze zmyśloną rodziną 400 osób. */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve } from '@hono/node-server';
import { zbuduj } from '../src/serwer/aplikacja.ts';
import { Gramps } from '../src/serwer/gramps.ts';
import { Sesje } from '../src/serwer/sesje.ts';
import { duzaRodzina } from '../testy/duze.ts';
import { Budowa } from '../testy/zmyslone.ts';
import { udawany } from '../testy/udawany.ts';

const b = new Budowa();
b.l = duzaRodzina();
b.skan('zgubiony', 'Zdjęcie bez pliku', ['hel']);
for (let i = 0; i < 90; i++) b.skan(`s${i}`, `Album strona ${i + 1}`, [], { tagi: ['Album'] });
const u = await udawany(b.l, { startowa: 'and' });
u.stan.bezLimitu = true;
// Zmiana hasła wylogowuje, więc każda próba ma własne konto i nie przeszkadza innym.
for (const n of ['komputer', 'telefon']) u.stan.konta[`nowy-${n}`] = { ...u.stan.konta.tata!, haslo: 'stare-haslo' };
u.stan.brakPlikow.add('zgubiony');
const app = zbuduj({
  wersja: 'e2e', strona: 'dist/strona', access: null,
  gramps: new Gramps(u.url, { odstepMs: 0 }), sesje: new Sesje(mkdtempSync(join(tmpdir(), 'krz-e2e-')), 's'.repeat(32)),
});
serve({ fetch: app.fetch, port: 4173 });
