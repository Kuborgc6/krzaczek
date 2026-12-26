import { useEffect, useState } from 'preact/hooks';

/** Układ na komputer. Ta sama granica jest w styl.css. */
const pytanie = matchMedia('(min-width:1000px) and (min-height:501px)');

export function useKomputer(): boolean {
  const [tak, ustaw] = useState(pytanie.matches);
  useEffect(() => {
    const zmiana = () => ustaw(pytanie.matches);
    pytanie.addEventListener('change', zmiana);
    return () => pytanie.removeEventListener('change', zmiana);
  }, []);
  return tak;
}
