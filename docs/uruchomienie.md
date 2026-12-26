# Uruchomienie Krzaczka

Instrukcja dla administratora serwera. Krzaczek to jeden kontener. Rozmawia z Grampsem po sieci wewnętrznej, a na zewnątrz wychodzi przez Cloudflare Tunnel. Dopóki nie włączysz zapisu (`ZAPIS=tak`), tylko czyta i w drzewie niczego nie zmienia.

Haseł, kluczy i pliku `.env` nie wpisujemy do repozytorium ani do rozmów z Claude'em. Zostają na serwerze.

## Najkrótsza droga: obecny `compose.yaml` bez zmian

Każda zmiana na `main` buduje obraz `latest`, a Watchtower wdraża go sam w kilka minut, o ile przeszły testy. Kontener startuje bez żadnych ustawień:

- Grampsa szuka pod `http://grampsweb:5000` we wspólnej sieci,
- sekret sesji losuje sam i trzyma w `/data`,
- ustawienia Cloudflare Access (zespół i AUD) ma wpisane w obrazie, zmienne w compose je nadpisują,
- bez podpisu Cloudflare odmawia wejścia, a gdy ustawienia są puste, pokazuje tylko, czego brakuje.

Bez nazwanego wolumenu `/data` każda aktualizacja wyloguje domowników. Nic poza tym nie ginie.

Reszta tej strony opisuje pełne ustawienie, z wersją wpisaną na stałe.

## 1. Testowy Gramps

Najpierw osobny Gramps z przykładowym drzewem, własnymi wolumenami i własnym `SECRET_KEY`. Żadnego wspólnego wolumenu z prawdziwym drzewem. Przykładowe drzewo `example.gramps` jest w paczce Grampsa. W Gramps Web załóż konta próbne: właściciel (Owner) i redaktor (Editor).

Sprawdzone z Gramps Web API 3.27.2 (ta wersja działa na serwerze) i 3.27.3.

## 2. Cloudflare Access

1. W panelu Zero Trust dodaj aplikację typu self-hosted na adres Krzaczka.
2. Dodaj regułę Allow z listą maili domowników.
3. Zapisz dwie wartości: nazwę zespołu (część przed `.cloudflareaccess.com`) i Application Audience (AUD) Tag aplikacji.
4. W tunelu skieruj adres na `http://krzaczek:80`.

Krzaczek sam sprawdza podpis Cloudflare przy każdym wejściu, więc wejście z pominięciem Access kończy się odmową.

## 3. Usługa w compose

```yaml
services:
  krzaczek:
    image: ghcr.io/kuborgc6/krzaczek:0.4.0-SKROT   # konkretna wersja, nie latest
    restart: unless-stopped
    environment:
      GRAMPS_URL: http://grampsweb-test:5000       # najpierw testowy Gramps
      CF_ACCESS_TEAM: ${CF_ACCESS_TEAM}
      CF_ACCESS_AUD: ${CF_ACCESS_AUD}
      SESSION_SECRET: ${SESSION_SECRET}
    volumes:
      - krzaczek-dane:/data
    networks: [wewnetrzna]
    # bez "ports": jedyne wejście prowadzi przez tunel

volumes:
  krzaczek-dane:

networks:
  wewnetrzna:
    external: true
    name: NAZWA_SIECI     # ta, w której są Gramps i cloudflared, patrz docker network ls
```
 Wartości trafiają do `.env` na serwerze. `SESSION_SECRET` zrób poleceniem `openssl rand -hex 32`.

| Zmienna | Co to jest |
|---|---|
| `GRAMPS_URL` | wewnętrzny adres Grampsa, domyślnie `http://grampsweb:5000` |
| `CF_ACCESS_TEAM` | nazwa zespołu Cloudflare, sama nazwa bez domeny |
| `CF_ACCESS_AUD` | AUD Tag aplikacji w Access |
| `SESSION_SECRET` | co najmniej 32 znaki, szyfruje zapisane sesje. Zmiana wyloguje wszystkich |
| `ZAPIS` | `tak` włącza dodawanie i opisywanie skanów, zgłoszenia i propozycje poprawek, a administratorowi także osoby, fakty, „Ostatnie zmiany” z cofaniem i kosz. Lista zmian i kosz leżą w `/data`, więc bez stałego wolumenu znikają przy każdej aktualizacji. Bez tego Krzaczek tylko czyta |

Zmienne Cloudflare mają wartości domyślne w obrazie. Po usunięciu i ponownym dodaniu aplikacji w Access zmienia się AUD i trzeba je poprawić. Bez `SESSION_SECRET` sekret losuje się sam.

