# Krzaczek, wersja do oglądania: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rodzina loguje się własnym kontem Grampsa i ogląda drzewo, karty osób i dokumenty na telefonie i komputerze. Niczego nie da się zmienić.

**Architecture:** Jeden kontener: serwer Hono podaje stronę i małe API (pośrednik). Pośrednik loguje się do Gramps Web, pobiera surowe listy, składa z nich jeden prosty model i oddaje go przeglądarce. Układ drzewa liczą czyste funkcje w przeglądarce, przeniesione z zatwierdzonej makiety.

**Tech Stack:** Node 22, TypeScript, Hono + @hono/node-server, jose, Preact, Vite, Vitest, Playwright 1.63.0.

**Spec:** `docs/superpowers/specs/2026-12-23-krzaczek-design.md`. Wzór wyglądu i zachowania: `docs/makieta/index.html` (dalej: makieta).

## Global Constraints

- Etap 2 ze specyfikacji: tylko oglądanie. Przyciski Dodaj, Popraw, Usuń i ekran Zgłoszenia nie istnieją, także jako wyszarzone. Menu: Drzewo, Dokumenty.
- Do Grampsa idą wyłącznie `GET` oraz `POST /api/token/` i `POST /api/token/refresh/`. Pośrednik nie przekazuje dowolnych ścieżek.
- Token Grampsa nigdy nie trafia do przeglądarki. Ciasteczko: `__Host-krzaczek`, `HttpOnly; Secure; SameSite=Lax; Path=/`.
- Bez poprawnej konfiguracji Cloudflare Access serwer nie startuje. Wyłącza to tylko jawne `CF_ACCESS=wylaczone`.
- Hasła, tokeny i dane osób nie trafiają do logów, repozytorium ani komunikatów błędów. Repozytorium jest publiczne: w kodzie i testach tylko zmyślone osoby.
- Tekst podstawowy 18 px, główne przyciski 52 px, każda ikona w menu ma podpis. Krój Figtree z paczki w obrazie, bez pobierania z obcych serwerów.
- Teksty po polsku, zwykłym językiem. Błąd mówi, co zrobić.
- Kontener słucha na porcie 80, jak obecny. Domyślnie `GRAMPS_URL=http://grampsweb:5000`.
- Scalenie do `main` buduje obraz, który serwer może pobrać sam. Nie scalać bez wyraźnej zgody JJ.

## Fakty o Grampsie (sprawdzone na działającym gramps-webapi 3.27.3, Gramps 6.0.8)

- `POST /api/token/` `{username,password}` → `{access_token, refresh_token}`. Złe hasło: **403**, `error.type = "invalid_credentials"`. Wyłączone konto: 403, `account_disabled`.
- Logowanie i odświeżanie: **1 na sekundę z jednego adresu**, potem 429. Pośrednik to jeden adres dla całej rodziny.
- Access token żyje 15 minut, ma `permissions` (lista) i `tree`. Refresh token nie wygasa. Odświeżenie oddaje tylko `access_token`.
- Zepsuty token: 422, brak tokenu: 401.
- Listy `/api/{people,families,events,places,media,tags}/` bez `page` oddają całość. 2157 osób i reszta: łącznie ok. 1 s.
- Osoba: `handle, gender (0 kobieta, 1 mężczyzna, 2 nieznana), primary_name{first_name, surname_list[{prefix,surname,connector,primary}], type}, alternate_names[], event_ref_list[{ref,role}], birth_ref_index, death_ref_index (-1 = brak), family_list, parent_family_list, media_list[{ref,rect}], private`.
- Rodzina: `father_handle, mother_handle` (mogą być puste), `child_ref_list[{ref,frel,mrel}]`, `type` (`Married`, `Unmarried`, `Civil Union`, `Unknown`…), `event_ref_list, media_list`.
- Data: `modifier` 0 zwykła, 1 przed, 2 po, 3 około, 4 między, 5 okres, 6 sam tekst, 7 od, 8 do; `quality` 1 szacowana, 2 wyliczona; `calendar` 0 gregoriański, 1 juliański; `dateval` `[dzień, miesiąc, rok, ukośnik]`, przy 4 i 5 osiem pól; `text`. Zera oznaczają brak.
- Miejsce ma gotowe pole `title`. `rect` to `[x1,y1,x2,y2]` w procentach albo `[]`.
- Miniatura `/api/media/<h>/thumbnail/<px>` zawsze oddaje `image/avif`. Oryginał: `/api/media/<h>/file`.
- `/api/metadata/` ma `default_person` (może nie istnieć).

