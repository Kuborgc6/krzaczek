import { expect, test } from 'vitest';
import { wczytaj } from '../src/serwer/konfiguracja.ts';
import { zbuduj } from '../src/serwer/aplikacja.ts';

const ok = { SESSION_SECRET: 'x'.repeat(32), CF_ACCESS_TEAM: 'rodzina', CF_ACCESS_AUD: 'abc' };

test('domyślne wartości', () => {
  expect(wczytaj(ok)).toMatchObject({
    grampsUrl: 'http://grampsweb:5000', port: 80, katalog: '/data', access: { zespol: 'rodzina', aud: 'abc' },
  });
});
test('za krótki sekret zatrzymuje start', () => {
  expect(() => wczytaj({ ...ok, SESSION_SECRET: 'krotki' })).toThrow('SESSION_SECRET');
});
test('bez Cloudflare Access serwer nie rusza', () => {
  expect(() => wczytaj({ SESSION_SECRET: ok.SESSION_SECRET })).toThrow('CF_ACCESS_TEAM');
  expect(() => wczytaj({ ...ok, CF_ACCESS_AUD: '' })).toThrow('CF_ACCESS_AUD');
});
test('Access wyłącza tylko jawne słowo', () => {
  expect(wczytaj({ SESSION_SECRET: ok.SESSION_SECRET, CF_ACCESS: 'wylaczone' }).access).toBeNull();
  expect(() => wczytaj({ SESSION_SECRET: ok.SESSION_SECRET, CF_ACCESS: 'false' })).toThrow('CF_ACCESS_TEAM');
});
test('/zdrowie odpowiada bez logowania i ma nagłówki bezpieczeństwa', async () => {
  const r = await zbuduj({ wersja: '1.2.3', strona: 'brak' }).request('/zdrowie');
  expect(await r.json()).toEqual({ ok: true, wersja: '1.2.3' });
  expect(r.headers.get('content-security-policy')).toContain("default-src 'self'");
  expect(r.headers.get('x-content-type-options')).toBe('nosniff');
  expect(r.headers.get('referrer-policy')).toBe('no-referrer');
});
