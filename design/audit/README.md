# Audyt wyglądu i UX — Orbit, stan z 22 grudnia 2026

Zrzuty 390 × 844 (@2x) z atrapą API, w obu motywach: [`shots/`](shots/). Odtworzenie:

```bash
npm --prefix ledger run harness && npm --prefix journal run harness
cd design && npm install && npm run shots:current
```

Pliki `NN-ekran-motyw.png` to pierwszy ekran (@2x), `…-full.jpg` cała strona (@1x).

## Werdykt w jednym akapicie

Orbit to dziś dwie aplikacje z dwoma językami wizualnymi, sklejone przełącznikiem w nagłówku.
„Wydatki” wyglądają jak tablica wyników w kasynie (diody LED, czerwone neony, korona dla dłużnika,
gradientowe karty gier), „Dzień” jak panel administracyjny (siatka liczbowych kafelków, etykiety
WERSALIKAMI, niebieski akcent, przyciski kwadratowe). Nie łączy ich nic poza żółtym przełącznikiem.
Intro trwa 5 sekund, blokuje ekran i opowiada o kasynie, a nie o produkcie. Nic tu nie jest zepsute
technicznie — problem leży w braku jednej decyzji, czym jest Orbit.

## 1. Niespójność dwóch części

| Obszar | Wydatki (`/`) | Dzień (`/dzien/`) |
|---|---|---|
| Nagłówek | logo + przełącznik + awatar; w grupie: „‹ Cała ekipa” + „Historia” | hamburger + przełącznik + lupa + motyw |
| Nawigacja | dolny pasek (Saldo, Gry, +, Ekipa, Ty), ale **tylko w grupie** | szuflada z 7 pozycjami, brak dolnego paska |
| Akcent | bursztyn `#ffb020`, czerwień i zieleń LED | bursztyn w przełączniku, **niebieski** `#3b82f6` w kalendarzu i przyciskach |
| Kształty | pigułki, karty 16–20 px | kwadratowe przyciski 12 px, karty 24 px |
| Typografia | Bricolage ściśnięty i gruby + font LED | Bricolage w nagłówkach, **system-ui** w treści, monospace w czasach |
| Ikony | emoji (🍕, 🚀, 👑) obok ikon liniowych | ikony liniowe |
| Ton | „Tablica dłużników NA ŻYWO”, „BRONIA WISI NAJWIĘCEJ”, „Kto zgarnie koronę?” | rzeczowy, techniczny („Dowożenie planu 0%”) |

Przełącznik „Wydatki / Dzień” przeładowuje całą stronę (dwa bundle, dwa service workery) i znika,
gdy wejdzie się do grupy — wtedy z Wydatków do Dnia nie da się przejść bez cofania.

## 2. Nawigacja i architektura informacji

- Trzy różne wzorce na jednym telefonie: przełącznik u góry, dolny pasek w grupie, hamburger w dzienniku.
- Dziennik chowa 7 sekcji pod hamburgerem; codzienne rzeczy (nawyki, zadania) wymagają otwarcia szuflady.
- Ekran domowy Wydatków to lista grup — dodatkowy krok, skoro typowo jest jedna aktywna grupa lub wyjazd.
- Przycisk „+” (wydatek) istnieje tylko w widoku grupy; w dzienniku nie ma szybkiego dodawania na dole ekranu.
- „Ty” w pasku Wydatków i ustawienia motywu w nagłówku Dnia — dwa miejsca na to samo.

## 3. Hierarchia

- Tablica grupy (`04-ledger-board`) upycha jeden pod drugim: saldo z rozliczeniami, „Losowanie”, reklamę
  „Gry grupy”, „Tablicę dłużników” — cztery różne style kart, każda krzyczy tak samo głośno.
- Ekran „Dziś” zaczyna się siatką czterech liczb (2/2, 1/4, 4, 1). Liczby bez kontekstu zajmują pierwszy
  ekran, a sam plan dnia i zadania są dopiero niżej.
