import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Zmiana } from '../wspolne/typy.ts';
import { BladGrampsa, type Gramps, type Transakcja, type Wpis, type Zbior } from './gramps.ts';
import { BladZapisu } from './zapis.ts';

export type Kto = { dostep: string; login: string };
/** Nazywa czynność. Drugi argument mówi, którą zmianę ta czynność cofa. */
export type Opisz = (co: string, cofa?: string) => void;
type Pozycja = { id: string; kto: string; kiedy: string; co: string; cofa: string; transakcje: { id: number; timestamp: number }[] };

const ILE = 300;
const NAJPIERW = 'Późniejsza zmiana dotyczy tych samych wpisów. Najpierw cofnij późniejsze, od najnowszej.';
const TYPY = ['add', 'update', 'delete'] as const;
/** Te pola wskazują inne wpisy. Przywracany wpis nie może wskazywać czegoś, czego już nie ma. */
const ODNOSNIKI: Record<string, Zbior> = {
  media_list: 'media', event_ref_list: 'events', child_ref_list: 'people', person_ref_list: 'people', father_handle: 'people', mother_handle: 'people',
  family_list: 'families', parent_family_list: 'families', place: 'places', tag_list: 'tags', note_list: 'notes', citation_list: 'citations',
};
const ZBIORY: Record<string, Zbior> = { Person: 'people', Family: 'families', Event: 'events', Place: 'places', Media: 'media', Tag: 'tags', Note: 'notes' };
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

  lista(): Zmiana[] {
    return this.#pozycje.map(({ id, kto, kiedy, co }) => ({ id, kto, kiedy, co, cofnieta: this.#cofnieta(id) })).reverse();
  }

  /** Wykonuje czynność i zapisuje, co po sobie zostawiła, także gdy przerwała się w połowie. Wywołania muszą iść po kolei. */
  async spisz<T>(kto: Kto, praca: (opisz: Opisz) => Promise<T>): Promise<T> {
    // Bez historii nie dałoby się tego cofnąć, więc w razie kłopotu nie zaczynamy.
    const przed = await this.#g.ostatniaTransakcja(kto.dostep);
    let [co, cofa, udane] = ['Zmiana w drzewie', '', false];
    try {
      const wynik = await praca((c, x = '') => { co = c; cofa = x; });
      udane = true;
      return wynik;
    } finally {
      await this.#dopisz(kto, przed, udane ? co : `${co} (przerwane)`, cofa)
        .catch((e: Error) => console.error('Nie udało się dopisać zmiany do dziennika:', e.message));
    }
  }

  async cofnij(kto: Kto, id: string, opisz: Opisz): Promise<void> {
    const p = this.#pozycje.find((x) => x.id === id);
    if (!p) throw new BladGrampsa('brak');
    if (this.#cofnieta(id)) throw new BladZapisu(409, 'Ta zmiana jest już cofnięta.');
    const pierwotna = p.cofa && this.#pozycje.find((x) => x.id === p.cofa);
    opisz(pierwotna ? `Przywrócono: ${bezPrzedrostka(pierwotna.co)}` : `Cofnięto: ${bezPrzedrostka(p.co)}`, id);

    const transakcje = await Promise.all(p.transakcje.map((t) => this.#g.transakcja(kto.dostep, t.id).catch((e) => {
      if (e instanceof BladGrampsa && e.rodzaj === 'brak') return null;
      throw e;
    })));
    // Po odtworzeniu bazy z kopii ten sam numer może oznaczać zupełnie inną zmianę.
    if (transakcje.some((t, i) => !t || !zgodna(t, p, i))) throw new BladZapisu(409, 'Tej zmiany nie ma już w historii Grampsa, więc nie da się jej cofnąć.');
    const wpisy = (transakcje as Transakcja[]).flatMap((t) => t.changes).filter((z) => z.obj_class in ZBIORY)
      .map((z): Wpis => ({ type: TYPY[z.trans_type], _class: z.obj_class, handle: z.obj_handle, old: z.old_data ?? null, new: z.new_data ?? null }))
      // Nowe miejsce albo etykieta zostaje, bo mogły już posłużyć innym wpisom.
      .filter((w) => !(w.type === 'add' && (w._class === 'Place' || w._class === 'Tag')));
    await this.#pilnujPowiazan(kto.dostep, wpisy);
    try {
      await this.#g.odwroc(kto.dostep, wpisy, 'Krzaczek: cofnięcie zmiany');
    } catch (e) {
      if (e instanceof BladGrampsa && e.rodzaj === 'zmieniono') throw new BladZapisu(409, NAJPIERW);
      throw e;
    }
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

  #cofnieta(id: string): boolean {
    return this.#pozycje.some((x) => x.cofa === id && !this.#cofnieta(x.id));
  }

  async #dopisz(kto: Kto, przed: number, co: string, cofa: string): Promise<void> {
    const nowe = await this.#g.transakcjePo(kto.dostep, przed).catch(() => this.#g.transakcjePo(kto.dostep, przed));
    const moje = nowe.filter((t) => taSama(t.connection.user?.name ?? '', kto.login) && t.changes.some((z) => z.obj_class in ZBIORY));
    if (!moje.length) return;
    this.#pozycje.push({
      id: randomBytes(9).toString('base64url'), kto: kto.login, kiedy: new Date().toISOString(), co, cofa,
      transakcje: moje.map(({ id, timestamp }) => ({ id, timestamp })),
    });
    this.#pozycje = this.#pozycje.slice(-ILE);
    const tymczasowy = `${this.#plik}.nowy`;
    await writeFile(tymczasowy, JSON.stringify(this.#pozycje), { mode: 0o600 });
    await rename(tymczasowy, this.#plik);
  }
}

const bezPrzedrostka = (co: string) => co.replace(/^(Cofnięto|Przywrócono): /, '');
const zgodna = (t: Transakcja, p: Pozycja, i: number) => Math.abs(t.timestamp - p.transakcje[i]!.timestamp) < 0.001 && taSama(t.connection.user?.name ?? '', p.kto);
