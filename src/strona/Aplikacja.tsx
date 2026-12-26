import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Drzewo as Dane } from '../wspolne/typy.ts';
import { BladApi, ja, pobierzDrzewo, WEJSCIE_WYGASLO } from './api.ts';
import { useAdres } from './adres.ts';
import { Ikona, Komunikat } from './drobne.tsx';
import { Dodaj } from './Dodaj.tsx';
import { Drzewo, type Typ } from './Drzewo.tsx';
import { useKomputer } from './ekran.ts';
import { Forma } from './Forma.tsx';
import { Karta } from './Karta.tsx';
import { Logowanie } from './Logowanie.tsx';
import { Pasek } from './Pasek.tsx';
import { ostatnia, otworzNaStart } from './pamiec.ts';
import { Rodzina } from './rodzina.ts';
import { Dokumenty, Podglad } from './Skany.tsx';
import { Ustawienia } from './Ustawienia.tsx';
import { useWysylka } from './wysylka.ts';
import { useZgloszenia, type Zmiany } from './zgloszenia.tsx';

const ODSWIEZ_PO = 60_000;
type Gotowe = { login: string; admin: boolean; zapis: boolean; wersja: string; drzewo: Dane; pobrano: number };
type Stan = { co: 'laduje' } | { co: 'logowanie' } | { co: 'wygaslo'; tekst: string } | { co: 'blad'; tekst: string } | { co: 'gotowe' } & Gotowe;

