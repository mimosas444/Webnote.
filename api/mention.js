// POST /api/mention  { gid, mid }  (Authorization: Bearer <idToken>)
// Notifie par push (même app fermée) les personnes taguées dans un message du chat global ou d'un groupe.
const { init, sendToUser, isQuiet } = require("./_push");
const ADMIN_EMAIL = "kennysauvegardej3@gmail.com";
const ID = /^[A-Za-z0-9]{10,40}$/;
module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "method" });
  try {
    const a = init(), db = a.firestore(), FV = a.firestore.FieldValue;
    const m = /^Bearer (.+)$/.exec(req.headers.authorization || "");
    if (!m) return res.status(401).json({ ok: false, error: "auth" });
    let dec; try { dec = await a.auth().verifyIdToken(m[1]); } catch (e) { return res.status(401).json({ ok: false, error: "auth" }); }
    let body = req.body; if (typeof body === "string") { try { body = JSON.parse(body); } catch (e) { body = {}; } } body = body || {};
    const gid = String(body.gid || ""), mid = String(body.mid || "");
    if (!ID.test(mid) || (gid && !ID.test(gid))) return res.status(400).json({ ok: false, error: "bad-id" });
    const mRef = gid ? db.collection("groups").doc(gid).collection("messages").doc(mid) : db.collection("groupChat").doc(mid);
    const ms = await mRef.get(); if (!ms.exists) return res.status(404).json({ ok: false, error: "not-found" });
    const msg = ms.data();
    if (msg.senderId !== dec.uid) return res.status(403).json({ ok: false, error: "forbidden" });
    const created = msg.createdAt && msg.createdAt.toMillis ? msg.createdAt.toMillis() : 0;
    if (!created || Date.now() - created > 3 * 60 * 1000) return res.status(200).json({ ok: true, sent: 0, skip: "too-old" });
    if (msg.mentionPushedAt) return res.status(200).json({ ok: true, sent: 0, skip: "already" });
    let group = null;
    if (gid) {
      const gs = await db.collection("groups").doc(gid).get(); if (!gs.exists) return res.status(404).json({ ok: false, error: "no-group" });
      group = gs.data(); if (!(group.members || []).includes(dec.uid)) return res.status(403).json({ ok: false, error: "not-member" });
    }
    const targets = new Set((msg.mentions || []).filter((x) => typeof x === "string").slice(0, 30));
    if (msg.mentionAll === true && group && (group.ownerId === dec.uid || (group.admins || []).includes(dec.uid) || dec.email === ADMIN_EMAIL)) (group.members || []).forEach((x) => targets.add(x));
    targets.delete(dec.uid);
    const list = [...targets].filter((x) => !group || (group.members || []).includes(x)).slice(0, 80);
    if (!list.length) return res.status(200).json({ ok: true, sent: 0, skip: "no-target" });
    await mRef.update({ mentionPushedAt: FV.serverTimestamp() });
    const where = group ? group.name : "Salon global";
    const text = String(msg.content || "").replace(/\s+/g, " ").trim();
    const preview = text.length > 110 ? text.slice(0, 107) + "…" : text;
    const url = "/dashboard?open=" + (gid || "global") + "&m=" + mid;
    let sent = 0;
    await Promise.all(list.map(async (uid) => {
      try {
        const uRef = db.collection("users").doc(uid), us = await uRef.get(); if (!us.exists) return;
        const u = us.data(); if (u.pushMentions === false) return;
        const out = await sendToUser(uRef, u, { title: (msg.senderName || "Quelqu'un") + " t'a mentionné · " + where, body: preview || "Ouvre Webnote pour voir le message.", url, tag: "wn-mention-" + mid, kind: "mention", silent: isQuiet(u) });
        sent += out.sent || 0;
      } catch (e) { console.error("mention push", e && e.message); }
    }));
    return res.status(200).json({ ok: true, sent });
  } catch (e) { console.error("mention:", e); return res.status(500).json({ ok: false, error: "server" }); }
};
