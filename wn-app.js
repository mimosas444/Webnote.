// ═══════════════════════════════════════════════════════════════════
//  WEBNOTE — wn-app.js  (cœur « vraie app »)
//  • Service worker + mises à jour propres
//  • Pop-up d'installation : Android/Chrome/Edge (natif), iPhone/iPad (guide Safari), in-app browsers
//  • Bannières façon notification (en haut de l'écran) + résumé à l'ouverture
//    (tâche du jour à faire / nouveaux messages anonymes)
//  • Pastille sur l'icône de l'app, état hors ligne, thème auto, mode plein écran iOS
//  Chargé par toutes les pages : <script type="module" src="/wn-app.js"></script>
// ═══════════════════════════════════════════════════════════════════
import { collection, query, where, orderBy, getDocs, doc, getDoc } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const html = document.documentElement;
const LS = {
  get(k, d = null) { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  del(k) { try { localStorage.removeItem(k); } catch (e) {} }
};
const SS = { get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} } };

/* ───────── Détection de l'environnement ───────── */
const ua = navigator.userAgent || "";
export const env = {
  ios: /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1),
  ipad: /iPad/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1),
  android: /Android/i.test(ua),
  firefox: /Firefox|FxiOS/i.test(ua),
  samsung: /SamsungBrowser/i.test(ua),
  safari: /^((?!chrome|android|crios|fxios|edgios|edg\/).)*safari/i.test(ua),
  inApp: /FBAN|FBAV|FB_IAB|Instagram|Line\/|MicroMessenger|Snapchat|TikTok|Twitter|; wv\)/i.test(ua)
};
export const isStandalone = () => {
  try { return matchMedia("(display-mode: standalone)").matches || matchMedia("(display-mode: fullscreen)").matches || navigator.standalone === true; } catch (e) { return false; }
};

/* ───────── Classes utilitaires sur <html> ───────── */
if (isStandalone()) html.classList.add("wn-standalone");
if (env.ios) html.classList.add("wn-ios");
if (LS.get("wn-reduce-motion") === "1") html.classList.add("wn-reduce");
const onReady = (fn) => (document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", fn) : fn());
onReady(() => { if (document.querySelector("#navbar,#nav")) html.classList.add("wn-fixednav"); });

/* ───────── Thème : synchro de la barre système + mode Auto ───────── */
const themeEls = () => [html, document.body].filter((el) => el && el.hasAttribute("data-theme"));
const currentTheme = () => { const el = themeEls()[0]; return el ? el.getAttribute("data-theme") : (LS.get("wn-theme") || "light"); };
function syncThemeColor() {
  const dark = currentTheme() === "dark";
  let m = document.querySelector('meta[name="theme-color"]');
  if (!m) { m = document.createElement("meta"); m.name = "theme-color"; document.head.appendChild(m); }
  m.content = dark ? "#0c0a1a" : "#eef1ff";
  const root = document.getElementById("wn-root"); if (root) root.setAttribute("data-wn-theme", dark ? "dark" : "light");
}
function applyAutoTheme() {
  if (LS.get("wn-theme-mode") !== "auto") return;
  const t = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  LS.set("wn-theme", t); themeEls().forEach((el) => el.setAttribute("data-theme", t));
}
export function setThemeMode(mode) { // "light" | "dark" | "auto"
  LS.set("wn-theme-mode", mode);
  if (mode === "auto") applyAutoTheme();
  else { LS.set("wn-theme", mode); themeEls().forEach((el) => el.setAttribute("data-theme", mode)); }
  syncThemeColor();
}
export const getThemeMode = () => LS.get("wn-theme-mode") || LS.get("wn-theme") || "light";
onReady(() => {
  applyAutoTheme(); syncThemeColor();
  const mo = new MutationObserver(syncThemeColor);
  [html, document.body].forEach((el) => el && mo.observe(el, { attributes: true, attributeFilter: ["data-theme"] }));
  try { matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { applyAutoTheme(); syncThemeColor(); }); } catch (e) {}
});

