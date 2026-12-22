import { useEffect, useState } from "react";
import { canonicalUrl, parseHash, type Route } from "@/routes";
import { lastGroup } from "@/seen";

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));
  useEffect(() => {
    const onHash = () => {
      const target = canonicalUrl(window.location.pathname, window.location.search, window.location.hash, lastGroup());
      if (target) window.history.replaceState(null, "", target);
      setRoute(parseHash(window.location.hash));
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  return route;
}

export const go = (hash: string) => {
  if (window.location.hash === hash) return;
  window.location.hash = hash;
};
