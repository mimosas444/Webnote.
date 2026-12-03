// POST /api/test-push  (Authorization: Bearer <ID token Firebase>)  { delay }
// Envoie une vraie notification de test, depuis le serveur, à tous les appareils de l'utilisateur connecté.
const { init, sendToUser } = require("./_push");
const last = new Map();
module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "method" });
  try {
    const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    if (!token) return res.status(401).json({ ok: false, error: "auth" });
    const admin = init();
    let uid; try { uid = (await admin.auth().verifyIdToken(token)).uid; } catch (e) { return res.status(401).json({ ok: false, error: "token" }); }
    if (Date.now() - (last.get(uid) || 0) < 8000) return res.status(429).json({ ok: false, error: "rate" });
    last.set(uid, Date.now());
    let body = req.body; if (typeof body === "string") { try { body = JSON.parse(body); } catch (e) { body = {}; } }
    const delay = Math.max(0, Math.min(+(body && body.delay) || 0, 8));
    const ref = admin.firestore().collection("users").doc(uid); const snap = await ref.get(); const u = snap.exists ? snap.data() : {};
    const subs = Object.keys(u.pushSubs || {}).length;
    if (!subs) return res.status(200).json({ ok: true, subs: 0, sent: 0, failed: 0, errors: [] });
    if (delay) await new Promise((r) => setTimeout(r, delay * 1000));
    const out = await sendToUser(ref, u, { title: "Test Webnote", body: "Si tu vois cette notification, tout fonctionne, même app fermée.", url: "/settings", tag: "wn-test", kind: "message" });
    return res.status(200).json({ ok: true, subs, ...out });
  } catch (e) {
    console.error("test-push:", e); return res.status(500).json({ ok: false, error: "server", message: String(e && e.message || e).slice(0, 160) });
  }
};
