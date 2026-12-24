import { createServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import { expect, test } from 'vitest';

/** Node przed 22.24 wywracał cały serwer, gdy odbiorca czytał wolniej, niż Gramps wysyłał, a Gramps zamknął połączenie. */
test('wolny odbiorca dostaje całość i nie wywraca serwera', async () => {
  // Dokładnie tyle mieści bufor, więc ostatni kawałek wstrzymuje odbiór tuż przed końcem połączenia.
  const ile = [64, 64, 64, 256].map((kb) => kb * 1024);
  const s = createServer((c) => {
    c.on('error', () => {});
    c.once('data', (d) => {
      c.write('HTTP/1.1 200 OK\r\nConnection: close\r\n\r\n');
      setTimeout(() => { c.write(Buffer.alloc(Number(/^GET \/(\d+)/.exec(d.toString())![1]), 65)); setTimeout(() => c.end(), 30); }, 5);
    });
  });
  await new Promise<void>((ok) => s.listen(0, '127.0.0.1', ok));
  const wynik = await Promise.all(ile.map(async (n) => {
    const r = await fetch(`http://127.0.0.1:${(s.address() as AddressInfo).port}/${n}`);
    await new Promise((ok) => setTimeout(ok, 200));
    return (await r.arrayBuffer()).byteLength;
  }));
  s.close();
  expect(wynik).toEqual(ile);
});