/* ───────── Styles de l'interface partagée ───────── */
const CSS = `
html.wn-reduce *,html.wn-reduce *::before,html.wn-reduce *::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important;scroll-behavior:auto!important}
html{-webkit-text-size-adjust:100%;text-size-adjust:100%}
body{overscroll-behavior-y:none}
@media (pointer:coarse){input,textarea,select{font-size:max(16px,1em)!important}}
button,a,[role=button],.nav-tab,.pill{touch-action:manipulation}
html.wn-standalone body{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
html.wn-standalone input,html.wn-standalone textarea,html.wn-standalone [contenteditable],html.wn-standalone .msg-text,html.wn-standalone .bbl{-webkit-user-select:text;user-select:text}
html.wn-standalone.wn-fixednav body{padding-top:env(safe-area-inset-top)}
html.wn-standalone #navbar,html.wn-standalone #nav{padding-top:env(safe-area-inset-top);height:calc(60px + env(safe-area-inset-top))!important}
html.wn-standalone .hdr{padding-top:env(safe-area-inset-top);height:calc(60px + env(safe-area-inset-top))}
@media (display-mode:standalone){html:not(.wn-standalone) body{overscroll-behavior-y:none}}
#wn-root{--wn-card:rgba(255,255,255,.95);--wn-sheet:#ffffff;--wn-bd:rgba(91,91,246,.16);--wn-tx:#14142b;--wn-tx2:#585878;--wn-acc:#5b5bf6;--wn-acc-lt:rgba(91,91,246,.12);--wn-shadow:0 18px 50px -18px rgba(50,40,140,.55);font-family:'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;-webkit-font-smoothing:antialiased}
#wn-root[data-wn-theme=dark]{--wn-card:rgba(24,20,48,.96);--wn-sheet:#16122e;--wn-bd:rgba(255,255,255,.1);--wn-tx:#f1f1fb;--wn-tx2:#a09dc8;--wn-acc:#8f9bff;--wn-acc-lt:rgba(143,155,255,.16);--wn-shadow:0 18px 50px -14px rgba(0,0,0,.7)}
:where(#wn-root,#wn-root *){box-sizing:border-box;margin:0;padding:0}
#wn-root svg{display:block;width:1em;height:1em;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round;flex-shrink:0}
#wn-banners{position:fixed;top:calc(env(safe-area-inset-top,0px) + 10px);left:0;right:0;z-index:2147483000;display:flex;flex-direction:column;align-items:center;gap:8px;padding:0 12px;pointer-events:none}
.wn-b{position:relative;overflow:hidden;pointer-events:auto;width:100%;max-width:440px;display:flex;gap:12px;align-items:flex-start;padding:13px 14px 14px;border-radius:22px;background:var(--wn-card);border:1px solid var(--wn-bd);box-shadow:var(--wn-shadow);-webkit-backdrop-filter:blur(24px) saturate(1.5);backdrop-filter:blur(24px) saturate(1.5);color:var(--wn-tx);transform:translateY(-140%);opacity:0;transition:transform .55s cubic-bezier(.22,1,.36,1),opacity .3s;cursor:pointer;touch-action:pan-x}
.wn-b.in{transform:none;opacity:1}
.wn-b.out{transform:translateY(-140%);opacity:0}
.wn-b-ico{width:40px;height:40px;border-radius:13px;display:grid;place-items:center;color:#fff;font-size:20px;background:linear-gradient(135deg,#4f7cff,#8b5cf6);box-shadow:0 8px 18px -8px #6d5af6;flex-shrink:0}
.wn-b.warn .wn-b-ico{background:linear-gradient(135deg,#f59e0b,#ef4444)}
.wn-b.ok .wn-b-ico{background:linear-gradient(135deg,#22c55e,#14b8a6)}
.wn-b-m{flex:1;min-width:0}
.wn-b-app{font-size:.62rem;font-weight:800;letter-spacing:.9px;text-transform:uppercase;color:var(--wn-acc);margin-bottom:2px}
.wn-b-t{font-size:.9rem;font-weight:800;line-height:1.25}
.wn-b-d{font-size:.8rem;color:var(--wn-tx2);margin-top:2px;line-height:1.4;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;word-break:break-word}
.wn-b-act{margin-top:9px;display:inline-flex;align-items:center;gap:6px;padding:7px 14px;border:none;border-radius:99px;background:var(--wn-acc-lt);color:var(--wn-acc);font:inherit;font-size:.76rem;font-weight:800;cursor:pointer}
.wn-b-x{width:26px;height:26px;border:none;border-radius:50%;background:transparent;color:var(--wn-tx2);display:grid;place-items:center;cursor:pointer;font-size:15px;flex-shrink:0}
.wn-b-bar{position:absolute;left:0;bottom:0;height:3px;width:100%;background:linear-gradient(90deg,#4f7cff,#8b5cf6);transform-origin:left;animation:wnbar linear forwards}
@keyframes wnbar{to{transform:scaleX(0)}}
.wn-ov{position:fixed;inset:0;z-index:2147483100;background:rgba(8,6,22,.55);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);display:flex;align-items:flex-end;justify-content:center;opacity:0;transition:opacity .3s}
.wn-ov.in{opacity:1}
.wn-sheet{position:relative;width:100%;max-width:460px;max-height:94dvh;overflow-y:auto;border-radius:30px 30px 0 0;padding:14px 22px calc(22px + env(safe-area-inset-bottom,0px));background:var(--wn-sheet);color:var(--wn-tx);border:1px solid var(--wn-bd);box-shadow:0 -24px 70px rgba(0,0,0,.35);transform:translateY(100%);transition:transform .55s cubic-bezier(.22,1,.36,1)}
.wn-ov.in .wn-sheet{transform:none}
@media(min-width:640px){.wn-ov{align-items:center}.wn-sheet{border-radius:30px;padding-top:26px}.wn-grab{display:none}}
.wn-grab{width:40px;height:4px;border-radius:99px;background:var(--wn-bd);margin:0 auto 16px}
.wn-app-ico{width:76px;height:76px;border-radius:22px;margin:4px auto 14px;display:block;box-shadow:0 18px 40px -14px #6d5af6}
.wn-h{text-align:center;font-size:1.25rem;font-weight:800;letter-spacing:-.3px;line-height:1.25}
.wn-sub{text-align:center;font-size:.86rem;color:var(--wn-tx2);margin:8px 0 18px;line-height:1.55}
.wn-feats{display:flex;flex-direction:column;gap:10px;margin-bottom:20px}
.wn-f{display:flex;align-items:center;gap:13px;padding:11px 13px;border-radius:15px;background:var(--wn-acc-lt)}
.wn-f i{width:34px;height:34px;border-radius:11px;background:var(--wn-sheet);color:var(--wn-acc);display:grid;place-items:center;font-size:17px;font-style:normal;flex-shrink:0}
.wn-f b{display:block;font-size:.84rem;font-weight:800}.wn-f span{display:block;font-size:.74rem;color:var(--wn-tx2);margin-top:1px}
.wn-steps{display:flex;flex-direction:column;gap:12px;margin-bottom:18px}
.wn-s{display:flex;align-items:center;gap:13px}
.wn-s .n{width:28px;height:28px;border-radius:50%;background:linear-gradient(135deg,#4f7cff,#8b5cf6);color:#fff;display:grid;place-items:center;font-size:.78rem;font-weight:800;flex-shrink:0}
.wn-s p{font-size:.86rem;line-height:1.45;font-weight:600}
.wn-s .k{display:inline-grid;place-items:center;width:28px;height:28px;border-radius:8px;background:var(--wn-acc-lt);color:var(--wn-acc);vertical-align:middle;margin:0 2px;font-size:16px}
.wn-pointer{text-align:center;color:var(--wn-acc);font-size:24px;animation:wnbob 1.2s ease-in-out infinite;margin:-4px 0 10px}
@keyframes wnbob{50%{transform:translateY(7px)}}
.wn-btn{width:100%;display:flex;align-items:center;justify-content:center;gap:9px;padding:15px 18px;border:none;border-radius:16px;font:inherit;font-size:.92rem;font-weight:800;cursor:pointer;color:#fff;background:linear-gradient(135deg,#4f7cff,#8b5cf6);box-shadow:0 14px 30px -14px #6d5af6;transition:transform .15s}
.wn-btn:active{transform:scale(.98)}
.wn-btn.ghost{background:transparent;color:var(--wn-tx2);box-shadow:none;font-weight:700;margin-top:6px}
.wn-never{display:block;margin:8px auto 0;border:none;background:none;color:var(--wn-tx2);font:inherit;font-size:.72rem;cursor:pointer;opacity:.8;text-decoration:underline;text-underline-offset:3px}
.wn-note{margin-top:12px;font-size:.72rem;color:var(--wn-tx2);text-align:center;line-height:1.5}
`;
function injectCSS() {
  if (document.getElementById("wn-app-style")) return;
  const st = document.createElement("style"); st.id = "wn-app-style"; st.textContent = CSS; document.head.appendChild(st);
}
injectCSS();

