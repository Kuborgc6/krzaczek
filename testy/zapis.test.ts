import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import type { Drzewo, Zgloszenie } from '../src/wspolne/typy.ts';
import { postaw, type Postawiona } from './postaw.ts';
import { maliszewscy } from './zmyslone.ts';

let p: Postawiona;
let tata: string;
let jj: string;
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('zdjęcie')]);
const ciastko = async (l: string, h: string) => (await p.zaloguj(l, h)).headers.get('set-cookie')!.split(';')[0]!;
beforeEach(async () => { p = await postaw(maliszewscy(), 900, null, true); tata = await ciastko('tata', 'ogrod-test'); jj = await ciastko('jj', 'krzaczek-test'); });
afterEach(() => p.zamknij());
const zapytaj = async (c: string, metoda: string, sciezka: string, x?: unknown) => {
  const r = await p.pytaj(sciezka, c, { method: metoda, ...(x !== undefined && { body: JSON.stringify(x), headers: { 'Content-Type': 'application/json' } }) });
  return { kod: r.status, d: (await r.json().catch(() => null)) as any };
};
const wyslij = async (c: string, plik: Buffer, q = '') => {
  const r = await p.pytaj(`/api/skany${q}`, c, { method: 'POST', body: new Uint8Array(plik), headers: { 'Content-Type': 'application/octet-stream' } });
  return { kod: r.status, d: (await r.json()) as any };
};
const drzewo = async (c = tata) => (await zapytaj(c, 'GET', '/api/drzewo')).d as Drzewo;
const skan = async (id: string) => (await drzewo()).materialy.find((m) => m.id === id)!;
const zmiany = () => p.gramps.stan.zapytania.filter((x) => !x.startsWith('GET') && !x.includes('/token/'));
const opis = (o = {}) => ({ zmiana: 1000, opis: 'Ślub Zygmunta i Ireny', data: null, rodzaj: 'zdjecie', etykiety: ['Śluby'], dodane: [], usuniete: [], ...o });

describe('wyłącznik', () => {
  test('bez włączenia nikt niczego nie zapisze, nawet administrator', async () => {
    await p.zamknij();
    p = await postaw(maliszewscy());
    const c = await ciastko('jj', 'krzaczek-test');
    expect((await zapytaj(c, 'GET', '/api/ja')).d.zapis).toBe(false);
    expect((await wyslij(c, JPG)).kod).toBe(403);
    for (const [m, s] of [['PUT', '/api/skany/m1'], ['DELETE', '/api/skany/m1'], ['POST', '/api/zgloszenia'], ['GET', '/api/zgloszenia'], ['DELETE', '/api/zgloszenia/n1']] as const)
      expect([m, s, (await zapytaj(c, m, s, m === 'GET' ? undefined : opis())).kod]).toEqual([m, s, 403]);
    expect(zmiany()).toEqual([]);
  });
  test('konto tylko do oglądania też nie zapisze', async () => {
    const c = await ciastko('gosc', 'gosc-test');
    expect((await zapytaj(c, 'GET', '/api/ja')).d.zapis).toBe(false);
    expect((await wyslij(c, JPG)).kod).toBe(403);
    expect(zmiany()).toEqual([]);
  });
});

