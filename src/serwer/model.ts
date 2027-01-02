import { FOLDER } from '../wspolne/typy.ts';
import type { DataPL, Drzewo, Fakt, Kadr, Material, Osoba, Ramka, Zwiazek } from '../wspolne/typy.ts';
import { naPolski, type GrampsData } from '../wspolne/daty.ts';
import { dowodyZdarzenia } from './dowody.ts';
import { BEZ_IMIENIA, TYPY } from '../wspolne/fakty.ts';

/* Tylko te pola Grampsa, z których korzystamy. Sprawdzone na gramps-webapi 3.27.3. */
export type GrampsMediaRef = { ref: string; rect: number[]; attribute_list?: { type: string; value: string }[] };
export type GrampsNazwa = {
  first_name: string;
  type: string;
  surname_list: { prefix: string; surname: string; connector: string; primary: boolean }[];
};
type EventRef = { ref: string; role: string };
export type GrampsOsoba = {
  handle: string; change: number; gender: number; private: boolean;
  primary_name: GrampsNazwa; alternate_names: GrampsNazwa[];
  event_ref_list: EventRef[]; birth_ref_index: number; death_ref_index: number;
  family_list: string[]; parent_family_list: string[]; media_list: GrampsMediaRef[];
};
export type GrampsRodzina = {
  handle: string; change: number; father_handle: string | null; mother_handle: string | null; type: string;
  child_ref_list: { ref: string; frel: string; mrel: string }[];
  event_ref_list: EventRef[]; media_list: GrampsMediaRef[];
};
export type GrampsZdarzenie = {
  handle: string; change: number; type: string; date: GrampsData | null; description: string; place: string; media_list: GrampsMediaRef[];
};
export type GrampsMiejsce = { handle: string; title: string };
export type SuroweListy = {
  people: GrampsOsoba[];
  families: GrampsRodzina[];
  events: GrampsZdarzenie[];
  places: GrampsMiejsce[];
  media: { handle: string; change: number; checksum?: string; desc: string; mime: string; date: GrampsData | null; tag_list: string[] }[];
  tags: { handle: string; name: string }[];
};

const PO_SMIERCI = new Set(['Death', 'Burial', 'Cremation']);

const indeks = <T extends { handle: string }>(a: T[]) => new Map(a.map((x) => [x.handle, x]));
export const nazwisko = (n: GrampsNazwa) =>
  n.surname_list.map((s) => [s.prefix, s.surname, s.connector].filter(Boolean).join(' ')).filter(Boolean).join(' ').trim();
/** Rekordy bez daty idą na koniec. */
const poDacie = (a: DataPL | null | undefined, b: DataPL | null | undefined) =>
  (a?.kolejnosc || Infinity) === (b?.kolejnosc || Infinity) ? 0 : (a?.kolejnosc || Infinity) - (b?.kolejnosc || Infinity);
const ramka = (r: number[]): Ramka | null => (r.length === 4 ? (r as Ramka) : null);

/** Składa surowe listy Grampsa w jedno proste drzewo. Pomija odwołania do rekordów, których konto nie widzi. */
/** Imię i nazwisko tak, jak na karcie: po mężu, jeśli jest. */
export const pelnaNazwa = (o: Pick<GrampsOsoba, 'primary_name' | 'alternate_names'>) => {
  const poMezu = o.primary_name.type === 'Married Name' ? '' : o.alternate_names.filter((n) => n.type === 'Married Name').map(nazwisko).filter(Boolean).at(-1);
  return [o.primary_name.first_name || BEZ_IMIENIA, poMezu || nazwisko(o.primary_name)].filter(Boolean).join(' ');
};

