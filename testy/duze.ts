/** Duża zmyślona rodzina ze stałego ziarna: przodkowie, kilka ślubów, nieznani rodzice. */
import { Budowa, maliszewscy } from './zmyslone.ts';

export function duzaRodzina(ile = 400) {
  let z = 11;
  const los = () => (z = (z * 16807) % 2147483647) / 2147483647;
  const z_ = (a: number, b: number) => a + Math.floor(los() * (b - a + 1));
  const b = new Budowa();
  b.l = maliszewscy();
  const IM = ['Jan', 'Karol', 'Leon', 'Adam', 'Feliks'];
  const IK = ['Anna', 'Zofia', 'Halina', 'Julia', 'Teresa'];
  const NA = ['Mazur', 'Wilk', 'Krupa', 'Baran', 'Czajka', 'Urban'];
  const rok = new Map(b.l.people.map((p) => [p.handle, 1950]));
  let n = 0;
  const nowa = (plec: 'm' | 'k', r: number) => {
    const id = `x${n++}`;
    b.os(id, (plec === 'm' ? IM : IK)[z_(0, 4)]!, NA[z_(0, 5)]!, plec, { ur: r, ...(r < 1940 && { zm: r + z_(40, 90) }) });
    rok.set(id, r);
    return id;
  };
  const pelno = () => b.l.people.length >= ile - 6;
  for (let i = 0; i < b.l.people.length && !pelno(); i++) {
    const p = b.l.people[i]!;
    const r = rok.get(p.handle)!;
    if (!p.parent_family_list.length && r > 1780 && los() < 0.6) {
      const dz = [p.handle, ...Array.from({ length: z_(0, 4) }, () => nowa(los() < 0.5 ? 'm' : 'k', r + z_(-6, 6)))];
      b.rodz(`rr${n}`, los() < 0.1 ? null : nowa('m', r - 28), nowa('k', r - 25), dz, { slub: r - 7 });
    }
    if (p.handle.startsWith('x') && p.family_list.length < 3 && r < 1995 && los() < 0.6) {
      const m = p.gender === 1;
      const s = nowa(m ? 'k' : 'm', r + 1);
      const dz = Array.from({ length: z_(0, 5) }, (_, j) => nowa(los() < 0.5 ? 'm' : 'k', r + 24 + 2 * j));
      b.rodz(`rs${n}`, m ? p.handle : s, m ? s : p.handle, dz, { slub: r + 22 + 5 * p.family_list.length });
    }
  }
  return b.l;
}