describe('wysyłanie', () => {
  test('nowy skan od razu widać, czeka na opis, przy osobie i z tytułem', async () => {
    const { kod, d } = await wyslij(tata, JPG, `?osoba=ire&opis=${encodeURIComponent('Irena na wsi')}`);
    expect([kod, d.byl]).toEqual([201, false]);
    expect(await skan(d.id)).toMatchObject({ opis: 'Irena na wsi', doOpisania: true, mime: 'image/jpeg', etykiety: [], osoby: [{ id: 'ire', rect: null }] });
    expect(p.gramps.stan.pliki.get(d.id)!.equals(JPG)).toBe(true);
  });
  test('ten sam plik drugi raz nie robi dubla, ale podpina się do osoby', async () => {
    const a = (await wyslij(tata, JPG)).d;
    const b = await wyslij(jj, JPG, '?osoba=and');
    expect([b.kod, b.d]).toEqual([200, { id: a.id, byl: true }]);
    expect((await skan(a.id)).osoby.map((o) => o.id)).toEqual(['and']);
  });
  test('dwie osoby naraz wysyłają ten sam plik: jeden skan, jedna etykieta', async () => {
    const [a, b] = await Promise.all([wyslij(tata, JPG), wyslij(jj, JPG)]);
    expect(a.d.id).toBe(b.d.id);
    expect(p.gramps.stan.listy.tags.filter((t) => t.name === 'krzaczek:do-opisania')).toHaveLength(1);
  });
  test('rodzaj pliku poznajemy po treści', async () => {
    for (const [plik, slowo] of [[Buffer.from('<html><script>'), 'Tego rodzaju'], [Buffer.from('\0\0\0\x18ftypheic0000'), 'HEIC'], [Buffer.alloc(0), 'pusty']] as const) {
      const r = await wyslij(tata, plik);
      expect([r.kod, r.d.blad]).toEqual([415, expect.stringContaining(slowo)]);
    }
    expect(zmiany()).toEqual([]);
    expect((await skan((await wyslij(tata, Buffer.from('%PDF-1.7 x'))).d.id))).toMatchObject({ mime: 'application/pdf', rodzaj: 'dokument' });
  });
  test('przerwane w połowie: ponowienie kończy pracę bez dubla', async () => {
    p.gramps.stan.zepsuj = ['PUT media'];
    expect((await wyslij(tata, JPG)).kod).toBe(503);
    const { kod, d } = await wyslij(tata, JPG);
    expect([kod, d.byl]).toEqual([201, false]);
    expect(p.gramps.stan.listy.media.filter((m) => m.mime === 'image/jpeg' && m.handle.startsWith('n'))).toHaveLength(1);
    expect((await skan(d.id)).doOpisania).toBe(true);
  });
  test('nieznana osoba nie blokuje wysłania czegokolwiek po cichu', async () => {
    expect((await wyslij(tata, JPG, '?osoba=nie-ma')).kod).toBe(404);
    expect(zmiany()).toEqual([]);
  });
});

