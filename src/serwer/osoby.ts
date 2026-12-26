import { ustawDowod, type ZmianaDowodu } from './dowody.ts';
import { czytajDate, naPolski, zapisDaty, type DataGrampsa, type GrampsData } from '../wspolne/daty.ts';
import { BEZ_IMIENIA, JEDEN_RAZ, RELACJE, smiercPrzedUrodzeniem, TYPY, TYPY_ZWIAZKU, type Relacja } from '../wspolne/fakty.ts';
import type { Kto, Opisz } from './dziennik.ts';
import { BladGrampsa, type Gramps } from './gramps.ts';
import { nazwisko, pelnaNazwa, type GrampsMiejsce, type GrampsNazwa, type GrampsOsoba, type GrampsRodzina, type GrampsZdarzenie } from './model.ts';
import { BladZapisu, jednaLinia, jestId, obiekt, zle } from './zapis.ts';

const PROB = 3;
const ZMIENIONE = 'Ktoś zmienił to w tym samym czasie. Odśwież dane i spróbuj jeszcze raz.';
const ZLA_DATA = 'Nie rozumiem tej daty. Wpisz na przykład „12 maja 1920”, „1920” albo „ok. 1920”.';

type Nazwiska = { imie: string; nazwisko: string; poMezu: string; plec: 'm' | 'k' | '?' };
type NowaOsoba = Nazwiska & { ur: DataGrampsa | null; urMiejsce: string; nieZyje: boolean; zm: DataGrampsa | null };
export type Dodanie = {
  klucz: string; przy: string; jako: Relacja; zwiazek: string; slub: 'tak' | 'nie' | 'nie wiadomo'; slubData: DataGrampsa | null;
  osoba: NowaOsoba | null; istniejaca: string;
};
type Komu = { osoba: string } | { zwiazek: string };
type Tresc = { data: DataGrampsa | null; miejsce: string; opis: string };
type Dziecko = GrampsRodzina['child_ref_list'][number];

export const tekst = (x: unknown, ile = 100): string => {
  if (typeof x !== 'string') throw zle();
  const t = jednaLinia(x);
  if (t.length > ile) throw zle(`To pole jest za długie. Zmieść się w ${ile} znakach.`);
  return t;
};
export const data = (x: unknown): DataGrampsa | null => {
  const t = tekst(x);
  if (!t) return null;
  const d = czytajDate(t);
  if (!d) throw zle(ZLA_DATA);
  return d;
};
const rok = (d: GrampsData | DataGrampsa | null | undefined) => naPolski(d)?.rok;
const pilnujLat = (ur: GrampsData | DataGrampsa | null | undefined, zm: GrampsData | DataGrampsa | null | undefined) => {
  if (smiercPrzedUrodzeniem(rok(ur), rok(zm))) throw zle('Śmierć wypada przed urodzeniem. Sprawdź daty.');
};
const nazwiska = (d: Record<string, unknown>): Nazwiska => {
  const { plec } = d;
  if (plec !== 'm' && plec !== 'k' && plec !== '?') throw zle();
  const n = { imie: tekst(d.imie), nazwisko: tekst(d.nazwisko), poMezu: tekst(d.poMezu), plec } as const;
  if (!n.imie && !n.nazwisko && !n.poMezu) throw zle('Wpisz przynajmniej imię albo nazwisko.');
  return n;
};

