# Orbit 2.0 — projekt (etap 1)

> **Etap 2 zrobiony (gałąź `feat/orbit-redesign`):** właściciel wybrał kierunek **Orbita**. Aplikacja jest w
> [`../app/`](../app/), zrzuty każdego ekranu w obu motywach w [`shots/app/`](shots/app/) (`npm run shots`).
> Zmiana względem prototypu: Ekipa to **osobne grupy** — zakładka zaczyna od listy moich grup z saldem
> w każdej i znacznikiem nowej aktywności; ostatnia grupa jest wyróżniona, a przełącznik grup siedzi
> w nagłówku grupy.

Przeprojektowanie Orbitu z dwóch sklejonych aplikacji w jeden produkt. To jest **projekt, nie wdrożenie**:
żaden plik działającej aplikacji (`ledger/`, `journal/`, `shared/`, `backend/`, `infra/`) nie został zmieniony.

## Jak obejrzeć

Otwórz w przeglądarce **[`prototype/index.html`](prototype/index.html)** (działa z dysku, bez serwera; fonty są w repo).

- Na górze: kierunek (Papier · Orbita · Paczka), motyw (jasny · ciemny), widok:
  *Telefon* (ramka iPhone’a + opis kierunku), *Wszystkie ekrany*, *Obok siebie* (ten sam ekran w trzech
  kierunkach), *Desktop*.
- Skróty: ← → ekran, 1 2 3 kierunek, T motyw.
- Prototyp jest klikalny: odhaczanie nawyków i zadań, „+” w Ekipie (klawiatura kwot działa, wydatek
  przelicza saldo), koło w Grach, motyw w *Ty*, „Odtwórz intro”.
- Pojedynczy ekran: `prototype/app.html?d=orbita&t=dark#ekipa`.

## Co tu jest

| Ścieżka | Zawartość |
|---|---|
| [`audit/README.md`](audit/README.md) | audyt obecnej wersji, zrzuty 390 × 844 w obu motywach w `audit/shots/` |
| [`system.md`](system.md) | wspólny system: nawigacja, scenariusze, tokeny, typografia, ikony, komponenty, ruch, intro |
| [`prototype/`](prototype/) | strona porównawcza i prototyp HTML/CSS/JS bez zależności, fonty self-hosted (OFL) |
| [`shots/`](shots/) | zrzuty każdego ekranu każdego kierunku w obu motywach (`<kierunek>/<ekran>-<motyw>.png`), desktop i strona porównawcza |
| [`brand/`](brand/) | ikony aplikacji dla trzech kierunków i znak jednobarwny (SVG) |
| [`tools/`](tools/) | skrypty zrzutów (Playwright) |

Ekrany w każdym kierunku: intro (dwie klatki: `intro-a`, `intro-b`), logowanie, Dzień, Ekipa, szybki
wydatek, gra (koło losowania), Ty/ustawienia, pusty Dzień, pusta Ekipa, ładowanie z paskiem offline,
Dzień na desktopie.

Odtworzenie zrzutów:

```bash
cd design && npm install
npm run shots:directions       # shots/<kierunek>/*
node tools/shoot-compare.mjs   # shots/compare-*
npm run shots:current          # audit/shots/* (najpierw npm run harness w katalogu głównym)
```

## Trzy kierunki w skrócie

**Papier — „Zeszyt, nie aplikacja.”** Ciepły papier, zero kart, linie jak w kalendarzu książkowym.
Newsreader (szeryf) na nagłówki i kwoty, Instrument Sans na treść. Jeden kolor akcji: atramentowy
granat; czerwień tylko dla długu. Ptaszek rysowany piórem, zakreślacz pod dzisiejszą datą, saldo
zapisane jak w księdze z podwójną linią. Najspokojniejszy i najbardziej własny; gry wymagają osobnego
pomysłu, żeby nie były zbyt poważne.

**Orbita — „Nocne niebo, jedna ciepła planeta.”** Ewolucja obecnej marki bez kasyna: granatowa noc,
bursztynowa planeta jako jedyny ciepły kolor, liliowy dla czasu. Bricolage Grotesque w normalnej
szerokości + JetBrains Mono dla kwot i godzin. Postęp dnia to orbita z księżycami-nawykami, saldo
ekipy to łuk z osobami i ich saldami. Pływający pasek z bursztynowym „+”. Ciemny motyw pierwszy.

