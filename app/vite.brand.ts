import { BRAND, START_URL, STORAGE } from "./src/brand";

const MANIFEST = "manifest.webmanifest";

/** Dawny service worker dziennika (zakres /dzien/) wyrejestrowuje się przy najbliższej aktualizacji. */
const RETIRED_WORKER = `self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", event => {
  event.waitUntil(
    caches
      .keys()
      .then(keys => Promise.all(keys.filter(key => key.startsWith("orbit-day-")).map(key => caches.delete(key))))
      .then(() => self.registration.unregister())
      .then(() => self.clients.matchAll({ type: "window" }))
      .then(clients => clients.forEach(client => client.navigate(client.url)))
  );
});
`;

export function manifest(): string {
  return `${JSON.stringify(
    {
      name: BRAND.name,
      short_name: BRAND.name,
      description: BRAND.description,
      id: START_URL,
      start_url: START_URL,
      scope: "/",
      display: "standalone",
      orientation: "portrait",
      background_color: BRAND.background,
      theme_color: BRAND.background,
      lang: "pl",
      icons: [
        { src: "/icon-180.png", sizes: "180x180", type: "image/png" },
        { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
        { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      ],
    },
    null,
    2,
  )}\n`;
}

type Middleware = (
  request: { url?: string },
  response: { setHeader: (name: string, value: string) => void; end: (body: string) => void },
  next: () => void,
) => void;

type Bundle = Record<string, { type: string; fileName: string; source?: string | Uint8Array }>;

/**
 * Nazwa i klucze w index.html, manifest PWA i kopia index.html pod /dzien/, żeby stare adresy dziennika
 * (CloudFront podaje /dzien/index.html dla /dzien/*) otwierały tę samą aplikację, która przekieruje je na nowe trasy.
 */
export function brand(options: { manifest: boolean }) {
  return {
    name: "orbit-brand",
    enforce: "post" as const,
    transformIndexHtml: {
      order: "pre" as const,
      handler: (html: string) =>
        html
          .replaceAll("%BRAND_NAME%", BRAND.name)
          .replaceAll("%BRAND_DESCRIPTION%", BRAND.description)
          .replaceAll("%BRAND_BACKGROUND%", BRAND.background)
          .replaceAll("%BRAND_BACKGROUND_LIGHT%", BRAND.backgroundLight)
          .replaceAll("%THEME_KEY%", STORAGE.theme),
    },
    configureServer(server: { middlewares: { use: (middleware: Middleware) => void } }) {
      if (!options.manifest) return;
      server.middlewares.use((request, response, next) => {
        if (request.url !== `/${MANIFEST}`) return next();
        response.setHeader("content-type", "application/manifest+json");
        response.end(manifest());
      });
    },
    generateBundle(
      this: { emitFile: (file: { type: "asset"; fileName: string; source: string | Uint8Array }) => void },
      _options: unknown,
      bundle: Bundle,
    ) {
      if (!options.manifest) return;
      this.emitFile({ type: "asset", fileName: MANIFEST, source: manifest() });
      const index = bundle["index.html"];
      if (index?.source) this.emitFile({ type: "asset", fileName: "dzien/index.html", source: index.source });
      this.emitFile({ type: "asset", fileName: "dzien/sw.js", source: RETIRED_WORKER });
    },
  };
}
