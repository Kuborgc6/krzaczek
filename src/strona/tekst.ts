/** Wielkość tekstu wybrana na tym urządzeniu. Paski i karty są w rem, więc rosną razem z nią. */
export const ROZMIARY = { maly: ['Mały', 12.5], sredni: ['Średni', 14], duzy: ['Duży', 16], najwiekszy: ['Największy', 18] } as const;
export type Rozmiar = keyof typeof ROZMIARY;
const KLUCZ = 'krzaczek:tekst';

export function rozmiar(): Rozmiar {
  let r: string | null = null;
  try { r = localStorage.getItem(KLUCZ); } catch { /* tryb prywatny */ }
  return r && r in ROZMIARY ? (r as Rozmiar) : 'sredni';
}
export const zastosuj = (r: Rozmiar) => { document.documentElement.style.fontSize = `${ROZMIARY[r][1]}px`; };
export function zapamietaj(r: Rozmiar) {
  zastosuj(r);
  try { localStorage.setItem(KLUCZ, r); } catch { /* tryb prywatny: do zamknięcia strony */ }
}
/** Mnożnik przybliżenia drzewa, 1 dla średniego. */
export const skala = () => ROZMIARY[rozmiar()][1] / ROZMIARY.sredni[1];
