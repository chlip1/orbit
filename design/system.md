# Orbit 2.0 — jeden produkt, jeden system

Wspólne dla wszystkich trzech kierunków. Kierunek zmienia **wartości** tokenów i kilka
charakterystycznych komponentów; struktura, nawigacja, nazwy tokenów, ruch i zachowania są wspólne.
Wszystko poniżej jest zaimplementowane w prototypie (`prototype/css/base.css` + plik kierunku).

## 1. Architektura informacji

Cztery zakładki i jeden przycisk dodawania. Zamiast dwóch aplikacji z przełącznikiem — jedna powłoka.

| Zakładka | Co jest w środku | Skąd pochodzi dziś |
|---|---|---|
| **Dzień** | jeden dzień: data (wejście do kalendarza), orbita, pasek tygodnia, sekcje Nawyki, Zadania, Notatki, pod nimi wydarzenia i cele tygodnia, gdy są; patrz [`day.md`](day.md) | cały `/dzien/` (7 sekcji z szuflady) |
| **Ekipa** | wybór grupy/wyjazdu, saldo, „kto komu”, lista wydatków, historia | ekran grup + tablica grupy + historia + ludzie |
| **Gry** | przełącznik gier (Koło, Ruletka, Rakieta, Blackjack, Wyścig) i stół | `#/g/…/gry` i podstrony |
| **Ty** | profil, statystyki, treningi, motyw, intro, powiadomienia, grupy, wyloguj | „Ty” z Wydatków + ustawienia z nagłówka Dnia |

- **„+” na środku paska jest kontekstowy**: w Ekipie otwiera od razu arkusz wydatku, w Dniu pyta „Co dodać?”
  (zadanie, nawyk, notatka, wydarzenie, cel tygodnia); rodzaj zawsze wybiera człowiek.
- Ekipa pokazuje na wierzchu ostatnio otwartą grupę (saldo, moje długi i „Rozlicz się”
  bez wchodzenia w grupę), pod nią pozostałe grupy. W Ekipie „+” wygląda tak samo jak w Dniu i to jedyny przycisk
  dodania wydatku; bez otwartej grupy dodaje do ostatniej. Grupa ma jeden ekran wydatków: rozliczenie, potem lista miesiącami.
  Gry otwierają gry ostatniej grupy z „Zagraj dalej” dla ostatniej gry. Zmiana grupy z nagłówka („Narty · Białka ▾”).
- Statystyki i treningi wędrują do *Ty* — to przeglądy, nie czynności poranka.
- Desktop (≥ 900 px): pasek staje się lewą szyną z logo i przyciskiem „Dodaj”, Dzień i Ekipa układają
  się w dwie kolumny, arkusz wydatku jest pływającym panelem w prawym dolnym rogu.

## 2. Scenariusze, które projekt ma wygrać

| Scenariusz | Ścieżka | Dotknięcia |
|---|---|---|
| Rano odhaczam nawyk | otwórz → Dzień jest domyślny → dotknij nawyku | **1** (bez intro: intro pomijalne dotknięciem, nie blokuje) |
| Płacę za kawę na wyjeździe | „+” → kwota na własnej klawiaturze → za co → paragon → „Dodaj” | **4–7** (płacący = ja, podział = wszyscy domyślnie) |
| Kto komu wisi | Ekipa → saldo i „kto komu” na pierwszym ekranie, uproszczone przelewy | **1** |
| Oddaję dług | Ekipa → „Rozlicz się” albo wiersz osoby → „Oddaję” | **2** + potwierdzenie |
| Zadanie na jutro | „+” → Zadanie → „Jutro” → „Dodaj zadanie” | **4** + pisanie |
| Wczorajszy dzień | Dzień → wczoraj na pasku tygodnia | **1** |
| Cały tydzień | Dzień → data w nagłówku → tydzień pod miesiącem | **1** |
| Losujemy, kto stawia | Gry → Koło → „Kręć kołem” | **2** |

Zasada: treść przed formularzem. Żaden ekran nie zaczyna się od formularza; dodawanie przez „+”. W Dniu
kółko odhacza, a reszta wiersza otwiera edycję z widocznym „Usuń” ([`day.md`](day.md)).

## 3. Tokeny

Nazwy semantyczne, identyczne w każdym kierunku. W etapie 2 trafiają do jednego pliku `tokens.css`.

