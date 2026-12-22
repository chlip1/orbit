# Dzień — przeprojektowanie (grudzień 2026)

Zgłoszenie właściciela: zakładka Dzień (dawny Odhacz) jest „mega nieintuicyjna”: za dużo wyborów, miejsc i pojęć.
Zasada nowego Dnia: **codzienne użycie bez wyborów, co najwyżej jedno dotknięcie na rzecz.** Funkcje, dane, kontrakt
API i prywatność dziennika bez zmian.

Zrzuty 390 × 844 w obu motywach: przed w [`shots/day/przed/`](shots/day/przed/), po w [`shots/day/po/`](shots/day/po/)
(`npm run shots dzien` odtwarza je w `shots/app/`).

## 1. Audyt starego Dnia

Pierwszy ekran ([`przed/dzien-light.png`](shots/day/przed/dzien-light.png)) kazał wybierać, zanim cokolwiek się
zrobiło:

| Decyzja na pierwszym ekranie | Ile opcji |
|---|---|
| segment *Dziś · Plan · Notatki* | 3 |
| pasek tygodnia (który dzień) | 7 |
| szukaj, avatar | 2 |
| linki sekcji: *Kalendarz*, *Zarządzaj*, *Wszystkie*, *Dodaj cel* | 4 |
| „+”: arkusz z rodzajem (*Zadanie · Nawyk · Notatka · Wydarzenie · Cel*), potem *Kiedy* (4) i *Powtarzaj* (4) | 5 + 8 |
| w *Plan*: *Lista · Tydzień · Miesiąc* | 3 |
| w *Notatki*: *Dziś · Wszystkie* | 2 |

Pojęcia, które użytkownik musiał rozróżniać: plan dnia, plan, kalendarz, zadania, backlog, lista, tydzień, miesiąc,
cele, notatki, wpisy. Plan dnia (wydarzenia) i zadania były w dwóch sekcjach, które dzieliły nawyki; zadania
„na dziś” i wydarzenia „na dziś” trzeba było składać w głowie.

## 2. Sprawdzone wzorce (wnioski)

