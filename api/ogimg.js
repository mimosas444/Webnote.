// Visuels d'aperçu 1200x630 : /api/ogimg?k=u|d&n=pseudo  ·  /api/ogimg?k=g&c=CODE
// Rendu avec satori (texte vectorisé, aucune police système requise) + sharp ; plusieurs replis en cas d'échec.
const fs = require("fs"), path = require("path");
const { init } = require("./_fb");
let sharp = null; try { sharp = require("sharp"); } catch (e) {}
let FONTS = null;
const fonts = () => FONTS || (FONTS = [
  { name: "Inter", data: fs.readFileSync(path.join(__dirname, "fonts", "Inter-Bold.otf")), weight: 700, style: "normal" },
  { name: "Inter", data: fs.readFileSync(path.join(__dirname, "fonts", "Inter-Medium.otf")), weight: 500, style: "normal" }
]);
const h = (type, style, children) => ({ type, props: { style, children } });

async function getPhoto(url) {
  url = String(url || ""); const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(url);
  if (m) return Buffer.from(m[2], "base64");
  if (/^https:\/\//.test(url)) { const r = await fetch(url); if (r.ok) return Buffer.from(await r.arrayBuffer()); }
  return null;
}
function tree(o) {
  const nm = String(o.name || ""), size = nm.length > 26 ? 48 : nm.length > 16 ? 62 : 78;
  const avatar = o.photo
    ? { type: "img", props: { src: o.photo, width: 330, height: 330, style: { width: 330, height: 330, borderRadius: 165, objectFit: "cover", border: "10px solid #ffffff" } } }
    : h("div", { width: 330, height: 330, borderRadius: 165, border: "10px solid #ffffff", backgroundColor: "#7c3aed", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 150, fontWeight: 700, color: "#ffffff" }, o.initial || "W");
  return h("div", { width: 1200, height: 630, display: "flex", flexDirection: "row", alignItems: "center", padding: "0 76px", fontFamily: "Inter", color: "#ffffff" }, [
    h("div", { display: "flex", width: 350, justifyContent: "center" }, [avatar]),
    h("div", { display: "flex", flexDirection: "column", flex: 1, marginLeft: 56 }, [
      h("div", { display: "flex", alignSelf: "flex-start", padding: "10px 24px", borderRadius: 999, backgroundColor: "rgba(255,255,255,0.16)", border: "2px solid rgba(255,255,255,0.4)", fontSize: 25, fontWeight: 700, letterSpacing: 3 }, o.label),
      h("div", { display: "flex", marginTop: 26, fontSize: size, fontWeight: 700, lineHeight: 1.05, maxHeight: size * 2.2, overflow: "hidden" }, nm),
      h("div", { display: "flex", marginTop: 22, fontSize: 31, fontWeight: 500, color: "rgba(255,255,255,0.86)" }, o.sub),
      h("div", { display: "flex", alignItems: "center", marginTop: 44 }, [
        h("div", { display: "flex", fontSize: 42, fontWeight: 700 }, "webnote"), h("div", { display: "flex", fontSize: 42, fontWeight: 700, color: "#c4b5fd" }, "."),
        h("div", { display: "flex", marginLeft: 26, padding: "9px 22px", borderRadius: 999, backgroundColor: "#ffffff", color: "#4c1d95", fontSize: 24, fontWeight: 700 }, o.cta)
      ])
    ])
  ]);
}
async function bgOf(photoBuf) {
  if (photoBuf) {
    const b = await sharp(photoBuf).resize(1200, 630, { fit: "cover" }).blur(38).modulate({ brightness: 0.55, saturation: 1.3 }).toBuffer();
    return sharp(b).composite([{ input: Buffer.from('<svg width="1200" height="630"><rect width="1200" height="630" fill="rgba(46,16,101,0.5)"/></svg>') }]);
  }
  return sharp({ create: { width: 1200, height: 630, channels: 3, background: "#4c1d95" } });
}
module.exports = async (req, res) => {
  const q = req.query || {}, kind = ["u", "d", "g"].includes(q.k) ? q.k : "u";
  const fallback = () => { res.status(302).setHeader("Location", "/og-cover.jpg"); res.end(); };
  try {
    const db = init().firestore(); let data = null;
    if (kind === "g") {
      const code = String(q.c || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12); if (!code) return fallback();
      const s = await db.collection("groups").where("code", "==", code).limit(1).get(); if (s.empty) return fallback(); const g = s.docs[0].data(), n = g.memberCount || (g.members || []).length || 1;
      data = { name: g.name || "Groupe", photoUrl: g.photoURL, label: "GROUPE PRIVÉ", sub: n + " membre" + (n > 1 ? "s" : "") + (g.desc ? " · " + String(g.desc).slice(0, 40) : ""), cta: "Rejoindre" };
    } else {
      const name = String(q.n || "").trim().slice(0, 32); if (!/^[A-Za-z0-9_.\-]{2,32}$/.test(name)) return fallback();
      let u = null; for (const n of [name, name.toLowerCase()]) { const s = await db.collection("users").where("username", "==", n).limit(1).get(); if (!s.empty) { u = s.docs[0].data(); break; } }
      if (!u) return fallback();
      data = { name: "@" + (u.username || name), photoUrl: u.photoURL, label: kind === "d" ? "DISCUSSION ANONYME" : "MESSAGE ANONYME", sub: kind === "d" ? "Discute en direct, en toute discrétion" : "Écris-lui sans révéler qui tu es", cta: kind === "d" ? "Discuter" : "Écrire" };
    }
    const photoBuf = await getPhoto(data.photoUrl).catch(() => null);
    res.setHeader("Cache-Control", "public, s-maxage=900, stale-while-revalidate=3600");
    if (sharp) {
      try {
        const satori = (await import("satori")).default;
        let photoUrl = null; if (photoBuf) photoUrl = "data:image/jpeg;base64," + (await sharp(photoBuf).resize(360, 360, { fit: "cover" }).jpeg({ quality: 88 }).toBuffer()).toString("base64");
        const svg = await satori(tree({ ...data, photo: photoUrl, initial: String(data.name).replace(/^@/, "").charAt(0).toUpperCase() }), { width: 1200, height: 630, fonts: fonts() });
        const overlay = await sharp(Buffer.from(svg)).png().toBuffer();
        const out = await (await bgOf(photoBuf)).composite([{ input: overlay }]).jpeg({ quality: 88 }).toBuffer();
        res.setHeader("Content-Type", "image/jpeg"); return res.status(200).send(out);
      } catch (e) { console.warn("ogimg satori:", e && e.message); }
      if (photoBuf) { // repli sans texte : photo ronde sur fond flou
        try {
          const circle = Buffer.from('<svg width="400" height="400"><circle cx="200" cy="200" r="200" fill="#fff"/></svg>');
          const fg = await sharp(photoBuf).resize(400, 400, { fit: "cover" }).composite([{ input: circle, blend: "dest-in" }]).png().toBuffer();
          const out = await (await bgOf(photoBuf)).composite([{ input: fg, gravity: "center" }]).jpeg({ quality: 86 }).toBuffer();
          res.setHeader("Content-Type", "image/jpeg"); return res.status(200).send(out);
        } catch (e) {}
      }
    }
    return fallback();
  } catch (e) { fallback(); }
};
