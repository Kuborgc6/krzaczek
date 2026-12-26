import { useEffect, useState } from 'preact/hooks';
import { HASLO_MIN } from '../wspolne/haslo.ts';
import type { Domownik, RolaDomownika } from '../wspolne/typy.ts';
import { dodajDomownika, pobierzDomownikow, zmienDomownika } from './api.ts';
import { Zakladki } from './drobne.tsx';
import { losoweHaslo, zaproponujLogin } from './konta.ts';
import { Blad, useCzynnosc } from './zgloszenia.tsx';

const ROLE: Record<Domownik['rola'], string> = { administrator: 'Administrator', domownik: 'Dodaje i proponuje', oglada: 'Tylko ogląda', wylaczone: 'Wyłączone', inna: 'Inna rola z Grampsa' };
const DO_WYBORU: [RolaDomownika, string][] = [['domownik', ROLE.domownik], ['oglada', ROLE.oglada]];
type Dane = { login: string; haslo: string; nowe: boolean };

/** Tylko dla administratora: konta rodziny, bez wchodzenia do Grampsa. */
export function Domownicy() {
  const [lista, ustaw] = useState<Domownik[] | null>(null);
  // Naraz otwarte jest jedno: formularz nowego konta (pusty tekst) albo zmiany jednej osoby.
  const [otwarte, otworz] = useState<string | null>(null);
  const [nowe, ustawNowe] = useState<Dane | null>(null);
  const { blad, zrob } = useCzynnosc();
  const pobierz = async () => ustaw(await pobierzDomownikow());
  useEffect(() => { void zrob(pobierz); }, []);
  return (
    <div class="karta" data-testid="domownicy">
      <h2>Domownicy</h2>
      {lista?.map((d) => (
        <div key={d.login} class="zgl" data-konto={d.login}>
          <div class="konto">
            <div><b>{d.imie || d.login}</b><p class="sz">{[d.imie && `login: ${d.login}`, d.ja ? `${ROLE[d.rola]}, to Ty` : ROLE[d.rola]].filter(Boolean).join(', ')}</p></div>
            {(d.haslo || d.zmiana) && otwarte !== d.login && <button type="button" class="g j" aria-label={`Zmień: ${d.imie || d.login}`} onClick={() => { otworz(d.login); ustawNowe(null); }}>Zmień</button>}
          </div>
          {otwarte === d.login && <Zmiana key={d.login} d={d} pobierz={pobierz} onKoniec={() => otworz(null)} />}
        </div>
      ))}
      {!lista && !blad && <p class="sz">Wczytuję…</p>}
      <Blad tekst={blad} />
      {nowe ? <DaneWejscia d={nowe} onKoniec={() => ustawNowe(null)} />
        : otwarte === '' ? <Nowy onKoniec={(d) => { otworz(null); ustawNowe(d); if (d) void zrob(pobierz); }} />
        : lista && <button type="button" class="g" onClick={() => otworz('')}>Dodaj domownika</button>}
    </div>
  );
}

const PoleHasla = ({ id, etykieta, haslo, onZmiana }: { id: string; etykieta: string; haslo: string; onZmiana: (h: string) => void }) => (
  <>
    <label class="f" for={id}>{etykieta}</label>
    <input class="in" id={id} type="text" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck={false} maxLength={200} value={haslo} onInput={(e) => onZmiana(e.currentTarget.value)} />
    <button type="button" class="g j odstep" onClick={() => onZmiana(losoweHaslo())}>Wylosuj inne</button>
  </>
);
const sprawdz = (haslo: string) => { if (haslo.length < HASLO_MIN) throw new Error(`Hasło musi mieć co najmniej ${HASLO_MIN} znaków.`); };

function Nowy({ onKoniec }: { onKoniec: (d: Dane | null) => void }) {
  const [imie, ustawImie] = useState('');
  const [wlasny, ustawWlasny] = useState<string | null>(null);
  const [rola, ustawRole] = useState<RolaDomownika>('domownik');
  const [haslo, ustawHaslo] = useState(losoweHaslo);
  const { czeka, blad, zrob } = useCzynnosc();
  const login = wlasny ?? zaproponujLogin(imie);
  return (
    <form class="formularz" autocomplete="off" onSubmit={(e) => { e.preventDefault(); void zrob(async () => {
      sprawdz(haslo);
      await dodajDomownika({ imie, login, rola, haslo });
      onKoniec({ login, haslo, nowe: true });
    }); }}>
      <label class="f" for="k-imie">Imię</label>
      <input class="in" id="k-imie" autocomplete="off" maxLength={100} required value={imie} onInput={(e) => ustawImie(e.currentTarget.value)} />
      <label class="f" for="k-login">Login</label>
      <input class="in" id="k-login" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck={false} maxLength={30} required value={login} onInput={(e) => ustawWlasny(e.currentTarget.value.trim().toLowerCase())} />
      <span class="f">Co może</span>
      <Zakladki<RolaDomownika> nazwa="Co może" wybrana={rola} onWybor={ustawRole} opcje={DO_WYBORU} />
      <p class="sz">{rola === 'domownik' ? 'Dodaje i opisuje skany. Zmiany w drzewie wysyła Ci jako propozycje.' : 'Widzi całe drzewo i dokumenty, ale niczego nie dodaje.'}</p>
      <PoleHasla id="k-haslo" etykieta="Hasło na start" haslo={haslo} onZmiana={ustawHaslo} />
      <Blad tekst={blad} />
      <div class="acts">
        <button class="g" disabled={czeka}>{czeka ? 'Zakładam…' : 'Załóż konto'}</button>
        <button type="button" class="g j" onClick={() => onKoniec(null)}>Anuluj</button>
      </div>
    </form>
  );
}

