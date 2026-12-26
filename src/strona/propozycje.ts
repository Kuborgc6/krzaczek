import { TYPY } from '../wspolne/fakty.ts';
import type { Fakt, NowaOsoba, Plec, Propozycja, TrescFaktu, ZmianaDanych, Zgloszenie } from '../wspolne/typy.ts';
import { stanDowodu } from './dowody.ts';
import { daneOsoby, ostrzezenie, ostrzezenieDaty, podobne } from './nowaosoba.ts';
import { nazwa, type Rodzina } from './rodzina.ts';

export type Wiersz = { pole: string; bylo: string; ma: string };
/** `zapis` to gotowa prośba do serwera. Brak znaczy, że propozycji nie da się już przyjąć. */
export type Rozpisana = { tytul: string; wiersze: Wiersz[]; uwagi: string[]; zapis: { metoda: 'POST' | 'PUT'; sciezka: string; cialo: object } | null; skan?: string };

const PLCIE: Record<Plec, string> = { k: 'kobieta', m: 'mężczyzna', '?': 'nie wiadomo' };
const POLA_OSOBY: [keyof ZmianaDanych, string][] = [['imie', 'Imię'], ['nazwisko', 'Nazwisko'], ['poMezu', 'Nazwisko po mężu'], ['plec', 'Płeć']];
const POLA_FAKTU: [keyof TrescFaktu, string][] = [['data', 'Kiedy'], ['miejsce', 'Gdzie'], ['opis', 'Opis']];
const KTOS_ZMIENIL = 'Ktoś zmienił to już po wysłaniu propozycji. Porównaj uważnie.';
const JUZ = 'W drzewie już tak jest. Możesz odrzucić tę propozycję.';

/** Fakt z karty osoby, także ślub i rozwód z jej związków. */
export function znajdzFakt(r: Rodzina, id: string, szukany: string): Fakt | null {
  const o = r.osoba(id);
  return [o.ur, o.zm, ...o.fakty, ...r.partnerzy(id).flatMap(({ zwiazek: z }) => [z.slub, z.rozwod])].find((f) => f?.id === szukany) ?? null;
}
/** Tylko to, co ktoś naprawdę zmienił w formularzu. */
export function roznica<T extends object>(bylo: T, jest: T): { dane: Partial<T>; bylo: Partial<T> } {
  const pola = (Object.keys(jest) as (keyof T)[]).filter((k) => String(jest[k]).trim() !== String(bylo[k]).trim());
  const wez = (x: T) => Object.fromEntries(pola.map((k) => [k, x[k]])) as Partial<T>;
  return { dane: wez(jest), bylo: wez(bylo) };
}

