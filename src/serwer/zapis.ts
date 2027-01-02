import { createHash, randomBytes } from 'node:crypto';
import { createWriteStream, openAsBlob } from 'node:fs';
import { mkdtemp, open, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { czytajDate, zapisDaty, type DataGrampsa } from '../wspolne/daty.ts';
import { PLIK_MB } from '../wspolne/pliki.ts';
import { FOLDER, type Propozycja, type Ramka, type Zgloszenie } from '../wspolne/typy.ts';
import { sprawdzZmianyDowodow, ustawDowod, type ZmianaDowodu } from './dowody.ts';
import type { Dziennik, Kto, Opisz } from './dziennik.ts';
import { BladGrampsa, type Gramps } from './gramps.ts';
import type { GrampsMediaRef } from './model.ts';
import { sprawdzPropozycje } from './propozycje.ts';

export const DO_OPISANIA = 'krzaczek:do-opisania';
const ZGLOSZENIE = 'krzaczek:zgloszenie';
const TECHNICZNE = 'krzaczek:';
const PROB_OSOBY = 3;

/** Błąd, który można pokazać osobie wprost. */
export class BladZapisu extends Error {
  kod: 400 | 403 | 404 | 409 | 413 | 415;
  constructor(kod: BladZapisu['kod'], tekst: string) {
    super(tekst);
    this.kod = kod;
  }
}
export const zle = (co = 'Nie rozumiem tej zmiany. Odśwież stronę i spróbuj jeszcze raz.') => new BladZapisu(400, co);
const ZMIENIONE = 'Ktoś zmienił ten opis w tym samym czasie. Otwórz skan jeszcze raz i sprawdź, co się zmieniło.';

type Rekord = { handle: string; change: number; tag_list: string[]; [pole: string]: unknown };
type Tag = { handle: string; name: string };
export type Opis = {
  zmiana: number; opis: string; data: DataGrampsa | null; rodzaj: 'zdjecie' | 'dokument'; etykiety: string[];
  dodane: { id: string; rect: Ramka | null }[]; usuniete: string[]; dowody: ZmianaDowodu[];
};

export const jestId = (x: unknown): x is string => typeof x === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(x);
export const obiekt = (x: unknown) => (x && typeof x === 'object' ? (x as Record<string, unknown>) : {});
export const jednaLinia = (s: string) => s.replace(/\s+/g, ' ').trim();
const taSama = (a: string, b: string) => a.toLocaleLowerCase('pl') === b.toLocaleLowerCase('pl');

export function sprawdzOpis(x: unknown): Opis {
  const d = obiekt(x);
  const { zmiana, opis, data, rodzaj, etykiety, dodane, usuniete } = d;
  if (typeof zmiana !== 'number' || typeof opis !== 'string' || (rodzaj !== 'zdjecie' && rodzaj !== 'dokument')) throw zle();
  if (jednaLinia(opis).length > 500) throw zle('Opis jest za długi. Zmieść się w 500 znakach.');
  if (data !== null && typeof data !== 'string') throw zle();
  const nowa = data === null ? null : data.trim() ? czytajDate(data) : zapisDaty(0);
  if (data !== null && !nowa) throw zle('Nie rozumiem tej daty. Wpisz na przykład „12 maja 1920”, „1920” albo „ok. 1920”.');
  if (!Array.isArray(etykiety) || etykiety.length > 20 || !etykiety.every((e) => typeof e === 'string' && e.length <= 40 && !e.trim().toLowerCase().startsWith(TECHNICZNE))) throw zle('Etykieta może mieć najwyżej 40 znaków.');
  const nazwy = (etykiety as string[]).map(jednaLinia).filter((e) => e && !taSama(e, 'Dokument'));
  if (!Array.isArray(dodane) || !Array.isArray(usuniete) || dodane.length > 100 || !usuniete.every(jestId)) throw zle();
  return {
    zmiana, opis: jednaLinia(opis), data: nowa, rodzaj, usuniete, dowody: sprawdzZmianyDowodow(d.dowody),
    etykiety: nazwy.filter((e, i) => nazwy.findIndex((n) => taSama(n, e)) === i),
    dodane: dodane.map((o) => {
      const { id, rect } = obiekt(o);
      if (!jestId(id) || (rect !== null && !jestRamka(rect))) throw zle();
      return { id, rect: rect as Ramka | null };
    }),
  };
}
/** Nazwa folderu jest też etykietą, więc obowiązują ją te same zasady. */
export function sprawdzFolder(x: unknown): string {
  const n = typeof x === 'string' ? jednaLinia(x) : '';
  if (!n || n.length > 40) throw zle('Nazwa folderu może mieć od 1 do 40 znaków.');
  if (taSama(n, 'Dokument') || n.toLowerCase().startsWith(TECHNICZNE)) throw zle('Tej nazwy używa już sam Krzaczek. Wybierz inną.');
  return n;
}
const jestRamka = (r: unknown): r is Ramka =>
  Array.isArray(r) && r.length === 4 && r.every((n) => Number.isInteger(n) && n >= 0 && n <= 100) && r[0] < r[2] && r[1] < r[3];

export function sprawdzZgloszenie(x: unknown): Pick<Zgloszenie, 'rodzaj' | 'cel' | 'tresc'> {
  const { rodzaj, cel, tresc } = obiekt(x);
  if ((rodzaj !== 'skan' && rodzaj !== 'osoba') || !jestId(cel) || typeof tresc !== 'string') throw zle();
  if (tresc.length > 1000) throw zle('Wiadomość jest za długa. Zmieść się w 1000 znaków.');
  if (rodzaj === 'osoba' && !tresc.trim()) throw zle('Napisz, co trzeba poprawić.');
  return { rodzaj, cel, tresc: tresc.trim() };
}

/** O rodzaju pliku decyduje jego początek, nie nazwa ani to, co mówi przeglądarka. */
function rodzajPliku(b: Buffer): string {
  const t = b.toString('latin1');
  if (!b.length) throw new BladZapisu(415, 'Ten plik jest pusty.');
  if (t.startsWith('\xff\xd8\xff')) return 'image/jpeg';
  if (t.startsWith('\x89PNG\r\n\x1a\n')) return 'image/png';
  if (t.startsWith('RIFF') && t.slice(8, 12) === 'WEBP') return 'image/webp';
  if (t.startsWith('II*\0') || t.startsWith('MM\0*')) return 'image/tiff';
  if (t.startsWith('%PDF-')) return 'application/pdf';
  if (t.slice(4, 8) === 'ftyp' && /^(hei|hev|mif1|msf1)/.test(t.slice(8, 12))) throw new BladZapisu(415, 'Zdjęć HEIC jeszcze nie obsługujemy. Zapisz je jako JPG i wyślij ponownie.');
  throw new BladZapisu(415, 'Tego rodzaju pliku nie da się dodać. Wybierz zdjęcie (JPG, PNG, WEBP, TIFF) albo PDF.');
}

const NAGLOWEK = 'Zgłoszenie z Krzaczka';
const naTekst = (z: Omit<Zgloszenie, 'id'>) => [NAGLOWEK, `Rodzaj: ${z.rodzaj}`, `Cel: ${z.cel}`, `Kto: ${jednaLinia(z.kto)}`, `Kiedy: ${z.kiedy}`, 'Treść:', z.tresc].join('\n');
function zTekstu(id: string, t: string): Zgloszenie | null {
  const m = /^Zgłoszenie z Krzaczka\nRodzaj: (skan|osoba|propozycja)\nCel: ([\w-]+)\nKto: (.*)\nKiedy: (.*)\nTreść:\n?([\s\S]*)$/.exec(t);
  if (!m) return null;
  const z = { id, rodzaj: m[1] as Zgloszenie['rodzaj'], cel: m[2]!, kto: m[3]!, kiedy: m[4]!, tresc: m[5]! };
  if (z.rodzaj !== 'propozycja') return z;
  try {
    // Notatkę da się zmienić w Grampsie, więc sprawdzamy ją tak samo jak przy wysłaniu.
    return { ...z, tresc: '', propozycja: sprawdzPropozycje({ cel: z.cel, propozycja: JSON.parse(z.tresc) }).propozycja };
  } catch {
    return { ...z, rodzaj: 'osoba', tresc: 'Tej propozycji nie da się odczytać.' };
  }
}

/**
 * Jedyne miejsce, które zmienia drzewo. Zmiany idą pojedynczo, każda z wersją wpisu, na którym powstała,
 * a przerwaną pracę można powtórzyć tą samą prośbą bez dubli.
 */
export class Zapis {
  #g: Gramps;
  #dziennik: Dziennik;
  #poZmianie: () => void;
  #kolejka: Promise<unknown> = Promise.resolve();

  constructor(gramps: Gramps, dziennik: Dziennik, poZmianie: () => void) {
    this.#g = gramps;
    this.#dziennik = dziennik;
    this.#poZmianie = poZmianie;
  }

  /** Jedna zmiana naraz, żeby dwie osoby nie założyły dwóch takich samych etykiet ani skanów. Bez `kto` nie trafia do „Ostatnich zmian”. */
  poKolei = <T>(kto: Kto | null, praca: (opisz: Opisz) => Promise<T>): Promise<T> => {
    const moja = this.#kolejka.then(() => (kto ? this.#dziennik.spisz(kto, praca) : praca(() => {}))).finally(this.#poZmianie);
    this.#kolejka = moja.catch(() => {});
    return moja;
  };

  cofnij(kto: Kto, id: string): Promise<string[]> {
    return this.poKolei(kto, (opisz) => this.#dziennik.cofnij(kto, id, opisz));
  }

  async wyslij(kto: Kto, tresc: ReadableStream<Uint8Array> | null, o: { osoba: string; opis: string; folder: string }): Promise<{ id: string; byl: boolean }> {
    const { dostep } = kto;
    const kat = await mkdtemp(join(tmpdir(), 'krzaczek-'));
    const plik = join(kat, randomBytes(8).toString('hex'));
    try {
      const suma = createHash('md5');
      let ile = 0;
      await pipeline(tresc ?? [], new Transform({
        transform(b: Buffer, _k, dalej) {
          ile += b.length;
          suma.update(b);
          dalej(ile > PLIK_MB * 1024 * 1024 ? new BladZapisu(413, `Plik jest za duży. Największy może mieć ${PLIK_MB} MB.`) : null, b);
        },
      }), createWriteStream(plik));
      const uchwyt = await open(plik);
      const poczatek = Buffer.alloc(16);
      const { bytesRead } = await uchwyt.read(poczatek, 0, 16, 0).finally(() => uchwyt.close());
      const mime = rodzajPliku(poczatek.subarray(0, bytesRead));
      const skrot = suma.digest('hex');

      return await this.poKolei(kto, async (opisz) => {
        opisz('Dodano skan');
        if (o.osoba) await this.#g.wez(dostep, 'people', o.osoba);
        const stare = (await this.#g.lista<{ handle: string; checksum: string; desc: string; tag_list: string[] }>(dostep, 'media', 'keys=handle,checksum,desc,tag_list')).find((m) => m.checksum === skrot);
        const id = stare?.handle ?? (await this.#g.wyslijPlik(dostep, await openAsBlob(plik, { type: mime }), mime));
        // Bez opisu i etykiet znaczy: nowy albo przerwany wcześniej w połowie.
        const nowy = !stare || (!stare.desc && !stare.tag_list.length);
        const tagi: string[] = [];
        if (nowy) tagi.push(await this.#tag(dostep, DO_OPISANIA));
        if (o.folder) tagi.push(await this.#tag(dostep, o.folder));
        if (tagi.some((t) => !stare?.tag_list.includes(t))) {
          const { obiekt: m, wersja } = await this.#g.wez<Rekord>(dostep, 'media', id);
          await this.#g.zmien(dostep, 'media', id, { ...m, ...(nowy && { desc: m.desc || jednaLinia(o.opis).slice(0, 500) }), tag_list: [...new Set([...m.tag_list, ...tagi])] }, wersja);
        }
        if (o.osoba) await this.#podpis(dostep, o.osoba, id, null);
        return { id, byl: !nowy };
      });
    } finally {
      await rm(kat, { recursive: true, force: true });
    }
  }

  opisz(kto: Kto, id: string, o: Opis): Promise<void> {
    const { dostep } = kto;
    return this.poKolei(kto, async (opisz) => {
      opisz(`Opisano skan: ${o.opis || 'bez opisu'}`);
      const { obiekt: m, wersja } = await this.#g.wez<Rekord>(dostep, 'media', id);
      if (m.change !== o.zmiana) throw new BladZapisu(409, ZMIENIONE);
      for (const x of o.dodane) await this.#g.wez(dostep, 'people', x.id);
      for (const x of o.dodane) await this.#podpis(dostep, x.id, id, x.rect);
      for (const x of o.usuniete) await this.#podpis(dostep, x, id, 'usun');
      for (const x of o.dowody) await ustawDowod(this.#g, dostep, id, x);

      const tagi = await this.#g.lista<Tag>(dostep, 'tags');
      const techniczne = m.tag_list.filter((t) => { const n = tagi.find((x) => x.handle === t)?.name; return n === undefined || (n.startsWith(TECHNICZNE) && n !== DO_OPISANIA); });
      const chciane: string[] = [];
      for (const e of [...(o.rodzaj === 'dokument' ? ['Dokument'] : []), ...o.etykiety]) chciane.push(await this.#tag(dostep, e));
      // Skan na końcu: dopóki się nie zapisze, tę samą prośbę można powtórzyć.
      try {
        await this.#g.zmien(dostep, 'media', id, { ...m, desc: o.opis, ...(o.data && { date: o.data }), tag_list: [...techniczne, ...chciane] }, wersja);
      } catch (e) {
        if (e instanceof BladGrampsa && e.rodzaj === 'zmieniono') throw new BladZapisu(409, ZMIENIONE);
        throw e;
      }
    });
  }

  usunSkan(kto: Kto, id: string): Promise<void> {
    const { dostep } = kto;
    return this.poKolei(kto, async (opisz) => {
      const { obiekt: m } = await this.#g.wez<Rekord>(dostep, 'media', id);
      opisz(`Usunięto skan: ${m.desc || 'bez opisu'}`);
      await this.#g.usun(dostep, 'media', id);
      for (const z of await this.#zgloszenia(dostep)) if (z.rodzaj === 'skan' && z.cel === id) await this.#g.usun(dostep, 'notes', z.id);
    });
  }

  /** Zwraca nazwę w pisowni, której rodzina już używa. Założenie tego samego folderu drugi raz niczego nie zmienia. */
  zalozFolder(kto: Kto, nazwa: string): Promise<string> {
    return this.poKolei(kto, async (opisz) => {
      const { name } = await this.#etykieta(kto.dostep, nazwa);
      opisz(`Założono folder: ${name}`);
      await this.#tag(kto.dostep, FOLDER + name);
      return name;
    });
  }

  /** Zmienia nazwę samej etykiety, więc skany idą za nią bez ruszania ich wpisów. */
  nazwijFolder(kto: Kto, nazwa: string, nowa: string): Promise<void> {
    return this.poKolei(kto, async (opisz) => {
      opisz(`Zmieniono nazwę folderu: ${nazwa} na ${nowa}`);
      const tagi = await this.#g.lista<Tag>(kto.dostep, 'tags');
      // Etykieta na końcu: dopóki ma starą nazwę, przerwaną zmianę można powtórzyć.
      const pary = [FOLDER, ''].map((p) => ({ cel: p + nowa, tag: tagi.find((t) => taSama(t.name, p + nazwa)), zajety: tagi.find((t) => taSama(t.name, p + nowa)) }));
      if (pary.every((x) => !x.tag)) throw new BladGrampsa('brak');
      if (pary.some((x) => x.tag && x.zajety && x.zajety !== x.tag)) throw new BladZapisu(409, 'Folder albo etykieta o tej nazwie już jest. Wybierz inną nazwę.');
      for (const { cel, tag } of pary) {
        if (!tag || tag.name === cel) continue;
        const { obiekt, wersja } = await this.#g.wez<Tag>(kto.dostep, 'tags', tag.handle);
        await this.#g.zmien(kto.dostep, 'tags', tag.handle, { ...obiekt, name: cel }, wersja);
      }
    });
  }

  /** Znika tylko znacznik folderu. Skany i ich etykiety zostają. */
  usunFolder(kto: Kto, nazwa: string): Promise<void> {
    return this.poKolei(kto, async (opisz) => {
      // Słowo „Usunięto” kieruje do kosza, a tam trafiają tylko skany, osoby i fakty.
      opisz(`Zlikwidowano folder: ${nazwa}`);
      const t = (await this.#g.lista<Tag>(kto.dostep, 'tags')).find((x) => taSama(x.name, FOLDER + nazwa));
      if (!t) throw new BladGrampsa('brak');
      await this.#g.usun(kto.dostep, 'tags', t.handle);
    });
  }

  async zgloszenia(dostep: string, login: string, admin: boolean): Promise<Zgloszenie[]> {
    return (await this.#zgloszenia(dostep)).filter((z) => admin || z.kto === login).sort((a, b) => (a.kiedy < b.kiedy ? -1 : 1));
  }

  zaproponuj(dostep: string, kto: string, cel: string, propozycja: Propozycja): Promise<void> {
    return this.zglos(dostep, kto, { rodzaj: 'propozycja', cel, tresc: JSON.stringify(propozycja) });
  }

  /** Czyja to propozycja. Gdy jej nie ma, ktoś zdążył ją rozpatrzyć albo autor ją wycofał. */
  async autorPropozycji(dostep: string, id: string): Promise<string> {
    const z = (await this.#zgloszenia(dostep)).find((x) => x.id === id && x.propozycja);
    if (!z) throw new BladZapisu(409, 'Tej propozycji już nie ma. Autor ją wycofał albo ktoś ją rozpatrzył.');
    return z.kto;
  }

  zglos(dostep: string, kto: string, z: Pick<Zgloszenie, 'rodzaj' | 'cel' | 'tresc'>): Promise<void> {
    return this.poKolei(null, async () => {
      await this.#g.wez(dostep, z.rodzaj === 'skan' ? 'media' : 'people', z.cel);
      const juz = (await this.#zgloszenia(dostep)).some((x) => x.kto === kto && x.rodzaj === z.rodzaj && x.cel === z.cel && (x.propozycja ? JSON.stringify(x.propozycja) : x.tresc) === z.tresc);
      if (juz) return;
      const string = naTekst({ ...z, kto, kiedy: new Date().toISOString() });
      await this.#g.dodaj(dostep, 'notes', {
        _class: 'Note', private: true, type: NAGLOWEK, tag_list: [await this.#tag(dostep, ZGLOSZENIE)], text: { _class: 'StyledText', string, tags: [] },
      });
    });
  }

  zamknijZgloszenie(dostep: string, id: string, login: string, admin: boolean): Promise<void> {
    return this.poKolei(null, async () => {
      const z = (await this.#zgloszenia(dostep)).find((x) => x.id === id);
      if (!z) throw new BladGrampsa('brak');
      if (!admin && z.kto !== login) throw new BladZapisu(403, 'To zgłoszenie może zamknąć jego autor albo administrator.');
      await this.#g.usun(dostep, 'notes', id);
    });
  }

  async #zgloszenia(dostep: string): Promise<Zgloszenie[]> {
    const regula = encodeURIComponent(JSON.stringify({ rules: [{ name: 'HasTag', values: [ZGLOSZENIE] }] }));
    const n = await this.#g.lista<{ handle: string; text: { string: string } }>(dostep, 'notes', `rules=${regula}`);
    return n.flatMap((x) => zTekstu(x.handle, x.text.string) ?? []);
  }

  async #etykieta(dostep: string, name: string): Promise<Tag> {
    const jest = (await this.#g.lista<Tag>(dostep, 'tags')).find((t) => taSama(t.name, name));
    return jest ?? { name, handle: await this.#g.dodaj(dostep, 'tags', { _class: 'Tag', name, color: '#A33E26', priority: 0 }) };
  }
  #tag = async (dostep: string, nazwa: string) => (await this.#etykieta(dostep, nazwa)).handle;

  /** Podpis osoby na skanie mieszka w Grampsie przy osobie. Gdy ktoś ją właśnie zmienił, bierzemy świeży wpis. */
  async #podpis(dostep: string, osoba: string, skan: string, rect: Ramka | null | 'usun'): Promise<void> {
    for (let proba = 1; ; proba++) {
      const { obiekt: o, wersja } = await this.#g.wez<Rekord & { media_list: GrampsMediaRef[] }>(dostep, 'people', osoba);
      const jest = o.media_list.findIndex((m) => m.ref === skan);
      let lista = o.media_list;
      if (rect === 'usun') {
        if (jest < 0) return;
        lista = lista.filter((m) => m.ref !== skan);
      } else if (jest < 0) lista = [...lista, { _class: 'MediaRef', ref: skan, rect: rect ?? [] } as GrampsMediaRef];
      else if (rect && String(lista[jest]!.rect) !== String(rect)) lista = lista.map((m, i) => (i === jest ? { ...m, rect } : m));
      else return;
      try {
        return await this.#g.zmien(dostep, 'people', osoba, { ...o, media_list: lista }, wersja);
      } catch (e) {
        if (!(e instanceof BladGrampsa) || e.rodzaj !== 'zmieniono' || proba >= PROB_OSOBY) throw e;
      }
    }
  }
}
