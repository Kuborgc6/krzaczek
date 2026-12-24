import { JEDEN_RAZ } from '../wspolne/fakty.ts';
import { BladGrampsa, type Gramps, type Wpis, type Zbior } from './gramps.ts';
import { pelnaNazwa, type GrampsOsoba, type GrampsRodzina, type GrampsZdarzenie } from './model.ts';
import { petla } from './osoby.ts';
import { BladZapisu } from './zapis.ts';

type Odnosnik = { ref: string };
/** Wpis w surowej postaci z historii Grampsa. */
type Surowy = Record<string, unknown> & { handle: string };
type Slad = { klasa: string; id: string; przed: Surowy | null; po: Surowy | null; teraz: Surowy | null };
const LISTY = { event_ref_list: 'events', media_list: 'media', person_ref_list: 'people' } as const;
const KLUCZE = { tag_list: 'tags', note_list: 'notes', citation_list: 'citations' } as const;
const NUMERY = ['birth_ref_index', 'death_ref_index'];
/** W historii Gramps zapisuje rodzaj zdarzenia numerem. */
const TYP_Z_NUMERU: Record<number, string> = { 1: 'Marriage', 7: 'Divorce', 12: 'Birth', 13: 'Death' };
const odn = (o: Surowy | null, pole: string) => (o?.[pole] ?? []) as Odnosnik[];
const klucze = (o: Surowy | null, pole: string) => (o?.[pole] ?? []) as string[];
const wskazany = (o: Surowy | null, pole: string) => odn(o, 'event_ref_list')[(o?.[pole] ?? -1) as number]?.ref;
/** Wstawia brakujące tam, gdzie były, a dopisane w międzyczasie zostawia na końcu. */
function dolacz<T>(teraz: T[], dawne: T[], wraca: (x: T) => boolean, klucz: (x: T) => string): T[] {
  const w = [...teraz];
  dawne.forEach((x, i) => { if (wraca(x) && !w.some((y) => klucz(y) === klucz(x))) w.splice(Math.min(i, w.length), 0, x); });
  return w;
}
const zRef = (x: Odnosnik) => x.ref;

/**
 * Układa przywrócenie usuniętych rzeczy na dzisiejszym drzewie. Usunięte wracają,
 * do pozostałych dopisujemy tylko utracone powiązania, a zajętych miejsc nie ruszamy.
 * Wynik ma postać wpisów do odwrócenia: `old` to stan docelowy, `new` obecny.
 */
