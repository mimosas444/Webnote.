/* WEBNOTE — wn-skel.js : squelettes animés (chargement instantané + transitions entre pages).
   Script classique, ultra léger, mis en cache par le service worker. */
(function () {
  if (window.WN_SKEL) return;
  var dark = false; try { dark = localStorage.getItem("wn-theme") === "dark"; } catch (e) {}
  var C = dark
    ? { bg: "linear-gradient(135deg,#0d0626,#170b3d 55%,#26093f)", blk: "rgba(255,255,255,.075)", hi: "rgba(255,255,255,.16)", bar: "rgba(15,7,40,.94)", bd: "rgba(255,255,255,.08)" }
    : { bg: "linear-gradient(135deg,#d7d1ff,#ead6ff 55%,#ffd6e6)", blk: "rgba(255,255,255,.78)", hi: "rgba(124,58,237,.16)", bar: "rgba(255,255,255,.94)", bd: "rgba(91,67,245,.1)" };
  var CSS = "#wn-skel{position:fixed;inset:0;z-index:2147483050;background:" + C.bg + ";overflow:hidden;opacity:1;transition:opacity .24s ease;pointer-events:auto;padding-bottom:env(safe-area-inset-bottom)}" +
    "#wn-skel.out{opacity:0;pointer-events:none}" +
    "#wn-skel .sk{position:relative;overflow:hidden;background:" + C.blk + ";border:1px solid " + C.bd + ";border-radius:18px}" +
    "#wn-skel .sk::after{content:'';position:absolute;inset:0;background:linear-gradient(100deg,transparent 25%," + C.hi + " 50%,transparent 75%);transform:translateX(-100%);animation:wnsksh 1.25s ease-in-out infinite}" +
    "@keyframes wnsksh{to{transform:translateX(100%)}}" +
    "#wn-skel .bar{height:calc(60px + env(safe-area-inset-top,0px));padding:env(safe-area-inset-top,0px) 14px 0;display:flex;align-items:center;gap:10px;background:" + C.bar + ";border-bottom:1px solid " + C.bd + "}" +
    "#wn-skel .wrap{max-width:780px;margin:0 auto;padding:16px 16px 0;display:flex;flex-direction:column;gap:14px}" +
    "#wn-skel .c{width:38px;height:38px;border-radius:12px}#wn-skel .r{border-radius:99px}" +
    "#wn-skel .row{display:flex;gap:10px;align-items:center}#wn-skel .f1{flex:1}" +
    "#wn-skel .l{height:12px;border-radius:7px}#wn-skel .bub{max-width:72%;height:54px;border-radius:20px}" +
    "@media (prefers-reduced-motion:reduce){#wn-skel .sk::after{animation:none}}";
  var B = function (c, st) { return '<div class="sk ' + (c || "") + '" style="' + (st || "") + '"></div>'; };
  var bar = '<div class="bar">' + B("c") + B("r f1", "height:14px;max-width:120px") + '<div class="f1"></div>' + B("c") + B("c") + B("c r") + '</div>';
  var T = {
    inbox: bar + '<div class="wrap">' + B("", "height:92px;border-radius:24px") + B("", "height:52px;border-radius:20px") +
      '<div class="row">' + B("f1", "height:70px") + B("f1", "height:70px") + B("f1", "height:70px") + '</div>' + B("", "height:150px;border-radius:24px") + B("", "height:150px;border-radius:24px") + '</div>',
    growth: bar + '<div class="wrap">' + B("l", "width:46%;height:26px") + B("l", "width:30%") + B("", "height:54px;border-radius:20px") + B("", "height:150px;border-radius:24px") +
      B("", "height:64px") + B("", "height:64px") + B("", "height:64px") + '</div>',
    chat: bar + '<div class="wrap" style="gap:16px;padding-top:24px">' + B("bub", "width:58%") + B("bub", "width:64%;align-self:flex-end") + B("bub", "width:44%") + B("bub", "width:70%;align-self:flex-end;height:78px") + B("bub", "width:52%") + '</div>' +
      '<div style="position:absolute;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));max-width:780px;margin:0 auto">' + B("", "height:60px;border-radius:32px") + '</div>',
    settings: bar + '<div class="wrap">' + B("", "height:104px;border-radius:24px") + B("l", "width:24%") + B("", "height:190px;border-radius:22px") + B("l", "width:30%") + B("", "height:190px;border-radius:22px") + '</div>',
    "default": bar + '<div class="wrap">' + B("", "height:120px;border-radius:24px") + B("", "height:90px") + B("", "height:90px") + '</div>'
  };
  function kindOf(p) { p = (p || "").replace(/\.html$/, ""); return /^\/inbox/.test(p) ? "inbox" : /^\/growth/.test(p) ? "growth" : /^\/dashboard/.test(p) ? "chat" : /^\/settings/.test(p) ? "settings" : "default"; }
  var st = document.createElement("style"); st.id = "wn-skel-css"; st.textContent = CSS; (document.head || document.documentElement).appendChild(st);
  var timer = null;
  function show(kind) {
    var el = document.getElementById("wn-skel");
    if (!el) { el = document.createElement("div"); el.id = "wn-skel"; el.setAttribute("aria-hidden", "true"); (document.body || document.documentElement).appendChild(el); }
    el.className = ""; el.innerHTML = T[kind] || T["default"];
    clearTimeout(timer); timer = setTimeout(hide, 8000);   // sécurité : jamais bloqué
  }
  function hide() {
    clearTimeout(timer);
    var el = document.getElementById("wn-skel"); if (!el) return;
    el.classList.add("out"); setTimeout(function () { var e = document.getElementById("wn-skel"); if (e && e.classList.contains("out")) e.remove(); }, 300);
  }
  window.WN_SKEL = { show: show, hide: hide, kindOf: kindOf };
  // transition instantanée vers une autre page de l'app
  document.addEventListener("click", function (e) {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest("a[href]"); if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
    var u; try { u = new URL(a.href, location.href); } catch (er) { return; }
    if (u.origin !== location.origin || (u.pathname === location.pathname && u.search === location.search)) return;
    if (/^\/(api|icons|splash)\//.test(u.pathname) || /\.(png|jpg|jpeg|webp|svg|zip|pdf|json|js|css)$/i.test(u.pathname)) return;
    show(kindOf(u.pathname));
  }, true);
  window.addEventListener("pageshow", function (e) { if (e.persisted) hide(); });
  var s = document.currentScript; if (s && s.dataset && s.dataset.k) show(s.dataset.k);
})();
