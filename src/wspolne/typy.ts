import type { Relacja } from './fakty.ts';

export type DataPL = { tekst: string; rok: string; r: number; kolejnosc: number };
export type Fakt = { id: string; zmiana: number; typ: string; data: DataPL | null; miejsce: string; opis: string; dowody?: Dowod[] };
/** Skan, który potwierdza fakt. `aktualny: false` znaczy, że fakt zmienił się po potwierdzeniu. */
export type Dowod = { skan: string; aktualny: boolean };
export type Ramka = [number, number, number, number];
export type Kadr = { id: string; rect: Ramka | null };
export type Plec = 'm' | 'k' | '?';

export type Osoba = {
  id: string;
  zmiana: number;
  imie: string;
  /** Nazwisko do pokazania: po mężu, jeśli jest w Grampsie, inaczej rodowe. */
  nazwisko: string;
  /** Wypełnione tylko wtedy, gdy `nazwisko` jest po mężu. */
  panienskie: string;
  inne: string[];
  plec: Plec;
  ur: Fakt | null;
  zm: Fakt | null;
  nieZyje: boolean;
  fakty: Fakt[];
  /** Identyfikator związku rodziców. */
  rodzice: string | null;
  zwiazki: string[];
  foto: Kadr | null;
};

export type Zwiazek = {
  id: string;
  a: string | null;
  b: string | null;
  slub: Fakt | null;
  rozwod: Fakt | null;
  /** Jest zdarzenie ślubu albo Gramps wprost mówi o małżeństwie. */
  malzenstwo: boolean;
  bezSlubu: boolean;
  koniec: string;
  dzieci: { id: string; adopcja: boolean }[];
};

export type Material = {
  id: string;
  opis: string;
  data: DataPL | null;
  rodzaj: 'zdjecie' | 'dokument';
  mime: string;
  /** `posrednio`: jest tu przez zdarzenie albo ślub, więc podpisu nie zdejmie się przy skanie. */
  osoby: { id: string; rect: Ramka | null; posrednio?: true }[];
  etykiety: string[];
  doOpisania: boolean;
  /** Wersja wpisu, żeby nie nadpisać cudzej zmiany. */
  zmiana: number;
};

/** `foldery`: nazwy etykiet, z których ktoś zrobił własny folder. */
export type Drzewo = { start: string | null; osoby: Osoba[]; zwiazki: Zwiazek[]; materialy: Material[]; foldery: string[] };
/** Własny folder to etykieta i obok niej drugi, pusty znacznik z tym przedrostkiem. */
export const FOLDER = 'krzaczek:folder:';

/** Jedna czynność w Krzaczku, którą można cofnąć. */
export type Zmiana = { id: string; kto: string; kiedy: string; co: string; cofnieta: boolean };

export type RolaDomownika = 'domownik' | 'oglada' | 'wylaczone';
/** Konto w Grampsie. `haslo` i `zmiana` mówią, czy zalogowany administrator może ustawić mu hasło i zmienić rolę. */
export type Domownik = { login: string; imie: string; rola: RolaDomownika | 'administrator' | 'inna'; ja: boolean; haslo: boolean; zmiana: boolean };

export type NowaOsoba = { imie: string; nazwisko: string; poMezu: string; plec: Plec; ur: string; urMiejsce: string; nieZyje: boolean; zm: string };
export type Dodanie = { klucz: string; przy: string; jako: Relacja; zwiazek: string; slub: 'tak' | 'nie' | 'nie wiadomo'; slubData: string; osoba: NowaOsoba | null; istniejaca: string };
/** Czyj jest fakt: osoby albo związku. */
export type Komu = { osoba: string } | { zwiazek: string };
export type TrescFaktu = { data: string; miejsce: string; opis: string };
export type NowyFakt = TrescFaktu & { u: Komu; klucz: string; typ: string };
export type ZmianaDanych = Pick<NowaOsoba, 'imie' | 'nazwisko' | 'poMezu' | 'plec'>;
/** Formularz domownika, który czeka na administratora. `bylo` mówi, co autor widział, gdy go wypełniał. */
export type Propozycja =
  | { co: 'osoba'; dane: Dodanie }
  | { co: 'dane'; dane: Partial<ZmianaDanych>; bylo: Partial<ZmianaDanych> }
  | { co: 'fakt'; dane: NowyFakt }
  | { co: 'poprawka'; fakt: string; u: Komu; dane: Partial<TrescFaktu>; bylo: Partial<TrescFaktu> }
  | { co: 'dowod'; skan: string; fakt: string; u: Komu; bylo: string };

export type Zgloszenie = { id: string; rodzaj: 'skan' | 'osoba' | 'propozycja'; cel: string; kto: string; kiedy: string; tresc: string; propozycja?: Propozycja };