## Review Focus

1. Dwie osoby logują się w tej samej sekundzie: obie wchodzą, żadna nie widzi błędu (zadanie 4).
2. Kobieta wpisana w Grampsie tylko pod nazwiskiem panieńskim: widać je bez zmyślonej odmiany, a wyszukanie po nazwisku męża i tak ją znajduje (zadania 3 i 9).
3. Małżeństwo kuzynów albo błędna pętla w danych: drzewo i wachlarz się rysują, nic się nie zawiesza (zadanie 7).
4. Plik skanu zniknął z dysku Grampsa: zamiast pustego kafla jest „Nie ma pliku” z opisem (zadania 6 i 10).
5. Gramps nie działa albo się uruchamia: ekran „Drzewo jest chwilowo niedostępne” z przyciskiem „Spróbuj ponownie”, bez wylogowania (zadania 5 i 8).

## Pliki

| Plik | Odpowiada za |
|---|---|
| `src/wspolne/typy.ts` | typy modelu wspólne dla serwera i strony |
| `src/wspolne/tekst.ts` | porównywanie tekstu bez polskich znaków |
| `src/serwer/konfiguracja.ts` | odczyt i kontrola zmiennych środowiskowych |
| `src/serwer/daty.ts` | data Grampsa → polski tekst i rok |
| `src/serwer/model.ts` | surowe listy Grampsa → `Drzewo` |
| `src/serwer/gramps.ts` | jedyne miejsce, które rozmawia z Grampsem |
| `src/serwer/sesje.ts` | sesje na dysku, zaszyfrowane |
| `src/serwer/access.ts` | podpis Cloudflare Access |
| `src/serwer/aplikacja.ts`, `start.ts` | trasy; uruchomienie |
| `src/strona/uklad.ts`, `wachlarz.ts`, `rodzina.ts` | czyste obliczenia: układ, wachlarz, pokrewieństwo |
| `src/strona/*.tsx`, `styl.css` | ekrany |
| `testy/zmyslone.ts` | budowanie zmyślonych danych w kształcie Grampsa |

---

### Task 1: Szkielet, konfiguracja, kontener

**Files:** Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `.dockerignore`, `.gitignore`, `src/serwer/{konfiguracja,aplikacja,start}.ts`, `src/strona/{index.html,main.tsx}`; Modify: `Dockerfile`; Delete: `nginx.conf`, `index.html`; Test: `testy/konfiguracja.test.ts`

**Interfaces — Produces:**
```ts
type Konfiguracja = { grampsUrl: string; port: number; katalog: string; sekret: string;
  access: { zespol: string; aud: string } | null };
function wczytaj(env: Record<string, string | undefined>): Konfiguracja; // rzuca Error z nazwą zmiennej
function zbuduj(z: Zaleznosci): Hono; // Zaleznosci rośnie w kolejnych zadaniach
```

