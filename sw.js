// ═══════════════════════════════════════════════════════════════════
//  WEBNOTE — Service Worker v7
//  • App 100 % hors ligne : toutes les pages, scripts, bibliothèques et SDK Firebase sont stockés
//  • Notifications PUSH (Web Push) app fermée, groupées par type, heures calmes
//  • Rappels hors ligne : vérification périodique en arrière-plan (Periodic Background Sync)
//  • Pastille sur l'icône, mises à jour contrôlées
// ═══════════════════════════════════════════════════════════════════
const VERSION = "v9.0.0";
const SHELL = `wn-shell-${VERSION}`;
const RUNTIME = `wn-runtime-${VERSION}`;
const ICON = "/icons/icon-192.png", BADGE = "/icons/badge-96.png";
const FB = "https://www.gstatic.com/firebasejs/10.12.0/";

const PAGES = ["/", "/inbox", "/growth", "/dashboard", "/settings", "/discussions", "/offline.html"];
const LOCAL = ["/wn-app.js", "/wn-skel.js", "/wn-push.js", "/wn-db.js", "/wn-theme.css", "/manifest.webmanifest", "/stickers/packs.json", "/effects/index.json",
  "/icons/icon-192.png", "/icons/icon-512.png", "/icons/badge-96.png", "/icons/favicon-32.png", "/icons/apple-touch-icon.png"];
const CDN = [FB + "firebase-app.js", FB + "firebase-auth.js", FB + "firebase-firestore.js",
  "https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js"];
const FONTS_CSS = ["https://fonts.googleapis.com/css2?family=Outfit:wght@500;600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const c = await caches.open(SHELL);
    const add = (req) => c.add(req).catch(() => {});
    self.skipWaiting();
    await Promise.all([
      ...[...PAGES, ...LOCAL].map((u) => add(new Request(u, { cache: "reload" }))),
      ...CDN.map((u) => add(new Request(u, { mode: "cors" }))),
      ...FONTS_CSS.map((u) => add(new Request(u, { mode: "no-cors" })))
    ]);
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keep = new Set([SHELL, RUNTIME]);
    for (const n of await caches.keys()) if (n.startsWith("wn-") && !keep.has(n)) await caches.delete(n);
    if (self.registration.navigationPreload) { try { await self.registration.navigationPreload.enable(); } catch (e) {} }
    await self.clients.claim();
  })());
});

// ── IndexedDB minimale (rappels lisibles par le service worker) ──
function idb() { return new Promise((res, rej) => { const r = indexedDB.open("wn-sw", 1); r.onupgradeneeded = () => r.result.createObjectStore("kv"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
async function kvGet(k) { const db = await idb(); return new Promise((res) => { const q = db.transaction("kv").objectStore("kv").get(k); q.onsuccess = () => res(q.result); q.onerror = () => res(undefined); }); }
async function kvSet(k, v) { const db = await idb(); return new Promise((res) => { const t = db.transaction("kv", "readwrite"); t.objectStore("kv").put(v, k); t.oncomplete = () => res(); t.onerror = () => res(); }); }

self.addEventListener("message", (event) => {
  const d = event.data || {};
  if (d.type === "SKIP_WAITING") self.skipWaiting();
  if (d.type === "GET_VERSION" && event.ports[0]) event.ports[0].postMessage({ version: VERSION });
  if (d.type === "CLEAR_CACHES") event.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith("wn-")).map((n) => caches.delete(n)))));
  if (d.type === "SET_BADGE") setBadge(d.count);
  if (d.type === "STORE_REMINDERS") event.waitUntil(kvSet("reminders", d.cfg));
  if (d.type === "CACHE_STATS" && event.ports[0]) event.waitUntil(cacheStats().then((s) => event.ports[0].postMessage(s)));
});
async function cacheStats() {
  let n = 0; for (const name of await caches.keys()) if (name.startsWith("wn-")) n += (await (await caches.open(name)).keys()).length;
  return { entries: n, version: VERSION };
}

// ── Stratégies de cache ──
const IMMUTABLE_HOSTS = ["www.gstatic.com", "cdnjs.cloudflare.com", "cdn.jsdelivr.net", "fonts.gstatic.com"];
const isData = (u) => u.pathname.startsWith("/api/") || u.hostname === "firestore.googleapis.com" || /(firebaseio|firebaseapp|googleapis)\.com$/.test(u.hostname) && u.hostname !== "fonts.googleapis.com" && u.hostname !== "storage.googleapis.com";

