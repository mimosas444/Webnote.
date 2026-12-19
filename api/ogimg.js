// Image d'aperçu 1200x630 : photo de profil en rond sur fond flou, anneau de couleur et pictogramme selon le type de lien.
// /api/ogimg?k=u|d&n=pseudo   (nécessite sharp ; sinon renvoie la photo brute ou l'icône)
const { init } = require("./_fb");
let sharp = null; try { sharp = require("sharp"); } catch (e) {}
module.exports = async (req, res) => {
  const q = req.query || {}, kind = q.k === "d" ? "d" : "u", name = String(q.n || "").trim().slice(0, 32);
  const fallback = () => { res.status(302).setHeader("Location", "/icons/icon-512.png"); res.end(); };
  try {
    if (!/^[A-Za-z0-9_.\-]{2,32}$/.test(name)) return fallback();
    let u = null; for (const n of [name, name.toLowerCase()]) { const s = await init().firestore().collection("users").where("username", "==", n).limit(1).get(); if (!s.empty) { u = s.docs[0].data(); break; } }
    const url = String((u && u.photoURL) || ""); let buf = null, mime = "image/jpeg";
    let m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(url);
    if (m) { buf = Buffer.from(m[2], "base64"); mime = m[1]; }
    else if (/^https:\/\//.test(url)) { const r = await fetch(url); if (r.ok) { buf = Buffer.from(await r.arrayBuffer()); mime = r.headers.get("content-type") || mime; } }
    if (!buf) return fallback();
    res.setHeader("Cache-Control", "public, s-maxage=900, stale-while-revalidate=3600");
    if (sharp) {
      try {
        const c1 = kind === "d" ? "#06b6d4" : "#ec4899", c2 = kind === "d" ? "#6366f1" : "#7c3aed";
        const bg = await sharp(buf).resize(1200, 630, { fit: "cover" }).blur(40).modulate({ brightness: 0.55, saturation: 1.5 }).toBuffer();
        const circle = Buffer.from('<svg width="400" height="400"><circle cx="200" cy="200" r="200" fill="#fff"/></svg>');
        const fg = await sharp(buf).resize(400, 400, { fit: "cover" }).composite([{ input: circle, blend: "dest-in" }]).png().toBuffer();
        const ring = Buffer.from(`<svg width="1200" height="630"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><circle cx="600" cy="315" r="214" fill="none" stroke="url(#g)" stroke-width="14"/></svg>`);
        const icon = kind === "d"
          ? '<path d="M-26 -22h52a8 8 0 0 1 8 8v28a8 8 0 0 1-8 8H-6l-18 16v-16h-2a8 8 0 0 1-8-8v-28a8 8 0 0 1 8-8z" fill="#fff"/>'
          : '<rect x="-34" y="-24" width="68" height="48" rx="9" fill="#fff"/><path d="M-30 -18 0 6l30-24" fill="none" stroke="#7c3aed" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>';
        const badge = Buffer.from(`<svg width="1200" height="630"><defs><linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><circle cx="790" cy="470" r="62" fill="url(#b)" stroke="#fff" stroke-width="8"/><g transform="translate(790 470)">${icon}</g></svg>`);
        const out = await sharp(bg).composite([{ input: fg, gravity: "center" }, { input: ring }, { input: badge }]).jpeg({ quality: 86 }).toBuffer();
        res.setHeader("Content-Type", "image/jpeg"); return res.status(200).send(out);
      } catch (e) { /* photo brute */ }
    }
    res.setHeader("Content-Type", mime); res.status(200).send(buf);
  } catch (e) { fallback(); }
};
