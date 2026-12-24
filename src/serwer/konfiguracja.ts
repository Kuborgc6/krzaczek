import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export type Konfiguracja = {
  grampsUrl: string;
  port: number;
  katalog: string;
  /** Pusty oznacza: weź z dysku. */
  sekret: string;
  /** null: jawnie wyłączone do testów. „brak”: nie ma ustawień, więc nie wpuszczamy nikogo. */
  /** Bez wyraźnej zgody Krzaczek tylko czyta drzewo. */
  zapis: boolean;
  access: { zespol: string; aud: string } | null | 'brak';
};

export function wczytaj(env: Record<string, string | undefined>): Konfiguracja {
  const v = (nazwa: string) => env[nazwa]?.trim() ?? '';
  const sekret = v('SESSION_SECRET');
  if (sekret && sekret.length < 32) throw new Error('SESSION_SECRET musi mieć co najmniej 32 znaki.');
  const [zespol, aud] = [v('CF_ACCESS_TEAM'), v('CF_ACCESS_AUD')];
  return {
    grampsUrl: (v('GRAMPS_URL') || 'http://grampsweb:5000').replace(/\/+$/, ''),
    port: Number(env.PORT || 80),
    katalog: v('KATALOG') || '/data',
    sekret,
    zapis: v('ZAPIS').toLowerCase() === 'tak',
    access: env.CF_ACCESS === 'wylaczone' ? null : zespol && aud ? { zespol, aud } : 'brak',
  };
}

/** Bez SESSION_SECRET serwer sam losuje sekret i trzyma go obok sesji. */
export function sekretZDysku(katalog: string): string {
  const plik = join(katalog, 'sekret');
  try {
    const s = readFileSync(plik, 'utf8').trim();
    if (/^[0-9a-f]{64}$/.test(s)) return s;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
  }
  const nowy = randomBytes(32).toString('hex');
  mkdirSync(katalog, { recursive: true });
  writeFileSync(plik, nowy, { mode: 0o600 });
  return nowy;
}
