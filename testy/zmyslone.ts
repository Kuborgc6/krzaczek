/** Zmyślone osoby w dokładnym kształcie odpowiedzi Gramps Web API. Nikt stąd nie istnieje. */
import type { GrampsData } from '../src/wspolne/daty.ts';
import type { GrampsMediaRef, GrampsNazwa, GrampsOsoba, GrampsRodzina, SuroweListy } from '../src/serwer/model.ts';

type Kiedy = number | [number, number, number];
export const data = (k: Kiedy | null, modifier = 0): GrampsData => {
  const [d, m, r] = k === null ? [0, 0, 0] : typeof k === 'number' ? [0, 0, k] : k;
  return { modifier, quality: 0, calendar: 0, dateval: [d, m, r, false], text: '', sortval: r * 372 + m * 31 + d };
};
export const nazwa = (imie: string, nazwisko: string, type = 'Birth Name'): GrampsNazwa => ({
  first_name: imie, type, surname_list: [{ prefix: '', surname: nazwisko, connector: '', primary: true }],
});

type OpisOsoby = {
  ur?: Kiedy; zm?: Kiedy; miejsce?: string; poMezu?: string; prywatna?: boolean;
  zdarzenia?: { type: string; kiedy?: Kiedy; opis?: string; rola?: string; media?: string[] }[];
};
type OpisRodziny = { slub?: Kiedy; rozwod?: Kiedy; type?: string; relacja?: string; media?: string[] };

const tag = (t: string) => `t-${Buffer.from(t).toString('hex')}`;

export class Budowa {
  l: SuroweListy = { people: [], families: [], events: [], places: [], media: [], tags: [] };

  zdarzenie(type: string, kiedy: Kiedy | null, opis = '', miejsce = '', media: string[] = []) {
    const handle = `z${this.l.events.length + 1}`;
    let place = '';
    if (miejsce) {
      place = `p-${miejsce}`;
      if (!this.l.places.some((p) => p.handle === place)) this.l.places.push({ handle: place, title: miejsce });
    }
    this.l.events.push({ handle, change: 1000, type, date: data(kiedy), description: opis, place, media_list: media.map((ref) => ({ ref, rect: [] })) });
    return handle;
  }

  os(id: string, imie: string, nazwisko: string, plec: 'm' | 'k' | '?', o: OpisOsoby = {}): GrampsOsoba {
    const p: GrampsOsoba = {
      handle: id, change: 1000, gender: { k: 0, m: 1, '?': 2 }[plec], primary_name: nazwa(imie, nazwisko),
      alternate_names: o.poMezu ? [nazwa(imie, o.poMezu, 'Married Name')] : [],
      event_ref_list: [], birth_ref_index: -1, death_ref_index: -1,
      family_list: [], parent_family_list: [], media_list: [], private: !!o.prywatna,
    };
    const dodaj = (ref: string, role = 'Primary') => p.event_ref_list.push({ ref, role }) - 1;
    if (o.ur) p.birth_ref_index = dodaj(this.zdarzenie('Birth', o.ur, '', o.miejsce));
    if (o.zm) p.death_ref_index = dodaj(this.zdarzenie('Death', o.zm));
    for (const z of o.zdarzenia ?? []) dodaj(this.zdarzenie(z.type, z.kiedy ?? null, z.opis, '', z.media), z.rola);
    this.l.people.push(p);
    return p;
  }

  rodz(id: string, a: string | null, b: string | null, dzieci: string[], o: OpisRodziny = {}): GrampsRodzina {
    const f: GrampsRodzina = {
      handle: id, change: 1000, father_handle: a, mother_handle: b, type: o.type ?? 'Married',
      child_ref_list: dzieci.map((ref) => ({ ref, frel: o.relacja ?? 'Birth', mrel: o.relacja ?? 'Birth' })),
      event_ref_list: [], media_list: (o.media ?? []).map((ref) => ({ ref, rect: [] })),
    };
    if (o.slub) f.event_ref_list.push({ ref: this.zdarzenie('Marriage', o.slub), role: 'Family' });
    if (o.rozwod) f.event_ref_list.push({ ref: this.zdarzenie('Divorce', o.rozwod), role: 'Family' });
    this.l.families.push(f);
    for (const x of [a, b]) this.l.people.find((p) => p.handle === x)?.family_list.push(id);
    for (const d of dzieci) this.l.people.find((p) => p.handle === d)?.parent_family_list.push(id);
    return f;
  }

  skan(id: string, desc: string, osoby: (string | [string, number[]])[], o: { mime?: string; rok?: Kiedy; tagi?: string[] } = {}) {
    this.l.media.push({ handle: id, change: 1000, checksum: `suma-${id}`, desc, mime: o.mime ?? 'image/jpeg', date: data(o.rok ?? null), tag_list: (o.tagi ?? []).map(tag) });
    for (const t of o.tagi ?? []) if (!this.l.tags.some((x) => x.name === t)) this.l.tags.push({ handle: tag(t), name: t });
    for (const x of osoby) {
      const [kto, rect] = typeof x === 'string' ? [x, []] : x;
      const ref: GrampsMediaRef = { ref: id, rect };
      this.l.people.find((p) => p.handle === kto)!.media_list.push(ref);
    }
  }
}

