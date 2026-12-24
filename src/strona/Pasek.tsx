import { useEffect, useState } from 'preact/hooks';
import { cofnijZmiane, naZmiane } from './api.ts';

const WIDAC_S = 20;
type Napis = { tekst: string; zmiana?: string; zostaje?: boolean };

/** Po każdej zmianie daje chwilę na wycofanie się. Później to samo jest w Ustawieniach. */
export function Pasek({ odswiez }: { odswiez: () => Promise<void> }) {
  const [n, ustaw] = useState<Napis | null>(null);
  const [czeka, ustawCzeka] = useState(false);
  useEffect(() => naZmiane((z) => {
    // Uwagi trzeba zdążyć przeczytać, więc nie znikają same.
    if (z.uwagi) ustaw({ tekst: ['Cofnięte.', ...z.uwagi].join(' '), zostaje: z.uwagi.length > 0 });
    else ustaw({ tekst: 'Zapisano.', zmiana: z.id });
  }), []);
  useEffect(() => {
    if (!n || n.zostaje || czeka) return;
    let zostalo = WIDAC_S;
    // Otwarte okno zasłania pasek, więc wtedy czas stoi.
    const t = setInterval(() => { if (!document.querySelector('dialog[open]') && --zostalo <= 0) ustaw(null); }, 1000);
    return () => clearInterval(t);
  }, [n, czeka]);
  const cofnij = async (id: string) => {
    ustawCzeka(true);
    try {
      await cofnijZmiane(id);
      await odswiez().catch(() => {});
    } catch (e) {
      ustaw({ tekst: (e as Error).message, zostaje: true });
    } finally {
      ustawCzeka(false);
    }
  };
  return (
    <div class="pasek" role="status">
      {n && (
        <div data-testid="pasek">
          <p>{n.tekst}</p>
          {n.zmiana && <button class="g j" disabled={czeka} onClick={() => void cofnij(n.zmiana!)}>{czeka ? 'Cofam…' : 'Cofnij'}</button>}
          <button class="g zamknij" onClick={() => ustaw(null)}>Zamknij</button>
        </div>
      )}
    </div>
  );
}
