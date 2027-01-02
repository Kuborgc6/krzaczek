import { useEffect, useRef, useState } from 'preact/hooks';
import type { Material } from '../wspolne/typy.ts';
import type { Nawigacja } from './adres.ts';
import { nazwijFolder, plik, usunFolder, usunSkan, zalozFolder } from './api.ts';
import { Awatar, Dom, Ikona, Obraz, PoleSzukania, WierszOsoby, Zakladki } from './drobne.tsx';
import { DO_OPISANIA, foldery, PROG, RODZAJ, szukajSkanow, tytulFolderu, wFolderze, type Folder } from './foldery.ts';
import { Potwierdza } from './Dowody.tsx';
import { Opis, styl } from './Opis.tsx';
import { szkice } from './opisywanie.ts';
import { pasuje, rdzen, slowa, type Rodzina } from './rodzina.ts';
import { Blad, FormularzZgloszenia, useCzynnosc, type Zmiany } from './zgloszenia.tsx';

const KOLORY = [['#cdeceb', '#1a5f5f'], ['#ffecc2', '#7c4a05'], ['#e6ddfa', '#5b3fa3'], ['#ffdccf', '#a33e26'], ['#d8e9f8', '#28598a'], ['#d9ecd6', '#35633a'], ['#fbd9e3', '#94365a']] as const;
const PORCJA = 60;
type Filtr = 'wszystko' | Material['rodzaj'];

export const Kafel = ({ m, onClick }: { m: Material; onClick: () => void }) => (
  <button class="pic" data-testid="skan" onClick={onClick}>
    <span class="im"><Obraz id={m.id} rodzaj="miniatura" opis="" /></span>
    <b>{m.opis || 'Bez opisu'}</b>{m.data && <small>{m.data.tekst}</small>}
  </button>
);

