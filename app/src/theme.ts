import { STORAGE } from "./brand";

export type ThemeChoice = "auto" | "light" | "dark";

const KEY = STORAGE.theme;

export function storedTheme(): ThemeChoice {
  const value = localStorage.getItem(KEY);
  return value === "light" || value === "dark" ? value : "auto";
}

/** „auto” zostawia decyzję systemowi (prefers-color-scheme), reszta wymusza motyw atrybutem na <html>. */
export function applyTheme(choice: ThemeChoice): void {
  if (choice === "auto") {
    localStorage.removeItem(KEY);
    delete document.documentElement.dataset.theme;
  } else {
    localStorage.setItem(KEY, choice);
    document.documentElement.dataset.theme = choice;
  }
}