- [ ] **Step 1: Testy** (`npx vitest run testy/konfiguracja.test.ts`, oczekiwane: FAIL)
```ts
const ok = { SESSION_SECRET: 'x'.repeat(32), CF_ACCESS_TEAM: 'rodzina', CF_ACCESS_AUD: 'abc' };
expect(wczytaj(ok)).toMatchObject({ grampsUrl: 'http://grampsweb:5000', port: 80, katalog: '/data', access: { zespol: 'rodzina', aud: 'abc' } });
expect(() => wczytaj({ ...ok, SESSION_SECRET: 'krotki' })).toThrow('SESSION_SECRET');
expect(() => wczytaj({ SESSION_SECRET: ok.SESSION_SECRET })).toThrow('CF_ACCESS_TEAM');
expect(wczytaj({ SESSION_SECRET: ok.SESSION_SECRET, CF_ACCESS: 'wylaczone' }).access).toBeNull();
```
- [ ] **Step 2:** Zaimplementuj `wczytaj`. Test: PASS.
- [ ] **Step 3:** `GET /zdrowie` → `200 {"ok":true,"wersja":string}`, bez logowania, bez danych. Wersja z `WERSJA` (domyślnie `dev`). Reszta ścieżek poza `/api/` oddaje stronę z `dist/strona`. Każda odpowiedź: `Content-Security-Policy: default-src 'self'; img-src 'self' blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`.
- [ ] **Step 4:** Skrypty: `dev`, `build`, `test`, `typy` (`tsc --noEmit`), `e2e`. Dockerfile dwuetapowy na `node:22-alpine`, `VOLUME /data`, `HEALTHCHECK` na `/zdrowie`, `ARG WERSJA`.
- [ ] **Step 5:** `npm run typy && npm test && npm run build` kończy się kodem 0; serwer uruchomiony z `CF_ACCESS=wylaczone PORT=8080` odpowiada na `/zdrowie`. Commit.

### Task 2: Daty po polsku

**Files:** Create: `src/serwer/daty.ts`; Test: `testy/daty.test.ts`

**Interfaces — Produces:** `type DataPL = { tekst: string; rok: string; r: number; kolejnosc: number }`; `naPolski(d: GrampsData | null | undefined): DataPL | null`. `rok` to krótka forma na kartę („ok. 1920”), `r` to liczba albo 0, `kolejnosc` to `sortval`.

- [ ] **Step 1: Test tabelą** (FAIL). `d(mod, dateval, {q,cal,text})` buduje obiekt:

| modifier, dateval, reszta | tekst | rok |
|---|---|---|
| 0, 12.5.1920 | 12 maja 1920 | 1920 |
| 0, 0.5.1945 | maj 1945 | 1945 |
| 0, 0.0.1920 | 1920 | 1920 |
| 1, 0.0.1939 | przed 1939 | przed 1939 |
| 2, 3.4.1700 | po 3 kwietnia 1700 | po 1700 |
| 3, 0.0.1920 | ok. 1920 | ok. 1920 |
| 4, 1746 i 1755 | między 1746 a 1755 | ok. 1746 |
| 5, 1800 i 1805 | 1800–1805 | 1800 |
| 7, 0.0.1950 / 8, 0.0.1950 | od 1950 / do 1950 | 1950 |
| 0, 0.0.1850, q=1 / q=2 | 1850 (szacunkowo) / 1850 (wyliczone) | ok. 1850 |
| 0, 24.4.1827, cal=1 | 24 kwietnia 1827 (kalendarz juliański) | 1827 |
| 6, text „na Wielkanoc” | na Wielkanoc | (pusty) |
| 0, same zera | `null` | |

- [ ] **Step 2:** Zaimplementuj; kalendarze inne niż 0 i 1: tekst z dopiskiem „(inny kalendarz)”, `rok` pusty, `r` 0. PASS. Commit.

### Task 3: Model drzewa

**Files:** Create: `src/wspolne/{typy,tekst}.ts`, `src/serwer/model.ts`, `testy/zmyslone.ts`; Test: `testy/model.test.ts`