/** Układa propozycję na dzisiejszym drzewie: co było, co ma być i na co uważać. */
export function rozpisz(r: Rodzina, z: Zgloszenie): Rozpisana {
  const p = z.propozycja;
  const nie = (tytul: string, uwaga: string, wiersze: Wiersz[] = []): Rozpisana => ({ tytul, wiersze, uwagi: [uwaga], zapis: null });
  if (!p || !r.jest(z.cel)) return nie(p ? tytulBezOsoby(p) : 'Propozycja', 'Osoby, której to dotyczy, nie ma już w drzewie.');
  const o = r.osoba(z.cel);
  if (p.co === 'osoba') return nowaOsoba(r, z.cel, p);

  if (p.co === 'fakt') {
    const { typ, u } = p.dane;
    const tytul = `Dodać: ${TYPY[typ] ?? typ} (${nazwa(o)})`;
    const wiersze = POLA_FAKTU.flatMap(([k, pole]) => (p.dane[k] ? [{ pole, bylo: '', ma: p.dane[k] }] : []));
    if ('zwiazek' in u && !r.drzewo.zwiazki.some((x) => x.id === u.zwiazek)) return nie(tytul, 'Tego związku nie ma już w drzewie.', wiersze);
    if (znajdzFakt(r, z.cel, `krz${p.dane.klucz}`)) return nie(tytul, JUZ, wiersze);
    const uwaga = typ === 'Birth' ? ostrzezenieDaty(r, z.cel, p.dane.data) : '';
    return { tytul, wiersze, uwagi: uwaga ? [uwaga] : [], zapis: { metoda: 'POST', sciezka: '/api/fakty', cialo: p.dane } };
  }
  if (p.co === 'dane') {
    const teraz = daneOsoby(o);
    const tytul = `Poprawić: ${nazwa(o)}`;
    const { wiersze, uwagi } = porownaj(POLA_OSOBY, teraz, p.dane, p.bylo, (k, x) => (k === 'plec' ? PLCIE[x as Plec] : x));
    return uwagi === null ? nie(tytul, JUZ, wiersze)
      : { tytul, wiersze, uwagi, zapis: { metoda: 'PUT', sciezka: `/api/osoby/${z.cel}`, cialo: { ...teraz, ...p.dane, zmiana: o.zmiana } } };
  }
  const f = znajdzFakt(r, z.cel, p.fakt);
  if (p.co === 'dowod') {
    const m = r.drzewo.materialy.find((x) => x.id === p.skan);
    if (!f || !m) return nie(`Potwierdzić skanem (${nazwa(o)})`, m ? 'Tego faktu nie ma już w drzewie.' : 'Tego skanu nie ma już w drzewie.');
    const tytul = `Potwierdzić skanem: ${f.typ} (${nazwa(o)})`;
    const teraz = trescFaktu(f);
    const wiersze = [...POLA_FAKTU.map(([k, pole]) => ({ pole, bylo: '', ma: teraz[k] })), { pole: 'Skan', bylo: '', ma: m.opis || 'bez opisu' }].filter((x) => x.ma);
    if (stanDowodu(f, m.id)?.aktualny) return { ...nie(tytul, JUZ, wiersze), skan: m.id };
    return { tytul, wiersze, skan: m.id, uwagi: teraz.data === p.bylo ? [] : [KTOS_ZMIENIL], zapis: { metoda: 'PUT', sciezka: '/api/dowody', cialo: { skan: m.id, u: p.u, fakt: f.id, zmiana: f.zmiana, ma: true } } };
  }
  if (!f) return nie(`Poprawić fakt (${nazwa(o)})`, 'Tego faktu nie ma już w drzewie.');
  const tytul = `Poprawić: ${f.typ} (${nazwa(o)})`;
  const { wiersze, uwagi } = porownaj(POLA_FAKTU, trescFaktu(f), p.dane, p.bylo, (_, x) => x);
  if (uwagi === null) return nie(tytul, JUZ, wiersze);
  const uwaga = f === o.ur && p.dane.data ? ostrzezenieDaty(r, z.cel, p.dane.data) : '';
  return {
    tytul, wiersze, uwagi: [...uwagi, ...(uwaga ? [uwaga] : [])],
    zapis: { metoda: 'PUT', sciezka: `/api/fakty/${f.id}`, cialo: { u: p.u, zmiana: f.zmiana, data: p.dane.data ?? null, miejsce: p.dane.miejsce ?? f.miejsce, opis: p.dane.opis ?? f.opis } },
  };
}

export const trescFaktu = (f: Fakt): TrescFaktu => ({ data: f.data?.tekst ?? '', miejsce: f.miejsce, opis: f.opis });

/** `uwagi: null` znaczy, że wszystko jest już tak, jak ma być. */
function porownaj<T extends object>(pola: [keyof T, string][], teraz: T, ma: Partial<T>, bylo: Partial<T>, pokaz: (k: keyof T, x: string) => string): { wiersze: Wiersz[]; uwagi: string[] | null } {
  const ruszone = pola.filter(([k]) => ma[k] !== undefined);
  const wiersze = ruszone.map(([k, pole]) => ({ pole, bylo: pokaz(k, String(teraz[k])), ma: pokaz(k, String(ma[k])) }));
  const rozne = ruszone.filter(([k]) => teraz[k] !== ma[k]);
  if (!rozne.length) return { wiersze, uwagi: null };
  return { wiersze, uwagi: rozne.some(([k]) => teraz[k] !== bylo[k]) ? [KTOS_ZMIENIL] : [] };
}

