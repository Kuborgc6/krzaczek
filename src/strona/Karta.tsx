import { useEffect, useRef, useState } from 'preact/hooks';
import type { Fakt } from '../wspolne/typy.ts';
import type { Nawigacja } from './adres.ts';
import { Awatar, Dom, Ikona, WierszOsoby } from './drobne.tsx';
import { Kafel } from './Skany.tsx';
import { Ptaszek } from './Dowody.tsx';
import { JednaPropozycja } from './Propozycje.tsx';
import { PROG } from './foldery.ts';
import { nazwa, type Rodzina } from './rodzina.ts';
import { KOLORY_ZWIAZKOW } from './uklad.ts';
import { FormularzZgloszenia, type Zmiany } from './zgloszenia.tsx';

function Wiersz({ typ, f, id, nav, onPopraw }: { typ: string; f: Fakt | null; id: string; nav: Nawigacja; onPopraw?: () => void }) {
  const [glowne = 'data nieznana', ...reszta] = [f?.opis, f?.data?.tekst, f?.miejsce].filter(Boolean) as string[];
  return <div class="fk"><span>{typ}</span><b>{glowne}{reszta.length > 0 && <small>{reszta.join(', ')}</small>}</b>{(onPopraw || f?.dowody) && <div class="przy"><Ptaszek f={f} id={id} nav={nav} />{onPopraw && <Popraw co={[typ, f?.opis].filter(Boolean).join(', ')} onClick={onPopraw} />}</div>}</div>;
}

const Popraw = ({ co, onClick }: { co: string; onClick: () => void }) => <button class="kolko maly" aria-label={`Popraw: ${co}`} onClick={onClick}><Ikona co="popraw" /></button>;

