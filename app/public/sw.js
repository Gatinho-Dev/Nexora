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

// O servidor envia somente o destino. A prévia na tela bloqueada é privada.
self.addEventListener("push", event => {
  if (!event.data) return;
  const alert = event.data.json();
  event.waitUntil((async () => {
    if (alert.kind === "close") {
      for (const item of await self.registration.getNotifications({ tag: alert.tag })) item.close();
      return;
    }
    const call = alert.kind === "ring";
    if (call) {
      if (Date.now() >= alert.deadline) return;
      const input = encodeURIComponent(JSON.stringify({ json: { conversationId: alert.conversationId } }));
      const response = await fetch("/api/trpc/notification.ringing?input=" + input, { credentials: "same-origin", cache: "no-store" });
      if (!response.ok || (await response.json()).result?.data?.json?.callId !== alert.callId) return;
    }
    const windows = await self.clients.matchAll({ type: "window" });
    if (windows.some(client => client.focused && client.visibilityState === "visible" && new URL(client.url).pathname.startsWith("/channels/"))) return;
    await self.registration.showNotification(call ? "Chamada no Nexora" : "Nova notificação no Nexora", {
      body: call ? "Chamada recebida" : "Toque para abrir.",
      icon: "/icons/icon-192.png", tag: alert.tag, data: alert,
      requireInteraction: call, timestamp: Date.now(),
      ...(call ? { actions: [{ action: "answer", title: "Atender" }, { action: "decline", title: "Recusar" }] } : {}),
    });
  })());
});

self.addEventListener("notificationclick", event => {
  const alert = event.notification.data;
  if (!alert || typeof alert.path !== "string") return;
  event.notification.close();
  event.waitUntil((async () => {
    const url = new URL(alert.path, self.location.origin);
    if (url.origin !== self.location.origin || !url.pathname.startsWith("/channels/")) return;
    if (alert.kind === "ring") {
      if (Date.now() >= alert.deadline) return;
      if (event.action === "decline") {
        await fetch("/api/trpc/notification.decline", { method: "POST", credentials: "same-origin",
          headers: { "Content-Type": "application/json" }, body: JSON.stringify({
            json: { conversationId: alert.conversationId, callId: alert.callId }
          }) });
        return;
      }
      url.searchParams.set("incoming", alert.callId);
      if (event.action === "answer") {
        const cache = await caches.open("android-call-action");
        await cache.put("/pending-answer", new Response(JSON.stringify({ callId: alert.callId, deadline: alert.deadline })));
      }
    }
    await self.clients.openWindow(url.href);
  })());
});