**Interfaces — Produces:**
```ts
type Fakt = { typ: string; data: DataPL | null; miejsce: string; opis: string };
type Osoba = { id: string; imie: string; nazwisko: string; panienskie: string; inne: string[];
  plec: 'm' | 'k' | '?'; ur: Fakt | null; zm: Fakt | null; nieZyje: boolean; fakty: Fakt[];
  rodzice: string | null; zwiazki: string[]; foto: Kadr | null };
type Kadr = { id: string; rect: [number, number, number, number] | null };
type Zwiazek = { id: string; a: string | null; b: string | null; slub: Fakt | null; bezSlubu: boolean;
  koniec: string; dzieci: { id: string; adopcja: boolean }[] };
type Material = { id: string; opis: string; data: DataPL | null; rodzaj: 'zdjecie' | 'dokument'; mime: string;
  osoby: { id: string; rect: Kadr['rect'] }[]; etykiety: string[] };
type Drzewo = { start: string | null; osoby: Osoba[]; zwiazki: Zwiazek[]; materialy: Material[] };
function zbudujDrzewo(s: SuroweListy, startowa: string | null): Drzewo;
function plain(s: string): string; // małe litery, bez znaków diakrytycznych, ł → l
// testy/zmyslone.ts
function osoba(id: string, o?: Partial<OpisOsoby>): GrampsOsoba; function rodzina(...): GrampsRodzina; function maliszewscy(): SuroweListy;
```
`maliszewscy()` odtwarza ręcznie nazwane osoby z makiety (Andrzej z dwiema żonami, Zuzia z nieznanym ojcem, Karolina i Michał bez ślubu) i 8 materiałów.

- [ ] **Step 1: Testy** (FAIL), jeden na zasadę:
  - **Nazwisko kobiety:** z `alternate_names` typu `Married Name` → `nazwisko` = to po mężu, `panienskie` = z `primary_name`. Gdy nie ma nazwiska po mężu → `nazwisko` z `primary_name`, `panienskie: ''`. Niczego nie odmieniamy sami.
  - Puste imię → `imie: 'Imię nieznane'`; puste nazwisko → `''`; przedrostek i łącznik wchodzą do nazwiska („von Ball”).
  - `birth_ref_index: -1` i brak zdarzenia typu `Birth` → `ur: null`. Pogrzeb bez śmierci → `nieZyje: true, zm: null`.
  - Fakty nie zawierają urodzin i śmierci, są po dacie, bez daty na końcu, tylko z `role: 'Primary'`; typy po polsku (`Baptism` chrzest, `Burial` pogrzeb, `Occupation` zawód, `Education` szkoła, `Military Service` wojsko, `Residence` zamieszkanie, `Emigration` emigracja), nieznane zostają bez zmian.
  - `bezSlubu` tylko dla typu `Unmarried` lub `Civil Union` bez zdarzenia `Marriage`; zdarzenie `Divorce` 1990 → `koniec: 'rozwód w 1990'`. Związki osoby są po dacie ślubu, bez daty na końcu.
  - `rodzice`: rodzina, w której `frel` lub `mrel` to `Birth`; gdy takiej nie ma, pierwsza. `adopcja: true`, gdy żadne nie jest `Birth` i któreś jest `Adopted`.
  - Odwołanie do nieistniejącego rekordu (np. prywatnego, ukrytego przed tym kontem) jest pomijane, nie rzuca błędu.
  - Materiał dostaje osoby z `media_list` osób, ich zdarzeń i obu małżonków ze zdjęć rodziny i ślubu, bez powtórzeń. `rodzaj: 'dokument'` dla `application/pdf` i etykiety `Dokument`, inaczej `zdjecie`. Etykiety zaczynające się od `krzaczek:` są pomijane.
  - `foto`: pierwszy obraz w `media_list` osoby.
  - `start`: `startowa`, jeśli istnieje; inaczej osoba z największą liczbą bliskich; puste drzewo → `null`.
- [ ] **Step 2:** Zaimplementuj na mapach po `handle`, jednym przejściem. PASS.
- [ ] **Step 3:** Test wydajności: 5000 zmyślonych osób poniżej 1 s. Commit.

### Task 4: Klient Grampsa

**Files:** Create: `src/serwer/gramps.ts`; Test: `testy/gramps.test.ts` (prawdziwy mały serwer HTTP udający Grampsa, z limitem 1/s na tokeny)

