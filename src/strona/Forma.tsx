import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { DO_WYBORU, TYPY, TYPY_ZWIAZKU, type Relacja } from '../wspolne/fakty.ts';
import type { Fakt, Komu, NowaOsoba, Plec, Propozycja, ZmianaDanych } from '../wspolne/typy.ts';
import type { Nawigacja } from './adres.ts';
import { BladApi, dodajFakt, dodajOsobe, odlacz, poprawFakt, poprawOsobe, usunFakt, usunOsobe } from './api.ts';
import { Ikona, PoleDaty, Zakladki, ZLA_DATA, zlaData } from './drobne.tsx';
import { daneOsoby, ostrzezenie, ostrzezenieDaty, podobne, proponowaneNazwisko } from './nowaosoba.ts';
import { roznica, trescFaktu } from './propozycje.ts';
import { lata, nazwa, type Rodzina } from './rodzina.ts';
import { Szukaj } from './Szukaj.tsx';
import { Blad, useCzynnosc } from './zgloszenia.tsx';

/** `zaproponuj` ma tylko domownik: jego formularz zamiast zapisywać wysyła propozycję. */
type Zaproponuj = ((p: Propozycja) => Promise<void>) | null;
type Wspolne = { r: Rodzina; id: string; zaproponuj: Zaproponuj; onKoniec: () => Promise<void>; onOdNowa: () => Promise<void>; anuluj: () => void };
const nowyKlucz = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

const BEZ_ZMIAN = 'Nic się nie zmieniło. Popraw coś w formularzu albo go zamknij.';

/** Okno z jednym formularzem. Który to formularz, mówi adres, więc „wstecz” go zamyka. */
export function Forma({ r, id, forma, nav, odswiez, zaproponuj }: { r: Rodzina; id: string; forma: string; nav: Nawigacja; odswiez: () => Promise<void>; zaproponuj: Zaproponuj }) {
  const okno = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!okno.current?.open) okno.current?.showModal(); }, []);
  const [proba, ustawProbe] = useState(0);
  const zamknij = () => nav.wstecz({ forma: '' });
  const w: Wspolne = {
    r, id, zaproponuj, anuluj: zamknij,
    // Zapis już się udał, więc kłopot z odświeżeniem nie może wyglądać jak nieudany zapis.
    onKoniec: async () => { if (!zaproponuj) await odswiez().catch(() => {}); zamknij(); },
    onOdNowa: async () => { await odswiez(); ustawProbe((x) => x + 1); },
  };
  // Drzewo może się odświeżyć pod otwartym oknem, a formularz ma zostać przy tym, co pokazał na początku.
  const stala = useMemo(() => wybierz(r, id, forma), [proba]);
  const poUsunieciu = async () => {
    const cel = [...r.rodzice(id), ...r.partnerzy(id).map((p) => p.osoba), ...r.dzieci(id), ...r.rodzenstwo(id).map((s) => s.id)].find((x) => x) ?? undefined;
    await odswiez().catch(() => {});
    nav.doDrzewa(cel);
  };
  return (
    <dialog class="waski" ref={okno} aria-labelledby="forma-tytul" onCancel={(e) => { e.preventDefault(); zamknij(); }}>
      <div>
        <div class="gl"><h2 id="forma-tytul">{stala.tytul}</h2><button type="button" class="kolko" aria-label="Zamknij" onClick={zamknij}><Ikona co="zamknij" /></button></div>
        <p class="sz">{nazwa(r.osoba(id))}</p>
        {zaproponuj && stala.co !== 'nieznane' && <p class="zolta">To będzie propozycja. Administrator ją sprawdzi i wtedy pojawi się w drzewie.</p>}
        {stala.co === 'bliski' ? <Bliski {...w} />
          : stala.co === 'dane' ? <Dane key={proba} {...w} onUsunieta={poUsunieciu} />
          : stala.co === 'fakt' ? <FormaFaktu key={proba} {...w} {...stala} />
          : <p>Tego wpisu już nie ma. Zamknij okno i sprawdź kartę.</p>}
      </div>
    </dialog>
  );
}