Wolumen `/data` trzyma zaszyfrowane sesje oraz listę zmian i kosz (`zmiany.json`). Jego utrata oznacza ponowne logowanie i koniec cofania dawnych zmian. Samo drzewo jest w Grampsie. Dodaj ten wolumen do kopii zapasowej.

### Koniec z wylogowywaniem

Gdy usługa nie ma wolumenu, każda aktualizacja kasuje sesje i wszyscy logują się od nowa. Wystarczy raz dopisać dwie rzeczy. W usłudze Krzaczka (na serwerze nazywa się `frontend`):

```yaml
    volumes:
      - krzaczek-dane:/data
```

Na końcu pliku, na tym samym poziomie co `services:`. Jeśli jest tam już `volumes:`, dopisz do niego samą drugą linię:

```yaml
volumes:
  krzaczek-dane:
```

Potem `docker compose up -d frontend`. Ten jeden raz wszyscy zalogują się jeszcze od nowa. `SESSION_SECRET` nie jest potrzebny, sekret zapisuje się w tym samym miejscu.

## 4. Sprawdzenie

- `docker compose logs krzaczek` kończy się wpisem „Krzaczek działa na porcie 80”.
- Wejście z telefonu poza domem najpierw pyta o mail, potem o login Grampsa.
- Mail spoza listy nie wchodzi.
- Adresu samego Grampsa domownicy nie mają. Jeśli jest wystawiony, jego reguła w Access dopuszcza tylko administratorów.
- Gdy w logach jest `Cloudflare Access: odmowa`, zwykle nie zgadza się `CF_ACCESS_TEAM` albo `CF_ACCESS_AUD`.

## 5. Przełączenie na prawdziwe drzewo

1. Zrób świeżą kopię bazy i zdjęć, i sprawdź, że da się ją odtworzyć obok.
2. Każdy domownik ma własne konto w Grampsie. Zakłada je administrator w Krzaczku: Ustawienia, „Domownicy”. Potem trzeba dopisać mail tej osoby do reguły w Cloudflare Access. Domownicy: rola Editor („Dodaje i proponuje”) albo Member („Tylko ogląda”). Administratorzy (JJ i brat): Owner. Jeden z nich może mieć rolę Admin, wtedy ustawi drugiemu nowe hasło; dwóch Ownerów tego sobie nawzajem nie zrobi.
3. Zmień `GRAMPS_URL` na prawdziwego Grampsa i wykonaj `docker compose up -d krzaczek`.

Rola Editor pozwala też usuwać w samym Grampsie, dlatego punkt o jego adresie w kroku 4 jest ważny.

## 6. Włączenie zapisu

Dopiero po odhaczeniu listy „Przed wersją live” z [projektu](superpowers/specs/2026-12-23-krzaczek-design.md), zwłaszcza kopii i wersji Grampsa.

1. Dopisz w usłudze, w `environment`: `ZAPIS: "tak"`.
   Przed tym zrób świeżą kopię drzewa i sprawdź, czy `/data` jest na stałym wolumenie. Inaczej lista do cofania i kosz znikną przy najbliższej aktualizacji.
2. `docker compose up -d` dla tej usługi.
3. Jako administrator dopisz komuś próbny fakt, a potem cofnij go w Ustawieniach, w „Ostatnich zmianach”. Tak samo dodaj i usuń jeden skan.

Wyłączenie to usunięcie tej linii i ponowne `up -d`. Dodane skany zostają w Grampsie.

W Grampsie pojawią się etykiety `krzaczek:do-opisania` i `krzaczek:zgloszenie` oraz prywatne notatki „Zgłoszenie z Krzaczka”. W takiej notatce leżą zgłoszenia i propozycje domowników. Nie zmieniaj ich nazw ani treści. Notatka znika, gdy administrator ją rozpatrzy albo autor wycofa. Sama propozycja niczego w drzewie nie zmienia.

Gdy skan potwierdza fakt, wydarzenie w Grampsie dostaje odnośnik do skanu z atrybutem `Krzaczek: potwierdza`. Jest w nim data, miejsce i opis z chwili potwierdzenia, więc po ich zmianie zielony ptaszek sam znika. Nie zmieniaj tego atrybutu ręcznie.

## Nowa wersja i powrót do starej

Zmień numer przy `image`, potem `docker compose pull krzaczek && docker compose up -d krzaczek`. Powrót to wpisanie poprzedniego numeru. Danych rodzinnych to nie rusza, są w Grampsie.

## Telemetria Grampsa

Gramps Web API raz na dobę wysyła autorom losowy identyfikator serwera i drzewa, bez danych osób. Wyłącza to `GRAMPSWEB_DISABLE_TELEMETRY=true` w ustawieniach Grampsa.
