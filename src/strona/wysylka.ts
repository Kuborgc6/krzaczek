import { useEffect, useRef, useState } from 'preact/hooks';
import { PLIK_MB } from '../wspolne/pliki.ts';
import { BladApi, wyslijSkan, type Gdzie } from './api.ts';

export type Wysylany = { nr: number; plik: File; gdzie: Gdzie; stan: 'czeka' | 'idzie' | 'gotowe' | 'byl' | 'blad'; id: string; blad: string };

/** Pliki idą jeden po drugim i żyją ponad ekranami, więc w trakcie można oglądać drzewo. */
export function useWysylka(poWszystkim: () => Promise<void>) {
  const [pliki, ustaw] = useState<Wysylany[]>([]);
  const kolejka = useRef<Wysylany[]>([]);
  const pracuje = useRef(false);
  const [trwa, ustawTrwa] = useState(false);
  const po = useRef(poWszystkim);
  po.current = poWszystkim;

  const pokaz = () => ustaw([...kolejka.current]);
  const zmien = (nr: number, co: Partial<Wysylany>) => {
    kolejka.current = kolejka.current.map((p) => (p.nr === nr ? { ...p, ...co } : p));
    pokaz();
  };
  const pracuj = async () => {
    if (pracuje.current) return;
    pracuje.current = true;
    ustawTrwa(true);
    try {
      for (;;) {
        for (let p; (p = kolejka.current.find((x) => x.stan === 'czeka')); ) {
          zmien(p.nr, { stan: 'idzie' });
          try {
            if (p.plik.size > PLIK_MB * 1024 * 1024) throw new BladApi(413, `Plik jest za duży. Największy może mieć ${PLIK_MB} MB.`);
            const { id, byl } = await wyslijSkan(p.plik, p.gdzie);
            zmien(p.nr, { stan: byl ? 'byl' : 'gotowe', id });
          } catch (e) {
            zmien(p.nr, { stan: 'blad', blad: (e as Error).message });
          }
        }
        if (kolejka.current.some((x) => x.id)) await po.current().catch(() => {});
        if (!kolejka.current.some((x) => x.stan === 'czeka')) return;
      }
    } finally {
      pracuje.current = false;
      ustawTrwa(false);
    }
  };
  useEffect(() => {
    if (!trwa) return;
    const pytaj = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener('beforeunload', pytaj);
    return () => removeEventListener('beforeunload', pytaj);
  }, [trwa]);

  return {
    pliki, trwa,
    dodaj: (nowe: File[], gdzie: Gdzie) => {
      if (!nowe.length) return;
      // Skończona partia znika, gdy zaczyna się następna.
      const stare = pracuje.current ? kolejka.current : [];
      const od = (kolejka.current.at(-1)?.nr ?? 0) + 1;
      kolejka.current = [...stare, ...nowe.map((plik, i): Wysylany => ({ nr: od + i, plik, gdzie, stan: 'czeka', id: '', blad: '' }))];
      pokaz();
      void pracuj();
    },
    ponow: () => {
      kolejka.current = kolejka.current.map((p) => (p.stan === 'blad' ? { ...p, stan: 'czeka', blad: '' } : p));
      pokaz();
      void pracuj();
    },
  };
}
export type Wysylka = ReturnType<typeof useWysylka>;
