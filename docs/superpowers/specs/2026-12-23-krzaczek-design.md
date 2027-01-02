# Krzaczek: projekt aplikacji

Status: makieta zatwierdzona 23.12.2026. Plan pierwszej wersji: `docs/superpowers/plans/2026-12-23-krzaczek-ogladanie.md`. Makieta do klikania: `docs/makieta/index.html` (do wyrzucenia, zmyślone osoby, nic nie zapisuje).

## Po co

Rodzinne drzewo jest w Gramps Web, ale Gramps jest dla większości rodziny za trudny. Krzaczek to prosty ekran do tego samego drzewa. Gramps pozostaje jedyną bazą.

Najważniejsze sytuacje:
1. Sprawdzić datę: kiedy ktoś się urodził, wziął ślub, zmarł.
2. Sprawdzić, jak ktoś się nazywał, także z domu.
3. Znaleźć osobę wyszukiwarką.
4. Wygodnie przesuwać drzewo palcem i myszą.
5. Wgrać stos zeskanowanych zdjęć i opisać je po kolei.

Miarą prostoty jest senior bez pomocy przy komputerze i telefonie.

## Cele i granice

**Cele:** strona WWW równie wygodna na telefonie i komputerze; dodawanie i opisywanie bez strachu, że coś się zepsuje.

**Poza zakresem:** raporty, źródła, cytowania, repozytoria, DNA, mapy, czat, aplikacja ze sklepu, tryb offline.

**Porażka, nawet jeśli działa:** ktoś może trwale usunąć materiał bez administratora; opis istnieje w Krzaczku, a nie w Grampsie; trzeba instrukcji, żeby dodać zdjęcie.

## Ekrany

Menu ma pozycje: Drzewo, Dokumenty, Ustawienia. Przycisk „Dodaj” jest w Dokumentach i na karcie osoby. Zgłoszenia administrator otwiera z Ustawień. Kolory, krój pisma (Figtree) i kształty pochodzą z planera posiłków: ciepłe różowe tło, śliwka, koral, pastelowe kafle.

### Drzewo i 400 osób

Na ekranie nigdy nie ma całej rodziny, tylko otoczenie wybranej osoby. Stuknięcie w kogoś stawia go na środku: jego bliscy się rozwijają, a osoby z drugiego końca zwijają. Znaczek „+3” mówi, ile bliskich osób jest jeszcze schowanych. Przycisk wstecz zamyka ekran i nie cofa po kolejnych osobach. Domek wraca do drzewa. Ponowne stuknięcie w osobę na środku otwiera jej kartę.

| Widok | Co pokazuje |
|---|---|
| Drzewo (domyślny) | dziadkowie, rodzice, rodzeństwo, małżonkowie, dzieci. Większe rodzeństwo jest stosem, który rozwija stuknięcie |
| Klepsydra | przodkowie w górę, potomkowie w dół. Przełącznik „Obie strony / Po mieczu / Po kądzieli” rozwija jedną stronę o pokolenie dalej, a drugą zwija do samego rodzica |
| Wachlarz | sami przodkowie, tyle pokoleń, ile jest w drzewie, najwyżej 5. Puste pole oznacza brak danych |

Strona ojca jest niebieska, strona matki różowa, zawsze z podpisem tam, gdzie kolor niesie znaczenie. „Po mieczu” i „po kądzieli” oznaczają tu całą rodzinę ojca i całą rodzinę matki.

W makiecie z 400 osobami naraz rysuje się najwyżej 31 osób. Sprawdzono układ dla każdej z 400 osób: karty się nie nakładają. Aplikacja pobiera raz dane tekstowe całego drzewa, a zdjęcia dopiero wtedy, gdy mają być widoczne. Na testowym Grampsie pobranie 2157 osób trwa około sekundy.

### Kilka małżeństw

