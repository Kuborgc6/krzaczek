import { useEffect, useState } from 'preact/hooks';
import type { Propozycja, Zgloszenie } from '../wspolne/typy.ts';
import { pobierzZgloszenia, wyslijPropozycje, wyslijZgloszenie, zamknijZgloszenie } from './api.ts';
import type { Nawigacja } from './adres.ts';
import { JednaPropozycja } from './Propozycje.tsx';
import { nazwa, type Rodzina } from './rodzina.ts';

/** Co zalogowana osoba może zmieniać. Brak tego obiektu znaczy: tylko ogląda. */
export type Zmiany = {
  login: string; admin: boolean; odswiez: () => Promise<void>;
  zgloszenia: Zgloszenie[]; bladZgloszen: string;
  zglos: (rodzaj: Zgloszenie['rodzaj'], cel: string, tresc: string) => Promise<void>;
  zaproponuj: (cel: string, p: Propozycja) => Promise<void>;
  zamknij: (id: string) => Promise<void>;
  pobierz: () => Promise<void>;
};

export function useZgloszenia(wlaczone: boolean, znak: unknown) {
  const [zgloszenia, ustaw] = useState<Zgloszenie[]>([]);
  const [bladZgloszen, ustawBlad] = useState('');
  const pobierz = async () => {
    try {
      ustaw(await pobierzZgloszenia());
      ustawBlad('');
    } catch (e) {
      ustawBlad((e as Error).message);
    }
  };
  useEffect(() => { if (wlaczone) void pobierz(); }, [wlaczone, znak]);
  return {
    zgloszenia, bladZgloszen, pobierz,
    zglos: async (rodzaj: Zgloszenie['rodzaj'], cel: string, tresc: string) => { await wyslijZgloszenie({ rodzaj, cel, tresc }); await pobierz(); },
    zaproponuj: async (cel: string, p: Propozycja) => { await wyslijPropozycje(cel, p); await pobierz(); },
    zamknij: async (id: string) => { await zamknijZgloszenie(id); await pobierz(); },
  };
}

/** Pilnuje jednej czynności naraz i zbiera jej błąd. */
export function useCzynnosc() {
  const [czeka, ustawCzeka] = useState(false);
  const [blad, ustawBlad] = useState('');
  const zrob = async (praca: () => Promise<void>) => {
    if (czeka) return;
    ustawBlad('');
    ustawCzeka(true);
    try {
      await praca();
    } catch (e) {
      ustawBlad((e as Error).message);
    } finally {
      ustawCzeka(false);
    }
  };
  return { czeka, blad, ustawBlad, zrob };
}
export const Blad = ({ tekst }: { tekst: string }) => <div role="alert">{tekst && <p class="zolta">{tekst}</p>}</div>;

export function FormularzZgloszenia({ pytanie, wymagane, onWyslij, onKoniec }: { pytanie: string; wymagane?: boolean; onWyslij: (tresc: string) => Promise<void>; onKoniec: () => void }) {
  const [tresc, ustaw] = useState('');
  const { czeka, blad, zrob } = useCzynnosc();
  return (
    <form class="formularz" onSubmit={(e) => { e.preventDefault(); void zrob(async () => { await onWyslij(tresc); onKoniec(); }); }}>
      <label class="f" for="zgl">{pytanie}</label>
      <textarea class="in" id="zgl" rows={3} maxLength={1000} required={wymagane} value={tresc} onInput={(e) => ustaw(e.currentTarget.value)} />
      <Blad tekst={blad} />
      <div class="acts">
        <button class="g" disabled={czeka}>{czeka ? 'Wysyłam…' : 'Wyślij zgłoszenie'}</button>
        <button class="g j" type="button" onClick={onKoniec}>Anuluj</button>
      </div>
    </form>
  );
}

export function ListaZgloszen({ r, nav, zmiany: z }: { r: Rodzina; nav: Nawigacja; zmiany: Zmiany }) {
  useEffect(() => { void z.pobierz(); }, []);
  const { czeka, blad, zrob } = useCzynnosc();
  return (
    <div class="karta">
      <h2>{z.admin ? 'Propozycje i zgłoszenia' : 'Twoje propozycje i zgłoszenia'}</h2>
      {z.zgloszenia.map((x) => {
        if (x.rodzaj === 'propozycja') return <JednaPropozycja key={x.id} r={r} x={x} zmiany={z} nav={nav} />;
        const skan = x.rodzaj === 'skan' ? r.drzewo.materialy.find((m) => m.id === x.cel) : null;
        const jest = !!skan || (x.rodzaj === 'osoba' && r.jest(x.cel));
        const tytul = skan ? skan.opis || 'Skan bez opisu' : jest ? nazwa(r.osoba(x.cel)) : x.rodzaj === 'skan' ? 'Tego skanu już nie ma' : 'Tej osoby już nie ma';
        return (
          <div key={x.id} class="zgl" data-testid="zgloszenie">
            <b>{x.rodzaj === 'skan' ? 'Usunąć skan: ' : 'Poprawić: '}{tytul}</b>
            {x.tresc && <p class="cytat">{x.tresc}</p>}
            <p class="sz">{[z.admin && x.kto, dzien(x.kiedy)].filter(Boolean).join(', ')}</p>
            <div class="acts">
              {jest && <button class="g j" onClick={() => nav.idz(skan ? { skan: x.cel } : { osoba: x.cel })}>Otwórz</button>}
              <button class="g j" disabled={czeka} onClick={() => void zrob(() => z.zamknij(x.id))}>{z.admin ? 'Załatwione' : 'Cofnij'}</button>
            </div>
          </div>
        );
      })}
      {!z.zgloszenia.length && !z.bladZgloszen && <p class="sz">{z.admin ? 'Nikt o nic nie prosi.' : 'Nic nie czeka na administratora. Poprawkę wyślesz na karcie osoby, a prośbę o usunięcie skanu przy skanie.'}</p>}
      <Blad tekst={blad || z.bladZgloszen} />
    </div>
  );
}
export const dzien = (kiedy: string) => { const d = new Date(kiedy); return Number.isNaN(+d) ? '' : d.toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' }); };
