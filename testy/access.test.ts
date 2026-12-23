import { Hono } from 'hono';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { beforeAll, expect, test } from 'vitest';
import { straznikAccess } from '../src/serwer/access.ts';

let app: Hono;
let dobry: CryptoKey;
let obcy: CryptoKey;
const podpisz = (o: { klucz?: CryptoKey; aud?: string; iss?: string; exp?: string } = {}) =>
  new SignJWT({ email: 'ktos@example.com' }).setProtectedHeader({ alg: 'RS256', kid: 'k1' }).setIssuedAt()
    .setAudience(o.aud ?? 'abc').setIssuer(o.iss ?? 'https://rodzina.cloudflareaccess.com').setExpirationTime(o.exp ?? '5m').sign(o.klucz ?? dobry);
beforeAll(async () => {
  const [a, b] = await Promise.all([generateKeyPair('RS256'), generateKeyPair('RS256')]);
  dobry = a.privateKey;
  obcy = b.privateKey;
  app = new Hono();
  app.use(straznikAccess({ zespol: 'rodzina', aud: 'abc' }, createLocalJWKSet({ keys: [{ ...(await exportJWK(a.publicKey)), kid: 'k1', alg: 'RS256' }] })));
  app.get('/', (c) => c.text('w środku'));
});
const wejdz = async (t?: string) => app.request('/', { headers: t ? { 'Cf-Access-Jwt-Assertion': t } : {} });

test('poprawny podpis wpuszcza', async () => { expect(await (await wejdz(await podpisz())).text()).toBe('w środku'); });
test.each<[string, () => Promise<string | undefined>]>([
  ['brak nagłówka', async () => undefined],
  ['śmieci', async () => 'a.b.c'],
  ['obcy podpis', () => podpisz({ klucz: obcy })],
  ['inna aplikacja', () => podpisz({ aud: 'inne' })],
  ['inny zespół', () => podpisz({ iss: 'https://obcy.cloudflareaccess.com' })],
  ['przeterminowany', () => podpisz({ exp: '-5m' })],
])('%s: 403', async (_, t) => {
  const r = await wejdz(await t());
  expect(r.status).toBe(403);
  expect(await r.text()).toContain('Wejdź przez adres rodzinny i potwierdź swój mail.');
});
test('jawnie wyłączony przepuszcza', async () => {
  const a = new Hono().use(straznikAccess(null)).get('/', (c) => c.text('ok'));
  expect((await a.request('/')).status).toBe(200);
});
