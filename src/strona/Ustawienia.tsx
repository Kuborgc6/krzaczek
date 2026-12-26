import { useState } from 'preact/hooks';
import { wyloguj } from './api.ts';
import type { Nawigacja } from './adres.ts';
import { Dom, WierszOsoby, Zakladki } from './drobne.tsx';
import { Domownicy } from './Domownicy.tsx';
import { Haslo } from './Haslo.tsx';
import { kiedy, OstatnieZmiany } from './OstatnieZmiany.tsx';
import { naStart } from './pamiec.ts';
import type { Rodzina } from './rodzina.ts';
import { Szukaj } from './Szukaj.tsx';
import { ListaZgloszen, type Zmiany } from './zgloszenia.tsx';
import { ROZMIARY, rozmiar, zapamietaj, type Rozmiar } from './tekst.ts';

type Props = {
  r: Rodzina; nav: Nawigacja; login: string; admin: boolean; wersja: string; pobrano: number;
  onOdswiez: () => Promise<void>; onWyloguj: () => void; zmiany: Zmiany | null;
};

export function Ustawienia({ r, nav, login, admin, wersja, pobrano, onOdswiez, onWyloguj, zmiany }: Props) {
  return (
    <section class="view">
      <div class="wrap szeroka">
        <div class="gl"><h1>Ustawienia</h1><Dom nav={nav} /></div>
        <div class="kolumny"><div>
        {zmiany && <ListaZgloszen r={r} nav={nav} zmiany={zmiany} />}
        {zmiany?.admin && <OstatnieZmiany odswiez={onOdswiez} />}
        <Tekst />
        <Start r={r} nav={nav} />
        </div><div>
        <Konto login={login} admin={admin} onWyloguj={onWyloguj} />
        {admin && <Domownicy />}
        <OAplikacji zapis={!!zmiany} wersja={wersja} pobrano={pobrano} onOdswiez={onOdswiez} />
        </div></div>
      </div>
    </section>
  );
}

function Tekst() {
  const [t, ustaw] = useState(rozmiar);
  return (
    <div class="karta">
      <h2>Wielkość tekstu</h2>
      <Zakladki<Rozmiar> nazwa="Wielkość tekstu" wybrana={t} onWybor={(x) => { zapamietaj(x); ustaw(x); }}
        opcje={(Object.keys(ROZMIARY) as Rozmiar[]).map((k) => [k, ROZMIARY[k][0]])} />
      <p class="sz">Zmiana działa tylko na tym urządzeniu.</p>
    </div>
  );
}

function Start({ r, nav }: { r: Rodzina; nav: Nawigacja }) {
  const [id, ustaw] = useState(naStart.wez);
  const wybierz = (x: string) => { naStart.daj(x); ustaw(x); };
  return (
    <div class="karta start">
      <h2>Osoba na start</h2>
      {r.jest(id)
        ? <>
            <WierszOsoby r={r} id={id} onClick={() => nav.idz({ osoba: id })} />
            <p class="sz">Od tej osoby zaczyna się drzewo po wejściu do Krzaczka. Działa tylko na tym urządzeniu.</p>
            <button class="g j" onClick={() => wybierz('')}>Usuń wybór</button>
          </>
        : <>
            <p class="sz">Teraz drzewo zaczyna się od osoby oglądanej ostatnio. Możesz wybrać stałą, na przykład siebie.</p>
            <Szukaj r={r} onWybor={wybierz} />
          </>}
    </div>
  );
}

function Konto({ login, admin, onWyloguj }: { login: string; admin: boolean; onWyloguj: () => void }) {
  const [haslo, ustawHaslo] = useState<'' | 'zmiana' | 'zmienione'>('');
  const [blad, ustawBlad] = useState('');
  return (
    <div class="karta">
      <h2>Konto</h2>
      <div class="fk"><span>Login</span><b>{login}</b></div>
      <div class="fk"><span>Rola</span><b>{admin ? 'Administrator' : 'Domownik'}</b></div>
      <div role="status">{haslo === 'zmienione' && <p class="zolta">Hasło zmienione. Na innych urządzeniach zaloguj się nowym.</p>}</div>
      {haslo === 'zmiana'
        ? <Haslo login={login} onKoniec={(tak) => ustawHaslo(tak ? 'zmienione' : '')} onWyloguj={onWyloguj} />
        : (
          <div class="acts">
            <button class="g j" onClick={() => ustawHaslo('zmiana')}>Zmień hasło</button>
            <button class="g j" onClick={() => void wyloguj().then(onWyloguj, () => ustawBlad('Nie udało się wylogować. Sprawdź internet i spróbuj jeszcze raz.'))}>Wyloguj</button>
          </div>
        )}
      <div role="alert">{blad && <p class="zolta">{blad}</p>}</div>
    </div>
  );
}

function OAplikacji({ zapis, wersja, pobrano, onOdswiez }: { zapis: boolean; wersja: string; pobrano: number; onOdswiez: () => Promise<void> }) {
  const [stan, ustaw] = useState<'' | 'czeka' | 'gotowe'>('');
  const [blad, ustawBlad] = useState('');
  const odswiez = async () => {
    ustaw('czeka');
    ustawBlad('');
    try {
      await onOdswiez();
      ustaw('gotowe');
    } catch (e) {
      ustaw('');
      ustawBlad((e as Error).message);
    }
  };
  return (
    <div class="karta">
      <h2>O aplikacji</h2>
      <div class="fk"><span>Wersja</span><b>{wersja}</b></div>
      <div class="fk"><span>Dane z Grampsa</span><b>{kiedy(new Date(pobrano))}</b></div>
      <p class="sz">Odśwież, gdy ktoś właśnie poprawił coś w Grampsie.{!zapis && ' Dodawania i poprawiania w Krzaczku jeszcze nie ma.'}</p>
      <button class="g j" disabled={stan === 'czeka'} onClick={() => void odswiez()}>{stan === 'czeka' ? 'Pobieram…' : 'Odśwież dane'}</button>
      <div role="status">{stan === 'gotowe' && <p class="zolta">Dane są aktualne.</p>}</div>
      <div role="alert">{blad && <p class="zolta">{blad}</p>}</div>
    </div>
  );
}