self.addEventListener("fetch", (event) => {
  const req = event.request; if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (isData(url)) return;

  if (req.mode === "navigate") {
    event.respondWith((async () => {
      const alt = url.pathname.replace(/\.html$/, "") || "/";
      const cached = (await caches.match(req)) || (await caches.match(url.pathname, { ignoreSearch: true })) || (await caches.match(alt, { ignoreSearch: true }));
      // réseau en parallèle : met à jour la copie pour la prochaine ouverture
      const net = (async () => {
        try {
          const pre = await event.preloadResponse;
          const res = pre || await fetch(req);
          if (res && res.ok && url.origin === self.location.origin) { const cp = res.clone(); caches.open(RUNTIME).then((c) => c.put(req, cp)).catch(() => {}); }
          return res;
        } catch (e) { return null; }
      })();
      // réseau d'abord (2,5 s max) pour toujours afficher la dernière version ; le cache sert de secours hors ligne / réseau lent
      const res = await Promise.race([net, new Promise((r) => setTimeout(() => r(null), cached ? 2500 : 4500))]);
      if (res && res.ok) return res;
      return cached || res || (await caches.match("/offline.html")) || new Response("Hors ligne", { status: 503 });
    })());
    return;
  }

  // Bibliothèques versionnées + polices : cache d'abord (immuable)
  if (IMMUTABLE_HOSTS.includes(url.hostname)) {
    event.respondWith((async () => {
      const hit = await caches.match(req); if (hit) return hit;
      try { const res = await fetch(req); if (res && (res.ok || res.type === "opaque")) { const cp = res.clone(); caches.open(RUNTIME).then((c) => c.put(req, cp)).catch(() => {}); } return res; }
      catch (e) { return new Response("", { status: 504 }); }
    })());
    return;
  }
  // scripts, styles et listes (stickers, effets) : réseau d'abord, pour qu'une mise à jour s'applique partout dès le déploiement
  if (url.origin === self.location.origin && /\.(js|css|json|webmanifest)$/.test(url.pathname)) {
    event.respondWith((async () => {
      try {
        const res = await Promise.race([fetch(req), new Promise((_, rej) => setTimeout(() => rej(new Error("lent")), 3500))]);
        if (res && res.ok) { const cp = res.clone(); caches.open(RUNTIME).then((c) => c.put(req, cp)).catch(() => {}); return res; }
        return (await caches.match(req)) || res;
      } catch (e) { return (await caches.match(req)) || new Response("", { status: 504 }); }
    })());
    return;
  }
  // polices, images : cache + mise à jour en arrière-plan
  if (url.origin === self.location.origin || url.hostname === "fonts.googleapis.com" || url.hostname === "i.postimg.cc") {
    event.respondWith((async () => {
      const cached = await caches.match(req);
      const net = fetch(req).then((res) => { if (res && (res.ok || res.type === "opaque")) { const cp = res.clone(); caches.open(RUNTIME).then((c) => c.put(req, cp)).catch(() => {}); } return res; }).catch(() => cached);
      return cached || net;
    })());
  }
});

// ── Pastille sur l'icône ──
async function setBadge(n) { try { if (!("setAppBadge" in self.navigator)) return; n > 0 ? await self.navigator.setAppBadge(n) : await self.navigator.clearAppBadge(); } catch (e) {} }

// ── Affichage d'une notification selon son type ──
function buildOptions(d) {
  const kind = d.kind || "";
  const base = { body: d.body || "", icon: ICON, badge: BADGE, tag: d.tag || undefined, renotify: !!d.tag, timestamp: Date.now(), data: { url: d.url || "/inbox", kind }, silent: !!d.silent };
  if (!d.silent) base.vibrate = kind === "reminder" ? [220, 110, 220, 110, 220] : [140, 70, 140];
  if (kind === "reminder") { base.requireInteraction = true; base.actions = [{ action: "open", title: "Ouvrir" }]; }
  else if (kind === "message") base.actions = [{ action: "open", title: "Lire" }];
  else base.actions = [{ action: "open", title: "Ouvrir" }];
  return base;
}
async function show(d) {
  const title = d.title || "Webnote";
  await self.registration.showNotification(title, buildOptions(d));
  try { const list = await self.registration.getNotifications(); await setBadge(list.length); } catch (e) {}
}