- Każde małżeństwo ma numer, rok i własny kolor. Linie do dzieci wychodzą z właściwego małżeństwa.
- Karta osoby dzieli dzieci według małżeństw i podaje, jak małżeństwo się skończyło, jeśli to wiadomo.
- Rodzeństwo przyrodnie jest tak podpisane, a w drzewie łączy je linia przerywana ze wspólnym rodzicem.
- W Grampsie to osobne rodziny tej samej osoby, więc nic nie trzeba tam zmieniać.
- Związek bez ślubu i dziecko z nieznanym rodzicem działają tak samo, bez słowa „ślub”. Nieznanego rodzica można później uzupełnić.

### Pozostałe

- **Wyszukiwarka:** szuka po imieniu, nazwisku, nazwisku z domu i po mężu, dacie i miejscu, bez względu na polskie znaki.
- **Nazwiska kobiet:** aplikacja pokazuje to, co jest w Grampsie. Jeśli jest tam nazwisko po mężu, stoi na pierwszym miejscu z dopiskiem „z domu”. Jeśli nie, widać panieńskie i „żona: …”. Aplikacja sama niczego nie odmienia.
- **Karta osoby:** daty, rodzice, małżeństwa i dzieci, rodzeństwo, dokumenty oraz „Dodaj bliskiego”, „Dodaj fakt”, „Dodaj skan”.
- **Dodaj:** wiele plików naraz, potem opis po jednym. Dotknięcie twarzy podpisuje osobę. „Opiszę później” odkłada skan na listę.

### Dokumenty i foldery

- Wyszukiwarka po opisie, osobie (także nazwisku z domu), roku, rodzaju i folderze. W otwartym folderze szuka tylko w nim.
- Podział: wszystko, zdjęcia, dokumenty. Osobno na górze: skany do opisania.
- Folder osoby powstaje sam, gdy dotyczą jej co najmniej 4 materiały.
- Folder tematu powstaje sam, gdy 4 materiały mają tę samą etykietę. Etykietę podpowiada opis: „wesele” daje Śluby, „Wigilia” daje Święta. Można ją zdjąć albo dopisać własną.
- Własny folder można założyć ręcznie i jest widoczny od razu, także pusty. Zakłada go każdy, kto może dodawać skany. Usuwa administrator, a skany i ich etykiety zostają. Administrator zmienia też nazwę folderu tematu, także takiego, który powstał sam; razem z nią zmienia się etykieta na skanach. W Grampsie to zwykła etykieta i obok niej pusty znacznik `krzaczek:folder:<nazwa>`.
- Folder to widok, nie miejsce: ten sam skan może być w kilku, a pliki nigdzie się nie przenoszą.
- Etykiety są zapisane w Grampsie jako tagi. Foldery osób wynikają z podpisów, więc nie wymagają zapisu.

### Ustawienia

Jest: wielkość tekstu (osobno na każdym urządzeniu), login i rola, wylogowanie. Dochodzi:

| Część | Co robi | Kto widzi | Kiedy |
|---|---|---|---|
| Zmień hasło | obecne hasło, nowe dwa razy, przycisk „Pokaż hasło” | każdy | 2a |
| Osoba na start | po wejściu drzewo otwiera się na wybranej osobie zamiast na ostatnio oglądanej. Zapamiętana na urządzeniu | każdy | 2a |
| O aplikacji | numer wersji, godzina pobrania danych, „Odśwież dane” | każdy | 2a |
| Zgłoszenia | lista spraw do załatwienia z licznikiem przy Ustawieniach | administrator | 3 |
| Domownicy | lista kont z rolami i „Ustaw nowe hasło” dla kogoś, kto zapomniał | administrator | 3b |

Zmiana hasła, sprawdzona na uruchomionym Grampsie 3.27.3 (`POST /api/users/-/password/change`):

