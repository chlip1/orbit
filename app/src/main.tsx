import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./design/tokens.css";
import "./styles/base.css";
import "./styles/day.css";
import "./styles/crew.css";
import "./styles/games.css";
import { App } from "./App";
import { LEGACY_STORAGE } from "./brand";
import { canonicalUrl } from "./routes";
import { lastGroup } from "./seen";

const target = canonicalUrl(window.location.pathname, window.location.search, window.location.hash, lastGroup());
if (target) window.history.replaceState(null, "", target);

try {
  for (const key of LEGACY_STORAGE) localStorage.removeItem(key);
} catch {
  // tryb prywatny bez pamięci: stare klucze i tak nic nie zmieniają
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("/sw.js", { scope: "/" });
    void navigator.serviceWorker.getRegistrations().then(registrations =>
      registrations.filter(registration => new URL(registration.scope).pathname.startsWith("/dzien")).forEach(registration => void registration.unregister()),
    );
  });
}
