import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';

export type Zaleznosci = { wersja: string; strona: string };

const CSP = "default-src 'self'; img-src 'self' blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'";

export function zbuduj(z: Zaleznosci): Hono {
  const app = new Hono();

  app.use(async (c, next) => {
    await next();
    if (!c.res.headers.has('Content-Security-Policy')) c.header('Content-Security-Policy', CSP);
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('Referrer-Policy', 'no-referrer');
  });

  app.get('/zdrowie', (c) => c.json({ ok: true, wersja: z.wersja }));
  app.all('/api/*', (c) => c.json({ blad: 'Nie ma takiej strony.' }, 404));

  app.use('/assets/*', async (c, next) => {
    await next();
    if (c.res.ok) c.header('Cache-Control', 'public, max-age=31536000, immutable');
  });
  app.get('*', serveStatic({ root: z.strona }));
  app.get('*', async (c) => c.html(await readFile(join(z.strona, 'index.html'), 'utf8')));
  return app;
}
