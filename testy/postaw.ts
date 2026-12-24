/** Prawdziwy pośrednik na udawanym Grampsie, bez Cloudflare. */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { zbuduj } from '../src/serwer/aplikacja.ts';
import { Gramps } from '../src/serwer/gramps.ts';
import { Sesje } from '../src/serwer/sesje.ts';
import type { Konfiguracja } from '../src/serwer/konfiguracja.ts';
import type { SuroweListy } from '../src/serwer/model.ts';
import { udawany } from './udawany.ts';
import { maliszewscy } from './zmyslone.ts';

export async function postaw(listy: SuroweListy = maliszewscy(), zycieS = 900, access: Konfiguracja['access'] = null, zapis = false) {
  const gramps = await udawany(listy, { startowa: 'and', zycieS });
  gramps.stan.bezLimitu = true;
  const katalog = mkdtempSync(join(tmpdir(), 'krz-'));
  writeFileSync(join(katalog, 'index.html'), '<!doctype html><title>Krzaczek</title>');
  const uruchom = () => zbuduj({
    wersja: 'test', strona: katalog, access, zapis, katalog,
    gramps: new Gramps(gramps.url, { odstepMs: 0 }), sesje: new Sesje(katalog, 's'.repeat(32)),
  });
  let app = uruchom();
  const pytaj = (sciezka: string, ciastko = '', o: RequestInit = {}) =>
    app.request(sciezka, { ...o, headers: { ...(ciastko && { Cookie: ciastko }), ...(o.headers as Record<string, string>) } });
  return {
    gramps, pytaj, uruchomPonownie: () => { app = uruchom(); },
    zaloguj: (login: string, haslo: string) =>
      pytaj('/api/logowanie', '', { method: 'POST', body: JSON.stringify({ login, haslo }), headers: { 'Content-Type': 'application/json' } }),
    zamknij: async () => { await gramps.zamknij(); rmSync(katalog, { recursive: true, force: true }); },
  };
}
export type Postawiona = Awaited<ReturnType<typeof postaw>>;