/* ───────── Icônes ───────── */
const IC = {
  bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
  msg: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M5 21h14"/>',
  share: '<path d="M12 3v13M8 7l4-4 4 4"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>',
  plus: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/>',
  zap: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
  wifioff: '<line x1="2" y1="2" x2="22" y2="22"/><path d="M8.5 16.4a5 5 0 0 1 7 0M2 8.8a15 15 0 0 1 4.2-2.6M10.7 5.1A15 15 0 0 1 22 8.8M5 12.9a10 10 0 0 1 5.2-2.7M19 12.9a10 10 0 0 0-2.4-1.9"/><path d="M12 20h.01"/>',
  expand: '<path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/>',
  refresh: '<path d="M21 12a9 9 0 0 1-15.5 6.2L3 16"/><path d="M3 12A9 9 0 0 1 18.5 5.8L21 8"/><path d="M21 3v5h-5M3 21v-5h5"/>',
  dots: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>'
};
export const svg = (n) => `<svg viewBox="0 0 24 24">${IC[n] || ""}</svg>`;

/* ───────── Racine + bannières ───────── */
function root() {
  let r = document.getElementById("wn-root");
  if (!r) {
    r = document.createElement("div"); r.id = "wn-root";
    r.setAttribute("data-wn-theme", currentTheme() === "dark" ? "dark" : "light");
    r.innerHTML = '<div id="wn-banners" aria-live="polite"></div>';
    document.body.appendChild(r);
  }
  return r;
}
const vibrate = (ms) => { try { if (LS.get("vibrate") !== "0" && navigator.vibrate) navigator.vibrate(ms); } catch (e) {} };

