import type { Rodzina } from './rodzina.ts';

export const KARTA = { w: 120, h: 132 };
/** Tło, tekst i linia kolejnych związków. */
export const KOLORY_ZWIAZKOW = [
  ['#cdeceb', '#1a5f5f', '#5fb3b0'], ['#ffecc2', '#7c4a05', '#e0aa3e'],
  ['#e6ddfa', '#5b3fa3', '#a48be0'], ['#d9ecd6', '#35633a', '#7db57b'],
] as const;
const OJCIEC = '#9cc3e6';
const MATKA = '#eba9be';
const RODZINA = '#e0bfae';
const PRZYRODNIE = '#d9b5a2';
const KROK = 136;
const DO_PARTNERA = 168;
const POL = KARTA.h / 2;

export type Widok = {
  typ: 'drzewo' | 'klepsydra';
  srodek: string;
  strona: '' | 'm' | 'k';
  rodzenstwoRozwiniete: boolean;
  waski: boolean;
  /** Oddalone drzewo: także pradziadkowie i całe rodzeństwo, swoje i rodziców. */
  szeroki: boolean;
};
export type Uklad = {
  karty: { id: string; x: number; y: number; ukryci: number; strona: '' | 'm' | 'k' }[];
  linie: { d: string; kolor: string; przerywana: boolean }[];
  plakietki: { x: number; y: number; tekst: string; kolor: number }[];
  stos: { x: number; y: number; ile: number } | null;
};

