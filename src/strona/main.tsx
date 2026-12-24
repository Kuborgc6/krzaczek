import '@fontsource-variable/figtree/wght.css';
import { render } from 'preact';
import { Aplikacja } from './Aplikacja.tsx';
import './styl.css';
import { rozmiar, zastosuj } from './tekst.ts';

zastosuj(rozmiar());

render(<Aplikacja />, document.getElementById('krzaczek')!);
