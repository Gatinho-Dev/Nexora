/* Só os arquivos gerados pelo Vite entram neste cache. */
const CACHE_PREFIX = "nexora-static-";
const CACHE = CACHE_PREFIX + "v3";

self.addEventListener("install", event => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE)
        .map(key => caches.delete(key)))
    )
  );
});

function offlinePage() {
  return new Response(`<!doctype html><html lang="pt-BR"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Nexora · Sem conexão</title>
    <style>
      html{color-scheme:dark;font:1rem/1.5 system-ui;background:#171921;color:#f2f3f5}
      body{min-height:100dvh;display:grid;place-items:center;margin:0}main{padding:24px}
      h1{line-height:1.15}a{color:#a9b4ff}
    </style><main><h1>Você está sem conexão</h1>
    <p>Reconecte-se para abrir o Nexora.</p><a href="">Tentar novamente</a></main></html>`,
    { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}

self.addEventListener("fetch", event => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin ||
      url.pathname.startsWith("/api/") || url.pathname.startsWith("/ws")) return;

  if (req.mode === "navigate") {
    event.respondWith(fetch(req).catch(offlinePage));
    return;
  }

  if (!url.pathname.startsWith("/assets/")) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req);
    if (hit) return hit;
    const response = await fetch(req);
    if (response.ok && response.status === 200 && !response.redirected) {
      event.waitUntil(cache.put(req, response.clone()).catch(() => {}));
    }
    return response;
  })());
});
