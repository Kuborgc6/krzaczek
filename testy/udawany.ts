/** Udawany Gramps Web: te same ścieżki, kody błędów i limit logowań co gramps-webapi 3.27.3. */
import { createHash } from 'node:crypto';
import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { SuroweListy } from '../src/serwer/model.ts';

type Rekord = { handle: string; change?: number } & Record<string, unknown>;
/** Tak jak prawdziwy Gramps: związek zmienia też wpisy swoich osób. */
function powiaz(l: SuroweListy) {
  for (const p of l.people) {
    const [swoje, rodzicow] = [l.families.filter((f) => f.father_handle === p.handle || f.mother_handle === p.handle), l.families.filter((f) => f.child_ref_list.some((c) => c.ref === p.handle))].map((x) => x.map((f) => f.handle)) as [string[], string[]];
    const ulozone = (stare: string[], nowe: string[]) => [...stare.filter((x) => nowe.includes(x)), ...nowe.filter((x) => !stare.includes(x))];
    p.family_list = ulozone(p.family_list, swoje);
    p.parent_family_list = ulozone(p.parent_family_list, rodzicow);
  }
}
/** Przy poprawianiu osoby Gramps sam wskazuje urodziny i śmierć. */
function numery(l: SuroweListy) {
  for (const p of l.people) {
    const nr = (typ: string) => p.event_ref_list.findIndex((e) => e.role === 'Primary' && l.events.find((z) => z.handle === e.ref)?.type === typ);
    [p.birth_ref_index, p.death_ref_index] = [nr('Birth'), nr('Death')];
  }
}
const KLASY = { people: 'Person', families: 'Family', events: 'Event', places: 'Place', media: 'Media', tags: 'Tag', notes: 'Note' } as const;
type Klucz = keyof typeof KLASY;
type Zmiana = { obj_class: string; trans_type: 0 | 1 | 2; obj_handle: string; old_data: object; new_data: object };
type Transakcja = { id: number; timestamp: number; description: string; connection: { user: { name: string } }; changes: Zmiana[] };
const zrzut = (l: Record<Klucz, unknown[]>) => new Map((Object.keys(KLASY) as Klucz[]).flatMap((k) => (l[k] as Rekord[]).map((x): [string, string] => [`${KLASY[k]}/${x.handle}`, JSON.stringify(x)])));
/** Różnica dwóch zrzutów w postaci, w jakiej Gramps trzyma historię, razem z jego wpisami pomocniczymi. */
function roznice(a: Map<string, string>, b: Map<string, string>): Zmiana[] {
  const w: Zmiana[] = [{ obj_class: '7', trans_type: 2, obj_handle: '', old_data: {}, new_data: {} }];
  for (const k of new Set([...a.keys(), ...b.keys()])) {
    const [stare, nowe] = [a.get(k), b.get(k)];
    if (stare === nowe) continue;
    const [obj_class, obj_handle] = k.split('/') as [string, string];
    w.push({ obj_class, obj_handle, trans_type: !stare ? 0 : nowe ? 1 : 2, old_data: JSON.parse(stare ?? '{}'), new_data: JSON.parse(nowe ?? '{}') });
  }
  return w;
}
const bezZmiany = (x: unknown) => JSON.stringify(x, (k, v) => (k === 'change' ? undefined : v));
const znak = (x: unknown) => createHash('sha256').update(JSON.stringify(x)).digest('hex');
const b64 = (x: unknown) => Buffer.from(JSON.stringify(x)).toString('base64url');
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4+PHjfwAJKQPjaKnYlgAAAABJRU5ErkJggg==', 'base64');
const EDYTOR = ['ViewPrivate', 'AddObject', 'EditObject', 'DeleteObject'];
const PRAWA = (rola: number) => (rola >= 4 ? [...EDYTOR, 'EditOtherUser'] : rola === 3 ? EDYTOR : rola > 0 ? ['ViewPrivate'] : []);
export const KONTA: Record<string, { haslo: string; prawa: string[]; wylaczone?: boolean; zmian?: number; rola?: number; imie?: string }> = {
  jj: { rola: 4, imie: 'JJ', haslo: 'krzaczek-test', prawa: [...EDYTOR, 'EditOtherUser'] },
  tata: { rola: 3, imie: 'Tata', haslo: 'ogrod-test', prawa: EDYTOR },
  gosc: { rola: 0, haslo: 'gosc-test', prawa: [] },
  byly: { rola: -1, haslo: 'byly-test', prawa: [], wylaczone: true },
};