export function Aplikacja() {
  const [stan, ustaw] = useState<Stan>({ co: 'laduje' });
  const znak = useRef('');
  const pobrano = useRef(0);

  const koniecWejscia = (e: unknown) => {
    if (!(e instanceof BladApi) || (e.kod !== 401 && e.kod !== WEJSCIE_WYGASLO)) return false;
    ustaw(e.kod === 401 ? { co: 'logowanie' } : { co: 'wygaslo', tekst: e.message });
    return true;
  };
  /** Na życzenie z Ustawień. Błąd pokazuje ten, kto prosił, a dotychczasowe drzewo zostaje. */
  const odswiez = async () => {
    try {
      const d = await pobierzDrzewo(true);
      pobrano.current = Date.now();
      const inne = d.znak !== znak.current;
      znak.current = d.znak;
      ustaw((s) => (s.co === 'gotowe' ? { ...s, pobrano: d.pobrano, drzewo: inne ? d.drzewo : s.drzewo } : s));
    } catch (e) {
      if (!koniecWejscia(e)) throw e;
    }
  };
  const wczytaj = async (wTle = false) => {
    if (!wTle) ustaw({ co: 'laduje' });
    try {
      // Pobieramy naraz, ale najpierw pytamy, czy ktoś jest zalogowany.
      const pobieranie = pobierzDrzewo();
      pobieranie.catch(() => {});
      const kto = await ja();
      const d = await pobieranie;
      pobrano.current = Date.now();
      if (wTle && d.znak === znak.current) return ustaw((s) => (s.co === 'gotowe' ? { ...s, pobrano: d.pobrano } : s));
      znak.current = d.znak;
      if (!wTle) otworzNaStart();
      ustaw({ co: 'gotowe', ...kto, drzewo: d.drzewo, pobrano: d.pobrano });
    } catch (e) {
      if (koniecWejscia(e)) return;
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
  return <Srodek {...stan} onOdswiez={odswiez} onWyloguj={() => ustaw({ co: 'logowanie' })} />;
}

function Srodek({ drzewo, login, admin, zapis, wersja, pobrano, onOdswiez, onWyloguj }: Gotowe & { onOdswiez: () => Promise<void>; onWyloguj: () => void }) {
  const r = useMemo(() => new Rodzina(drzewo), [drzewo]);
  const nav = useAdres();
  const zgl = useZgloszenia(zapis, pobrano);
  const zmiany: Zmiany | null = zapis ? { login, admin, odswiez: onOdswiez, ...zgl } : null;
  const wysylka = useWysylka(onOdswiez);
  const { co, osoba, skan, forma } = nav.adres;
  const ekran = nav.adres.ekran === 'dodaj' && !zapis ? 'drzewo' : nav.adres.ekran;
  const [typ, ustawTyp] = useState<Typ>('drzewo');
  // Na komputerze drzewo stoi obok karty, więc idzie za osobą, którą ona pokazuje.
  const obok = useKomputer() && ekran === 'drzewo' && r.jest(osoba);
  const srodek = [obok ? osoba : '', ekran === 'drzewo' ? co : '', ostatnia.wez(), drzewo.start].find((x) => r.jest(x)) ?? null;
  useLayoutEffect(() => {
    if (!srodek || ekran !== 'drzewo') return;
    ostatnia.daj(srodek);
    // Pierwszy ekran też musi mieć osobę w adresie, inaczej „wstecz” trafiłoby do ostatnio oglądanej.
    if (co !== srodek) nav.podmien({ co: srodek });
  }, [srodek, ekran, co]);
  const material = skan ? drzewo.materialy.find((m) => m.id === skan) : null;

  // „Dodaj” otwiera się z Dokumentów i do nich należy.
  const wMenu = ekran === 'dodaj' ? 'dokumenty' : ekran;
  const menu = (k: 'drzewo' | 'dokumenty' | 'ustawienia', t: string) => (
    <button class={wMenu === k ? 'on' : ''} aria-current={wMenu === k ? 'page' : undefined} onClick={() => (k === 'drzewo' ? nav.doDrzewa(srodek ?? '') : nav.idz({ ekran: k, co: '' }))}><Ikona co={k} />{t}{k === 'ustawienia' && admin && zgl.zgloszenia.length > 0 && <span class="licznik" aria-label={`zgłoszenia: ${zgl.zgloszenia.length}`}>{zgl.zgloszenia.length}</span>}</button>
  );
  return (
    <>
      {ekran === 'dokumenty'
        ? <Dokumenty key={co} r={r} folder={co} nav={nav} zmiany={zmiany} />
        : ekran === 'dodaj' ? <Dodaj r={r} nav={nav} osoba={co} wysylka={wysylka} />
        : ekran === 'ustawienia' ? <Ustawienia r={r} nav={nav} login={login} admin={admin} wersja={wersja} pobrano={pobrano} onOdswiez={onOdswiez} onWyloguj={onWyloguj} zmiany={zmiany} />
        : srodek
          ? <Drzewo r={r} srodek={srodek} nav={nav} typ={typ} ustawTyp={ustawTyp} obok={obok} />
          : <Komunikat tytul="Puste drzewo"><p>W drzewie nie ma jeszcze nikogo. Dodaj pierwszą osobę w Grampsie.</p></Komunikat>}
      <nav class="nav" aria-label="Główne menu"><button class="logo" onClick={() => nav.doDrzewa(srodek ?? '')}><img src="/ikona.svg" alt="" />Krzaczek</button>{menu('drzewo', 'Drzewo')}{menu('dokumenty', 'Dokumenty')}{menu('ustawienia', 'Ustawienia')}</nav>
      {r.jest(osoba) && <Karta r={r} id={osoba} nav={nav} zmiany={zmiany} obok={obok} />}
      {forma && !material && zmiany && r.jest(osoba) && <Forma key={`${osoba}/${forma}`} r={r} id={osoba} forma={forma} nav={nav} odswiez={onOdswiez} zaproponuj={zmiany.admin ? null : (p) => zmiany.zaproponuj(osoba, p)} />}
      {material && <Podglad key={material.id} r={r} m={material} nav={nav} zmiany={zmiany} wyslane={wysylka.pliki.map((p) => p.id)} />}
      {zmiany?.admin && <Pasek odswiez={onOdswiez} />}
    </>
  );
}