describe('opisywanie', () => {
  test('opis, data, rodzaj, etykiety i osoby trafiają do Grampsa', async () => {
    const { id } = (await wyslij(tata, JPG)).d;
    const m = await skan(id);
    const r = await zapytaj(tata, 'PUT', `/api/skany/${id}`, opis({
      zmiana: m.zmiana, opis: '  Wigilia u babci ', data: 'ok. 1965', rodzaj: 'dokument', etykiety: ['święta', 'Nowa  etykieta', 'nowa etykieta'],
      dodane: [{ id: 'and', rect: [10, 20, 30, 40] }, { id: 'ewa', rect: null }],
    }));
    expect(r.kod).toBe(200);
    expect(await skan(id)).toMatchObject({
      opis: 'Wigilia u babci', data: { tekst: 'ok. 1965' }, rodzaj: 'dokument', doOpisania: false, etykiety: ['Święta', 'Nowa etykieta'],
      osoby: [{ id: 'and', rect: [10, 20, 30, 40] }, { id: 'ewa', rect: null }],
    });
    expect((await zapytaj(tata, 'PUT', `/api/skany/${id}`, opis({ zmiana: (await skan(id)).zmiana, dodane: [{ id: 'and', rect: [1, 2, 3, 4] }], usuniete: ['ewa'] }))).kod).toBe(200);
    expect((await skan(id)).osoby).toEqual([{ id: 'and', rect: [1, 2, 3, 4] }]);
    expect((await skan(id)).data?.tekst).toBe('ok. 1965');
  });
  test('inne dane skanu, osoby i cudze etykiety techniczne zostają', async () => {
    const l = p.gramps.stan.listy;
    Object.assign(l.media.find((m) => m.handle === 'm7')!, { note_list: ['n9'], attribute_list: [{ a: 1 }] });
    const przed = structuredClone(l.people.find((o) => o.handle === 'and')!);
    expect((await zapytaj(tata, 'PUT', '/api/skany/m7', opis({ usuniete: ['joa'] }))).kod).toBe(200);
    expect(l.media.find((m) => m.handle === 'm7')).toMatchObject({ note_list: ['n9'], attribute_list: [{ a: 1 }] });
    expect(l.people.find((o) => o.handle === 'and')).toEqual(przed);
    expect((await skan('m7')).osoby.map((o) => o.id)).toEqual(['and']);
  });
  test('ktoś zmienił opis w międzyczasie: nic nie nadpisujemy', async () => {
    expect((await zapytaj(tata, 'PUT', '/api/skany/m1', opis({ zmiana: 999, dodane: [{ id: 'ewa', rect: null }] }))).kod).toBe(409);
    expect(zmiany()).toEqual([]);
    p.gramps.stan.przedZapisem = (s) => { if (s === 'PUT media') Object.assign(p.gramps.stan.listy.media.find((m) => m.handle === 'm1')!, { desc: 'Cudzy opis' }); };
    expect((await zapytaj(tata, 'PUT', '/api/skany/m1', opis({ opis: 'Mój' }))).kod).toBe(409);
    expect((await skan('m1')).opis).toBe('Cudzy opis');
  });
  test('osoba zmieniona w tej samej chwili: próbujemy na świeżym wpisie i nic nie ginie', async () => {
    let raz = true;
    p.gramps.stan.przedZapisem = (s) => { if (s === 'PUT people' && raz) { raz = false; p.gramps.stan.listy.people.find((o) => o.handle === 'ewa')!.primary_name.first_name = 'Ewa Maria'; } };
    expect((await zapytaj(tata, 'PUT', '/api/skany/m1', opis({ dodane: [{ id: 'ewa', rect: null }] }))).kod).toBe(200);
    expect((await drzewo()).osoby.find((o) => o.id === 'ewa')!.imie).toBe('Ewa Maria');
    expect((await skan('m1')).osoby.map((o) => o.id)).toContain('ewa');
  });
  test('przerwane w połowie: ta sama prośba kończy pracę', async () => {
    p.gramps.stan.zepsuj = ['PUT media'];
    const x = opis({ opis: 'Nowy', dodane: [{ id: 'ewa', rect: null }] });
    expect((await zapytaj(tata, 'PUT', '/api/skany/m1', x)).kod).toBe(503);
    expect((await zapytaj(tata, 'PUT', '/api/skany/m1', x)).kod).toBe(200);
    const m = await skan('m1');
    expect(m.opis).toBe('Nowy');
    expect(m.osoby.filter((o) => o.id === 'ewa')).toHaveLength(1);
  });
  test('złe dane nie dochodzą do Grampsa', async () => {
    const zle = [{ data: 'kiedyś' }, { data: 5 }, { opis: 5 }, { opis: 'x'.repeat(501) }, { rodzaj: 'inne' }, { etykiety: 'x' }, { etykiety: ['krzaczek:x'] }, { etykiety: ['x'.repeat(41)] },
      { dodane: [{ id: 'and', rect: [1, 2] }] }, { dodane: [{ id: 'and', rect: [50, 2, 10, 4] }] }, { dodane: [{ id: 'and', rect: [0, 0, 10, 400] }] }, { dodane: [{ id: '../x', rect: null }] }, { usuniete: [5] }, { zmiana: 'x' }];
    for (const x of zle) expect([x, (await zapytaj(tata, 'PUT', '/api/skany/m1', opis(x))).kod]).toEqual([x, 400]);
    expect((await zapytaj(tata, 'PUT', '/api/skany/nie-ma', opis())).kod).toBe(404);
    expect((await zapytaj(tata, 'PUT', '/api/skany/m1', opis({ dodane: [{ id: 'nie-ma', rect: null }] }))).kod).toBe(404);
    expect(zmiany()).toEqual([]);
  });
});

