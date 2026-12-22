# Gry w grupie i arkusz żetonów

Zrzuty 390 × 844 w obu motywach z `npm run shots` (harness, atrapa API). `before-*` to stan sprzed zmiany
(osobna zakładka Gry, panel „Przydziel żetony” w środku strony), `after-*` to stan po niej.

| Przed | Po | Co się zmieniło |
|---|---|---|
| `before-ekipa-grupy` | `after-ekipa-grupy` | pasek Dzień / Ekipa / Ty, „+” obok paska; w karcie ostatniej grupy „Zagraj dalej” i „Wszystkie gry” |
| `before-grupa` | `after-grupa`, `after-historia` | podzakładki grupy Saldo · Wydatki · Gry · Członkowie |
| `before-gry` | `after-gry` | gry jako sekcja grupy, żetony pod nazwą grupy, bez „+” |
| `before-gry-admin` | `after-gry-admin` | zamiast panelu: dotknij gracza w rankingu, „Daj wszystkim” przy nagłówku |
| — | `after-zetony-arkusz` | arkusz: podgląd salda po zmianie, kafle, klawiatura z wydatku, „Daj Eli 500” |
| — | `after-zetony-odejmij-za-duzo` | odjęcie ponad saldo zablokowane, skrót „Odejmij wszystkie 300” |
| — | `after-zetony-cofnij` | potwierdzenie z „Cofnij” po zapisie |
| — | `after-zetony-wszyscy`, `-postep`, `-blad` | „Daj wszystkim”: kwota i odbiorcy, postęp po kolei, błąd w połowie z ponowieniem reszty |
