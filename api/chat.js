// Discussions anonymes en direct.
//  Public  : POST {action:"start"|"find"|"recover"|"send"|"sub"}  ·  GET ?t=TOKEN  ·  GET ?vapid=1
//  Proprio : (Authorization: Bearer <idToken>)  GET ?list=1  ·  GET ?c=ID  ·  POST {action:"reply"|"delete"|"close"|"reopen"|"block"|"unblock"|"settings"}
// Les infos techniques de l'expéditeur (appareil, réseau) sont HACHÉES : elles servent à retrouver une discussion
// ou à bloquer un abus, et ne sont JAMAIS montrées au destinataire.
const crypto = require("crypto");
const webpush = require("web-push");
const { init, sendToUser, isQuiet, PUB } = require("./_push");
const SALT = process.env.CHAT_SALT || "wn-chat-v1";
const H = (s) => crypto.createHash("sha256").update(String(s) + SALT).digest("hex").slice(0, 32);
const TOKEN = /^[A-Za-z0-9_-]{20,48}$/, ID = /^[A-Za-z0-9]{10,40}$/, USER = /^[A-Za-z0-9_.\-]{2,32}$/, DEV = /^[a-f0-9]{16,64}$/;
const DAY = 24 * 3600 * 1000, MAXLEN = 800;
const ms = (t) => (t && t.toMillis ? t.toMillis() : typeof t === "number" ? t : 0);
const ipOf = (req) => String(req.headers["x-forwarded-for"] || (req.socket && req.socket.remoteAddress) || "").split(",")[0].trim();
const rnd = (n, al) => { const b = crypto.randomBytes(n); let s = ""; for (let i = 0; i < n; i++) s += al[b[i] % al.length]; return s; };
const ALN = "abcdefghijklmnopqrstuvwxyz0123456789", REC = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const STAT = { "🟢": "Disponible", "🟡": "Occupé", "🔴": "Ne pas déranger", "👻": "Invisible", "🏖️": "En vacances", "💤": "Absent" };
async function statusOf(db, uid) {
  try {
    const p = await db.collection("presence").doc(uid).get(); if (!p.exists) return { k: "", label: "", online: false };
    const d = p.data(), inv = d.status === "👻", online = !inv && !!d.online && !!d.lastSeen && Date.now() - ms(d.lastSeen) < 120000;
    return { k: inv ? "" : (d.status || "🟢"), label: inv ? "" : (STAT[d.status || "🟢"] || ""), online };
  } catch (e) { return { k: "", label: "", online: false }; }
}
function uaInfo(ua) { ua = String(ua || ""); return { browser: /Edg\//.test(ua) ? "Edge" : /OPR\/|Opera/.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Autre", os: /Android/.test(ua) ? "Android" : /iPhone|iPad|iOS/.test(ua) ? "iOS" : /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "Autre", mobile: /Mobi|Android|iPhone/.test(ua) }; }

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const send = (c, o) => res.status(c).json(o);
  try {
    const a = init(), db = a.firestore(), FV = a.firestore.FieldValue, TS = a.firestore.Timestamp, col = db.collection("chats"), now = Date.now();
    let body = req.body; if (typeof body === "string") { try { body = JSON.parse(body); } catch (e) { body = {}; } } body = body || {};
    const q = req.query || {}, action = String(body.action || q.action || "");
    if (q.vapid) return send(200, { ok: true, key: PUB });

    let uid = null, email = null; const hdr = /^Bearer (.+)$/.exec(req.headers.authorization || "");
    if (hdr) { try { const d = await a.auth().verifyIdToken(hdr[1]); uid = d.uid; email = d.email; } catch (e) {} }

    const live = (c) => !(c.expiresAt && ms(c.expiresAt) < now);
    const purge = async (ref) => { try { const s = await ref.collection("msgs").limit(450).get(); const b = db.batch(); s.docs.forEach((d) => b.delete(d.ref)); b.delete(ref); await b.commit(); } catch (e) {} };
    const msgsOf = async (ref) => (await ref.collection("msgs").orderBy("at", "asc").limit(500).get()).docs.map((d) => { const x = d.data(); return { id: d.id, from: x.from, text: x.text, at: ms(x.at), replyTo: x.replyTo || null }; });
    const ownerByName = async (name) => {
      name = String(name || "").trim().replace(/^@/, ""); if (!USER.test(name)) return null;
      for (const n of [name, name.toLowerCase()]) { const s = await db.collection("users").where("username", "==", n).limit(1).get(); if (!s.empty) return { id: s.docs[0].id, ref: s.docs[0].ref, d: s.docs[0].data() }; }
      return null;
    };
    const cleanSig = (s) => { s = s || {}; return { lang: String(s.lang || "").slice(0, 12), langs: String(s.langs || "").slice(0, 40), tz: String(s.tz || "").slice(0, 40), screen: String(s.screen || "").slice(0, 24), touch: !!s.touch, gpu: String(s.gpu || "").slice(0, 70), fonts: Number(s.fonts) || 0, cores: Number(s.cores) || 0, mem: Number(s.mem) || 0, conn: String(s.conn || "").slice(0, 12), dark: !!s.dark }; };
    const rollExpiry = (c) => (c.expiresAt ? { expiresAt: TS.fromMillis(now + DAY) } : {});
    const quoteOf = async (ref) => {
      const id = String(body.replyTo || ""); if (!ID.test(id)) return null;
      try { const s = await ref.collection("msgs").doc(id).get(); if (!s.exists) return null; const x = s.data(); const t = String(x.text || "").replace(/\s+/g, " ").trim(); return { id, from: x.from, text: t.length > 90 ? t.slice(0, 88) + "…" : t }; } catch (e) { return null; }
    };
    const textOf = () => String(body.text || "").replace(/\r/g, "").trim().slice(0, MAXLEN);

    /* ───────────── Côté PUBLIC (expéditeur anonyme) ───────────── */
    if (action === "info") {
      const o = await ownerByName(body.owner || q.o); if (!o) return send(404, { ok: false, error: "owner" });
      const ph = String(o.d.photoURL || ""); const photo = /^(https:\/\/|data:image\/(jpeg|png|webp);base64,)/.test(ph) && ph.length < 90000 ? ph : "";
      return send(200, { ok: true, owner: o.d.username || "", photo, open: o.d.anonChatOpen !== false, ephemeral: o.d.anonChatEphemeral !== false, status: await statusOf(db, o.id), welcome: String(o.d.anonChatWelcome || "").slice(0, 160) });
    }
    if (action === "find" || action === "recover" || action === "start") {
      const o = await ownerByName(body.owner); if (!o) return send(404, { ok: false, error: "owner" });
      const dev = DEV.test(String(body.device || "")) ? String(body.device) : "", dkey = H(dev + "|" + ipOf(req));
      const brw = DEV.test(String(body.browser || "")) ? String(body.browser) : "", bkey = brw ? H("b:" + brw + "|" + ipOf(req)) : "";
      const okc = (d) => { const x = d.data(); return live(x) && !x.closed && !x.blocked; };
      if (action === "find") {
        // même navigateur (même sans cookies, même en navigation privée) : reprise automatique
        if (bkey) { const s = await col.where("ownerUid", "==", o.id).where("browserKey", "==", bkey).limit(5).get(), l = s.docs.filter(okc); if (l.length === 1) return send(200, { ok: true, auto: true, token: l[0].data().token, alias: l[0].data().alias }); }
        // autre navigateur du même appareil : on signale seulement qu'une discussion existe (code requis)
        if (!dev) return send(200, { ok: true, count: 0 });
        const s2 = await col.where("ownerUid", "==", o.id).where("deviceKey", "==", dkey).limit(10).get();
        return send(200, { ok: true, count: s2.docs.filter(okc).length });
      }
      if (action === "recover") {
        const code = String(body.code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
        if (code.length < 8) return send(400, { ok: false, error: "code" });
        const s = await col.where("ownerUid", "==", o.id).where("recHash", "==", H("rec:" + code)).limit(1).get();
        if (s.empty || !live(s.docs[0].data())) return send(404, { ok: false, error: "code" });
        return send(200, { ok: true, token: s.docs[0].data().token });
      }
      // start
      const text = textOf(); if (!text) return send(400, { ok: false, error: "empty" });
      if (o.d.anonChatOpen === false) return send(403, { ok: false, error: "closed" });
      const bk = o.d.blockedKeys || []; if (bk.includes(dkey) || (bkey && bk.includes(bkey))) return send(403, { ok: false, error: "blocked" });
      if (!body.fresh && bkey) { const s = await col.where("ownerUid", "==", o.id).where("browserKey", "==", bkey).limit(5).get(), l = s.docs.filter(okc); if (l.length) return send(200, { ok: true, resumed: true, token: l[0].data().token, alias: l[0].data().alias, code: "" }); }
      const ih = H("ip:" + ipOf(req)), recent = await col.where("ipHash", "==", ih).limit(30).get();
      if (recent.docs.filter((d) => ms(d.data().createdAt) > now - 3600e3).length >= 6) return send(429, { ok: false, error: "slow" });
      if (recent.docs.filter((d) => d.data().ownerUid === o.id && live(d.data()) && !d.data().closed).length >= 3) return send(429, { ok: false, error: "many" });
      const token = rnd(24, ALN), code = rnd(8, REC), alias = "Anonyme " + rnd(4, "0123456789"), eph = o.d.anonChatEphemeral !== false, ref = col.doc();
      await ref.set({ ownerUid: o.id, ownerUsername: o.d.username || "", token, recHash: H("rec:" + code), alias, deviceKey: dkey, deviceHash: H(dev), ipHash: ih,
        browserKey: bkey, ua: uaInfo(req.headers["user-agent"]), uaRaw: String(req.headers["user-agent"] || "").slice(0, 240), country: String(req.headers["x-vercel-ip-country"] || ""), region: String(req.headers["x-vercel-ip-country-region"] || "").slice(0, 20), city: (() => { try { return decodeURIComponent(String(req.headers["x-vercel-ip-city"] || "")).slice(0, 60); } catch (e) { return ""; } })(), sig: cleanSig(body.sig), createdAt: FV.serverTimestamp(), lastAt: FV.serverTimestamp(), lastText: text.slice(0, 120), lastFrom: "anon",
        expiresAt: eph ? TS.fromMillis(now + DAY) : null, closed: false, blocked: false, unreadOwner: 1, unreadAnon: 0, count: 1 });
      await ref.collection("msgs").add({ from: "anon", text, at: FV.serverTimestamp() });
      try { if (o.d.pushMessages !== false) await sendToUser(o.ref, o.d, { title: "Nouvelle discussion anonyme", body: text.length > 110 ? text.slice(0, 107) + "…" : text, url: "/discussions?c=" + ref.id, tag: "wn-chat-" + ref.id, kind: "message", silent: isQuiet(o.d) }); } catch (e) {}
      return send(200, { ok: true, token, code, alias, expiresAt: eph ? now + DAY : null });
    }

    if (q.t || body.t) {
      const tok = String(q.t || body.t); if (!TOKEN.test(tok)) return send(400, { ok: false, error: "token" });
      const s = await col.where("token", "==", tok).limit(1).get(); if (s.empty) return send(404, { ok: false, error: "gone" });
      const ref = s.docs[0].ref, c = s.docs[0].data();
      if (!live(c)) { await purge(ref); return send(410, { ok: false, error: "expired" }); }
      let ownerPhoto = ""; try { const os = await db.collection("users").doc(c.ownerUid).get(); const ph = String((os.exists && os.data().photoURL) || ""); if (/^(https:\/\/|data:image\/(jpeg|png|webp);base64,)/.test(ph) && ph.length < 90000) ownerPhoto = ph; } catch (e) {}
      const ownerStatus = await statusOf(db, c.ownerUid);
      const view = async () => ({ ok: true, role: "anon", owner: c.ownerUsername, ownerPhoto, ownerStatus, alias: c.alias, msgs: await msgsOf(ref), closed: !!c.closed, blocked: !!c.blocked, expiresAt: ms(c.expiresAt) || null, canWrite: !c.closed && !c.blocked, hasSub: !!c.anonSub, typing: now - ms(c.typingOwnerAt) < 6000, peerSeenAt: ms(c.ownerSeenAt) });
      if (req.method === "GET") { if (c.unreadAnon || (c.lastFrom === "owner" && ms(c.anonSeenAt) < ms(c.lastAt))) await ref.update({ unreadAnon: 0, anonSeenAt: FV.serverTimestamp() }); return send(200, await view()); }
      if (action === "typing") { await ref.update({ typingAnonAt: FV.serverTimestamp() }); return send(200, { ok: true }); }
      if (action === "delmsg") {
        const mid = String(body.m || ""); if (!ID.test(mid)) return send(400, { ok: false, error: "id" });
        const mr = ref.collection("msgs").doc(mid), ms0 = await mr.get(); if (!ms0.exists || ms0.data().from !== "anon") return send(403, { ok: false, error: "forbidden" });
        await mr.delete(); return send(200, await view());
      }
      if (action === "sub") {
        const sub = body.sub || {}; if (!/^https:\/\//.test(String(sub.endpoint || "")) || !sub.keys || !sub.keys.p256dh || !sub.keys.auth) return send(400, { ok: false, error: "sub" });
        await ref.update({ anonSub: { endpoint: String(sub.endpoint).slice(0, 600), keys: { p256dh: String(sub.keys.p256dh), auth: String(sub.keys.auth) } } }); return send(200, { ok: true });
      }
      if (action === "send") {
        const text = textOf(); if (!text) return send(400, { ok: false, error: "empty" });
        if (c.closed || c.blocked) return send(403, { ok: false, error: "closed" });
        if (now - ms(c.lastAnonAt) < 1500) return send(429, { ok: false, error: "slow" });
        if ((c.count || 0) >= 500) return send(429, { ok: false, error: "limit" });
        const rq = await quoteOf(ref);
        await ref.collection("msgs").add({ from: "anon", text, at: FV.serverTimestamp(), ...(rq ? { replyTo: rq } : {}) });
        const wasUnread = c.unreadOwner || 0;
        await ref.update({ lastAt: FV.serverTimestamp(), lastAnonAt: FV.serverTimestamp(), lastText: text.slice(0, 120), lastFrom: "anon", count: FV.increment(1), unreadOwner: FV.increment(1), ...rollExpiry(c) });
        if (!wasUnread || now - ms(c.lastPushAt) > 60000) {
          try { const uRef = db.collection("users").doc(c.ownerUid), us = await uRef.get();
            if (us.exists && us.data().pushMessages !== false) { await sendToUser(uRef, us.data(), { title: c.alias, body: text.length > 110 ? text.slice(0, 107) + "…" : text, url: "/discussions?c=" + ref.id, tag: "wn-chat-" + ref.id, kind: "message", silent: isQuiet(us.data()) }); await ref.update({ lastPushAt: FV.serverTimestamp() }); } } catch (e) {}
        }
        c.count = (c.count || 0) + 1; return send(200, await view());
      }
      return send(400, { ok: false, error: "action" });
    }

    /* ───────────── Côté PROPRIÉTAIRE ───────────── */
    if (!uid) return send(401, { ok: false, error: "auth" });
    const uRef = db.collection("users").doc(uid), uSnap = await uRef.get(), ud = uSnap.exists ? uSnap.data() : {};
    const settings = { ephemeral: ud.anonChatEphemeral !== false, open: ud.anonChatOpen !== false, username: ud.username || "", welcome: String(ud.anonChatWelcome || ""), quick: Array.isArray(ud.anonQuick) ? ud.anonQuick.slice(0, 5) : [] };
    if (req.method === "GET" && q.list) {
      const s = await col.where("ownerUid", "==", uid).limit(120).get(), items = [];
      for (const d of s.docs) { const c = d.data(); if (!live(c)) { purge(d.ref); continue; } items.push({ id: d.id, alias: c.alias, lastText: c.lastText || "", lastFrom: c.lastFrom || "", lastAt: ms(c.lastAt), pinned: !!c.pinned, unread: c.unreadOwner || 0, expiresAt: ms(c.expiresAt) || null, closed: !!c.closed, blocked: !!c.blocked, count: c.count || 0 }); }
      items.sort((x, y) => y.lastAt - x.lastAt);
      return send(200, { ok: true, items, settings, now });
    }
    if (action === "settings") {
      const upd = {}; if (typeof body.ephemeral === "boolean") upd.anonChatEphemeral = body.ephemeral; if (typeof body.open === "boolean") upd.anonChatOpen = body.open;
      if (typeof body.welcome === "string") upd.anonChatWelcome = body.welcome.replace(/\s+/g, " ").trim().slice(0, 160);
      if (Array.isArray(body.quick)) upd.anonQuick = body.quick.map((x) => String(x || "").replace(/\s+/g, " ").trim().slice(0, 120)).filter(Boolean).slice(0, 5);
      if (!Object.keys(upd).length) return send(400, { ok: false, error: "empty" });
      await uRef.set(upd, { merge: true });
      if (typeof body.ephemeral === "boolean") { const s = await col.where("ownerUid", "==", uid).limit(120).get(); const b = db.batch(); s.docs.forEach((d) => b.update(d.ref, { expiresAt: body.ephemeral ? TS.fromMillis(Math.max(now, ms(d.data().lastAt)) + DAY) : null })); await b.commit(); }
      return send(200, { ok: true, settings: { ...settings, ...(typeof body.ephemeral === "boolean" ? { ephemeral: body.ephemeral } : {}), ...(typeof body.open === "boolean" ? { open: body.open } : {}), ...(upd.anonChatWelcome !== undefined ? { welcome: upd.anonChatWelcome } : {}), ...(upd.anonQuick ? { quick: upd.anonQuick } : {}) } });
    }
    const cid = String(q.c || body.c || ""); if (!ID.test(cid)) return send(400, { ok: false, error: "id" });
    const ref = col.doc(cid), s = await ref.get(); if (!s.exists || s.data().ownerUid !== uid) return send(404, { ok: false, error: "not-found" });
    let c = s.data(); if (!live(c)) { await purge(ref); return send(410, { ok: false, error: "expired" }); }
    const view = async () => ({ ok: true, role: "owner", alias: c.alias, msgs: await msgsOf(ref), closed: !!c.closed, blocked: !!c.blocked, expiresAt: ms(c.expiresAt) || null, settings, typing: now - ms(c.typingAnonAt) < 6000, peerSeenAt: ms(c.anonSeenAt), pinned: !!c.pinned });
    if (req.method === "GET") { if (c.unreadOwner || (c.lastFrom === "anon" && ms(c.ownerSeenAt) < ms(c.lastAt))) await ref.update({ unreadOwner: 0, ownerSeenAt: FV.serverTimestamp() }); return send(200, await view()); }
    if (action === "typing") { await ref.update({ typingOwnerAt: FV.serverTimestamp() }); return send(200, { ok: true }); }
    if (action === "pin") { await ref.update({ pinned: !c.pinned }); c = { ...c, pinned: !c.pinned }; return send(200, await view()); }
    if (action === "delmsg") {
      const mid = String(body.m || ""); if (!ID.test(mid)) return send(400, { ok: false, error: "id" });
      const mr = ref.collection("msgs").doc(mid), ms0 = await mr.get(); if (!ms0.exists) return send(404, { ok: false, error: "not-found" });
      await mr.delete(); return send(200, await view());
    }
    if (action === "delete") { await purge(ref); return send(200, { ok: true, deleted: true }); }
    if (["close", "reopen", "block", "unblock"].includes(action)) {
      const upd = { close: { closed: true }, reopen: { closed: false }, block: { closed: true, blocked: true }, unblock: { blocked: false } }[action];
      await ref.update(upd); if (action === "block") await uRef.set({ blockedKeys: FV.arrayUnion(...[c.deviceKey, c.browserKey].filter(Boolean)) }, { merge: true });
      if (action === "unblock") await uRef.set({ blockedKeys: FV.arrayRemove(...[c.deviceKey, c.browserKey].filter(Boolean)) }, { merge: true });
      c = { ...c, ...upd }; return send(200, await view());
    }
    if (action === "reply") {
      const text = textOf(); if (!text) return send(400, { ok: false, error: "empty" }); if (c.closed) return send(403, { ok: false, error: "closed" });
      const rq = await quoteOf(ref);
      await ref.collection("msgs").add({ from: "owner", text, at: FV.serverTimestamp(), ...(rq ? { replyTo: rq } : {}) });
      await ref.update({ lastAt: FV.serverTimestamp(), lastText: text.slice(0, 120), lastFrom: "owner", count: FV.increment(1), unreadAnon: FV.increment(1), ...rollExpiry(c) });
      if (c.anonSub) {
        try { await webpush.sendNotification(c.anonSub, JSON.stringify({ title: "@" + (ud.username || "Quelqu'un") + " t'a répondu", body: text.length > 110 ? text.slice(0, 107) + "…" : text, url: "/discussion?t=" + c.token, tag: "wn-chatr-" + cid, kind: "message" }), { TTL: 86400, urgency: "high" }); }
        catch (e) { if (e && (e.statusCode === 404 || e.statusCode === 410)) await ref.update({ anonSub: FV.delete() }); }
      }
      return send(200, await view());
    }
    return send(400, { ok: false, error: "action" });
  } catch (e) { console.error("chat:", e); return send(500, { ok: false, error: "server" }); }
};