/** Bannière façon notification système. opts: {title, body, icon, tone, actionLabel, onAction, href, duration, id} */
export function banner(opts = {}) {
  const r = root(), host = r.querySelector("#wn-banners");
  if (opts.id) host.querySelectorAll(`[data-id="${opts.id}"]`).forEach((n) => n.remove());
  while (host.children.length >= 3) host.firstChild.remove();
  const el = document.createElement("div");
  el.className = "wn-b" + (opts.tone ? " " + opts.tone : ""); if (opts.id) el.dataset.id = opts.id;
  el.setAttribute("role", "status");
  const ico = document.createElement("div"); ico.className = "wn-b-ico"; ico.innerHTML = svg(opts.icon || "bell");
  const m = document.createElement("div"); m.className = "wn-b-m";
  const app = document.createElement("div"); app.className = "wn-b-app"; app.textContent = "Webnote";
  const t = document.createElement("div"); t.className = "wn-b-t"; t.textContent = opts.title || "";
  m.append(app, t);
  if (opts.body) { const d = document.createElement("div"); d.className = "wn-b-d"; d.textContent = opts.body; m.appendChild(d); }
  let actBtn = null;
  if (opts.actionLabel) { actBtn = document.createElement("button"); actBtn.className = "wn-b-act"; actBtn.type = "button"; actBtn.textContent = opts.actionLabel; m.appendChild(actBtn); }
  const x = document.createElement("button"); x.className = "wn-b-x"; x.type = "button"; x.setAttribute("aria-label", "Fermer"); x.innerHTML = svg("x");
  el.append(ico, m, x);
  const dur = opts.duration === 0 ? 0 : (opts.duration || 7000);
  let bar = null; if (dur) { bar = document.createElement("div"); bar.className = "wn-b-bar"; bar.style.animationDuration = dur + "ms"; el.appendChild(bar); }
  host.appendChild(el);
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("in")));
  vibrate(18);

  let timer = null, closed = false;
  const close = () => { if (closed) return; closed = true; clearTimeout(timer); el.classList.remove("in"); el.classList.add("out"); setTimeout(() => el.remove(), 450); };
  const act = () => { try { opts.onAction && opts.onAction(); } catch (e) {} if (opts.href) location.href = opts.href; close(); };
  if (dur) timer = setTimeout(close, dur);
  x.addEventListener("click", (e) => { e.stopPropagation(); close(); });
  if (actBtn) actBtn.addEventListener("click", (e) => { e.stopPropagation(); act(); });
  el.addEventListener("click", act);
  // Glisser vers le haut pour fermer + pause pendant le toucher
  let sy = null, dy = 0;
  el.addEventListener("touchstart", (e) => { sy = e.touches[0].clientY; dy = 0; clearTimeout(timer); if (bar) bar.style.animationPlayState = "paused"; el.style.transition = "none"; }, { passive: true });
  el.addEventListener("touchmove", (e) => { if (sy === null) return; dy = Math.min(0, e.touches[0].clientY - sy); el.style.transform = `translateY(${dy}px)`; el.style.opacity = String(1 + dy / 140); }, { passive: true });
  el.addEventListener("touchend", () => {
    el.style.transition = ""; if (sy === null) return;
    if (dy < -36) { el.style.transform = ""; el.style.opacity = ""; close(); }
    else { el.style.transform = ""; el.style.opacity = ""; if (dur) { if (bar) bar.style.animationPlayState = "running"; timer = setTimeout(close, dur * 0.6); } }
    sy = null;
  });
  return close;
}

