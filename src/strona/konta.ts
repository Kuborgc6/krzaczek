import { plain } from '../wspolne/tekst.ts';

/** 120 krótkich słów bez polskich znaków, łatwych do podyktowania przez telefon. */
const SLOWA = ('lipa rower zima dom kot pies las rzeka most okno drzwi stolik lampa zegar mapa list kwiat trawa chmura deszcz wiatr morze plaza lato wiosna poranek'
  + ' wieczor noc gwiazda ksiezyc ogrod malina jagoda gruszka sliwka jablko wisnia cytryna banan orzech miod chleb maslo ser zupa herbata kawa mleko woda sok ciasto cukier'
  + ' talerz kubek widelec garnek koszyk plecak torba buty czapka szalik kurtka guzik igla nitka papier pioro kredka obraz ramka ksiazka gazeta radio film teatr muzyka gitara'
  + ' skrzypce beben taniec pociag statek samolot autobus tramwaj droga gora dolina jezioro wyspa polana jaskinia kamien piasek bursztyn srebro perla sowa wrona bocian labedz'
  + ' zaba ryba rak motyl pszczola mrowka lis wilk sarna zajac kogut kaczka gawron owca koza krowa kucyk osiol')
  .split(' ');

export function losoweHaslo(): string {
  const n = crypto.getRandomValues(new Uint32Array(4));
  return [...[0, 1, 2].map((i) => SLOWA[n[i]! % SLOWA.length]!), 10 + (n[3]! % 90)].join('-');
}

/** Z pierwszego słowa imienia. Pusty, gdy nic sensownego z niego nie wychodzi. */
export function zaproponujLogin(imie: string): string {
  const l = plain(imie.trim().split(/\s+/)[0] ?? '').replace(/[^a-z0-9]/g, '').slice(0, 30);
  return l.length < 2 ? '' : l;
}