| Token | Rola |
|---|---|
| `--bg` | tło ekranu |
| `--bg-2` | jedyna podniesiona powierzchnia (listy grupowane, arkusze) — **bez kart w kartach** |
| `--bg-3` | wciśnięte/pasywne tło: pola, segmenty, klawisze, szkielety |
| `--line`, `--line-strong` | podziałki i obrysy |
| `--ink`, `--ink-2`, `--ink-3` | tekst: główny, drugorzędny, wyciszony |
| `--accent`, `--on-accent`, `--accent-ink` | kolor akcji, tekst na nim, akcent jako tekst (kontrast AA) |
| `--pos`, `--neg`, `--warn` | należy się, dług, zaległe — **tylko dla informacji, nigdy dla ozdoby** |
| `--mark-planet`, `--mark-ring`, `--mark-moon`, `--mark-cut` | kolory znaku |
| `--font-ui`, `--font-display`, `--font-num` | trzy role kroju (mogą wskazywać ten sam krój) |
| `--r-s` `--r-m` `--r-l` | promienie: 10 / 14 / 22 (Papier 6 / 10 / 14, Paczka 12 / 16 / 24) |
| `--gutter` | margines boczny: 20 px (Papier 22, desktop 40) |
| `--ease`, `--ease-pop`, `--t-fast/base/slow` | ruch, patrz §7 |

Odstępy: skala 4 · 8 · 12 · 16 · 20 · 24 · 32 · 40 · 56. Sekcje oddziela 26–34 px, wiersze listy mają min. 56 px.

## 4. Typografia

Skala (px / waga dla kierunku Orbita; pozostałe w swoich plikach):

| Styl | Rozmiar | Użycie |
|---|---|---|
| Display | 32–56 | data dnia, kwota salda, nazwa grupy |
| Tytuł sekcji | 18–24 | Nawyki, Plan dnia, Kto komu |
| Treść | 15–16 | wiersze list, pola |
| Pomocniczy | 13–14 | meta, podpisy, kwota „twoje …” |
| Mikro | 11–12 | etykiety paska, dni tygodnia |

- Liczby zawsze `tabular-nums` (`.num`), żeby kwoty i godziny stały w kolumnie.
- Bez WERSALIKÓW z rozstrzeleniem jako domyślnego nagłówka (wyjątek: jedna etykieta „Następne” w Orbicie).
- Fonty tylko self-hosted (`prototype/fonts/`, licencje OFL obok plików), zestaw `latin` + `latin-ext`.

| Kierunek | Display | UI | Liczby |
|---|---|---|---|
| Papier | Newsreader (opsz, kursywa sekcji) | Instrument Sans | Instrument Sans |
| Orbita | Bricolage Grotesque 100% szerokości | Bricolage Grotesque | JetBrains Mono |
| Paczka | Archivo 125% szerokości, 850 | Archivo 100% | Archivo 110% |

## 5. Ikony i znak

- Własny zestaw liniowy 24 × 24 (`prototype/js/icons.js`, 35 ikon): okrągłe zakończenia, grubość
  z tokenu `--ic-w` (Papier 1,5, Orbita 1,75, Paczka 2). **Bez emoji** w interfejsie.
- Wydatki nie mają kategorii w interfejsie (API zapisuje domyślną `other`); wiersz listy prowadzi dzień, nie ikona.
- **Znak**: planeta z pierścieniem nachylonym o −18°, przednia część pierścienia przecina planetę
  (wycięcie kolorem tła), mały księżyc na przedniej części. Trzy kolory w trzech tokenach, wersja
  jednobarwna w `brand/mark-mono.svg`. Ikony aplikacji: `brand/icon-papier.svg`, `icon-orbita.svg`,
  `icon-paczka.svg`. Czytelny od 16 px (szyna desktopu), bez gradientów i blasku.

## 6. Komponenty