export function sprawdzDodanie(x: unknown): Dodanie {
  const d = obiekt(x);
  const { klucz, przy, jako, zwiazek, slub, istniejaca = '' } = d;
  if (!jestId(klucz) || klucz.length > 40 || !jestId(przy) || !RELACJE.includes(jako as Relacja)) throw zle();
  if ((zwiazek !== '' && !jestId(zwiazek)) || (istniejaca !== '' && !jestId(istniejaca)) || (slub !== 'tak' && slub !== 'nie' && slub !== 'nie wiadomo')) throw zle();
  let osoba: NowaOsoba | null = null;
  if (!istniejaca) {
    const o = obiekt(d.osoba);
    const zm = data(o.zm);
    osoba = { ...nazwiska(o), ur: data(o.ur), urMiejsce: tekst(o.urMiejsce), zm, nieZyje: o.nieZyje === true || !!zm };
    if (jako === 'ojciec') osoba.plec = 'm';
    if (jako === 'matka') osoba.plec = 'k';
    pilnujLat(osoba.ur, osoba.zm);
  }
  return { klucz, przy, jako: jako as Relacja, zwiazek, slub, slubData: data(d.slubData), osoba, istniejaca: istniejaca as string };
}
export function sprawdzDane(x: unknown): Nazwiska & { zmiana: number } {
  const d = obiekt(x);
  if (typeof d.zmiana !== 'number') throw zle();
  return { ...nazwiska(d), zmiana: d.zmiana };
}
function komu(x: unknown): Komu {
  const { osoba, zwiazek } = obiekt(x);
  if (jestId(osoba)) return { osoba };
  if (jestId(zwiazek)) return { zwiazek };
  throw zle();
}
export function sprawdzNowyFakt(x: unknown): Tresc & { u: Komu; klucz: string; typ: string } {
  const d = obiekt(x);
  const u = komu(d.u);
  const typ = tekst(d.typ, 40);
  if (!jestId(d.klucz) || !typ || typ.startsWith('_') || TYPY_ZWIAZKU.includes(typ) !== 'zwiazek' in u) throw zle();
  const t = { data: data(d.data), miejsce: tekst(d.miejsce), opis: tekst(d.opis, 500) };
  if (!JEDEN_RAZ.includes(typ) && !t.data && !t.miejsce && !t.opis) throw zle('Wpisz opis, datę albo miejsce.');
  return { u, klucz: d.klucz, typ, ...t };
}
/** `data: null` znaczy, że nikt jej nie ruszał. Pusta kasuje. */
export function sprawdzFakt(x: unknown): Tresc & { u: Komu; zmiana: number } {
  const d = obiekt(x);
  if (typeof d.zmiana !== 'number') throw zle();
  return { u: komu(d.u), zmiana: d.zmiana, data: d.data === null ? null : (data(d.data) ?? zapisDaty(0)), miejsce: tekst(d.miejsce), opis: tekst(d.opis, 500) };
}
export const komuZAdresu = (osoba: string | undefined, zwiazek: string | undefined) => komu({ osoba, zwiazek });

const nazwa = (imie: string, n: string, type: string) =>
  ({ _class: 'Name', first_name: imie, type, surname_list: [{ _class: 'Surname', surname: n, prefix: '', connector: '', primary: true }] });
const dziecko = (ref: string) => ({ _class: 'ChildRef', ref, frel: 'Birth', mrel: 'Birth' }) as unknown as Dziecko;
const maZdarzenie = (o: { event_ref_list: { ref: string }[] }, id: string) => o.event_ref_list.some((e) => e.ref === id);

/** Osoby, związki i fakty. Tylko dla administratora, co sprawdza trasa. */
export class Osoby {
  #g: Gramps;
  #poKolei: <T>(kto: Kto, praca: (opisz: Opisz) => Promise<T>) => Promise<T>;

  constructor(gramps: Gramps, poKolei: <T>(kto: Kto, praca: (opisz: Opisz) => Promise<T>) => Promise<T>) {
    this.#g = gramps;
    this.#poKolei = poKolei;
  }

