const HOLD_MS = 800;

export function summonKeyboard() {
  if (!window.matchMedia("(pointer: coarse)").matches) return;
  const holder = document.createElement("input");
  holder.setAttribute("aria-hidden", "true");
  holder.tabIndex = -1;
  holder.className = "keyboard-holder";
  document.body.append(holder);
  holder.focus({ preventScroll: true });
  window.setTimeout(() => holder.remove(), HOLD_MS);
}