**Interfaces — Produces:**
```ts
class BladGrampsa extends Error { rodzaj: 'haslo' | 'konto' | 'sesja' | 'niedostepny' | 'brak' }
type Konto = { dostep: string; wygasa: number; admin: boolean; prywatne: boolean };
class Gramps { constructor(url: string, o?: { odstepMs?: number; limitCzasuMs?: number });
  zaloguj(login: string, haslo: string): Promise<{ konto: Konto; odswiezanie: string }>;
  odswiez(odswiezanie: string): Promise<Konto>;
  listy(dostep: string): Promise<{ listy: SuroweListy; startowa: string | null }>;
  plik(dostep: string, id: string, rodzaj: 'miniatura' | 'duza' | 'oryginal'): Promise<Response>; }
```
- [ ] **Step 1: Testy** (FAIL):
  - Trzy logowania naraz kończą się sukcesem; serwer testowy widzi odstępy co najmniej 1000 ms (domyślnie `odstepMs: 1100`, wspólna kolejka logowań i odświeżeń). 429 ponawia dwa razy.
  - 403 `invalid_credentials` → `haslo`; 403 `account_disabled` → `konto`; 401 lub 422 z tokenem → `sesja`; 5xx, brak połączenia, przekroczony czas (15 s) → `niedostepny`; 404 pliku → `brak`.
  - `admin` = uprawnienia zawierają `EditOtherUser` (ma je rola Owner i Admin, nie ma Editor); `prywatne` = `ViewPrivate`.
  - `id` inne niż `/^[A-Za-z0-9_-]{1,64}$/` → `brak`, bez żadnego zapytania. Rozmiary: miniatura 400, duża 1600.
  - Klasa nie ma metody wysyłającej inne żądania niż wymienione; serwer testowy odrzuca i zapisuje każdą inną metodę lub ścieżkę, lista na końcu testów jest pusta.
- [ ] **Step 2:** Zaimplementuj. PASS. Commit.

### Task 5: Logowanie, sesje, Cloudflare Access

**Files:** Create: `src/serwer/{sesje,access}.ts`; Modify: `src/serwer/aplikacja.ts`; Test: `testy/{sesje,access,logowanie}.test.ts`

**Interfaces — Consumes:** `Gramps`, `Konfiguracja`. **Produces:**
```ts
class Sesje { constructor(katalog: string, sekret: string);
  zaloz(d: { login: string; odswiezanie: string; konto: Konto }): Promise<string>; // identyfikator do ciasteczka
  konto(id: string, g: Gramps): Promise<{ login: string; konto: Konto } | null>; // sam odświeża
  usun(id: string): Promise<void> }
function straznikAccess(a: Konfiguracja['access'], klucze?: JWTVerifyGetKey): MiddlewareHandler;
```
Trasy: `POST /api/logowanie {login,haslo}` → 204; `POST /api/wylogowanie` → 204; `GET /api/ja` → `{login, admin}`. Błąd: `{blad: string}` z tekstem dla człowieka.

- [ ] **Step 1: Testy sesji** (FAIL): sesja przeżywa nowy obiekt `Sesje` na tym samym katalogu; w pliku `sesje.json` nie ma jawnego tokenu ani identyfikatora (AES-256-GCM kluczem z `scrypt(sekret)`, identyfikator 32 losowe bajty, w pliku jego SHA-256); inny sekret → `null`, bez awarii; po 90 dniach bez użycia → `null`; dwa równoległe `konto()` po wygaśnięciu wywołują jedno odświeżenie; `sesja` lub `konto` z Grampsa usuwa sesję, `niedostepny` jej nie usuwa. Zapis przez plik tymczasowy i `rename`, prawa 0600.
- [ ] **Step 2: Testy Access** (FAIL), klucze wygenerowane w teście: brak nagłówka `Cf-Access-Jwt-Assertion`, zły podpis, zły `aud`, zły `iss`, przeterminowany → 403 „Wejdź przez adres rodzinny i potwierdź swój mail.”; poprawny → dalej. `iss` = `https://<zespol>.cloudflareaccess.com`, klucze z `/cdn-cgi/access/certs`. Strażnik obejmuje wszystko poza `/zdrowie`.
- [ ] **Step 3: Testy logowania** (FAIL): złe hasło → 401 „Zły login lub hasło. Sprawdź, czy nie jest włączony Caps Lock.”; pięć złych prób na jeden login w 15 minut → 429 „Za dużo prób. Spróbuj za 15 minut.”, a inny login działa; Gramps nie odpowiada → 503 „Drzewo jest chwilowo niedostępne. Spróbuj za kilka minut.”; ciasteczko ma wszystkie cechy z Global Constraints; żądanie z obcym `Origin` → 403; hasło nie pojawia się w przechwyconym `console`.
- [ ] **Step 4:** Zaimplementuj. PASS. Commit.

