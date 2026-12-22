window.ORBIT_DIRECTIONS = {
  papier: {
    name: "Papier",
    motto: "Zeszyt, nie aplikacja.",
    summary:
      "Spokojny, redakcyjny kierunek. Treść leży prosto na ciepłym papierze, sekcje dzielą linie jak w kalendarzu książkowym, a jedyny kolor marki to atramentowy granat. Saldo ekipy wygląda jak zapis w księdze rachunkowej, nawyk odhacza się ptaszkiem rysowanym piórem.",
    assumptions: [
      "Zero kart: hierarchię robią typografia, linie i światło, nie pudełka.",
      "Szeryf na nagłówki i kwoty, czysty grotesk na treść i liczby.",
      "Jeden kolor akcji (atrament), czerwień tylko dla długu i zaległości.",
      "Zakreślacz jako jedyny ozdobnik: dzisiejsza data, dzisiejszy dzień tygodnia.",
    ],
    fonts: [
      { family: "Newsreader", role: "nagłówki, kwoty, kursywa sekcji", sample: "Wtorek, 22 grudnia" },
      { family: "Instrument Sans", role: "interfejs, listy, liczby tabelaryczne", sample: "Oddaj Eli 710,08 zł" },
    ],
    palette: {
      light: [["#f4f0e7", "papier"], ["#1f1c17", "tusz"], ["#2b45b8", "atrament"], ["#b4402a", "dług"], ["#2b7448", "plus"], ["#f3d66e", "zakreślacz"]],
      dark: [["#1b1915", "noc"], ["#efe8da", "kość"], ["#a2b3ff", "atrament"], ["#ef9a7f", "dług"], ["#8bcaa0", "plus"], ["#6c5a1f", "zakreślacz"]],
    },
    icon: { bg: "#f4f0e7", planet: "#2b45b8", ring: "#1f1c17", moon: "#b4402a" },
    why:
      "Dziennik jest prywatny i codzienny, więc nie powinien krzyczeć. Papier daje najwięcej spokoju i najlepszą czytelność długich list. Ekipa zyskuje powagę: kwoty jak w księdze, bez neonów i korony dla dłużnika.",
    plus: ["Najbardziej rozpoznawalny i najmniej „aplikacyjny”.", "Świetny w jasnym motywie i przy długich listach.", "Najtańszy w utrzymaniu: mało stanów, mało cieni."],
    minus: ["Gry tracą część zabawy; trzeba je projektować osobno.", "Szeryf w interfejsie wymaga dyscypliny w rozmiarach.", "Ciemny motyw jest dobry, ale nie tak naturalny jak jasny."],
  },
  orbita: {
    name: "Orbita",
    motto: "Nocne niebo, jedna ciepła planeta.",
    summary:
      "Rozwinięcie obecnej marki bez kasyna. Ciemny granat jako tło, bursztynowa planeta jako jedyny ciepły kolor, liliowy dla czasu i kalendarza. Postęp dnia to orbita z księżycami-nawykami, saldo ekipy to łuk z osobami wokół ciebie. Liczby w kroju monospace, równo jak na przyrządzie.",
    assumptions: [
      "Ciemny motyw jako pierwszy, jasny jako pełnoprawny „dzień”.",
      "Grupowane listy na jednej warstwie powierzchni, bez kart w kartach.",
      "Motyw orbity tylko tam, gdzie niesie informację: postęp dnia, kto komu wisi, intro.",
      "Pływający dolny pasek z bursztynowym „+” — jedno miejsce na szybkie dodanie.",
    ],
    fonts: [
      { family: "Bricolage Grotesque", role: "nagłówki i interfejs, normalna szerokość", sample: "Daily z zespołem" },
      { family: "JetBrains Mono", role: "kwoty, godziny, serie", sample: "710,08 zł · 9:15" },
    ],
    palette: {
      dark: [["#0b0d13", "niebo"], ["#141823", "powierzchnia"], ["#eef0f5", "tekst"], ["#ffb547", "planeta"], ["#a99bff", "czas"], ["#ff8170", "dług"]],
      light: [["#eef0f4", "dzień"], ["#ffffff", "powierzchnia"], ["#0f1320", "tekst"], ["#ffb547", "planeta"], ["#6a56e0", "czas"], ["#d2452f", "dług"]],
    },
    icon: { bg: "#0b0d13", planet: "#ffb547", ring: "#eef0f5", moon: "#a99bff" },
    why:
      "Zachowuje to, co w Orbicie już działa (bursztyn, planeta, Bricolage), i wyrzuca to, co nie pasuje (diody LED, korona, gradienty). Najłatwiej zmieścić tu wszystko naraz: spokojny dziennik, saldo i gry, które w ciemnym motywie wciąż mają klimat.",
    plus: ["Najmniejszy skok dla obecnych użytkowników.", "Gry i dziennik czują się u siebie w jednym wyglądzie.", "Wizualizacje (orbita dnia, łuk ekipy) są czytelne i własne."],
    minus: ["Jasny motyw jest poprawny, ale mniej charakterystyczny.", "Ciemne UI łatwo zepsuć zbyt wieloma odcieniami — trzeba trzymać tokeny.", "Monospace przy długich kwotach zajmuje więcej miejsca."],
  },
  paczka: {
    name: "Paczka",
    motto: "Każda część ma swój kolor.",
    summary:
      "Najbardziej towarzyski kierunek. Każda zakładka ma swój kolor: Dzień słoneczny, Ekipa miętowa, Gry liliowe, Ty koralowe. Nagłówek ekranu to pełny blok koloru z ogromnym, rozciągniętym krojem. Nawyki to duże kafle do odhaczania kciukiem.",
    assumptions: [
      "Kolor zakładki = orientacja: zawsze wiesz, gdzie jesteś.",
      "Jeden krój (Archivo) w trzech szerokościach zamiast kilku krojów.",
      "Płaskie bloki koloru, zero cieni i gradientów; czarny jako kolor akcji.",
      "Duże cele dotyku: kafle nawyków, klawiatura kwot, przyciski 48 px.",
    ],
    fonts: [
      { family: "Archivo", role: "rozciągnięty 125% na nagłówki i kwoty", sample: "Wtorek", stretch: "125%", weight: 850 },
      { family: "Archivo", role: "normalna szerokość na interfejs", sample: "6 rzeczy do odhaczenia" },
    ],
    palette: {
      light: [["#faf9f6", "tło"], ["#151515", "tusz"], ["#ffd53d", "dzień"], ["#8fe3b8", "ekipa"], ["#c3b2ff", "gry"], ["#ffaa8a", "ty"]],
      dark: [["#121212", "tło"], ["#f5f3ed", "tekst"], ["#f2c935", "dzień"], ["#7dd3a8", "ekipa"], ["#b09cf5", "gry"], ["#f59a78", "ty"]],
    },
    icon: { bg: "#ffd53d", planet: "#ffffff", ring: "#151515", moon: "#ffaa8a" },
    why:
      "Orbit to aplikacja dla ekipy znajomych, a nie narzędzie do pracy. Paczka mówi to od pierwszego ekranu, a kolory zakładek naprawiają największy problem obecnej wersji: nikt nie wie, w której części aplikacji jest.",
    plus: ["Najwięcej energii i radości, dobra pod gry i wyjazdy.", "Nawigacja kolorem jest natychmiast czytelna.", "Najlepsze cele dotyku przy odhaczaniu rano."],
    minus: ["Najgłośniejszy: przy codziennym dzienniku może męczyć.", "Cztery kolory to cztery razy więcej kontroli kontrastu.", "Najłatwiej o „zabawkowy” wygląd, jeśli zabraknie dyscypliny."],
  },
};
