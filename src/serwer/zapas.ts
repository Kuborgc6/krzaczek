import { createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import { BladGrampsa, type Gramps, type Konto } from './gramps.ts';
import { zbudujDrzewo } from './model.ts';

export type GotoweDrzewo = { json: string; gz: Buffer<ArrayBuffer>; etag: string };
type Pozycja = { drzewo: GotoweDrzewo; pobrano: number; swiezeDo: number };

const MINUTA = 60_000;
const DOBA = 864e5;
const spakuj = promisify(gzip);

/** Ostatnio pobrane drzewo, osobno dla kont, które widzą wpisy prywatne, i osobno dla pozostałych. */
export class Zapas {
  #gramps: Gramps;
  #pozycje = new Map<boolean, Pozycja>();
  #wToku = new Map<boolean, Promise<GotoweDrzewo>>();

  constructor(gramps: Gramps) {
    this.#gramps = gramps;
  }

  async pobierz(k: Konto): Promise<GotoweDrzewo> {
    const jest = this.#pozycje.get(k.prywatne);
    if (jest && jest.swiezeDo > Date.now()) return jest.drzewo;
    let praca = this.#wToku.get(k.prywatne);
    if (!praca) {
      praca = this.#zbuduj(k).finally(() => this.#wToku.delete(k.prywatne));
      this.#wToku.set(k.prywatne, praca);
    }
    try {
      return await praca;
    } catch (e) {
      const chwilowe = e instanceof BladGrampsa && e.rodzaj === 'niedostepny';
      if (!chwilowe || !jest || Date.now() - jest.pobrano > DOBA) throw e;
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
    };
    this.#pozycje.set(k.prywatne, { drzewo, pobrano: Date.now(), swiezeDo: Date.now() + MINUTA });
    return drzewo;
  }
}