### Task 6: Dane i pliki

**Files:** Create: `src/serwer/zapas.ts`; Modify: `src/serwer/aplikacja.ts`; Test: `testy/dane.test.ts`

**Interfaces — Produces:** `GET /api/drzewo` → `Drzewo` (gzip, `ETag`, `Cache-Control: private, no-cache`); `GET /api/plik/:id/:rodzaj` (`miniatura|duza|oryginal`); `class Zapas { pobierz(k: Konto): Promise<Drzewo> }`.

- [ ] **Step 1: Testy** (FAIL):
  - Bez sesji każda trasa `/api/` poza logowaniem → 401.
  - Zapas żyje 60 s, osobno dla kont z `prywatne` i bez: konto bez `ViewPrivate` nie dostaje osoby prywatnej, nawet gdy przed chwilą pytał ktoś z uprawnieniem. Równoległe pytania pobierają listy raz. Błąd nie zostaje w zapasie.
  - Gdy odświeżenie zapasu się nie uda, a stary istnieje, oddaje stary, najwyżej przez 24 godziny.
  - Pasujący `If-None-Match` → 304.
  - Plik: miniatury `private, max-age=86400`. `oryginal` wyświetla się w przeglądarce tylko dla `image/jpeg|png|webp|gif|avif` i `application/pdf`; inne typy (SVG, HTML) mają `Content-Disposition: attachment` i `application/octet-stream`. Zawsze `Content-Security-Policy: sandbox`. Brak pliku → 404 `{blad:'Nie ma pliku'}`.
  - Przegląd tras: `POST`, `PUT`, `PATCH`, `DELETE` na wszystkim poza logowaniem i wylogowaniem → 404 lub 405, a udawany Gramps nie dostaje żadnego zapytania.
- [ ] **Step 2:** Zaimplementuj. PASS. Commit.

### Task 7: Układ drzewa, klepsydry i wachlarza

**Files:** Create: `src/strona/{rodzina,uklad,wachlarz}.ts`; Test: `testy/{rodzina,uklad}.test.ts`

**Interfaces — Consumes:** `Drzewo`. **Produces:**
```ts
class Rodzina { constructor(d: Drzewo); osoba(id): Osoba; ojciec(id): string|null; matka(id): string|null; rodzice(id): string[];
  dzieci(id): string[]; partnerzy(id): { zwiazek: Zwiazek; osoba: string | null }[];
  rodzenstwo(id): { id: string; przyrodnie: boolean }[]; glebokosc(id): number; szukaj(q: string, ile?: number): Osoba[] }
type Widok = { typ: 'drzewo' | 'klepsydra'; srodek: string; strona: '' | 'm' | 'k'; rodzenstwoRozwiniete: boolean; waski: boolean };
type Uklad = { karty: { id: string; x: number; y: number; ukryci: number }[]; linie: { d: string; kolor: string; przerywana: boolean }[];
  plakietki: { x: number; y: number; tekst: string; kolor: number }[]; stos: { x: number; y: number; ile: number } | null };
function ulozDrzewo(r: Rodzina, w: Widok): Uklad;
function ulozWachlarz(r: Rodzina, srodek: string, waski: boolean): { pokolen: number; pola: { id: string | null; pokolenie: number; strona: 'm' | 'k'; d: string; napis: { x: number; y: number; obrot: number } }[] };
```
Przenieś `uklad()`, `rodzen`, `glebia`, `wachlarz()` z makiety. Wymiary i kolory jak w makiecie. Płeć `?` lub dwoje rodziców tej samej płci: pierwszy z rodziny idzie na stronę `m`, drugi na `k`.