export function Dokumenty({ r, folder, nav, zmiany }: { r: Rodzina; folder: string; nav: Nawigacja; zmiany: Zmiany | null }) {
  const [q, ustawQ] = useState('');
  const [filtr, ustawFiltr] = useState<Filtr>('wszystko');
  const [ile, ustawIle] = useState(PORCJA);
  const [zaklada, ustawZaklada] = useState(false);
  const wszystkie = r.drzewo.materialy;
  const znalezione = szukajSkanow(r, folder ? wFolderze(wszystkie, folder) : wszystkie, q)
    .filter((m) => filtr === 'wszystko' || m.rodzaj === filtr);
  const t = slowa(q);
  const katalogi = folder ? [] : foldery(r).filter((f) => pasuje(f.osoba ? r.tekst(f.osoba) : rdzen(f.tytul), t));
  const szuka = t.length > 0;
  const czeka = zmiany && !folder && !szuka ? wFolderze(wszystkie, DO_OPISANIA).length : 0;

  const temat = folder.startsWith('l:') ? folder.slice(2) : '';
  const wTemacie = temat ? wFolderze(wszystkie, folder).length : 0;
  const wlasny = r.drzewo.foldery.includes(temat);
  const nowy = !!zmiany && !folder && !szuka;

  const dodaj = zmiany && <button class="g dodaj" onClick={() => nav.idz({ ekran: 'dodaj', co: /^[pl]:/.test(folder) ? folder : '' })}><Ikona co="plus" />Dodaj</button>;

  return (
    <section class="view">
      <div class="wrap szeroka">
        {folder
          ? <div class="gl"><button class="kolko bialy" aria-label="Wróć do wszystkich" onClick={() => nav.wstecz({ co: '' })}><Ikona co="wstecz" /></button><h1>{tytulFolderu(r, folder)}</h1>{dodaj}<Dom nav={nav} /></div>
          : <div class="gl"><h1>Dokumenty</h1>{dodaj}<Dom nav={nav} /></div>}
        <PoleSzukania q={q} podpowiedz={folder ? 'Szukaj w tym folderze' : 'Szukaj w dokumentach'} opis="Szukaj po opisie, osobie, roku lub rodzaju"
          onZmiana={(x) => { ustawQ(x); ustawIle(PORCJA); }} />
        {zmiany?.admin && temat && (wlasny || wTemacie > 0) && <CzynnosciFolderu nazwa={temat} usuwalny={wlasny && wTemacie < PROG} zmiany={zmiany} nav={nav} />}
        {czeka > 0 && <button class="czeka" onClick={() => nav.idz({ co: DO_OPISANIA })}><b>Do opisania: {czeka}</b><span>Kto i kiedy? Dopisz, póki ktoś pamięta.</span></button>}
        {(katalogi.length > 0 || nowy) && (
          <>
            <h2>Foldery</h2>
            <div class="kafle">{katalogi.map((f, i) => <KafelFolderu key={f.klucz} f={f} i={i} r={r} onClick={() => nav.idz({ co: f.klucz })} />)}
              {nowy && !zaklada && <button class="kafel nowy" onClick={() => ustawZaklada(true)}><span><span class="w"><Ikona co="plus" /></span></span><span>Nowy folder</span></button>}</div>
            {nowy && zaklada && <NazwaFolderu onKoniec={() => ustawZaklada(false)} onZapisz={async (x) => { const n = await zalozFolder(x); await zmiany.odswiez(); nav.idz({ co: `l:${n}` }); }} />}
            {!szuka && <p class="sz">Folder osoby lub tematu tworzy się sam, gdy zbiorą się {PROG} rzeczy. Jeden skan może być w kilku folderach.</p>}
          </>
        )}
        <Zakladki<Filtr> nazwa="Rodzaj" wybrana={filtr} onWybor={(f) => { ustawFiltr(f); ustawIle(PORCJA); }}
          opcje={[['wszystko', 'Wszystko'], ['zdjecie', 'Zdjęcia'], ['dokument', 'Dokumenty']]} />
        {znalezione.length
          ? <div class="pics">{znalezione.slice(0, ile).map((m) => <Kafel key={m.id} m={m} onClick={() => nav.idz({ skan: m.id })} />)}</div>
          : <p>{szuka ? 'Nic nie pasuje. Spróbuj imienia, roku albo jednego słowa z opisu.'
              : temat && !wTemacie && !wlasny ? <><b>Tego folderu już nie ma.</b> Ktoś mógł zmienić jego nazwę. Zajrzyj na listę folderów.</>
              : temat && !wTemacie && zmiany ? <><b>Ten folder jest pusty.</b> Nowe skany wrzucisz przyciskiem „Dodaj”. Skan, który już jest w drzewie, otwórz, wybierz „Popraw opis” i stuknij etykietę „{temat}”.</>
              : 'Nic tu jeszcze nie ma.'}</p>}
        {znalezione.length > ile && <button class="g j bialy" onClick={() => ustawIle(ile + PORCJA)}>Pokaż kolejne ({znalezione.length - ile})</button>}
      </div>
    </section>
  );
}

function NazwaFolderu({ stara, onZapisz, onKoniec }: { stara?: string; onZapisz: (nazwa: string) => Promise<void>; onKoniec: () => void }) {
  const [nazwa, ustaw] = useState(stara ?? '');
  const { czeka, blad, zrob } = useCzynnosc();
  const pole = useRef<HTMLInputElement>(null);
  useEffect(() => pole.current?.focus(), []);
  return (
    <form class="karta waska" onSubmit={(e) => { e.preventDefault(); void zrob(() => onZapisz(nazwa)); }}>
      <label class="f" for="nazwa-folderu">Nazwa folderu</label>
      <input ref={pole} class="in" id="nazwa-folderu" maxLength={40} required placeholder="np. Listy z wojska" value={nazwa} onInput={(e) => ustaw(e.currentTarget.value)} />
      <Blad tekst={blad} />
      <div class="acts odstep">
        <button class="g" disabled={czeka}>{stara ? (czeka ? 'Zapisuję…' : 'Zapisz nazwę') : czeka ? 'Zakładam…' : 'Załóż folder'}</button>
        <button class="g j" type="button" onClick={onKoniec}>Anuluj</button>
      </div>
    </form>
  );
}

