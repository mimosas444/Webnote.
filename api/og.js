// Aperçu de lien (Open Graph) pour les robots WhatsApp/Telegram/etc. : /api/og?k=u|d&n=pseudo
// k=u : lien de message anonyme · k=d : lien de discussion anonyme
const { init } = require("./_fb");
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
module.exports = async (req, res) => {
  const q = req.query || {}, kind = q.k === "d" ? "d" : "u", name = String(q.n || q.u || "").trim().replace(/^@/, "").slice(0, 32);
  const host = req.headers["x-forwarded-host"] || req.headers.host || "", origin = "https://" + host;
  let found = null;
  try { if (/^[A-Za-z0-9_.\-]{2,32}$/.test(name)) { for (const n of [name, name.toLowerCase()]) { const s = await init().firestore().collection("users").where("username", "==", n).limit(1).get(); if (!s.empty) { found = s.docs[0].data(); break; } } } } catch (e) {}
  const nm = found ? found.username : name || "Webnote";
  const hasPhoto = !!(found && /^(https:\/\/|data:image\/(jpeg|png|webp);base64,)/.test(found.photoURL || ""));
  const title = kind === "d" ? "Discute anonymement avec @" + nm : "Envoie un message anonyme à @" + nm;
  const desc = kind === "d" ? "Démarre une discussion en direct sur Webnote : ton identité reste cachée et tu es notifié(e) des réponses." : "Écris-lui sans révéler qui tu es. 100 % anonyme, sur Webnote.";
  const img = origin + "/api/ogimg?k=" + kind + "&n=" + encodeURIComponent(nm) + (hasPhoto ? "" : "&d=1");
  const url = origin + (kind === "d" ? "/discussion?u=" : "/u/") + encodeURIComponent(nm);
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=3600");
  res.status(200).send(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><meta name="theme-color" content="#4c1d95">
<meta property="og:type" content="website"><meta property="og:site_name" content="Webnote"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:image" content="${esc(img)}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:url" content="${esc(url)}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc)}"><meta name="twitter:image" content="${esc(img)}">
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:system-ui,sans-serif;background:linear-gradient(135deg,#312e81,#7c3aed 55%,#ec4899);color:#fff;text-align:center}.c{padding:28px;max-width:340px}a{display:inline-block;margin-top:16px;padding:12px 22px;border-radius:14px;background:#fff;color:#4c1d95;font-weight:800;text-decoration:none}</style></head>
<body><div class="c"><h1 style="font-size:1.2rem">${esc(title)}</h1><p style="opacity:.85;font-size:.9rem">${esc(desc)}</p><a href="${esc(url)}">Ouvrir sur Webnote</a></div></body></html>`);
};
