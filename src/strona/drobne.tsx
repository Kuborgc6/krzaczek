import type { Nawigacja } from './adres.ts';
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { czytajDate, naPolski } from '../wspolne/daty.ts';
import type { Kadr, Osoba } from '../wspolne/typy.ts';
import { NIE_WCZYTANO, plik, powodBraku } from './api.ts';
import { lata, nazwa, type Rodzina } from './rodzina.ts';

const IKONY = {
  drzewo: <><circle cx="12" cy="5" r="2.6" /><circle cx="6" cy="18" r="2.6" /><circle cx="18" cy="18" r="2.6" /><path d="M12 7.6V12M6 15.4V12h12v3.4" /></>,
  dokumenty: <path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  dom: <path d="M4 11.5 12 4.5l8 7M6 10v9.5h4.5V14h3v5.5H18V10" />,
  wstecz: <path d="m14.5 5-7 7 7 7" />,
  zamknij: <path d="M6 6l12 12M18 6 6 18" />,
  ustawienia: <><path d="M4 7h9M19 7h1M4 17h1M11 17h9" /><circle cx="16" cy="7" r="2.6" /><circle cx="8" cy="17" r="2.6" /></>,
  szukaj: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.5 15.5 5 5" /></>,
  popraw: <path d="M5 19l1-4L16.5 4.5l3 3L9 18z" />,
  ptaszek: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  wKole: <><circle cx="12" cy="12" r="9.5" /><path d="m7.600 12.400 3 3 5.800-6.300" /></>,
  pytajnik: <><circle cx="12" cy="12" r="9.5" /><path d="M9.500 9.700a2.500 2.500 0 1 1 3.700 2.200c-.8.450-1.200.9-1.200 1.800" /><path d="M12 16.600v.1" /></>,
  calosc: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />,
};
export const Ikona = ({ co }: { co: keyof typeof IKONY }) => <svg class="ik" viewBox="0 0 24 24" aria-hidden="true">{IKONY[co]}</svg>;

/** Twarz wycięta ze skanu według ramki z Grampsa, a bez zdjęcia inicjały. */
export function Awatar({ o, strona = '' }: { o: Osoba; strona?: string }) {
  const [stan, ustaw] = useState<{ id: string; styl?: Record<string, string>; blad?: boolean }>({ id: '' });
  const f = o.foto;
  const moj = stan.id === f?.id ? stan : null;
  return (
    <span class={`av ${strona}`} aria-hidden="true">
      {f && !moj?.blad
        ? <img key={f.id} src={plik(f.id, 'miniatura')} alt="" loading="lazy" draggable={false} style={moj?.styl}
            onLoad={(e) => ustaw({ id: f.id, styl: kadruj(e.currentTarget, f.rect) })} onError={() => ustaw({ id: f.id, blad: true })} />
        : [o.imie, o.nazwisko].map((x) => [...x][0] ?? '').join('')}
    </span>
  );
}
function kadruj(img: HTMLImageElement, r: Kadr['rect']): Record<string, string> | undefined {
  const { naturalWidth: w, naturalHeight: h } = img;
  if (!r || !w || !h) return undefined;
  const bok = Math.min(w, h, Math.max(((r[2] - r[0]) / 100) * w, ((r[3] - r[1]) / 100) * h));
  if (bok <= 0) return undefined;
  const od = (a: number, b: number, dl: number) => Math.min(dl - bok, Math.max(0, ((a + b) / 200) * dl - bok / 2));
  const p = (x: number) => `${(x / bok) * 100}%`;
  return { width: p(w), height: p(h), left: `-${p(od(r[0], r[2], w))}`, top: `-${p(od(r[1], r[3], h))}` };
}

export function WierszOsoby({ r, id, rola, widoczni, onClick }: { r: Rodzina; id: string; rola?: string; widoczni?: string[]; onClick: () => void }) {
  const o = r.osoba(id);
  return (
    <button type="button" class="rz" onClick={onClick}>
      <Awatar o={o} />
      <span class="t"><b>{nazwa(o)}</b><small>{[rola, r.dopisek(id, widoczni), lata(o)].filter(Boolean).join(', ')}</small></span>
    </button>
  );
}

export function Obraz({ id, rodzaj, opis }: { id: string; rodzaj: 'miniatura' | 'duza'; opis: string }) {
  const [brak, ustaw] = useState('');
  useEffect(() => {
    if (brak !== NIE_WCZYTANO) return;
    const t = setTimeout(() => ustaw(''), 15_000);
    return () => clearTimeout(t);
  }, [brak]);
  if (brak) return <span class="brak">{brak}</span>;
  return <img src={plik(id, rodzaj)} alt={opis || 'Skan bez opisu'} loading={rodzaj === 'miniatura' ? 'lazy' : 'eager'} onError={() => void powodBraku(plik(id, rodzaj)).then(ustaw)} />;
}

export const Dom = ({ nav, jasny }: { nav: Nawigacja; jasny?: boolean }) => (
  <button class={`kolko ${jasny ? '' : 'bialy'}`} aria-label="Wróć do drzewa" onClick={() => nav.doDrzewa()}><Ikona co="dom" /></button>
);

export const PoleSzukania = ({ q, podpowiedz, opis, onZmiana }: { q: string; podpowiedz: string; opis: string; onZmiana: (q: string) => void }) => (
  <div class="lupa">
    <Ikona co="szukaj" />
    <input class="pole" type="search" autocomplete="off" placeholder={podpowiedz} aria-label={opis} value={q} onInput={(e) => onZmiana(e.currentTarget.value)} />
  </div>
);

export const Zakladki = <T extends string>({ nazwa, wybrana, opcje, onWybor }: { nazwa: string; wybrana: T; opcje: [T, string][]; onWybor: (t: T) => void }) => (
  <div class="tabs" role="group" aria-label={nazwa}>
    {opcje.map(([k, t]) => <button key={k} type="button" class={k === wybrana ? 'on' : ''} aria-pressed={k === wybrana} onClick={() => onWybor(k)}>{t}</button>)}
  </div>
);

/** Od razu mówi, jak zrozumieliśmy datę. `bylo` to data, której nikt jeszcze nie ruszył. */
export function PoleDaty({ id, etykieta = 'Kiedy', data, bylo = '', onZmiana }: { id: string; etykieta?: string; data: string; bylo?: string; onZmiana: (d: string) => void }) {
  const ruszona = data.trim() !== bylo;
  const d = data.trim() ? naPolski(czytajDate(data)) : null;
  return (
    <>
      <label class="f" for={id}>{etykieta}</label>
      <input class="in" id={id} autocomplete="off" placeholder="np. 1950, ok. 1950, 12 maja 1950" value={data} aria-describedby={`${id}-jak`} onInput={(e) => onZmiana(e.currentTarget.value)} />
      <p class="sz" id={`${id}-jak`}>{!ruszona ? 'Nie wiesz dokładnie? Wpisz „ok. 1950” albo „lata 50.”.' : !data.trim() ? 'Zapisze się bez daty.' : d ? `Zapisze się: ${d.tekst}` : 'Tej daty jeszcze nie rozumiem.'}</p>
    </>
  );
}
export const ZLA_DATA = 'Nie rozumiem tej daty. Wpisz na przykład „12 maja 1920”, „1920” albo „ok. 1920”.';
export const zlaData = (d: string) => !!d.trim() && !naPolski(czytajDate(d));

export const Komunikat = ({ tytul, children }: { tytul: string; children?: ComponentChildren }) => (
  <main class="komunikat"><h1>{tytul}</h1>{children}</main>
);