describe('usuwanie i zgłoszenia', () => {
  test('domownik nie usunie niczego żadną drogą', async () => {
    const przed = JSON.stringify(p.gramps.stan.listy);
    for (const s of ['/api/skany/m1', '/api/media/m1', '/api/people/and', '/api/osoby/and', '/api/objects/delete/', '/api/plik/m1/oryginal'])
      for (const m of ['DELETE', 'POST', 'PUT', 'PATCH']) {
        if (s === '/api/skany/m1' && m === 'PUT') continue;
        expect([m, s, [403, 404].includes((await zapytaj(tata, m, s, {})).kod)]).toEqual([m, s, true]);
      }
    expect(JSON.stringify(p.gramps.stan.listy)).toBe(przed);
    expect(zmiany()).toEqual([]);
  });
  test('zgłoszenie: autor i administrator widzą, inny domownik nie', async () => {
    expect((await zapytaj(tata, 'POST', '/api/zgloszenia', { rodzaj: 'skan', cel: 'm1', tresc: 'Nieostre\nTreść: podwójna' })).kod).toBe(201);
    expect((await zapytaj(tata, 'POST', '/api/zgloszenia', { rodzaj: 'osoba', cel: 'zyg', tresc: 'Zły rok ślubu' })).kod).toBe(201);
    const [a, b] = (await zapytaj(jj, 'GET', '/api/zgloszenia')).d as [Zgloszenie, Zgloszenie];
    expect(a).toMatchObject({ rodzaj: 'skan', cel: 'm1', kto: 'tata', tresc: 'Nieostre\nTreść: podwójna' });
    expect(Math.abs(Date.now() - Date.parse(a.kiedy))).toBeLessThan(5000);
    expect(b).toMatchObject({ rodzaj: 'osoba', cel: 'zyg' });
    expect((await zapytaj(tata, 'GET', '/api/zgloszenia')).d).toHaveLength(2);
    p.gramps.stan.konta.mama = { ...p.gramps.stan.konta.tata!, haslo: 'mama-test' };
    const mama = await ciastko('mama', 'mama-test');
    expect((await zapytaj(mama, 'GET', '/api/zgloszenia')).d).toEqual([]);
    expect((await zapytaj(mama, 'DELETE', `/api/zgloszenia/${a.id}`)).kod).toBe(403);
    expect((await zapytaj(tata, 'DELETE', `/api/zgloszenia/${a.id}`)).kod).toBe(200);
    expect((await zapytaj(jj, 'DELETE', `/api/zgloszenia/${b.id}`)).kod).toBe(200);
    expect((await zapytaj(jj, 'GET', '/api/zgloszenia')).d).toEqual([]);
  });
  test('to samo zgłoszenie dwa razy to jedno', async () => {
    for (let i = 0; i < 2; i++) await zapytaj(tata, 'POST', '/api/zgloszenia', { rodzaj: 'skan', cel: 'm1', tresc: '' });
    expect((await zapytaj(jj, 'GET', '/api/zgloszenia')).d).toHaveLength(1);
  });
  test('tą drogą nie da się skasować zwykłej notatki', async () => {
    p.gramps.stan.listy.notes.push({ handle: 'rodzinna', text: { string: 'Wspomnienia babci' }, tag_list: [], change: 1 });
    expect((await zapytaj(jj, 'DELETE', '/api/zgloszenia/rodzinna')).kod).toBe(404);
    expect(p.gramps.stan.listy.notes).toHaveLength(1);
  });
  test('złe zgłoszenia', async () => {
    for (const x of [{ rodzaj: 'inne', cel: 'm1', tresc: 'x' }, { rodzaj: 'osoba', cel: 'zyg', tresc: ' ' }, { rodzaj: 'skan', cel: 'm1', tresc: 'x'.repeat(1001) }, { rodzaj: 'skan', cel: '../m1', tresc: 'x' }, null])
      expect([x, (await zapytaj(tata, 'POST', '/api/zgloszenia', x)).kod]).toEqual([x, 400]);
    expect((await zapytaj(tata, 'POST', '/api/zgloszenia', { rodzaj: 'skan', cel: 'nie-ma', tresc: 'x' })).kod).toBe(404);
  });
  test('administrator usuwa skan razem ze zgłoszeniami o nim', async () => {
    await zapytaj(tata, 'POST', '/api/zgloszenia', { rodzaj: 'skan', cel: 'm1', tresc: 'x' });
    await zapytaj(tata, 'POST', '/api/zgloszenia', { rodzaj: 'skan', cel: 'm2', tresc: 'y' });
    expect((await zapytaj(jj, 'DELETE', '/api/skany/m1')).kod).toBe(200);
    expect(await skan('m1')).toBeUndefined();
    expect(((await zapytaj(jj, 'GET', '/api/zgloszenia')).d as Zgloszenie[]).map((z) => z.cel)).toEqual(['m2']);
    expect((await zapytaj(jj, 'DELETE', '/api/skany/m1')).kod).toBe(404);
  });
});
test('obca strona nie zapisze', async () => {
  const r = await p.pytaj('/api/skany/m1', jj, { method: 'DELETE', headers: { 'Sec-Fetch-Site': 'cross-site' } });
  expect(r.status).toBe(403);
});
test('po zapisie drzewo jest świeże, nawet gdy pobieranie zaczęło się przed nim', async () => {
  p.gramps.stan.wolno = 60;
  const stare = drzewo();
  await new Promise((ok) => setTimeout(ok, 20));
  await zapytaj(tata, 'PUT', '/api/skany/m1', opis({ opis: 'Po zmianie' }));
  await stare;
  expect((await skan('m1')).opis).toBe('Po zmianie');
});

