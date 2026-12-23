import type { Rodzina } from './rodzina.ts';

export type Pole = {
  id: string | null;
  pokolenie: number;
  strona: 'm' | 'k';
  d: string;
  napis: { x: number; y: number; obrot: number };
};
export type Wachlarz = { pokolen: number; srodek: number; promien: number; pola: Pole[] };

/** Półkole przodków. Puste pole oznacza, że tej osoby nie ma w drzewie. */
export function ulozWachlarz(r: Rodzina, srodek: string, waski: boolean): Wachlarz {
  const pokolen = Math.max(1, r.glebokosc(srodek));
  const r0 = waski ? 62 : 76;
  const grubosc = waski ? 98 : 100;
  const pola: Pole[] = [];
  const punkt = (p: number, a: number) => `${(p * Math.cos(a)).toFixed(2)} ${(p * Math.sin(a)).toFixed(2)}`;

  const pole = (id: string | null, g: number, i: number, strona: 'm' | 'k') => {
    const ile = 2 ** g;
    const a0 = Math.PI + (Math.PI * i) / ile;
    const a1 = Math.PI + (Math.PI * (i + 1)) / ile;
    const r1 = r0 + (g - 1) * grubosc + 4;
    const r2 = r1 + grubosc - 4;
    const am = (a0 + a1) / 2;
    const stopnie = (am * 180) / Math.PI;
    const rm = (r1 + r2) / 2;
    pola.push({
      id, pokolenie: g, strona,
      d: `M${punkt(r1, a0)}L${punkt(r2, a0)}A${r2} ${r2} 0 0 1 ${punkt(r2, a1)}L${punkt(r1, a1)}A${r1} ${r1} 0 0 0 ${punkt(r1, a0)}Z`,
      napis: { x: rm * Math.cos(am), y: rm * Math.sin(am), obrot: g > 3 ? (stopnie < 270 ? stopnie + 180 : stopnie) : stopnie + 90 },
    });
    if (g < pokolen) {
      pole(id && r.ojciec(id), g + 1, i * 2, strona);
      pole(id && r.matka(id), g + 1, i * 2 + 1, strona);
    }
  };
  pole(r.ojciec(srodek), 1, 0, 'm');
  pole(r.matka(srodek), 1, 1, 'k');
  return { pokolen, srodek: r0, promien: r0 + pokolen * grubosc, pola };
}
