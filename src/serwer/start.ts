import type { Server } from 'node:http';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { zbuduj } from './aplikacja.ts';
import { Gramps } from './gramps.ts';
import { sekretZDysku, wczytaj } from './konfiguracja.ts';
import { Sesje } from './sesje.ts';

const k = wczytaj(process.env);
const app = zbuduj({
  wersja: process.env.WERSJA || 'dev',
  access: k.access,
  zapis: k.zapis,
  katalog: k.katalog,
  gramps: new Gramps(k.grampsUrl),
  sesje: new Sesje(k.katalog, k.sekret || sekretZDysku(k.katalog)),
  strona: fileURLToPath(new URL('../../dist/strona', import.meta.url)),
});
const serwer = serve({ fetch: app.fetch, port: k.port }, (i) => console.log(`Krzaczek działa na porcie ${i.port}`));
// Duży plik na słabym łączu idzie dłużej niż domyślne 5 minut.
(serwer as Server).requestTimeout = 30 * 60_000;
for (const s of ['SIGTERM', 'SIGINT'] as const) process.on(s, () => serwer.close(() => process.exit(0)));
