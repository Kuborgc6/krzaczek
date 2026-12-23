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

- **Drzewo:** przesuwanie palcem i myszą, zoom szczypaniem, kółkiem i przyciskami, „Całe” jako powrót. Stuknięcie w osobę wyśrodkowuje ją i pokazuje skrót: nazwisko, z domu, lata. Duże drzewo doczytuje się pokoleniami wokół wybranej osoby.
- **Linia:** wybrana osoba i wszyscy jej potomkowie; reszta przygasa.
- **Wyszukiwarka:** zawsze na górze. Szuka po imieniu, nazwisku, nazwisku z domu, dacie i miejscu, bez względu na polskie znaki. Daty i nazwisko z domu widać już na liście wyników.
- **Karta osoby:** duże daty i miejsca, najbliżsi, zdjęcia, dokumenty, „Dodaj”, „Zgłoś błąd w danych”.
- **Dodaj:** wiele plików naraz, potem opis po jednym: co widać, kiedy (także „ok. 1950”), kogo dotyczy, rodzaj. Dotknięcie twarzy podpisuje osobę. „Opiszę później” zapisuje plik na liście „Do opisania”.
- **Zdjęcia i dokumenty:** wszystko, do opisania, zdjęcia, dokumenty.
- **Zgłoszenia:** tylko administrator. „Zostaw” albo „Usuń”.

Tekst podstawowy ma co najmniej 18 px, główne przyciski 52 px, a każda ikona w menu ma podpis.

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