type Wybrane = { tytul: string } & ({ co: 'bliski' | 'dane' | 'nieznane' } | { co: 'fakt'; u: Komu; fakt: Fakt | null; typ: string; typy: string[] });
function wybierz(r: Rodzina, id: string, forma: string): Wybrane {
  const o = r.osoba(id);
  const swoj: Komu = { osoba: id };
  if (forma === 'bliski') return { co: 'bliski', tytul: 'Dodaj bliskiego' };
  if (forma === 'dane') return { co: 'dane', tytul: 'Popraw dane osoby' };
  if (forma === 'fakt') return { co: 'fakt', tytul: 'Dodaj fakt', u: swoj, fakt: null, typ: '', typy: [...DO_WYBORU, ...(o.nieZyje || o.zm ? [] : ['Death']), INNY] };
  if ((forma === 'nowy-Birth' && !o.ur) || (forma === 'nowy-Death' && !o.zm)) {
    const typ = forma.slice(5);
    return { co: 'fakt', tytul: TYPY[typ]!, u: swoj, fakt: null, typ, typy: [] };
  }
  const zwiazki = r.partnerzy(id).map((p) => p.zwiazek);
  if (forma.startsWith('zwiazek-')) {
    const z = zwiazki.find((x) => x.id === forma.slice(8));
    const typy = z ? TYPY_ZWIAZKU.filter((t) => !(t === 'Marriage' ? z.slub : z.rozwod)) : [];
    if (typy.length) return { co: 'fakt', tytul: 'Ślub i rozwód', u: { zwiazek: z!.id }, fakt: null, typ: typy[0]!, typy };
  }
  if (forma.startsWith('fakt-')) {
    const szukany = forma.slice(5);
    const moje = [o.ur, o.zm, ...o.fakty].find((f) => f?.id === szukany);
    if (moje) return { co: 'fakt', tytul: `Popraw: ${moje.typ}`, u: swoj, fakt: moje, typ: moje === o.ur ? 'Birth' : moje === o.zm ? 'Death' : moje.typ, typy: [] };
    for (const z of zwiazki) for (const f of [z.slub, z.rozwod]) if (f?.id === szukany) return { co: 'fakt', tytul: `Popraw: ${f.typ}`, u: { zwiazek: z.id }, fakt: f, typ: f === z.slub ? 'Marriage' : 'Divorce', typy: [] };
  }
  return { co: 'nieznane', tytul: 'Nie ma tego wpisu' };
}

const Wybor = ({ nazwa: n, opcje, wybrana, onWybor }: { nazwa: string; opcje: [string, string][]; wybrana: string | null; onWybor: (k: string) => void }) => (
  <div class="chipy" role="group" aria-label={n}>
    {opcje.map(([k, t]) => <button key={k} type="button" class={`chip ${k === wybrana ? 'on' : 'jasny'} lamany`} aria-pressed={k === wybrana} onClick={() => onWybor(k)}>{t}</button>)}
  </div>
);
const Pole = ({ id, etykieta, wartosc, onZmiana, podpowiedz, lista }: { id: string; etykieta: string; wartosc: string; onZmiana: (t: string) => void; podpowiedz?: string; lista?: string[] }) => (
  <>
    <label class="f" for={id}>{etykieta}</label>
    <input class="in" id={id} autocomplete="off" maxLength={100} placeholder={podpowiedz} value={wartosc} list={lista && `${id}-lista`} onInput={(e) => onZmiana(e.currentTarget.value)} />
    {lista && <datalist id={`${id}-lista`}>{lista.map((x) => <option key={x} value={x} />)}</datalist>}
  </>
);
/** Znane już miejsca, żeby ta sama wieś nie powstała w trzech pisowniach. */
const miejsca = (r: Rodzina) => [...new Set([
  ...r.wszyscy().flatMap((o) => [o.ur, o.zm, ...o.fakty]), ...r.drzewo.zwiazki.map((z) => z.slub),
].flatMap((f) => f?.miejsce || []))].sort((a, b) => a.localeCompare(b, 'pl'));

