// Conversation avec un expéditeur anonyme, sans jamais révéler son identité.
//  GET  /api/thread?t=TOKEN           (expéditeur anonyme, via son lien secret /t/TOKEN)
//  GET  /api/thread?mid=ID            (destinataire connecté, Authorization: Bearer)
//  POST /api/thread {t|mid, text}     répondre  |  {mid, action:"close"|"reopen"|"block"|"unblock"}
// Règle anti-harcèlement : l'expéditeur ne peut écrire qu'APRÈS une première réponse du destinataire.
const { init, sendToUser, isQuiet } = require("./_push");
const TOK = /^[A-Za-z0-9_-]{20,48}$/, ID = /^[A-Za-z0-9]{10,40}$/;
const ms = (t) => (t && t.toMillis ? t.toMillis() : 0);
module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const send = (c, o) => res.status(c).json(o);
  try {
    const a = init(), db = a.firestore(), FV = a.firestore.FieldValue;
    const q = req.query || {}; let body = req.body; if (typeof body === "string") { try { body = JSON.parse(body); } catch (e) { body = {}; } } body = body || {};
    let uid = null; const h = /^Bearer (.+)$/.exec(req.headers.authorization || "");
    if (h) { try { uid = (await a.auth().verifyIdToken(h[1])).uid; } catch (e) { uid = null; } }
    const tok = String(q.t || body.t || ""), mid = String(q.mid || body.mid || "");
    let mRef = null, msg = null, role = null;
    if (tok) {
      if (!TOK.test(tok)) return send(400, { ok: false, error: "bad-token" });
      const s = await db.collection("messages").where("threadToken", "==", tok).limit(1).get();
      if (s.empty) return send(404, { ok: false, error: "not-found" });
      mRef = s.docs[0].ref; msg = s.docs[0].data(); role = "anon";
    } else if (mid) {
      if (!ID.test(mid)) return send(400, { ok: false, error: "bad-id" });
      if (!uid) return send(401, { ok: false, error: "auth" });
      const s = await db.collection("messages").doc(mid).get();
      if (!s.exists || s.data().recipientId !== uid) return send(404, { ok: false, error: "not-found" });
      mRef = s.ref; msg = s.data(); role = "owner";
    } else return send(400, { ok: false, error: "missing" });

    const load = async () => (await mRef.collection("replies").orderBy("at", "asc").limit(300).get()).docs.map((d) => { const x = d.data(); return { id: d.id, from: x.from, text: x.text, at: ms(x.at) }; });
    const view = async () => {
      const replies = await load(), ownerReplied = replies.some((r) => r.from === "owner");
      return { ok: true, role, to: msg.recipientUsername || "", original: msg.message || "", at: ms(msg.createdAt), replies, closed: !!msg.threadClosed, blocked: !!msg.threadBlocked, ownerReplied,
        canReply: role === "owner" ? !msg.threadClosed : (!msg.threadClosed && !msg.threadBlocked && ownerReplied) };
    };

    if (req.method === "GET") {
      if (role === "owner" && msg.hasAnonReply) await mRef.update({ hasAnonReply: false });
      return send(200, await view());
    }
    if (req.method !== "POST") return send(405, { ok: false, error: "method" });

    const action = String(body.action || "reply");
    if (action !== "reply") {
      if (role !== "owner") return send(403, { ok: false, error: "forbidden" });
      const upd = { close: { threadClosed: true }, reopen: { threadClosed: false }, block: { threadBlocked: true, threadClosed: true }, unblock: { threadBlocked: false } }[action];
      if (!upd) return send(400, { ok: false, error: "bad-action" });
      await mRef.update(upd); msg = { ...msg, ...upd };
      return send(200, await view());
    }
    const text = String(body.text || "").replace(/\r/g, "").trim().slice(0, 600);
    if (!text) return send(400, { ok: false, error: "empty" });
    if (msg.threadClosed) return send(403, { ok: false, error: "closed" });
    if (role === "anon") {
      if (msg.threadBlocked) return send(403, { ok: false, error: "blocked" });
      const rs = await load();
      if (!rs.some((r) => r.from === "owner")) return send(403, { ok: false, error: "wait-owner" });
      if (Date.now() - ms(msg.lastAnonAt) < 15000) return send(429, { ok: false, error: "slow" });
      if (rs.filter((r) => r.from === "anon").length >= 50) return send(429, { ok: false, error: "limit" });
    }
    await mRef.collection("replies").add({ from: role === "owner" ? "owner" : "anon", text, at: FV.serverTimestamp() });
    if (role === "anon") {
      await mRef.update({ hasAnonReply: true, lastAnonAt: FV.serverTimestamp() });
      try {
        const uRef = db.collection("users").doc(msg.recipientId), us = await uRef.get();
        if (us.exists && us.data().pushMessages !== false) {
          const u = us.data(), prev = u.pushPreview === false ? "Ouvre Webnote pour lire sa réponse." : (text.length > 110 ? text.slice(0, 107) + "…" : text);
          await sendToUser(uRef, u, { title: "Réponse anonyme", body: prev, url: "/inbox?thread=" + mRef.id, tag: "wn-thr-" + mRef.id, kind: "message", silent: isQuiet(u) });
        }
      } catch (e) { console.error("thread push", e && e.message); }
    } else await mRef.update({ repliedAt: FV.serverTimestamp() });
    return send(200, await view());
  } catch (e) { console.error("thread:", e); return send(500, { ok: false, error: "server" }); }
};
