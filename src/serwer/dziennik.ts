import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { FOLDER, type Zmiana } from '../wspolne/typy.ts';
import { BladGrampsa, ZBIORY, type Gramps, type Transakcja, type Wpis, type Zbior } from './gramps.ts';
import { przywrocenie } from './kosz.ts';
import { BladZapisu } from './zapis.ts';

/** `propozycja` to autor przyjmowanej propozycji. `zmiana` to numer dopisany po udanej czynności, na nim opiera się pasek „Cofnij”. */
export type Kto = { dostep: string; login: string; zmiana?: string; propozycja?: string };
/** Nazywa czynność. Drugi argument mówi, którą zmianę ta czynność cofa. */
export type Opisz = (co: string, cofa?: string) => void;
type Pozycja = { id: string; kto: string; kiedy: string; co: string; cofa: string; transakcje: { id: number; timestamp: number }[] };

const NAJPIERW = 'Późniejsza zmiana dotyczy tych samych wpisów. Najpierw cofnij późniejsze, od najnowszej.';
const TYPY = ['add', 'update', 'delete'] as const;
/** Te pola wskazują inne wpisy. Przywracany wpis nie może wskazywać czegoś, czego już nie ma. */
const ODNOSNIKI: Record<string, Zbior> = {
  media_list: 'media', event_ref_list: 'events', child_ref_list: 'people', person_ref_list: 'people', father_handle: 'people', mother_handle: 'people',
  family_list: 'families', parent_family_list: 'families', place: 'places', tag_list: 'tags', note_list: 'notes', citation_list: 'citations',
};
const taSama = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const odnosniki = (o: Record<string, unknown> | null) => Object.entries(ODNOSNIKI).flatMap(([pole, zbior]) =>
  [o?.[pole] ?? []].flat().map((x) => (typeof x === 'string' ? x : (x as { ref: string }).ref)).filter(Boolean).map((id) => `${zbior}/${id}`));

/**
 * Pamięta, które wpisy historii Grampsa składają się na jedną czynność w Krzaczku.
 * Same dane sprzed zmiany i po niej trzyma Gramps, tutaj są tylko ich numery.
 */
export class Dziennik {
  #g: Gramps;
  #plik: string;
  #pozycje: Pozycja[] = [];

  constructor(gramps: Gramps, katalog: string) {
    this.#g = gramps;
    mkdirSync(katalog, { recursive: true });
    this.#plik = join(katalog, 'zmiany.json');
    try {
      this.#pozycje = JSON.parse(readFileSync(this.#plik, 'utf8')) as Pozycja[];
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') console.warn('Dziennik zmian jest nieczytelny. Zaczynam nowy.');
    }
  }

  /** Od najnowszej. */
  lista(ile: number): Zmiana[] {
    const cofniete = this.#cofniete();
    return this.#pozycje.slice(-ile).map((p) => doPokazania(p, cofniete)).reverse();
  }

  /** Usunięte, których nikt jeszcze nie przywrócił. */
  kosz(): Zmiana[] {
    const cofniete = this.#cofniete();
    // Ponowne usunięcie po przywróceniu wskazuje wpis, który i tak wraca na listę.
    return this.#pozycje.filter((p) => p.co.startsWith(USUNIETO) && !cofniete.has(p.id)).map((p) => doPokazania(p, cofniete)).reverse();
  }

  /** Wykonuje czynność i zapisuje, co po sobie zostawiła, także gdy przerwała się w połowie. Wywołania muszą iść po kolei. */
  async spisz<T>(kto: Kto, praca: (opisz: Opisz) => Promise<T>): Promise<T> {
    // Bez historii nie dałoby się tego cofnąć, więc w razie kłopotu nie zaczynamy.
    const przed = await this.#g.ostatniaTransakcja(kto.dostep);
    const czyja = kto.propozycja ? ` (propozycja: ${kto.propozycja})` : '';
    let [co, cofa, udane] = ['Zmiana w drzewie', '', false];
    try {
      const wynik = await praca((c, x = '') => { co = c; cofa = x; });
      udane = true;
      return wynik;
    } finally {
      await this.#dopisz(kto, przed, `${co}${czyja}${udane ? '' : ' (przerwane)'}`, cofa)
        .catch((e: Error) => console.error('Nie udało się dopisać zmiany do dziennika:', e.message));
    }
  }

