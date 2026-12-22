const CACHE = "orbit-shell-v2";
const SHELL = "/index.html";
const PRECACHE = [SHELL, "/manifest.webmanifest", "/icon.svg", "/icon-180.png"];

self.addEventListener("install", event => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then(cache => cache.addAll(PRECACHE))
      .catch(() => undefined)
  );
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)))));
  self.clients.claim();
});

const isPrivate = url => url.pathname.startsWith("/v1") || url.pathname.startsWith("/media/");
const isDocument = request => request.mode === "navigate" || request.destination === "document";
const isImmutable = url => url.pathname.startsWith("/assets/");

const remember = (key, response) => {
  if (response.ok && response.type === "basic") {
    const copy = response.clone();
    caches.open(CACHE).then(cache => cache.put(key, copy));
  }
  return response;
};

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || isPrivate(url)) return;

  if (isDocument(request)) {
    event.respondWith(
      fetch(request)
        .then(response => remember(SHELL, response))
        .catch(() => caches.match(SHELL).then(cached => cached ?? Response.error()))
    );
    return;
  }

  if (isImmutable(url)) {
    event.respondWith(caches.match(request).then(cached => cached ?? fetch(request).then(response => remember(request, response))));
    return;
  }

  event.respondWith(
    fetch(request)
      .then(response => remember(request, response))
      .catch(() => caches.match(request).then(cached => cached ?? Response.error()))
  );
});
