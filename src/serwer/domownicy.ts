import { HASLO_MIN } from '../wspolne/haslo.ts';
import type { Domownik, RolaDomownika } from '../wspolne/typy.ts';
import { BladGrampsa, type Gramps, type KontoGrampsa } from './gramps.ts';
import { BladZapisu, jednaLinia, obiekt, zle } from './zapis.ts';

const ROLE: Record<RolaDomownika, number> = { domownik: 3, oglada: 1, wylaczone: -1 };
const WLASCICIEL = 4;

const haslo = (x: unknown): string => {
  if (typeof x !== 'string' || x.length > 200) throw zle();
  if (x.length < HASLO_MIN) throw zle(`Hasło musi mieć co najmniej ${HASLO_MIN} znaków.`);
  return x;
};
// Nikt nie zostanie tu administratorem: tę rolę nadaje się w samym Grampsie.
const rola = (x: unknown): RolaDomownika => {
  if (x !== 'domownik' && x !== 'oglada' && x !== 'wylaczone') throw zle();
  return x;
};
export type NoweKonto = { login: string; imie: string; rola: RolaDomownika; haslo: string };
export function sprawdzNoweKonto(x: unknown): NoweKonto {
  const d = obiekt(x);
  if (typeof d.login !== 'string' || !/^[a-z0-9][a-z0-9._-]{1,29}$/.test(d.login)) throw zle('Login może mieć małe litery bez polskich znaków, cyfry, kropkę i myślnik, od 2 do 30 znaków.');
  const imie = typeof d.imie === 'string' ? jednaLinia(d.imie) : '';
  if (!imie || imie.length > 100) throw zle('Wpisz imię.');
  return { login: d.login, imie, rola: rola(d.rola), haslo: haslo(d.haslo) };
}
/** Jedna rzecz naraz, żeby było wiadomo, co się udało. */
export function sprawdzZmianeKonta(x: unknown): { haslo: string } | { rola: RolaDomownika } {
  const d = obiekt(x);
  if ((d.haslo === undefined) === (d.rola === undefined)) throw zle();
  return d.haslo !== undefined ? { haslo: haslo(d.haslo) } : { rola: rola(d.rola) };
}

const opis = (k: KontoGrampsa, moja: number, ja: boolean): Domownik => ({
  login: k.name, imie: k.full_name ?? '', ja,
  rola: k.role >= WLASCICIEL ? 'administrator' : k.role === ROLE.domownik ? 'domownik' : k.role === ROLE.oglada ? 'oglada' : k.role < 0 ? 'wylaczone' : 'inna',
  haslo: !ja && k.role < moja,
  // Gramps pozwoliłby właścicielowi zdegradować drugiego, my nie.
  zmiana: !ja && k.role < WLASCICIEL,
});

/** Konta domowników w Grampsie. Nic tu nie dotyka drzewa, więc nie ma tego w „Ostatnich zmianach”. */
export async function domownicy(g: Gramps, dostep: string, login: string): Promise<Domownik[]> {
  const konta = await g.uzytkownicy(dostep);
  const moja = konta.find((k) => k.name === login)?.role ?? 0;
  return konta.toSorted((a, b) => b.role - a.role || a.name.localeCompare(b.name, 'pl')).map((k) => opis(k, moja, k.name === login));
}
export async function dodajDomownika(g: Gramps, dostep: string, n: NoweKonto): Promise<void> {
  if ((await g.uzytkownicy(dostep)).some((k) => k.name.toLowerCase() === n.login)) throw new BladZapisu(409, 'Taki login już jest. Wybierz inny.');
  await g.dodajUzytkownika(dostep, n.login, { full_name: n.imie, email: '', role: ROLE[n.rola], password: n.haslo });
}
export async function zmienDomownika(g: Gramps, dostep: string, login: string, cel: string, x: { haslo: string } | { rola: RolaDomownika }): Promise<void> {
  const d = (await domownicy(g, dostep, login)).find((k) => k.login === cel);
  if (!d) throw new BladGrampsa('brak');
  if (d.ja) throw new BladZapisu(403, 'Swoje hasło zmienisz w Ustawieniach, w karcie „Konto”.');
  if ('haslo' in x ? !d.haslo : !d.zmiana) throw new BladZapisu(403, 'Konta administratora nie da się tu zmienić.');
  await g.zmienUzytkownika(dostep, cel, 'haslo' in x ? { password: x.haslo } : { role: ROLE[x.rola] });
}
