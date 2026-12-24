import { useEffect, useState } from 'preact/hooks';

/** Stan ekranu mieszka w adresie, dzięki czemu działa przycisk wstecz telefonu i przeglądarki. */
export type Adres = { ekran: 'drzewo' | 'dokumenty' | 'dodaj' | 'ustawienia'; co: string; osoba: string; skan: string; forma: string };

export function czytaj(hash: string): Adres {
  const c = hash.replace(/^#?\/?/, '').split('/').map((x) => { try { return decodeURIComponent(x); } catch { return ''; } });
  const po = (k: string) => { const i = c.indexOf(k, 2); return i > 0 ? (c[i + 1] ?? '') : ''; };
  return { ekran: c[0] === 'dokumenty' || c[0] === 'dodaj' || c[0] === 'ustawienia' ? c[0] : 'drzewo', co: c[1] && c[1] !== '-' ? c[1] : '', osoba: po('osoba'), skan: po('skan'), forma: po('forma') };
}
export const zapisz = (a: Adres) =>
  `#/${a.ekran}/${encodeURIComponent(a.co || '-')}${a.osoba ? `/osoba/${encodeURIComponent(a.osoba)}` : ''}${a.skan ? `/skan/${encodeURIComponent(a.skan)}` : ''}${a.forma ? `/forma/${encodeURIComponent(a.forma)}` : ''}`;

/** Kolejna osoba na tym samym ekranie to nadal ten sam ekran, więc „wstecz” jej nie liczy. */
const ekranu = (a: Adres) => [a.ekran, a.ekran === 'dokumenty' ? a.co : '', !!a.osoba, !!a.skan, a.forma].join('|');

const krok = () => (history.state as { krok?: number } | null)?.krok ?? 0;

export function useAdres() {
  const [stan, ustaw] = useState({ adres: czytaj(location.hash), krok: krok() });
  useEffect(() => {
    const zmiana = () => ustaw({ adres: czytaj(location.hash), krok: krok() });
    addEventListener('popstate', zmiana);
    return () => removeEventListener('popstate', zmiana);
  }, []);
  const idz = (zmiany: Partial<Adres>) => {
    const teraz = czytaj(location.hash);
    const adres = { ...teraz, osoba: '', skan: '', forma: '', ...zmiany };
    if (zapisz(adres) === location.hash) return;
    if (ekranu(adres) === ekranu(teraz)) return podmien(adres);
    history.pushState({ krok: krok() + 1 }, '', zapisz(adres));
    ustaw({ adres, krok: krok() });
  };
  const podmien = (zmiany: Partial<Adres>) => {
    const adres = { ...czytaj(location.hash), ...zmiany };
    history.replaceState(history.state, '', zapisz(adres));
    ustaw({ adres, krok: krok() });
  };
  /** Wraca o krok, a gdy ktoś wszedł prosto z linku, zamyka to, co leży na wierzchu. */
  const wstecz = (zapasowy: Partial<Adres>) => {
    if (krok() > 0) return history.back();
    podmien(zapasowy);
  };
  /** Drzewo leży na samym dole: powrót do niego kasuje przebytą drogę. */
  const doDrzewa = (co?: string) => {
    const a = czytaj(location.hash);
    const cel: Adres = { ekran: 'drzewo', co: co ?? (a.ekran === 'drzewo' ? a.co : ''), osoba: '', skan: '', forma: '' };
    if (!krok()) return podmien(cel);
    addEventListener('popstate', () => podmien(cel), { once: true });
    history.go(-krok());
  };
  return { ...stan, idz, podmien, wstecz, doDrzewa };
}
export type Nawigacja = ReturnType<typeof useAdres>;
