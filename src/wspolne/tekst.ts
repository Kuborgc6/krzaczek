/** Małe litery bez polskich znaków, do porównywania w wyszukiwarce. */
export const plain = (s: string) =>
  s.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