| Komponent | Zasada |
|---|---|
| Pasek zakładek | 4 zakładki + „+”; aktywna = kolor tekstu (Papier podkreślenie, Orbita bursztyn, Paczka kolor sekcji) |
| Lista grupowana | jedna powierzchnia `--bg-2`, wiersze z podziałką; nigdy karta w karcie |
| Odhaczenie | koło (nawyk) i zaokrąglony kwadrat (zadanie); stan „zrobione” animowany, cel dotyku ≥ 44 px |
| Segment | motyw Jasny · Ciemny · Auto, powtarzanie w arkuszu wydarzenia (Dzień nie ma segmentów) |
| Rozliczenie | czasownik („Wisisz” / „Należy ci się” / „Jesteś na zero”), kwota, ja jako planeta i osoby, z którymi się rozliczam, jako księżyce, wiersz na osobę, jeden przycisk „Rozlicz się” |
| Kto komu | moje długi parami w karcie rozliczenia, długi między innymi osobami zwinięte pod nimi |
| Arkusz wydatku | kwota na własnej klawiaturze (bez skakania klawiatury systemowej), za co, data i paragon, jedna lista podziału z kwotą przy każdej osobie; dolny przycisk prowadzi do brakującego pola, na końcu „Dodaj X zł” |
| Stan pusty | znak w wersji „pustej orbity” + jedno zdanie + konkretne propozycje (chipy) + jedna akcja |
| Ładowanie | szkielety w kształcie docelowej treści, migotanie 1,4 s; brak pustego ekranu |
| Offline | pasek pod nagłówkiem: „Bez sieci. Pokazuję ostatni znany stan…”, nie blokuje |
| Toast | jedno zdanie, 1,6 s, nad paskiem |

Charakterystyczne dla kierunków: Papier — ptaszek rysowany piórem, zakreślacz, podwójna linia pod
saldem; Orbita — orbita dnia (nawyki jako księżyce), łuk ekipy z saldami osób; Paczka — blok koloru
sekcji pod paskiem statusu, kafle nawyków 2 × 2.

## 7. Ruch

| Token | Wartość | Użycie |
|---|---|---|
| `--t-fast` | 140 ms | naciśnięcie, zmiana koloru |
| `--t-base` | 220 ms | przełączniki, segmenty, odhaczenie |
| `--t-slow` | 360 ms | arkusz, ptaszek, postęp orbity |
| `--ease` | `cubic-bezier(.2,.8,.2,1)` | domyślne wyjście |
| `--ease-pop` | `cubic-bezier(.34,1.56,.64,1)` | pojawienie się ptaszka, planety |

- Ruch potwierdza akcję, nie ozdabia. Żadnych trzęsień, deszczu monet, pulsowania stale widocznych rzeczy.
- `prefers-reduced-motion` skraca wszystko do 1 ms; intro wtedy znika po 250 ms.
- Koło losowania kręci się 3,1 s — jedyny celowo długi ruch, bo to treść gry.

### Intro (≤ 1,3 s, pomijalne, nie blokuje)

1. 0–420 ms: planeta pojawia się ze skali 0,2 (`--ease-pop`).
2. 180–700 ms: tylny łuk pierścienia rysuje się, od 380 ms przedni.
3. 260–1060 ms: księżyc dokańcza pół orbity i siada na pierścieniu (`animateMotion`).
4. 480–840 ms: wjeżdża słowo „Orbit”.
5. 1050–1310 ms: nakładka znika; aplikacja jest już wyrenderowana pod spodem.

Dotknięcie w dowolnym miejscu kończy intro natychmiast. Intro pokazuje się raz na zimny start
(nie przy powrocie z tła), da się je wyłączyć w *Ty*. Papier: kreska jak pióro i kursywa; Orbita: na
nocnym tle; Paczka: cztery pasy kolorów zakładek odjeżdżają w górę, słowo rozciąga się 62% → 125%.

## 8. Motywy i dostępność

- Każdy kierunek ma pełny jasny i ciemny motyw z tymi samymi tokenami; jeden klucz w pamięci, opcja „Auto”.
- W jasnym motywie nie ma ciemnych „wysp” (w obecnej wersji czarne tablice na papierze).
- Cel: kontrast tekstu ≥ 4,5:1 dla treści i `--accent-ink` (do sprawdzenia narzędziem w etapie 2); kolor nigdy nie jest jedynym nośnikiem znaczenia
  (dług ma też znak „−” i czasownik „Wisisz”).
- Cele dotyku ≥ 44 px; klawiatura kwot 46–48 px.
- `safe-area-inset-*` w powłoce PWA; pasek statusu w prototypie jest atrapą iPhone’a.
