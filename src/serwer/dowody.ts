import { naPolski } from '../wspolne/daty.ts';
import { BladGrampsa, type Gramps } from './gramps.ts';
import type { GrampsMediaRef, GrampsZdarzenie } from './model.ts';
import { BladZapisu, jestId, obiekt, zle } from './zapis.ts';

const DOWOD = 'Krzaczek: potwierdza';
const PROB = 3;
const ZMIENIONY = 'Ktoś zmienił ten fakt w tym samym czasie. Otwórz skan jeszcze raz i sprawdź, czy nadal się zgadza.';

export type ZmianaDowodu = { fakt: string; zmiana: number; ma: boolean };

/** Co potwierdzono. Porównanie z dzisiejszym wpisem mówi, czy ktoś go potem nie zmienił, także prosto w Grampsie. */
const tresc = (z: GrampsZdarzenie) => [naPolski(z.date)?.tekst ?? '', z.place, z.description.trim()].join(' | ');
const potwierdzone = (m: GrampsMediaRef) => m.attribute_list?.find((a) => a.type === DOWOD)?.value;

/** Zwykłe zdjęcie przy wydarzeniu, na przykład z importu, dowodem nie jest. */
export const dowodyZdarzenia = (z: GrampsZdarzenie, jestSkan: (id: string) => boolean) =>
  z.media_list.flatMap((m) => { const co = potwierdzone(m); return co !== undefined && jestSkan(m.ref) ? [{ skan: m.ref, aktualny: co === tresc(z) }] : []; });

export function sprawdzZmianyDowodow(x: unknown): ZmianaDowodu[] {
  if (x === undefined) return [];
  if (!Array.isArray(x) || x.length > 100) throw zle();
  return x.map(sprawdzZmianeDowodu);
}
export function sprawdzZmianeDowodu(x: unknown): ZmianaDowodu {
  const { fakt, zmiana, ma } = obiekt(x);
  if (!jestId(fakt) || typeof zmiana !== 'number' || typeof ma !== 'boolean') throw zle();
  return { fakt, zmiana, ma };
}

/** Potwierdzenie ma w Grampsie własny odnośnik do skanu, więc zdjęcie go nie rusza tego, co było tam wcześniej. */
export async function ustawDowod(g: Gramps, dostep: string, skan: string, d: ZmianaDowodu): Promise<void> {
  for (let proba = 1; ; proba++) {
    const { obiekt: z, wersja } = await g.wez<GrampsZdarzenie>(dostep, 'events', d.fakt);
    const nasze = (m: GrampsMediaRef) => m.ref === skan && potwierdzone(m) !== undefined;
    const reszta = z.media_list.filter((m) => !nasze(m));
    if (d.ma) {
      // Najpierw to, bo powtórzona prośba ma przejść, choć wersja wpisu jest już inna.
      if (z.media_list.some((m) => nasze(m) && potwierdzone(m) === tresc(z))) return;
      if (z.change !== d.zmiana) throw new BladZapisu(409, ZMIENIONY);
      const nowy = { _class: 'MediaRef', ref: skan, rect: [], attribute_list: [{ _class: 'Attribute', type: DOWOD, value: tresc(z) }] };
      reszta.push(nowy);
    } else if (reszta.length === z.media_list.length) return;
    try {
      return await g.zmien(dostep, 'events', d.fakt, { ...z, media_list: reszta }, wersja);
    } catch (e) {
      if (!(e instanceof BladGrampsa) || e.rodzaj !== 'zmieniono' || proba >= PROB) throw e;
    }
  }
}