/** `obok`: karta stoi obok drzewa, które pokazuje tę samą osobę, więc zamknięcie zostawia drzewo na niej. */
export function Karta({ r, id, nav, zmiany, obok }: { r: Rodzina; id: string; nav: Nawigacja; zmiany: Zmiany | null; obok: boolean }) {
  const zamknij = () => (obok ? nav.doDrzewa(id) : nav.wstecz({ osoba: '' }));
  const panel = useRef<HTMLElement>(null);
  useEffect(() => { panel.current?.scrollTo(0, 0); panel.current?.focus(); }, [id]);
  const o = r.osoba(id);
  const rola = (x: string, m: string, k: string, n: string) => ({ m, k, '?': n })[r.osoba(x).plec];
  const rodzice = r.rodzice(id);
  const wiersz = (x: string, rl: string) => <WierszOsoby key={x} r={r} id={x} rola={rl} widoczni={[id, ...rodzice]} onClick={() => nav.idz({ osoba: x })} />;
  const zwiazki = r.partnerzy(id);
  const wiele = zwiazki.length > 1;
  const rodzenstwo = r.rodzenstwo(id);
  const skany = r.skany(id);
  // Opis urodzin i śmierci z importu bywa powtórzeniem nazwiska, więc liczą się tylko data i miejsce.
  const admin = !!zmiany?.admin;
  const propozycje = zmiany?.zgloszenia.filter((x) => x.rodzaj === 'propozycja' && x.cel === id) ?? [];
  const forma = (co: string) => nav.idz({ osoba: id, forma: co });
  const popraw = (f: Fakt | null, typ: string) => (zmiany ? () => forma(f ? `fakt-${f.id}` : `nowy-${typ}`) : undefined);
  const bezOpisu = (f: Fakt | null) => f && { ...f, opis: '' };

  return (
    <aside class="panel" aria-label="Karta osoby" ref={panel} tabIndex={-1} onKeyDown={(e) => { if (e.key === 'Escape') zamknij(); }}>
      {!obok && <div class="acts rozstrzel">
        <div class="acts">
          <button class="kolko bialy" aria-label="Wróć" onClick={zamknij}><Ikona co="wstecz" /></button>
          <Dom nav={nav} />
        </div>
        <button class="g j bialy" onClick={() => nav.doDrzewa(id)}>Pokaż w drzewie</button>
      </div>}
      <div class="kto"><Awatar o={o} /><div><h1>{nazwa(o)}</h1><p>{r.dopisek(id)}</p>{o.inne.length > 0 && <p class="sz">także: {o.inne.join(', ')}</p>}</div>{obok && <button class="kolko bialy" aria-label="Zamknij kartę" onClick={zamknij}><Ikona co="zamknij" /></button>}</div>
      {zmiany && <div class="acts"><button class="g" onClick={() => forma('bliski')}>Dodaj bliskiego</button><button class="g j bialy" onClick={() => forma('dane')}>Popraw imię i nazwisko</button></div>}
      {zmiany && propozycje.length > 0 && <div class="karta"><h2>{admin ? 'Propozycje domowników' : 'Twoje propozycje'}</h2>{propozycje.map((x) => <JednaPropozycja key={x.id} r={r} x={x} zmiany={zmiany} nav={nav} naKarcie />)}</div>}
      <div class="kolumny"><div>
      <div class="karta">
        <h2>Fakty</h2>
        <Wiersz id={id} nav={nav} typ="Urodziny" f={bezOpisu(o.ur)} onPopraw={popraw(o.ur, 'Birth')} />
        {(o.zm || o.nieZyje) && <Wiersz id={id} nav={nav} typ="Śmierć" f={bezOpisu(o.zm)} onPopraw={popraw(o.zm, 'Death')} />}
        {o.fakty.map((f) => <Wiersz key={f.id} id={id} nav={nav} typ={f.typ} f={f} onPopraw={popraw(f, '')} />)}
        {zmiany && <button class="g j" onClick={() => forma('fakt')}>Dodaj fakt</button>}
      </div>
      {rodzice.length > 0 && (
        <div class="karta">
          <h2>Rodzice</h2>
          {rodzice.map((x) => wiersz(x, rola(x, 'ojciec', 'matka', 'rodzic')))}
          {rodzice.length === 1 && <p class="sz">Drugi rodzic nieznany</p>}
        </div>
      )}
      </div><div>
      {zwiazki.length > 0 && (
        <div class="karta">
          <h2>{wiele ? 'Związki i dzieci' : 'Związek i dzieci'}</h2>
          {zwiazki.map(({ zwiazek: z, osoba: q }, i) => {
            const co = z.malzenstwo ? `ślub, ${z.slub?.data?.tekst ?? 'data nieznana'}` : z.bezSlubu ? 'związek bez ślubu' : 'związek';
            const tytul = wiele ? `${i + 1}. ${co}` : co[0]!.toUpperCase() + co.slice(1);
            return (
              <div key={z.id} class={wiele ? 'mal' : ''} style={{ borderColor: KOLORY_ZWIAZKOW[i % 4]![2] }}>
                {q
                  ? <><div class="fk"><b>{tytul}{z.slub?.miejsce && <small>{z.slub.miejsce}</small>}{z.koniec && <small>{z.koniec}</small>}</b>{(z.slub?.dowody || z.rozwod?.dowody) && <div class="przy"><Ptaszek f={z.slub} id={id} nav={nav} /><Ptaszek f={z.rozwod} id={id} nav={nav} /></div>}</div>
                    {wiersz(q, z.koniec ? rola(q, 'były mąż', 'była żona', 'były małżonek') : z.malzenstwo ? rola(q, 'mąż', 'żona', 'małżonek') : rola(q, 'partner', 'partnerka', 'partner'))}</>
                  : <p class="sz">Drugi rodzic nieznany</p>}
                {z.dzieci.map((d) => wiersz(d.id, d.adopcja ? rola(d.id, 'syn adoptowany', 'córka adoptowana', 'dziecko adoptowane') : rola(d.id, 'syn', 'córka', 'dziecko')))}
                {zmiany && <div class="acts">
                  {z.slub ? <button class="g j" onClick={() => forma(`fakt-${z.slub!.id}`)}>Popraw ślub</button> : <button class="g j" onClick={() => forma(`zwiazek-${z.id}`)}>Dodaj ślub</button>}
                  {z.rozwod ? <button class="g j" onClick={() => forma(`fakt-${z.rozwod!.id}`)}>Popraw rozwód</button> : z.slub && !z.koniec && <button class="g j" onClick={() => forma(`zwiazek-${z.id}`)}>Dodaj rozwód</button>}
                </div>}
              </div>
            );
          })}
        </div>
      )}
      {rodzenstwo.length > 0 && (
        <div class="karta">
          <h2>Rodzeństwo</h2>
          {rodzenstwo.map((s) => wiersz(s.id, s.przyrodnie ? rola(s.id, 'brat przyrodni', 'siostra przyrodnia', 'rodzeństwo przyrodnie') : rola(s.id, 'brat', 'siostra', 'rodzeństwo')))}
        </div>
      )}
      </div></div>
      <h2>Dokumenty</h2>
      {skany.length
        ? <div class="pics">{skany.slice(0, PROG).map((m) => <Kafel key={m.id} m={m} onClick={() => nav.idz({ osoba: id, skan: m.id })} />)}</div>
        : <p>Nic tu jeszcze nie ma.</p>}
      {skany.length > PROG && <button class="g j bialy" onClick={() => nav.idz({ ekran: 'dokumenty', co: `p:${id}` })}>Otwórz folder ({skany.length})</button>}
      {zmiany && <button class="g j bialy" onClick={() => nav.idz({ ekran: 'dodaj', co: `p:${id}` })}>Dodaj zdjęcie lub dokument</button>}
      {zmiany && !admin && <Poprawka key={id} id={id} zmiany={zmiany} />}
    </aside>
  );
}

function Poprawka({ id, zmiany }: { id: string; zmiany: Zmiany }) {
  const [stan, ustaw] = useState<'' | 'pisze' | 'wyslane'>('');
  return (
    <div class="karta">
      <h2>Coś innego się nie zgadza?</h2>
      {stan === 'pisze'
        ? <FormularzZgloszenia pytanie="Co poprawić?" wymagane onWyslij={async (t) => { await zmiany.zglos('osoba', id, t); ustaw('wyslane'); }} onKoniec={() => ustaw((s) => (s === 'pisze' ? '' : s))} />
        : <>
            <p class="sz">Napisz własnymi słowami, na przykład gdy ktoś ma złych rodziców albo wpis trzeba usunąć. Dostanie to administrator.</p>
            <div role="status">{stan === 'wyslane' && <p class="zolta">Zgłoszenie wysłane. Znajdziesz je w Ustawieniach.</p>}</div>
            <button class="g j" onClick={() => ustaw('pisze')}>Zgłoś poprawkę</button>
          </>}
    </div>
  );
}
