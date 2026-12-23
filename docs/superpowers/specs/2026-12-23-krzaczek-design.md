# Krzaczek: projekt aplikacji

Status: do zatwierdzenia. Makieta do klikania: `docs/makieta/index.html` (do wyrzucenia, zmyślone osoby, nic nie zapisuje).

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

Menu ma trzy pozycje: Drzewo, Dodaj, Dokumenty. Administrator widzi też Zgłoszenia. Kolory, krój pisma (Figtree) i kształty pochodzą z planera posiłków: ciepłe różowe tło, śliwka, koral, pastelowe kafle.

### Drzewo i 400 osób

Na ekranie nigdy nie ma całej rodziny, tylko otoczenie wybranej osoby. Stuknięcie w kogoś stawia go na środku: jego bliscy się rozwijają, a osoby z drugiego końca zwijają. Znaczek „+3” mówi, ile bliskich osób jest jeszcze schowanych. Przycisk wstecz wraca do poprzedniej osoby. Ponowne stuknięcie w osobę na środku otwiera jej kartę.

| Widok | Co pokazuje |
|---|---|
| Drzewo (domyślny) | dziadkowie, rodzice, rodzeństwo, małżonkowie, dzieci. Większe rodzeństwo jest stosem, który rozwija stuknięcie |
| Klepsydra | przodkowie w górę, potomkowie w dół. Przełącznik „Obie strony / Po mieczu / Po kądzieli” rozwija jedną stronę o pokolenie dalej, a drugą zwija do samego rodzica |
| Wachlarz | sami przodkowie, tyle pokoleń, ile jest w drzewie, najwyżej 5. Puste pole oznacza brak danych |

Strona ojca jest niebieska, strona matki różowa, zawsze z podpisem tam, gdzie kolor niesie znaczenie. „Po mieczu” i „po kądzieli” oznaczają tu całą rodzinę ojca i całą rodzinę matki.

W makiecie z 400 osobami naraz rysuje się najwyżej 27 osób. Sprawdzono układ dla każdej z 400 osób: karty się nie nakładają. Aplikacja pobiera raz skrócony spis osób (nazwiska, lata, powiązania), a szczegóły i zdjęcia dopiero po otwarciu.

### Kilka małżeństw

- Każde małżeństwo ma numer, rok i własny kolor. Linie do dzieci wychodzą z właściwego małżeństwa.
- Karta osoby dzieli dzieci według małżeństw i podaje, jak małżeństwo się skończyło, jeśli to wiadomo.
- Rodzeństwo przyrodnie jest tak podpisane, a w drzewie łączy je linia przerywana ze wspólnym rodzicem.
- W Grampsie to osobne rodziny tej samej osoby, więc nic nie trzeba tam zmieniać.
- Związek bez ślubu i dziecko z nieznanym rodzicem działają tak samo, bez słowa „ślub”. Tego makieta jeszcze nie pokazuje.

### Pozostałe

- **Wyszukiwarka:** szuka po imieniu, nazwisku, nazwisku z domu i po mężu, dacie i miejscu, bez względu na polskie znaki.
- **Karta osoby:** daty, rodzice, małżeństwa i dzieci, rodzeństwo, dokumenty, „Dodaj”, „Zgłoś błąd w danych”.
- **Dodaj:** wiele plików naraz, potem opis po jednym. Dotknięcie twarzy podpisuje osobę. „Opiszę później” odkłada skan na listę.

### Dokumenty i foldery

- Wyszukiwarka po opisie, osobie (także nazwisku z domu), roku, rodzaju i folderze. W otwartym folderze szuka tylko w nim.
- Podział: wszystko, zdjęcia, dokumenty. Osobno na górze: skany do opisania.
- Folder osoby powstaje sam, gdy dotyczą jej co najmniej 4 materiały.
- Folder tematu powstaje sam, gdy 4 materiały mają tę samą etykietę. Etykietę podpowiada opis: „wesele” daje Śluby, „Wigilia” daje Święta. Można ją zdjąć albo dopisać własną.
- Własny folder można założyć ręcznie i jest widoczny od razu.
- Folder to widok, nie miejsce: ten sam skan może być w kilku, a pliki nigdzie się nie przenoszą.
- Etykiety są zapisane w Grampsie jako tagi. Foldery osób wynikają z podpisów, więc nie wymagają zapisu.