- Działa w każdej roli i wymaga obecnego hasła. Błędne obecne hasło daje 403.
- Zwraca nowe tokeny. Pośrednik podmienia je w bieżącej sesji, więc osoba zostaje zalogowana. Bez podmiany wyleciałaby z aplikacji.
- Pozostałe urządzenia tracą sesję: odświeżenie daje 403, a wydany wcześniej krótki token działa do swojego końca. Pośrednik usuwa więc od razu także swoje pozostałe sesje tego loginu. Ekran uprzedza o tym przed zapisem.
- Gramps przyjmuje nawet hasło z jednej litery. Pośrednik wymaga co najmniej 8 znaków, bez wymuszania cyfr i znaków specjalnych.
- Próby z błędnym hasłem liczą się do tego samego limitu co logowanie. Haseł nie zapisujemy w dziennikach.
- Zmienia się tylko konto, nie drzewo. To jest też hasło do samego Grampsa.
- Starsza wersja Grampsa może nie zwrócić tokenów. Wtedy aplikacja prosi o ponowne zalogowanie.

Zapomniane hasło: link z Grampsa wymaga skonfigurowanej poczty na serwerze i maila przy koncie, dlatego zamiast niego jest „Ustaw nowe hasło” u administratora. Gramps pozwala na to tylko wobec niższej roli, więc jeden właściciel nie zmieni hasła drugiemu.

Komputer (od 0.11.0, okno od 1000 px szerokości i ponad 500 px wysokości) ma własny układ: logo i menu w górnej belce, szukanie po prawej, karta osoby na prawej połowie, a drzewo na lewej. Drzewo zawsze pokazuje osobę z karty, a po jej zamknięciu na niej zostaje. Telefon i małe okno mają układ z dolnym menu.

Tekst domyślnie jest średni, a w Ustawieniach można go zmniejszyć lub powiększyć. Przyciski mają co najmniej 40 px, a każda ikona w menu ma podpis.

## Dodawanie i poprawianie osób

- **Nowa osoba** zawsze powstaje przy kimś z drzewa: ojciec, matka, partner, dziecko, brat lub siostra. Wystarczy imię. Przy dziecku aplikacja pyta, z którego jest związku; można wybrać „nie wiadomo”. Rodzeństwo przyrodnie dodaje się od wspólnego rodzica.
- **Dubel:** to samo imię i nazwisko (także z domu lub po mężu) i rok różny najwyżej o 3 lata albo nieznany wywołuje pytanie „Czy to ta sama osoba?”. „To ta” łączy istniejącą osobę zamiast tworzyć nową.
- **Fakty:** chrzest, zawód, szkoła, wojsko, przeprowadzka, pogrzeb, inne. Mają opis, datę, miejsce i skan jako dowód. Ślub i rozwód wpisuje się przy związku.
- **Daty** wpisuje się zwykłym językiem: „12 maja 1920”, „ok. 1920”, „przed 1939”. Zapisywany jest też ten przybliżony charakter daty. Gdy Gramps nie rozumie daty, aplikacja pyta, zamiast zgadywać.
- **Kontrola:** śmierć przed urodzeniem blokuje zapis. Mniej niż 13 lat między rodzicem a dzieckiem daje ostrzeżenie, które można pominąć. Nikt nie może być własnym przodkiem.
- **Propozycja** domownika to wypełniony formularz z porównaniem „było, ma być”. Domownik widzi ją na karcie osoby i może ją wycofać. Przed przyjęciem aplikacja sprawdza, czy nadal pasuje do drzewa.
- **Ostatnie zmiany** pokazują, kto i co zmienił, z przyciskiem „Cofnij”. Jeśli tę samą osobę zmieniono później, najpierw cofa się późniejszą zmianę. Cofanie opiera się na historii zmian Grampsa.
- **Usunięcie osoby** zostawia jej skany; znikają z nich tylko podpisy.

## Kto co może

| Działanie | Domownik | Administrator |
|---|---|---|
| Oglądanie całego drzewa, także wpisów prywatnych | tak | tak |
| Dodawanie, opisywanie i podpisywanie skanów | tak | tak |
| Dodanie faktu, uzupełnienie pustej daty lub miejsca | od razu | od razu |
| Zmiana istniejących danych, faktów i związków | propozycja | od razu |
| Dodanie osoby lub powiązania | propozycja | od razu |
| Usunięcie skanu, faktu lub osoby | zgłoszenie | tak, w osobnym kroku |