/** Rzeczy nieodwracalne zawsze w dwóch krokach. */
function Pewne({ przycisk, uwaga, tak, onTak }: { przycisk: string; uwaga: ComponentChildren; tak: string; onTak: () => Promise<void> }) {
  const [pyta, ustaw] = useState(false);
  const { czeka, blad, zrob } = useCzynnosc();
  if (!pyta) return <button type="button" class="g j" onClick={() => ustaw(true)}>{przycisk}</button>;
  return (
    <div class="zolta">
      <p>{uwaga}</p>
      <div class="acts">
        <button type="button" class="g zle" disabled={czeka} onClick={() => void zrob(onTak)}>{czeka ? 'Chwileczkę…' : tak}</button>
        <button type="button" class="g bialy ciemny" onClick={() => ustaw(false)}>Zostaw</button>
      </div>
      <Blad tekst={blad} />
    </div>
  );
}

const PLCIE: [Plec, string][] = [['k', 'Kobieta'], ['m', 'Mężczyzna'], ['?', 'Nie wiem']];
const KIM: [Relacja, string][] = [['ojciec', 'Ojciec'], ['matka', 'Matka'], ['partner', 'Mąż, żona, partner'], ['dziecko', 'Dziecko'], ['rodzenstwo', 'Brat lub siostra']];

