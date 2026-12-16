// Photo d'un groupe : /api/gimg?c=CODE  (image brute)  ·  &og=1  -> visuel 1200x630 pour l'aperçu des liens (si sharp est dispo).
const { init } = require("./_fb");
let sharp = null; try { sharp = require("sharp"); } catch (e) {}
module.exports = async (req, res) => {
  const code = String((req.query && req.query.c) || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12), og = !!(req.query && req.query.og);
  const fallback = () => { res.status(302).setHeader("Location", "/icons/icon-512.png"); res.end(); };
  try {
    const q = await init().firestore().collection("groups").where("code", "==", code).limit(1).get();
    const url = q.empty ? "" : String(q.docs[0].data().photoURL || "");
    const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(url);
    if (!m) return fallback();
    const buf = Buffer.from(m[2], "base64");
    res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=3600");
    if (og && sharp) {
      try {
        const bg = await sharp(buf).resize(1200, 630, { fit: "cover" }).blur(38).modulate({ brightness: 0.62, saturation: 1.5 }).toBuffer();
        const circle = Buffer.from('<svg width="420" height="420"><circle cx="210" cy="210" r="210" fill="#fff"/></svg>');
        const fg = await sharp(buf).resize(420, 420, { fit: "cover" }).composite([{ input: circle, blend: "dest-in" }]).png().toBuffer();
        const ring = Buffer.from('<svg width="450" height="450"><circle cx="225" cy="225" r="221" fill="none" stroke="rgba(255,255,255,0.9)" stroke-width="8"/></svg>');
        const out = await sharp(bg).composite([{ input: ring, gravity: "center" }, { input: fg, gravity: "center" }]).jpeg({ quality: 86 }).toBuffer();
        res.setHeader("Content-Type", "image/jpeg"); return res.status(200).send(out);
      } catch (e) { /* retombe sur la photo brute */ }
    }
    res.setHeader("Content-Type", m[1]); res.status(200).send(buf);
  } catch (e) { fallback(); }
};
