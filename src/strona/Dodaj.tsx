import { PLIK_MB } from '../wspolne/pliki.ts';
import type { Nawigacja } from './adres.ts';
import { Dom, Ikona } from './drobne.tsx';
import { nazwa, type Rodzina } from './rodzina.ts';
import type { Wysylka } from './wysylka.ts';

/** Bez „image/*”, bo wtedy iPhone oddaje HEIC. Przy tej liście sam zamienia zdjęcia na JPG. */
const PLIKI = 'image/jpeg,image/png,image/webp,image/tiff,application/pdf';
const STAN = { czeka: 'Czeka', idzie: 'Wysyłam…', gotowe: 'Zapisany', byl: 'Już jest w drzewie', blad: '' };

export function Dodaj({ r, nav, skad, wysylka: w }: { r: Rodzina; nav: Nawigacja; skad: string; wysylka: Wysylka }) {
  const kto = skad.startsWith('p:') && r.jest(skad.slice(2)) ? skad.slice(2) : '';
  const folder = skad.startsWith('l:') ? skad.slice(2) : '';
  const ile = (s: string) => w.pliki.filter((p) => p.stan === s).length;
  const zapisane = ile('gotowe');
  const zle = ile('blad');
  const nowe = w.pliki.map((p) => p.id).filter((id) => r.drzewo.materialy.some((m) => m.id === id && m.doOpisania));
  return (
    <section class="view">
      <div class="wrap">
        <div class="gl"><button class="kolko bialy" aria-label="Wróć" onClick={() => nav.wstecz({ ekran: 'dokumenty', co: skad })}><Ikona co="wstecz" /></button><h1>Dodaj</h1><Dom nav={nav} /></div>
        <div class="karta wybor">
          <h2>Zdjęcia i dokumenty</h2>
          {kto && <p>Od razu podpiszę: <b>{nazwa(r.osoba(kto))}</b></p>}
          {folder && <p>Od razu trafią do folderu: <b>{folder}</b></p>}
          <p class="sz">Możesz wybrać kilka naraz. Najpierw się zapiszą, potem opiszesz je po kolei.</p>
          <label class="g"><Ikona co="plus" />Wybierz pliki
            <input type="file" multiple accept={PLIKI} onChange={(e) => { w.dodaj([...(e.currentTarget.files ?? [])], { osoba: kto, folder }); e.currentTarget.value = ''; }} />
          </label>
          <p class="sz">JPG, PNG, WEBP, TIFF lub PDF, każdy do {PLIK_MB} MB.</p>
        </div>
        {w.pliki.length > 0 && (
          <div class="karta">
            <div role="status">
              <h2>{w.trwa ? `Wysyłam ${Math.min(w.pliki.length, w.pliki.length - ile('czeka'))} z ${w.pliki.length}` : `Zapisane: ${zapisane}`}</h2>
              {w.trwa && <p class="sz">Nie zamykaj tej strony. Drzewo możesz oglądać.</p>}
              {!w.trwa && zle > 0 && <p class="zolta">{zle === 1 ? 'Jeden plik się nie zapisał.' : `Nie zapisały się pliki: ${zle}.`} Reszta jest bezpieczna.</p>}
            </div>
            {!w.trwa && (
              <div class="acts">
                {nowe.length > 0 && <button class="g" onClick={() => nav.idz({ skan: nowe[0]! })}>Opisz teraz</button>}
                {zle > 0 && <button class="g j" onClick={w.ponow}>Wyślij nieudane jeszcze raz</button>}
              </div>
            )}
            {!w.trwa && nowe.length > 0 && <p class="sz odstep">Możesz też opisać je kiedy indziej. Czekają na górze Dokumentów.</p>}
            <ul class="pliki">
              {w.pliki.map((p) => (
                <li key={p.nr} data-testid="plik" class={p.stan}>
                  <span>{p.plik.name}</span><small>{p.blad || STAN[p.stan]}</small>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