  dodaj(kto: Kto, d: Dodanie): Promise<string> {
    const { dostep } = kto;
    return this.#poKolei(kto, async (opisz) => {
      const { obiekt: x } = await this.#g.wez<GrampsOsoba>(dostep, 'people', d.przy);
      const id = d.istniejaca || `krz${d.klucz}`;
      if (id === d.przy) throw zle('To ta sama osoba.');
      if (d.osoba) opisz(`Dodano osobę: ${[d.osoba.imie || BEZ_IMIENIA, d.osoba.poMezu || d.osoba.nazwisko].filter(Boolean).join(' ')} (przy: ${pelnaNazwa(x)})`);
      const rodziny = await this.#g.lista<GrampsRodzina>(dostep, 'families');
      const swoje = rodziny.filter((f) => f.father_handle === d.przy || f.mother_handle === d.przy);
      const domX = rodziny.find((f) => f.handle === x.parent_family_list[0]);

      // Najpierw ustalamy, czy powiązanie jest możliwe. Dopiero potem cokolwiek powstaje.
      let cel: GrampsRodzina | null = null;
      let nowy: { father_handle: string | null; mother_handle: string | null; child_ref_list: Dziecko[] } | null = null;
      const miejsceX = (kto = x.gender) => (kto === 0 ? 'mother_handle' : 'father_handle') as 'mother_handle' | 'father_handle';
      let pole: 'father_handle' | 'mother_handle' | 'dziecko';
      if (d.jako === 'ojciec' || d.jako === 'matka') {
        pole = d.jako === 'ojciec' ? 'father_handle' : 'mother_handle';
        if (domX) cel = domX;
        else nowy = { father_handle: null, mother_handle: null, child_ref_list: [dziecko(d.przy)], [pole]: id };
        if (cel?.[pole] && cel[pole] !== id) throw new BladZapisu(409, `Ta osoba ma już ${d.jako === 'ojciec' ? 'ojca' : 'matkę'}.`);
      } else if (d.jako === 'partner') {
        const wskazany = d.zwiazek ? swoje.find((f) => f.handle === d.zwiazek) : null;
        if (d.zwiazek && !wskazany) throw zle();
        pole = (wskazany ? wskazany.father_handle === d.przy : miejsceX() === 'father_handle') ? 'mother_handle' : 'father_handle';
        if (wskazany) cel = wskazany;
        else nowy = { father_handle: d.przy, mother_handle: d.przy, child_ref_list: [], [pole]: id };
        if (cel?.[pole] && cel[pole] !== id) throw new BladZapisu(409, 'W tym związku są już dwie osoby.');
      } else {
        pole = 'dziecko';
        if (d.jako === 'rodzenstwo') {
          if (!domX) throw zle('Najpierw dodaj ojca lub matkę, potem rodzeństwo.');
          cel = domX;
        } else if (d.zwiazek) {
          cel = swoje.find((f) => f.handle === d.zwiazek) ?? null;
          if (!cel) throw zle();
        } else nowy = { father_handle: null, mother_handle: null, child_ref_list: [dziecko(id)], [miejsceX()]: d.przy };
      }
      const juzJest = (f: GrampsRodzina) => (pole === 'dziecko' ? f.child_ref_list.some((c) => c.ref === id) : f[pole] === id);
      const klucze = { zwiazek: `krz${d.klucz}z` };
      const gotowe = cel ? juzJest(cel) : rodziny.some((f) => f.handle === klucze.zwiazek);
      if (gotowe) return id;
      if (d.jako === 'partner' && swoje.some((f) => f.father_handle === id || f.mother_handle === id)) throw new BladZapisu(409, 'Te osoby są już w drzewie połączone związkiem.');

      if (d.istniejaca) {
        const { obiekt: o } = await this.#g.wez<GrampsOsoba>(dostep, 'people', id);
        opisz(`Połączono: ${pelnaNazwa(o)} (przy: ${pelnaNazwa(x)})`);
        if (pole === 'dziecko' && o.parent_family_list.length) throw new BladZapisu(409, 'Ta osoba ma już rodziców w drzewie.');
        const [rodzice, dzieci] = pole === 'dziecko'
          ? [[cel?.father_handle, cel?.mother_handle, nowy?.father_handle, nowy?.mother_handle], [id]]
          : [[id], (cel ?? nowy)!.child_ref_list.map((c) => c.ref)];
        if (petla(rodziny, rodzice.filter((r) => !!r) as string[], dzieci)) throw zle('Tak się nie da: ktoś zostałby własnym przodkiem.');
      }

      const paczka: object[] = [];
      if (d.osoba && !(await this.#jest(dostep, id))) paczka.push(...(await this.#nowaOsoba(dostep, id, d.osoba)));
      const typ = d.jako === 'partner' ? { tak: 'Married', nie: 'Unmarried', 'nie wiadomo': 'Unknown' }[d.slub] : 'Unknown';
      const slub = d.jako === 'partner' && d.slub === 'tak' && d.slubData;
      if (nowy) {
        if (slub) paczka.push({ _class: 'Event', handle: `krz${d.klucz}s`, type: 'Marriage', date: slub, place: '', description: '' });
        paczka.push({ _class: 'Family', handle: klucze.zwiazek, type: typ, ...nowy, event_ref_list: slub ? [{ _class: 'EventRef', ref: `krz${d.klucz}s`, role: 'Family' }] : [] });
      }
      // Jedna paczka to w Grampsie jedna zmiana: zapisze się cała albo wcale.
      if (paczka.length) await this.#g.dodajPaczke(dostep, paczka);
      if (cel) {
        await this.#popraw<GrampsRodzina>(dostep, 'families', cel.handle, (f) => {
          if (juzJest(f)) return null;
          if (pole === 'dziecko') return { ...f, child_ref_list: [...f.child_ref_list, dziecko(id)] };
          if (f[pole]) throw new BladZapisu(409, ZMIENIONE);
          return { ...f, [pole]: id, ...(d.jako === 'partner' && d.slub !== 'nie wiadomo' && { type: typ }) };
        });
        if (slub && !cel.event_ref_list.length) await this.#nowyFakt(dostep, { u: { zwiazek: cel.handle }, klucz: `${d.klucz}s`, typ: 'Marriage', data: slub, miejsce: '', opis: '' });
      }
      return id;
    });
  }

  zmienDane(kto: Kto, id: string, n: Nazwiska & { zmiana: number }): Promise<void> {
    const { dostep } = kto;
    return this.#poKolei(kto, async (opisz) => {
      const { obiekt: o, wersja } = await this.#g.wez<GrampsOsoba>(dostep, 'people', id);
      if (o.change !== n.zmiana) throw new BladZapisu(409, ZMIENIONE);
      const nowe = noweNazwy(o, n);
      const [stara, nowa] = [pelnaNazwa(o), pelnaNazwa(nowe)];
      opisz(`Poprawiono dane: ${nowa}${nowa === stara ? '' : ` (było: ${stara})`}`);
      await this.#g.zmien(dostep, 'people', id, { ...o, ...nowe, gender: { m: 1, k: 0, '?': 2 }[n.plec] }, wersja).catch(naKonflikt);
    });
  }

  dodajFakt(kto: Kto, f: Tresc & { u: Komu; klucz: string; typ: string }): Promise<void> {
    return this.#poKolei(kto, async (opisz) => {
      opisz(`Dodano fakt: ${TYPY[f.typ] ?? f.typ} (${await this.#czyj(kto.dostep, f.u)})`);
      await this.#nowyFakt(kto.dostep, f);
    });
  }

  zmienFakt(kto: Kto, id: string, f: Tresc & { u: Komu; zmiana: number }): Promise<void> {
    const { dostep } = kto;
    return this.#poKolei(kto, async (opisz) => {
      const wlasciciel = await this.#wlasciciel(dostep, f.u);
      if (!maZdarzenie(wlasciciel, id)) throw new BladGrampsa('brak');
      const { obiekt: z, wersja } = await this.#g.wez<GrampsZdarzenie>(dostep, 'events', id);
      opisz(`Poprawiono fakt: ${TYPY[z.type] ?? z.type} (${await this.#czyj(dostep, f.u)})`);
      if (z.change !== f.zmiana) throw new BladZapisu(409, ZMIENIONE);
      const date = f.data ?? z.date;
      if ('osoba' in f.u) await this.#pilnujZycia(dostep, wlasciciel, z.type, date, id);
      const { place, nowe } = await this.#miejsce(dostep, f.miejsce, z.place);
      if (nowe) await this.#g.dodajPaczke(dostep, [nowe]);
      await this.#g.zmien(dostep, 'events', id, { ...z, date, description: f.opis, place }, wersja).catch(naKonflikt);
    });
  }

  potwierdz(kto: Kto, d: ZmianaDowodu & { skan: string; u: Komu }): Promise<void> {
    const { dostep } = kto;
    return this.#poKolei(kto, async (opisz) => {
      if (!maZdarzenie(await this.#wlasciciel(dostep, d.u), d.fakt)) throw new BladGrampsa('brak');
      const { obiekt: m } = await this.#g.wez<{ desc: string }>(dostep, 'media', d.skan);
      const { obiekt: z } = await this.#g.wez<GrampsZdarzenie>(dostep, 'events', d.fakt);
      opisz(`${d.ma ? 'Potwierdzono skanem' : 'Zdjęto potwierdzenie skanem'} „${m.desc || 'bez opisu'}”: ${TYPY[z.type] ?? z.type} (${await this.#czyj(dostep, d.u)})`);
      await ustawDowod(this.#g, dostep, d.skan, d);
    });
  }

  usunFakt(kto: Kto, id: string, u: Komu): Promise<void> {
    const { dostep } = kto;
    return this.#poKolei(kto, async (opisz) => {
      if (!maZdarzenie(await this.#wlasciciel(dostep, u), id)) throw new BladGrampsa('brak');
      const { obiekt: z } = await this.#g.wez<GrampsZdarzenie>(dostep, 'events', id);
      opisz(`Usunięto fakt: ${TYPY[z.type] ?? z.type} (${await this.#czyj(dostep, u)})`);
      const [co, czyje] = 'osoba' in u ? (['people', u.osoba] as const) : (['families', u.zwiazek] as const);
      await this.#popraw<GrampsOsoba>(dostep, co, czyje, (o) => ({ ...o, event_ref_list: o.event_ref_list.filter((e) => e.ref !== id) }));
      await this.#usunNiczyje(dostep, [id]);
    });
  }

  odlacz(kto: Kto, zwiazek: string, osoba: string): Promise<void> {
    const { dostep } = kto;
    return this.#poKolei(kto, async (opisz) => {
      opisz(`Odłączono: ${await this.#czyj(dostep, { osoba })} (związek: ${await this.#czyj(dostep, { zwiazek })})`);
      let zostalo = 0;
      let zdarzenia: string[] = [];
      await this.#popraw<GrampsRodzina>(dostep, 'families', zwiazek, (f) => {
        if (f.father_handle !== osoba && f.mother_handle !== osoba && !f.child_ref_list.some((c) => c.ref === osoba)) throw new BladGrampsa('brak');
        const n = {
          ...f, father_handle: f.father_handle === osoba ? null : f.father_handle, mother_handle: f.mother_handle === osoba ? null : f.mother_handle,
          child_ref_list: f.child_ref_list.filter((c) => c.ref !== osoba),
        };
        zostalo = Number(!!n.father_handle) + Number(!!n.mother_handle) + n.child_ref_list.length;
        zdarzenia = f.event_ref_list.map((e) => e.ref);
        return n;
      });
      // Związek z jedną osobą już nikogo z nikim nie łączy.
      if (zostalo < 2) await this.#usunZwiazek(dostep, zwiazek, zdarzenia);
    });
  }

  usunOsobe(kto: Kto, id: string): Promise<void> {
    const { dostep } = kto;
    return this.#poKolei(kto, async (opisz) => {
      const { obiekt: o } = await this.#g.wez<GrampsOsoba>(dostep, 'people', id);
      opisz(`Usunięto osobę: ${pelnaNazwa(o)}`);
      // Gramps zapomniałby ten wybór na dobre, a cofnięcie by go nie przywróciło.
      if ((await this.#g.osobaStartowa(dostep)) === id) throw new BladZapisu(409, 'To osoba startowa drzewa w Grampsie. Najpierw ustaw tam inną, potem usuń tę.');
      const jego = [...new Set([...o.family_list, ...o.parent_family_list])];
      const zwiazki = await Promise.all(jego.map(async (f) => (await this.#g.wez<GrampsRodzina>(dostep, 'families', f)).obiekt));
      await this.#g.usun(dostep, 'people', id);
      for (const f of zwiazki) {
        const osob = Number(!!f.father_handle) + Number(!!f.mother_handle) + f.child_ref_list.length;
        if (osob <= 2) await this.#usunZwiazek(dostep, f.handle, f.event_ref_list.map((e) => e.ref));
      }
      await this.#usunNiczyje(dostep, o.event_ref_list.map((e) => e.ref));
    });
  }

  async #usunZwiazek(dostep: string, id: string, zdarzenia: string[]): Promise<void> {
    // Związek bez nikogo Gramps kasuje sam.
    if (await this.#jest(dostep, id, 'families')) await this.#g.usun(dostep, 'families', id);
    await this.#usunNiczyje(dostep, zdarzenia);
  }

  async #nowaOsoba(dostep: string, id: string, o: NowaOsoba): Promise<object[]> {
    const { place, nowe } = await this.#miejsce(dostep, o.urMiejsce, '');
    const zdarzenia: object[] = [];
    if (o.ur || place) zdarzenia.push({ _class: 'Event', handle: `${id}u`, type: 'Birth', date: o.ur ?? zapisDaty(0), place, description: '' });
    if (o.nieZyje) zdarzenia.push({ _class: 'Event', handle: `${id}d`, type: 'Death', date: o.zm ?? zapisDaty(0), place: '', description: '' });
    const maUrodziny = !!(o.ur || place);
    return [...(nowe ? [nowe] : []), ...zdarzenia, {
      _class: 'Person', handle: id, gender: { m: 1, k: 0, '?': 2 }[o.plec],
      primary_name: nazwa(o.imie, o.nazwisko, 'Birth Name'), alternate_names: o.poMezu ? [nazwa(o.imie, o.poMezu, 'Married Name')] : [],
      event_ref_list: zdarzenia.map((z) => ({ _class: 'EventRef', ref: (z as { handle: string }).handle, role: 'Primary' })),
      // Gramps przy nowej osobie sam tych numerów nie ustala.
      birth_ref_index: maUrodziny ? 0 : -1, death_ref_index: o.nieZyje ? Number(maUrodziny) : -1,
    }];
  }

  async #nowyFakt(dostep: string, f: Tresc & { u: Komu; klucz: string; typ: string }): Promise<void> {
    const id = `krz${f.klucz}`;
    const o = await this.#wlasciciel(dostep, f.u);
    if (maZdarzenie(o, id)) return;
    if (JEDEN_RAZ.includes(f.typ) && (await this.#zdarzenia(dostep, o)).some((z) => z.type === f.typ)) throw new BladZapisu(409, `${TYPY[f.typ]}: taki wpis już jest. Popraw go zamiast dodawać drugi.`);
    if ('osoba' in f.u) await this.#pilnujZycia(dostep, o, f.typ, f.data, '');
    if (!(await this.#jest(dostep, id, 'events'))) {
      const { place, nowe } = await this.#miejsce(dostep, f.miejsce, '');
      await this.#g.dodajPaczke(dostep, [...(nowe ? [nowe] : []), { _class: 'Event', handle: id, type: f.typ, date: f.data ?? zapisDaty(0), place, description: f.opis }]);
    }
    const [co, kto, role] = 'osoba' in f.u ? (['people', f.u.osoba, 'Primary'] as const) : (['families', f.u.zwiazek, 'Family'] as const);
    await this.#popraw<GrampsOsoba>(dostep, co, kto, (x) => (maZdarzenie(x, id) ? null : { ...x, event_ref_list: [...x.event_ref_list, { _class: 'EventRef', ref: id, role } as { ref: string; role: string }] }));
  }

  /** Imiona do „Ostatnich zmian”: osoba albo para. */
  async #czyj(dostep: string, u: Komu): Promise<string> {
    const osoba = async (id: string) => pelnaNazwa((await this.#g.wez<GrampsOsoba>(dostep, 'people', id)).obiekt);
    if ('osoba' in u) return osoba(u.osoba);
    const { obiekt: f } = await this.#g.wez<GrampsRodzina>(dostep, 'families', u.zwiazek);
    return (await Promise.all([f.father_handle, f.mother_handle].filter((x) => !!x).map((x) => osoba(x!)))).join(', ') || 'rodzice nieznani';
  }

  async #wlasciciel(dostep: string, u: Komu): Promise<{ event_ref_list: { ref: string; role: string }[] }> {
    return (await ('osoba' in u ? this.#g.wez<GrampsOsoba>(dostep, 'people', u.osoba) : this.#g.wez<GrampsRodzina>(dostep, 'families', u.zwiazek))).obiekt;
  }

  #zdarzenia(dostep: string, o: { event_ref_list: { ref: string; role: string }[] }): Promise<GrampsZdarzenie[]> {
    const swoje = o.event_ref_list.filter((e) => e.role === 'Primary' || e.role === 'Family');
    return Promise.all(swoje.map(async (e) => (await this.#g.wez<GrampsZdarzenie>(dostep, 'events', e.ref)).obiekt));
  }

  async #pilnujZycia(dostep: string, o: { event_ref_list: { ref: string; role: string }[] }, typ: string, d: GrampsData | DataGrampsa | null, pomin: string) {
    if (typ !== 'Birth' && typ !== 'Death') return;
    const drugi = (await this.#zdarzenia(dostep, o)).find((z) => z.handle !== pomin && z.type === (typ === 'Birth' ? 'Death' : 'Birth'))?.date;
    if (typ === 'Birth') pilnujLat(d, drugi);
    else pilnujLat(drugi, d);
  }

  /** To samo miejsce wpisane drugi raz wskazuje ten sam wpis. */
  async #miejsce(dostep: string, tytul: string, obecne: string): Promise<{ place: string; nowe?: object }> {
    if (!tytul) return { place: '' };
    const miejsca = await this.#g.lista<GrampsMiejsce>(dostep, 'places');
    const rowne = (m: GrampsMiejsce) => m.title.toLocaleLowerCase('pl') === tytul.toLocaleLowerCase('pl');
    if (miejsca.some((m) => m.handle === obecne && rowne(m))) return { place: obecne };
    const jest = miejsca.find(rowne);
    if (jest) return { place: jest.handle };
    const place = `krz${crypto.randomUUID().replaceAll('-', '')}`;
    return { place, nowe: { _class: 'Place', handle: place, title: tytul, name: { _class: 'PlaceName', value: tytul } } };
  }

  async #jest(dostep: string, id: string, co: 'people' | 'families' | 'events' = 'people'): Promise<boolean> {
    try {
      await this.#g.wez(dostep, co, id);
      return true;
    } catch (e) {
      if (e instanceof BladGrampsa && e.rodzaj === 'brak') return false;
      throw e;
    }
  }

  async #usunNiczyje(dostep: string, zdarzenia: string[]): Promise<void> {
    for (const id of zdarzenia) {
      const { obiekt: z } = await this.#g.wez<{ backlinks?: Record<string, string[]> }>(dostep, 'events', id, 'backlinks=1');
      if (z.backlinks && !Object.values(z.backlinks).some((x) => x.length)) await this.#g.usun(dostep, 'events', id);
    }
  }

  /** Zmiana na świeżym wpisie. Gdy ktoś nas uprzedził, próbujemy na jego wersji. */
  async #popraw<T extends object>(dostep: string, co: 'people' | 'families', id: string, zmien: (o: T) => T | null): Promise<void> {
    for (let proba = 1; ; proba++) {
      const { obiekt: o, wersja } = await this.#g.wez<T>(dostep, co, id);
      const nowy = zmien(o);
      if (!nowy) return;
      try {
        return await this.#g.zmien(dostep, co, id, nowy, wersja);
      } catch (e) {
        if (!(e instanceof BladGrampsa) || e.rodzaj !== 'zmieniono' || proba >= PROB) throw e;
      }
    }
  }
}

function naKonflikt(e: unknown): never {
  if (e instanceof BladGrampsa && e.rodzaj === 'zmieniono') throw new BladZapisu(409, ZMIENIONE);
  throw e;
}

/** Czy któryś z rodziców jest dzieckiem albo dalszym potomkiem któregoś z dzieci. */
export function petla(rodziny: GrampsRodzina[], rodzice: string[], dzieci: string[]): boolean {
  const potomni = new Set(dzieci);
  for (const id of potomni)
    for (const f of rodziny) if (f.father_handle === id || f.mother_handle === id) for (const c of f.child_ref_list) potomni.add(c.ref);
  return rodzice.some((r) => potomni.has(r));
}

/** Zmienia tylko te nazwy, które ktoś ruszył. Nazwisko rodowe i po mężu mogą w Grampsie stać w dowolnej kolejności. */
function noweNazwy(o: GrampsOsoba, n: Nazwiska): Pick<GrampsOsoba, 'primary_name' | 'alternate_names'> {
  const imie = n.imie === BEZ_IMIENIA ? '' : n.imie;
  const wszystkie = [o.primary_name, ...o.alternate_names].map((x) => (x.first_name === o.primary_name.first_name ? { ...x, first_name: imie } : x));
  const ustaw = (i: number, co: string, typ: string) => {
    if (i < 0) wszystkie.push(nazwa(imie, co, typ) as unknown as GrampsNazwa);
    else if (nazwisko(wszystkie[i]!) !== co) wszystkie[i] = { ...wszystkie[i]!, surname_list: nazwa(imie, co, typ).surname_list };
  };
  const mezowskie = o.primary_name.type === 'Married Name' ? 0 : wszystkie.findLastIndex((x) => x.type === 'Married Name');
  const rodowe = mezowskie === 0 ? wszystkie.findIndex((x) => x.type === 'Birth Name') : 0;
  if (n.poMezu) {
    ustaw(mezowskie, n.poMezu, 'Married Name');
    if (rodowe >= 0 || n.nazwisko) ustaw(rodowe, n.nazwisko, 'Birth Name');
  } else {
    if (rodowe < 0) {
      // Jedyna nazwa była po mężu, więc po jej skasowaniu staje się rodową.
      wszystkie[0] = { ...wszystkie[0]!, type: 'Birth Name' };
      ustaw(0, n.nazwisko, 'Birth Name');
    } else {
      ustaw(rodowe, n.nazwisko, 'Birth Name');
      if (mezowskie >= 0) {
        if (mezowskie === 0) wszystkie[0] = wszystkie.splice(rodowe, 1)[0]!;
        else wszystkie.splice(mezowskie, 1);
      }
    }
  }
  const [primary_name, ...alternate_names] = wszystkie as [GrampsNazwa, ...GrampsNazwa[]];
  return { primary_name, alternate_names };
}
