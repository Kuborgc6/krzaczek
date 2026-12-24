import { useState } from 'preact/hooks';
import { PoleSzukania, WierszOsoby } from './drobne.tsx';
import type { Rodzina } from './rodzina.ts';

export function Szukaj({ r, onWybor }: { r: Rodzina; onWybor: (id: string) => void }) {
  const [q, ustaw] = useState('');
  const wyniki = r.szukaj(q);
  return (
    <div class="find" onKeyDown={(e) => { if (e.key === 'Escape') ustaw(''); }}>
      <PoleSzukania q={q} podpowiedz="Szukaj osoby" opis="Szukaj po imieniu, nazwisku, także z domu, miejscu lub roku" onZmiana={ustaw} />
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
