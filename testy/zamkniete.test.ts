import { expect, test } from 'vitest';
import { postaw } from './postaw.ts';

const zeton = (d: object) => `x.${Buffer.from(JSON.stringify(d)).toString('base64url')}.x`;

test('bez ustawień Cloudflare nikt nie wchodzi, a strona mówi, czego brakuje', async () => {
  const p = await postaw(undefined, 900, 'brak');
  for (const s of ['/', '/api/drzewo', '/api/ja', '/assets/x.js']) expect([s, (await p.pytaj(s)).status]).toEqual([s, 503]);
  expect((await p.zaloguj('tata', 'ogrod-test')).status).toBe(503);
  const bez = await (await p.pytaj('/')).text();
  expect(bez).toContain('Gramps: połączony');
  expect(bez).toContain('Cloudflare Access przed stroną: nie');
  const r = await p.pytaj('/', '', { headers: { 'Cf-Access-Jwt-Assertion': zeton({ iss: 'https://rodzina.cloudflareaccess.com', aud: ['abc123'], email: 'ktos@example.com' }) } });
  const z = await r.text();
  expect(r.headers.get('content-type')).toContain('text/plain');
  for (const x of ['Cloudflare Access przed stroną: tak', 'zespół: rodzina', 'aplikacja: abc123']) expect(z).toContain(x);
  expect(z).not.toContain('ktos@');
  expect((await p.pytaj('/', '', { headers: { 'Cf-Access-Jwt-Assertion': 'a.b.c' } })).status).toBe(503);
  expect((await p.pytaj('/zdrowie')).status).toBe(200);
  p.gramps.stan.awaria = true;
  expect(await (await p.pytaj('/')).text()).toContain('Gramps: nie odpowiada');
  await p.zamknij();
});
