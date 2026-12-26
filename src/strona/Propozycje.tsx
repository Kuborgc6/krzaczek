import { useMemo, useState } from 'preact/hooks';
import type { Zgloszenie } from '../wspolne/typy.ts';
import type { Nawigacja } from './adres.ts';
import { przyjmijPropozycje } from './api.ts';
import { rozpisz } from './propozycje.ts';
import type { Rodzina } from './rodzina.ts';
import { Blad, dzien, useCzynnosc, type Zmiany } from './zgloszenia.tsx';

/** Jedna propozycja. Autor może ją wycofać, administrator widzi porównanie i decyduje. */
export function JednaPropozycja({ r, x, zmiany: z, nav, naKarcie }: { r: Rodzina; x: Zgloszenie; zmiany: Zmiany; nav: Nawigacja; naKarcie?: boolean }) {
  const [pyta, ustawPyta] = useState(false);
  const { czeka, blad, zrob } = useCzynnosc();
  const w = useMemo(() => rozpisz(r, x), [r, x]);
  const przyjmij = () => zrob(async () => {
    try {
      await przyjmijPropozycje(x.id, w.zapis!);
    } finally {
      // Także po odmowie, bo wtedy to, co widać, jest już nieaktualne.
      await z.odswiez().catch(() => {});
      await z.pobierz();
    }
  });
  return (
    <div class="zgl" data-testid="propozycja">
      <b>{w.tytul}</b>
      {w.wiersze.length > 0 && <dl class="porownanie">{w.wiersze.map((y) => (
        <div key={y.pole}><dt>{y.pole}</dt><dd>{y.bylo && <><span class="dla-czytnika">było </span><del>{y.bylo}</del> <span class="dla-czytnika">ma być </span></>}<ins>{y.ma || 'puste'}</ins></dd></div>
      ))}</dl>}
      <p class="sz">{[z.admin ? `Od: ${x.kto}` : 'Czeka na administratora', dzien(x.kiedy)].filter(Boolean).join(', ')}</p>
      {z.admin && w.uwagi.map((u) => <p key={u} class="zolta">{u}</p>)}
      <div class="acts">
        {z.admin && !pyta && w.zapis && <button class="g" disabled={czeka} onClick={() => void przyjmij()}>{czeka ? 'Zapisuję…' : 'Przyjmij'}</button>}
        {z.admin
          ? pyta
            ? <><button class="g zle" disabled={czeka} onClick={() => void zrob(() => z.zamknij(x.id))}>Tak, odrzuć</button><button class="g j" onClick={() => ustawPyta(false)}>Zostaw</button></>
            : <button class="g j" disabled={czeka} onClick={() => ustawPyta(true)}>Odrzuć</button>
          : <button class="g j" disabled={czeka} onClick={() => void zrob(() => z.zamknij(x.id))}>Wycofaj</button>}
        {!pyta && (w.skan
          ? <button class="g j" onClick={() => nav.idz({ osoba: x.cel, skan: w.skan! })}>Zobacz skan</button>
          : !naKarcie && r.jest(x.cel) && <button class="g j" onClick={() => nav.idz({ osoba: x.cel })}>Otwórz</button>)}
      </div>
      <Blad tekst={blad} />
    </div>
  );
}
