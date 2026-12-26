import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { Ikona } from './drobne.tsx';
import { skala } from './tekst.ts';

export type Pudlo = { x0: number; x1: number; y0: number; y1: number };
type Props = {
  pudlo: Pudlo;
  /** Zmiana klucza ustawia widok od nowa. */
  klucz: string;
  tryb: 'drzewo' | 'klepsydra' | 'wachlarz';
  /** Prawą połowę zajmuje karta osoby. */
  obok: boolean;
  onStuk: (id: string) => void;
  onStos: () => void;
  /** Ktoś oddalił widok, więc jest miejsce na dalszą rodzinę. */
  onOddal: () => void;
  children: ComponentChildren;
};
/** Telefon trzymany bokiem. Ta sama granica jest w styl.css. */
const niski = () => innerHeight <= 500;
type Polozenie = { x: number; y: number; k: number };

/** Przesuwanie palcem i myszą, szczypanie, kółko. Stuknięcie rozpoznaje po tym, że palec się nie ruszył. */
export function Plotno({ pudlo, klucz, tryb, obok, onStuk, onStos, onOddal, children }: Props) {
  const ekran = useRef<HTMLElement>(null);
  const scena = useRef<HTMLDivElement>(null);
  const v = useRef<Polozenie>({ x: innerWidth / 2, y: innerHeight / 2, k: 1 });
  const teraz = useRef({ pudlo, tryb, onStuk, onStos, onOddal });
  teraz.current = { pudlo, tryb, onStuk, onStos, onOddal };
  const anim = useRef(0);
  const startowe = useRef(1);
  const dopasuj = useRef(false);

  const szer = () => ekran.current?.clientWidth || innerWidth;
  const pokaz = () => {
    const { pudlo: b } = teraz.current;
    const p = v.current;
    p.x = Math.min(szer() - 80 - b.x0 * p.k, Math.max(80 - b.x1 * p.k, p.x));
    p.y = Math.min(innerHeight - 220 - b.y0 * p.k, Math.max(220 - b.y1 * p.k, p.y));
    if (scena.current) scena.current.style.transform = `translate(${p.x}px,${p.y}px) scale(${p.k})`;
  };
  const jedz = (x: number, y: number, k: number) => {
    cancelAnimationFrame(anim.current);
    const a = { ...v.current };
    const t0 = performance.now();
    const czas = matchMedia('(prefers-reduced-motion:reduce)').matches ? 1 : 380;
    const krok = (t: number) => {
      const u = Math.min(1, Math.max(0, t - t0) / czas);
      const e = 1 - (1 - u) ** 3;
      v.current = { x: a.x + (x - a.x) * e, y: a.y + (y - a.y) * e, k: a.k + (k - a.k) * e };
      pokaz();
      if (u < 1) anim.current = requestAnimationFrame(krok);
    };
    anim.current = requestAnimationFrame(krok);
  };
  const okno = () => {
    // Paski rosną z wielkością tekstu, więc mierzymy je zamiast zgadywać.
    const pasek = (s: string) => document.querySelector(s)?.getBoundingClientRect();
    // Na komputerze menu jest u góry, więc od dołu nie ogranicza.
    const doly = [pasek('.mini'), pasek('.nav')].flatMap((r) => (r && r.top > 0 ? [r.top] : []));
    return { gora: (pasek('.gora')?.bottom ?? 0) + 12, dol: Math.min(innerHeight, ...doly) - 12, szer: szer() };
  };
  /** Na komputerze paski stoją w lewych rogach. Gdy drzewo ich nie dotknie, dostaje całą wysokość. */
  const miejsceNa = (b: Pudlo) => {
    const o = okno();
    const belka = document.querySelector('.nav')?.getBoundingClientRect();
    if (!belka || belka.top > 0) return o;
    const cale = { ...o, gora: belka.bottom + 12, dol: innerHeight - 12 };
    const k = Math.min(1.15, (cale.dol - cale.gora) / (b.y1 - b.y0));
    const wolne = Math.max(...[...document.querySelectorAll('.mini,.gora .tabs,.gora .strona')].map((e) => e.getBoundingClientRect().right));
    return o.szer / 2 + b.x0 * k > wolne ? cale : o;
  };
  const calosc = () => {
    const { pudlo: b } = teraz.current;
    const o = miejsceNa(b);
    const k = Math.min((o.szer - (o.szer > 860 ? 170 : 20)) / (b.x1 - b.x0), (o.dol - o.gora) / (b.y1 - b.y0), 1.15);
    jedz(o.szer / 2 - ((b.x0 + b.x1) / 2) * k, (o.gora + o.dol) / 2 - ((b.y0 + b.y1) / 2) * k, k);
  };
  const srodkuj = () => {
    dopasuj.current = false;
    const { pudlo: b, tryb: t } = teraz.current;
    const o = miejsceNa(b);
    if (niski()) return jedz(innerWidth / 2, t === 'wachlarz' ? o.dol - 60 : (o.gora + o.dol) / 2, startowe.current = t === 'klepsydra' ? 0.62 : 0.74);
    const telefon = innerWidth < 700;
    if (t === 'wachlarz') return telefon ? jedz(innerWidth / 2, o.dol - 90, 0.82) : calosc();
    const miejsce = o.dol - o.gora;
    const wys = b.y1 - b.y0;
    // Osoba stoi na środku, więc liczy się dłuższy bok.
    const miesci = Math.min(miejsce / wys, (o.szer / 2 - 24) / Math.max(-b.x0, b.x1));
    const k = startowe.current = telefon ? Math.min(1, 0.86 * skala()) : Math.min(1.15, Math.max(0.64, miesci));
    const y = telefon
      ? Math.min(o.gora + (t === 'klepsydra' ? 242 : miejsce * 0.56), o.dol - 80)
      : Math.max(o.gora, o.gora + (miejsce - wys * k) / 2) - b.y0 * k;
    jedz(o.szer / 2, y, k);
  };
  const przybliz = (f: number, cx: number, cy: number) => {
    cancelAnimationFrame(anim.current);
    const p = v.current;
    const k = Math.min(2.4, Math.max(0.2, p.k * f));
    v.current = { x: cx - ((cx - p.x) * k) / p.k, y: cy - ((cy - p.y) * k) / p.k, k };
    pokaz();
    if (f < 1 && k < 0.8 * startowe.current) teraz.current.onOddal();
  };

  const pokazCalosc = () => {
    dopasuj.current = true;
    teraz.current.onOddal();
    calosc();
  };

  useLayoutEffect(srodkuj, [klucz, obok]);
  // Po dołożeniu dalszej rodziny całość jest większa, więc dopasowujemy jeszcze raz.
  useLayoutEffect(() => {
    if (dopasuj.current) calosc();
    dopasuj.current = false;
  }, [pudlo.x0, pudlo.x1, pudlo.y0, pudlo.y1]);
  useEffect(() => {
    const el = ekran.current!;
    const palce = new Map<number, [number, number]>();
    let ruch = 0;
    let cel: HTMLElement | SVGElement | null = null;
    const znajdz = (e: Event) => (e.target as Element).closest<HTMLElement | SVGElement>('[data-p],[data-stos]');
    const stuk = (x: HTMLElement | SVGElement) => ('stos' in x.dataset ? teraz.current.onStos() : teraz.current.onStuk(x.dataset.p!));
    const na = <K extends keyof HTMLElementEventMap>(typ: K, f: (e: HTMLElementEventMap[K]) => void, o?: AddEventListenerOptions) => el.addEventListener(typ, f, { signal: koniec.signal, ...o });
    const koniec = new AbortController();

    na('pointerdown', (e) => {
      if ((e.target as Element).closest('button') || (e.pointerType === 'mouse' && e.button)) return;
      cancelAnimationFrame(anim.current);
      if (palce.size) ruch = 99;
      else { ruch = 0; cel = znajdz(e); }
      palce.set(e.pointerId, [e.clientX, e.clientY]);
      el.setPointerCapture(e.pointerId);
    });
    na('pointermove', (e) => {
      const stary = palce.get(e.pointerId);
      if (!stary) return;
      const nowy: [number, number] = [e.clientX, e.clientY];
      const drugi = palce.size === 2 ? [...palce].find(([i]) => i !== e.pointerId)?.[1] : null;
      const [dx, dy] = [nowy[0] - stary[0], nowy[1] - stary[1]];
      if (drugi) {
        const odl = (a: [number, number]) => Math.max(1, Math.hypot(a[0] - drugi[0], a[1] - drugi[1]));
        v.current.x += dx / 2;
        v.current.y += dy / 2;
        przybliz(odl(nowy) / odl(stary), (nowy[0] + drugi[0]) / 2, (nowy[1] + drugi[1]) / 2);
      } else {
        ruch += Math.hypot(dx, dy);
        if (ruch > 8) {
          v.current.x += dx;
          v.current.y += dy;
          pokaz();
        }
      }
      palce.set(e.pointerId, nowy);
    });
    const puszcza = (e: PointerEvent) => {
      if (palce.delete(e.pointerId) && !palce.size && ruch <= 8 && cel && e.type === 'pointerup') stuk(cel);
    };
    na('pointerup', puszcza);
    na('pointercancel', puszcza);
    na('wheel', (e) => { e.preventDefault(); przybliz(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY); }, { passive: false });
    na('keydown', (e) => {
      const x = znajdz(e);
      if (x && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); stuk(x); }
    });
    // Klawiatura telefonu zmienia tylko wysokość, wtedy niczego nie przestawiamy.
    let bylo = innerWidth;
    addEventListener('resize', () => { if (bylo !== innerWidth) { bylo = innerWidth; srodkuj(); } }, { signal: koniec.signal });
    return () => { koniec.abort(); cancelAnimationFrame(anim.current); };
  }, []);

  return (
    <section class="view plotno" ref={ekran} aria-label="Drzewo rodziny">
      <div class="scena" ref={scena}>{children}</div>
      <div class="zoom">
        <button class="pm" aria-label="Powiększ" onClick={() => przybliz(1.3, szer() / 2, innerHeight / 2)}><Ikona co="plus" /></button>
        <button class="pm" aria-label="Pomniejsz" onClick={() => przybliz(0.77, szer() / 2, innerHeight / 2)}><Ikona co="minus" /></button>
        <button aria-label="Pokaż całość" onClick={pokazCalosc}><Ikona co="calosc" /></button>
      </div>
    </section>
  );
}