function Bliski({ r, id, zaproponuj, onKoniec, anuluj }: Wspolne) {
  const x = r.osoba(id);
  const [klucz] = useState(nowyKlucz);
  const [jako, ustawJako] = useState<Relacja | null>(null);
  // `null` znaczy, że nikt jeszcze nie odpowiedział, a pusty tekst, że odpowiedź brzmi: żaden ze znanych.
  const [zwiazek, ustawZwiazek] = useState<string | null>(null);
  const [o, ustaw] = useState<NowaOsoba>({ imie: '', nazwisko: '', poMezu: '', plec: '?', ur: '', urMiejsce: '', nieZyje: false, zm: '' });
  const [swojeNazwisko, ustawSwoje] = useState(false);
  const [istniejaca, ustawIstniejaca] = useState('');
  const [szuka, ustawSzuka] = useState(false);
  const [slub, ustawSlub] = useState<'tak' | 'nie' | 'nie wiadomo'>('nie wiadomo');
  const [slubData, ustawSlubData] = useState('');
  const [uwaga, ustawUwage] = useState('');
  const { czeka, blad, ustawBlad, zrob } = useCzynnosc();
  const znane = useMemo(() => miejsca(r), [r]);
  const zwiazki = r.partnerzy(id);

  const zmien = (co: Partial<NowaOsoba>) => { ustawUwage(''); ustaw((s) => ({ ...s, ...co })); };
  const wybierzKim = (j: Relacja) => {
    ustawJako(j);
    ustawUwage('');
    ustawBlad('');
    const wolne = zwiazki.filter((z) => !z.osoba);
    ustawZwiazek(j === 'dziecko' ? (zwiazki.length > 1 ? null : (zwiazki[0]?.zwiazek.id ?? '')) : j === 'partner' && wolne.length ? null : '');
    zmien({ plec: j === 'ojciec' ? 'm' : j === 'matka' ? 'k' : j === 'partner' ? ({ m: 'k', k: 'm', '?': '?' } as const)[x.plec] : '?' });
  };
  if (!jako) {
    const dostepne = KIM.filter(([k]) => (k === 'ojciec' ? !r.ojciec(id) : k === 'matka' ? !r.matka(id) : k === 'rodzenstwo' ? r.rodzice(id).length > 0 : true));
    return (
      <>
        <p>Kogo chcesz dodać?</p>
        <div class="kafelki">{dostepne.map(([k, t]) => <button key={k} type="button" class="g" onClick={() => wybierzKim(k)}>{t}</button>)}</div>
        <p class="sz">{r.rodzice(id).length ? 'Przyrodnie rodzeństwo dodasz na karcie wspólnego rodzica, jako jego dziecko.' : 'Brata lub siostrę dodasz, gdy w drzewie będzie ojciec albo matka.'}</p>
      </>
    );
  }

  const nazwisko = swojeNazwisko ? o.nazwisko : proponowaneNazwisko(r, id, jako, zwiazek ?? '', o.plec);
  const osoba = { ...o, nazwisko };
  const zajeci = new Set([id, ...r.rodzice(id), ...zwiazki.map((z) => z.osoba), ...r.dzieci(id)]);
  const kandydaci = podobne(r, osoba).filter((k) => !zajeci.has(k.id));
  const zKim = (z: (typeof zwiazki)[number]) => (z.osoba ? nazwa(r.osoba(z.osoba)) : `drugi rodzic nieznany (${z.zwiazek.dzieci.map((d) => r.osoba(d.id).imie).join(', ')})`);
  const dodaj = () => zrob(async () => {
    if (zwiazek === null) throw new Error(jako === 'dziecko' ? 'Wybierz, z którego związku jest dziecko.' : 'Odpowiedz, czy to rodzic dzieci, które już są w drzewie.');
    if (!istniejaca && [o.ur, o.zm].some(zlaData)) throw new Error(ZLA_DATA);
    if (jako === 'partner' && slub === 'tak' && zlaData(slubData)) throw new Error(ZLA_DATA);
    const rok = istniejaca ? String(r.osoba(istniejaca).ur?.data?.r || '') : o.ur;
    const nowa = ostrzezenie(r, id, jako, zwiazek, rok);
    if (nowa && !uwaga) return ustawUwage(nowa);
    const dane = { klucz, przy: id, jako, zwiazek, slub: jako === 'partner' ? slub : 'nie wiadomo', slubData: slub === 'tak' ? slubData : '', osoba: istniejaca ? null : osoba, istniejaca };
    await (zaproponuj ? zaproponuj({ co: 'osoba', dane }) : dodajOsobe(dane));
    await onKoniec();
  });
  const wybrana = (k: string) => { ustawIstniejaca(k); ustawSzuka(false); ustawUwage(''); };

  return (
    <form class="formularz" onSubmit={(e) => { e.preventDefault(); void dodaj(); }}>
      <span class="f">{KIM.find(([k]) => k === jako)![1]}</span>
      {jako === 'dziecko' && zwiazki.length > 0 && <>
        <p class="sz">Drugi rodzic</p>
        <Wybor nazwa="Drugi rodzic" wybrana={zwiazek} onWybor={(k) => { ustawZwiazek(k); ustawUwage(''); }} opcje={[...zwiazki.map((z): [string, string] => [z.zwiazek.id, zKim(z)]), ['', 'Ktoś inny albo nie wiadomo']]} />
      </>}
      {jako === 'partner' && zwiazki.some((z) => !z.osoba) && <>
        <p class="sz">Czy to także rodzic dzieci, które już są w drzewie?</p>
        <Wybor nazwa="Czy to drugi rodzic" wybrana={zwiazek} onWybor={ustawZwiazek} opcje={[...zwiazki.filter((z) => !z.osoba).map((z): [string, string] => [z.zwiazek.id, `Tak: ${z.zwiazek.dzieci.map((d) => r.osoba(d.id).imie).join(', ')}`]), ['', 'Nie']]} />
      </>}
      {istniejaca ? (
        <div class="ktoto">
          <h3>Osoba, która już jest w drzewie</h3>
          <p>{[nazwa(r.osoba(istniejaca)), r.dopisek(istniejaca), lata(r.osoba(istniejaca))].filter(Boolean).join(', ')}</p>
          <button type="button" class="g j bialy" onClick={() => ustawIstniejaca('')}>Jednak nie ta</button>
        </div>
      ) : szuka ? (
        <div class="ktoto">
          <div class="gl"><h3>Kto to jest?</h3><button type="button" class="kolko bialy" aria-label="Wróć do wpisywania" onClick={() => ustawSzuka(false)}><Ikona co="zamknij" /></button></div>
          <Szukaj r={r} onWybor={wybrana} />
        </div>
      ) : <>
        {(jako === 'dziecko' || jako === 'rodzenstwo' || jako === 'partner') && <><span class="f">Płeć</span><Wybor nazwa="Płeć" wybrana={o.plec} onWybor={(k) => zmien({ plec: k as Plec })} opcje={PLCIE} /></>}
        <Pole id="n-imie" etykieta="Imię" wartosc={o.imie} onZmiana={(t) => zmien({ imie: t })} />
        <Pole id="n-nazwisko" etykieta="Nazwisko" wartosc={nazwisko} onZmiana={(t) => { ustawSwoje(true); zmien({ nazwisko: t }); }} podpowiedz={o.plec === 'k' ? 'z domu' : undefined} />
        {o.plec === 'k' && <Pole id="n-pomezu" etykieta="Nazwisko po mężu" wartosc={o.poMezu} onZmiana={(t) => zmien({ poMezu: t })} podpowiedz="jeśli jest inne" />}
        {kandydaci.length > 0 && (
          <div class="ktoto">
            <h3>Czy to ta sama osoba?</h3>
            {kandydaci.map((k) => (
              <div key={k.id}>
                <p>{[nazwa(k), r.dopisek(k.id), k.ur?.data && `ur. ${k.ur.data.tekst}`, r.rodzice(k.id).length > 0 && `rodzice: ${r.rodzice(k.id).map((p) => r.osoba(p).imie).join(' i ')}`].filter(Boolean).join(', ')}</p>
                <button type="button" class="g j bialy" aria-label={`To ta osoba: ${nazwa(k)}`} onClick={() => wybrana(k.id)}>To ta osoba</button>
              </div>
            ))}
            <p class="sz">Jeśli to ktoś inny, pisz dalej.</p>
          </div>
        )}
        <PoleDaty id="n-ur" etykieta="Data urodzenia" data={o.ur} onZmiana={(t) => zmien({ ur: t })} />
        <Pole id="n-gdzie" etykieta="Miejsce urodzenia" wartosc={o.urMiejsce} onZmiana={(t) => zmien({ urMiejsce: t })} lista={znane} />
        <label class="ptaszek"><input type="checkbox" checked={o.nieZyje} onChange={(e) => zmien({ nieZyje: e.currentTarget.checked, ...(!e.currentTarget.checked && { zm: '' }) })} />Nie żyje</label>
        {o.nieZyje && <PoleDaty id="n-zm" etykieta="Data śmierci" data={o.zm} onZmiana={(t) => zmien({ zm: t })} />}
        <button type="button" class="g j odstep" onClick={() => ustawSzuka(true)}>Ta osoba już jest w drzewie</button>
      </>}
      {jako === 'partner' && <>
        <span class="f">Czy był ślub?</span>
        <Zakladki nazwa="Czy był ślub" wybrana={slub} onWybor={ustawSlub} opcje={[['tak', 'Tak'], ['nie', 'Nie'], ['nie wiadomo', 'Nie wiem']]} />
        {slub === 'tak' && <PoleDaty id="n-slub" etykieta="Data ślubu" data={slubData} onZmiana={ustawSlubData} />}
      </>}
      {uwaga && <p class="zolta" role="status">{uwaga}</p>}
      <Blad tekst={blad} />
      <div class="acts">
        <button class="g" disabled={czeka}>{zaproponuj ? (czeka ? 'Wysyłam…' : uwaga ? 'Wyślij mimo to' : 'Wyślij propozycję') : czeka ? 'Zapisuję…' : uwaga ? 'Zapisz mimo to' : 'Dodaj do drzewa'}</button>
        <button type="button" class="g j" onClick={anuluj}>Anuluj</button>
      </div>
    </form>
  );
}