  /** Zwraca uwagi, czego nie udało się połączyć. */
  async cofnij(kto: Kto, id: string, opisz: Opisz): Promise<string[]> {
    const p = this.#pozycje.find((x) => x.id === id);
    if (!p) throw new BladGrampsa('brak');
    if (this.#cofniete().has(id)) throw new BladZapisu(409, 'Ta zmiana jest już cofnięta.');
    const pierwotna = p.cofa && this.#pozycje.find((x) => x.id === p.cofa);
    opisz(pierwotna ? `Przywrócono: ${bezPrzedrostka(pierwotna.co)}` : `Cofnięto: ${bezPrzedrostka(p.co)}`, id);

    const transakcje = await Promise.all(p.transakcje.map((t) => this.#g.transakcja(kto.dostep, t.id).catch((e) => {
      if (e instanceof BladGrampsa && e.rodzaj === 'brak') return null;
      throw e;
    })));
    // Po odtworzeniu bazy z kopii ten sam numer może oznaczać zupełnie inną zmianę.
    if (transakcje.some((t, i) => !t || !zgodna(t, p, i))) throw new BladZapisu(409, 'Tej zmiany nie ma już w historii Grampsa, więc nie da się jej cofnąć.');
    const zmiany = (transakcje as Transakcja[]).flatMap((t) => t.changes).filter((z) => z.obj_class in ZBIORY)
      .map((z): Wpis => ({ type: TYPY[z.trans_type], _class: z.obj_class, handle: z.obj_handle, old: z.old_data ?? null, new: z.new_data ?? null }));
    const kosz = bezPrzedrostka((pierwotna || p).co).startsWith(USUNIETO) && !p.co.startsWith('Cofnięto: ');
    // Nowe miejsce albo etykieta zostaje, bo mogły już posłużyć innym wpisom. Znacznik folderu nie służy niczemu więcej.
    const { wpisy, uwagi } = kosz ? await przywrocenie(this.#g, kto.dostep, zmiany)
      : { wpisy: zmiany.filter((w) => !(w.type === 'add' && (w._class === 'Place' || (w._class === 'Tag' && !String(w.new?.name).startsWith(FOLDER))))), uwagi: [] };
    if (!kosz) await this.#pilnujPowiazan(kto.dostep, wpisy);
    try {
      await this.#g.odwroc(kto.dostep, wpisy, 'Krzaczek: cofnięcie zmiany');
    } catch (e) {
      if (e instanceof BladGrampsa && e.rodzaj === 'zmieniono') throw new BladZapisu(409, kosz ? 'Ktoś zmienił drzewo w tym samym czasie. Spróbuj jeszcze raz.' : NAJPIERW);
      throw e;
    }
    return uwagi;
  }

  /** Gramps przy cofaniu nie pilnuje odnośników, więc sprawdzamy je sami, zanim cokolwiek się zmieni. */
  async #pilnujPowiazan(dostep: string, wpisy: Wpis[]): Promise<void> {
    const ruszane = new Set(wpisy.map((w) => w.handle));
    const wraca = new Set(wpisy.filter((w) => w.type === 'delete').map((w) => `${ZBIORY[w._class]}/${w.handle}`));
    const potrzebne = new Set(wpisy.flatMap((w) => {
      if (w.type === 'add') return [];
      const obecne = new Set(w.type === 'update' ? odnosniki(w.new) : []);
      return odnosniki(w.old).filter((x) => !obecne.has(x) && !wraca.has(x));
    }));
    const jest = async (x: string) => {
      const [zbior, id] = x.split('/') as [Zbior, string];
      await this.#g.wez(dostep, zbior, id);
    };
    const wolny = async (w: Wpis) => {
      const { obiekt } = await this.#g.wez<{ backlinks?: Record<string, string[]> }>(dostep, ZBIORY[w._class]!, w.handle, 'backlinks=1');
      if (Object.values(obiekt.backlinks ?? {}).flat().some((h) => !ruszane.has(h))) throw new BladZapisu(409, NAJPIERW);
    };
    try {
      await Promise.all([...[...potrzebne].map(jest), ...wpisy.filter((w) => w.type === 'add').map(wolny)]);
    } catch (e) {
      if (e instanceof BladGrampsa && e.rodzaj === 'brak') throw new BladZapisu(409, NAJPIERW);
      throw e;
    }
  }

  /** Cofnięcie jest zawsze nowsze od tego, co cofa, więc wystarczy jedno przejście od końca. */
  #cofniete(): Set<string> {
    const w = new Set<string>();
    for (const p of this.#pozycje.toReversed()) if (p.cofa && !w.has(p.id)) w.add(p.cofa);
    return w;
  }

  async #dopisz(kto: Kto, przed: number, co: string, cofa: string): Promise<void> {
    const nowe = await this.#g.transakcjePo(kto.dostep, przed).catch(() => this.#g.transakcjePo(kto.dostep, przed));
    const moje = nowe.filter((t) => taSama(t.connection.user?.name ?? '', kto.login) && t.changes.some((z) => z.obj_class in ZBIORY));
    if (!moje.length) return;
    this.#pozycje.push({
      id: randomBytes(9).toString('base64url'), kto: kto.login, kiedy: new Date().toISOString(), co, cofa,
      transakcje: moje.map(({ id, timestamp }) => ({ id, timestamp })),
    });
    kto.zmiana = this.#pozycje.at(-1)!.id;
    const tymczasowy = `${this.#plik}.nowy`;
    await writeFile(tymczasowy, JSON.stringify(this.#pozycje), { mode: 0o600 });
    await rename(tymczasowy, this.#plik);
  }
}

const USUNIETO = 'Usunięto ';
const doPokazania = ({ id, kto, kiedy, co }: Pozycja, cofniete: Set<string>): Zmiana => ({ id, kto, kiedy, co, cofnieta: cofniete.has(id) });
const bezPrzedrostka = (co: string) => co.replace(/^(Cofnięto|Przywrócono): /, '');
const zgodna = (t: Transakcja, p: Pozycja, i: number) => Math.abs(t.timestamp - p.transakcje[i]!.timestamp) < 0.001 && taSama(t.connection.user?.name ?? '', p.kto);
