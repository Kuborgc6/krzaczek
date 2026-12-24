import { useState } from 'preact/hooks';
import { wyloguj } from './api.ts';
import type { Nawigacja } from './adres.ts';
import { Dom, Zakladki } from './drobne.tsx';
import { ROZMIARY, rozmiar, zapamietaj, type Rozmiar } from './tekst.ts';

export function Ustawienia({ nav, login, admin, onWyloguj }: { nav: Nawigacja; login: string; admin: boolean; onWyloguj: () => void }) {
  const [r, ustaw] = useState(rozmiar);
  const [blad, ustawBlad] = useState('');
  return (
    <section class="view">
      <div class="wrap">
        <div class="gl"><h1>Ustawienia</h1><Dom nav={nav} /></div>
        <div class="karta">
          <h2>Wielkość tekstu</h2>
          <Zakladki<Rozmiar> nazwa="Wielkość tekstu" wybrana={r} onWybor={(x) => { zapamietaj(x); ustaw(x); }}
            opcje={(Object.keys(ROZMIARY) as Rozmiar[]).map((k) => [k, ROZMIARY[k][0]])} />
          <p class="sz">Zmiana działa tylko na tym urządzeniu.</p>
        </div>
        <div class="karta">
          <h2>Konto</h2>
          <div class="fk"><span>Login</span><b>{login}</b></div>
          <div class="fk"><span>Rola</span><b>{admin ? 'Administrator' : 'Domownik'}</b></div>
          <button class="g j" onClick={() => void wyloguj().then(onWyloguj, () => ustawBlad('Nie udało się wylogować. Sprawdź internet i spróbuj jeszcze raz.'))}>Wyloguj</button>
          <div role="alert">{blad && <p class="zolta">{blad}</p>}</div>
        </div>
        <p class="sz">Ta wersja tylko pokazuje drzewo i dokumenty. Dodawania i poprawiania jeszcze w niej nie ma.</p>
      </div>
    </section>
  );
}