// ── PUSH (app fermée) ──
self.addEventListener("push", (event) => {
  let p = {};
  try { p = event.data ? event.data.json() : {}; } catch (e) { p = { body: event.data ? event.data.text() : "" }; }
  const d = p.data || p;
  event.waitUntil((async () => { try {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const visible = wins.find((c) => c.visibilityState === "visible");
    if (visible && !d.silent) { wins.forEach((c) => c.postMessage({ type: "PUSH_IN_APP", payload: { title: d.title, body: d.body, url: d.url, tag: d.tag || "", kind: d.kind || "" } })); return; }
    await show(d);
  } catch (e) { try { await self.registration.showNotification((d && d.title) || "Webnote", { body: (d && d.body) || "Nouvelle notification", icon: ICON, badge: BADGE, data: { url: (d && d.url) || "/inbox" } }); } catch (e2) {} } })());
});

// ── RAPPELS HORS LIGNE : réveillé périodiquement par le navigateur (Chrome/Edge/Opera/Samsung, app installée) ──
function localParts(tz) {
  let f; try { f = new Intl.DateTimeFormat("en-CA", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short" }); }
  catch (e) { f = new Intl.DateTimeFormat("en-CA", { hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short" }); }
  const p = {}; f.formatToParts(new Date()).forEach((x) => { p[x.type] = x.value; });
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: +p.hour * 60 + +p.minute, weekday: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday) };
}
const inQuiet = (q, mins) => { if (!q || !q.on) return false; const [a, b] = [q.from, q.to].map((t) => { const m = /^(\d+):(\d+)$/.exec(t || ""); return m ? +m[1] * 60 + +m[2] : 0; }); return a <= b ? mins >= a && mins < b : mins >= a || mins < b; };
async function checkReminders() {
  const cfg = await kvGet("reminders"); if (!cfg || !Array.isArray(cfg.list) || !cfg.list.length) return;
  const fired = (await kvGet("fired")) || {}; const lp = localParts(cfg.tz || "America/Port-au-Prince"); let changed = false;
  for (const r of cfg.list) {
    if (!r || r.enabled === false || !r.id) continue;
    const m = /^(\d{1,2}):(\d{2})$/.exec(r.time || ""); if (!m) continue;
    const diff = lp.minutes - (+m[1] * 60 + +m[2]);
    if (diff < 0 || diff > 360) continue; // dû aujourd'hui, dans les 6 dernières heures
    if (r.date ? r.date !== lp.date : (r.days && r.days.length && !r.days.includes(lp.weekday))) continue;
    if (fired[r.id] === lp.date) continue;
    fired[r.id] = lp.date; changed = true;
    await show({ title: r.label, body: r.body || "", url: r.url || "/growth", tag: `wn-rem-${r.id}-${lp.date}`, kind: "reminder", silent: inQuiet(cfg.quiet, lp.minutes) });
  }
  if (changed) await kvSet("fired", fired);
}
self.addEventListener("periodicsync", (event) => { if (event.tag === "wn-reminders") event.waitUntil(checkReminders()); });
self.addEventListener("sync", (event) => { if (event.tag === "wn-reminders") event.waitUntil(checkReminders()); });

// ── Si le navigateur renouvelle l'abonnement, on se réabonne (la page ré-enregistre au prochain lancement) ──
self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil((async () => { try { const opts = (event.oldSubscription && event.oldSubscription.options) || null; if (opts) await self.registration.pushManager.subscribe(opts); const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true }); wins.forEach((c) => c.postMessage({ type: "PUSH_RESUBSCRIBED" })); } catch (e) {} })());
});

// ── Clic ──
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || "/inbox", self.location.origin).href;
  event.waitUntil((async () => {
    try { const list = await self.registration.getNotifications(); await setBadge(list.length); } catch (e) {}
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of wins) { if (new URL(c.url).origin === self.location.origin && "focus" in c) { await c.focus(); if ("navigate" in c && c.url !== target) { try { await c.navigate(target); } catch (e) {} } return; } }
    if (self.clients.openWindow) await self.clients.openWindow(target);
  })());
});
