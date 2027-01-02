import { useEffect, useMemo, useState } from 'preact/hooks';
import type { Material, Ramka } from '../wspolne/typy.ts';
import { BladApi, opiszSkan } from './api.ts';
import { Awatar, Ikona, Obraz, PoleDaty, Zakladki, ZLA_DATA, zlaData } from './drobne.tsx';
import { doWyslania, kadrTwarzy, nowySzkic, podpowiedzi, szkice, type Szkic } from './opisywanie.ts';
import { znajdzFakt } from './propozycje.ts';
import { nazwa, type Rodzina } from './rodzina.ts';
import { Szukaj } from './Szukaj.tsx';
import { CoPotwierdza } from './Dowody.tsx';
import { faktySkanu, zmianyDowodow } from './dowody.ts';
import { Blad, useCzynnosc, type Zmiany } from './zgloszenia.tsx';

const TWARZ = 22;
type Wskazanie = { x: number; y: number; w: number; h: number; rozmiar: number } | 'bez';
const ramkaZ = (t: Wskazanie | null): Ramka | null => (t && t !== 'bez' ? kadrTwarzy(t.x, t.y, t.w, t.h, t.rozmiar) : null);
export const styl = (r: Ramka) => ({ left: `${r[0]}%`, top: `${r[1]}%`, width: `${r[2] - r[0]}%`, height: `${r[3] - r[1]}%` });

type Props = { r: Rodzina; m: Material; nastepny: string; zmiany: Zmiany; onNastepny: () => void; onKoniec: (zapisane: boolean) => void };

