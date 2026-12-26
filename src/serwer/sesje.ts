import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BladGrampsa, type Gramps, type Konto } from './gramps.ts';

export const DNI_SESJI = 90;
const DZIEN = 864e5;
const ZAPAS_CZASU = 60_000;

type Wpis = { dane: string; uzyto: number };
type Tajne = { login: string; odswiezanie: string };

/** Sesje przeżywają aktualizację aplikacji. W pliku są tylko zaszyfrowane tokeny i skróty identyfikatorów. */
export class Sesje {
  #plik: string;
  #klucz: Buffer;
  #wpisy = new Map<string, Wpis>();
  #konta = new Map<string, Konto>();
  #wToku = new Map<string, Promise<Konto>>();
  #zapis: Promise<void> = Promise.resolve();

  constructor(katalog: string, sekret: string) {
    mkdirSync(katalog, { recursive: true });
    this.#plik = join(katalog, 'sesje.json');
    this.#klucz = scryptSync(sekret, 'krzaczek-sesje', 32);
    try {
      this.#wpisy = new Map(Object.entries(JSON.parse(readFileSync(this.#plik, 'utf8')) as Record<string, Wpis>));
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') console.warn('Plik sesji jest nieczytelny. Wszyscy zalogują się od nowa.');
    }
  }

  async zaloz(d: { login: string; odswiezanie: string; konto: Konto }): Promise<string> {
    const id = randomBytes(32).toString('base64url');
    const k = skrot(id);
    this.#wpisy.set(k, { dane: this.#zaszyfruj({ login: d.login, odswiezanie: d.odswiezanie }), uzyto: Date.now() });
    this.#konta.set(k, d.konto);
    await this.#zapisz();
    return id;
  }

  async konto(id: string, g: Gramps): Promise<{ login: string; konto: Konto } | null> {
    const k = skrot(id);
    const wpis = this.#wpisy.get(k);
    const dane = wpis?.dane;
    const tajne = dane && this.#odszyfruj(dane);
    if (!wpis || !tajne) return null;
    const teraz = Date.now();
    if (teraz - wpis.uzyto > DNI_SESJI * DZIEN) {
      await this.usun(id);
      return null;
    }
    let konto = this.#konta.get(k);
    if (!konto || konto.wygasa - ZAPAS_CZASU < teraz) {
      let praca = this.#wToku.get(k);
      if (!praca) {
        praca = g.odswiez(tajne.odswiezanie).finally(() => this.#wToku.delete(k));
        this.#wToku.set(k, praca);
      }
      // W tym czasie ktoś mógł zmienić hasło, wtedy ta odpowiedź dotyczy starego tokenu.
      const podmieniona = () => this.#wpisy.get(k)?.dane !== dane;
      try {
        konto = await praca;
      } catch (e) {
        if (podmieniona()) return this.konto(id, g);
        if (!(e instanceof BladGrampsa) || e.rodzaj === 'niedostepny') throw e;
        await this.usun(id);
        return null;
      }
      if (podmieniona()) return this.konto(id, g);
      this.#konta.set(k, konto);
    }
    if (teraz - wpis.uzyto > DZIEN) {
      wpis.uzyto = teraz;
      await this.#zapisz();
    }
    return { login: tajne.login, konto };
  }

  /** Po zmianie hasła: ta sesja dostaje nowe tokeny (albo też znika), pozostałe sesje tej osoby znikają. */
  async wymien(id: string, d: { login: string; odswiezanie: string; konto: Konto } | { login: string }): Promise<void> {
    const moja = skrot(id);
    const nowa = 'konto' in d ? d : null;
    for (const [k, w] of this.#wpisy) {
      if (k === moja && nowa) {
        w.dane = this.#zaszyfruj({ login: nowa.login, odswiezanie: nowa.odswiezanie });
        this.#konta.set(k, nowa.konto);
      } else if (k === moja || this.#odszyfruj(w.dane)?.login.toLowerCase() === d.login.toLowerCase()) {
        this.#wpisy.delete(k);
        this.#konta.delete(k);
      }
    }
    await this.#zapisz();
  }

  /** Po zmianie konta przez administratora. Bez `wyloguj` osoba zostaje, ale od razu z nowymi uprawnieniami. */
  async odswiezOsobe(login: string, wyloguj: boolean): Promise<void> {
    for (const [k, w] of this.#wpisy) {
      if (this.#odszyfruj(w.dane)?.login !== login) continue;
      this.#konta.delete(k);
      if (wyloguj) this.#wpisy.delete(k);
    }
    if (wyloguj) await this.#zapisz();
  }

  async usun(id: string): Promise<void> {
    const k = skrot(id);
    this.#konta.delete(k);
    if (this.#wpisy.delete(k)) await this.#zapisz();
  }

  #zapisz(): Promise<void> {
    const granica = Date.now() - DNI_SESJI * DZIEN;
    for (const [k, w] of this.#wpisy) if (w.uzyto < granica) this.#wpisy.delete(k);
    const praca = this.#zapis.catch(() => {}).then(async () => {
      const tymczasowy = `${this.#plik}.nowy`;
      await writeFile(tymczasowy, JSON.stringify(Object.fromEntries(this.#wpisy)), { mode: 0o600 });
      await rename(tymczasowy, this.#plik);
    });
    this.#zapis = praca;
    return praca;
  }

  #zaszyfruj(t: Tajne): string {
    const iv = randomBytes(12);
    const c = createCipheriv('aes-256-gcm', this.#klucz, iv);
    const tresc = Buffer.concat([c.update(JSON.stringify(t), 'utf8'), c.final()]);
    return Buffer.concat([iv, c.getAuthTag(), tresc]).toString('base64');
  }

  #odszyfruj(dane: string): Tajne | null {
    try {
      const b = Buffer.from(dane, 'base64');
      const d = createDecipheriv('aes-256-gcm', this.#klucz, b.subarray(0, 12), { authTagLength: 16 });
      d.setAuthTag(b.subarray(12, 28));
      return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8')) as Tajne;
    } catch {
      return null;
    }
  }
}

const skrot = (id: string) => createHash('sha256').update(id).digest('hex');
