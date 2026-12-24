import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { Zmiana } from '../wspolne/typy.ts';
import { cofnijZmiane, naZmiane, pobierzKosz, pobierzZmiany } from './api.ts';
import { Blad, useCzynnosc } from './zgloszenia.tsx';

const NA_START = 5;
const DALEJ = 20;
const USUNIETO = /^Usunięto /;

/** Tylko dla administratora. Cofnięcie też jest zmianą, więc pomyłkę w cofaniu naprawia się tak samo. */
export function OstatnieZmiany({ odswiez }: { odswiez: () => Promise<void> }) {
  const [zmiany, ustaw] = useState<Zmiana[] | null>(null);
  const [kosz, ustawKosz] = useState<Zmiana[] | null>(null);
  const [ile, ustawIle] = useState(NA_START);
  const [ileKosza, ustawIleKosza] = useState(NA_START);
  const { czeka, blad, ustawBlad, zrob } = useCzynnosc();
  const [gdzie, ustawGdzie] = useState<'zmiany' | 'kosz'>('zmiany');
  // Jeden wpis ponad to, co widać, mówi, czy są starsze.
  const pobierz = async () => {
    const [z, k] = await Promise.all([pobierzZmiany(ile + 1), pobierzKosz()]);
    ustaw(z);
    ustawKosz(k);
  };
  useEffect(() => {
    const wczytaj = () => void pobierz().catch((e: Error) => ustawBlad(e.message));
    wczytaj();
    return naZmiane(wczytaj);
  }, [ile]);
  const cofnij = (skad: 'zmiany' | 'kosz', id: string) => {
    ustawGdzie(skad);
    void zrob(async () => {
      await cofnijZmiane(id);
      await odswiez().catch(() => {});
    });
  };
  const wiersz = (z: Zmiana, id: string, tekst: string, prawa: ComponentChildren) => (
    <div key={z.id} class="zgl zmiana" data-testid={id}>
      <div><b>{tekst}</b><p class="sz">{z.kto}, {kiedy(new Date(z.kiedy))}</p></div>
      {prawa}
    </div>
  );
  return (
    <>
      <div class="karta">
        <h2>Ostatnie zmiany</h2>
        {zmiany?.length === 0 && <p class="sz">Nikt jeszcze niczego nie zmienił w Krzaczku. Zmian zrobionych prosto w Grampsie tu nie widać.</p>}
        <Blad tekst={gdzie === 'zmiany' ? blad : ''} />
        {zmiany?.slice(0, ile).map((z) => wiersz(z, 'zmiana', z.co, z.cofnieta
          ? <span class="sz">Cofnięte</span>
          : <button class="g j" disabled={czeka} onClick={() => cofnij('zmiany', z.id)}>{z.co.startsWith('Cofnięto: ') ? 'Cofnij cofnięcie' : 'Cofnij'}</button>))}
        {zmiany && zmiany.length > ile && <button class="g j" onClick={() => ustawIle(ile + DALEJ)}>Pokaż starsze zmiany</button>}
      </div>
      <div class="karta">
        <h2>Kosz</h2>
        <p class="sz">{kosz?.length === 0 ? 'Kosz jest pusty.' : 'Usunięte rzeczy czekają tu bez limitu czasu i wracają na swoje miejsce w drzewie.'}</p>
        <Blad tekst={gdzie === 'kosz' ? blad : ''} />
        {kosz?.slice(0, ileKosza).map((z) => wiersz(z, 'kosz', z.co.replace(USUNIETO, '').replace(/^./, (x) => x.toUpperCase()).replace(/^Osobę/, 'Osoba'),
          <button class="g j" disabled={czeka} onClick={() => cofnij('kosz', z.id)}>Przywróć</button>))}
        {kosz && kosz.length > ileKosza && <button class="g j" onClick={() => ustawIleKosza(ileKosza + DALEJ)}>Pokaż starsze w koszu</button>}
      </div>
    </>
  );
}

export const kiedy = (d: Date) => {
  const dzien = d.toDateString() === new Date().toDateString() ? 'dzisiaj'
    : d.toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', ...(d.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) });
  return `${dzien}, ${d.toLocaleTimeString('pl-PL', { hour: 'numeric', minute: '2-digit' })}`;
};
