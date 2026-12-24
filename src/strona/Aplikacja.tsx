import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Drzewo as Dane } from '../wspolne/typy.ts';
import { BladApi, ja, pobierzDrzewo, WEJSCIE_WYGASLO } from './api.ts';
import { useAdres } from './adres.ts';
import { Ikona, Komunikat } from './drobne.tsx';
import { Drzewo, type Typ } from './Drzewo.tsx';
import { Karta } from './Karta.tsx';
import { Logowanie } from './Logowanie.tsx';
import { Rodzina } from './rodzina.ts';
import { Dokumenty, Podglad } from './Skany.tsx';
import { Ustawienia } from './Ustawienia.tsx';

const OSTATNIA = 'krzaczek:osoba';
const ODSWIEZ_PO = 60_000;
const pamiec = {
  wez: () => { try { return localStorage.getItem(OSTATNIA); } catch { return null; } },
  daj: (id: string) => { try { localStorage.setItem(OSTATNIA, id); } catch { /* tryb prywatny */ } },
};
type Stan = { co: 'laduje' } | { co: 'logowanie' } | { co: 'wygaslo'; tekst: string } | { co: 'blad'; tekst: string } | { co: 'gotowe'; login: string; admin: boolean; drzewo: Dane };

export function Aplikacja() {
  const [stan, ustaw] = useState<Stan>({ co: 'laduje' });
  const znak = useRef('');
  const pobrano = useRef(0);

  const wczytaj = async (wTle = false) => {
    if (!wTle) ustaw({ co: 'laduje' });
    try {
      // Pobieramy naraz, ale najpierw pytamy, czy ktoś jest zalogowany.
      const pobieranie = pobierzDrzewo();
      pobieranie.catch(() => {});
      const { login, admin } = await ja();
      const d = await pobieranie;
      pobrano.current = Date.now();
      if (wTle && d.znak === znak.current) return;
      znak.current = d.znak;
      ustaw({ co: 'gotowe', login, admin, drzewo: d.drzewo });
    } catch (e) {
      if (e instanceof BladApi && e.kod === 401) return ustaw({ co: 'logowanie' });
      if (e instanceof BladApi && e.kod === WEJSCIE_WYGASLO) return ustaw({ co: 'wygaslo', tekst: e.message });
      if (wTle) return;
      const tekst = e instanceof BladApi && e.kod !== 503 ? e.message : 'Dane są bezpieczne. Spróbuj za kilka minut.';
      ustaw({ co: 'blad', tekst });
    }
  };
  useEffect(() => { void wczytaj(); }, []);
  const gotowe = stan.co === 'gotowe';
  useEffect(() => {
    if (!gotowe) return;
    const powrot = () => { if (document.visibilityState === 'visible' && Date.now() - pobrano.current > ODSWIEZ_PO) void wczytaj(true); };
    document.addEventListener('visibilitychange', powrot);
    return () => document.removeEventListener('visibilitychange', powrot);
  }, [gotowe]);

  if (stan.co === 'laduje') return <Komunikat tytul="Wczytuję drzewo…" />;
  if (stan.co === 'logowanie') return <Logowanie onWejscie={() => void wczytaj()} />;
  // Przeładowanie całej strony, bo tylko ono pokaże okno Cloudflare.
  if (stan.co === 'wygaslo') {
    return <Komunikat tytul="Trzeba jeszcze raz potwierdzić wejście"><p>{stan.tekst}</p><button class="g" onClick={() => location.reload()}>Wejdź ponownie</button></Komunikat>;
  }
  if (stan.co === 'blad') {
    return <Komunikat tytul="Drzewo jest chwilowo niedostępne"><p>{stan.tekst}</p><button class="g" onClick={() => location.reload()}>Spróbuj ponownie</button></Komunikat>;
  }
  return <Srodek drzewo={stan.drzewo} login={stan.login} admin={stan.admin} onWyloguj={() => ustaw({ co: 'logowanie' })} />;
}

function Srodek({ drzewo, login, admin, onWyloguj }: { drzewo: Dane; login: string; admin: boolean; onWyloguj: () => void }) {
  const r = useMemo(() => new Rodzina(drzewo), [drzewo]);
  const nav = useAdres();
  const { ekran, co, osoba, skan } = nav.adres;
  const [typ, ustawTyp] = useState<Typ>('drzewo');
  const zapamietana = pamiec.wez();
  const srodek = [ekran === 'drzewo' ? co : '', zapamietana, drzewo.start].find((x) => r.jest(x)) ?? null;
  useLayoutEffect(() => {
    if (!srodek || ekran !== 'drzewo') return;
    pamiec.daj(srodek);
    // Pierwszy ekran też musi mieć osobę w adresie, inaczej „wstecz” trafiłoby do ostatnio oglądanej.
    if (co !== srodek) nav.podmien({ co: srodek });
  }, [srodek, ekran, co]);
  const material = skan ? drzewo.materialy.find((m) => m.id === skan) : null;

  const menu = (k: typeof ekran, t: string) => (
    <button class={ekran === k ? 'on' : ''} aria-current={ekran === k ? 'page' : undefined} onClick={() => (k === 'drzewo' ? nav.doDrzewa(srodek ?? '') : nav.idz({ ekran: k, co: '' }))}><Ikona co={k} />{t}</button>
  );
  return (
    <>
      {ekran === 'dokumenty'
        ? <Dokumenty key={co} r={r} folder={co} nav={nav} />
        : ekran === 'ustawienia' ? <Ustawienia nav={nav} login={login} admin={admin} onWyloguj={onWyloguj} />
        : srodek
          ? <Drzewo r={r} srodek={srodek} nav={nav} typ={typ} ustawTyp={ustawTyp} />
          : <Komunikat tytul="Puste drzewo"><p>W drzewie nie ma jeszcze nikogo. Dodaj pierwszą osobę w Grampsie.</p></Komunikat>}
      <nav class="nav" aria-label="Główne menu">{menu('drzewo', 'Drzewo')}{menu('dokumenty', 'Dokumenty')}{menu('ustawienia', 'Ustawienia')}</nav>
      {r.jest(osoba) && <Karta r={r} id={osoba} nav={nav} />}
      {material && <Podglad key={material.id} r={r} m={material} nav={nav} />}
    </>
  );
}