/* ───────── Badge sur l'icône de l'app ───────── */
export async function setBadge(n) {
  try {
    if (LS.get("wn-badge") === "0") n = 0;
    if ("setAppBadge" in navigator) { n > 0 ? await navigator.setAppBadge(n) : await navigator.clearAppBadge(); }
    const reg = await navigator.serviceWorker?.getRegistration("/");
    reg && reg.active && reg.active.postMessage({ type: "SET_BADGE", count: n });
  } catch (e) {}
}

/* ───────── Service worker + mises à jour ───────── */
let swReg = null, reloading = false, updateRequested = false;
function applyUpdate(w) { if (!w) return; updateRequested = true; w.postMessage({ type: "SKIP_WAITING" }); }
export async function registerSW() {
  if (!("serviceWorker" in navigator)) return null;
  try {
    swReg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
    const offer = () => banner({ icon: "refresh", title: "Mise à jour disponible", body: "Une nouvelle version de Webnote est prête.", actionLabel: "Actualiser", duration: 0, id: "wn-update", onAction: () => applyUpdate(swReg.waiting || swReg.installing) });
    if (swReg.waiting && navigator.serviceWorker.controller) offer();
    swReg.addEventListener("updatefound", () => {
      const nw = swReg.installing; if (!nw) return;
      nw.addEventListener("statechange", () => { if (nw.state === "installed" && navigator.serviceWorker.controller) offer(); });
    });
    // On ne recharge que si l'utilisateur a demandé la mise à jour (jamais à la toute première installation)
    navigator.serviceWorker.addEventListener("controllerchange", () => { if (reloading || !updateRequested) return; reloading = true; location.reload(); });
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") swReg.update().catch(() => {}); });
    setInterval(() => swReg.update().catch(() => {}), 30 * 60 * 1000);
  } catch (e) { console.warn("[wn-app] SW", e); }
  return swReg;
}
export async function swVersion() {
  try {
    const reg = await navigator.serviceWorker.getRegistration("/"); const w = reg && (reg.active || reg.waiting); if (!w) return null;
    return await new Promise((res) => { const ch = new MessageChannel(); ch.port1.onmessage = (e) => res(e.data.version); w.postMessage({ type: "GET_VERSION" }, [ch.port2]); setTimeout(() => res(null), 1500); });
  } catch (e) { return null; }
}
export async function checkForUpdate() {
  const reg = await navigator.serviceWorker.getRegistration("/"); if (!reg) return "none";
  await reg.update(); if (reg.waiting) { applyUpdate(reg.waiting); return "updating"; } return "latest";
}
export async function clearAppCaches() {
  try { const keys = await caches.keys(); await Promise.all(keys.filter((k) => k.startsWith("wn-")).map((k) => caches.delete(k))); } catch (e) {}
}
export async function storageInfo() {
  try { const e = await navigator.storage.estimate(); return { usage: e.usage || 0, quota: e.quota || 0 }; } catch (e) { return null; }
}
try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {} // évite l'effacement du cache par le navigateur

