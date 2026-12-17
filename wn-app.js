// ═══════════════════════════════════════════════════════════════════
//  WEBNOTE — wn-app.js  (cœur « vraie app »)
//  • Service worker + mises à jour propres
//  • Pop-up d'installation : Android/Chrome/Edge (natif), iPhone/iPad (guide Safari), in-app browsers
//  • Bannières façon notification (en haut de l'écran) + résumé à l'ouverture
//    (tâche du jour à faire / nouveaux messages anonymes)
//  • Pastille sur l'icône de l'app, état hors ligne, thème auto, mode plein écran iOS
//  Chargé par toutes les pages : <script type="module" src="/wn-app.js"></script>
// ═══════════════════════════════════════════════════════════════════
import { pushStatus, pushSupported, enablePush } from "/wn-push.js";
import { collection, query, where, orderBy, getDocs, doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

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
html.wn-standalone input,html.wn-standalone textarea,html.wn-standalone [contenteditable],html.wn-standalone .msg-text{-webkit-user-select:text;user-select:text}
html.wn-standalone.wn-fixednav body{padding-top:env(safe-area-inset-top)}
html.wn-standalone #navbar,html.wn-standalone #nav{padding-top:env(safe-area-inset-top);height:calc(64px + env(safe-area-inset-top))!important}
html.wn-standalone .hdr{padding-top:env(safe-area-inset-top);height:calc(64px + env(safe-area-inset-top))}
#wn-root{--wn-card:#ffffff;--wn-sheet:#ffffff;--wn-bd:rgba(91,67,245,.14);--wn-tx:#120d2b;--wn-tx2:#4a4375;--wn-acc:#5b43f5;--wn-acc-lt:rgba(91,67,245,.11);--wn-grad:linear-gradient(135deg,#4f46e5 0%,#7c3aed 52%,#d946ef 100%);--wn-shadow:0 22px 60px -18px rgba(60,30,160,.55),0 4px 14px rgba(60,30,160,.12);font-family:'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;-webkit-font-smoothing:antialiased;font-size:17px;line-height:1.45;font-synthesis:none}
#wn-root[data-wn-theme=dark]{--wn-card:#1b1240;--wn-sheet:#170f38;--wn-bd:rgba(255,255,255,.13);--wn-tx:#f6f3ff;--wn-tx2:#c3bbee;--wn-acc:#a99bff;--wn-acc-lt:rgba(169,155,255,.16);--wn-shadow:0 22px 60px -14px rgba(0,0,0,.8),0 0 0 1px rgba(255,255,255,.06)}
:where(#wn-root,#wn-root *){box-sizing:border-box;margin:0;padding:0}
#wn-root svg{display:block;width:1em;height:1em;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex-shrink:0}
/* Bannières (style notification native) */
#wn-banners{position:fixed;top:calc(env(safe-area-inset-top,0px) + 8px);left:0;right:0;z-index:2147483000;display:flex;flex-direction:column;align-items:center;gap:10px;padding:0 10px;pointer-events:none}
.wn-b{position:relative;overflow:hidden;pointer-events:auto;width:100%;max-width:480px;display:flex;gap:13px;align-items:flex-start;padding:14px 14px 14px 14px;border-radius:26px;background:var(--wn-card);border:1px solid var(--wn-bd);box-shadow:var(--wn-shadow);color:var(--wn-tx);transform:translateY(-150%) scale(.96);opacity:0;transition:transform .6s cubic-bezier(.2,1.1,.3,1),opacity .3s;cursor:pointer;touch-action:pan-x;will-change:transform}
.wn-b.in{transform:none;opacity:1}
.wn-b.out{transform:translateY(-150%) scale(.96);opacity:0;transition-duration:.35s}
.wn-b-ico{width:48px;height:48px;border-radius:14px;flex-shrink:0;overflow:hidden;box-shadow:0 8px 20px -8px rgba(91,67,245,.7);position:relative;background:var(--wn-grad)}
.wn-b-ico img{width:100%;height:100%;display:block}
.wn-b-ico i{position:absolute;right:-5px;bottom:-5px;width:24px;height:24px;border-radius:50%;background:var(--wn-grad);border:2.5px solid var(--wn-card);display:grid;place-items:center;color:#fff;font-size:12px;font-style:normal}
.wn-b.warn .wn-b-ico i{background:linear-gradient(135deg,#f59e0b,#ef4444)}
.wn-b.ok .wn-b-ico i{background:linear-gradient(135deg,#22c55e,#0d9488)}
.wn-b-m{flex:1;min-width:0}
.wn-b-top{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:3px}
.wn-b-app{font-size:.72em;font-weight:800;letter-spacing:.9px;text-transform:uppercase;color:var(--wn-acc)}
.wn-b-now{font-size:.74em;font-weight:600;color:var(--wn-tx2);opacity:.85}
.wn-b-t{font-size:1em;font-weight:800;line-height:1.25;letter-spacing:-.2px}
.wn-b-d{font-size:.9em;font-weight:500;color:var(--wn-tx2);margin-top:3px;line-height:1.42;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;word-break:break-word}
.wn-b-row{display:flex;gap:9px;margin-top:11px}
.wn-b-act{display:inline-flex;align-items:center;justify-content:center;gap:7px;padding:10px 18px;border:none;border-radius:99px;background:var(--wn-grad);color:#fff;font:inherit;font-size:.9em;font-weight:800;cursor:pointer;box-shadow:0 10px 22px -10px #7c3aed}
.wn-b-act.alt{background:var(--wn-acc-lt);color:var(--wn-acc);box-shadow:none}
.wn-b-x{width:30px;height:30px;border:none;border-radius:50%;background:transparent;color:var(--wn-tx2);display:grid;place-items:center;cursor:pointer;font-size:17px;flex-shrink:0;margin:-4px -4px 0 0}
.wn-b-bar{position:absolute;left:0;bottom:0;height:4px;width:100%;background:var(--wn-grad);transform-origin:left;animation:wnbar linear forwards}
@keyframes wnbar{to{transform:scaleX(0)}}
/* Feuille d'installation */
.wn-ov{position:fixed;inset:0;z-index:2147483100;background:rgba(10,4,32,.62);display:flex;align-items:flex-end;justify-content:center;opacity:0;transition:opacity .35s}
.wn-ov.in{opacity:1}
.wn-sheet{position:relative;width:100%;max-width:480px;max-height:96dvh;overflow-y:auto;overflow-x:hidden;border-radius:34px 34px 0 0;background:var(--wn-sheet);color:var(--wn-tx);box-shadow:0 -30px 80px rgba(0,0,0,.45);transform:translateY(100%);transition:transform .65s cubic-bezier(.2,1,.3,1);overscroll-behavior:contain}
.wn-ov.in .wn-sheet{transform:none}
@media(min-width:640px){.wn-ov{align-items:center}.wn-sheet{border-radius:34px}}
.wn-hero{position:relative;padding:34px 22px 62px;background:var(--wn-grad);overflow:hidden;text-align:center}
.wn-hero::before,.wn-hero::after{content:"";position:absolute;border-radius:50%;background:rgba(255,255,255,.14)}
.wn-hero::before{width:260px;height:260px;left:-90px;top:-120px}
.wn-hero::after{width:200px;height:200px;right:-70px;bottom:-110px;background:rgba(255,255,255,.1)}
.wn-close{position:absolute;right:14px;top:14px;z-index:3;width:36px;height:36px;border-radius:50%;border:none;background:rgba(255,255,255,.22);color:#fff;display:grid;place-items:center;cursor:pointer;font-size:18px}
.wn-app-ico{position:relative;z-index:2;width:104px;height:104px;border-radius:30px;display:block;margin:0 auto;box-shadow:0 22px 50px -10px rgba(20,0,80,.7),0 0 0 6px rgba(255,255,255,.22);animation:wnfloat 3.2s ease-in-out infinite}
@keyframes wnfloat{50%{transform:translateY(-8px)}}
.wn-chip{position:absolute;z-index:2;display:flex;align-items:center;gap:7px;padding:8px 13px;border-radius:99px;background:rgba(255,255,255,.95);color:#2a1a6e;font-size:.8em;font-weight:800;box-shadow:0 12px 26px -10px rgba(20,0,80,.5)}
.wn-chip svg{color:#7c3aed;font-size:16px}
.wn-chip.c1{left:16px;top:44px;animation:wnfloat 3.6s ease-in-out infinite .4s}
.wn-chip.c2{right:14px;top:96px;animation:wnfloat 4s ease-in-out infinite 1s}
@media(max-width:380px){.wn-chip{display:none}}
.wn-body{position:relative;margin-top:-34px;padding:26px 22px calc(22px + env(safe-area-inset-bottom,0px));background:var(--wn-sheet);border-radius:30px 30px 0 0}
.wn-h{text-align:center;font-family:'Outfit','Plus Jakarta Sans',sans-serif;font-size:1.65em;font-weight:800;letter-spacing:-.6px;line-height:1.15}
.wn-sub{text-align:center;font-size:1em;color:var(--wn-tx2);margin:9px 0 20px;line-height:1.5;font-weight:500}
.wn-feats{display:flex;flex-direction:column;gap:11px;margin-bottom:22px}
.wn-f{display:flex;align-items:center;gap:14px;padding:13px 14px;border-radius:20px;background:var(--wn-acc-lt)}
.wn-f i{width:46px;height:46px;border-radius:15px;background:var(--wn-grad);color:#fff;display:grid;place-items:center;font-size:22px;font-style:normal;flex-shrink:0;box-shadow:0 10px 20px -10px #7c3aed}
.wn-f b{display:block;font-size:1em;font-weight:800;line-height:1.25}.wn-f span{display:block;font-size:.88em;color:var(--wn-tx2);margin-top:2px;font-weight:500;line-height:1.35}
.wn-btn{position:relative;overflow:hidden;width:100%;display:flex;align-items:center;justify-content:center;gap:10px;padding:0 20px;height:60px;border:none;border-radius:20px;font:inherit;font-size:1.08em;font-weight:800;cursor:pointer;color:#fff;background:var(--wn-grad);box-shadow:0 18px 36px -14px #7c3aed;transition:transform .15s;letter-spacing:-.1px}
.wn-btn::after{content:"";position:absolute;inset:0;background:linear-gradient(105deg,transparent 30%,rgba(255,255,255,.35) 50%,transparent 70%);transform:translateX(-120%);animation:wnshine 3s ease-in-out infinite}
@keyframes wnshine{60%,100%{transform:translateX(120%)}}
.wn-btn svg{font-size:22px}
.wn-btn:active{transform:scale(.97)}
.wn-btn.ghost{background:transparent;color:var(--wn-tx2);box-shadow:none;font-weight:700;height:50px;margin-top:6px;font-size:1em}
.wn-btn.ghost::after{display:none}
.wn-never{display:block;margin:6px auto 0;border:none;background:none;color:var(--wn-tx2);font:inherit;font-size:.82em;cursor:pointer;opacity:.8;text-decoration:underline;text-underline-offset:3px;padding:8px}
.wn-note{margin-top:12px;font-size:.85em;color:var(--wn-tx2);text-align:center;line-height:1.5;font-weight:500}
.wn-steps{display:flex;flex-direction:column;gap:12px;margin-bottom:16px}
.wn-s{display:flex;align-items:center;gap:14px;padding:14px;border-radius:20px;background:var(--wn-acc-lt)}
.wn-s .n{width:38px;height:38px;border-radius:50%;background:var(--wn-grad);color:#fff;display:grid;place-items:center;font-size:1.05em;font-weight:800;flex-shrink:0;box-shadow:0 8px 18px -8px #7c3aed}
.wn-s p{font-size:1em;line-height:1.4;font-weight:600}
.wn-s .k{display:inline-grid;place-items:center;width:32px;height:32px;border-radius:10px;background:var(--wn-sheet);color:var(--wn-acc);vertical-align:middle;margin:0 3px;font-size:19px}
.wn-safari{margin:4px 0 16px;border-radius:20px;background:var(--wn-acc-lt);padding:12px 18px;display:flex;justify-content:space-between;align-items:center;color:var(--wn-tx2)}
.wn-safari svg{font-size:24px}
.wn-safari .sh{color:#fff;background:var(--wn-grad);width:48px;height:48px;border-radius:15px;display:grid;place-items:center;animation:wnpulse 1.5s ease-in-out infinite;box-shadow:0 10px 22px -8px #7c3aed}
.wn-safari .sh svg{font-size:24px}
@keyframes wnpulse{50%{transform:scale(1.14)}}
.wn-pointer{text-align:center;color:var(--wn-acc);font-size:30px;line-height:1;animation:wnbob 1.1s ease-in-out infinite;margin:-6px 0 8px}
@keyframes wnbob{50%{transform:translateY(8px)}}
/* Barre d'installation (accueil) */
.wn-bar{position:fixed;left:10px;right:10px;bottom:calc(env(safe-area-inset-bottom,0px) + 10px);z-index:2147482000;max-width:520px;margin:0 auto;display:flex;align-items:center;gap:13px;padding:12px 12px 12px 14px;border-radius:26px;background:var(--wn-grad);color:#fff;box-shadow:0 24px 50px -14px rgba(76,29,149,.75);transform:translateY(160%);transition:transform .7s cubic-bezier(.2,1.1,.3,1)}
.wn-bar.in{transform:none}
.wn-bar img{width:52px;height:52px;border-radius:15px;flex-shrink:0;box-shadow:0 8px 18px -6px rgba(0,0,0,.4)}
.wn-bar .tx{flex:1;min-width:0}
.wn-bar b{display:block;font-size:1.05em;font-weight:800;letter-spacing:-.2px;line-height:1.2}
.wn-bar span{display:block;font-size:.84em;opacity:.92;font-weight:500;margin-top:2px;line-height:1.3}
.wn-bar button.go{border:none;background:#fff;color:#4c1d95;font:inherit;font-size:.95em;font-weight:800;height:46px;padding:0 20px;border-radius:99px;cursor:pointer;flex-shrink:0;box-shadow:0 8px 18px -8px rgba(0,0,0,.4)}
.wn-bar button.x{position:absolute;top:-9px;right:-3px;width:30px;height:30px;border-radius:50%;border:2px solid #fff;background:#3b1a8c;color:#fff;display:grid;place-items:center;cursor:pointer;font-size:14px}
/* Chargement */
.wn-load{position:fixed;inset:0;z-index:2147483200;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(14,6,40,.72);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);opacity:0;pointer-events:none;transition:opacity .3s}
.wn-load.in{opacity:1;pointer-events:auto}
.wn-lcard{width:100%;max-width:340px;border-radius:32px;padding:30px 24px 26px;background:var(--wn-sheet);color:var(--wn-tx);text-align:center;box-shadow:0 30px 80px -10px rgba(0,0,0,.6);transform:scale(.9);transition:transform .5s cubic-bezier(.2,1.2,.3,1)}
.wn-load.in .wn-lcard{transform:none}
.wn-orbit{position:relative;width:112px;height:112px;margin:0 auto 20px}
#wn-root .wn-orbit svg.ring{position:absolute;inset:0;width:100%;height:100%;animation:wnspin 1.1s linear infinite}
#wn-root .wn-orbit svg.ring circle{fill:none;stroke-width:5;stroke-linecap:round}
.wn-orbit svg.ring .t{stroke:var(--wn-bd)}
.wn-orbit svg.ring .a{stroke:url(#wn-lg);stroke-dasharray:90 230}
.wn-orbit img{position:absolute;inset:16px;width:80px;height:80px;border-radius:24px;animation:wnbeat 1.4s ease-in-out infinite;box-shadow:0 14px 30px -10px #7c3aed}
@keyframes wnspin{to{transform:rotate(360deg)}}
@keyframes wnbeat{50%{transform:scale(.92)}}
.wn-lt{font-family:'Outfit','Plus Jakarta Sans',sans-serif;font-size:1.3em;font-weight:800;letter-spacing:-.3px}
.wn-ls{font-size:.95em;color:var(--wn-tx2);margin-top:6px;min-height:1.4em;font-weight:500;transition:opacity .25s}
.wn-lbar{height:8px;border-radius:99px;background:var(--wn-acc-lt);margin-top:20px;overflow:hidden;position:relative}
.wn-lbar i{position:absolute;inset:0 auto 0 0;width:40%;border-radius:99px;background:var(--wn-grad);animation:wnind 1.3s ease-in-out infinite}
.wn-lbar.det i{animation:none;width:0;transition:width .4s}
@keyframes wnind{0%{left:-45%}100%{left:105%}}
/* Squelettes de chargement */
.wn-skel{border-radius:16px;background:linear-gradient(100deg,rgba(124,58,237,.08) 30%,rgba(124,58,237,.18) 50%,rgba(124,58,237,.08) 70%);background-size:200% 100%;animation:wnsk 1.2s linear infinite}
@keyframes wnsk{to{background-position:-200% 0}}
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

/** Bannière façon notification native. opts: {title, body, icon, tone, actionLabel, onAction, href, laterLabel, duration, id} */
export function banner(opts = {}) {
  const r = root(), host = r.querySelector("#wn-banners");
  if (opts.id) host.querySelectorAll(`[data-id="${opts.id}"]`).forEach((n) => n.remove());
  while (host.children.length >= 3) host.firstChild.remove();
  const el = document.createElement("div");
  el.className = "wn-b" + (opts.tone ? " " + opts.tone : ""); if (opts.id) el.dataset.id = opts.id;
  el.setAttribute("role", "status");
  const ico = document.createElement("div"); ico.className = "wn-b-ico";
  ico.innerHTML = `<img src="/icons/icon-192.png" alt=""/><i>${svg(opts.icon || "bell")}</i>`;
  const m = document.createElement("div"); m.className = "wn-b-m";
  const top = document.createElement("div"); top.className = "wn-b-top";
  top.innerHTML = '<span class="wn-b-app">Webnote</span><span class="wn-b-now">maintenant</span>';
  const t = document.createElement("div"); t.className = "wn-b-t"; t.textContent = opts.title || "";
  m.append(top, t);
  if (opts.body) { const d = document.createElement("div"); d.className = "wn-b-d"; d.textContent = opts.body; m.appendChild(d); }
  let actBtn = null, laterBtn = null;
  if (opts.actionLabel) {
    const row = document.createElement("div"); row.className = "wn-b-row";
    actBtn = document.createElement("button"); actBtn.className = "wn-b-act"; actBtn.type = "button"; actBtn.textContent = opts.actionLabel; row.appendChild(actBtn);
    if (opts.laterLabel) { laterBtn = document.createElement("button"); laterBtn.className = "wn-b-act alt"; laterBtn.type = "button"; laterBtn.textContent = opts.laterLabel; row.appendChild(laterBtn); }
    m.appendChild(row);
  }
  const x = document.createElement("button"); x.className = "wn-b-x"; x.type = "button"; x.setAttribute("aria-label", "Fermer"); x.innerHTML = svg("x");
  el.append(ico, m, x);
  const dur = opts.duration === 0 ? 0 : (opts.duration || 8000);
  let bar = null; if (dur) { bar = document.createElement("div"); bar.className = "wn-b-bar"; bar.style.animationDuration = dur + "ms"; el.appendChild(bar); }
  host.appendChild(el);
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("in")));
  vibrate(22);

  let timer = null, closed = false;
  const close = () => { if (closed) return; closed = true; clearTimeout(timer); el.classList.remove("in"); el.classList.add("out"); setTimeout(() => el.remove(), 450); };
  const act = () => { try { opts.onAction && opts.onAction(); } catch (e) {} if (opts.href) { try { window.WN_SKEL && window.WN_SKEL.show(window.WN_SKEL.kindOf(new URL(opts.href, location.href).pathname)); } catch (e) {} location.href = opts.href; } close(); };
  if (dur) timer = setTimeout(close, dur);
  x.addEventListener("click", (e) => { e.stopPropagation(); close(); });
  if (actBtn) actBtn.addEventListener("click", (e) => { e.stopPropagation(); act(); });
  if (laterBtn) laterBtn.addEventListener("click", (e) => { e.stopPropagation(); try { opts.onLater && opts.onLater(); } catch (er) {} close(); });
  el.addEventListener("click", () => { if (opts.actionLabel || opts.href) act(); else close(); });
  let sy = null, dy = 0;
  el.addEventListener("touchstart", (e) => { sy = e.touches[0].clientY; dy = 0; clearTimeout(timer); if (bar) bar.style.animationPlayState = "paused"; el.style.transition = "none"; }, { passive: true });
  el.addEventListener("touchmove", (e) => { if (sy === null) return; dy = Math.min(0, e.touches[0].clientY - sy); el.style.transform = `translateY(${dy}px)`; el.style.opacity = String(1 + dy / 160); }, { passive: true });
  el.addEventListener("touchend", () => {
    el.style.transition = ""; if (sy === null) return;
    el.style.transform = ""; el.style.opacity = "";
    if (dy < -36) close();
    else if (dur) { if (bar) bar.style.animationPlayState = "running"; timer = setTimeout(close, dur * 0.6); }
    sy = null;
  });
  return close;
}

/* ───────── Animation de chargement (opérations longues : story, export, image…) ───────── */
const loadState = { n: 0, shown: 0, el: null, timers: [], tipI: 0, tipT: null };
function loaderEl() {
  if (loadState.el) return loadState.el;
  const el = document.createElement("div"); el.className = "wn-load"; el.setAttribute("role", "alert"); el.setAttribute("aria-live", "assertive");
  el.innerHTML = '<div class="wn-lcard"><div class="wn-orbit"><svg class="ring" viewBox="0 0 100 100"><defs><linearGradient id="wn-lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4f46e5"/><stop offset=".55" stop-color="#7c3aed"/><stop offset="1" stop-color="#d946ef"/></linearGradient></defs><circle class="t" cx="50" cy="50" r="44"/><circle class="a" cx="50" cy="50" r="44"/></svg><img src="/icons/icon-192.png" alt=""/></div><div class="wn-lt"></div><div class="wn-ls"></div><div class="wn-lbar"><i></i></div></div>';
  root().appendChild(el); loadState.el = el; return el;
}
/** const L = WN.loading.begin({title, sub, tips:[...], delay:300}); L.update({title,sub,pct}); L.done(); */
export const loading = {
  begin(o = {}) {
    const st = loadState; st.n++;
    let active = true, shownAt = 0, tipI = 0, tipT = null;
    const apply = (p = {}) => {
      const el = loaderEl();
      if (p.title !== undefined) el.querySelector(".wn-lt").textContent = p.title;
      if (p.sub !== undefined) el.querySelector(".wn-ls").textContent = p.sub;
      if (typeof p.pct === "number") { const bar = el.querySelector(".wn-lbar"); bar.classList.add("det"); bar.firstElementChild.style.width = Math.max(4, Math.min(100, p.pct)) + "%"; }
    };
    const t = setTimeout(() => {
      if (!active) return;
      const el = loaderEl(); apply({ title: o.title || "Un instant…", sub: o.sub || "" });
      requestAnimationFrame(() => el.classList.add("in")); shownAt = Date.now(); st.shown++;
      if (o.tips && o.tips.length && !o.creep) tipT = setInterval(() => { tipI = (tipI + 1) % o.tips.length; apply({ sub: o.tips[tipI] }); }, 1800);
      if (o.creep) { // progression qui avance vers 92 % pendant que l'opération tourne, avec libellés par étape
        let pct = 6; const stages = o.stages || [[30, "Préparation…"], [70, "Création de l'image…"], [100, "Finalisation…"]];
        apply({ pct }); tipT = setInterval(() => { pct += (92 - pct) * 0.05; const st = stages.find((x) => pct <= x[0]) || stages[stages.length - 1]; apply({ pct, sub: st[1] + " " + Math.round(pct) + " %" }); }, 160);
      }
    }, o.delay === undefined ? 350 : o.delay);
    return {
      update: (p) => { if (shownAt) apply(p); else if (p.title) o.title = p.title; },
      done: () => {
        if (!active) return; active = false; clearTimeout(t); clearInterval(tipT); st.n--;
        if (shownAt && o.creep) apply({ pct: 100, sub: "Terminé 100 %" });
        const fin = () => { if (shownAt) st.shown--; if (st.shown <= 0 && st.el) { st.el.classList.remove("in"); const bar = st.el.querySelector(".wn-lbar"); bar.classList.remove("det"); bar.firstElementChild.style.width = ""; } };
        shownAt ? setTimeout(fin, Math.max(o.creep ? 380 : 0, 600 - (Date.now() - shownAt))) : fin();
      }
    };
  },
  async run(promiseOrFn, o) { const L = loading.begin(o); try { return await (typeof promiseOrFn === "function" ? promiseOrFn(L) : promiseOrFn); } finally { L.done(); } }
};
function wrapHtml2canvas() {
  const f = window.html2canvas; if (!f || f.__wn) return;
  const w = function (...a) { if (a[1] && a[1].wnQuiet) return f.apply(this, a); const L = loading.begin({ title: "Création de ton image", creep: true, stages: [[35, "Préparation de la carte"], [75, "Rendu haute qualité"], [100, "Finalisation"]] }); const p = f.apply(this, a); p.then(() => L.done(), () => L.done()); return p; };
  w.__wn = true; Object.assign(w, f); window.html2canvas = w;
}
onReady(() => { wrapHtml2canvas(); setTimeout(wrapHtml2canvas, 1500); });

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
    const hadCtl = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener("controllerchange", () => { if (reloading) return; if (!updateRequested) { if (hadCtl) banner({ icon: "refresh", title: "Webnote est à jour", body: "Actualise pour afficher la dernière version.", actionLabel: "Actualiser", duration: 0, id: "wn-update", onAction: () => { reloading = true; location.reload(); } }); return; } reloading = true; location.reload(); });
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
export async function storeReminders(cfg) {
  try {
    const reg = await navigator.serviceWorker.ready; if (reg.active) reg.active.postMessage({ type: "STORE_REMINDERS", cfg });
    if ("periodicSync" in reg) { const st = await navigator.permissions.query({ name: "periodic-background-sync" }); if (st.state === "granted") await reg.periodicSync.register("wn-reminders", { minInterval: 15 * 60 * 1000 }); }
  } catch (e) {}
}
export async function offlineInfo() {
  try {
    const reg = await navigator.serviceWorker.getRegistration("/"); const w = reg && reg.active; if (!w) return null;
    const r = await new Promise((res) => { const ch = new MessageChannel(); ch.port1.onmessage = (e) => res(e.data); w.postMessage({ type: "CACHE_STATS" }, [ch.port2]); setTimeout(() => res(null), 2000); });
    return r;
  } catch (e) { return null; }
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
const SAFARI_BAR = `<div class="wn-safari"><svg viewBox="0 0 24 24"><polyline points="15 18 9 12 15 6"/></svg><svg viewBox="0 0 24 24"><polyline points="9 18 15 12 9 6"/></svg><span class="sh">${svg("share")}</span><svg viewBox="0 0 24 24"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg><svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="3"/><rect x="8" y="8" width="13" height="13" rx="3"/></svg></div>`;

export function showInstallSheet(force = false) {
  const st = installState();
  if (st === "installed") return;
  if (document.getElementById("wn-install")) return;
  const r = root();
  const ov = document.createElement("div"); ov.id = "wn-install"; ov.className = "wn-ov";
  const feats = feat("expand", "Plein écran, comme une vraie app", "Sans barre de navigateur, fluide et rapide") + feat("bell", "Notifications sur ton téléphone", "Messages et rappels, même app fermée") + feat("zap", "Ouverture instantanée", "Depuis ton écran d'accueil, même hors ligne");
  let body = "", title = "Installe Webnote", sub = "Ajoute l'app à ton écran d'accueil : elle s'ouvre comme n'importe quelle app, avec ses notifications.";
  if (st === "native") {
    body = `<div class="wn-feats">${feats}</div><button class="wn-btn" id="wn-i-go">${svg("download")}Installer l'application</button><button class="wn-btn ghost" id="wn-i-later">Plus tard</button><button class="wn-never" id="wn-i-never">Ne plus me le proposer</button>`;
  } else if (st === "ios") {
    const where = env.ipad ? "en haut à droite de Safari" : "en bas de Safari";
    body = `<div class="wn-steps">${step(1, `Touche <span class="k">${svg("share")}</span> <b>Partager</b> ${where}`)}${step(2, `Choisis <span class="k">${svg("plus")}</span> <b>Sur l'écran d'accueil</b>`)}${step(3, `Touche <b>Ajouter</b> en haut à droite`)}</div>${env.ipad ? "" : SAFARI_BAR + '<div class="wn-pointer">↓</div>'}<button class="wn-btn" id="wn-i-later">J'ai compris</button><button class="wn-never" id="wn-i-never">Ne plus me le proposer</button><div class="wn-note">Sur iPhone, les notifications fonctionnent une fois l'app ajoutée à l'écran d'accueil.</div>`;
  } else if (st === "inapp") {
    title = "Ouvre Webnote dans ton navigateur"; sub = `Tu es dans l'application d'un réseau social, qui bloque l'installation. Touche <b>⋯</b> puis « Ouvrir dans ${env.ios ? "Safari" : "Chrome"} ».`;
    body = `<button class="wn-btn" id="wn-i-copy">${svg("copy")}Copier le lien</button><button class="wn-btn ghost" id="wn-i-later">Fermer</button>`;
  } else {
    const menu = env.firefox ? "le menu ⋮ puis <b>Installer</b>" : env.samsung ? "le menu ≡ puis <b>Ajouter la page à</b> → <b>Écran d'accueil</b>" : "le menu ⋮ du navigateur puis <b>Installer l'application</b> ou <b>Ajouter à l'écran d'accueil</b>";
    body = `<div class="wn-steps">${step(1, `Ouvre ${menu}`)}${step(2, "Confirme l'installation")}</div><button class="wn-btn ghost" id="wn-i-later">Fermer</button>`;
  }
  ov.innerHTML = `<div class="wn-sheet" role="dialog" aria-modal="true" aria-label="Installer Webnote"><div class="wn-hero"><button class="wn-close" id="wn-i-x" aria-label="Fermer">${svg("x")}</button><span class="wn-chip c1">${svg("bell")}Notifications</span><span class="wn-chip c2">${svg("zap")}Ultra rapide</span><img class="wn-app-ico" src="/icons/icon-512.png" alt=""/></div><div class="wn-body"><div class="wn-h">${title}</div><div class="wn-sub">${sub}</div>${body}</div></div>`;
  r.appendChild(ov);
  requestAnimationFrame(() => requestAnimationFrame(() => ov.classList.add("in")));
  const later = () => { if (!force) LS.set("wn-install-dismiss", String(Date.now())); closeInstall(); };
  ov.addEventListener("click", (e) => { if (e.target === ov) later(); });
  ov.querySelector("#wn-i-x")?.addEventListener("click", later);
  ov.querySelector("#wn-i-go")?.addEventListener("click", () => promptInstall());
  ov.querySelector("#wn-i-later")?.addEventListener("click", later);
  ov.querySelector("#wn-i-never")?.addEventListener("click", () => { LS.set("wn-install-never", "1"); closeInstall(); });
  ov.querySelector("#wn-i-copy")?.addEventListener("click", async () => { try { await navigator.clipboard.writeText(location.origin); banner({ icon: "check", tone: "ok", title: "Lien copié", body: "Colle-le dans ton navigateur.", duration: 2600 }); } catch (e) {} });
}

/** Accueil : barre d'installation + bouton dans le hero. Visible tant que l'app n'est pas installée. */
export function landingInstall() {
  if (isStandalone()) return;
  const mountBtn = () => {
    const holder = document.querySelector("#page-landing .hero-btns"); if (!holder || document.getElementById("wn-hero-install")) return;
    const b = document.createElement("button"); b.id = "wn-hero-install"; b.type = "button"; b.className = "wn-hero-btn";
    b.innerHTML = svg("download") + "<span>Installer l'app</span>"; b.addEventListener("click", () => promptInstall());
    holder.appendChild(b);
  };
  const css = document.createElement("style");
  css.textContent = ".wn-hero-btn{display:inline-flex;align-items:center;justify-content:center;gap:10px;height:56px;padding:0 26px;border-radius:18px;border:2px solid rgba(124,58,237,.45);background:rgba(124,58,237,.1);color:var(--accent,#5b43f5);font:inherit;font-size:1.05rem;font-weight:800;cursor:pointer;transition:transform .15s}.wn-hero-btn svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}.wn-hero-btn:active{transform:scale(.97)}";
  document.head.appendChild(css);
  onReady(mountBtn);
  setTimeout(() => {
    if (LS.get("wn-bar-closed") && Date.now() - +LS.get("wn-bar-closed") < 2 * 864e5) return;
    if (document.getElementById("wn-bar") || isStandalone()) return;
    const bar = document.createElement("div"); bar.id = "wn-bar"; bar.className = "wn-bar";
    bar.innerHTML = `<img src="/icons/icon-192.png" alt=""/><div class="tx"><b>Installe l'app Webnote</b><span>Plein écran, notifications, hors ligne</span></div><button class="go" type="button">Installer</button><button class="x" type="button" aria-label="Fermer">${svg("x")}</button>`;
    root().appendChild(bar); requestAnimationFrame(() => requestAnimationFrame(() => bar.classList.add("in")));
    const closeBar = () => { bar.classList.remove("in"); setTimeout(() => bar.remove(), 700); };
    bar.querySelector(".go").addEventListener("click", () => { promptInstall(); });
    bar.querySelector(".x").addEventListener("click", () => { LS.set("wn-bar-closed", String(Date.now())); closeBar(); });
    onInstallChange((st) => { if (st === "installed") closeBar(); });
  }, 1600);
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
        actionLabel: "Lire", laterLabel: "Plus tard", onAction: () => { if (page === "inbox") window.scrollTo({ top: 0, behavior: "smooth" }); else location.href = "/inbox"; }
      }), delay);
      delay += 900;
    }
    if (page !== "growth" && (pending.length || dueGoals.length)) {
      const first = pending[0] ? pending[0].text : "";
      let title = "À faire aujourd'hui", body = "";
      if (pending.length === 1) body = `« ${first} »`;
      else if (pending.length > 1) body = `${pending.length} tâches t'attendent, dont « ${first} »`;
      if (dueGoals.length) body += (body ? " · " : "") + `Échéance : ${dueGoals[0].title}`;
      setTimeout(() => banner({ icon: "target", id: "wn-d-task", title, body, actionLabel: "Voir mes tâches", laterLabel: "Plus tard", href: "/growth#today" }), delay);
      delay += 900;
    }
  }
  if (page === "inbox") markInboxSeen(user.uid);
  setBadge(page === "inbox" ? 0 : unread);
  askNotifications({ db, user }).catch(() => {});
}

/** Propose d'activer les notifications (une demande de permission doit venir d'un clic). */
async function askNotifications({ db, user }) {
  if (!pushSupported() || Notification.permission !== "default") return;
  const last = +LS.get("wn-notif-ask", 0); if (last && Date.now() - last < 3 * 864e5) return;
  if ((await pushStatus()) !== "off") return;
  setTimeout(() => {
    if (document.visibilityState !== "visible" || document.querySelector(".wn-ov")) return;
    LS.set("wn-notif-ask", String(Date.now()));
    banner({ icon: "bell", id: "wn-ask-notif", duration: 14000, title: "Active les notifications", body: "Reçois tes messages anonymes et tes rappels directement sur ton téléphone, même app fermée.", actionLabel: "Activer", laterLabel: "Plus tard",
      onAction: async () => { const r = await enablePush(db, user.uid); banner(r.ok ? { icon: "check", tone: "ok", title: "Notifications activées", body: "Tu seras prévenu à chaque nouveau message.", duration: 4500 } : { icon: "bell", tone: "warn", title: r.reason === "denied" ? "Autorisation refusée" : "Activation impossible", body: "Tu peux réessayer dans Paramètres.", duration: 5000 }); } });
  }, 5200);
}

// Notification reçue pendant que l'app est ouverte (envoyée par le service worker)
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.addEventListener("message", (e) => {
    const d = e.data || {}; if (d.type !== "PUSH_IN_APP") return; const p = d.payload || {};
    banner({ icon: p.kind === "message" ? "msg" : "bell", id: p.tag || "wn-push", title: p.title || "Webnote", body: p.body || "", actionLabel: "Ouvrir", href: p.url || "/inbox", duration: 8000 });
  });
}

/* ───────── API publique ───────── */
const api = { banner, loading, landingInstall, storeReminders, offlineInfo, setBadge, installState, promptInstall, showInstallSheet, isStandalone, env, markInboxSeen, registerSW };
window.WN = api;
registerSW();
onReady(() => {
  root();
  try { if (HTMLScriptElement.supports && HTMLScriptElement.supports("speculationrules") && !document.querySelector("script[type=speculationrules]")) {
    const sr = document.createElement("script"); sr.type = "speculationrules";
    sr.textContent = JSON.stringify({ prefetch: [{ source: "list", urls: ["/inbox", "/growth", "/dashboard", "/settings"], eagerness: "moderate" }] });
    document.head.appendChild(sr);
  } } catch (e) {}
  // sécurité : si la page n'appelle pas initWnApp (hors connexion…), on retire le squelette
  setTimeout(() => window.WN_SKEL && window.WN_SKEL.hide(), 4500);
});

/** À appeler par chaque page une fois l'utilisateur connecté. */
/* ───────── Préférences synchronisées entre navigateurs et appareils (users/{uid}.prefs) ───────── */
const PREF_KEYS = ["wn-theme", "wn-theme-mode", "wallpaper", "wpIntensity", "fontSize", "compact", "sounds", "vibrate", "linkPreview", "autoScroll", "hidePresenceNames", "myStatus", "recentEmojis", "wn-reduce-motion"];
let prefsCtx = null, prefsT = null, prefsPatched = false, prefsApplying = false;
const readPrefs = () => { const o = {}; PREF_KEYS.forEach((k) => { const v = LS.get(k); if (v !== null) o[k] = v; }); return o; };
function pushPrefs() {
  if (!prefsCtx) return; clearTimeout(prefsT);
  prefsT = setTimeout(async () => {
    try { const at = Date.now(); LS.set("wn-prefs-at", String(at)); await setDoc(doc(prefsCtx.db, "users", prefsCtx.user.uid), { prefs: readPrefs(), prefsAt: at }, { merge: true }); }
    catch (e) { console.warn("[wn-app] prefs", e); }
  }, 1200);
}
async function syncPrefs(db, user) {
  prefsCtx = { db, user };
  if (!prefsPatched) {
    prefsPatched = true;
    const set0 = Storage.prototype.setItem, del0 = Storage.prototype.removeItem;
    Storage.prototype.setItem = function (k, v) { set0.apply(this, arguments); if (this === localStorage && !prefsApplying && PREF_KEYS.includes(k)) pushPrefs(); };
    Storage.prototype.removeItem = function (k) { del0.apply(this, arguments); if (this === localStorage && !prefsApplying && PREF_KEYS.includes(k)) pushPrefs(); };
  }
  try {
    const s = await getDoc(doc(db, "users", user.uid)); const d = s.exists() ? s.data() : {};
    const rAt = d.prefsAt || 0, lAt = +LS.get("wn-prefs-at") || 0;
    if (d.prefs && rAt > lAt) {
      let changed = false; prefsApplying = true;
      PREF_KEYS.forEach((k) => { const nv = d.prefs[k]; if (nv !== undefined && LS.get(k) !== nv) { LS.set(k, nv); changed = true; } });
      prefsApplying = false; LS.set("wn-prefs-at", String(rAt));
      if (changed && !SS.get("wn-prefs-reloaded")) { SS.set("wn-prefs-reloaded", "1"); location.reload(); }
    } else if (d.prefs && lAt > rAt) pushPrefs();
    else if (!d.prefs && ["wallpaper", "fontSize", "compact", "sounds", "vibrate", "myStatus"].some((k) => LS.get(k) !== null)) pushPrefs();
  } catch (e) { console.warn("[wn-app] prefs", e); }
}

const PAGE_TITLES = {
  "/inbox": ["Messages", "M22 12h-6l-2 3h-4l-2-3H2|M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"],
  "/growth": ["Mon Espace", "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z|M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12z|M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4z"],
  "/settings": ["Paramètres", "M12 8v8|M8 12h8"]
};
function mountPageTitle() {
  const p = location.pathname.replace(/\.html$/, "").replace(/\/$/, ""), t = PAGE_TITLES[p]; if (!t) return;
  const nav = document.querySelector("#navbar,#nav"); if (!nav || nav.querySelector(".wn-pt")) return;
  const logo = nav.querySelector(".logo,.nav-logo");
  if (logo && logo.textContent.trim().toLowerCase().startsWith(t[0].toLowerCase())) return;
  const host = nav.firstElementChild; if (!host) return;
  const chip = document.createElement("span"); chip.className = "wn-pt";
  chip.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + t[1].split("|").map((d) => '<path d="' + d + '"/>').join("") + "</svg><b>" + t[0] + "</b>";
  host.appendChild(chip); nav.classList.add("wn-has-pt");
}

/* ───────── Menu (burger) propre à chaque page ───────── */
const AUTH_URL = "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
const DI = {
  inbox:'<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
  share:'<path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/>',
  stats:'<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>', chat:'<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  target:'<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  settings:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9 7 7M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon:'<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>', logout:'<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  cal:'<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>', grid:'<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>',
  timer:'<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/>', repeat:'<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
  pen:'<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>', trend:'<polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/>',
  user:'<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>', bell:'<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
  db:'<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/>',
  palette:'<circle cx="13.5" cy="6.5" r="1"/><circle cx="17.5" cy="10.5" r="1"/><circle cx="8.5" cy="7.5" r="1"/><circle cx="6.5" cy="12.5" r="1"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.9 0 1.5-.7 1.5-1.5 0-.4-.2-.8-.4-1-.2-.3-.4-.6-.4-1 0-.8.7-1.5 1.5-1.5H16c3.3 0 6-2.7 6-6 0-5-4.5-9-10-9z"/>',
  users:'<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  app:'<rect x="5" y="2" width="14" height="20" rx="3"/><path d="M12 18h.01"/>', chev:'<polyline points="9 18 15 12 9 6"/>'
};
const wnIc = (n, s) => '<svg width="' + (s || 18) + '" height="' + (s || 18) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + (DI[n] || "") + "</svg>";
const wnEsc = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, (c) => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
const toggleThemeFB = () => { const b = document.getElementById("themeToggle"); if (b) { b.click(); return; } const cur = document.documentElement.getAttribute("data-theme") || document.body.getAttribute("data-theme") || "light", nx = cur === "dark" ? "light" : "dark"; document.documentElement.setAttribute("data-theme", nx); document.body.setAttribute("data-theme", nx); try { localStorage.setItem("wn-theme", nx); } catch (e) {} };
const signOutFB = async () => { if (!confirm("Te déconnecter de Webnote ?")) return; const m = await import(AUTH_URL); await m.signOut(m.getAuth()); location.href = "/"; };
const goPane = (p) => () => { const b = document.querySelector('.pane-tab[data-pane="' + p + '"]'); if (b) b.click(); window.scrollTo({ top:0, behavior:"smooth" }); };
const goSet = (t) => () => { const n = [...document.querySelectorAll(".grp-t")].find((x) => x.textContent.trim() === t); if (n) n.scrollIntoView({ behavior:"smooth", block:"start" }); };
const goHash = (h) => () => { location.hash = h; window.scrollTo({ top:0, behavior:"smooth" }); };
const GROW = [["today", "Aujourd'hui", "sun"], ["planning", "Planning", "cal"], ["schedule", "Horaire", "grid"], ["focus", "Focus", "timer"], ["goals", "Objectifs", "target"], ["habits", "Habitudes", "repeat"], ["notes", "Notes", "pen"], ["stats", "Progrès", "trend"]];
const clickSel = (s) => { const e = document.querySelector(s); if (e) e.click(); return !!e; };
const growTab = (k) => () => { const b = document.createElement("button"); b.dataset.a = "tab"; b.dataset.k = k; b.style.display = "none"; document.body.appendChild(b); b.click(); b.remove(); window.scrollTo({ top:0, behavior:"smooth" }); };
const inboxPane = (p) => () => { clickSel('.nav-tab[data-page="dashboard"]'); setTimeout(() => { clickSel('.pane-tab[data-pane="' + p + '"]'); window.scrollTo({ top:0, behavior:"smooth" }); }, 60); };
const NAVS = [
  { i:"inbox", l:"Messages anonymes", s:"Ta boîte de réception", href:"/inbox" },
  { i:"chat", l:"Discussions anonymes", s:"Conversations en direct", href:"/discussions" },
  { i:"target", l:"Mon Espace", s:"Objectifs, focus, humeur", href:"/growth" },
  { i:"users", l:"Chat de groupe", s:"Groupes et discussions", href:"/dashboard" }
];
function menuFor(path) {
  const acct = { h:"Compte", items:[path === "/settings" ? null : { i:"settings", l:"Paramètres", s:"Compte, synchro, notifications", href:"/settings" }, { i:"moon", l:"Thème clair / sombre", go:toggleThemeFB }, { i:"logout", l:"Déconnexion", go:signOutFB, danger:true }].filter(Boolean) };
  const nav = { h:"Aller à", items:NAVS };
  if (path === "/inbox") return { t:"Messages anonymes", sub:"Ta boîte et ton lien", sections:[nav, { h:"Sur cette page", items:[{ i:"inbox", l:"Messages reçus", go:inboxPane("inbox") }, { i:"share", l:"Partager mon lien", s:"Reçois plus de messages", go:inboxPane("share") }, { i:"stats", l:"Statistiques", go:inboxPane("stats") }, { i:"users", l:"Communauté", go:() => clickSel('.nav-tab[data-page="community"]') }] }, acct] };
  if (path === "/growth") return { t:"Mon Espace", sub:"Organise ta journée", sections:[nav, { h:"Ma journée", items:GROW.slice(0, 4).map((g) => ({ i:g[2], l:g[1], go:growTab(g[0]) })) }, { h:"Progresser", items:GROW.slice(4).map((g) => ({ i:g[2], l:g[1], go:growTab(g[0]) })) }, acct] };
  if (path === "/settings") return { t:"Paramètres", sub:"Tout régler en un clin d'œil", sections:[{ h:"Aller à la section", items:[["Compte", "user"], ["Apparence", "palette"], ["Notifications", "bell"], ["Discussion", "chat"], ["Application", "app"], ["Confidentialité & données", "db"]].map((x) => ({ i:x[1], l:x[0], go:goSet(x[0]) })) }, nav, { h:"Session", items:[acct.items[0], acct.items[1]] }] };
  if (path === "/discussions") return { t:"Discussions anonymes", sub:"Ton espace pro", sections:[{ h:"Ma boîte", items:[{ i:"inbox", l:"Toutes les discussions", go:() => window.discAct && window.discAct("all") }, { i:"bell", l:"Non lues", go:() => window.discAct && window.discAct("unread") }, { i:"settings", l:"Réglages (24 h, accès)", go:() => window.discAct && window.discAct("settings") }] }, nav, acct] };
  return null;
}
function mountBurger(db, user) {
  const path = location.pathname.replace(/\.html$/, "").replace(/\/$/, ""), M = menuFor(path); if (!M) return;
  const nav = document.querySelector("#navbar,#nav"); if (!nav || nav.querySelector(".wn-burger")) return;
  const host = nav.firstElementChild; if (!host) return;
  const btn = document.createElement("button"); btn.className = "wn-burger"; btn.type = "button"; btn.setAttribute("aria-label", "Ouvrir le menu"); btn.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="15" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/></svg>';
  host.prepend(btn);
  const ov = document.createElement("div"); ov.className = "wn-dr-ov"; const dr = document.createElement("aside"); dr.className = "wn-dr"; dr.setAttribute("aria-label", "Menu");
  const flat = []; M.sections.forEach((s) => s.items.forEach((it) => flat.push(it)));
  dr.innerHTML = '<div class="wn-dr-h"><span class="wn-dr-av" id="wnDrAv">' + wnIc("user", 22) + '</span><div class="wn-dr-t"><b id="wnDrName">' + wnEsc(M.t) + "</b><small>" + wnEsc(M.sub) + '</small></div><button class="wn-dr-x" type="button" aria-label="Fermer">' + '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg></button></div><div class="wn-dr-b">' +
    M.sections.map((s) => '<div class="wn-dr-s">' + wnEsc(s.h) + "</div>" + s.items.map((it) => { const i = flat.indexOf(it); const on = it.href && it.href === path; return '<button type="button" class="wn-dr-it' + (on ? " on" : "") + (it.danger ? " dn" : "") + '" data-i="' + i + '"><span class="wn-dr-ic">' + wnIc(it.i, 18) + '</span><span class="wn-dr-l"><b>' + wnEsc(it.l) + "</b>" + (it.s ? "<small>" + wnEsc(it.s) + "</small>" : "") + "</span>" + wnIc("chev", 15) + "</button>"; }).join("")).join("") + "</div>";
  document.body.appendChild(ov); document.body.appendChild(dr);
  let pushed = false;
  const set = (o, fromPop) => {
    dr.classList.toggle("open", o); ov.classList.toggle("on", o); document.documentElement.classList.toggle("wn-dr-lock", o);
    if (o && !pushed) { history.pushState({ wnDr: 1 }, "", location.href); pushed = true; }
    else if (!o && pushed) { pushed = false; if (!fromPop) history.back(); }
  };
  window.addEventListener("popstate", () => { if (dr.classList.contains("open")) { pushed = false; set(false, true); } });
  btn.addEventListener("click", () => set(true)); ov.addEventListener("click", () => set(false)); dr.querySelector(".wn-dr-x").addEventListener("click", () => set(false));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && dr.classList.contains("open")) set(false); });
  dr.addEventListener("click", (e) => { const b = e.target.closest(".wn-dr-it"); if (!b) return; const it = flat[+b.dataset.i]; set(false); if (it.href) location.href = it.href; else if (it.go) setTimeout(it.go, 120); });
  if (db && user) getDoc(doc(db, "users", user.uid)).then((s) => { const d = s.exists() ? s.data() : {}; const av = document.getElementById("wnDrAv"), nm = document.getElementById("wnDrName"); if (nm && d.username) nm.textContent = "@" + d.username; if (av && d.photoURL && /^https?:|^data:image\//.test(d.photoURL)) { av.style.backgroundImage = "url(" + JSON.stringify(d.photoURL) + ")"; av.innerHTML = ""; } }).catch(() => {});
}

/* ───────── Genre (accord des textes) + finalisation du compte ───────── */
function genderize(root) {
  const g = window.WN_GENDER; if (g !== "m" && g !== "f") return;
  const f = g === "f", w = document.createTreeWalker(root || document.body, NodeFilter.SHOW_TEXT, { acceptNode: (n) => { const p = n.parentNode && n.parentNode.nodeName; return (p === "SCRIPT" || p === "STYLE" || p === "TEXTAREA" || p === "NOSCRIPT") ? NodeFilter.FILTER_REJECT : (/\((e|se|ve|ne|te)\)/.test(n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP); } }), arr = [];
  while (w.nextNode()) arr.push(w.currentNode);
  arr.forEach((n) => { n.nodeValue = n.nodeValue.replace(/\((e|se|ve|ne|te)\)/g, (m, s) => (f ? s : "")); });
}
window.WN_applyGender = () => genderize(document.body);
window.WN_G = (m, f) => (window.WN_GENDER === "f" ? f : m);
let _gT = 0;
function watchGender() { new MutationObserver(() => { if (!window.WN_GENDER) return; cancelAnimationFrame(_gT); _gT = requestAnimationFrame(() => genderize(document.body)); }).observe(document.body, { childList:true, subtree:true, characterData:true }); }
function showGate(opts) {
  if (document.getElementById("wn-gate")) return;
  const { needPw, needGender, db, user } = opts; let g = "";
  const ov = document.createElement("div"); ov.id = "wn-gate"; ov.className = "wn-gate"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", "Finaliser mon compte");
  ov.innerHTML = '<div class="wn-gate-card"><div class="wn-gate-ico">' + wnIc("user", 26) + "</div><h2>Finalise ton compte</h2><p>Encore une petite étape pour personnaliser Webnote et sécuriser ton accès.</p>" +
    (needGender ? '<div class="wn-gate-l">Tu es</div><div class="wn-gate-pick"><button type="button" data-g="m"><b>Un homme</b><small>On t\'écrira au masculin</small></button><button type="button" data-g="f"><b>Une femme</b><small>On t\'écrira au féminin</small></button></div><p class="wn-gate-h">Sert uniquement à t\'écrire correctement : prêt ou prête, connecté ou connectée…</p>' : "") +
    (needPw ? '<div class="wn-gate-l">Crée un mot de passe</div><input type="password" id="wn-pw1" placeholder="Mot de passe (6 caractères minimum)" autocomplete="new-password"><input type="password" id="wn-pw2" placeholder="Confirme le mot de passe" autocomplete="new-password"><p class="wn-gate-h">Il te permettra aussi de te connecter avec ton @pseudo, même sans Google.</p>' : "") +
    '<div class="wn-gate-err" id="wn-gate-err"></div><button class="wn-gate-btn" id="wn-gate-ok" type="button" disabled>Continuer</button></div>';
  document.body.appendChild(ov);
  const ok = ov.querySelector("#wn-gate-ok"), err = ov.querySelector("#wn-gate-err");
  const check = () => { const p1 = (ov.querySelector("#wn-pw1") || {}).value || "", p2 = (ov.querySelector("#wn-pw2") || {}).value || ""; ok.disabled = !((!needGender || g) && (!needPw || (p1.length >= 6 && p1 === p2))); };
  ov.querySelectorAll(".wn-gate-pick button").forEach((b) => b.addEventListener("click", () => { g = b.dataset.g; ov.querySelectorAll(".wn-gate-pick button").forEach((o) => o.classList.toggle("on", o === b)); check(); }));
  ov.querySelectorAll("input").forEach((i) => i.addEventListener("input", check));
  ok.addEventListener("click", async () => {
    ok.disabled = true; err.textContent = "";
    try {
      const upd = {};
      if (needPw) {
        const m = await import(AUTH_URL), cu = m.getAuth().currentUser, pw = ov.querySelector("#wn-pw1").value;
        try { await m.linkWithCredential(cu, m.EmailAuthProvider.credential(user.email, pw)); }
        catch (e) { if (e.code === "auth/requires-recent-login") { err.textContent = "Reconnecte-toi avec Google puis réessaie."; ok.disabled = false; return; } if (!["auth/provider-already-linked", "auth/credential-already-in-use", "auth/email-already-in-use"].includes(e.code)) throw e; }
        upd.hasPassword = true;
      }
      if (needGender) upd.gender = g;
      await setDoc(doc(db, "users", user.uid), upd, { merge:true });
      if (needGender) { window.WN_GENDER = g; genderize(document.body); }
      ov.classList.add("out"); setTimeout(() => ov.remove(), 250);
    } catch (e) { console.warn(e); err.textContent = "Impossible d'enregistrer. Vérifie ta connexion et réessaie."; check(); }
  });
}
const niceName = (u) => { const t = String(u || "").split(/[_.\-\s]/)[0]; return t ? t.charAt(0).toUpperCase() + t.slice(1) : ""; };
function personalTip(page) {
  const n = window.WN_NAME, G = window.WN_G; if (!n) return;
  const T = {
    inbox: [`${n}, ton lien t'attend : partage-le pour recevoir plus de messages.`, `${n}, tu es ${G("prêt", "prête")} à recevoir de nouveaux messages ? Partage ton lien.`, `Content${G("", "e")} de te revoir, ${n} ! Va voir si quelqu'un t'a écrit.`],
    growth: [`${n}, ${G("concentré", "concentrée")} ? Lance une session Focus sur ta prochaine tâche.`, `${n}, n'oublie pas de cocher tes habitudes du jour.`, `${n}, un petit pas aujourd'hui : avance sur un objectif.`],
    dashboard: [`${n}, un groupe t'attend : écris ton premier message.`, `${n}, tape @ pour mentionner quelqu'un et le notifier.`],
    discussions: [`${n}, tu es ${G("connecté", "connectée")} : réponds vite, les discussions disparaissent après 24 h.`, `${n}, partage ton lien de discussion pour être ${G("contacté", "contactée")} en direct.`],
    settings: [`${n}, ${G("prêt", "prête")} à tout régler ? Pense à vérifier tes notifications.`]
  }[page]; if (!T) return;
  try { const last = +localStorage.getItem("wn-tip-at") || 0; if (Date.now() - last < 3 * 3600e3 || Math.random() > 0.45) return; localStorage.setItem("wn-tip-at", String(Date.now())); } catch (e) {}
  setTimeout(() => {
    const el = document.createElement("div"); el.className = "wn-tip"; el.setAttribute("role", "status");
    el.innerHTML = '<span class="wn-tip-i"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.8 4.6L18.5 9l-4.7 1.4L12 15l-1.8-4.6L5.5 9l4.7-1.4z"/></svg></span><span class="wn-tip-t">' + wnEsc(T[Math.floor(Math.random() * T.length)]) + '</span><button type="button" aria-label="Fermer"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg></button>';
    document.body.appendChild(el); requestAnimationFrame(() => el.classList.add("on"));
    const off = () => { el.classList.remove("on"); setTimeout(() => el.remove(), 350); };
    el.querySelector("button").addEventListener("click", off); setTimeout(off, 8000);
  }, 1800);
}
async function genderGate(db, user) {
  try {
    const s = await getDoc(doc(db, "users", user.uid)), d = s.exists() ? s.data() : {};
    window.WN_GENDER = d.gender || ""; window.WN_NAME = niceName(d.username || (user.email || "").split("@")[0]); if (d.gender) { genderize(document.body); watchGender(); }
    if (d.gender) personalTip(location.pathname.replace(/\.html$/, "").replace(/\/$/, "").slice(1) || "inbox");
    const pd = user.providerData || [], google = pd.some((p) => p.providerId === "google.com"), hasPw = pd.some((p) => p.providerId === "password");
    const needPw = google && !hasPw && !d.hasPassword, needGender = !d.gender;
    if (needPw || needGender) showGate({ needPw, needGender, db, user });
  } catch (e) { console.warn("[wn-app] genre", e); }
}
async function loadMyGroups(db, user) {
  try { const s = await getDocs(query(collection(db, "groups"), where("members", "array-contains", user.uid))); window.WN_GROUPS = s.docs.map((d) => ({ id:d.id, ...d.data() })); window.dispatchEvent(new CustomEvent("wn-groups")); } catch (e) {}
}

export function initWnApp({ db, user, page = "" } = {}) {
  window.WN = api;
  requestAnimationFrame(() => requestAnimationFrame(() => window.WN_SKEL && window.WN_SKEL.hide()));
  maybeAutoInstall();
  try { mountPageTitle(); } catch (e) {}
  if (user) window.WN_USER = user;
  if (db && user) { try { mountBurger(db, user); } catch (e) { console.warn(e); } genderGate(db, user); loadMyGroups(db, user); }
  if (db && user) syncPrefs(db, user);
  if (db && user) runDigest({ db, user, page }).catch((e) => console.warn("[wn-app] digest", e));
}