export function Opis({ r, m, nastepny, zmiany: { admin, odswiez, zaproponuj }, onNastepny, onKoniec }: Props) {
  const [s, ustaw] = useState<Szkic>(() => szkice.get(m.id) ?? nowySzkic(m));
  const [wskazane, wskaz] = useState<Wskazanie | null>(null);
  const [wlasna, ustawWlasna] = useState('');
  const [konflikt, ustawKonflikt] = useState(false);
  const { czeka, blad, ustawBlad, zrob } = useCzynnosc();
  const uzywane = useMemo(() => r.drzewo.materialy.flatMap((x) => x.etykiety), [r]);
  const zmien = (co: Partial<Szkic>) => ustaw((x) => { const y = { ...x, ...co }; szkice.set(m.id, y); return y; });
  const dowody = s.dowody ?? faktySkanu(r, m.id).map(({ f }) => f.id);
  const obraz = m.mime !== 'application/pdf';
  const nowaRamka = ramkaZ(wskazane);

  // Po „Wczytaj aktualny opis” przychodzi nowa wersja skanu, a szkicu już nie ma.
  useEffect(() => { if (konflikt && !szkice.has(m.id)) { ustaw(nowySzkic(m)); ustawKonflikt(false); ustawBlad(''); } }, [m]);

  const dodajEtykiete = (e: string) => {
    const czysta = e.replace(/\s+/g, ' ').trim();
    if (czysta && !s.etykiety.some((x) => x.toLocaleLowerCase('pl') === czysta.toLocaleLowerCase('pl'))) zmien({ etykiety: [...s.etykiety, czysta] });
  };
  const podpisz = (id: string) => {
    const juz = s.osoby.find((o) => o.id === id);
    const rect = nowaRamka ?? juz?.rect ?? null;
    zmien({ osoby: juz ? s.osoby.map((o) => (o.id === id ? { ...o, rect } : o)) : [...s.osoby, { id, rect }] });
    wskaz(null);
  };
  const zapisz = (dalej: boolean) => zrob(async () => {
    if (s.data.trim() !== s.dataBylo && zlaData(s.data)) throw new Error(ZLA_DATA);
    // Wpisana, ale niedodana etykieta też się liczy.
    const reszta = wlasna.trim();
    const zmienione = zmianyDowodow(r, m.id, s.osoby.map((o) => o.id), dowody);
    try {
      // Propozycje idą pierwsze, bo wysłane drugi raz się nie powtórzą, a opis zmienia wersję skanu.
      if (!admin) for (const { fakt, u, cel, ma } of zmienione) if (ma) await zaproponuj(cel, { co: 'dowod', skan: m.id, fakt, u, bylo: znajdzFakt(r, cel, fakt)?.data?.tekst ?? '' });
      await opiszSkan(m.id, { ...doWyslania(m, reszta ? { ...s, etykiety: [...s.etykiety, reszta] } : s), dowody: admin ? zmienione.map(({ fakt, zmiana, ma }) => ({ fakt, zmiana, ma })) : [] });
    } catch (e) {
      if (e instanceof BladApi && e.kod === 409) ustawKonflikt(true);
      throw e;
    }
    szkice.delete(m.id);
    await odswiez().catch(() => {});
    if (dalej) onNastepny();
    else onKoniec(true);
  });
  const wczytajNowy = () => { szkice.delete(m.id); void zrob(odswiez); };

  return (
    <form class="two" onSubmit={(e) => { e.preventDefault(); void zapisz(!!nastepny && m.doOpisania); }}>
      <div class="lewa">
        <div class={`photo ${obraz ? 'celuj' : ''}`} onClick={(e) => {
          const img = e.currentTarget.querySelector('img');
          if (!obraz || !img) return;
          const b = img.getBoundingClientRect();
          wskaz({ x: ((e.clientX - b.left) / b.width) * 100, y: ((e.clientY - b.top) / b.height) * 100, w: b.width, h: b.height, rozmiar: wskazane && wskazane !== 'bez' ? wskazane.rozmiar : TWARZ });
        }}>
          <Obraz key={m.id} id={m.id} rodzaj="duza" opis={m.opis} />
          {s.osoby.map(({ id, rect }) => rect && r.jest(id) && <span key={id} class="ramka" style={styl(rect)}><span>{r.osoba(id).imie}</span></span>)}
          {nowaRamka && <span class="ramka nowa" style={styl(nowaRamka)} />}
        </div>
        {!wskazane && <p class="sz">{obraz ? 'Dotknij twarzy na zdjęciu, żeby ją podpisać.' : 'Podpisz osoby, których dotyczy ten dokument.'}</p>}
        {wskazane && (
          <div class="ktoto">
            <div class="gl"><h3>Kto to jest?</h3>
              {wskazane !== 'bez' && <>
                <button type="button" class="kolko bialy" aria-label="Mniejsza ramka" onClick={() => wskaz({ ...wskazane, rozmiar: Math.max(6, wskazane.rozmiar / 1.3) })}><Ikona co="minus" /></button>
                <button type="button" class="kolko bialy" aria-label="Większa ramka" onClick={() => wskaz({ ...wskazane, rozmiar: Math.min(100, wskazane.rozmiar * 1.3) })}><Ikona co="plus" /></button>
              </>}
              <button type="button" class="kolko bialy" aria-label="Nie podpisuj" onClick={() => wskaz(null)}><Ikona co="zamknij" /></button>
            </div>
            <Szukaj r={r} onWybor={podpisz} />
          </div>
        )}
        {s.osoby.filter((o) => r.jest(o.id)).map((o) => (
          <div key={o.id} class="rz" data-testid="podpis">
            <Awatar o={r.osoba(o.id)} />
            <span class="t"><b>{nazwa(r.osoba(o.id))}</b>{o.stala && <small>podpis z wydarzenia w Grampsie</small>}</span>
            {!o.stala && <button type="button" class="kolko" aria-label={`Zdejmij: ${nazwa(r.osoba(o.id))}`} onClick={() => zmien({ osoby: s.osoby.filter((x) => x.id !== o.id) })}><Ikona co="zamknij" /></button>}
          </div>
        ))}
        {!wskazane && <button type="button" class="g j" onClick={() => wskaz('bez')}>Dodaj osobę{obraz && ' bez zaznaczania'}</button>}
      </div>
      <div class="formularz">
        <label class="f" for="o-opis">Opis</label>
        <textarea class="in" id="o-opis" rows={2} maxLength={500} placeholder="np. Wigilia u babci w Lipnicy" value={s.opis} onInput={(e) => zmien({ opis: e.currentTarget.value })} />
        <PoleDaty id="o-data" data={s.data} bylo={s.dataBylo} onZmiana={(data) => zmien({ data })} />
        {obraz && <>
          <span class="f">Co to jest</span>
          <Zakladki<Material['rodzaj']> nazwa="Co to jest" wybrana={s.rodzaj} onWybor={(rodzaj) => zmien({ rodzaj })} opcje={[['zdjecie', 'Zdjęcie'], ['dokument', 'Dokument']]} />
        </>}
        <CoPotwierdza r={r} m={m} osoby={s.osoby.map((o) => o.id)} wybrane={dowody} admin={admin} dokument={!obraz || s.rodzaj === 'dokument'} onZmiana={(x) => zmien({ dowody: x })} />
        <span class="f">Etykiety</span>
        <div class="chipy">
          {s.etykiety.map((e) => <button key={e} type="button" class="chip on" aria-label={`Zdejmij etykietę ${e}`} onClick={() => zmien({ etykiety: s.etykiety.filter((x) => x !== e) })}>{e}<Ikona co="zamknij" /></button>)}
          {podpowiedzi(s.opis, uzywane, s.etykiety, r.drzewo.foldery).map((e) => <button key={e} type="button" class="chip jasny" onClick={() => dodajEtykiete(e)}><Ikona co="plus" />{e}</button>)}
        </div>
        <div class="wlasna">
          <input class="in" aria-label="Własna etykieta" placeholder="Własna etykieta" maxLength={40} value={wlasna} onInput={(e) => ustawWlasna(e.currentTarget.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && wlasna.trim()) { e.preventDefault(); dodajEtykiete(wlasna); ustawWlasna(''); } }} />
          {wlasna.trim() && <button type="button" class="g j" onClick={() => { dodajEtykiete(wlasna); ustawWlasna(''); }}>Dopisz</button>}
        </div>
        <Blad tekst={blad} />
        {konflikt
          ? <button type="button" class="g" disabled={czeka} onClick={wczytajNowy}>Wczytaj aktualny opis</button>
          : <div class="acts">
              {nastepny && m.doOpisania
                ? <button class="g" disabled={czeka}>{czeka ? 'Zapisuję…' : 'Zapisz i następny'}</button>
                : <button class="g" disabled={czeka}>{czeka ? 'Zapisuję…' : 'Zapisz'}</button>}
              <button type="button" class="g j" onClick={() => { szkice.delete(m.id); onKoniec(false); }}>{m.doOpisania ? 'Opiszę później' : 'Anuluj'}</button>
            </div>}
      </div>
    </form>
  );
}