Zgłoszony materiał zostaje widoczny, a zgłoszenie można cofnąć.

## Warunki techniczne

Sprawdzone w kodzie i na uruchomionym `gramps-webapi` 3.27.3; do powtórzenia na wersji, która działa na serwerze:

- **Contributor** ma `AddObject`, więc wgra plik. Nie ma `EditObject`, a tytuł pliku i przypięcie do osoby to edycja.
- **Editor** ma `EditObject`, ale również `DeleteObject`. Nie ma roli „edytuje, ale nie usuwa”.

Wnioski:

1. Domownicy, którzy dodają zdjęcia, mają w Grampsie rolę Editor, a usuwanie blokuje pośrednik po stronie serwera, nie tylko ukryty przycisk.
2. Pośrednik wystawia wyłącznie własne, wymienione z nazwy operacje. Nie przekazuje dowolnych zapytań do API Grampsa.
3. Token Grampsa zostaje po stronie serwera. Przeglądarka dostaje tylko ciasteczko sesji (`HttpOnly`, `Secure`, `SameSite`).
4. Dostęp do samego Grampsa mają tylko administratorzy. Bez tego konto Editor mogłoby usuwać bezpośrednio.
5. Administratorem w Krzaczku jest rola Owner lub Admin w Grampsie.
6. Gramps przyjmuje jedno logowanie na sekundę z jednego adresu, więc pośrednik ustawia logowania rodziny w kolejce.
7. Każdy loguje się własnym kontem Grampsa. Aplikacja sprawdza też podpis Cloudflare Access.

Oryginał pliku zostaje bez zmian; zmniejszana jest tylko kopia do podglądu. Limit jednego pliku to 95 MB, bo Cloudflare przyjmuje 100 MB razem z resztą zapytania. HEIC na razie odrzucamy z podpowiedzią, żeby zapisać zdjęcie jako JPG; iPhone powinien zamieniać je sam przy wyborze (do sprawdzenia na telefonie).

Przy przerwanym wgrywaniu lub zapisie opisu aplikacja mówi, które pliki się zapisały, i pozwala ponowić resztę bez dubli. Gdy ktoś inny zmienił w tym czasie wpis, nie nadpisuje go po cichu.

## Rozważone drogi

| Droga | Plus | Minus |
|---|---|---|
| Sama strona łącząca się prosto z API Grampsa | najmniej kodu | nie da się zablokować usuwania, token w przeglądarce |
| **Strona i mały pośrednik (wybrana)** | pilnuje zasad, ukrywa token, upraszcza dane | dodatkowy mały serwer |
| Przeróbka Gramps Web | wszystkie funkcje od razu | trudne aktualizacje, wraca rozbudowany interfejs |

## Decyzje wykonawcze do sprawdzenia przy czytaniu

- Jeden kontener ze stroną i pośrednikiem, całość w TypeScripcie. Zastępuje obecny nginx.
- Zgłoszenia i propozycje są zapisywane w Grampsie jako etykieta i notatka, bez drugiej bazy. Są więc w tej samej kopii zapasowej. Do potwierdzenia na testowym Grampsie.
- Lista „Do opisania” też działa na etykiecie w Grampsie.
- Uprawnienia sprawdza pośrednik przy każdym zapisie, nie tylko formularz w przeglądarce.
- Obrazy dostają numer wersji obok `latest`, żeby dało się wrócić do poprzedniej.

## Przed wersją live

„Live” to moment, w którym Krzaczek zaczyna zapisywać w prawdziwym drzewie. Wcześniej, jednorazowo na serwerze:

1. **Stałe miejsce na sesje.** Dopisać w compose wolumen `/data` według `docs/uruchomienie.md`, punkt „Koniec z wylogowywaniem”. Bez tego każda aktualizacja wylogowuje całą rodzinę.
2. **Świeża kopia** bazy i zdjęć oraz próba jej odtworzenia obok.
3. **Wersja Grampsa.** Zrobione 24.12.2026: na serwerze jest Gramps 6.0.8 i Web API 3.27.2, test kontraktu na tym zestawie przechodzi. Po każdej aktualizacji Grampsa powtórzyć.
4. **Konta.** Każdy domownik ma własne, rola Editor. Administratorzy: Owner. Adres samego Grampsa tylko dla administratorów.
5. **Obraz `latest` zostaje** (decyzja JJ, 24.12.2026), bo brat rzadko ma dostęp do serwera. Nowa wersja wchodzi sama, więc na `main` trafia tylko to, co przeszło wszystkie testy, a zmiany w sposobie zapisu dopiero po zgodzie JJ i świeżej kopii. Do starej wersji wraca się, wpisując jej numer przy `image`.
6. **Włączenie zapisu** na końcu, gdy punkty 1–5 są odhaczone: `docs/uruchomienie.md`, punkt 6.

## Kolejność

1. Zatwierdzenie makiety, najwyżej dwie rundy uwag.
2. Wersja do oglądania: logowanie, drzewo, wyszukiwarka, karta, zdjęcia. Na testowym Grampsie.
   - 2a. Ustawienia: zmiana hasła, osoba na start, odświeżanie danych. Nie zapisuje niczego w drzewie. Zrobione w 0.3.0.
3. Dodawanie, opisywanie, podpisywanie osób, zgłoszenia, konta domowników. Na testowym Grampsie.
   - Zrobione w 0.4.0: skany i zgłoszenia. Zapis włącza `ZAPIS=tak`, domyślnie jest wyłączony. W 0.10.0 doszły konta domowników (3b): karta „Domownicy” w Ustawieniach zakłada konto, zmienia rolę, ustawia nowe hasło i wyłącza (`src/serwer/domownicy.ts`). Kont nie usuwa, a administratora nie da się tu ani nadać, ani odebrać. W 0.12.0 doszedł folder zakładany ręcznie.
4. Lista „Przed wersją live”, a po niej włączenie zapisu we właściwym drzewie. Oglądanie działa na nim już od etapu 2.
5. Dodawanie i poprawianie osób oraz faktów, propozycje, ostatnie zmiany. Najpierw na testowym Grampsie. Do tego czasu osoby dodaje się w Grampsie.
   - Zrobione w 0.5.0, tylko dla administratora i za `ZAPIS=tak`: dodawanie bliskich, poprawianie danych, fakty, ślub i rozwód, odłączanie, usuwanie, duble i ostrzeżenia o datach. W 0.6.0 doszły „Ostatnie zmiany” z „Cofnij”: dane bierzemy z historii Grampsa, a w `/data/zmiany.json` są numery wpisów składających się na jedną czynność. W 0.7.0 doszedł pasek „Cofnij” po każdej zmianie i kosz bez limitu czasu: usunięte wraca na dzisiejsze drzewo (`src/serwer/kosz.ts`), późniejsze zmiany zostają, a zajętych miejsc nie ruszamy. W 0.8.0 doszły propozycje domowników: te same formularze, dane w notatce Grampsa, porównanie „było, ma być” na dzisiejszym drzewie (`src/strona/propozycje.ts`), przyjęcie jako zwykły zapis administratora z dopiskiem, czyja to propozycja. Na razie domownik proponuje także dodanie faktu i uzupełnienie pustej daty, choć tabela wyżej przewiduje zapis od razu; o tym zdecyduje JJ. W 0.9.0 doszedł skan jako dowód faktu: zaznacza się go przy opisywaniu skanu, na karcie jest zielony ptaszek, a po zmianie faktu prośba o sprawdzenie (`src/serwer/dowody.ts`). Domownik potwierdza przez propozycję. Historia na karcie osoby odłożona na po 1.0.0.

Testy automatyczne sprawdzają przede wszystkim, że domownik nie usunie niczego żadną drogą przez pośrednika, oraz że wgrany opis widać w Grampsie. Praca odbywa się wyłącznie na zmyślonych danych.
