import { useState } from 'preact/hooks';
import { WierszOsoby } from './drobne.tsx';
import type { Rodzina } from './rodzina.ts';

export function Szukaj({ r, onWybor }: { r: Rodzina; onWybor: (id: string) => void }) {
  const [q, ustaw] = useState('');
  const wyniki = r.szukaj(q);
  return (
    <div class="find" onKeyDown={(e) => { if (e.key === 'Escape') ustaw(''); }}>
      <input class="pole" type="search" autocomplete="off" placeholder="Szukaj osoby" aria-label="Szukaj po imieniu, nazwisku, także z domu, miejscu lub roku"
        value={q} onInput={(e) => ustaw(e.currentTarget.value)} />
      {q.trim() && (
        <div class="hits">
          {wyniki.length
            ? wyniki.map((o) => <WierszOsoby key={o.id} r={r} id={o.id} onClick={() => { ustaw(''); onWybor(o.id); }} />)
            : <p>Nie ma takiej osoby. Sprawdź pisownię albo wpisz samo nazwisko.</p>}
        </div>
      )}
    </div>
  );
}