- **Structured**: jedna oś dnia; rzeczy z godziną na osi, bez godziny w skrzynce obok. Użytkownicy cenią „wszystko
  po kolei na jednym ekranie” i narzekają na brak szybkiego przenoszenia. Wniosek: jedna lista dnia, zadania bez
  godziny pod wydarzeniami, przeniesienie „na jutro” jednym dotknięciem.
  ([App Store](https://apps.apple.com/app/structured-daily-planner/id1499198946))
- **Things 3**: *Today* to jedna lista na dziś (z *This Evening*), data wpisywana językiem naturalnym w polu
  „When”. Wniosek: dziś = jedna lista, data słowami, bez osobnych pól daty. Przeterminowane wracają na dziś,
  ale bez czerwieni. ([Cultured Code](https://culturedcode.com/things/support/articles/2803579/))
- **Fantastical**: zdanie „coffee w/ Shawn tomorrow 7am” staje się wydarzeniem, a podgląd pokazuje, co parser
  zrozumiał. Znana wada: liczby w tytule zmieniają godzinę. Wniosek: podgląd rozpoznania na żywo, rozpoznany
  fragment da się „oddać” do tytułu jednym dotknięciem, gołe liczby nie są godzinami bez kontekstu.
  ([The Sweet Setup](https://thesweetsetup.com/natural-language-guide-for-fantastical/))
- **Streaks**: nawyki jako duże kafle, jedno dotknięcie, seria jako drobny dopisek. Recenzje krytykują
  przytrzymanie jako sposób odhaczania. Wniosek: zwykłe dotknięcie całego kafla, seria cicha, bez procentów
  i wyrzutów. ([App Store](https://apps.apple.com/us/app/-/id963034692))
- **Apple Przypomnienia / Kalendarz**: nowe przypomnienie wpisuje się w miejscu listy; kalendarz miesiąca
  z listą pod spodem zamiast przełącznika widoków. Wniosek: jedno pole w miejscu, miesiąc + lista tygodnia
  w jednym widoku.
- **Sunsama**: rytuał „zaplanuj dzień” i cele tygodnia ponad listą dni. Wniosek: cele tygodnia zostają, ale jako
  cichy blok pod dniem, widoczny tylko, gdy jakiś cel jest.

## 3. Nowy układ

Jeden ekran **Dziś** (`#/dzien`), od góry:

1. **Data** (`wtorek, 22 grudnia ⌄`) — jedyne wejście do kalendarza. Przesunięcie nagłówka w bok zmienia dzień,
   ← / → / `t` na klawiaturze też. Poza dziś obok daty pojawia się „Dziś”.
2. **Stan dnia**: *Dziś / Jutro / Wczoraj / dzień tygodnia*, jedno zdanie („Przed tobą 3 nawyki i 3 zadania”)
   i orbita nawyków (tylko dziś i wstecz).
3. **Co dodać?** — jedno pole na wszystko (§4).
4. **Teraz / Dalej** (tylko dziś): trwające wydarzenie („Teraz · do 12:30”), najbliższe („Dalej · za 1 h 33 min”),
   a gdy w kalendarzu już nic, pierwsze zadanie z polem do odhaczenia.
5. **Nawyki** jako kafle: dotknięcie całego kafla odhacza; seria (płomień i liczba) tylko od 2 dni; seria nie
   gaśnie, póki dzień trwa. Dni przyszłe nie mają kafli ani orbity, bo nie ma czego odhaczać.
6. **Plan dnia** — jedna lista: wydarzenia na osi czasu z linią „teraz” (minione zwinięte do „Wcześniej …”, gdy jest
   ich więcej niż jedno), pod nimi „Bez godziny”: zadania (przeniesione z poprzednich dni pierwsze, z tagiem
   „z wczoraj”), zrobione zwinięte. Dotknięcie wydarzenia otwiera jego arkusz (powtarzanie, pomiń jeden dzień, usuń),
   dotknięcie zadania — edycję, „Na jutro”, „Do backlogu”, „Usuń”.
7. **Ten tydzień** — cele tygodnia, tylko gdy jakiś jest.
8. **Więcej** — Notatki, Wszystkie zadania (backlog, później, wiszące), Nawyki i historia, Szukaj.

Kalendarz (`#/dzien/plan`, z daty): miesiąc (bieżący tydzień podświetlony, przesunięcie zmienia miesiąc) i pod nim
cały tydzień wybranego dnia: każdy dzień z wydarzeniami, zadaniami i nawykami; nagłówek dnia otwiera ten dzień.
Na desktopie obok siatka godzin tygodnia (puste pole dodaje wydarzenie). Bez przełącznika Lista/Tydzień/Miesiąc.

Notatki (`#/dzien/notatki`, z „Więcej”): „Napisz wpis” (Markdown), szukanie od 4 wpisów, „Tego dnia w przeszłości”,
wpisy po dniach. Bez przełącznika Dziś/Wszystkie.

Treningi i statystyki są w *Ty* (bez zmian). „+” na pasku w Dniu otwiera to samo pole w arkuszu „Co dodać?”
z przykładami; domyślny rodzaj zależy od ekranu (Nawyki → nawyk, Notatki → notatka, Kalendarz → wydarzenie).

## 4. „Co dodać?” — rozpoznawanie

Parser: [`app/src/day/features/capture/parseCapture.ts`](../app/src/day/features/capture/parseCapture.ts), testy obok.

| Wpis | Wynik |
|---|---|
| `kupić mleko` | zadanie na oglądany dzień |
| `jutro 9 spotkanie z Elą` | wydarzenie, jutro 09:00–10:00 |
| `w piątek o 19 kino przez 2 h`, `od 18 do 20 urodziny`, `9-10:30 warsztaty` | wydarzenie z godziną i długością |
| `co czwartek 18:30 basen` | wydarzenie co tydzień w czwartki, od najbliższego czwartku |
| `codziennie medytacja`, `w dni robocze joga`, `w poniedziałki i czwartki siłownia` | nawyk z rytmem |
| `co tydzień raport`, `co miesiąc czynsz` | zadanie powtarzane |
| `kiedyś wymienić opony` | zadanie bez dnia (backlog) |
| `nawyk: …`, `notatka: …` / `myśl: …`, `cel: …`, `zadanie: …`, `wydarzenie: …` | rodzaj podany wprost |
| dwie linie tekstu | notatka |

Daty: dziś/dzisiaj, jutro, pojutrze, wczoraj, dni tygodnia (najbliższy, dziś włącznie), „w przyszły wtorek”,
„za 3 dni / za tydzień / za dwa tygodnie / za miesiąc”, „w przyszłym tygodniu”, „w weekend”, `24.12`, `3 stycznia`,
`31 gru`, `2027-02-14`; data bez roku, która już minęła, to przyszły rok. Działa też bez polskich znaków.
Godziny: „o 9”, `9:30`, `14.45`, zakresy, oraz gołe 5–23 tuż po dacie lub rytmie („jutro 9”). Liczby z jednostką
(„10 km”, „30 stron”, „2 mleka”) nigdy nie są godziną.

Podgląd pod polem pokazuje rodzaj, tytuł i rozpoznane części. Poprawka zawsze jednym dotknięciem: rozpoznana
data, godzina lub rytm ma „×” (wraca do tytułu jako zwykły tekst), a rząd „albo” zmienia rodzaj. Po dodaniu toast
mówi, co i na kiedy trafiło.

## 5. Liczba dotknięć

| Scenariusz | Przed | Po |
|---|---|---|
| Odhacz nawyk rano | 1 (drugi rząd kafli pod krawędzią ekranu) | **1**, wszystkie kafle na pierwszym ekranie |
| Dodaj zadanie na dziś | 2 + pisanie („+”, „Dodaj zadanie”) | **2** + pisanie (pole, Enter/„Dodaj”) |
| Zobacz, co dziś | 0, ale plan i zadania w dwóch sekcjach rozdzielonych nawykami | **0**: zdanie + Teraz/Dalej; cały dzień w jednej liście |
| Zapisz myśl | 3 + pisanie („+”, „Notatka”, „Zapisz wpis”) | **2** + pisanie („notatka: …”, „Dodaj”) |
| Dodaj spotkanie na jutro o 9 | 8–9 + pisanie („+”, „Wydarzenie”, data w systemowym wyborze 3, godzina 2, „Dodaj”) | **2** + pisanie („jutro 9 spotkanie z Elą”) |
| Zobacz cały tydzień | 2 („Plan”, „Tydzień”; siatka przewijana w bok) | **1** (data → tydzień pod miesiącem) |

Decyzje na pierwszym ekranie: przed ~18 (segment, 7 dni, 4 linki, szukaj, avatar, „+” z 5 rodzajami); po 3 nad
krawędzią ekranu (data, avatar, pole), „Więcej” dopiero po przewinięciu.

## 6. Ruch, dostępność, motywy

- Ruch spokojny: zmiana dnia to 4 px wjazdu i zanik nagłówka, podgląd rozpoznania zanika; bez konfetti, bez
  procentów na kaflach, „Spokojny dzień, nic nie czeka” zamiast wyrzutów. `prefers-reduced-motion` i harnessowe
  `still` wyłączają animacje globalnie.
- Cele ≥ 44 px (audyt `shots/app/audit.txt`: 0 małych celów, 0 przepełnień na wszystkich ekranach Dnia), pole
  ma 16 px tekstu (iOS nie powiększa), `aria-describedby` na podgląd, `aria-live` na odczyt, kafle to
  `role="checkbox"`, chipy rozpoznania mówią, co robi dotknięcie. Fokus: globalny `:focus-visible`, pole ma własną
  obwódkę akcentu.
- Kolory tylko z `tokens.css`, oba motywy sprawdzone na zrzutach; safe-area przez tokeny powłoki.

## 7. Czego nie sprawdzono bez prawdziwego iPhone'a

- Czy klawiatura iOS otwiera się od razu w arkuszu „Co dodać?” z „+” (autofocus w tym samym geście) i czy pole
  w treści nie chowa się pod klawiaturą przy podglądzie.
- Przesunięcie nagłówka (zmiana dnia) i miesiąca w Safari: konflikt z gestem „wstecz” od krawędzi, czułość 50 px.
- Pływający pasek zakładek nad podglądem rozpoznania przy otwartej klawiaturze, `enterKeyHint="done"`.
- Lagi przy odhaczaniu na starszym telefonie i wygląd w trybie PWA (safe-area u góry).
