import { useMemo, useState } from 'preact/hooks';
import type { Nawigacja } from './adres.ts';
import { Awatar, Ikona, Zakladki } from './drobne.tsx';
import { Plotno, type Pudlo } from './Plotno.tsx';
import { lata, nazwa, type Rodzina } from './rodzina.ts';
import { Szukaj } from './Szukaj.tsx';
import { KOLORY_ZWIAZKOW, ulozDrzewo } from './uklad.ts';
import { ulozWachlarz } from './wachlarz.ts';

export type Typ = 'drzewo' | 'klepsydra' | 'wachlarz';
type Strona = '' | 'm' | 'k';
const NIEBIESKIE = ['#c3def5', '#d0e5f7', '#dcebf9', '#e6f1fa', '#eff6fb'];
const ROZOWE = ['#f8c6d5', '#fad1dd', '#fbdce5', '#fce6ec', '#fdf0f3'];
const osob = (n: number) => `${n} ${n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'osoby' : 'osób'}`;

export function Drzewo({ r, srodek, nav, typ, ustawTyp }: { r: Rodzina; srodek: string; nav: Nawigacja; typ: Typ; ustawTyp: (t: Typ) => void }) {
  const [strona, ustawStrone] = useState<Strona>('');
  const [rozwiniete, ustawRozwiniete] = useState('');
  const [oddalone, ustawOddalone] = useState('');
  const szeroki = typ === 'drzewo' && oddalone === srodek;
  const waski = innerWidth < 700;
  const o = r.osoba(srodek);
  const karta = (id: string) => nav.idz({ osoba: id });
  const stuk = (id: string) => (id === srodek ? karta(id) : nav.idz({ co: id }));

  const uklad = useMemo(
    () => (typ === 'wachlarz' ? null : ulozDrzewo(r, { typ, srodek, strona, rodzenstwoRozwiniete: rozwiniete === srodek, waski, szeroki })),
    [r, typ, srodek, strona, rozwiniete, waski, szeroki],
  );
  const wachlarz = useMemo(() => (typ === 'wachlarz' ? ulozWachlarz(r, srodek, waski) : null), [r, typ, srodek, waski]);

  let pudlo: Pudlo;
  if (wachlarz) pudlo = { x0: -wachlarz.promien - 8, x1: wachlarz.promien + 8, y0: -wachlarz.promien - 8, y1: wachlarz.srodek + 12 };
  else {
    const xs = [...uklad!.karty.map((k) => k.x), ...(uklad!.stos ? [uklad!.stos.x] : [])];
    const ys = uklad!.karty.map((k) => k.y);
    pudlo = { x0: Math.min(...xs) - 70, x1: Math.max(...xs) + 70, y0: Math.min(...ys) - 76, y1: Math.max(...ys) + 86 };
  }
  const poprzedni = nav.krok > 0;

  return (
    <>
      <Plotno pudlo={pudlo} klucz={`${typ}|${srodek}|${strona}`} tryb={typ} onStuk={stuk} onStos={() => ustawRozwiniete(srodek)} onOddal={() => ustawOddalone(srodek)}>
        {uklad && (
          <>
            <svg class="linie" aria-hidden="true">
              {uklad.linie.map((l, i) => <path key={i} d={l.d} stroke={l.kolor} stroke-dasharray={l.przerywana ? '2 9' : undefined} />)}
            </svg>
            {/* Stała kolejność w dokumencie, inaczej przeglądarka przerywa płynne przesunięcia kart. */}
            {[...uklad.karty].sort((a, b) => (a.id < b.id ? -1 : 1)).map((k) => {
              const p = r.osoba(k.id);
              const wybrana = k.id === srodek;
              return (
                <div key={k.id} class={`os ${wybrana ? 'on' : ''}`} data-p={k.id} tabIndex={0} role="button" style={{ transform: `translate(${k.x}px,${k.y}px)` }}
                  aria-label={`${nazwa(p)}, ${lata(p)}${wybrana ? ', otwórz kartę' : k.ukryci ? `, ukryci bliscy: ${k.ukryci}` : ''}`}>
                  <Awatar o={p} strona={k.strona} />
                  <b>{p.imie}</b><span class={p.nazwisko.length > 14 ? 'dlugie' : ''}>{p.nazwisko}</span><small>{lata(p)}</small>
                  {!wybrana && k.ukryci > 0 && <i>+{k.ukryci}</i>}
                </div>
              );
            })}
            {uklad.plakietki.map((p) => (
              <span key={p.x} class="slub" style={{ left: `${p.x}px`, top: `${p.y}px`, background: KOLORY_ZWIAZKOW[p.kolor]![0], color: KOLORY_ZWIAZKOW[p.kolor]![1] }}>{p.tekst}</span>
            ))}
            {uklad.stos && (
              <div class="os stos" data-stos="" tabIndex={0} role="button" style={{ transform: `translate(${uklad.stos.x}px,0)` }}>
                <b>Rodzeństwo</b><span>{osob(uklad.stos.ile)}</span>
              </div>
            )}
          </>
        )}
        {wachlarz && (
          <svg class="linie wachlarz">
            {wachlarz.pola.map((p, i) => {
              const x = p.id ? r.osoba(p.id) : null;
              const kolor = (p.strona === 'm' ? NIEBIESKIE : ROZOWE)[p.pokolenie - 1];
              const wzdluz = p.pokolenie > 3;
              const rozmiar = p.pokolenie > 4 ? 14 : wzdluz ? 15 : 17;
              return (
                <g key={i}>
                  <path class="c" d={p.d} fill={x ? kolor : '#f3e6df'} {...(x && { 'data-p': x.id, tabIndex: 0, role: 'button', 'aria-label': `${nazwa(x)}, ${lata(x)}` })} />
                  {x && (
                    <g transform={`translate(${p.napis.x} ${p.napis.y}) rotate(${p.napis.obrot})`}>
                      <text y={wzdluz ? -9 : -13} font-size={rozmiar} font-weight="700">{skroc(x.imie, wzdluz)}</text>
                      <text y={wzdluz ? 7 : 6} font-size={rozmiar - (wzdluz ? 1 : 2)} font-weight="500">{skroc(x.nazwisko, wzdluz)}</text>
                      <text y={wzdluz ? 22 : 25} font-size={wzdluz ? 13 : 15} fill="#6b5863">{lata(x) === 'data nieznana' ? '' : lata(x)}</text>
                    </g>
                  )}
                </g>
              );
            })}
            <circle class="c" data-p={srodek} tabIndex={0} role="button" aria-label={`${nazwa(o)}, otwórz kartę`} r={wachlarz.srodek} fill="#4b3047" />
            <text y="-6" font-size="19" font-weight="700" class="jasny">{skroc(o.imie, true)}</text>
            <text y="15" font-size="15" class="jasny">{skroc(o.nazwisko, true)}</text>
            <text y="35" font-size="15" class="jasny">{lata(o) === 'data nieznana' ? '' : lata(o)}</text>
            <text x={-wachlarz.promien * 0.66} y="34" font-size="18" font-weight="600" class="miecz">Po mieczu</text>
            <text x={wachlarz.promien * 0.66} y="34" font-size="18" font-weight="600" class="kadz">Po kądzieli</text>
          </svg>
        )}
      </Plotno>

      <header class="gora">
        <div class="pas">
          <Szukaj r={r} onWybor={(id) => nav.idz({ co: id, osoba: id })} />
          <Zakladki<Typ> nazwa="Widok drzewa" wybrana={typ} onWybor={ustawTyp} opcje={[['drzewo', 'Drzewo'], ['klepsydra', 'Klepsydra'], ['wachlarz', 'Wachlarz']]} />
        </div>
        {typ === 'klepsydra' && (
          <div class="strona" role="group" aria-label="Która strona rodziny">
            {([['', 'Obie strony', ''], ['m', 'Po mieczu', 'miecz'], ['k', 'Po kądzieli', 'kadz']] as const).map(([k, t, c]) => (
              <button key={k} class={`chip ${c} ${strona === k ? 'on' : ''}`} aria-pressed={strona === k} onClick={() => ustawStrone(k)}>{t}</button>
            ))}
          </div>
        )}
      </header>

      <div class="mini" data-testid="mini">
        {poprzedni && <button class="kolko" aria-label="Wróć do poprzedniego widoku" onClick={() => nav.wstecz({})}><Ikona co="wstecz" /></button>}
        <div class="t"><b>{nazwa(o)}</b><small>{[r.dopisek(srodek), lata(o)].filter(Boolean).join(', ')}</small></div>
        <button class="g" onClick={() => karta(srodek)}>Otwórz</button>
      </div>
    </>
  );
}
/** W wachlarzu miejsca jest mało: pierwsze imię i skrót bardzo długich nazwisk. Pełne są w karcie. */
const skroc = (s: string, ciasno: boolean) => {
  const max = ciasno ? 12 : 16;
  const x = s.length > max ? s.split(' ')[0]! : s;
  return x.length > max ? `${x.slice(0, max - 1)}…` : x;
};
