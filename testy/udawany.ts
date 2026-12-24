/** Udawany Gramps Web: te same ścieżki, kody błędów i limit logowań co gramps-webapi 3.27.3. */
import { createHash } from 'node:crypto';
import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { SuroweListy } from '../src/serwer/model.ts';

type Rekord = { handle: string; change?: number } & Record<string, unknown>;
const znak = (x: unknown) => createHash('sha256').update(JSON.stringify(x)).digest('hex');
const b64 = (x: unknown) => Buffer.from(JSON.stringify(x)).toString('base64url');
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4+PHjfwAJKQPjaKnYlgAAAABJRU5ErkJggg==', 'base64');
const EDYTOR = ['ViewPrivate', 'AddObject', 'EditObject', 'DeleteObject'];
export const KONTA: Record<string, { haslo: string; prawa: string[]; wylaczone?: boolean; zmian?: number }> = {
  jj: { haslo: 'krzaczek-test', prawa: [...EDYTOR, 'EditOtherUser'] },
  tata: { haslo: 'ogrod-test', prawa: EDYTOR },
  gosc: { haslo: 'gosc-test', prawa: [] },
  byly: { haslo: 'byly-test', prawa: [], wylaczone: true },
};

export async function udawany(listy: SuroweListy, o: { limitMs?: number; startowa?: string; zycieS?: number; port?: number } = {}) {
  const stan = {
    listy: { notes: [] as Rekord[], ...listy }, awaria: false, wolno: 0, bezLimitu: false, brakPlikow: new Set<string>(), bezPodgladu: new Set<string>(),
    zapytania: [] as string[], nieznane: [] as string[], tokenyO: [] as number[], odmowy429: 0,
    svg: new Set<string>(), bezTokenow: false,
    /** Ścieżki zapisu, które mają raz zawieść, i chwila tuż przed zapisem. */
    zepsuj: [] as string[], przedZapisem: null as null | ((sciezka: string) => void), pliki: new Map<string, Buffer>(), zegar: 5000, konta: structuredClone(KONTA),
  };
  let ostatni = -Infinity;
  const token = (kto: string, typ: string) =>
    `${b64({ alg: 'none' })}.${b64({ sub: kto, type: typ, zmian: stan.konta[kto]!.zmian ?? 0, permissions: stan.konta[kto]!.prawa, exp: Math.floor(Date.now() / 1000) + (o.zycieS ?? 900) })}.podpis`;
  const czyj = (r: IncomingMessage, typ: string) => {
    try {
      const p = JSON.parse(Buffer.from(r.headers.authorization!.replace('Bearer ', '').split('.')[1]!, 'base64url').toString());
      return p.type === typ && (typ === 'refresh' || p.exp > Date.now() / 1000) ? (p.sub as string) : null;
    } catch { return null; }
  };
  const serwer = createServer(async (r, w) => {
    const tresc = await new Promise<Buffer>((ok) => { const t: Buffer[] = []; r.on('data', (x: Buffer) => t.push(x)).on('end', () => ok(Buffer.concat(t))); });
    const dane = tresc.toString();
    const url = new URL(r.url!, 'http://x');
    const json = (kod: number, x: unknown) => { w.writeHead(kod, { 'Content-Type': 'application/json' }).end(JSON.stringify(x)); };
    const blad = (kod: number, type: string) => json(kod, { error: { code: kod, message: type, type } });
    stan.zapytania.push(`${r.method} ${url.pathname}`);
    if (stan.wolno) await new Promise((ok) => setTimeout(ok, stan.wolno));
    if (stan.awaria) return json(502, {});

    if (r.method === 'POST' && /^\/api\/token\/(refresh\/)?$/.test(url.pathname)) {
      const teraz = performance.now();
      if (!stan.bezLimitu && teraz - ostatni < (o.limitMs ?? 1000)) { stan.odmowy429++; return json(429, { code: 429 }); }
      ostatni = teraz;
      stan.tokenyO.push(teraz);
      if (url.pathname.endsWith('refresh/')) {
        const kto = czyj(r, 'refresh');
        if (!kto) return json(422, {});
        const stary = JSON.parse(Buffer.from(r.headers.authorization!.split('.')[1]!, 'base64url').toString()).zmian !== (stan.konta[kto]!.zmian ?? 0);
        if (stary) return blad(403, 'session_expired');
        if (stan.konta[kto]!.wylaczone) return blad(403, 'account_disabled');
        return json(200, { access_token: token(kto, 'access') });
      }
      const { username, password } = JSON.parse(dane);
      const k = stan.konta[username];
      if (!k || k.haslo !== password) return blad(403, 'invalid_credentials');
      if (k.wylaczone) return blad(403, 'account_disabled');
      return json(200, { access_token: token(username, 'access'), refresh_token: token(username, 'refresh') });
    }
    if (r.method === 'POST' && url.pathname === '/api/users/-/password/change') {
      const kto = czyj(r, 'access');
      if (!kto) return json(401, {});
      const { old_password, new_password } = JSON.parse(dane);
      const k = stan.konta[kto]!;
      if (k.haslo !== old_password) return json(403, { error: { code: 403, message: 'Old password incorrect' } });
      k.haslo = new_password;
      k.zmian = (k.zmian ?? 0) + 1;
      return json(201, stan.bezTokenow ? {} : { access_token: token(kto, 'access'), refresh_token: token(kto, 'refresh') });
    }
    const zapis = /^\/api\/(people|media|tags|notes)\/([\w-]*)$/.exec(url.pathname);
    if (zapis && (r.method !== 'GET' || zapis[2])) {
      const kto = czyj(r, 'access');
      if (!kto) return json(401, {});
      const [, co, id] = zapis as unknown as [string, 'people' | 'media' | 'tags' | 'notes', string];
      const zbior = stan.listy[co] as unknown as Rekord[];
      const prawo = { GET: 'ViewPrivate', POST: 'AddObject', PUT: 'EditObject', DELETE: 'DeleteObject' }[r.method!]!;
      if (!stan.konta[kto]!.prawa.includes(prawo)) return json(403, { code: 403 });
      if (r.method !== 'GET') {
        stan.przedZapisem?.(`${r.method} ${co}`);
        const i = stan.zepsuj.indexOf(`${r.method} ${co}`);
        if (i >= 0) { stan.zepsuj.splice(i, 1); return json(502, {}); }
      }
      if (r.method === 'POST') {
        const handle = `n${++stan.zegar}`;
        let nowy: Rekord;
        if (co === 'media') {
          nowy = { handle, checksum: createHash('md5').update(tresc).digest('hex'), desc: '', mime: r.headers['content-type']!, date: null, tag_list: [], change: stan.zegar };
          stan.pliki.set(handle, tresc);
        } else nowy = { ...JSON.parse(dane), handle, change: stan.zegar };
        zbior.push(nowy);
        return json(201, [{ type: 'add', _class: co, handle, old: null, new: nowy }]);
      }
      const i = zbior.findIndex((x) => x.handle === id);
      if (i < 0) return json(404, { code: 404 });
      if (r.method === 'GET') { w.setHeader('ETag', `"${znak(zbior[i])}"`); return json(200, zbior[i]); }
      if (r.method === 'PUT') {
        const e = r.headers['if-match'];
        if (e && e !== `"${znak(zbior[i])}"`) return json(412, { error: { code: 412 } });
        zbior[i] = { ...JSON.parse(dane), handle: id, change: ++stan.zegar };
        return json(200, []);
      }
      zbior.splice(i, 1);
      if (co === 'media') for (const o of [...stan.listy.people, ...stan.listy.families, ...stan.listy.events]) o.media_list = o.media_list.filter((m) => m.ref !== id);
      return json(200, []);
    }
    const lista = /^\/api\/(people|families|events|places|media|tags|notes|metadata)\/$/.exec(url.pathname)?.[1];
    const plik = /^\/api\/media\/([\w-]+)\/(file|thumbnail\/(400|1600))$/.exec(url.pathname);
    if (r.method !== 'GET' || (!lista && !plik)) { stan.nieznane.push(`${r.method} ${r.url}`); return json(404, {}); }
    const kto = czyj(r, 'access');
    if (!kto) return json(r.headers.authorization ? 422 : 401, {});
    if (plik) {
      const m = stan.listy.media.find((x) => x.handle === plik[1]);
      if (!m || stan.brakPlikow.has(m.handle)) return blad(404, 'not_found');
      if (plik[2] !== 'file' && stan.bezPodgladu.has(m.handle)) return blad(415, 'unsupported');
      const typ = plik[2] !== 'file' ? 'image/avif' : stan.svg.has(m.handle) ? 'image/svg+xml' : m.mime;
      w.writeHead(200, { 'Content-Type': plik[2] !== 'file' ? 'image/png' : typ, 'X-Udawany-Typ': typ, 'Content-Length': PIXEL.length }).end(PIXEL);
      return;
    }
    if (lista === 'metadata') return json(200, o.startowa ? { default_person: o.startowa } : {});
    let a = stan.listy[lista as keyof SuroweListy] as unknown as { private?: boolean; tag_list?: string[] }[];
    if (url.searchParams.has('rules')) {
      const nazwa = JSON.parse(url.searchParams.get('rules')!).rules[0].values[0];
      a = a.filter((x) => x.tag_list?.some((t) => stan.listy.tags.find((y) => y.handle === t)?.name === nazwa));
    }
    json(200, stan.konta[kto]!.prawa.includes('ViewPrivate') ? a : a.filter((x) => !x.private));
  });
  await new Promise<void>((ok) => serwer.listen(o.port ?? 0, '127.0.0.1', ok));
  return {
    stan,
    url: `http://127.0.0.1:${(serwer.address() as AddressInfo).port}`,
    zamknij: () => new Promise<void>((ok) => { serwer.close(() => ok()); serwer.closeAllConnections(); }),
  };
}
export type Udawany = Awaited<ReturnType<typeof udawany>>;