- Todo, Nawyki i Notatki zaczynają się **formularzem dodawania**; treść jest pod nim. Odwrócona kolejność.
- Każde zadanie ma zawsze widoczne 4 przyciski (edytuj, przenieś, odrzuć, usuń); każdy nawyk 3. Szum
  akcji przykrywa treść.
- Profil osoby (`09-ledger-profile`) to 10 jednakowych kafelków statystyk bez kolejności ważności.

## 4. Typografia

- Font LED w kwotach jest efektowny raz, ale męczący przy każdym wejściu i słabo czytelny (618,11 zł z kropek).
- Nagłówki Bricolage w szerokości ~75% i grubości 800 („Gry”, „Historia”) wyglądają ciasno i krzykliwie.
- Dziennik miesza trzy kroje: Bricolage, system-ui i monospace (czasy, notatki). Nie ma skali typograficznej.
- Etykiety WERSALIKAMI z rozstrzeleniem (NAWYKI, ZADANIA, CELE TYGODNIA) są wszędzie — przestają cokolwiek
  wyróżniać.
- Obcięcia: „Bez telefonu przy śn…”, podpis wykresu w Statystykach ucięty, długie zadania łamią się w trzy linie
  obok tagu „Z WCZORAJ”.

## 5. Kolory

- Jasny motyw nie jest jasny: na papierowym tle pływają czarne „tablice” (`--board`) z czerwonym neonem.
- Każda gra ma własny gradient (czerwony, fioletowy, granatowy, złoty) — wygląda jak automat do gier.
- Czerwień użyta jednocześnie dla długu, zaległego zadania i „0% dowożenia planu” — kolor wstydu zamiast
  informacji.
- Niebieski w dzienniku nie występuje nigdzie w Wydatkach.

## 6. Odstępy i siatka

- Wydatki: margines 14 px, Dzień: 16–18 px; promienie 12, 16, 20, 24 px bez reguły.
- Karty w kartach: „Nawyki dziś” to karta z kartami nawyków w środku; „Cele tygodnia” w karcie z polami w
  kartach; Todo to formularz w karcie i zadania w kartach w karcie.
- Kółka cyfr w tygodniu (`ND 20`, `PN 21`) mają własne karty w karcie z obramowaniem.

## 7. Intro

- 5 sekund (`LENGTH = 5000`) przy **każdym** otwarciu, blokuje przewijanie (`body.locked`).
- Treść: tablica LED, spadające litery, wstrząs, eksplozja monet, korona, deszcz monet. To intro kasyna,
  nie aplikacji, w której sprawdzam nawyki o 7 rano.
- Istnieje tylko w Wydatkach; wejście prosto w `/dzien/` go nie pokazuje — kolejny dowód na dwie aplikacje.

## 8. Stany puste i ładowania

- Brak szkieletów — przy ładowaniu jest pusto, potem wszystko wskakuje naraz.
- Błędna grupa: goły tekst „Tej grupy nie ma albo do niej nie należysz.” w lewym górnym rogu.
- Puste listy to zwykłe zdania bez kolejnego kroku (np. brak propozycji pierwszego nawyku).
- Statystyki dla nowego konta pokazują czerwone „0%” — kara na start.

## 9. Ciemny i jasny motyw

- Ciemny jest spójniejszy niż jasny (bo „tablice” są i tak czarne), ale tło `#060708` z kartami `#131519`
  daje bardzo mały kontrast między warstwami; obramowania znikają.
- Przełącznik motywu jest w nagłówku Dnia i w „Ty” Wydatków; ustawienia nie zawsze się zgadzają między
  bundle’ami (dwa klucze `STORAGE.theme` czytane w dwóch aplikacjach).
- Zielony `#35f29a` w ciemnym motywie to neon — przy dużych kwotach wibruje.

## 10. Co zachować

- Planeta z pierścieniem jako znak — dobra, prosta idea, trzeba ją tylko uprościć do jednego koloru.
- Bursztyn jako ciepły akcent marki.
- Mechanika: rozliczenia „kto komu” z przyciskiem „Oddaję”, seria dni przy nawyku, plan dnia z godzinami.
- Gry ekipy — ale jako osobna, spokojna zakładka, nie jako reklama na tablicy salda.
