import { plain } from '../wspolne/tekst.ts';
import type { Drzewo, Material, Osoba, Zwiazek } from '../wspolne/typy.ts';

export const NAJWIECEJ_POKOLEN = 5;

export const nazwa = (o: Osoba) => [o.imie, o.nazwisko].filter(Boolean).join(' ');
export const dopisek = (o: Osoba) => (o.panienskie ? `z domu ${o.panienskie}` : '');
export const lata = (o: Osoba) => {
  const ur = o.ur?.data?.rok;
  const zm = o.zm?.data?.rok;
  if (o.zm || o.nieZyje) return ur || zm ? `${ur || '?'}–${zm || '?'}` : 'data nieznana';
  return ur ? `ur. ${ur}` : 'data nieznana';
};

/** Kalinowska i Kalinowski to dla wyszukiwarki to samo nazwisko. */
export const rdzen = (s: string) => ` ${plain(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()}`.replace(/(sk|ck|dzk)a(?= |$)/g, '$1i');
export const slowa = (q: string) => rdzen(q).split(' ').filter(Boolean);
/** Szuka od początku słowa, żeby „Lis” nie znajdowało Maliszewskich. */
export const pasuje = (tekst: string, t: string[]) => t.every((s) => tekst.includes(` ${s}`));

type Bliski = { id: string; przyrodnie: boolean; wspolny: string | null };

/** Pytania o pokrewieństwo na gotowym drzewie. Nic tu nie zakłada, że dane są bez pętli. */
export class Rodzina {
  readonly drzewo: Drzewo;
  #osoby: Map<string, Osoba>;
  #zwiazki: Map<string, Zwiazek>;
  #indeks: { o: Osoba; wlasne: string; wszystko: string }[];

  constructor(d: Drzewo) {
    this.drzewo = d;
    this.#osoby = new Map(d.osoby.map((o) => [o.id, o]));
    this.#zwiazki = new Map(d.zwiazki.map((z) => [z.id, z]));
    this.#indeks = d.osoby.map((o) => {
      const wlasne = rdzen([o.imie, o.nazwisko, o.panienskie, ...o.inne].join(' '));
      const fakty = [o.ur, o.zm].flatMap((f) => (f ? [f.data?.tekst ?? '', f.miejsce] : []));
      return { o, wlasne, wszystko: `${wlasne}${rdzen([...this.nazwiskaMezow(o.id), ...fakty].join(' '))}` };
    });
  }

  jest(id: string | null | undefined): id is string { return !!id && this.#osoby.has(id); }
  wszyscy(): Osoba[] { return this.drzewo.osoby; }
  osoba(id: string): Osoba {
    const o = this.#osoby.get(id);
    if (!o) throw new Error('Nie ma takiej osoby');
    return o;
  }

  #dom(id: string) { return this.#zwiazki.get(this.osoba(id).rodzice ?? ''); }
  ojciec(id: string) { return this.#dom(id)?.a ?? null; }
  matka(id: string) { return this.#dom(id)?.b ?? null; }
  rodzice(id: string): string[] { return [this.ojciec(id), this.matka(id)].filter((x) => x !== null); }

  partnerzy(id: string): { zwiazek: Zwiazek; osoba: string | null }[] {
    return this.osoba(id).zwiazki.map((z) => {
      const zwiazek = this.#zwiazki.get(z)!;
      return { zwiazek, osoba: zwiazek.a === id ? zwiazek.b : zwiazek.a };
    });
  }
  dzieci(id: string): string[] {
    return [...new Set(this.partnerzy(id).flatMap((p) => p.zwiazek.dzieci.map((d) => d.id)))];
  }
  /** Tylko do szukania, więc wystarczy, że Gramps nie zaprzecza małżeństwu. */
  nazwiskaMezow(id: string): string[] {
    if (this.osoba(id).plec !== 'k') return [];
    return this.partnerzy(id).flatMap((p) => (!p.zwiazek.bezSlubu && p.osoba ? this.osoba(p.osoba).nazwisko : []));
  }
  /** „z domu …”, a gdy Gramps nie zna nazwiska po mężu, „żona: …”. Męża z `widoczni` już widać obok, więc go nie powtarza. */
  dopisek(id: string, widoczni: string[] = []): string {
    const o = this.osoba(id);
    if (o.panienskie || o.plec !== 'k') return dopisek(o);
    const maz = this.partnerzy(id).filter((p) => p.zwiazek.malzenstwo && !p.zwiazek.koniec && p.osoba).at(-1)?.osoba;
    return maz && !widoczni.includes(maz) ? `żona: ${nazwa(this.osoba(maz))}` : '';
  }

  rodzenstwo(id: string): Bliski[] {
    const dom = this.#dom(id);
    if (!dom) return [];
    const s = new Map<string, Bliski>();
    const dodaj = (z: Zwiazek, wspolny: string | null) => {
      for (const d of z.dzieci) if (d.id !== id && !s.has(d.id)) s.set(d.id, { id: d.id, przyrodnie: z !== dom, wspolny });
    };
    dodaj(dom, dom.a ?? dom.b);
    for (const r of this.rodzice(id)) for (const p of this.partnerzy(r)) dodaj(p.zwiazek, r);
    const rok = (x: Bliski) => this.osoba(x.id).ur?.data?.kolejnosc || Infinity;
    return [...s.values()].sort((a, b) => (rok(a) === rok(b) ? 0 : rok(a) - rok(b)));
  }

  /** Ile pokoleń przodków znamy, najwyżej pięć. Limit chroni też przed pętlą w danych. */
  glebokosc(id: string, zostalo = NAJWIECEJ_POKOLEN): number {
    if (!zostalo) return 0;
    const r = this.rodzice(id);
    return r.length ? 1 + Math.max(...r.map((x) => this.glebokosc(x, zostalo - 1))) : 0;
  }

  szukaj(q: string, ile = 30): Osoba[] {
    const t = slowa(q);
    if (!t.length) return [];
    const traf = this.#indeks.filter((x) => pasuje(x.wszystko, t));
    const waga = (x: (typeof traf)[number]) => (pasuje(x.wlasne, t) ? 0 : 1);
    return traf.sort((a, b) => waga(a) - waga(b)).slice(0, ile).map((x) => x.o);
  }
  /** Wszystkie nazwiska osoby, do szukania w dokumentach. */
  tekst(id: string): string {
    const o = this.osoba(id);
    return rdzen([nazwa(o), o.panienskie, ...o.inne, ...this.nazwiskaMezow(id)].join(' '));
  }
  skany(id: string): Material[] { return this.drzewo.materialy.filter((m) => m.osoby.some((o) => o.id === id)); }
}
