// ═══════════════════════════════════════════════════════════════════
//  WEBNOTE — Service Worker v5
//  • Cache propre à l'app (coque + pages) → démarrage instantané + mode hors ligne
//  • Notifications PUSH (FCM) même app fermée, pastille (badge) sur l'icône
//  • Mise à jour contrôlée : l'app propose « Actualiser » quand une nouvelle version est prête
// ═══════════════════════════════════════════════════════════════════
const VERSION = "v5.0.0";
const SHELL_CACHE = `wn-shell-${VERSION}`;
const RUNTIME_CACHE = `wn-runtime-${VERSION}`;
const ICON = "/icons/icon-192.png";
const BADGE = "/icons/badge-96.png";

const PRECACHE = [
  "/", "/inbox", "/growth", "/dashboard", "/settings", "/offline.html",
  "/wn-app.js", "/wn-push.js", "/wn-theme.css", "/manifest.webmanifest",
  "/icons/icon-192.png", "/icons/icon-512.png", "/icons/badge-96.png", "/icons/favicon-32.png", "/icons/apple-touch-icon.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    // addAll échouerait entièrement si une page manque : on les ajoute une par une.
    await Promise.all(PRECACHE.map((u) => cache.add(new Request(u, { cache: "reload" })).catch(() => {})));
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keep = new Set([SHELL_CACHE, RUNTIME_CACHE]);
    const names = await caches.keys();
    await Promise.all(names.filter((n) => n.startsWith("wn-") && !keep.has(n)).map((n) => caches.delete(n)));
    if (self.registration.navigationPreload) { try { await self.registration.navigationPreload.enable(); } catch (e) {} }
    await self.clients.claim();
  })());
});

self.addEventListener("message", (event) => {
  const d = event.data || {};
  if (d.type === "SKIP_WAITING") self.skipWaiting();
  if (d.type === "GET_VERSION" && event.ports[0]) event.ports[0].postMessage({ version: VERSION });
  if (d.type === "CLEAR_CACHES") event.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith("wn-")).map((n) => caches.delete(n)))));
  if (d.type === "SET_BADGE") setBadge(d.count);
});

// ── Stratégies de cache ──
const isFirebaseOrApi = (url) =>
  url.pathname.startsWith("/api/") ||
  /(^|\.)(googleapis|firebaseio|firebaseapp|googleusercontent)\.com$/.test(url.hostname) ||
  url.hostname === "firestore.googleapis.com";

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (isFirebaseOrApi(url) && url.hostname !== "fonts.googleapis.com") return; // jamais de cache pour les données

  // Pages : réseau d'abord (toujours à jour), cache si hors ligne
  if (req.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const pre = await event.preloadResponse;
        const res = pre || await fetch(req);
        if (res && res.ok && url.origin === self.location.origin) {
          const copy = res.clone();
          caches.open(RUNTIME_CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      } catch (e) {
        const cached = (await caches.match(req)) || (await caches.match(url.pathname, { ignoreSearch: true }));
        return cached || (await caches.match("/offline.html")) || new Response("Hors ligne", { status: 503 });
      }
    })());
    return;
  }

  // Ressources statiques (icônes, scripts de l'app, polices, SDK Firebase) : cache d'abord + mise à jour en arrière-plan
  const cdnOk = ["fonts.googleapis.com", "fonts.gstatic.com", "www.gstatic.com", "cdnjs.cloudflare.com", "i.postimg.cc"].includes(url.hostname);
  if (url.origin === self.location.origin || cdnOk) {
    event.respondWith((async () => {
      const cached = await caches.match(req);
      const network = fetch(req).then((res) => {
        if (res && (res.ok || res.type === "opaque")) { const copy = res.clone(); caches.open(RUNTIME_CACHE).then((c) => c.put(req, copy)).catch(() => {}); }
        return res;
      }).catch(() => cached);
      return cached || network;
    })());
  }
});

// ── Pastille sur l'icône de l'app (Android, bureau, iOS 16.4+ installée) ──
async function setBadge(n) {
  try {
    if (!("setAppBadge" in self.navigator)) return;
    n > 0 ? await self.navigator.setAppBadge(n) : await self.navigator.clearAppBadge();
  } catch (e) {}
}

// ── PUSH : reçu même app fermée (Web Push standard) ──
self.addEventListener("push", (event) => {
  let p = {};
  try { p = event.data ? event.data.json() : {}; }
  catch (e) { p = { body: event.data ? event.data.text() : "" }; }
  const d = p.data || p; // compatible ancien format
  const title = d.title || "Webnote";
  const options = {
    body: d.body || "",
    icon: ICON,
    badge: BADGE,
    tag: d.tag || undefined,
    renotify: !!d.tag,
    vibrate: [140, 70, 140],
    timestamp: Date.now(),
    data: { url: d.url || "/inbox" },
    actions: [{ action: "open", title: "Ouvrir" }]
  };
  event.waitUntil((async () => {
    // Si l'app est ouverte et visible : bannière dans l'app (plus propre qu'une notif système en double)
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const visible = wins.find((c) => c.visibilityState === "visible");
    if (visible) { wins.forEach((c) => c.postMessage({ type: "PUSH_IN_APP", payload: { title, body: options.body, url: options.data.url, tag: d.tag || "", kind: d.kind || "" } })); return; }
    await self.registration.showNotification(title, options);
    try { const list = await self.registration.getNotifications(); await setBadge(list.length); } catch (e) {}
  })());
});

// ── Clic : ramène l'app au premier plan ou l'ouvre sur la bonne page ──
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || "/inbox", self.location.origin).href;
  event.waitUntil((async () => {
    try { const list = await self.registration.getNotifications(); await setBadge(list.length); } catch (e) {}
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of wins) {
      if (new URL(client.url).origin === self.location.origin && "focus" in client) {
        await client.focus();
        if ("navigate" in client && client.url !== target) { try { await client.navigate(target); } catch (e) {} }
        return;
      }
    }
    if (self.clients.openWindow) await self.clients.openWindow(target);
  })());
});