/* ───────── Hors ligne ───────── */
let offBanner = null;
const goOffline = () => { offBanner && offBanner(); offBanner = banner({ icon: "wifioff", tone: "warn", title: "Tu es hors ligne", body: "Tes données restent disponibles. La synchro reprendra automatiquement.", duration: 0, id: "wn-off" }); };
window.addEventListener("offline", goOffline);
window.addEventListener("online", () => { offBanner && offBanner(); offBanner = null; banner({ icon: "check", tone: "ok", title: "Connexion rétablie", duration: 2600, id: "wn-on" }); });
onReady(() => { if (!navigator.onLine) goOffline(); });

/* ───────── Installation de l'app ───────── */
let deferred = null;
const installListeners = new Set();
export const onInstallChange = (fn) => installListeners.add(fn);
const notifyInstall = () => installListeners.forEach((f) => { try { f(installState()); } catch (e) {} });
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e; notifyInstall(); });
window.addEventListener("appinstalled", () => {
  deferred = null; LS.set("wn-installed", "1"); closeInstall(); notifyInstall();
  banner({ icon: "check", tone: "ok", title: "Webnote est installée", body: "Retrouve l'app sur ton écran d'accueil.", duration: 5000 });
});
/** installed | native | ios | inapp | manual */
export function installState() {
  if (isStandalone()) return "installed";
  if (deferred) return "native";
  if (env.inApp) return "inapp";
  if (env.ios) return "ios";
  return "manual";
}
export async function promptInstall() {
  if (installState() === "native" && deferred) {
    deferred.prompt();
    let outcome = "dismissed"; try { outcome = (await deferred.userChoice).outcome; } catch (e) {}
    deferred = null; closeInstall(); notifyInstall(); return outcome;
  }
  showInstallSheet(true); return "guide";
}
function closeInstall() {
  const ov = document.getElementById("wn-install"); if (!ov) return;
  ov.classList.remove("in"); setTimeout(() => ov.remove(), 400);
}
const feat = (ic, t, s) => `<div class="wn-f"><i>${svg(ic)}</i><div><b>${t}</b><span>${s}</span></div></div>`;
const step = (n, txt) => `<div class="wn-s"><span class="n">${n}</span><p>${txt}</p></div>`;

