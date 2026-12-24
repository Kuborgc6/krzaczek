/** Rodzaje faktów Grampsa po polsku. Nieznany pokazujemy tak, jak jest zapisany. */
export const TYPY: Record<string, string> = {
  Birth: 'Urodziny', Death: 'Śmierć', Marriage: 'Ślub', Baptism: 'Chrzest', Christening: 'Chrzest',
  Burial: 'Pogrzeb', Cremation: 'Kremacja', Occupation: 'Zawód', Education: 'Szkoła', Degree: 'Dyplom',
  Graduation: 'Ukończenie szkoły', 'Military Service': 'Wojsko', Residence: 'Zamieszkanie', Census: 'Spis ludności',
  Emigration: 'Emigracja', Immigration: 'Imigracja', Naturalization: 'Obywatelstwo', Confirmation: 'Bierzmowanie',
  'First Communion': 'Pierwsza komunia', Religion: 'Wyznanie', Retirement: 'Emerytura', 'Cause Of Death': 'Przyczyna śmierci',
  Divorce: 'Rozwód',
};
/** Do wyboru przy dodawaniu. Ślub i rozwód należą do związku. */
export const DO_WYBORU = ['Baptism', 'Occupation', 'Education', 'Military Service', 'Residence', 'Burial'];
export const TYPY_ZWIAZKU = ['Marriage', 'Divorce'];
export const JEDEN_RAZ = ['Birth', 'Death', ...TYPY_ZWIAZKU];
export const BEZ_IMIENIA = 'Imię nieznane';
export const RELACJE = ['ojciec', 'matka', 'partner', 'dziecko', 'rodzenstwo'] as const;
export type Relacja = (typeof RELACJE)[number];

/** Porównuje tylko pewne lata, więc „przed 1950” niczego nie blokuje. */
export const smiercPrzedUrodzeniem = (ur: string | undefined, zm: string | undefined) =>
  /^\d{4}$/.test(ur ?? '') && /^\d{4}$/.test(zm ?? '') && Number(zm) < Number(ur);
