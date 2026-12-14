// Photo d'un groupe servie comme vraie image (pour les aperçus de liens) : /api/gimg?c=CODE
const { init } = require("./_fb");
module.exports = async (req, res) => {
  const code = String((req.query && req.query.c) || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
  try {
    const q = await init().firestore().collection("groups").where("code", "==", code).limit(1).get();
    const url = q.empty ? "" : String(q.docs[0].data().photoURL || "");
    const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(url);
    if (!m) { res.status(302).setHeader("Location", "/icons/icon-512.png"); return res.end(); }
    res.setHeader("Content-Type", m[1]);
    res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=3600");
    res.status(200).send(Buffer.from(m[2], "base64"));
  } catch (e) { res.status(302).setHeader("Location", "/icons/icon-512.png"); res.end(); }
};
