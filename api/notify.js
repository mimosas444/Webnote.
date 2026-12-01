// POST /api/notify  { messageId }
// Appelé par la page d'envoi juste après la création d'un message anonyme.
// Envoie un vrai push au destinataire (même app fermée). Sécurité : le message doit exister,
// être très récent et ne jamais avoir été notifié (impossible de spammer des faux push).
const { init, sendToUser } = require("./_push");

const TYPES = {
  confession: "Confession", crush: "Crush", honest: "Avis honnête", thought: "Pensée",
  compliment: "Compliment", fun: "Message fun", question: "Question", truth: "Vérité"
};

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "method" });
  try {
    let body = req.body;
    if (typeof body === "string") { try { body = JSON.parse(body); } catch (e) { body = {}; } }
    const messageId = body && body.messageId;
    if (typeof messageId !== "string" || !/^[A-Za-z0-9]{10,40}$/.test(messageId)) return res.status(400).json({ ok: false, error: "bad-id" });

    const admin = init();
    const db = admin.firestore();
    const mRef = db.collection("messages").doc(messageId);

    // Transaction : on "réserve" l'envoi (pushedAt) pour qu'un message ne soit notifié qu'une fois.
    const msg = await db.runTransaction(async (tx) => {
      const snap = await tx.get(mRef);
      if (!snap.exists) return null;
      const d = snap.data();
      if (d.pushedAt) return { skip: "already" };
      const created = d.createdAt && d.createdAt.toMillis ? d.createdAt.toMillis() : 0;
      if (!created || Date.now() - created > 5 * 60 * 1000) return { skip: "too-old" };
      tx.update(mRef, { pushedAt: admin.firestore.FieldValue.serverTimestamp() });
      return d;
    });
    if (!msg) return res.status(404).json({ ok: false, error: "not-found" });
    if (msg.skip) return res.status(200).json({ ok: true, sent: 0, skip: msg.skip });

    const uRef = db.collection("users").doc(msg.recipientId);
    const uSnap = await uRef.get();
    if (!uSnap.exists) return res.status(200).json({ ok: true, sent: 0 });
    const u = uSnap.data();
    if (u.pushMessages === false) return res.status(200).json({ ok: true, sent: 0, skip: "muted" });

    const label = msg.type && TYPES[msg.type] ? TYPES[msg.type] : null;
    const title = label ? `Nouveau message · ${label}` : "Nouveau message anonyme";
    let body2 = "Quelqu'un vient de t'écrire. Ouvre Webnote pour le lire.";
    if (u.pushPreview !== false) {
      const t = String(msg.message || "").replace(/\s+/g, " ").trim();
      if (t) body2 = t.length > 110 ? t.slice(0, 107) + "…" : t;
    }
    const out = await sendToUser(uRef, u, { title, body: body2, url: "/inbox?source=push", tag: `wn-msg-${messageId}`, kind: "message" });
    return res.status(200).json({ ok: true, ...out });
  } catch (e) {
    console.error("notify:", e);
    return res.status(500).json({ ok: false, error: "server" });
  }
};