describe('własny folder', () => {
  const zaloz = (c: string, nazwa: unknown) => zapytaj(c, 'POST', '/api/foldery', { nazwa });
  const usun = (c: string, nazwa: string) => zapytaj(c, 'DELETE', `/api/foldery?${new URLSearchParams({ nazwa })}`);
  const foldery = async () => (await drzewo()).foldery;
  const wFolderze = async (e: string) => (await drzewo()).materialy.filter((m) => m.etykiety.includes(e)).map((m) => m.id);

  test('zakłada go domownik, drugi raz nic się nie dubluje', async () => {
    expect(await zaloz(tata, '  Listy   z wojska ')).toEqual({ kod: 201, d: { nazwa: 'Listy z wojska' } });
    expect(await foldery()).toEqual(['Listy z wojska']);
    const ile = zmiany().length;
    expect(await zaloz(jj, 'listy z WOJSKA')).toEqual({ kod: 201, d: { nazwa: 'Listy z wojska' } });
    expect(zmiany()).toHaveLength(ile);
  });
  test('nazwa istniejącej etykiety bierze jej pisownię i skany', async () => {
    expect((await zaloz(tata, 'święta')).d).toEqual({ nazwa: 'Święta' });
    expect(await foldery()).toEqual(['Święta']);
    expect(await wFolderze('Święta')).toEqual(['m2']);
  });
  test('złe nazwy i konto tylko do oglądania niczego nie zapisują', async () => {
    for (const n of ['', '   ', 'x'.repeat(41), 'krzaczek:do-opisania', 'dokument', 7, null]) expect([n, (await zaloz(tata, n)).kod]).toEqual([n, 400]);
    expect((await zaloz(await ciastko('gosc', 'gosc-test'), 'Listy')).kod).toBe(403);
    expect(zmiany()).toEqual([]);
  });
  test('przerwane zakładanie można powtórzyć', async () => {
    p.gramps.stan.zepsuj = ['POST tags'];
    expect((await zaloz(tata, 'Listy')).kod).toBe(503);
    expect((await zaloz(tata, 'Listy')).kod).toBe(201);
    expect(p.gramps.stan.listy.tags.filter((t) => /listy/i.test(t.name)).map((t) => t.name).sort()).toEqual(['Listy', 'krzaczek:folder:Listy']);
  });
  test('skan wysłany do folderu od razu w nim jest i nadal czeka na opis', async () => {
    await zaloz(tata, 'Listy');
    const { d } = await wyslij(tata, JPG, '?folder=Listy');
    expect(await skan(d.id)).toMatchObject({ doOpisania: true, etykiety: ['Listy'] });
  });
  test('skan, który już był w drzewie, trafia do folderu, a opis i reszta zostają', async () => {
    const { d } = await wyslij(tata, JPG);
    const przed = await skan(d.id);
    await zapytaj(tata, 'PUT', `/api/skany/${d.id}`, opis({ zmiana: przed.zmiana }));
    expect((await wyslij(tata, JPG, '?folder=Listy')).d.byl).toBe(true);
    expect(await skan(d.id)).toMatchObject({ opis: 'Ślub Zygmunta i Ireny', doOpisania: false, etykiety: ['Śluby', 'Listy'] });
    const ile = zmiany().length;
    await wyslij(tata, JPG, '?folder=listy');
    expect(zmiany().slice(ile).filter((x) => x.startsWith('PUT'))).toEqual([]);
  });
  test('zła nazwa folderu przy wysyłaniu niczego nie zapisuje', async () => {
    expect((await wyslij(tata, JPG, '?folder=krzaczek:x')).kod).toBe(400);
    expect(zmiany()).toEqual([]);
  });
  test('usuwa tylko administrator, a skany i ich etykiety zostają', async () => {
    await zaloz(tata, 'Święta');
    const r = await usun(tata, 'Święta');
    expect([r.kod, r.d]).toEqual([403, { blad: expect.stringContaining('administrator') }]);
    expect((await usun(jj, 'Święta')).kod).toBe(200);
    expect(await foldery()).toEqual([]);
    expect(await wFolderze('Święta')).toEqual(['m2']);
    expect((await usun(jj, 'Święta')).kod).toBe(404);
  });
  const nazwij = (c: string, nazwa: string, nowa: unknown) => zapytaj(c, 'PUT', `/api/foldery?${new URLSearchParams({ nazwa })}`, { nowa });
  test('zmiana nazwy: skany zostają w środku, a cofnięcie przywraca starą', async () => {
    await zaloz(tata, 'Święta');
    const przed = (await skan('m2')).zmiana;
    expect((await nazwij(tata, 'Święta', 'Wigilie')).kod).toBe(403);
    expect(await nazwij(jj, 'Święta', ' Wigilie  i Wielkanoc ')).toEqual({ kod: 200, d: { nazwa: 'Wigilie i Wielkanoc' } });
    expect(await foldery()).toEqual(['Wigilie i Wielkanoc']);
    expect(await wFolderze('Wigilie i Wielkanoc')).toEqual(['m2']);
    expect(await wFolderze('Święta')).toEqual([]);
    expect((await skan('m2')).zmiana).toBe(przed);
    const [z] = (await zapytaj(jj, 'GET', '/api/zmiany')).d as { id: string; co: string }[];
    expect(z!.co).toBe('Zmieniono nazwę folderu: Święta na Wigilie i Wielkanoc');
    expect((await zapytaj(jj, 'POST', `/api/zmiany/${z!.id}/cofnij`, {})).kod).toBe(200);
    expect([await foldery(), await wFolderze('Święta')]).toEqual([['Święta'], ['m2']]);
  });
  test('zmienia nazwę także folderu, który powstał sam, i samą wielkość liter', async () => {
    const ile = (await wFolderze('Śluby')).length;
    expect((await nazwij(jj, 'Śluby', 'Wesela')).kod).toBe(200);
    expect(await wFolderze('Wesela')).toHaveLength(ile);
    expect(await foldery()).toEqual([]);
    expect((await nazwij(jj, 'Wesela', 'WESELA')).kod).toBe(200);
    expect(await wFolderze('WESELA')).toHaveLength(ile);
  });
  test('zajęta, zła i nieznana nazwa niczego nie zmieniają', async () => {
    const r = await nazwij(jj, 'Śluby', 'święta');
    expect([r.kod, r.d.blad]).toEqual([409, expect.stringContaining('już jest')]);
    for (const n of ['', 'krzaczek:x', 'Dokument', 5]) expect((await nazwij(jj, 'Śluby', n)).kod).toBe(400);
    expect((await nazwij(jj, 'Nie ma takiego', 'Inny')).kod).toBe(404);
    expect((await nazwij(jj, 'krzaczek:do-opisania', 'Inny')).kod).toBe(400);
    expect(zmiany()).toEqual([]);
  });
  test('przerwaną zmianę nazwy można dokończyć tą samą prośbą', async () => {
    await zaloz(jj, 'Święta');
    let pierwszy = true;
    p.gramps.stan.przedZapisem = (x) => { if (x !== 'PUT tags') return; if (!pierwszy) p.gramps.stan.zepsuj = ['PUT tags']; pierwszy = false; };
    expect((await nazwij(jj, 'Święta', 'Wigilie')).kod).toBe(503);
    p.gramps.stan.przedZapisem = null;
    expect((await nazwij(jj, 'Święta', 'Wigilie')).kod).toBe(200);
    expect([await foldery(), await wFolderze('Wigilie')]).toEqual([['Wigilie'], ['m2']]);
  });
  test('założenie i usunięcie da się cofnąć, a folder nie trafia do kosza skanów i osób', async () => {
    const lista = async (q = '') => (await zapytaj(jj, 'GET', `/api/zmiany${q}`)).d as { id: string; co: string }[];
    const cofnij = async () => zapytaj(jj, 'POST', `/api/zmiany/${(await lista())[0]!.id}/cofnij`, {});
    await zaloz(tata, 'Listy');
    expect((await lista())[0]!.co).toBe('Założono folder: Listy');
    expect((await cofnij()).kod).toBe(200);
    expect(await foldery()).toEqual([]);
    await zaloz(jj, 'Listy');
    await usun(jj, 'Listy');
    expect(await lista('?kosz')).toEqual([]);
    expect((await cofnij()).kod).toBe(200);
    expect(await foldery()).toEqual(['Listy']);
  });
});