Tekst podstawowy ma 18 px, główne przyciski 52 px, a każda ikona w menu ma podpis.

## Kto co może

| Działanie | Domownik | Administrator |
|---|---|---|
| Oglądanie całego drzewa, także wpisów prywatnych | tak | tak |
| Dodawanie zdjęć i dokumentów | tak | tak |
| Opisywanie i podpisywanie osób | tak | tak |
| Zmiana istniejących dat, nazwisk i relacji | zgłasza | tak |
| Usuwanie | zgłasza | tak |

Zgłoszony materiał zostaje widoczny z dopiskiem, a zgłoszenie można cofnąć. Usuwanie przez administratora wymaga potwierdzenia.

## Warunki techniczne

Sprawdzone w kodzie `gramps-webapi` 3.27.3; do powtórzenia na wersji, która działa na serwerze:

- **Contributor** ma `AddObject`, więc wgra plik. Nie ma `EditObject`, a tytuł pliku i przypięcie do osoby to edycja.
- **Editor** ma `EditObject`, ale również `DeleteObject`. Nie ma roli „edytuje, ale nie usuwa”.

Wnioski:

1. Domownicy, którzy dodają zdjęcia, mają w Grampsie rolę Editor, a usuwanie blokuje pośrednik po stronie serwera, nie tylko ukryty przycisk.
2. Pośrednik wystawia wyłącznie własne, wymienione z nazwy operacje. Nie przekazuje dowolnych zapytań do API Grampsa.
3. Token Grampsa zostaje po stronie serwera. Przeglądarka dostaje tylko ciasteczko sesji (`HttpOnly`, `Secure`, `SameSite`).
4. Dostęp do samego Grampsa mają tylko administratorzy. Bez tego konto Editor mogłoby usuwać bezpośrednio.
5. Administratorem w Krzaczku jest rola Owner lub Admin w Grampsie.
6. Każdy loguje się własnym kontem Grampsa. Aplikacja sprawdza też podpis Cloudflare Access.

Oryginał pliku zostaje bez zmian; zmniejszana jest tylko kopia do podglądu. HEIC dostaje podgląd. Limit jednego pliku to 100 MB.

Przy przerwanym wgrywaniu lub zapisie opisu aplikacja mówi, które pliki się zapisały, i pozwala ponowić resztę bez dubli. Gdy ktoś inny zmienił w tym czasie wpis, nie nadpisuje go po cichu.

## Rozważone drogi

| Droga | Plus | Minus |
|---|---|---|
| Sama strona łącząca się prosto z API Grampsa | najmniej kodu | nie da się zablokować usuwania, token w przeglądarce |
| **Strona i mały pośrednik (wybrana)** | pilnuje zasad, ukrywa token, upraszcza dane | dodatkowy mały serwer |
| Przeróbka Gramps Web | wszystkie funkcje od razu | trudne aktualizacje, wraca rozbudowany interfejs |

## Decyzje wykonawcze do sprawdzenia przy czytaniu

- Jeden kontener ze stroną i pośrednikiem, całość w TypeScripcie. Zastępuje obecny nginx.
- Zgłoszenia są zapisywane w Grampsie jako etykieta i notatka, bez drugiej bazy. Są więc w tej samej kopii zapasowej.
- Lista „Do opisania” też działa na etykiecie w Grampsie.
- Domownik nie dodaje nowych osób; zgłasza brakującą osobę administratorowi.
- Obrazy dostają numer wersji obok `latest`, żeby dało się wrócić do poprzedniej.

## Kolejność

1. Zatwierdzenie makiety, najwyżej dwie rundy uwag.
2. Wersja do oglądania: logowanie, drzewo, wyszukiwarka, karta, zdjęcia. Na testowym Grampsie.
3. Dodawanie, opisywanie, podpisywanie osób, zgłoszenia. Na testowym Grampsie.
4. Przełączenie na właściwe drzewo po świeżej kopii zapasowej.

Testy automatyczne sprawdzają przede wszystkim, że domownik nie usunie niczego żadną drogą przez pośrednika, oraz że wgrany opis widać w Grampsie. Praca odbywa się wyłącznie na zmyślonych danych.
