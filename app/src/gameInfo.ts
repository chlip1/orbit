import type { IconName } from "./design/Icon";
import type { GameName } from "./routes";

/** Gry grupy w kolejności na ekranie Gry. */
export const GAME_INFO: { game: GameName; name: string; icon: IconName; text: string }[] = [
  { game: "wheel", name: "Koło losowania", icon: "wheel", text: "Kto stawia, kto zmywa" },
  { game: "casino", name: "Ruletka", icon: "roulette", text: "Wspólny stół, wszystkie zakłady" },
  { game: "rocket", name: "Rakieta", icon: "rocket", text: "Wysiądź przed wybuchem" },
  { game: "blackjack", name: "Blackjack", icon: "cards", text: "Razem przeciw krupierowi" },
  { game: "race", name: "Wyścig ekipy", icon: "flag", text: "Obstaw, kto pierwszy na mecie" },
];