function Dane({ r, id, zaproponuj, onKoniec, onOdNowa, anuluj, onUsunieta }: Wspolne & { onUsunieta: () => Promise<void> }) {
  const [o] = useState(() => r.osoba(id));
  const [d, ustaw] = useState<ZmianaDanych>(() => daneOsoby(o));
  const { czeka, blad, zrob } = useCzynnosc();
  const [stare, ustawStare] = useState(false);
  const zmien = (co: Partial<typeof d>) => ustaw((s) => ({ ...s, ...co }));
  const dom = o.rodzice;
  return (
    <>
      <form class="formularz" onSubmit={(e) => { e.preventDefault(); void zrob(async () => {
        if (zaproponuj) {
          const x = roznica(daneOsoby(o), d);
          if (!Object.keys(x.dane).length) throw new Error(BEZ_ZMIAN);
          await zaproponuj({ co: 'dane', ...x });
        } else await poprawOsobe(id, { ...d, zmiana: o.zmiana }).catch((b) => { ustawStare(b instanceof BladApi && b.kod === 409); throw b; });
        await onKoniec();
      }); }}>
        <Pole id="d-imie" etykieta="Imię" wartosc={d.imie} onZmiana={(imie) => zmien({ imie })} />
        <Pole id="d-nazwisko" etykieta={d.plec === 'k' ? 'Nazwisko z domu' : 'Nazwisko'} wartosc={d.nazwisko} onZmiana={(nazwisko) => zmien({ nazwisko })} />
        {(d.plec === 'k' || d.poMezu) && <Pole id="d-pomezu" etykieta="Nazwisko po mężu" wartosc={d.poMezu} onZmiana={(poMezu) => zmien({ poMezu })} />}
        <span class="f">Płeć</span>
        <Wybor nazwa="Płeć" wybrana={d.plec} onWybor={(k) => zmien({ plec: k as Plec })} opcje={PLCIE} />
        <Blad tekst={blad} />
        <Zapisz propozycja={!!zaproponuj} czeka={czeka} stare={stare} onOdNowa={() => void zrob(onOdNowa)} anuluj={anuluj} />
      </form>
      {!zaproponuj && <div class="powiazania">
        <h3>Złe powiązanie albo pomyłka</h3>
        {dom && r.rodzice(id).length > 0 && <Pewne przycisk="Odłącz od rodziców" tak="Tak, odłącz" onTak={async () => { await odlacz(dom, id); await onKoniec(); }}
          uwaga={`${o.imie} przestanie być dzieckiem: ${r.rodzice(id).map((x) => nazwa(r.osoba(x))).join(' i ')}. Wszyscy zostaną w drzewie.`} />}
        {r.partnerzy(id).map(({ zwiazek: z, osoba: q }) => q && <Pewne key={z.id} przycisk={`Odłącz: ${nazwa(r.osoba(q))}`} tak="Tak, odłącz" onTak={async () => { await odlacz(z.id, q); await onKoniec(); }}
          uwaga={<>{nazwa(r.osoba(q))} zostanie w drzewie, ale już nie w tym związku.{z.dzieci.length > 0 && ` Przestanie też być rodzicem dla: ${z.dzieci.map((x) => r.osoba(x.id).imie).join(', ')}.`}</>} />)}
        <Pewne przycisk="Usuń osobę z drzewa" tak="Tak, usuń" onTak={async () => { await usunOsobe(id); await onUsunieta(); }}
          uwaga={`${nazwa(o)} zniknie razem z faktami. Zdjęcia i dokumenty zostaną. Trafi do kosza w Ustawieniach i da się przywrócić.`} />
      </div>}
    </>
  );
}

