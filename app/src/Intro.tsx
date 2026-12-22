import { useEffect, useState } from "react";
import { BRAND, STORAGE } from "./brand";
import { Mark } from "./design/Mark";

export const INTRO_MS = 1300;
export const INTRO_REDUCED_MS = 250;

let shown = false;

export function introEnabled(): boolean {
  try {
    return localStorage.getItem(STORAGE.intro) !== "off";
  } catch {
    return true;
  }
}

export function setIntroEnabled(on: boolean): void {
  try {
    if (on) localStorage.removeItem(STORAGE.intro);
    else localStorage.setItem(STORAGE.intro, "off");
  } catch {
    return;
  }
}

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Intro raz na zimny start (nowe załadowanie strony, nie powrót z tła): planeta, pierścień, księżyc i słowo.
 * Aplikacja renderuje się od razu pod spodem; dotknięcie kończy intro natychmiast.
 */
export function Intro({ force = false, onDone }: { force?: boolean; onDone?: () => void }) {
  const [visible, setVisible] = useState(() => force || (!shown && introEnabled()));

  useEffect(() => {
    if (!visible) return;
    shown = true;
    const timer = window.setTimeout(() => {
      setVisible(false);
      onDone?.();
    }, reducedMotion() ? INTRO_REDUCED_MS : INTRO_MS);
    return () => window.clearTimeout(timer);
  }, [visible, onDone]);

  if (!visible) return null;
  const skip = () => {
    setVisible(false);
    onDone?.();
  };
  return (
    <div className="intro" onPointerDown={skip} aria-hidden="true">
      <div className="intro-stage">
        <Mark variant="intro" size={72} />
        <span className="intro-word">{BRAND.name}</span>
      </div>
    </div>
  );
}