function Zmiana({ d, pobierz, onKoniec }: { d: Domownik; pobierz: () => Promise<void>; onKoniec: () => void }) {
  const [krok, ustawKrok] = useState<'' | 'haslo' | 'wylacz'>('');
  const [haslo, ustawHaslo] = useState(losoweHaslo);
  const [gotowe, ustawGotowe] = useState(false);
  const { czeka, blad, zrob } = useCzynnosc();
  const rola = (x: RolaDomownika) => zrob(async () => { await zmienDomownika(d.login, { rola: x }); await pobierz(); onKoniec(); });
  if (gotowe) return <DaneWejscia d={{ login: d.login, haslo, nowe: false }} onKoniec={onKoniec} />;
  if (krok === 'haslo') return (
    <form class="formularz" autocomplete="off" onSubmit={(e) => { e.preventDefault(); void zrob(async () => { sprawdz(haslo); await zmienDomownika(d.login, { haslo }); ustawGotowe(true); }); }}>
      <PoleHasla id="k-nowe" etykieta="Nowe hasło" haslo={haslo} onZmiana={ustawHaslo} />
      <p class="sz">Stare przestanie działać, a osoba zostanie wylogowana na wszystkich urządzeniach.</p>
      <Blad tekst={blad} />
      <div class="acts"><button class="g" disabled={czeka}>{czeka ? 'Zapisuję…' : 'Zapisz hasło'}</button><button type="button" class="g j" onClick={() => ustawKrok('')}>Anuluj</button></div>
    </form>
  );
  if (krok === 'wylacz') return (
    <div class="zolta">
      <p>{d.imie || d.login} nie wejdzie do Krzaczka ani do Grampsa. Wszystko, co dodała ta osoba, zostanie. Konto możesz potem włączyć.</p>
      <div class="acts"><button type="button" class="g zle" disabled={czeka} onClick={() => void rola('wylaczone')}>Tak, wyłącz</button><button type="button" class="g bialy ciemny" onClick={() => ustawKrok('')}>Zostaw</button></div>
      <Blad tekst={blad} />
    </div>
  );
  return (
    <>
      {d.zmiana && <>
        <span class="f">{d.rola === 'wylaczone' ? 'Włącz konto. Co ta osoba może?' : 'Co może'}</span>
        <div class="chipy" role="group" aria-label="Co może">
          {DO_WYBORU.map(([k, t]) => <button key={k} type="button" class={`chip lamany ${d.rola === k ? 'on' : 'jasny'}`} aria-pressed={d.rola === k} disabled={czeka} onClick={() => (d.rola === k ? undefined : void rola(k))}>{t}</button>)}
        </div>
      </>}
      <Blad tekst={blad} />
      <div class="acts">
        {d.haslo && d.rola !== 'wylaczone' && <button type="button" class="g j" onClick={() => ustawKrok('haslo')}>Ustaw nowe hasło</button>}
        {d.zmiana && d.rola !== 'wylaczone' && <button type="button" class="g j" onClick={() => ustawKrok('wylacz')}>Wyłącz konto</button>}
        <button type="button" class="g j" onClick={onKoniec}>Zamknij</button>
      </div>
    </>
  );
}

/** Jedyna chwila, gdy hasło widać. Serwer go nie pamięta. */
function DaneWejscia({ d, onKoniec }: { d: Dane; onKoniec: () => void }) {
  const [skopiowane, ustaw] = useState('');
  const tekst = `Krzaczek: ${location.origin}\nLogin: ${d.login}\nHasło: ${d.haslo}`;
  return (
    <div class="zolta" data-testid="dane-wejscia">
      <p><b>{d.nowe ? 'Konto gotowe.' : 'Hasło zmienione.'}</b> Przekaż te dane tej osobie. Hasła później już nie zobaczysz.</p>
      <p class="dane-wejscia">{tekst}</p>
      {d.nowe && <p>Dopisz też jej adres mail do listy w Cloudflare Access. Bez tego Cloudflare jej nie wpuści.</p>}
      <div class="acts">
        <button type="button" class="g" onClick={() => void navigator.clipboard.writeText(tekst).then(() => ustaw('Skopiowane.'), () => ustaw('Nie udało się skopiować. Zaznacz tekst palcem.'))}>Skopiuj</button>
        <button type="button" class="g bialy ciemny" onClick={onKoniec}>Gotowe</button>
      </div>
      <p role="status">{skopiowane}</p>
    </div>
  );
}
