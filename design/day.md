# Dzień: nawyki, zadania, notatki

Druga przebudowa (grudzień 2026). Pierwsza sprowadziła wszystko do jednego pola „Co dodać?” i jednej listy „Plan
dnia”; właściciel nadal nie umiał się w tym odnaleźć. Zrzuty tamtej wersji zostały w
[`shots/day/`](shots/day/), obecne są w `shots/app/dzien-*` (`npm run shots -w @orbit/app -- dzien`).

## 1. Co przeszkadzało

| Czynność | Poprzednio | Problem |
|---|---|---|
| Dodanie | jedno pole zgadywało rodzaj z tekstu | „jutro 9 kupić mleko” stawało się wydarzeniem |
| Zadania | na liście „Plan dnia”, pod wydarzeniami | żadna sekcja nie nazywała się „Zadania” |
| Edycja zadania | dotknięcie rozwijało cztery chipy, dopiero „Edytuj” zmieniał treść | nie dało się wybrać innego dnia niż jutro |
| Edycja nawyku | tylko przez „Więcej” → „Nawyki i historia” → rozwiń → „Zmień” | z Dnia nie do znalezienia |
| Notatki | w „Więcej”, małe pole w karcie, „Zapisz wpis” | brak w codziennym widoku, tekst ginął bez zapisu |
| Pomyłka | brak cofania | usunięcie i odhaczenie od razu na stałe |
| Inny dzień | data → kalendarz → dzień tygodnia → „Dzień” | trzy dotknięcia na „wczoraj” |

## 2. Zasady

1. **Trzy rzeczy, trzy sekcje, trzy nazwy**: Nawyki, Zadania, Notatki, zawsze w tej kolejności. Wydarzenia i cele
   tygodnia pojawiają się pod nimi tylko wtedy, gdy jakieś są.
2. **Kółko odhacza, reszta wiersza otwiera.** Tak samo w każdej liście. Nawyk ma koło, zadanie kwadrat.
3. **Rodzaj wybiera człowiek.** „+” pyta: Zadanie, Nawyk, Notatka, Wydarzenie, Cel tygodnia. Na ekranie jednego
   rodzaju „+” od razu dodaje ten rodzaj. Tekst nigdy nie zmienia rodzaju ani daty.
4. **Wszystko da się cofnąć.** Odhaczenie, przeniesienie i usunięcie pokazują „Cofnij” przez 6 sekund.
   Potwierdzenia wymaga tylko usunięcie nawyku razem z historią.
5. **Nic nie ginie.** Notatka zapisuje się sama; dotknięcie obok arkusza zapisuje edycję, a przy nowej rzeczy z
   wpisanym tekstem nic nie robi.
6. **Pusta sekcja mówi, do czego służy**, i ma jeden przycisk.

Wzorce: Things i Todoist (kwadrat + treść, „Kiedy” jako kilka gotowych odpowiedzi, „Zaplanowane” i osobno rzeczy bez
terminu), Streaks (duże koło, seria pod nazwą, koniec nawyku bez utraty historii), Apple Notes (pierwszy wiersz jako
tytuł, pełny ekran, bez przycisku zapisu, pusta notatka znika).

## 3. Ekrany

- **Dzień** (`#/dzien`): data (otwiera miesiąc), orbita nawyków, pasek tygodnia (dotknięcie zmienia dzień,
  przesunięcie zmienia tydzień, kropka znaczy „coś zaplanowane”), sekcje. Poza dziś jest przycisk „Dziś”.
- **Zadanie**: treść, Kiedy (Dziś, Jutro, Wybierz dzień, Bez terminu), Powtarzaj, Usuń, Zapisz.
- **Nawyk**: nazwa, dni, ostatnie 4 tygodnie, Zakończ nawyk, Usuń, Zapisz.
- **Notatka** (`#/dzien/notatki/<id>`, `/nowa`, `/nowa/<dzień>`): pełny ekran, stan zapisu u góry, gest „wstecz”
  zamyka. „Podgląd” pojawia się tylko wtedy, gdy w tekście jest Markdown.
- **Wszystkie**: Nawyki (karty z historią, zakończone osobno), Zadania (Na dziś, Zaplanowane, Bez terminu, Ostatnio
  zrobione), Notatki (Dziś, Wczoraj, Ostatnie 7 dni, miesiące, szukanie od 4 notatek).
- **Kalendarz** (`#/dzien/plan`): dotknięcie dnia w miesiącu otwiera ten dzień.

Odhaczone zadanie zostaje na miejscu przez 0,9 s, żeby było widać, co się stało, i dopiero potem schodzi do
„Zrobione”.

## 4. Dostępność

Cele dotyku mają co najmniej 44 px (koło i kwadrat 58 × 60), audyt w `shots/app/audit.txt`. Odhaczanie to
`role="checkbox"`, edycja to osobny przycisk z pełną nazwą. Ruch wyłącza `prefers-reduced-motion`.

## 5. Do sprawdzenia na prawdziwym iPhonie

- Czy klawiatura otwiera się od razu po „+” → Zadanie i po „+” → Notatka (`shell/summonKeyboard.ts`).
- Czy przyciski arkusza stoją nad klawiaturą (`--keyboard` z `visualViewport`).
- Systemowy wybór daty pod „Wybierz dzień”.