/** Rozkłada otoczenie wybranej osoby. Osoba jest zawsze w (0, 0), każdy występuje najwyżej raz. */
export function ulozDrzewo(r: Rodzina, w: Widok): Uklad {
  const klep = w.typ === 'klepsydra';
  const wiersz = klep ? 176 : 190;
  const karty = new Map<string, { x: number; y: number; strona: '' | 'm' | 'k' }>();
  const u: Uklad = { karty: [], linie: [], plakietki: [], stos: null };
  const kolor = (i: number) => KOLORY_ZWIAZKOW[i % KOLORY_ZWIAZKOW.length]![2];

  const poloz = (id: string, x: number, y: number, strona: '' | 'm' | 'k' = '') => {
    if (karty.has(id)) return false;
    karty.set(id, { x, y, strona });
    return true;
  };
  const kreska = (d: string, kolor: string, przerywana = false) => u.linie.push({ d, kolor, przerywana });
  const linia = (x1: number, y1: number, x2: number, y2: number, kolor: string, przerywana = false) => {
    const m = (y1 + y2) / 2;
    kreska(`M${x1} ${y1}C${x1} ${m} ${x2} ${m} ${x2} ${y2}`, kolor, przerywana);
  };
  const luk = (x: number, doX = 0, y = 0) => kreska(`M${x} ${y - POL}C${x} ${y - 96} ${doX} ${y - 96} ${doX} ${y - POL}`, RODZINA);

  const obok = (kto: ReturnType<Rodzina['rodzenstwo']>, doX: number, y: number, od: number, krok: number, strona: '' | 'm' | 'k' = '') =>
    kto.forEach((x, i) => {
      const gdzie = od + i * krok;
      poloz(x.id, gdzie, y, strona);
      const rodzic = x.przyrodnie && x.wspolny ? karty.get(x.wspolny) : null;
      if (rodzic) linia(gdzie, y - POL, rodzic.x, rodzic.y + POL, PRZYRODNIE, true);
      else luk(gdzie, doX, y);
    });

  poloz(w.srodek, 0, 0);

  /* przodkowie: wybrana strona dostaje pokolenie więcej, druga zostaje na samym rodzicu */
  const rodzice = (id: string) => ([[r.ojciec(id), 'm'], [r.matka(id), 'k']] as const).flatMap(([q, s]) => (q ? [{ q, s }] : []));
  const ile = (s: 'm' | 'k', d: number, pierwsze: boolean) => (pierwsze && klep && w.strona && s !== w.strona ? 0 : d) - 1;
  const szer = (id: string, d: number, pierwsze: boolean): number =>
    d <= 0 ? 1 : rodzice(id).reduce((n, { q, s }) => n + szer(q, ile(s, d, pierwsze), false), 0) || 1;
  const wGore = (id: string, d: number, x: number, y: number, strona: 'm' | 'k' | '', pierwsze: boolean) => {
    if (d <= 0) return;
    let l = x - (szer(id, d, pierwsze) * KROK) / 2;
    for (const { q, s } of rodzice(id)) {
      const n = ile(s, d, pierwsze);
      const szerokosc = szer(q, n, false) * KROK;
      const st = strona || s;
      const nowa = poloz(q, l + szerokosc / 2, y - wiersz, st);
      const cel = karty.get(q)!;
      l += szerokosc;
      if (cel.y < y) linia(x, y - POL, cel.x, cel.y + POL, st === 'm' ? OJCIEC : MATKA);
      if (nowa) wGore(q, n, cel.x, cel.y, st, false);
    }
  };
  wGore(w.srodek, klep ? (w.strona ? 4 : 3) - Number(w.waski) : w.szeroki ? 3 : 2, 0, 0, '', true);

  /* potomkowie */
  const szerDol = (id: string, d: number): number => (d <= 0 ? 1 : Math.max(1, r.dzieci(id).reduce((n, c) => n + szerDol(c, d - 1), 0)));
  const wDol = (id: string, d: number, x: number, y: number) => {
    if (d <= 0) return;
    let l = x - (r.dzieci(id).reduce((n, c) => n + szerDol(c, d - 1), 0) * KROK) / 2;
    const zwiazki = r.partnerzy(id);
    zwiazki.forEach(({ zwiazek }, i) => zwiazek.dzieci.forEach(({ id: c }) => {
      if (karty.has(c)) return;
      const szerokosc = szerDol(c, d - 1) * KROK;
      const cx = l + szerokosc / 2;
      l += szerokosc;
      poloz(c, cx, y + wiersz);
      linia(x, y + POL, cx, y + wiersz - POL, zwiazki.length > 1 ? kolor(i) : RODZINA);
      wDol(c, d - 1, cx, y + wiersz);
    }));
  };

  /* związki osoby na środku */
  const zwiazki = r.partnerzy(w.srodek);
  const wiele = zwiazki.length > 1;
  let lewo = -KROK;
  const srodki = zwiazki.map(({ zwiazek, osoba }, i) => {
    if (!osoba && !wiele) return 0;
    const x = wiele ? (i ? DO_PARTNERA * i : -DO_PARTNERA) : r.osoba(w.srodek).plec === 'k' ? -DO_PARTNERA : DO_PARTNERA;
    const m = x - (Math.sign(x) * DO_PARTNERA) / 2;
    if (x < 0) lewo = x - KROK;
    const jest = osoba ? poloz(osoba, x, 0) : false;
    kreska(`M0 20H${jest ? x : m}`, wiele ? kolor(i) : RODZINA);
    if (wiele) {
      const rok = zwiazek.slub?.data?.r;
      const tekst = !osoba ? 'rodzic nieznany' : `${i + 1}. ${zwiazek.malzenstwo ? 'ślub' : 'związek'}${zwiazek.malzenstwo && rok ? ` ${rok}` : ''}`;
      u.plakietki.push({ x: m, y: 92, tekst, kolor: i % KOLORY_ZWIAZKOW.length });
      kreska(`M${m} 20V80`, kolor(i));
    }
    return m;
  });
  const glebDol = klep ? 2 : 1;
  const nowe = new Set<string>();
  const grupy = zwiazki.map(({ zwiazek }) => zwiazek.dzieci.map((d) => d.id).filter((d) => !karty.has(d) && !nowe.has(d) && nowe.add(d)));
  const szerokosci = grupy.map((g) => g.reduce((n, c) => n + szerDol(c, glebDol - 1), 0) * KROK);
  const przerwa = wiele ? 30 : 0;
  const razem = szerokosci.reduce((a, b) => a + b, 0) + przerwa * (szerokosci.filter(Boolean).length - 1);
  let l = (wiele ? 0 : (srodki[0] ?? 0)) - razem / 2;
  const y1 = wiele ? wiersz + 40 : wiersz;
  // Najpierw wszystkie dzieci, żeby wnuk będący też dzieckiem nie zajął cudzego miejsca.
  const miejsca = grupy.map((g) => g.map((c) => {
    const szerokosc = szerDol(c, glebDol - 1) * KROK;
    const x = l + szerokosc / 2;
    l += szerokosc;
    if (c === g.at(-1)) l += przerwa;
    poloz(c, x, y1);
    return { c, x };
  }));
  miejsca.forEach((g, i) => g.forEach(({ c, x }) => {
    linia(srodki[i]!, wiele ? 106 : 20, x, y1 - POL, wiele ? kolor(i) : RODZINA);
    wDol(c, glebDol - 1, x, y1);
  }));

  /* rodzeństwo: najpierw jako stos, żeby nie rozpychało ekranu */
  if (!klep) {
    const s = r.rodzenstwo(w.srodek).filter((x) => !karty.has(x.id));
    if (s.length > 1 && !w.rodzenstwoRozwiniete && !w.szeroki) {
      u.stos = { x: lewo, y: 0, ile: s.length };
      luk(lewo);
    } else {
      obok(s.reverse(), 0, 0, lewo, -KROK);
    }
    // Rodzeństwo ojca idzie w lewo, matki w prawo, więc nigdy się nie spotkają.
    if (w.szeroki) for (const { q, s: strona } of rodzice(w.srodek)) {
      const k = karty.get(q);
      if (k?.y !== -wiersz) continue;
      const krok = strona === 'm' ? -KROK : KROK;
      obok(r.rodzenstwo(q).filter((x) => !karty.has(x.id)), k.x, k.y, k.x + krok, krok, strona);
    }
  }

  u.karty = [...karty].map(([id, k]) => {
    const bliscy = new Set([...r.rodzice(id), ...r.dzieci(id), ...r.partnerzy(id).flatMap((p) => p.osoba ?? [])]);
    bliscy.delete(id);
    return { id, ...k, ukryci: [...bliscy].filter((b) => !karty.has(b)).length };
  });
  return u;
}
