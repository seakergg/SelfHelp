const CACHE_NAME = "selfhelp-shell-v1";
const CORE = ["./", "./index.html", "./manifest.webmanifest", "./assets/selfhelp-icon.svg"];

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.allSettled(CORE.map(async path => {
      const response = await fetch(path, { cache: "reload" });
      if (response.ok) await cache.put(path, response);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith("selfhelp-shell-") && key !== CACHE_NAME).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("message", event => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("push", event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; }
  catch (_) { data = { body: event.data?.text() || "" }; }
  const title = typeof data.title === "string" ? data.title : "SelfHelp · Emlékeztető";
  const body = typeof data.body === "string" ? data.body : "Itt az ideje egy apró lépésnek.";
  const target = typeof data.url === "string" ? data.url : "./";
  event.waitUntil(self.registration.showNotification(title, {
    body,
    icon: "./assets/selfhelp-icon.svg",
    badge: "./assets/selfhelp-icon.svg",
    tag: typeof data.tag === "string" ? data.tag : "selfhelp-reminder",
    renotify: false,
    data: { url: target }
  }));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  let target;
  try { target = new URL(event.notification.data?.url || "./", self.registration.scope); }
  catch (_) { target = new URL("./", self.registration.scope); }
  const scope = new URL(self.registration.scope);
  if (target.origin !== scope.origin || !target.pathname.startsWith(scope.pathname)) target = scope;
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async clients => {
    for (const client of clients) {
      if (new URL(client.url).origin === target.origin && new URL(client.url).pathname.startsWith(scope.pathname)) {
        await client.navigate(target.href);
        return client.focus();
      }
    }
    return self.clients.openWindow(target.href);
  }));
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).then(async response => {
      if (response.ok) {
        const cache = await caches.open(CACHE_NAME);
        await cache.put("./index.html", response.clone());
      }
      return response;
    }).catch(async () => (await caches.match(request)) || (await caches.match("./index.html")) || Response.error()));
    return;
  }
  if (!["style", "script", "image", "font"].includes(request.destination)) return;
  event.respondWith((async () => {
    const cached = await caches.match(request);
    if (cached) return cached;
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(CACHE_NAME);
      await cache.put(request, response.clone());
    }
    return response;
  })());
});