export function zbudujDrzewo(s: SuroweListy, startowa: string | null): Drzewo {
  const ludzie = indeks(s.people);
  const rodziny = indeks(s.families);
  const zdarzenia = indeks(s.events);
  const miejsca = indeks(s.places);
  const media = indeks(s.media);
  const tagi = indeks(s.tags);

  const fakt = (z: GrampsZdarzenie | undefined): Fakt | null => {
    if (!z) return null;
    const dowody = dowodyZdarzenia(z, (id) => media.has(id));
    return { id: z.handle, zmiana: z.change, typ: TYPY[z.type] ?? z.type, data: naPolski(z.date), miejsce: miejsca.get(z.place)?.title ?? '', opis: z.description, ...(dowody.length > 0 && { dowody }) };
  };
  const widac = (id: string | null) => (id && ludzie.has(id) ? id : null);
  const wezZdarzenia = (refy: EventRef[]) =>
    refy.flatMap((r) => { const z = zdarzenia.get(r.ref); return z ? [{ z, rola: r.role }] : []; });

  const naSkanie = new Map<string, Map<string, Ramka | null>>();
  const wprost = new Set<string>();
  const podpisz = (osoba: string | null, refy: GrampsMediaRef[]) => {
    if (!osoba) return;
    for (const m of refy) {
      const kto = naSkanie.get(m.ref) ?? new Map<string, Ramka | null>();
      kto.set(osoba, kto.get(osoba) ?? ramka(m.rect ?? []));
      naSkanie.set(m.ref, kto);
    }
  };

  const zwiazki = s.families.map((f): Zwiazek => {
    const zd = wezZdarzenia(f.event_ref_list).map((x) => x.z);
    const slub = fakt(zd.find((z) => z.type === 'Marriage'));
    const rozwod = zd.find((z) => z.type === 'Divorce');
    const rok = naPolski(rozwod?.date)?.rok;
    const a = widac(f.father_handle);
    const b = widac(f.mother_handle);
    for (const kto of [a, b]) podpisz(kto, [...f.media_list, ...zd.flatMap((z) => z.media_list)]);
    return {
      id: f.handle, a, b, slub, rozwod: fakt(rozwod),
      malzenstwo: !!slub || f.type === 'Married',
      bezSlubu: !slub && (f.type === 'Unmarried' || f.type === 'Civil Union'),
      koniec: rozwod ? (rok ? `rozwód ${/^\d/.test(rok) ? 'w ' : ''}${rok}` : 'rozwód') : '',
      dzieci: f.child_ref_list.filter((d) => ludzie.has(d.ref)).map((d) => {
        const r = [d.frel, d.mrel];
        return { id: d.ref, adopcja: !r.includes('Birth') && r.includes('Adopted') };
      }),
    };
  });
  const zw = new Map(zwiazki.map((z) => [z.id, z]));

  const osoby = s.people.map((p): Osoba => {
    const zd = wezZdarzenia(p.event_ref_list);
    const swoje = zd.filter((x) => x.rola === 'Primary').map((x) => x.z);
    const wskazane = (i: number, typ: string) =>
      fakt(zdarzenia.get(p.event_ref_list[i]?.ref ?? '') ?? swoje.find((z) => z.type === typ));
    for (const m of p.media_list) wprost.add(`${m.ref} ${p.handle}`);
    podpisz(p.handle, [...p.media_list, ...swoje.flatMap((z) => z.media_list)]);

    const glowne = nazwisko(p.primary_name);
    const inna = (typ: string) => p.alternate_names.filter((n) => n.type === typ).map(nazwisko).filter(Boolean);
    const poMezu = p.primary_name.type === 'Married Name' ? glowne : inna('Married Name').at(-1);
    const rodowe = p.primary_name.type === 'Married Name' ? (inna('Birth Name')[0] ?? '') : glowne;
    const pokaz = poMezu || glowne;
    const panienskie = rodowe === pokaz ? '' : rodowe;

    const rodzicielskie = p.parent_family_list.flatMap((id) => rodziny.get(id) ?? []);
    const rodzona = rodzicielskie.find((f) => f.child_ref_list.some((d) => d.ref === p.handle && (d.frel === 'Birth' || d.mrel === 'Birth')));
    const zdjecie = p.media_list.find((m) => media.get(m.ref)?.mime.startsWith('image/'));
    const foto: Kadr | null = zdjecie ? { id: zdjecie.ref, rect: ramka(zdjecie.rect ?? []) } : null;

    return {
      id: p.handle,
      zmiana: p.change,
      imie: p.primary_name.first_name.trim() || BEZ_IMIENIA,
      nazwisko: pokaz,
      panienskie,
      inne: [...new Set(p.alternate_names.map(nazwisko))].filter((n) => n && n !== pokaz && n !== panienskie),
      plec: p.gender === 1 ? 'm' : p.gender === 0 ? 'k' : '?',
      ur: wskazane(p.birth_ref_index, 'Birth'),
      zm: wskazane(p.death_ref_index, 'Death'),
      nieZyje: swoje.some((z) => PO_SMIERCI.has(z.type)),
      // Typy z podkreślnikiem to znaczniki programu, z którego importowano drzewo (np. _UPD z MyHeritage).
      fakty: swoje.filter((z) => z.type !== 'Birth' && z.type !== 'Death' && !z.type.startsWith('_')).map((z) => fakt(z)!)
        .filter((f) => f.data || f.miejsce || f.opis.trim()).sort((a, b) => poDacie(a.data, b.data)),
      rodzice: (rodzona ?? rodzicielskie[0])?.handle ?? null,
      zwiazki: p.family_list.filter((id) => zw.has(id)).sort((a, b) => poDacie(zw.get(a)!.slub?.data, zw.get(b)!.slub?.data)),
      foto,
    };
  });

  const materialy = s.media.map((m): Material => {
    const etykiety = m.tag_list.flatMap((t) => tagi.get(t)?.name ?? []);
    return {
      id: m.handle,
      opis: m.desc.trim(),
      data: naPolski(m.date),
      rodzaj: m.mime === 'application/pdf' || etykiety.includes('Dokument') ? 'dokument' : 'zdjecie',
      mime: m.mime,
      osoby: [...(naSkanie.get(m.handle) ?? [])].map(([id, rect]) => ({ id, rect, ...(!wprost.has(`${m.handle} ${id}`) && { posrednio: true as const }) })),
      zmiana: m.change,
      doOpisania: etykiety.includes('krzaczek:do-opisania'),
      etykiety: etykiety.filter((e) => e !== 'Dokument' && !e.toLowerCase().startsWith('krzaczek:')),
    };
  });

  let start = startowa && ludzie.has(startowa) ? startowa : null;
  if (!start) {
    let naj = -1;
    for (const o of osoby) {
      const rodzice = o.rodzice ? zw.get(o.rodzice)! : null;
      const bliscy = (rodzice ? Number(!!rodzice.a) + Number(!!rodzice.b) + rodzice.dzieci.length - 1 : 0)
        + o.zwiazki.reduce((n, id) => n + zw.get(id)!.dzieci.length + Number(!!zw.get(id)!.a && !!zw.get(id)!.b), 0);
      if (bliscy > naj) { naj = bliscy; start = o.id; }
    }
  }
  const wlasne = s.tags.filter((t) => t.name.startsWith(FOLDER)).map((t) => t.name.slice(FOLDER.length));
  return { start, osoby, zwiazki, materialy, foldery: [...new Set(wlasne)] };
}