const pelna = (n: NowaOsoba) => [n.imie || 'Imię nieznane', n.poMezu || n.nazwisko].filter(Boolean).join(' ');
const tytulBezOsoby = (p: Propozycja) => (p.co === 'osoba' && p.dane.osoba ? `Dodać osobę: ${pelna(p.dane.osoba)}` : 'Poprawka');

function nowaOsoba(r: Rodzina, cel: string, { dane: d }: Extract<Propozycja, { co: 'osoba' }>): Rozpisana {
  const n = d.osoba;
  const nie = (uwaga: string): Rozpisana => ({ tytul, wiersze: [], uwagi: [uwaga], zapis: null });
  const jest = !!d.istniejaca && r.jest(d.istniejaca);
  const tytul = n ? `Dodać osobę: ${pelna(n)}` : `Połączyć: ${jest ? nazwa(r.osoba(d.istniejaca)) : 'osoba, której już nie ma'}`;
  if (!n && !jest) return nie('Tej osoby nie ma już w drzewie.');
  const z = r.partnerzy(cel).find((x) => x.zwiazek.id === d.zwiazek);
  if (d.zwiazek && !z) return nie('Związku, którego to dotyczy, nie ma już w drzewie.');
  if (n && r.jest(`krz${d.klucz}`)) return nie(JUZ);
  if ((d.jako === 'ojciec' && r.ojciec(cel)) || (d.jako === 'matka' && r.matka(cel))) return nie(`Ta osoba ma już w drzewie ${d.jako === 'ojciec' ? 'ojca' : 'matkę'}.`);

  const plec = n?.plec ?? r.osoba(d.istniejaca).plec;
  const kim = {
    ojciec: 'ojciec', matka: 'matka', partner: { m: 'mąż albo partner', k: 'żona albo partnerka', '?': 'małżonek albo partner' }[plec],
    dziecko: { m: 'syn', k: 'córka', '?': 'dziecko' }[plec], rodzenstwo: { m: 'brat', k: 'siostra', '?': 'rodzeństwo' }[plec],
  }[d.jako];
  const drugi = d.jako === 'dziecko' ? (z?.osoba ? `, drugi rodzic: ${nazwa(r.osoba(z.osoba))}` : '')
    : d.jako === 'partner' && z ? `, rodzic dzieci: ${z.zwiazek.dzieci.map((x) => r.osoba(x.id).imie).join(', ')}` : '';
  const slub = d.jako !== 'partner' ? '' : { tak: d.slubData || 'tak, data nieznana', nie: 'bez ślubu', 'nie wiadomo': '' }[d.slub];
  const wiersze = ([
    ['Kim jest', kim + drugi], ['Nazwisko z domu', n?.poMezu ? n.nazwisko : ''], ['Data urodzenia', n?.ur], ['Miejsce urodzenia', n?.urMiejsce],
    ['Śmierć', n?.zm || (n?.nieZyje ? 'nie żyje, data nieznana' : '')], ['Ślub', slub],
  ] as [string, string | undefined][]).flatMap(([pole, ma]) => (ma ? [{ pole, bylo: '', ma }] : []));
  const dubel = n ? podobne(r, n)[0] : null;
  const wiek = ostrzezenie(r, cel, d.jako, d.zwiazek, n ? n.ur : String(r.osoba(d.istniejaca).ur?.data?.r || ''));
  return {
    tytul, wiersze, uwagi: [dubel && `W drzewie jest już podobna osoba: ${nazwa(dubel)}${dubel.ur?.data ? `, ur. ${dubel.ur.data.tekst}` : ''}. Sprawdź, czy to nie ta sama.`, wiek].filter((x) => !!x) as string[],
    zapis: { metoda: 'POST', sciezka: '/api/osoby', cialo: d },
  };
}