/** Dla administratora. `usuwalny`: od czterech rzeczy folder i tak powstaje sam, więc usunięcie niczego by nie zmieniło. */
function CzynnosciFolderu({ nazwa, usuwalny, zmiany, nav }: { nazwa: string; usuwalny: boolean; zmiany: Zmiany; nav: Nawigacja }) {
  const [stan, ustaw] = useState<'' | 'nazwa' | 'usun'>('');
  const { czeka, blad, zrob } = useCzynnosc();
  const zmienNazwe = async (wpisana: string) => {
    const nowa = await nazwijFolder(nazwa, wpisana);
    // Zaczęte opisy też muszą znać nową nazwę, bo inaczej zapis przywróciłby starą.
    for (const [id, s] of szkice) szkice.set(id, { ...s, etykiety: s.etykiety.map((e) => (e === nazwa ? nowa : e)) });
    await zmiany.odswiez().catch(() => {});
    if (nowa === nazwa) ustaw('');
    else nav.podmien({ co: `l:${nowa}` });
  };
  if (stan === 'nazwa') return <NazwaFolderu stara={nazwa} onZapisz={zmienNazwe} onKoniec={() => ustaw('')} />;
  return (
    <>
      {stan === 'usun'
        ? <div class="zolta waska">
            <p>Zniknie tylko folder. Skany zostaną w Dokumentach.</p>
            <div class="acts">
              <button class="g zle" disabled={czeka} onClick={() => void zrob(async () => { await usunFolder(nazwa); await zmiany.odswiez().catch(() => {}); nav.podmien({ co: '' }); })}>{czeka ? 'Usuwam…' : 'Tak, usuń'}</button>
              <button class="g bialy ciemny" onClick={() => ustaw('')}>Zostaw</button>
            </div>
          </div>
        : <div class="acts">
            <button class="g j bialy" onClick={() => ustaw('nazwa')}>Zmień nazwę</button>
            {usuwalny && <button class="g j bialy" onClick={() => ustaw('usun')}>Usuń folder</button>}
          </div>}
      <Blad tekst={blad} />
    </>
  );
}

const KafelFolderu = ({ f, i, r, onClick }: { f: Folder; i: number; r: Rodzina; onClick: () => void }) => {
  const [tlo, znak] = KOLORY[i % KOLORY.length]!;
  return (
    <button class="kafel" style={{ background: tlo }} onClick={onClick}>
      <span><span class="w" style={{ color: znak }}>{f.osoba ? <Awatar o={r.osoba(f.osoba)} /> : <Ikona co="dokumenty" />}</span>{f.ile}</span>
      <span>{f.tytul}</span>
    </button>
  );
};

