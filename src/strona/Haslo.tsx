import { useEffect, useRef, useState } from 'preact/hooks';
import { HASLO_MIN } from '../wspolne/haslo.ts';
import { zmienHaslo } from './api.ts';

export function Haslo({ login, onKoniec, onWyloguj }: { login: string; onKoniec: (zmienione: boolean) => void; onWyloguj: () => void }) {
  const form = useRef<HTMLFormElement>(null);
  const [blad, ustawBlad] = useState('');
  const [czeka, ustawCzeka] = useState(false);
  const [widac, ustawWidac] = useState(false);
  useEffect(() => { form.current?.querySelector<HTMLInputElement>('[name=obecne]')?.focus(); }, []);

  const zapisz = async (e: SubmitEvent) => {
    e.preventDefault();
    const d = new FormData(form.current!);
    const [obecne, nowe, znowu] = ['obecne', 'nowe', 'znowu'].map((k) => String(d.get(k))) as [string, string, string];
    if (nowe.length < HASLO_MIN) return ustawBlad(`Nowe hasło musi mieć co najmniej ${HASLO_MIN} znaków.`);
    if (nowe !== znowu) return ustawBlad('Nowe hasła różnią się od siebie. Wpisz je jeszcze raz.');
    ustawBlad('');
    ustawCzeka(true);
    try {
      if ((await zmienHaslo(obecne, nowe)).zalogowany) onKoniec(true);
      else onWyloguj();
    } catch (x) {
      ustawBlad((x as Error).message);
      ustawCzeka(false);
    }
  };
  const pole = (nazwa: string, opis: string, auto: 'current-password' | 'new-password') => (
    <>
      <label class="f" for={`h-${nazwa}`}>{opis}</label>
      <input class="in" id={`h-${nazwa}`} name={nazwa} type={(widac ? 'text' : 'password') as 'text'} autocomplete={auto} autocapitalize="none" autocorrect="off" spellcheck={false} required />
    </>
  );
  return (
    <form ref={form} class="haslo" onSubmit={zapisz}>
      {/* Dla menedżera haseł, żeby wiedział, czyje hasło zapisać. */}
      <input type="text" name="login" value={login} autocomplete="username" readOnly hidden />
      {pole('obecne', 'Obecne hasło', 'current-password')}
      {pole('nowe', 'Nowe hasło', 'new-password')}
      {pole('znowu', 'Powtórz nowe hasło', 'new-password')}
      <label class="ptaszek"><input type="checkbox" checked={widac} onChange={(e) => ustawWidac(e.currentTarget.checked)} />Pokaż hasła</label>
      <p class="sz">Co najmniej {HASLO_MIN} znaków. To samo hasło działa w Grampsie. Na innych urządzeniach trzeba będzie zalogować się od nowa.</p>
      <div role="alert">{blad && <p class="zolta">{blad}</p>}</div>
      <div class="acts">
        <button class="g" disabled={czeka}>{czeka ? 'Chwileczkę…' : 'Zapisz nowe hasło'}</button>
        <button class="g j" type="button" onClick={() => onKoniec(false)}>Anuluj</button>
      </div>
    </form>
  );
}
