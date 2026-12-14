// Aperçu d'un lien de groupe : /g/CODE  ->  balises Open Graph (nom + photo du groupe) puis redirection vers le chat.
const { init } = require("./_fb");
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

module.exports = async (req, res) => {
  const code = String((req.query && req.query.c) || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
  const host = req.headers["x-forwarded-host"] || req.headers.host || "";
  const origin = "https://" + host;
  let g = null;
  try {
    if (code) {
      const q = await init().firestore().collection("groups").where("code", "==", code).limit(1).get();
      if (!q.empty) g = q.docs[0].data();
    }
  } catch (e) { /* aperçu générique si Firestore est indisponible */ }
  const n = g ? (g.memberCount || (g.members || []).length || 1) : 0;
  const name = g ? g.name : "Groupe Webnote";
  const desc = g ? n + " membre" + (n > 1 ? "s" : "") + (g.desc ? " · " + g.desc : "") + " — Rejoins la discussion sur Webnote." : "Rejoins la discussion sur Webnote.";
  const hasImg = !!(g && /^data:image\/(jpeg|png|webp);base64,/.test(g.photoURL || ""));
  const img = hasImg ? origin + "/api/gimg?c=" + code : origin + "/icons/icon-512.png";
  const dest = "/dashboard?g=" + code;
  const title = g ? "Rejoins « " + name + " » sur Webnote" : "Groupe Webnote";
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600");
  res.status(200).send(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="Webnote"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:image" content="${esc(img)}"><meta property="og:url" content="${esc(origin + "/g/" + code)}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc)}"><meta name="twitter:image" content="${esc(img)}">
<meta http-equiv="refresh" content="0;url=${esc(dest)}">
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:system-ui,sans-serif;background:linear-gradient(135deg,#312e81,#7c3aed 55%,#ec4899);color:#fff}.c{width:min(340px,88vw);padding:28px 22px;border-radius:28px;text-align:center;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.3);backdrop-filter:blur(24px);box-shadow:0 30px 70px -24px #000}.c img{width:96px;height:96px;border-radius:50%;object-fit:cover;border:4px solid rgba(255,255,255,.7)}h1{font-size:1.2rem;margin:14px 0 4px}p{opacity:.8;font-size:.85rem;margin:0 0 18px}a{display:inline-block;padding:12px 22px;border-radius:14px;background:#fff;color:#4c1d95;font-weight:800;text-decoration:none}</style></head>
<body><div class="c"><img src="${esc(img)}" alt=""><h1>${esc(name)}</h1><p>${esc(desc)}</p><a href="${esc(dest)}">Ouvrir dans Webnote</a></div>
<script>location.replace(${JSON.stringify(dest)});</script></body></html>`);
};
