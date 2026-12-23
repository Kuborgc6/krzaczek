import { useState } from 'preact/hooks';
import { zaloguj } from './api.ts';

export function Logowanie({ onWejscie }: { onWejscie: () => void }) {
  const [blad, ustawBlad] = useState('');
  const [czeka, ustawCzeka] = useState(false);
  const wyslij = async (e: SubmitEvent) => {
    e.preventDefault();
    const f = e.currentTarget as HTMLFormElement;
    const d = new FormData(f);
    ustawBlad('');
    ustawCzeka(true);
    try {
      await zaloguj(String(d.get('login')), String(d.get('haslo')));
      onWejscie();
    } catch (x) {
      ustawBlad((x as Error).message);
      ustawCzeka(false);
      f.querySelector<HTMLInputElement>('[name=haslo]')?.select();
    }
  };
  return (
    <main class="komunikat">
      <h1>Krzaczek</h1>
      <p>Nasze rodzinne drzewo. Wejdź swoim kontem.</p>
      <form onSubmit={wyslij}>
        <label class="f" for="login">Login</label>
        <input class="in" id="login" name="login" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck={false} required />
        <label class="f" for="haslo">Hasło</label>
        <input class="in" id="haslo" name="haslo" type="password" autocomplete="current-password" required />
        <div role="alert">{blad && <p class="zolta">{blad}</p>}</div>
        <button class="g" disabled={czeka}>{czeka ? 'Chwileczkę…' : 'Wejdź'}</button>
      </form>
    </main>
  );
}
