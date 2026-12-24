# Krzaczek

Rodzinne drzewo i dokumenty w przeglądarce, na telefonie i komputerze. Dane trzyma [Gramps Web](https://www.grampsweb.org/), Krzaczek jest prostym widokiem na nie. Domyślnie tylko pokazuje. Dodawanie i opisywanie skanów oraz zgłoszenia włącza się osobnym ustawieniem.

- Uruchomienie na serwerze: [docs/uruchomienie.md](docs/uruchomienie.md)
- Projekt i zasady: [docs/superpowers/specs](docs/superpowers/specs)

## Praca nad kodem

Node 22.

```bash
npm ci
npm run typy && npm test   # szybkie testy
npm run e2e                # ekrany w przeglądarce, na zmyślonej rodzinie
```

Test na prawdziwym Grampsie z przykładowym drzewem:

```bash
skrypty/gramps-testowy.sh   # w osobnym oknie, poczekaj na „Gotowe”
GRAMPS_TEST_URL=http://localhost:5055 npx vitest run testy/kontrakt.test.ts
```

W kodzie i testach są wyłącznie zmyślone osoby. Prawdziwych danych, haseł i kluczy tu nie dodajemy.
