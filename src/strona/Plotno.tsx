import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { Ikona } from './drobne.tsx';

export type Pudlo = { x0: number; x1: number; y0: number; y1: number };
type Props = {
  pudlo: Pudlo;
  /** Zmiana klucza ustawia widok od nowa. */
  klucz: string;
  tryb: 'drzewo' | 'klepsydra' | 'wachlarz';
  onStuk: (id: string) => void;
  onStos: () => void;
  children: ComponentChildren;
};
/** Telefon trzymany bokiem. Ta sama granica jest w styl.css. */
const niski = () => innerHeight <= 500;
type Polozenie = { x: number; y: number; k: number };

/** Przesuwanie palcem i myszą, szczypanie, kółko. Stuknięcie rozpoznaje po tym, że palec się nie ruszył. */
export function Plotno({ pudlo, klucz, tryb, onStuk, onStos, children }: Props) {
  const ekran = useRef<HTMLElement>(null);
  const scena = useRef<HTMLDivElement>(null);
  const v = useRef<Polozenie>({ x: innerWidth / 2, y: innerHeight / 2, k: 1 });
  const teraz = useRef({ pudlo, tryb, onStuk, onStos });
  teraz.current = { pudlo, tryb, onStuk, onStos };
  const anim = useRef(0);

  const pokaz = () => {
    const { pudlo: b } = teraz.current;
    const p = v.current;
    p.x = Math.min(innerWidth - 80 - b.x0 * p.k, Math.max(80 - b.x1 * p.k, p.x));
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
    const waski = innerWidth < 861;
    const strony = teraz.current.tryb === 'klepsydra' ? 52 : 0;
    if (niski()) return { gora: 74 + strony, dol: innerHeight - 78, szer: innerWidth };
    return { gora: (waski ? 138 : 84) + strony, dol: innerHeight - (innerWidth > 1199 ? 100 : 196), szer: innerWidth };
  };
  const calosc = () => {
    const o = okno();
    const { pudlo: b } = teraz.current;
    const k = Math.min((o.szer - (o.szer > 860 ? 170 : 20)) / (b.x1 - b.x0), (o.dol - o.gora) / (b.y1 - b.y0), 1.15);
    jedz(o.szer / 2 - ((b.x0 + b.x1) / 2) * k, (o.gora + o.dol) / 2 - ((b.y0 + b.y1) / 2) * k, k);
  };
  const srodkuj = () => {
    const o = okno();
    const { pudlo: b, tryb: t } = teraz.current;
    if (niski()) return jedz(innerWidth / 2, t === 'wachlarz' ? o.dol - 60 : (o.gora + o.dol) / 2, t === 'klepsydra' ? 0.62 : 0.74);
    const telefon = innerWidth < 700;
    if (t === 'wachlarz') return telefon ? jedz(innerWidth / 2, o.dol - 90, 0.82) : calosc();
    const miejsce = o.dol - o.gora;
    const wys = b.y1 - b.y0;
    const k = telefon ? 0.86 : Math.min(1, Math.max(0.64, miejsce / wys));
    const y = telefon
      ? Math.min(o.gora + (t === 'klepsydra' ? 242 : miejsce * 0.56), o.dol - 80)
      : Math.max(o.gora, o.gora + (miejsce - wys * k) / 2) - b.y0 * k;
    jedz(innerWidth / 2, y, k);
  };
  const przybliz = (f: number, cx: number, cy: number) => {
    cancelAnimationFrame(anim.current);
    const p = v.current;
    const k = Math.min(2.4, Math.max(0.2, p.k * f));
    v.current = { x: cx - ((cx - p.x) * k) / p.k, y: cy - ((cy - p.y) * k) / p.k, k };
    pokaz();
  };

  useLayoutEffect(srodkuj, [klucz]);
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
    let szer = innerWidth;
    addEventListener('resize', () => { if (szer !== innerWidth) { szer = innerWidth; srodkuj(); } }, { signal: koniec.signal });
    return () => { koniec.abort(); cancelAnimationFrame(anim.current); };
  }, []);

  return (
    <section class="view plotno" ref={ekran} aria-label="Drzewo rodziny">
      <div class="scena" ref={scena}>{children}</div>
      <div class="zoom">
        <button class="pm" aria-label="Powiększ" onClick={() => przybliz(1.3, innerWidth / 2, innerHeight / 2)}><Ikona co="plus" /></button>
        <button class="pm" aria-label="Pomniejsz" onClick={() => przybliz(0.77, innerWidth / 2, innerHeight / 2)}><Ikona co="minus" /></button>
        <button class={tryb === 'drzewo' ? 'pm' : ''} aria-label="Pokaż całość" onClick={calosc}><Ikona co="calosc" /></button>
      </div>
    </section>
  );
}
