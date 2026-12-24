import { createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import { BladGrampsa, type Gramps, type Konto } from './gramps.ts';
import { zbudujDrzewo } from './model.ts';

export type GotoweDrzewo = { json: string; gz: Buffer<ArrayBuffer>; etag: string; pobrano: number };
type Pozycja = { drzewo: GotoweDrzewo; swiezeDo: number };

const MINUTA = 60_000;
const DOBA = 864e5;
/** Tyle odczekuje odświeżanie na życzenie, żeby niecierpliwe stukanie nie męczyło Grampsa. */
const CHWILA = 5000;
const spakuj = promisify(gzip);

/** Ostatnio pobrane drzewo, osobno dla kont, które widzą wpisy prywatne, i osobno dla pozostałych. */
export class Zapas {
  #gramps: Gramps;
  #pozycje = new Map<boolean, Pozycja>();
  #wToku = new Map<boolean, Promise<GotoweDrzewo>>();
  #wydanie = 0;

  constructor(gramps: Gramps) {
    this.#gramps = gramps;
  }

  /** Po zapisie. Pobieranie zaczęte wcześniej mogło go nie objąć, więc też się nie liczy. */
  uniewaznij(): void {
    this.#wydanie++;
    this.#wToku.clear();
    for (const p of this.#pozycje.values()) p.swiezeDo = 0;
  }

  async pobierz(k: Konto, swieze = false): Promise<GotoweDrzewo> {
    const jest = this.#pozycje.get(k.prywatne);
    if (jest && (swieze && jest.swiezeDo ? jest.drzewo.pobrano + CHWILA : jest.swiezeDo) > Date.now()) return jest.drzewo;
    let praca = this.#wToku.get(k.prywatne);
    if (!praca) {
      const moja = this.#zbuduj(k).finally(() => { if (this.#wToku.get(k.prywatne) === moja) this.#wToku.delete(k.prywatne); });
      praca = moja;
      this.#wToku.set(k.prywatne, moja);
    }
    try {
      return await praca;
    } catch (e) {
      const chwilowe = e instanceof BladGrampsa && e.rodzaj === 'niedostepny';
      if (swieze || !chwilowe || !jest || Date.now() - jest.drzewo.pobrano > DOBA) throw e;
      jest.swiezeDo = Date.now() + MINUTA / 2;
      return jest.drzewo;
    }
  }

  async #zbuduj(k: Konto): Promise<GotoweDrzewo> {
    const wydanie = this.#wydanie;
    const { listy, startowa } = await this.#gramps.listy(k.dostep);
    const json = JSON.stringify(zbudujDrzewo(listy, startowa));
    const drzewo = {
      json,
      gz: (await spakuj(json)) as Buffer<ArrayBuffer>,
      etag: `"${createHash('sha256').update(json).digest('base64url').slice(0, 27)}"`,
      pobrano: Date.now(),
    };
    if (wydanie === this.#wydanie) this.#pozycje.set(k.prywatne, { drzewo, swiezeDo: Date.now() + MINUTA });
    return drzewo;
  }
}
