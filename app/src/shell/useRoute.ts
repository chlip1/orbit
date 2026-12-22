import { useEffect, useLayoutEffect, useState } from "react";
import { canonicalUrl, parseHash, type Route } from "@/routes";
import { lastGroup } from "@/seen";

const positions = new Map<string, number>();
let travelled = false;

const isNote = (route: Route) => route.tab === "day" && (route.view === "note" || route.view === "new-note");

export function useRoute(): Route {
  const [{ route, top }, setPlace] = useState(() => ({ route: parseHash(window.location.hash), top: 0 }));
  useEffect(() => {
    let hash = window.location.hash;
    window.history.scrollRestoration = "manual";
    const onScroll = () => {
      if (window.location.hash === hash) positions.set(hash, window.scrollY);
    };
    const onHash = () => {
      const target = canonicalUrl(window.location.pathname, window.location.search, window.location.hash, lastGroup());
      if (target) window.history.replaceState(null, "", target);
      const fromNote = isNote(parseHash(hash));
      hash = window.location.hash;
      travelled = true;
      setPlace({ route: parseHash(hash), top: fromNote ? (positions.get(hash) ?? 0) : 0 });
    };
    window.addEventListener("hashchange", onHash);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);
  useLayoutEffect(() => {
    window.scrollTo(0, top);
  }, [route, top]);
  return route;
}

export const go = (hash: string) => {
  if (window.location.hash === hash) return;
  window.location.hash = hash;
};

export const goBack = (fallback: string) => {
  if (travelled) window.history.back();
  else go(fallback);
};