export async function udawany(listy: SuroweListy, o: { limitMs?: number; startowa?: string; zycieS?: number; port?: number } = {}) {
  const stan = {
    listy: { notes: [] as Rekord[], ...listy }, awaria: false, wolno: 0, bezLimitu: false, brakPlikow: new Set<string>(), bezPodgladu: new Set<string>(),
    zapytania: [] as string[], nieznane: [] as string[], tokenyO: [] as number[], odmowy429: 0,
    svg: new Set<string>(), bezTokenow: false,
    /** Ścieżki zapisu, które mają raz zawieść, i chwila tuż przed zapisem. */
    zepsuj: [] as string[], przedZapisem: null as null | ((sciezka: string) => void), pliki: new Map<string, Buffer>(), zegar: 5000, konta: structuredClone(KONTA),
    historia: [] as Transakcja[],
    zmienPozaKrzaczkiem: (kto: string, zmien: () => void) => { const przed = zrzut(stan.listy); zmien(); zanotuj(kto, przed); },
  };
  const zanotuj = (kto: string, przed: Map<string, string>, description = '') => {
    const changes = roznice(przed, zrzut(stan.listy));
    if (changes.length > 1) stan.historia.push({ id: stan.historia.length + 1, timestamp: Date.now() / 1000 + stan.historia.length / 1e3, description, connection: { user: { name: kto } }, changes });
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
    let poZapisie = () => {};
    const json = (kod: number, x: unknown) => { poZapisie(); w.writeHead(kod, { 'Content-Type': 'application/json' }).end(JSON.stringify(x)); };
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
    if (url.pathname.startsWith('/api/users/')) {
      // Role i odmowy tak jak w gramps-webapi 3.27.2.
      const kto = czyj(r, 'access');
      if (!kto) return json(401, {});
      const moja = stan.konta[kto]!.rola ?? 0;
      if (moja < 4) return json(403, {});
      const login = decodeURIComponent(url.pathname.split('/')[3] ?? '');
      if (r.method === 'GET' && !login) return json(200, Object.entries(stan.konta).map(([name, k]) => ({ name, full_name: k.imie || null, email: '', role: k.rola ?? 0 })));
      const jest = stan.konta[login];
      const d = JSON.parse(dane) as { password?: string; role?: number; full_name?: string; email?: string };
      if (r.method === 'POST') {
        if (typeof d.email !== 'string' || !d.password || d.role === undefined) return json(422, {});
        if (jest) return json(409, {});
        stan.konta[login] = { haslo: d.password, imie: d.full_name, rola: d.role, prawa: PRAWA(d.role) };
        return json(201, '');
      }
      if (!jest) return json(404, {});
      if ((jest.rola ?? 0) > moja || (d.password && (jest.rola ?? 0) >= moja)) return json(403, {});
      if (d.password) { jest.haslo = d.password; jest.zmian = (jest.zmian ?? 0) + 1; }
      if (d.role !== undefined) { if (d.role < 0) jest.zmian = (jest.zmian ?? 0) + 1; jest.rola = d.role; jest.prawa = PRAWA(d.role); jest.wylaczone = d.role < 0; }
      return json(200, '');
    }
    if (url.pathname.startsWith('/api/transactions/')) {
      const kto = czyj(r, 'access');
      if (!kto) return json(401, {});
      const prawa = stan.konta[kto]!.prawa;
      const jedna = /^\/api\/transactions\/history\/(\d+)$/.exec(url.pathname)?.[1];
      const q = url.searchParams;
      if (r.method === 'GET' && prawa.includes('ViewPrivate')) {
        if (jedna) { const t = stan.historia.find((x) => x.id === Number(jedna)); return t ? json(200, t) : json(404, {}); }
        const o = /^\/api\/transactions\/history\/objects\/(\w+)\/([\w-]+)$/.exec(url.pathname);
        if (o) return json(200, stan.historia.flatMap((t) => t.changes).filter((z) => z.obj_class === o[1] && z.obj_handle === o[2]).toReversed().slice(0, 1));
        let l = stan.historia.filter((t) => t.id > Number(q.get('after_id') ?? 0));
        if (q.get('sort') === '-id') l = l.toReversed();
        if (q.has('page')) l = l.slice(0, Number(q.get('pagesize') ?? 20));
        return json(200, l.map((t) => (q.has('old') ? t : { ...t, changes: t.changes.map(({ old_data: _o, new_data: _n, ...c }) => c) })));
      }
      if (r.method !== 'POST' || !['AddObject', 'EditObject', 'DeleteObject'].every((x) => prawa.includes(x)) || q.get('undo') !== '1') return json(403, {});
      stan.przedZapisem?.('POST transactions');
      const kopia = structuredClone(stan.listy);
      const przed = zrzut(stan.listy);
      const paczka = JSON.parse(dane) as { type: string; _class: string; handle: string; old: object; new: object }[];
      for (const x of paczka.toReversed()) {
        const zbior = stan.listy[(Object.keys(KLASY) as Klucz[]).find((k) => KLASY[k] === x._class)!] as unknown as Rekord[];
        const i = zbior.findIndex((y) => y.handle === x.handle);
        const oczekiwane = x.type === 'delete' ? undefined : x.new;
        if ((i < 0 ? undefined : bezZmiany(zbior[i])) !== (oczekiwane && bezZmiany(oczekiwane))) { stan.listy = kopia; return json(400, { error: { code: 400, message: 'Object has changed' } }); }
        if (x.type === 'add') zbior.splice(i, 1);
        else if (i < 0) zbior.push({ ...(x.old as Rekord), change: ++stan.zegar });
        else zbior[i] = { ...(x.old as Rekord), change: ++stan.zegar };
      }
      zanotuj(kto, przed, q.get('message') ?? '');
      return json(200, []);
    }
    const zapis = /^\/api\/(people|families|events|places|media|tags|notes|objects)\/([\w-]*)$/.exec(url.pathname);
    if (zapis && (r.method !== 'GET' || zapis[2])) {
      const kto = czyj(r, 'access');
      if (!kto) return json(401, {});
      const [, co, id] = zapis as unknown as [string, keyof typeof stan.listy | 'objects', string];
      const zbior = (co === 'objects' ? [] : stan.listy[co]) as unknown as Rekord[];
      const prawo = { GET: 'ViewPrivate', POST: 'AddObject', PUT: 'EditObject', DELETE: 'DeleteObject' }[r.method!]!;
      if (!stan.konta[kto]!.prawa.includes(prawo)) return json(403, { code: 403 });
      if (r.method !== 'GET') {
        stan.przedZapisem?.(`${r.method} ${co}`);
        const przed = zrzut(stan.listy);
        poZapisie = () => zanotuj(kto, przed);
        const i = stan.zepsuj.indexOf(`${r.method} ${co}`);
        if (i >= 0) { stan.zepsuj.splice(i, 1); return json(502, {}); }
      }
      if (co === 'objects') {
        const nowe = JSON.parse(dane) as (Rekord & { _class: string })[];
        const gdzie = (n: { _class: string }) => stan.listy[({ Person: 'people', Family: 'families', Event: 'events', Place: 'places' } as const)[n._class as 'Person']] as unknown as Rekord[];
        if (nowe.some((n) => gdzie(n).some((x) => x.handle === n.handle))) return json(400, {});
        for (const n of nowe) gdzie(n).push({ media_list: [], family_list: [], parent_family_list: [], alternate_names: [], event_ref_list: [], child_ref_list: [], ...n, change: ++stan.zegar });
        powiaz(stan.listy);
        return json(201, []);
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
      if (r.method === 'GET') {
        w.setHeader('ETag', `"${znak(zbior[i])}"`);
        if (!url.searchParams.has('backlinks')) return json(200, zbior[i]);
        const ma = (l: { handle: string; event_ref_list: { ref: string }[] }[]) => l.filter((x) => x.event_ref_list.some((e) => e.ref === id)).map((x) => x.handle);
        const [person, family] = [ma(stan.listy.people), ma(stan.listy.families)];
        return json(200, { ...zbior[i], backlinks: { ...(person.length && { person }), ...(family.length && { family }) } });
      }
      if (r.method === 'PUT') {
        const e = r.headers['if-match'];
        if (e && e !== `"${znak(zbior[i])}"`) return json(412, { error: { code: 412 } });
        zbior[i] = { ...JSON.parse(dane), handle: id, change: ++stan.zegar };
        if (co === 'families') powiaz(stan.listy);
        if (co === 'people') numery(stan.listy);
        return json(200, []);
      }
      zbior.splice(i, 1);
      if (co === 'media') for (const o of [...stan.listy.people, ...stan.listy.families, ...stan.listy.events]) o.media_list = o.media_list.filter((m) => m.ref !== id);
      if (co === 'events') for (const o of [...stan.listy.people, ...stan.listy.families]) o.event_ref_list = o.event_ref_list.filter((e) => e.ref !== id);
      if (co === 'people') {
        for (const f of stan.listy.families) {
          if (f.father_handle === id) f.father_handle = '';
          if (f.mother_handle === id) f.mother_handle = '';
          f.child_ref_list = f.child_ref_list.filter((c) => c.ref !== id);
        }
        stan.listy.families = stan.listy.families.filter((f) => f.father_handle || f.mother_handle || f.child_ref_list.length);
      }
      powiaz(stan.listy);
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