export function showInstallSheet(force = false) {
  const st = installState();
  if (st === "installed") return;
  if (document.getElementById("wn-install")) return;
  const r = root();
  const ov = document.createElement("div"); ov.id = "wn-install"; ov.className = "wn-ov";
  const feats = feat("expand", "Plein écran, comme une vraie app", "Sans barre de navigateur") + feat("bell", "Notifications sur ton téléphone", "Messages et rappels, même app fermée") + feat("zap", "Rapide, même hors ligne", "Lancement instantané depuis ton écran d'accueil");
  let body = "";
  if (st === "native") {
    body = `<div class="wn-feats">${feats}</div><button class="wn-btn" id="wn-i-go">${svg("download")}Installer l'application</button><button class="wn-btn ghost" id="wn-i-later">Plus tard</button><button class="wn-never" id="wn-i-never">Ne plus me le proposer</button>`;
  } else if (st === "ios") {
    const where = env.ipad ? "en haut à droite de Safari" : "en bas de Safari";
    body = `<div class="wn-steps">${step(1, `Touche le bouton <span class="k">${svg("share")}</span> <b>Partager</b> ${where}`)}${step(2, `Fais défiler et choisis <span class="k">${svg("plus")}</span> <b>Sur l'écran d'accueil</b>`)}${step(3, `Touche <b>Ajouter</b> en haut à droite`)}</div>${env.ipad ? "" : '<div class="wn-pointer">↓</div>'}<div class="wn-feats">${feats}</div><button class="wn-btn" id="wn-i-later">J'ai compris</button><button class="wn-never" id="wn-i-never">Ne plus me le proposer</button><div class="wn-note">Sur iPhone, les notifications ne marchent qu'une fois l'app ajoutée à l'écran d'accueil. Ouvre-la ensuite et active-les dans Paramètres.</div>`;
  } else if (st === "inapp") {
    body = `<div class="wn-sub" style="margin-top:0">Tu navigues depuis l'application d'un réseau social, qui bloque l'installation. Ouvre le lien dans <b>${env.ios ? "Safari" : "Chrome"}</b> : touche <span class="wn-s"><span class="k" style="display:inline-grid;margin:0 4px">${svg("dots")}</span></span> puis « Ouvrir dans le navigateur ».</div><button class="wn-btn" id="wn-i-copy">${svg("copy")}Copier le lien</button><button class="wn-btn ghost" id="wn-i-later">Fermer</button>`;
  } else {
    const menu = env.firefox ? "le menu ⋮ puis <b>Installer</b>" : env.samsung ? "le menu ≡ puis <b>Ajouter la page à</b> → <b>Écran d'accueil</b>" : "le menu ⋮ du navigateur puis <b>Installer l'application</b> ou <b>Ajouter à l'écran d'accueil</b>";
    body = `<div class="wn-steps">${step(1, `Ouvre ${menu}`)}${step(2, "Confirme l'installation")}</div><div class="wn-feats">${feats}</div><button class="wn-btn ghost" id="wn-i-later">Fermer</button>`;
  }
  ov.innerHTML = `<div class="wn-sheet" role="dialog" aria-modal="true" aria-label="Installer Webnote"><div class="wn-grab"></div><img class="wn-app-ico" src="/icons/icon-192.png" alt=""/><div class="wn-h">${st === "inapp" ? "Ouvre Webnote dans ton navigateur" : "Installe Webnote"}</div>${st === "inapp" ? "" : '<div class="wn-sub">Ajoute l\'app à ton écran d\'accueil : elle s\'ouvre comme n\'importe quelle app, avec ses notifications.</div>'}${body}</div>`;
  r.appendChild(ov);
  requestAnimationFrame(() => requestAnimationFrame(() => ov.classList.add("in")));
  const later = () => { if (!force) LS.set("wn-install-dismiss", String(Date.now())); closeInstall(); };
  ov.addEventListener("click", (e) => { if (e.target === ov) later(); });
  ov.querySelector("#wn-i-go")?.addEventListener("click", () => promptInstall());
  ov.querySelector("#wn-i-later")?.addEventListener("click", later);
  ov.querySelector("#wn-i-never")?.addEventListener("click", () => { LS.set("wn-install-never", "1"); closeInstall(); });
  ov.querySelector("#wn-i-copy")?.addEventListener("click", async () => { try { await navigator.clipboard.writeText(location.origin); banner({ icon: "check", tone: "ok", title: "Lien copié", duration: 2200 }); } catch (e) {} });
}

