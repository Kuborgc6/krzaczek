export type DataPL = { tekst: string; rok: string; r: number; kolejnosc: number };
export type Fakt = { id: string; zmiana: number; typ: string; data: DataPL | null; miejsce: string; opis: string };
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

export type Drzewo = { start: string | null; osoby: Osoba[]; zwiazki: Zwiazek[]; materialy: Material[] };

/** Jedna czynność w Krzaczku, którą można cofnąć. */
export type Zmiana = { id: string; kto: string; kiedy: string; co: string; cofnieta: boolean };

export type Zgloszenie = { id: string; rodzaj: 'skan' | 'osoba'; cel: string; kto: string; kiedy: string; tresc: string };
