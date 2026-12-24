import { useEffect, useState } from 'preact/hooks';

/** Stan ekranu mieszka w adresie, dzięki czemu działa przycisk wstecz telefonu i przeglądarki. */
export type Adres = { ekran: 'drzewo' | 'dokumenty' | 'ustawienia'; co: string; osoba: string; skan: string };

export function czytaj(hash: string): Adres {
  const c = hash.replace(/^#?\/?/, '').split('/').map((x) => { try { return decodeURIComponent(x); } catch { return ''; } });
  const po = (k: string) => { const i = c.indexOf(k, 2); return i > 0 ? (c[i + 1] ?? '') : ''; };
  return { ekran: c[0] === 'dokumenty' || c[0] === 'ustawienia' ? c[0] : 'drzewo', co: c[1] && c[1] !== '-' ? c[1] : '', osoba: po('osoba'), skan: po('skan') };
}
export const zapisz = (a: Adres) =>
  `#/${a.ekran}/${encodeURIComponent(a.co || '-')}${a.osoba ? `/osoba/${encodeURIComponent(a.osoba)}` : ''}${a.skan ? `/skan/${encodeURIComponent(a.skan)}` : ''}`;

const krok = () => (history.state as { krok?: number } | null)?.krok ?? 0;

export function useAdres() {
  const [stan, ustaw] = useState({ adres: czytaj(location.hash), krok: krok() });
  useEffect(() => {
    const zmiana = () => ustaw({ adres: czytaj(location.hash), krok: krok() });
    addEventListener('popstate', zmiana);
    return () => removeEventListener('popstate', zmiana);
  }, []);
  const idz = (zmiany: Partial<Adres>) => {
    const adres = { ...czytaj(location.hash), osoba: '', skan: '', ...zmiany };
    if (zapisz(adres) === location.hash) return;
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
  return { ...stan, idz, podmien, wstecz };
}
export type Nawigacja = ReturnType<typeof useAdres>;
