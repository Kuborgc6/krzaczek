import { afterEach, beforeEach, expect, test } from 'vitest';
import { losoweHaslo, zaproponujLogin } from '../src/strona/konta.ts';
import type { Domownik } from '../src/wspolne/typy.ts';
import { postaw, type Postawiona } from './postaw.ts';
import { maliszewscy } from './zmyslone.ts';

let p: Postawiona;
let jj: string;
let tata: string;
const ciastko = async (l: string, h: string) => (await p.zaloguj(l, h)).headers.get('set-cookie')!.split(';')[0]!;
// Zapis w drzewie jest wyłączony, bo konta od niego nie zależą.
beforeEach(async () => { p = await postaw(maliszewscy()); jj = await ciastko('jj', 'krzaczek-test'); tata = await ciastko('tata', 'ogrod-test'); });
afterEach(() => p.zamknij());
const zapytaj = async (c: string, metoda: string, sciezka: string, x?: unknown) => {
  const r = await p.pytaj(sciezka, c, { method: metoda, ...(x !== undefined && { body: JSON.stringify(x), headers: { 'Content-Type': 'application/json' } }) });
  return { kod: r.status, d: (await r.json().catch(() => null)) as any, r };
};
const lista = async (c = jj) => (await zapytaj(c, 'GET', '/api/domownicy')).d as Domownik[];
const kto = async (login: string) => (await lista()).find((d) => d.login === login)!;
const ela = { login: 'ela', imie: 'Ciocia Ela', rola: 'domownik', haslo: 'lipa-rower-zima-47' };
const zmien = (login: string, x: object, c = jj) => zapytaj(c, 'PUT', `/api/domownicy/${encodeURIComponent(login)}`, x);
const pisalo = () => p.gramps.stan.zapytania.filter((x) => /^(POST|PUT|DELETE) \/api\/users\//.test(x));

test('administrator widzi konta: siebie, domowników i wyłączone', async () => {
  const { r } = await zapytaj(jj, 'GET', '/api/domownicy');
  expect(r.headers.get('Cache-Control')).toBe('no-store');
  expect(await lista()).toEqual([
    { login: 'jj', imie: 'JJ', rola: 'administrator', ja: true, haslo: false, zmiana: false },
    { login: 'tata', imie: 'Tata', rola: 'domownik', ja: false, haslo: true, zmiana: true },
    { login: 'gosc', imie: '', rola: 'inna', ja: false, haslo: true, zmiana: true },
    { login: 'byly', imie: '', rola: 'wylaczone', ja: false, haslo: true, zmiana: true },
  ]);
});
test('nowe konto od razu działa z wybraną rolą', async () => {
  expect((await zapytaj(jj, 'POST', '/api/domownicy', ela)).kod).toBe(201);
  expect(await kto('ela')).toMatchObject({ imie: 'Ciocia Ela', rola: 'domownik' });
  expect((await (await p.pytaj('/api/ja', await ciastko('ela', ela.haslo))).json())).toMatchObject({ login: 'ela', admin: false });
  expect((await zapytaj(jj, 'POST', '/api/domownicy', { ...ela, login: 'wnuk', rola: 'oglada' })).kod).toBe(201);
  expect(await kto('wnuk')).toMatchObject({ rola: 'oglada' });
});
test('zajęty login, także inną wielkością liter, i złe dane', async () => {
  p.gramps.stan.konta.Ela = { ...p.gramps.stan.konta.tata! };
  const zajety = await zapytaj(jj, 'POST', '/api/domownicy', ela);
  expect([zajety.kod, zajety.d.blad]).toEqual([409, expect.stringContaining('już jest')]);
  for (const x of [{ login: 'E l a' }, { login: '-' }, { login: '../x' }, { login: 'a' }, { imie: ' ' }, { imie: 'x'.repeat(101) }, { rola: 'administrator' }, { rola: 5 }, { haslo: 'krotkie' }, { haslo: 'x'.repeat(201) }, { haslo: 5 }])
    expect([x, (await zapytaj(jj, 'POST', '/api/domownicy', { ...ela, login: 'nowa', ...x })).kod]).toEqual([x, 400]);
  expect(pisalo()).toEqual([]);
});
test('nowe hasło wylogowuje wszędzie i odblokowuje po nieudanych próbach', async () => {
  for (let i = 0; i < 6; i++) await p.zaloguj('tata', 'zgaduje-haslo');
  expect((await p.zaloguj('tata', 'ogrod-test')).status).toBe(429);
  expect((await zmien('tata', { haslo: 'nowe-haslo-12' })).kod).toBe(200);
  expect((await p.pytaj('/api/ja', tata)).status).toBe(401);
  expect((await p.zaloguj('tata', 'ogrod-test')).status).toBe(401);
  expect((await p.zaloguj('tata', 'nowe-haslo-12')).status).toBe(204);
  expect((await p.pytaj('/api/ja', jj)).status).toBe(200);
});
test('wyłączenie działa od razu, włączenie przywraca wejście', async () => {
  expect((await zmien('tata', { rola: 'wylaczone' })).kod).toBe(200);
  expect((await p.pytaj('/api/ja', tata)).status).toBe(401);
  expect((await p.zaloguj('tata', 'ogrod-test')).status).toBe(403);
  expect((await zmien('tata', { rola: 'oglada' })).kod).toBe(200);
  expect((await p.zaloguj('tata', 'ogrod-test')).status).toBe(204);
});
test('zmiana roli obowiązuje od razu, bez ponownego logowania', async () => {
  await p.zamknij();
  p = await postaw(maliszewscy(), 900, null, true);
  jj = await ciastko('jj', 'krzaczek-test'); tata = await ciastko('tata', 'ogrod-test');
  expect((await zapytaj(tata, 'GET', '/api/ja')).d.zapis).toBe(true);
  await zmien('tata', { rola: 'oglada' });
  expect((await zapytaj(tata, 'GET', '/api/ja')).d).toMatchObject({ login: 'tata', zapis: false });
});
test('drugiego administratora ani siebie nikt tu nie ruszy, także wyższą rolą', async () => {
  p.gramps.stan.konta.brat = { haslo: 'brat-test-1', rola: 5, prawa: [...p.gramps.stan.konta.jj!.prawa] };
  const brat = await ciastko('brat', 'brat-test-1');
  for (const [c, login] of [[jj, 'brat'], [jj, 'jj'], [brat, 'jj'], [brat, 'brat']] as const)
    for (const rola of ['wylaczone', 'oglada']) expect((await zmien(login, { rola }, c)).kod).toBe(403);
  expect((await zmien('brat', { haslo: 'przejete-haslo' })).kod).toBe(403);
  expect(pisalo()).toEqual([]);
  // Admin Grampsa stoi wyżej od właściciela drzewa, więc zapomniane hasło mu ustawi.
  expect((await lista(brat)).find((d) => d.login === 'jj')).toMatchObject({ haslo: true, zmiana: false });
  expect((await zmien('jj', { haslo: 'nowe-haslo-12' }, brat)).kod).toBe(200);
});
test('złe zmiany i nieznane konto', async () => {
  for (const x of [{}, { rola: 'administrator' }, { haslo: 'krotkie' }, { haslo: 'dobre-haslo-1', rola: 'oglada' }]) expect([x, (await zmien('tata', x)).kod]).toEqual([x, 400]);
  expect((await zmien('nie-ma', { rola: 'oglada' })).kod).toBe(404);
  expect((await zmien('-', { rola: 'oglada' })).kod).toBe(404);
  expect(pisalo()).toEqual([]);
});
test('domownik nie widzi kont i niczego w nich nie zmieni', async () => {
  expect((await zapytaj(tata, 'GET', '/api/domownicy')).kod).toBe(403);
  expect((await zapytaj(tata, 'POST', '/api/domownicy', ela)).kod).toBe(403);
  expect((await zmien('gosc', { haslo: 'dobre-haslo-1' }, tata)).kod).toBe(403);
  expect((await zapytaj('', 'GET', '/api/domownicy')).kod).toBe(401);
  expect(p.gramps.stan.zapytania.filter((x) => x.includes('/users/'))).toEqual([]);
});
test('hasło na start da się podyktować, a login wynika z imienia', () => {
  const hasla = Array.from({ length: 300 }, losoweHaslo);
  for (const h of hasla) expect(h).toMatch(/^[a-z]{3,8}-[a-z]{3,8}-[a-z]{3,8}-[1-9]\d$/);
  expect(new Set(hasla).size).toBe(300);
  expect([zaproponujLogin('Łucja Żak'), zaproponujLogin('  Tata '), zaproponujLogin('X'), zaproponujLogin('')]).toEqual(['lucja', 'tata', '', '']);
});
