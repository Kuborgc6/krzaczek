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

  constructor(gramps: Gramps) {
    this.#gramps = gramps;
  }

  async pobierz(k: Konto, swieze = false): Promise<GotoweDrzewo> {
    const jest = this.#pozycje.get(k.prywatne);
    if (jest && (swieze ? jest.drzewo.pobrano + CHWILA : jest.swiezeDo) > Date.now()) return jest.drzewo;
    let praca = this.#wToku.get(k.prywatne);
    if (!praca) {
      praca = this.#zbuduj(k).finally(() => this.#wToku.delete(k.prywatne));
      this.#wToku.set(k.prywatne, praca);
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
    const { listy, startowa } = await this.#gramps.listy(k.dostep);
    const json = JSON.stringify(zbudujDrzewo(listy, startowa));
    const drzewo = {
      json,
      gz: (await spakuj(json)) as Buffer<ArrayBuffer>,
      etag: `"${createHash('sha256').update(json).digest('base64url').slice(0, 27)}"`,
      pobrano: Date.now(),
    };
    this.#pozycje.set(k.prywatne, { drzewo, swiezeDo: Date.now() + MINUTA });
    return drzewo;
  }
}
