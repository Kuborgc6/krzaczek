import { czytaj, zapisz } from './adres.ts';

const wpis = (klucz: string) => ({
  wez: () => { try { return localStorage.getItem(klucz) ?? ''; } catch { return ''; } },
  daj: (id: string) => { try { if (id) localStorage.setItem(klucz, id); else localStorage.removeItem(klucz); } catch { /* tryb prywatny */ } },
});
export const ostatnia = wpis('krzaczek:osoba');
export const naStart = wpis('krzaczek:start');

/**
 * Nowe wejście otwiera drzewo na wybranej osobie, nawet gdy ikona na telefonie pamięta stary adres.
 * Odświeżenie strony i link do karty albo skanu zostają tam, gdzie były.
 */
export function otworzNaStart(): void {
  const id = naStart.wez();
  const a = czytaj(location.hash);
  const [wejscie] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  if (id && wejscie?.type === 'navigate' && a.ekran === 'drzewo' && !a.osoba && !a.skan) history.replaceState(history.state, '', zapisz({ ...a, co: id }));
}
