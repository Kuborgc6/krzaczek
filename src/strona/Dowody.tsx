import { useState } from 'preact/hooks';
import type { Fakt, Material } from '../wspolne/typy.ts';
import type { Nawigacja } from './adres.ts';
import { potwierdzFakt } from './api.ts';
import { faktyOsob, faktySkanu, opisFaktu, stanDowodu, type FaktOsoby } from './dowody.ts';
import { Ikona } from './drobne.tsx';
import type { Rodzina } from './rodzina.ts';
import { Blad, useCzynnosc, type Zmiany } from './zgloszenia.tsx';

/** Zielony ptaszek przy potwierdzonym fakcie. Dotknięcie pokazuje dokument. */
export function Ptaszek({ f, id, nav }: { f: Fakt | null; id: string; nav: Nawigacja }) {
  const d = f?.dowody?.find((x) => x.aktualny) ?? f?.dowody?.[0];
  if (!f || !d) return null;
  const co = `${d.aktualny ? 'Potwierdzone skanem' : 'Sprawdź z dokumentem'}: ${f.typ}`;
  return <button class={`kolko maly ptaszek ${d.aktualny ? '' : 'spr'}`} aria-label={co} title={co} onClick={() => nav.idz({ osoba: id, skan: d.skan })}><Ikona co={d.aktualny ? 'ptaszek' : 'pytajnik'} /></button>;
}

/** Przy opisywaniu skanu: które fakty podpisanych osób on potwierdza. */
export function CoPotwierdza({ r, m, osoby, wybrane, admin, dokument, onZmiana }: {
  r: Rodzina; m: Material; osoby: string[]; wybrane: string[]; admin: boolean; dokument: boolean; onZmiana: (ids: string[]) => void;
}) {
  const [otwarte, otworz] = useState(false);
  if (!otwarte && !dokument && !wybrane.length) return <button type="button" class="g j" onClick={() => otworz(true)}>Potwierdza datę lub fakt</button>;
  const grupy = new Map<string, FaktOsoby[]>();
  for (const x of faktyOsob(r, osoby)) grupy.set(x.czyj, [...(grupy.get(x.czyj) ?? []), x]);
  return (
    <>
      <span class="f">Co potwierdza ten skan</span>
      <p class="sz">{grupy.size ? `Zaznacz to, co widać w dokumencie.${admin ? '' : ' Administrator sprawdzi i wtedy przy fakcie pojawi się zielony ptaszek.'}`
        : osoby.length ? 'Podpisane osoby nie mają jeszcze wpisanych dat ani faktów.' : 'Najpierw podpisz osobę, której dotyczy ten skan.'}</p>
      {[...grupy].map(([czyj, fakty]) => (
        <div key={czyj}>
          <p class="sz">{czyj}</p>
          <div class="chipy" role="group" aria-label={czyj}>
            {fakty.map(({ f }) => {
              const tak = wybrane.includes(f.id);
              const d = stanDowodu(f, m.id);
              return (
                <button key={f.id} type="button" class={`chip ${tak ? 'on' : 'jasny'} lamany`} aria-pressed={tak} disabled={!admin && !!d}
                  onClick={() => onZmiana(tak ? wybrane.filter((x) => x !== f.id) : [...wybrane, f.id])}>
                  {tak && <Ikona co="ptaszek" />}{opisFaktu(f)}{tak && d && !d.aktualny && ' (do sprawdzenia)'}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </>
  );
}

/** W podglądzie skanu: co potwierdza i co po zmianie w drzewie trzeba obejrzeć jeszcze raz. */
export function Potwierdza({ r, m, zmiany }: { r: Rodzina; m: Material; zmiany: Zmiany | null }) {
  const { czeka, blad, zrob } = useCzynnosc();
  const fakty = faktySkanu(r, m.id);
  if (!fakty.length) return null;
  return (
    <div>
      <h3>Potwierdza</h3>
      {fakty.map(({ f, u, czyj }) => {
        const ok = stanDowodu(f, m.id)!.aktualny;
        return (
          <div key={f.id} data-testid="dowod">
            <p class={`dowod ${ok ? '' : 'spr'}`}><Ikona co={ok ? 'ptaszek' : 'pytajnik'} /><span>{opisFaktu(f)}<small>{czyj}</small></span></p>
            {!ok && <div class="zolta">
              <p>Ten wpis zmienił się po potwierdzeniu. {zmiany?.admin ? 'Sprawdź, czy zgadza się z dokumentem.' : 'Administrator sprawdzi, czy zgadza się z dokumentem.'}</p>
              {zmiany?.admin && <div class="acts"><button type="button" class="g" disabled={czeka} onClick={() => void zrob(async () => {
                try { await potwierdzFakt({ skan: m.id, u, fakt: f.id, zmiana: f.zmiana, ma: true }); } finally { await zmiany.odswiez().catch(() => {}); }
              })}>Nadal się zgadza</button></div>}
            </div>}
          </div>
        );
      })}
      <Blad tekst={blad} />
    </div>
  );
}