const Zapisz = ({ propozycja, czeka, stare, onOdNowa, anuluj }: { propozycja: boolean; czeka: boolean; stare: boolean; onOdNowa: () => void; anuluj: () => void }) => (
  <div class="acts">
    {stare ? <button type="button" class="g" disabled={czeka} onClick={onOdNowa}>Wczytaj aktualne dane</button> : <button class="g" disabled={czeka}>{propozycja ? (czeka ? 'Wysyłam…' : 'Wyślij propozycję') : czeka ? 'Zapisuję…' : 'Zapisz'}</button>}
    <button type="button" class="g j" onClick={anuluj}>Anuluj</button>
  </div>
);

const INNY = 'inny';
const PRZYKLAD: Record<string, string> = { Occupation: 'np. stolarz', Education: 'np. Liceum w Lipnicy', 'Military Service': 'np. 4 Pułk Piechoty', Residence: 'np. ul. Lipowa 5' };
const BEZ_OPISU = ['Birth', 'Death', ...TYPY_ZWIAZKU];

function FormaFaktu({ r, id, u, fakt, typ: poczatkowy, typy, zaproponuj, onKoniec, onOdNowa, anuluj }: Wspolne & { u: Komu; fakt: Fakt | null; typ: string; typy: string[] }) {
  const [klucz] = useState(nowyKlucz);
  const [typ, ustawTyp] = useState(poczatkowy);
  const [wlasny, ustawWlasny] = useState('');
  const bylo = fakt?.data?.tekst ?? '';
  const [data, ustawData] = useState(bylo);
  const [miejsce, ustawMiejsce] = useState(fakt?.miejsce ?? '');
  const [opis, ustawOpis] = useState(fakt?.opis ?? '');
  const [uwaga, ustawUwage] = useState('');
  const [stare, ustawStare] = useState(false);
  const { czeka, blad, zrob } = useCzynnosc();
  const znane = useMemo(() => miejsca(r), [r]);
  const ruszona = data.trim() !== bylo;

  const zapisz = () => zrob(async () => {
    const jaki = typ === INNY ? wlasny.trim() : typ;
    if (!jaki) throw new Error(typ === INNY ? 'Napisz, co to było.' : 'Wybierz, co chcesz dodać.');
    if (ruszona && zlaData(data)) throw new Error(ZLA_DATA);
    const nowa = typ === 'Birth' && ruszona ? ostrzezenieDaty(r, id, data) : '';
    if (nowa && !uwaga) return ustawUwage(nowa);
    const nowy = { u, klucz, typ: jaki, data, miejsce, opis: BEZ_OPISU.includes(typ) ? '' : opis };
    if (zaproponuj) {
      if (!fakt) await zaproponuj({ co: 'fakt', dane: nowy });
      else {
        const x = roznica(trescFaktu(fakt), { data, miejsce, opis });
        if (!Object.keys(x.dane).length) throw new Error(BEZ_ZMIAN);
        await zaproponuj({ co: 'poprawka', fakt: fakt.id, u, ...x });
      }
    } else if (fakt) await poprawFakt(fakt.id, { u, zmiana: fakt.zmiana, data: ruszona ? data : null, miejsce, opis }).catch((b) => { ustawStare(b instanceof BladApi && b.kod === 409); throw b; });
    else await dodajFakt(nowy);
    await onKoniec();
  });
  return (
    <form class="formularz" onSubmit={(e) => { e.preventDefault(); void zapisz(); }}>
      {typy.length > 0 && <Wybor nazwa="Co dodać" wybrana={typ} onWybor={ustawTyp} opcje={typy.map((t) => [t, t === INNY ? 'Coś innego' : TYPY[t]!])} />}
      {typ && <>
        {typ === INNY && <Pole id="f-typ" etykieta="Co to było" wartosc={wlasny} onZmiana={(t) => ustawWlasny(t.slice(0, 40))} podpowiedz="np. Przeprowadzka" />}
        {!BEZ_OPISU.includes(typ) && <>
          <label class="f" for="f-opis">Opis</label>
          <textarea class="in" id="f-opis" rows={2} maxLength={500} placeholder={PRZYKLAD[typ]} value={opis} onInput={(e) => ustawOpis(e.currentTarget.value)} />
        </>}
        <PoleDaty id="f-data" data={data} bylo={bylo} onZmiana={(d) => { ustawUwage(''); ustawData(d); }} />
        <Pole id="f-gdzie" etykieta="Gdzie" wartosc={miejsce} onZmiana={ustawMiejsce} lista={znane} />
      </>}
      {uwaga && <p class="zolta" role="status">{uwaga}</p>}
      <Blad tekst={blad} />
      {uwaga && !stare
        ? <div class="acts"><button class="g" disabled={czeka}>{zaproponuj ? (czeka ? 'Wysyłam…' : 'Wyślij mimo to') : czeka ? 'Zapisuję…' : 'Zapisz mimo to'}</button><button type="button" class="g j" onClick={anuluj}>Anuluj</button></div>
        : <Zapisz propozycja={!!zaproponuj} czeka={czeka} stare={stare} onOdNowa={() => void zrob(onOdNowa)} anuluj={anuluj} />}
      {fakt && !zaproponuj && <div class="powiazania"><Pewne przycisk="Usuń fakt" tak="Tak, usuń" uwaga={`${fakt.typ}: ten wpis zniknie z karty. Trafi do kosza w Ustawieniach i da się przywrócić.`}
        onTak={async () => { await usunFakt(fakt.id, u); await onKoniec(); }} /></div>}
    </form>
  );
}
