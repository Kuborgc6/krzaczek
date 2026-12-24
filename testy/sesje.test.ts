import { mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { BladGrampsa, type Gramps, type Konto } from '../src/serwer/gramps.ts';
import { Sesje } from '../src/serwer/sesje.ts';

const SEKRET = 'x'.repeat(32);
const konto = (za = 900_000): Konto => ({ dostep: 'jawny-dostep', wygasa: Date.now() + za, admin: false, prywatne: true, edycja: true });
let kat: string;
let odswiezen: number;
let blad: BladGrampsa | null;
const g = { odswiez: async () => { odswiezen++; await Promise.resolve(); if (blad) throw blad; return konto(); } } as unknown as Gramps;
const plik = () => join(kat, 'sesje.json');
beforeEach(() => { kat = mkdtempSync(join(tmpdir(), 'krz-')); odswiezen = 0; blad = null; });
afterEach(() => { vi.useRealTimers(); });
const zaloz = (s: Sesje, k = konto()) => s.zaloz({ login: 'tata', odswiezanie: 'jawne-odswiezanie', konto: k });

test('sesja przeżywa ponowne uruchomienie', async () => {
  const id = await zaloz(new Sesje(kat, SEKRET));
  expect(await new Sesje(kat, SEKRET).konto(id, g)).toMatchObject({ login: 'tata', konto: { prywatne: true } });
  expect(odswiezen).toBe(1);
});
test('na dysku nie ma niczego jawnego', async () => {
  const id = await zaloz(new Sesje(kat, SEKRET));
  const t = readFileSync(plik(), 'utf8');
  for (const x of [id, 'jawne', 'tata']) expect(t).not.toContain(x);
  expect(statSync(plik()).mode & 0o777).toBe(0o600);
});
test('inny sekret, zły identyfikator i uszkodzony plik nie wpuszczają i nie psują startu', async () => {
  const id = await zaloz(new Sesje(kat, SEKRET));
  expect(await new Sesje(kat, 'y'.repeat(32)).konto(id, g)).toBeNull();
  expect(await new Sesje(kat, SEKRET).konto('zmyslony', g)).toBeNull();
  writeFileSync(plik(), '{popsute');
  expect(await new Sesje(kat, SEKRET).konto(id, g)).toBeNull();
});
test('90 dni bez użycia kończy sesję, używana trwa', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  const s = new Sesje(kat, SEKRET);
  const id = await zaloz(s);
  vi.setSystemTime(Date.now() + 80 * 864e5);
  expect(await s.konto(id, g)).not.toBeNull();
  vi.setSystemTime(Date.now() + 80 * 864e5);
  expect(await new Sesje(kat, SEKRET).konto(id, g)).not.toBeNull();
  vi.setSystemTime(Date.now() + 91 * 864e5);
  expect(await new Sesje(kat, SEKRET).konto(id, g)).toBeNull();
});
test('równoległe pytania odświeżają raz', async () => {
  const s = new Sesje(kat, SEKRET);
  const id = await zaloz(s, konto(1000));
  await Promise.all([s.konto(id, g), s.konto(id, g), s.konto(id, g)]);
  expect(odswiezen).toBe(1);
});
test('odebrany dostęp usuwa sesję, awaria Grampsa nie', async () => {
  const s = new Sesje(kat, SEKRET);
  const id = await zaloz(s, konto(1000));
  blad = new BladGrampsa('niedostepny');
  await expect(s.konto(id, g)).rejects.toThrow('niedostepny');
  blad = new BladGrampsa('konto');
  expect(await s.konto(id, g)).toBeNull();
  blad = null;
  expect(await s.konto(id, g)).toBeNull();
});
test('wylogowanie', async () => {
  const s = new Sesje(kat, SEKRET);
  const id = await zaloz(s);
  await s.usun(id);
  expect(await new Sesje(kat, SEKRET).konto(id, g)).toBeNull();
});
test('odświeżenie zaczęte przed zmianą hasła nie psuje nowej sesji', async () => {
  const s = new Sesje(kat, SEKRET);
  const id = await zaloz(s, konto(1000));
  let koniec!: () => void;
  const wolny = { odswiez: async (t: string) => { if (t !== 'jawne-odswiezanie') return konto(); await new Promise<void>((ok) => { koniec = ok; }); throw new BladGrampsa('konto'); } } as unknown as Gramps;
  const pytanie = s.konto(id, wolny);
  await s.wymien(id, { login: 'tata', odswiezanie: 'nowe', konto: konto() });
  koniec();
  expect(await pytanie).toMatchObject({ login: 'tata' });
  expect(await s.konto(id, wolny)).toMatchObject({ login: 'tata' });
});