- [ ] **Step 1: Testy** (FAIL), na `maliszewscy()` i na 400 osobach wygenerowanych ze stałego ziarna:
  - Dla każdej osoby, obu typów, trzech stron, wąsko i szeroko: karty się nie nakładają (karta 104×112), najwyżej 40 kart, żaden identyfikator dwa razy.
  - Andrzej: dwie plakietki „1. ślub 1978” i „2. ślub 1993”, dzieci pod właściwym związkiem. Zuzia: jeden rodzic. Związek bez ślubu przy wielu: „2. związek”.
  - Wachlarz: `pokolen` = min(5, głębokość), co najmniej 1; pól 2/6/14/30/62.
  - Kuzyni małżeństwem: wspólny przodek raz w klepsydrze, dwa razy w wachlarzu. Osoba będąca własnym dziadkiem: wszystkie funkcje kończą się w 100 ms. Osoba bez rodziny: jedna karta.
  - `szukaj('kalinowska')` znajduje kobietę po nazwisku, panieńskim i nazwisku męża także w formie „Kalinowski” (porównanie po odcięciu końcówek `-ski/-ska`, `-cki/-cka`, `-dzki/-dzka`); `szukaj('borki 1954')` po miejscu i roku; `szukaj('lucja')` znajduje „Łucja”.
- [ ] **Step 2:** Zaimplementuj; każde przejście po przodkach i potomkach niesie zbiór odwiedzonych. PASS. Commit.

### Task 8: Logowanie i ekran drzewa

**Files:** Create: `src/strona/{api,Aplikacja,Logowanie,Drzewo,Plotno,Menu}.tsx`, `src/strona/styl.css`; Test: `e2e/{serwer.ts,drzewo.spec.ts}`, `playwright.config.ts`

**Interfaces — Consumes:** trasy z zadań 5 i 6, układy z zadania 7. **Produces:** `Aplikacja` trzyma `{drzewo, srodek, widok, historia, ekran}`; `<Plotno>` przesuwa i przybliża dowolny układ. `e2e/serwer.ts` uruchamia prawdziwego pośrednika na udawanym Grampsie z zadania 4.

Adres niesie stan: `#/drzewo/<id>`, `#/osoba/<id>`, `#/dokumenty`, więc wstecz w przeglądarce działa. Ostatnia osoba zapamiętana w `localStorage`.

- [ ] **Step 1: Testy** na 1280×800 i 390×780 (FAIL): złe hasło pokazuje komunikat i nie czyści loginu; po zalogowaniu widać osobę startową; stuknięcie w bliskiego stawia go na środku, wstecz wraca; ponowne stuknięcie otwiera kartę; przeciągnięcie palcem przesuwa i nie wybiera osoby; przełączniki Drzewo, Klepsydra, Wachlarz oraz „Obie strony / Po mieczu / Po kądzieli” działają; Tab i Enter wybierają osobę; brak poziomego przewijania; żaden element klikalny poza kartami w drzewie nie ma poniżej 44 px; przy 503 jest „Drzewo jest chwilowo niedostępne” i „Spróbuj ponownie”, a po naprawie wraca bez logowania; puste drzewo: „W drzewie nie ma jeszcze nikogo. Dodaj pierwszą osobę w Grampsie.”
- [ ] **Step 2:** Zaimplementuj; styl i ruch przenieś z makiety (`rysuj`, `centruj`, `fit`, `zoom`, obsługa wskaźnika), z poszanowaniem `prefers-reduced-motion`. PASS.
- [ ] **Step 3:** Zrzuty obu rozmiarów obok makiety; różnice popraw albo zapisz w opisie commita. Commit.

### Task 9: Wyszukiwarka i karta osoby

**Files:** Create: `src/strona/{Szukaj,Karta}.tsx`; Test: `e2e/karta.spec.ts`

