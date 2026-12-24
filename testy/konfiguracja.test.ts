import { mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { sekretZDysku, wczytaj } from '../src/serwer/konfiguracja.ts';
import { postaw } from './postaw.ts';

const ok = { SESSION_SECRET: 'x'.repeat(32), CF_ACCESS_TEAM: 'rodzina', CF_ACCESS_AUD: 'abc' };

test('domyślne wartości', () => {
  expect(wczytaj(ok)).toMatchObject({
    grampsUrl: 'http://grampsweb:5000', port: 80, katalog: '/data', access: { zespol: 'rodzina', aud: 'abc' },
  });
});
test('za krótki sekret zatrzymuje start', () => {
  expect(() => wczytaj({ ...ok, SESSION_SECRET: 'krotki' })).toThrow('SESSION_SECRET');
});
test('bez ustawień Cloudflare serwer rusza, ale zamknięty', () => {
  expect(wczytaj({}).access).toBe('brak');
  expect(wczytaj({ CF_ACCESS_TEAM: 'rodzina' }).access).toBe('brak');
  expect(wczytaj({ ...ok, CF_ACCESS_AUD: ' ' }).access).toBe('brak');
});
test('Access wyłącza tylko jawne słowo', () => {
  expect(wczytaj({ CF_ACCESS: 'wylaczone' }).access).toBeNull();
  expect(wczytaj({ CF_ACCESS: 'false' }).access).toBe('brak');
});
test('sekret tworzy się sam, raz, i tylko dla właściciela pliku', () => {
  const k = mkdtempSync(join(tmpdir(), 'krz-s-'));
  const s = sekretZDysku(k);
  expect(s).toMatch(/^[0-9a-f]{64}$/);
  expect(sekretZDysku(k)).toBe(s);
  expect(statSync(join(k, 'sekret')).mode & 0o777).toBe(0o600);
  writeFileSync(join(k, 'sekret'), 'urwany');
  expect(sekretZDysku(k)).toMatch(/^[0-9a-f]{64}$/);
  rmSync(k, { recursive: true });
});
test('/zdrowie odpowiada bez logowania i ma nagłówki bezpieczeństwa', async () => {
  const p = await postaw();
  const r = await p.pytaj('/zdrowie');
  await p.zamknij();
  expect(await r.json()).toEqual({ ok: true, wersja: 'test' });
  expect(r.headers.get('content-security-policy')).toContain("default-src 'self'");
  expect(r.headers.get('x-content-type-options')).toBe('nosniff');
  expect(r.headers.get('referrer-policy')).toBe('no-referrer');
});
test('zapis włącza tylko wyraźne „tak”', () => {
  expect([undefined, '', 'nie', 'true', 'tak', ' TAK '].map((ZAPIS) => wczytaj({ ZAPIS }).zapis)).toEqual([false, false, false, false, true, true]);
});