**Paczka — „Każda część ma swój kolor.”** Najbardziej towarzyski: Dzień słoneczny, Ekipa miętowa,
Gry liliowe, Ty koralowe. Nagłówek to pełny blok koloru sekcji pod paskiem statusu z ogromnym,
rozciągniętym Archivo. Nawyki to duże kafle pod kciuk. Kolor zakładki mówi, gdzie jesteś. Najwięcej
energii, ale najłatwiej o „zabawkowość” i zmęczenie przy codziennym dzienniku.

## Rekomendacja: Orbita

1. **Jedyny kierunek, w którym wszystkie trzy części czują się u siebie.** Dziennik o 7 rano jest
   spokojny (ciemne tło, jeden ciepły akcent), a gry wieczorem wciąż mają klimat — bez diod i korony.
2. **Ciągłość marki.** Bursztyn, planeta i Bricolage już są w Orbicie; użytkownicy ekipy rozpoznają
   aplikację, a wyrzucamy dokładnie to, co audyt wskazał jako problem.
3. **Wizualizacje niosą informację.** Orbita dnia i łuk ekipy pokazują stan jednym spojrzeniem, a nie
   ozdabiają; to element, którego nie ma żaden szablon.
4. **Najtańsze wdrożenie.** Bricolage jest już zainstalowany, tokeny mapują się prawie 1:1 na obecne zmienne
   CSS ledgera.

Do rozważenia przy wyborze Orbity: z Papieru warto wziąć zasadę „zero kart w kartach” i spokojniejszy
jasny motyw (jasna Orbita jest poprawna, ale najmniej charakterystyczna z sześciu wariantów). Jeśli
właścicielowi bardziej zależy na zabawie ekipy niż na dzienniku — Paczka; jeśli odwrotnie — Papier.

## Plan etapu 2 (wdrożenie po wyborze kierunku)

Każdy krok to osobna gałąź i commit, zrzuty 390 × 844 w obu motywach przed oddaniem, `npm run check` zielony.

1. **Zamrożenie decyzji.** Właściciel wybiera kierunek i zgłasza uwagi do prototypu; poprawki
   w prototypie, zanim powstanie kod produkcyjny.
2. **Tokeny i fundament.** `shared/design/tokens.css` (nazwy z `system.md`), fonty z `@fontsource`,
   komponent `Icon` z własnym zestawem, znak jako komponent `Mark`. Jedna wartość motywu w `shared/brand.ts`.
3. **Jedna aplikacja.** Scalenie `ledger/` i `journal/` w jeden frontend z jednym routerem
   (Dzień / Ekipa / Gry / Ty; od grudnia 2026 Dzień / Ekipa / Ty, a gry w grupie), jedną sesją i jednym service workerem; `/dzien/*` przekierowuje na nowe
   trasy. Tailwind z dziennika wygaszany na rzecz zwykłego CSS na tokenach (jak w ledgerze).
   Backend i API bez zmian, `isolation.test.ts` zostaje.
4. **Powłoka.** Pasek zakładek / szyna desktopu, kontekstowy „+”, arkusz, toast, stany pustki,
   szkielety, pasek offline; nowe intro (≤ 1,3 s, raz na zimny start, wyłączalne, `reduced-motion`).
   Stare `Intro.tsx` (5 s) usunięte.
5. **Ekrany w kolejności użycia.** Dzień → Ekipa + szybki wydatek → Ty → Gry (każda gra przechodzi
   na tokeny; font LED, gradienty i „tablica dłużników” znikają).
6. **Harness.** Jeden harness z atrapą obu API, zrzuty mobilne i desktopowe w obu motywach; porównanie
   z `design/shots/` jako odniesieniem.
7. **Test na prawdziwym iPhonie** (Safari i PWA z ekranu początkowego): safe-area, przeskoki przy
   przewijaniu, arkusz nad klawiaturą, płynność koła. Emulacja tego nie złapie.
8. **Wdrożenie** dopiero po akceptacji właściciela — osobna decyzja, poza tym etapem.

Zmienia się też reguła w `AGENTS.md` o lustrzanych tokenach (`ledger/src/styles.css` ↔
`journal/src/styles/orbit.css`): po kroku 3 zostaje jeden plik tokenów.