export async function przywrocenie(g: Gramps, dostep: string, zmiany: Wpis[]): Promise<{ wpisy: Wpis[]; uwagi: string[] }> {
  const slady = new Map<string, Slad>();
  for (const z of zmiany) {
    const s = slady.get(z.handle);
    const [przed, po] = [z.type === 'add' ? null : z.old, z.type === 'delete' ? null : z.new] as (Surowy | null)[];
    if (s) s.po = po!;
    else slady.set(z.handle, { klasa: z._class, id: z.handle, przed: przed!, po: po!, teraz: null });
  }
  await Promise.all([...slady.values()].map(async (s) => { s.teraz = (await g.surowy(dostep, s.klasa, s.id)) as Surowy | null; }));
  const cel = new Map<string, Surowy>();
  const wracajace = [...slady.values()].filter((s) => s.przed && !s.po && !s.teraz);
  const obecne = [...slady.values()].filter((s) => s.teraz);
  for (const s of obecne) cel.set(s.id, structuredClone(s.teraz!));

  const znane = new Map<string, Promise<boolean>>();
  const jest = (zbior: Zbior, id: string): Promise<boolean> => {
    if (cel.has(id)) return Promise.resolve(true);
    // Skoro nie ma go w `cel`, a był w tej zmianie, to dzisiaj nie istnieje.
    if (slady.has(id)) return Promise.resolve(false);
    if (!znane.has(id)) znane.set(id, g.wez(dostep, zbior, id).then(() => true, (e) => { if (e instanceof BladGrampsa && e.rodzaj === 'brak') return false; throw e; }));
    return znane.get(id)!;
  };
  const uwagi: string[] = [];
  const imie = (id: string) => {
    const s = slady.get(id);
    const o = (cel.get(id) ?? s?.przed) as unknown as GrampsOsoba | undefined;
    return o ? pelnaNazwa(o) : null;
  };
  const imiona = async (ids: string[]) => (await Promise.all(ids.map(async (id) => imie(id) ?? (await g.wez<GrampsOsoba>(dostep, 'people', id).then(({ obiekt }) => pelnaNazwa(obiekt), () => ''))))).filter(Boolean).join(', ');

  const osoby = wracajace.filter((s) => s.klasa === 'Person');
  for (const s of osoby) cel.set(s.id, { ...structuredClone(s.przed!), family_list: [], parent_family_list: [] });
  for (const s of wracajace) if (s.klasa === 'Media') cel.set(s.id, structuredClone(s.przed!));

  const wlacz = (osoba: string, pole: 'family_list' | 'parent_family_list', zwiazek: string) => {
    const o = cel.get(osoba);
    if (o) o[pole] = dolacz(klucze(o, pole), klucze(slady.get(osoba)?.przed ?? null, pole), (x) => x === zwiazek, (x) => x);
    if (o && !klucze(o, pole).includes(zwiazek)) o[pole] = [...klucze(o, pole), zwiazek];
  };
  const niepolaczone = async (kto: string, reszta: string[], powod: string) => {
    const z = await imiona(reszta.filter((x) => x && x !== kto));
    uwagi.push(`${imie(kto)}${z ? ` nie ma połączenia z: ${z}` : ' nie ma dawnego połączenia'}, bo ${powod}.`);
  };
  const czlonkowie = (f: Surowy) => [f.father_handle, f.mother_handle, ...odn(f, 'child_ref_list').map(zRef)].filter((x) => !!x) as string[];
  const rodziny = new Set<string>();

  for (const s of slady.values()) {
    if (s.klasa !== 'Family' || !s.przed) continue;
    const przed = s.przed;
    const nowych = osoby.filter((o) => czlonkowie(przed).includes(o.id)).map((o) => o.id);
    if (s.teraz) {
      const f = cel.get(s.id)!;
      for (const pole of ['father_handle', 'mother_handle'] as const) {
        const kto = przed[pole] as string;
        if (!nowych.includes(kto)) continue;
        if (f[pole]) { await niepolaczone(kto, czlonkowie(f).filter((x) => x !== f[pole]), 'to miejsce jest już zajęte'); continue; }
        f[pole] = kto;
        wlacz(kto, 'family_list', s.id);
      }
      f.child_ref_list = dolacz(odn(f, 'child_ref_list'), odn(przed, 'child_ref_list'), (c) => nowych.includes(c.ref), zRef);
      for (const c of odn(przed, 'child_ref_list')) if (nowych.includes(c.ref)) wlacz(c.ref, 'parent_family_list', s.id);
      rodziny.add(s.id);
    } else if (!s.po && nowych.length) {
      const f = structuredClone(przed);
      const zostaje = async (id: string) => !!id && (await jest('people', id));
      if (!(await zostaje(f.father_handle as string))) f.father_handle = null;
      if (!(await zostaje(f.mother_handle as string))) f.mother_handle = null;
      const dzieci: Odnosnik[] = [];
      let zajete = false;
      for (const c of odn(f, 'child_ref_list')) {
        if (!(await zostaje(c.ref))) continue;
        if (!nowych.includes(c.ref) && klucze(cel.get(c.ref) ?? null, 'parent_family_list').length) zajete = true;
        else dzieci.push(c);
      }
      f.child_ref_list = dzieci;
      if (czlonkowie(f).length < 2 || !nowych.some((x) => czlonkowie(f).includes(x))) {
        await niepolaczone(nowych[0]!, czlonkowie(przed), zajete ? 'ma już innych rodziców' : 'tego wpisu już nie ma w drzewie');
        continue;
      }
      cel.set(s.id, f);
      for (const x of [f.father_handle, f.mother_handle] as string[]) if (x) wlacz(x, 'family_list', s.id);
      for (const c of dzieci) wlacz(c.ref, 'parent_family_list', s.id);
      rodziny.add(s.id);
      if (zajete) await niepolaczone(nowych[0]!, odn(przed, 'child_ref_list').map(zRef).filter((x) => !dzieci.some((c) => c.ref === x)), 'ma już innych rodziców');
    } else if (!s.po) continue;
    else for (const kto of nowych) await niepolaczone(kto, czlonkowie(przed), 'tego związku już nie ma');
  }

  // Zdarzenie wraca tylko razem z kimś, do kogo należy.
  const zdarzenia = wracajace.filter((s) => s.klasa === 'Event');
  for (const s of zdarzenia) {
    if ([...slady.values()].some((o) => cel.has(o.id) && odn(o.przed, 'event_ref_list').some((e) => e.ref === s.id))) cel.set(s.id, structuredClone(s.przed!));
  }
  if (!wracajace.some((s) => cel.has(s.id))) throw new BladZapisu(409, 'Osoby albo związku, do których to należało, nie ma teraz w drzewie. Najpierw przywróć osobę.');

  const braki = new Set<string>();
  for (const [id, o] of cel) {
    const s = slady.get(id)!;
    for (const [pole, zbior] of Object.entries(LISTY)) {
      if (!(pole in o)) continue;
      const dawne = odn(s.przed, pole);
      const sa = new Set((await Promise.all(dawne.map(async (x) => ((await jest(zbior, x.ref)) ? x.ref : '')))).filter(Boolean));
      if (!s.teraz) {
        if (pole === 'media_list') for (const x of dawne) if (!sa.has(x.ref)) braki.add(x.ref);
        o[pole] = dawne.filter((x) => sa.has(x.ref));
        continue;
      }
      const zniknely = dawne.filter((x) => !odn(s.po, pole).some((y) => y.ref === x.ref));
      const bylo = odn(o, pole);
      o[pole] = dolacz(bylo, dawne, (x) => zniknely.includes(x) && sa.has(x.ref), zRef);
      if (pole === 'event_ref_list' && odn(o, pole).length > bylo.length) await pilnujPojedynczych(bylo, odn(o, pole).filter((x) => !bylo.includes(x)));
    }
    if (!s.teraz) {
      for (const [pole, zbior] of Object.entries(KLUCZE)) {
        if (!(pole in o)) continue;
        const sa = await Promise.all(klucze(o, pole).map((x) => jest(zbior, x)));
        o[pole] = klucze(o, pole).filter((_, i) => sa[i]);
      }
      if (typeof o.place === 'string' && o.place && !(await jest('places', o.place))) o.place = '';
    }
    // Te numery wskazują pozycję na liście, a lista mogła się przesunąć.
    for (const pole of NUMERY) {
      if (!(pole in o)) continue;
      const ref = wskazany(s.teraz, pole) ?? wskazany(s.przed, pole);
      o[pole] = ref ? odn(o, 'event_ref_list').findIndex((e) => e.ref === ref) : -1;
    }
  }
  if (braki.size) uwagi.push(`Nie ma już tylu usuniętych skanów, na których była ta osoba: ${braki.size}. Jeśli je przywrócisz, podpisz ją na nich od nowa.`);

  if (rodziny.size) {
    const wszystkie = (await g.lista<GrampsRodzina>(dostep, 'families')).filter((f) => !rodziny.has(f.handle));
    const nowe = [...rodziny].map((id) => cel.get(id) as unknown as GrampsRodzina);
    for (const f of nowe) {
      if (petla([...wszystkie, ...nowe], [f.father_handle, f.mother_handle].filter((x) => !!x) as string[], f.child_ref_list.map(zRef))) throw new BladZapisu(409, 'Tak się nie da: ktoś zostałby własnym przodkiem.');
    }
  }

  async function pilnujPojedynczych(bylo: Odnosnik[], wraca: Odnosnik[]) {
    const typy = await Promise.all(bylo.map(async (e) => (await g.wez<GrampsZdarzenie>(dostep, 'events', e.ref)).obiekt.type));
    for (const e of wraca) {
      const t = cel.get(e.ref)?.type as string | { value: number } | undefined;
      const typ = typeof t === 'object' ? TYP_Z_NUMERU[t.value] : t;
      if (typ && JEDEN_RAZ.includes(typ) && typy.includes(typ)) throw new BladZapisu(409, 'Ktoś wpisał to już na nowo. Usuń nowy wpis, jeśli wolisz dawny.');
    }
  }

  const rowne = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const wpisy = [...cel].map(([id, old]): Wpis => {
    const s = slady.get(id)!;
    return { type: s.teraz ? 'update' : 'delete', _class: s.klasa, handle: id, old, new: s.teraz };
  }).filter((w) => !rowne(w.old, w.new));
  return { wpisy, uwagi };
}