function maybeAutoInstall() {
  if (isStandalone() || LS.get("wn-install-never") === "1" || LS.get("wn-installed") === "1") return;
  const last = +LS.get("wn-install-dismiss", 0); if (last && Date.now() - last < 7 * 864e5) return;
  if (!SS.get("wn-visit")) { SS.set("wn-visit", "1"); LS.set("wn-visits", String(+LS.get("wn-visits", 0) + 1)); }
  const visits = +LS.get("wn-visits", 1);
  setTimeout(() => {
    if (document.visibilityState !== "visible" || document.querySelector(".wn-ov")) return;
    const st = installState();
    if (st === "native" || st === "ios" || st === "inapp") showInstallSheet(false);
  }, visits >= 2 ? 7000 : 14000);
}

/* ───────── Résumé à l'ouverture : tâche du jour + nouveaux messages ───────── */
const pad = (n) => String(n).padStart(2, "0");
const dkey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const markInboxSeen = (uid) => LS.set("wn-inbox-seen-" + uid, String(Date.now()));

async function loadGrowth(db, uid) {
  try { const raw = LS.get("wn-growth-" + uid); if (raw) return JSON.parse(raw); } catch (e) {}
  try { const s = await getDoc(doc(db, "growth", uid)); if (s.exists()) return s.data(); } catch (e) {}
  return null;
}
async function runDigest({ db, user, page }) {
  const key = "wn-digest-" + user.uid;
  if (SS.get(key)) return; SS.set(key, "1");
  let unread = 0, lastMsg = null;
  try {
    const snap = await getDocs(query(collection(db, "messages"), where("recipientId", "==", user.uid), orderBy("createdAt", "desc")));
    let seen = +LS.get("wn-inbox-seen-" + user.uid, 0); if (!seen) seen = Date.now() - 864e5;
    snap.forEach((d) => { const x = d.data(), t = x.createdAt && x.createdAt.toMillis ? x.createdAt.toMillis() : 0; if (t > seen) { unread++; if (!lastMsg) lastMsg = x; } });
  } catch (e) { console.warn("[wn-app] digest messages", e); }

  const g = await loadGrowth(db, user.uid);
  let pending = [], dueGoals = [];
  if (g) {
    const today = dkey();
    pending = (g.tasks || []).filter((t) => !t.done && t.date <= today);
    dueGoals = (g.goals || []).filter((x) => !x.doneDate && x.due === today);
  }

  if (document.visibilityState === "visible") {
    let delay = 900;
    if (unread > 0) {
      const preview = lastMsg && lastMsg.message ? String(lastMsg.message).replace(/\s+/g, " ").trim().slice(0, 90) : "";
      setTimeout(() => banner({
        icon: "msg", id: "wn-d-msg",
        title: unread === 1 ? "Nouveau message anonyme" : `${unread} nouveaux messages anonymes`,
        body: preview || "Quelqu'un t'a écrit. Viens le lire.",
        actionLabel: "Lire", onAction: () => { if (page === "inbox") window.scrollTo({ top: 0, behavior: "smooth" }); else location.href = "/inbox"; }
      }), delay);
      delay += 900;
    }
    if (page !== "growth" && (pending.length || dueGoals.length)) {
      const first = pending[0] ? pending[0].text : "";
      let title = "À faire aujourd'hui", body = "";
      if (pending.length === 1) body = `« ${first} »`;
      else if (pending.length > 1) body = `${pending.length} tâches t'attendent, dont « ${first} »`;
      if (dueGoals.length) body += (body ? " · " : "") + `Échéance : ${dueGoals[0].title}`;
      setTimeout(() => banner({ icon: "target", id: "wn-d-task", title, body, actionLabel: "Voir mes tâches", href: "/growth#today" }), delay);
    }
  }
  if (page === "inbox") markInboxSeen(user.uid);
  setBadge(page === "inbox" ? 0 : unread);
}

/* ───────── API publique ───────── */
const api = { banner, setBadge, installState, promptInstall, showInstallSheet, isStandalone, env, markInboxSeen, registerSW };
window.WN = api;
registerSW();
onReady(root);

/** À appeler par chaque page une fois l'utilisateur connecté. */
export function initWnApp({ db, user, page = "" } = {}) {
  window.WN = api;
  maybeAutoInstall();
  if (db && user) runDigest({ db, user, page }).catch((e) => console.warn("[wn-app] digest", e));
}