- [ ] **Step 1: Testy** (FAIL): „lucja” znajduje Łucję; wynik pokazuje lata i „z domu”; brak wyniku: „Nie ma takiej osoby. Sprawdź pisownię albo wpisz samo nazwisko.”; kobieta bez nazwiska po mężu w Grampsie ma na karcie „żona: <mąż>” i znajduje się po jego nazwisku; karta Andrzeja dzieli dzieci według dwóch ślubów, z datą i „rozwód w 1990”; Zuzia ma „Drugi rodzic nieznany”; rodzeństwo przyrodnie jest podpisane; brak daty daje „data nieznana”, nie puste miejsce; „Pokaż w drzewie” działa; na karcie nie ma przycisków dodawania ani poprawiania.
- [ ] **Step 2:** Zaimplementuj według `karta()` z makiety, bez akcji zapisu. PASS. Commit.

### Task 10: Dokumenty

**Files:** Create: `src/strona/{Dokumenty,Podglad}.tsx`, `src/strona/foldery.ts`; Test: `testy/foldery.test.ts`, `e2e/dokumenty.spec.ts`

**Interfaces — Produces:** `foldery(m: Material[], prog = 4): { klucz: string; tytul: string; osoba?: string; ile: number }[]`, najliczniejsze pierwsze.

- [ ] **Step 1: Testy** (FAIL): folder osoby i etykiety od 4 materiałów, od 3 nie; jeden skan w kilku folderach; wyszukiwarka po opisie, osobie, nazwisku z domu, roku, rodzaju i folderze, w otwartym folderze tylko w nim, bez gubienia fokusu; zakładki Wszystko, Zdjęcia, Dokumenty; skan z polami `rect` pokazuje imiona na twarzach; PDF ma „Otwórz dokument”; brakujący plik pokazuje „Nie ma pliku” i opis; miniatury ładują się dopiero przy przewijaniu; brak opisu: „Bez opisu”.
- [ ] **Step 2:** Zaimplementuj według `rysDocs()` i `pokaz()` z makiety, bez „Nowy folder” i „Skany do opisania” (etap 3). PASS. Commit.

### Task 11: Prawdziwy Gramps, wydanie, instrukcja dla brata

**Files:** Create: `skrypty/gramps-testowy.sh`, `testy/kontrakt.test.ts`, `.github/workflows/testy.yml`, `docs/uruchomienie.md`; Modify: `.github/workflows/docker-image.yml`, `README.md`

- [ ] **Step 1:** `gramps-testowy.sh` stawia gramps-webapi 3.27.3 z pakietu PyPI (Python 3.12, `python3-gi`, `libgirepository1.0-dev`, `libicu-dev`), konta owner, editor i guest, i wgrywa `example.gramps` z paczki przez `POST /api/importers/gramps/file`. Dane lądują w katalogu tymczasowym.
- [ ] **Step 2: Test kontraktu** (`GRAMPS_TEST_URL` ustawione, inaczej pominięty z komunikatem): 2157 osób przechodzi przez `zbudujDrzewo` bez błędu; układ każdej osoby bez nakładania; logowanie, odświeżenie, miniatura i oryginał działają; Editor ma `admin: false`, Owner `admin: true`; po całym przebiegu `GET /api/transactions/history/` ma tyle samo wpisów co przed.
- [ ] **Step 3:** `testy.yml` na każdym pushu: `typy`, `test`, `build`, `e2e`, kontrakt, jako osobne równoległe zadania. `docker-image.yml` buduje dopiero po testach i daje znaczniki `latest`, `0.1.0` (z `package.json`) oraz skrót commita.
- [ ] **Step 4:** `docs/uruchomienie.md` dla brata: fragment compose (usługa `krzaczek`, wolumen `/data`, zmienne z przykładami bez prawdziwych wartości, brak `ports`), skąd wziąć `CF_ACCESS_TEAM` i `CF_ACCESS_AUD`, `openssl rand -hex 32`, powrót do poprzedniej wersji, lista kontroli: testowy Gramps, sam Gramps dostępny tylko dla administratorów, świeża kopia przed przełączeniem na prawdziwe drzewo.
- [ ] **Step 5:** Wszystkie testy zielone, obraz się buduje, przegląd na telefonie JJ. Commit. Bez scalania do `main`.
