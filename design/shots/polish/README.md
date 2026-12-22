# Przed i po: dopracowanie Orbity (gałąź feat/orbit-polish)

Każdy plik to ten sam ekran 390 × 844 z harnessu (atrapa API, zegar 07:42): po lewej `main`,
po prawej gałąź. Pełny komplet ekranów po zmianach jest w [`../app/`](../app/), audyt w
[`../app/audit.txt`](../app/audit.txt).

| Plik | Co się zmieniło |
|---|---|
| `dzien-*` | nagłówek z dniem tygodnia i jednym zdaniem, orbita mniejsza, plan dnia na górze z odliczaniem, nawyki jako kafle |
| `dzien-nawyki-*` | narzędzia nawyku pod dotknięciem zamiast trzech ikon w każdym wierszu, rzeczowy opis |
| `dzien-zadania-*` | podsumowanie zamiast opisu ekranu, spokojniejszy tekst przy starych zadaniach |
| `dzien-pusty-*` | podpowiedzi nawyków w dwóch kolumnach |
| `dzien-dodaj-*` | pięć rodzajów w jednym rzędzie zamiast przewijanych chipów |
| `dzien-notatki-*` | jedno menu „…” zamiast ikon edycji i kosza |
| `ekipa-grupy-*` | ostatnia grupa na wierzchu z saldem, moimi przelewami, „Wydatek” i „Oddaję” |
| `gry-*` | „Zagraj dalej” jednym dotknięciem, siatka gier, żetony w nagłówku |
| `dodaj-wydatek-*` | kwota i „zł” w jednej linii (wcześniej łamała je globalna klasa `.empty`) |
