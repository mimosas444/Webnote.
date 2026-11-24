// ═══════════════════════════════════════════════════════════════════
//  WEBNOTE — Service Worker v3
//  • Reçoit les notifications PUSH (Firebase Cloud Messaging) même quand
//    le site est fermé et que le navigateur n'est pas ouvert.
//  • Affiche les notifications locales (showNotification) — requis sur mobile.
// ═══════════════════════════════════════════════════════════════════
const ICON = "https://i.postimg.cc/K8pBvfp5/file-000000007e8481f7b4efe1e8e7ba5484.png";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

// ── PUSH : appelé par le navigateur à l'arrivée d'un message FCM ──
self.addEventListener("push", (event) => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; }
  catch (e) { payload = { data: { body: event.data ? event.data.text() : "" } }; }

  const d = payload.data || {};
  const n = payload.notification || {};
  const title = d.title || n.title || "Webnote";
  const options = {
    body: d.body || n.body || "",
    icon: d.icon || ICON,
    badge: ICON,
    tag: d.tag || undefined,           // même tag = remplace au lieu d'empiler
    renotify: !!d.tag,
    vibrate: [120, 60, 120],
    timestamp: Date.now(),
    data: { url: d.url || "/inbox" }
  };
  // userVisibleOnly : on doit TOUJOURS afficher quelque chose quand un push arrive
  event.waitUntil(self.registration.showNotification(title, options));
});

// ── Clic : ramène l'onglet existant au premier plan ou ouvre la bonne page ──
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || "/inbox", self.location.origin).href;
  event.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of list) {
      if (new URL(client.url).origin === self.location.origin && "focus" in client) {
        await client.focus();
        if ("navigate" in client && client.url !== target) { try { await client.navigate(target); } catch (e) {} }
        return;
      }
    }
    if (self.clients.openWindow) await self.clients.openWindow(target);
  })());
});
