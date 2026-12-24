import { useEffect, useState } from 'preact/hooks';
import type { Zmiana } from '../wspolne/typy.ts';
import { cofnijZmiane, pobierzZmiany } from './api.ts';
import { Blad, useCzynnosc } from './zgloszenia.tsx';

const NA_START = 5;

/** Tylko dla administratora. Cofnięcie też jest zmianą, więc pomyłkę w cofaniu naprawia się tak samo. */
export function OstatnieZmiany({ odswiez }: { odswiez: () => Promise<void> }) {
  const [zmiany, ustaw] = useState<Zmiana[] | null>(null);
  const [wszystkie, ustawWszystkie] = useState(false);
  const { czeka, blad, ustawBlad, zrob } = useCzynnosc();
  const pobierz = async () => ustaw(await pobierzZmiany());
  useEffect(() => { pobierz().catch((e: Error) => ustawBlad(e.message)); }, []);
  const cofnij = (id: string) => zrob(async () => {
    try {
      await cofnijZmiane(id);
      await odswiez().catch(() => {});
    } finally {
      await pobierz().catch(() => {});
    }
  });
  return (
    <div class="karta">
      <h2>Ostatnie zmiany</h2>
      {zmiany?.length === 0 && <p class="sz">Nikt jeszcze niczego nie zmienił w Krzaczku. Zmian zrobionych prosto w Grampsie tu nie widać.</p>}
      <Blad tekst={blad} />
      {zmiany?.slice(0, wszystkie ? undefined : NA_START).map((z) => (
        <div key={z.id} class="zgl zmiana" data-testid="zmiana">
          <div><b>{z.co}</b><p class="sz">{z.kto}, {kiedy(new Date(z.kiedy))}</p></div>
          {z.cofnieta
            ? <span class="sz">Cofnięte</span>
            : <button class="g j" disabled={czeka} onClick={() => void cofnij(z.id)}>{z.co.startsWith('Cofnięto: ') ? 'Cofnij cofnięcie' : 'Cofnij'}</button>}
        </div>
      ))}
      {!wszystkie && zmiany && zmiany.length > NA_START && <button class="g j" onClick={() => ustawWszystkie(true)}>Pokaż starsze</button>}
    </div>
  );
}

export const kiedy = (d: Date) => {
  const dzien = d.toDateString() === new Date().toDateString() ? 'dzisiaj' : d.toLocaleDateString('pl-PL', { day: 'numeric', month: 'long' });
  return `${dzien}, ${d.toLocaleTimeString('pl-PL', { hour: 'numeric', minute: '2-digit' })}`;
};
