// Lien de groupe /g/CODE : aperçu Open Graph (photo + nom du groupe) et page d'invitation pour les visiteurs non connectés.
const { init } = require("./_fb");
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

module.exports = async (req, res) => {
  const code = String((req.query && req.query.c) || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
  const origin = "https://" + (req.headers["x-forwarded-host"] || req.headers.host || "");
  let g = null;
  try { if (code) { const q = await init().firestore().collection("groups").where("code", "==", code).limit(1).get(); if (!q.empty) g = q.docs[0].data(); } } catch (e) {}
  const n = g ? (g.memberCount || (g.members || []).length || 1) : 0;
  const name = g ? g.name : "Groupe Webnote";
  const hasImg = !!(g && /^data:image\/(jpeg|png|webp);base64,/.test(g.photoURL || ""));
  const members = n + " membre" + (n > 1 ? "s" : "");
  const desc = g ? members + (g.desc ? " · " + g.desc : "") + " — Connecte-toi à Webnote pour rejoindre." : "Rejoins la discussion sur Webnote.";
  const og = hasImg ? origin + "/api/gimg?c=" + code + "&og=1" : origin + "/icons/icon-512.png";
  const photo = hasImg ? "/api/gimg?c=" + code : "";
  const dest = "/dashboard?g=" + code, login = "/?next=" + encodeURIComponent(dest);
  const title = g ? "Rejoins « " + name + " » sur Webnote" : "Groupe Webnote";
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600");
  const lock = '<svg width="%S" height="%S" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2.5"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
  const initial = esc((name || "?").charAt(0).toUpperCase());
  res.status(200).send(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><meta name="theme-color" content="#2e1065">
<meta property="og:type" content="website"><meta property="og:site_name" content="Webnote"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:image" content="${esc(og)}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:url" content="${esc(origin + "/g/" + code)}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc)}"><meta name="twitter:image" content="${esc(og)}">
<style>
*{box-sizing:border-box;margin:0}html,body{height:100%}
body{font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#fff;min-height:100dvh;display:grid;place-items:center;padding:20px;position:relative;overflow:hidden;background:linear-gradient(135deg,#312e81,#7c3aed 55%,#ec4899)}
.bg{position:fixed;inset:-40px;background:${photo ? "url(" + photo + ")" : "linear-gradient(135deg,#4338ca,#a855f7 55%,#ec4899)"} center/cover;filter:blur(46px) brightness(.55) saturate(1.5);transform:scale(1.15)}
.shade{position:fixed;inset:0;background:radial-gradient(90% 70% at 50% 0%,rgba(255,255,255,.12),transparent 60%),rgba(12,6,36,.35)}
.card{position:relative;width:min(400px,100%);padding:30px 24px 24px;border-radius:32px;text-align:center;background:linear-gradient(180deg,rgba(255,255,255,.2),rgba(255,255,255,.1));border:1px solid rgba(255,255,255,.35);-webkit-backdrop-filter:blur(34px) saturate(1.7);backdrop-filter:blur(34px) saturate(1.7);box-shadow:0 40px 90px -30px #000,inset 0 1px 0 rgba(255,255,255,.5);animation:up .6s cubic-bezier(.2,.9,.3,1)}
@keyframes up{from{opacity:0;transform:translateY(24px) scale(.97)}}
.ph{position:relative;width:118px;height:118px;margin:0 auto 16px}
.ph .img{width:118px;height:118px;border-radius:50%;display:grid;place-items:center;font-size:2.6rem;font-weight:800;background:${photo ? "url(" + photo + ")" : "linear-gradient(135deg,#6366f1,#ec4899)"} center/cover;border:4px solid rgba(255,255,255,.85);box-shadow:0 20px 40px -16px #000}
.ph .lk{position:absolute;right:-4px;bottom:-2px;width:40px;height:40px;border-radius:50%;display:grid;place-items:center;color:#fff;background:linear-gradient(135deg,#7c3aed,#ec4899);border:3px solid rgba(255,255,255,.9);box-shadow:0 8px 18px -6px #000}
h1{font-size:1.5rem;font-weight:800;letter-spacing:-.02em;word-break:break-word}
.chips{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin:12px 0 4px}
.chip{display:inline-flex;align-items:center;gap:6px;padding:6px 13px;border-radius:99px;font-size:.74rem;font-weight:700;background:rgba(255,255,255,.18);border:1px solid rgba(255,255,255,.28)}
.d{margin-top:12px;font-size:.88rem;line-height:1.5;opacity:.88}
.lock{display:flex;gap:12px;align-items:flex-start;text-align:left;margin:20px 0 16px;padding:14px;border-radius:20px;background:rgba(10,5,30,.38);border:1px solid rgba(255,255,255,.2);font-size:.82rem;line-height:1.5}
.lock>span{flex:none;width:36px;height:36px;border-radius:12px;display:grid;place-items:center;background:rgba(255,255,255,.16)}.lock b{display:block;margin-bottom:2px}
.cta{display:block;width:100%;padding:15px;border-radius:18px;border:none;font:800 .98rem inherit;font-family:inherit;color:#3b0764;background:#fff;text-decoration:none;box-shadow:0 18px 32px -14px #000;transition:transform .15s}.cta:active{transform:scale(.98)}
.sub{display:block;margin-top:14px;font-size:.78rem;color:rgba(255,255,255,.8);text-decoration:none}.sub u{text-underline-offset:3px}
.brand{margin-top:20px;font-weight:800;letter-spacing:-.02em;opacity:.7;font-size:.95rem}
</style></head>
<body><div class="bg"></div><div class="shade"></div>
<main class="card">
${g ? `<div class="ph"><div class="img">${photo ? "" : initial}</div><span class="lk">${lock.replace(/%S/g, "18")}</span></div>
<h1>${esc(name)}</h1>
<div class="chips"><span class="chip">${members}</span><span class="chip">${lock.replace(/%S/g, "13")}Groupe privé</span></div>
${g.desc ? `<p class="d">${esc(g.desc)}</p>` : ""}
<div class="lock"><span>${lock.replace(/%S/g, "18")}</span><div><b>Connexion requise</b>Pour rejoindre ce groupe et lire les messages, connecte-toi à ton compte Webnote.</div></div>
<a class="cta" href="${esc(login)}">Se connecter pour rejoindre</a>
<a class="sub" href="${esc(login)}">Pas encore de compte ? <u>Crée-le en 30 secondes</u></a>`
: `<div class="ph"><div class="img" style="font-size:2rem">?</div><span class="lk">${lock.replace(/%S/g, "18")}</span></div><h1>Lien introuvable</h1><p class="d">Ce lien de groupe n'est plus valide ou a été réinitialisé par son créateur.</p><a class="cta" style="margin-top:20px" href="/">Aller sur Webnote</a>`}
<div class="brand">webnote.</div></main>
<script>try{if(Object.keys(localStorage).some(function(k){return k.indexOf("firebase:authUser:")===0})&&${g ? "true" : "false"})location.replace(${JSON.stringify(dest)})}catch(e){}</script>
</body></html>`);
};