export function Podglad({ r, m, nav, zmiany, wyslane }: { r: Rodzina; m: Material; nav: Nawigacja; zmiany: Zmiany | null; wyslane: string[] }) {
  const [opisuje, ustawOpisuje] = useState(!!zmiany && (m.doOpisania || szkice.has(m.id)));
  const reszta = r.drzewo.materialy.filter((x) => x.doOpisania && x.id !== m.id).map((x) => x.id);
  // Najpierw to, co ktoś przed chwilą dodał, w tej samej kolejności.
  const nastepny = wyslane.find((x) => reszta.includes(x)) ?? reszta[0] ?? '';
  const okno = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!okno.current?.open) okno.current?.showModal(); }, []);
  const zamknij = () => nav.wstecz({ skan: '' });
  return (
    <dialog ref={okno} onCancel={(e) => { e.preventDefault(); zamknij(); }} onClick={(e) => { if (e.target === okno.current) zamknij(); }}>
      <div>
        <div class="gl"><h2>{m.opis || 'Bez opisu'}</h2><Dom nav={nav} jasny /><button class="kolko" aria-label="Zamknij" onClick={zamknij}><Ikona co="zamknij" /></button></div>
        {zmiany && opisuje ? <Opis r={r} m={m} nastepny={nastepny} zmiany={zmiany} onNastepny={() => nav.podmien({ skan: nastepny })}
          onKoniec={(zapisane) => (zapisane || !m.doOpisania ? ustawOpisuje(false) : zamknij())} /> : <div class="two">
          <div class="photo">
            <Obraz key={m.id} id={m.id} rodzaj="duza" opis={m.opis} />
            {m.osoby.map(({ id, rect }) => rect && (
              <span key={id} class="ramka" style={styl(rect)}><span>{r.osoba(id).imie}</span></span>
            ))}
          </div>
          <div class="obok">
            <p class="sz">{[RODZAJ[m.rodzaj], m.data?.tekst].filter(Boolean).join(', ')}</p>
            {m.osoby.length
              ? <div>{m.osoby.map(({ id }) => <WierszOsoby key={id} r={r} id={id} onClick={() => nav.idz({ osoba: id })} />)}</div>
              : <p>Nie wiadomo jeszcze, kto tu jest.</p>}
            <Potwierdza r={r} m={m} zmiany={zmiany} />
            {m.etykiety.length > 0 && <div class="chipy">{m.etykiety.map((e) => <button key={e} class="chip jasny" onClick={() => nav.idz({ ekran: 'dokumenty', co: `l:${e}` })}>{e}</button>)}</div>}
            <a class="g" href={plik(m.id, 'oryginal')} target="_blank" rel="noreferrer">{m.mime === 'application/pdf' ? 'Otwórz dokument' : 'Otwórz w pełnym rozmiarze'}</a>
            {zmiany && <Czynnosci m={m} zmiany={zmiany} onPopraw={() => ustawOpisuje(true)} onUsuniete={zamknij} />}
          </div>
        </div>}
      </div>
    </dialog>
  );
}

function Czynnosci({ m, zmiany: z, onPopraw, onUsuniete }: { m: Material; zmiany: Zmiany; onPopraw: () => void; onUsuniete: () => void }) {
  const [pyta, ustawPyta] = useState(false);
  const { czeka, blad, zrob } = useCzynnosc();
  const prosby = z.zgloszenia.filter((x) => x.rodzaj === 'skan' && x.cel === m.id);
  const moja = z.admin ? undefined : prosby.find((x) => x.kto === z.login);
  if (pyta && !z.admin) return <FormularzZgloszenia pytanie="Dlaczego? (nie musisz pisać)" onWyslij={(t) => z.zglos('skan', m.id, t)} onKoniec={() => ustawPyta(false)} />;
  return (
    <>
      {z.admin && prosby.map((x) => <p key={x.id} class="zolta"><b>{x.kto}</b> prosi o usunięcie{x.tresc && `: ${x.tresc}`}</p>)}
      {moja && <p class="zolta"><b>Zgłoszone do usunięcia.</b> Administrator zdecyduje.</p>}
      {pyta
        ? <div class="zolta">
            <p>Skan zniknie z drzewa razem z podpisami. Trafi do kosza w Ustawieniach i da się przywrócić.</p>
            <div class="acts">
              <button class="g zle" disabled={czeka} onClick={() => void zrob(async () => { await usunSkan(m.id); onUsuniete(); await z.odswiez().catch(() => {}); await z.pobierz(); })}>{czeka ? 'Usuwam…' : 'Tak, usuń'}</button>
              <button class="g bialy ciemny" onClick={() => ustawPyta(false)}>Zostaw</button>
            </div>
          </div>
        : <div class="acts">
            <button class="g j" onClick={onPopraw}>Popraw opis</button>
            {moja
              ? <button class="g j" disabled={czeka} onClick={() => void zrob(() => z.zamknij(moja.id))}>Cofnij zgłoszenie</button>
              : <button class="g j" onClick={() => ustawPyta(true)}>{z.admin ? 'Usuń skan' : 'Zgłoś do usunięcia'}</button>}
          </div>}
      <Blad tekst={blad} />
    </>
  );
}