/** Rodzina z makiety: dwa śluby Andrzeja, Zuzia z nieznanym ojcem, Karolina i Michał bez ślubu. */
export function maliszewscy(): SuroweListy {
  const b = new Budowa();
  b.os('ant', 'Antoni', 'Maliszewski', 'm', { ur: [12, 3, 1898], zm: 1971 });
  b.os('mar', 'Marianna', 'Duda', 'k', { ur: 1900, zm: 1924, poMezu: 'Maliszewska' });
  b.os('ste', 'Stefania', 'Rutkowska', 'k', { ur: [26, 12, 1903], zm: 1985, poMezu: 'Maliszewska' });
  b.os('joz', 'Józef', 'Maliszewski', 'm', { ur: 1922, zm: 1990 });
  b.os('fra', 'Franciszek', 'Kalinowski', 'm', { ur: [4, 10, 1901], zm: 1944 });
  b.os('hel', 'Helena', 'Wrona', 'k', { ur: [18, 5, 1906], zm: 1990 });
  b.os('wan', 'Wanda', 'Maliszewska', 'k', { ur: [7, 7, 1930], zm: 2004 });
  b.os('zyg', 'Zygmunt', 'Maliszewski', 'm', { ur: [1, 5, 1927], zm: 1999, zdarzenia: [{ type: 'Occupation', opis: 'Stolarz' }, { type: 'Military Service', kiedy: 1948, opis: 'Służba zasadnicza' }] });
  b.os('ire', 'Irena', 'Kalinowska', 'k', { ur: [20, 10, 1931], zm: 2012, miejsce: 'Dąbrówka' });
  b.os('and', 'Andrzej', 'Maliszewski', 'm', { ur: [30, 11, 1954], miejsce: 'Borki' });
  b.os('bar', 'Barbara', 'Lis', 'k', { ur: 1957, poMezu: 'Maliszewska' });
  b.os('joa', 'Joanna', 'Zięba', 'k', { ur: 1961, poMezu: 'Maliszewska' });
  b.os('ewa', 'Ewa', 'Maliszewska', 'k', { ur: [24, 12, 1959], poMezu: 'Nowicka' });
  b.os('mrk', 'Marek', 'Nowicki', 'm', { ur: 1957 });
  b.os('pio', 'Piotr', 'Maliszewski', 'm', { ur: 1980 });
  b.os('mag', 'Magda', 'Maliszewska', 'k', { ur: 1983 });
  b.os('mic', 'Michał', 'Maliszewski', 'm', { ur: 1995 });
  b.os('ola', 'Ola', 'Nowicka', 'k', { ur: 1988 });
  b.os('zuz', 'Zuzia', 'Nowicka', 'k', { ur: 2012 });
  b.os('kar', 'Karolina', 'Wilk', 'k', { ur: 1996 });
  b.os('tym', 'Tymon', 'Maliszewski', 'm', { ur: 2021 });
  b.os('luc', 'Łucja', 'Wilk', 'k');
  b.rodz('r1', 'ant', 'mar', ['joz'], { slub: 1921 });
  b.rodz('r2', 'ant', 'ste', ['zyg', 'wan'], { slub: 1926 });
  b.rodz('r3', 'fra', 'hel', ['ire'], { slub: 1929 });
  b.rodz('r4', 'zyg', 'ire', ['and', 'ewa'], { slub: 1952 });
  b.rodz('r6', 'and', 'joa', ['mic'], { slub: [5, 6, 1993] });
  b.rodz('r5', 'and', 'bar', ['pio', 'mag'], { slub: [28, 12, 1978], rozwod: 1990 });
  b.rodz('r7', 'mrk', 'ewa', ['ola'], { slub: 1985 });
  b.rodz('r8', null, 'ola', ['zuz'], { type: 'Unknown' });
  b.rodz('r9', 'mic', 'kar', ['tym'], { type: 'Unmarried' });
  b.rodz('r10', null, 'luc', ['kar'], { type: 'Unknown' });
  b.skan('m1', 'Ślub Zygmunta i Ireny', [['zyg', [20, 20, 40, 50]], ['ire', [55, 22, 75, 52]]], { rok: 1952, tagi: ['Śluby'] });
  b.skan('m2', 'Wigilia u dziadków', ['zyg', 'ire', 'and', 'ewa'], { rok: 1965, tagi: ['Święta'] });
  b.skan('m3', 'Akt urodzenia Zygmunta', ['zyg'], { mime: 'application/pdf', rok: 1927 });
  b.skan('m4', 'Książeczka wojskowa', ['zyg'], { rok: 1948, tagi: ['Dokument', 'Wojsko'] });
  b.skan('m5', 'Ślub Andrzeja i Barbary', ['and', 'bar'], { rok: 1978, tagi: ['Śluby'] });
  b.skan('m6', 'Wesele Ewy i Marka', ['ewa', 'mrk'], { rok: 1985, tagi: ['Śluby'] });
  b.skan('m7', 'Ślub Andrzeja i Joanny', ['and', 'joa'], { rok: 1993, tagi: ['Śluby', 'krzaczek:do-opisania'] });
  b.skan('m8', '', ['hel']);
  return b.l;
}
