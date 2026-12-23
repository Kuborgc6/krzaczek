import { useEffect, useRef, useState } from 'preact/hooks';
import type { Material } from '../wspolne/typy.ts';
import type { Nawigacja } from './adres.ts';
import { plik, wyloguj } from './api.ts';
import { Awatar, Ikona, Obraz, WierszOsoby, Zakladki } from './drobne.tsx';
import { foldery, PROG, RODZAJ, szukajSkanow, tytulFolderu, wFolderze, type Folder } from './foldery.ts';
import { pasuje, rdzen, slowa, type Rodzina } from './rodzina.ts';

const KOLORY = [['#cdeceb', '#1a5f5f'], ['#ffecc2', '#7c4a05'], ['#e6ddfa', '#5b3fa3'], ['#ffdccf', '#a33e26'], ['#d8e9f8', '#28598a'], ['#d9ecd6', '#35633a'], ['#fbd9e3', '#94365a']] as const;
const PORCJA = 60;
type Filtr = 'wszystko' | Material['rodzaj'];

export const Kafel = ({ m, onClick }: { m: Material; onClick: () => void }) => (
  <button class="pic" data-testid="skan" onClick={onClick}>
    <span class="im"><Obraz id={m.id} rodzaj="miniatura" opis="" /></span>
    <b>{m.opis || 'Bez opisu'}</b>{m.data && <small>{m.data.tekst}</small>}
  </button>
);

export function Dokumenty({ r, folder, nav, login, onWyloguj }: { r: Rodzina; folder: string; nav: Nawigacja; login: string; onWyloguj: () => void }) {
  const [q, ustawQ] = useState('');
  const [filtr, ustawFiltr] = useState<Filtr>('wszystko');
  const [blad, ustawBlad] = useState('');
  const [ile, ustawIle] = useState(PORCJA);
  const wszystkie = r.drzewo.materialy;
  const znalezione = szukajSkanow(r, folder ? wFolderze(wszystkie, folder) : wszystkie, q)
    .filter((m) => filtr === 'wszystko' || m.rodzaj === filtr);
  const t = slowa(q);
  const katalogi = folder ? [] : foldery(r).filter((f) => pasuje(f.osoba ? r.tekst(f.osoba) : rdzen(f.tytul), t));
  const szuka = t.length > 0;

  return (
    <section class="view">
      <div class="wrap">
        {folder
          ? <div class="gl"><button class="kolko bialy" aria-label="Wróć do wszystkich" onClick={() => nav.wstecz({ co: '' })}><Ikona co="wstecz" /></button><h1>{tytulFolderu(r, folder)}</h1></div>
          : <h1>Dokumenty</h1>}
        <input class="pole" type="search" autocomplete="off" value={q} placeholder={folder ? 'Szukaj w tym folderze' : 'Szukaj w dokumentach'}
          aria-label="Szukaj po opisie, osobie, roku lub rodzaju" onInput={(e) => { ustawQ(e.currentTarget.value); ustawIle(PORCJA); }} />
        {katalogi.length > 0 && (
          <>
            <h2>Foldery</h2>
            <div class="kafle">{katalogi.map((f, i) => <KafelFolderu key={f.klucz} f={f} i={i} r={r} onClick={() => nav.idz({ co: f.klucz })} />)}</div>
            {!szuka && <p class="sz">Folder osoby lub tematu tworzy się sam, gdy zbiorą się {PROG} rzeczy. Jeden skan może być w kilku folderach.</p>}
          </>
        )}
        <Zakladki<Filtr> nazwa="Rodzaj" wybrana={filtr} onWybor={(f) => { ustawFiltr(f); ustawIle(PORCJA); }}
          opcje={[['wszystko', 'Wszystko'], ['zdjecie', 'Zdjęcia'], ['dokument', 'Dokumenty']]} />
        {znalezione.length
          ? <div class="pics">{znalezione.slice(0, ile).map((m) => <Kafel key={m.id} m={m} onClick={() => nav.idz({ skan: m.id })} />)}</div>
          : <p>{szuka ? 'Nic nie pasuje. Spróbuj imienia, roku albo jednego słowa z opisu.' : 'Nic tu jeszcze nie ma.'}</p>}
        {znalezione.length > ile && <button class="g j bialy" onClick={() => ustawIle(ile + PORCJA)}>Pokaż kolejne ({znalezione.length - ile})</button>}
        {!folder && <p class="stopka">Wchodzisz jako {login}. <button class="tekstowy" onClick={() => void wyloguj().then(onWyloguj, () => ustawBlad('Nie udało się wylogować. Sprawdź internet i spróbuj jeszcze raz.'))}>Wyloguj</button></p>}
        <div role="alert">{blad && <p class="zolta">{blad}</p>}</div>
      </div>
    </section>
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

export function Podglad({ r, m, nav }: { r: Rodzina; m: Material; nav: Nawigacja }) {
  const okno = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!okno.current?.open) okno.current?.showModal(); }, []);
  const zamknij = () => nav.wstecz({ skan: '' });
  return (
    <dialog ref={okno} onCancel={(e) => { e.preventDefault(); zamknij(); }} onClick={(e) => { if (e.target === okno.current) zamknij(); }}>
      <div>
        <div class="gl"><h2>{m.opis || 'Bez opisu'}</h2><button class="kolko" aria-label="Zamknij" onClick={zamknij}><Ikona co="zamknij" /></button></div>
        <div class="two">
          <div class="photo">
            <Obraz key={m.id} id={m.id} rodzaj="duza" opis={m.opis} />
            {m.osoby.map(({ id, rect }) => rect && (
              <span key={id} class="ramka" style={{ left: `${rect[0]}%`, top: `${rect[1]}%`, width: `${rect[2] - rect[0]}%`, height: `${rect[3] - rect[1]}%` }}><span>{r.osoba(id).imie}</span></span>
            ))}
          </div>
          <div class="obok">
            <p class="sz">{[RODZAJ[m.rodzaj], m.data?.tekst].filter(Boolean).join(', ')}</p>
            {m.osoby.length
              ? <div>{m.osoby.map(({ id }) => <WierszOsoby key={id} r={r} id={id} onClick={() => nav.idz({ osoba: id })} />)}</div>
              : <p>Nie wiadomo jeszcze, kto tu jest.</p>}
            {m.etykiety.length > 0 && <div class="chipy">{m.etykiety.map((e) => <button key={e} class="chip jasny" onClick={() => nav.idz({ ekran: 'dokumenty', co: `l:${e}` })}>{e}</button>)}</div>}
            <a class="g" href={plik(m.id, 'oryginal')} target="_blank" rel="noreferrer">{m.mime === 'application/pdf' ? 'Otwórz dokument' : 'Otwórz w pełnym rozmiarze'}</a>
          </div>
        </div>
      </div>
    </dialog>
  );
}
