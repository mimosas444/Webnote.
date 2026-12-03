// Utilitaires serveur : Firebase Admin (lecture Firestore) + Web Push (envoi des notifications).
// Variable d'environnement UNIQUE à ajouter sur Vercel : FIREBASE_SERVICE_ACCOUNT (JSON du compte de service).
// Les clés VAPID ci-dessous sont déjà générées ; tu peux les remplacer via VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY.
const admin = require("firebase-admin");
const webpush = require("web-push");

const PUB = process.env.VAPID_PUBLIC_KEY || "BByHNp_s34qekJB92Yc-OLTkMhOZUSkvdYimFYQWxvMS1FhaZWXq6pAmlGCllx9W5N0jdHkmDL3Po3rjjZmK5Qg";
const PRIV = process.env.VAPID_PRIVATE_KEY || "yJEjZdQ22hlCG4sGeuo7XYYy_3jKqU6ELZgYm9LnGTI";
webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:contact@webnote.app", PUB, PRIV);

function hasAccount() { return !!process.env.FIREBASE_SERVICE_ACCOUNT; }
function init() {
  if (!admin.apps.length) {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT manquante");
    let sa; try { sa = JSON.parse(raw); } catch (e) { sa = JSON.parse(Buffer.from(raw, "base64").toString("utf8")); }
    if (sa.private_key) sa.private_key = sa.private_key.replace(/\\n/g, "\n");
    admin.initializeApp({ credential: admin.credential.cert(sa) });
  }
  return admin;
}

// Envoie un push à tous les appareils d'un utilisateur ; supprime ceux qui n'existent plus.
async function sendToUser(userRef, userData, payload) {
  const a = init();
  const subs = Object.entries((userData && userData.pushSubs) || {}).filter(([, s]) => s && s.endpoint && s.keys).slice(0, 15);
  if (!subs.length) return { sent: 0, failed: 0 };
  const body = JSON.stringify(payload);
  let sent = 0, failed = 0; const dead = {}, errors = [];
  await Promise.all(subs.map(async ([id, s]) => {
    let host = ""; try { host = new URL(s.endpoint).hostname; } catch (e) {}
    try { await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, body, { TTL: 86400, urgency: "high" }); sent++; }
    catch (e) {
      failed++; errors.push({ host, status: e && e.statusCode, message: String((e && (e.body || e.message)) || "").slice(0, 160) });
      console.error("push échec", host, e && e.statusCode, e && e.body);
      if (e && (e.statusCode === 404 || e.statusCode === 410)) dead["pushSubs." + id] = a.firestore.FieldValue.delete();
    }
  }));
  if (Object.keys(dead).length) { try { await userRef.update(dead); } catch (e) {} }
  return { sent, failed, errors };
}
// Heures calmes : l'utilisateur ne veut ni son ni vibration entre deux heures (dans son fuseau).
function isQuiet(u) {
  try {
    if (!u || u.quietOn !== true) return false;
    const tz = u.tz || "America/Port-au-Prince";
    const p = {}; new Intl.DateTimeFormat("en-CA", { timeZone: tz, hourCycle: "h23", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date()).forEach((x) => { p[x.type] = x.value; });
    const now = +p.hour * 60 + +p.minute, t = (v, d) => { const m = /^(\d+):(\d+)$/.exec(v || d); return +m[1] * 60 + +m[2]; };
    const a = t(u.quietFrom, "22:00"), b = t(u.quietTo, "07:00");
    return a <= b ? now >= a && now < b : now >= a || now < b;
  } catch (e) { return false; }
}
const TYPES = { confession: "Confession", crush: "Crush", honest: "Avis honnête", thought: "Pensée", compliment: "Compliment", fun: "Message fun", question: "Question", truth: "Vérité" };

// Notifie le destinataire d'un message anonyme. Réservation (bail de 60 s) → envoi → marquage « envoyé ».
// Un échec temporaire ne marque PAS le message : le cron peut le rattraper.
async function deliverMessage(messageId, maxAgeMs) {
  const admin = init(), db = admin.firestore(), FV = admin.firestore.FieldValue;
  const mRef = db.collection("messages").doc(messageId);
  const msg = await db.runTransaction(async (tx) => {
    const snap = await tx.get(mRef); if (!snap.exists) return { skip: "not-found" };
    const d = snap.data();
    if (d.pushedAt) return { skip: "already" };
    const created = d.createdAt && d.createdAt.toMillis ? d.createdAt.toMillis() : 0;
    if (!created || Date.now() - created > maxAgeMs) return { skip: "too-old" };
    const claim = d.pushClaimAt && d.pushClaimAt.toMillis ? d.pushClaimAt.toMillis() : 0;
    if (Date.now() - claim < 60000) return { skip: "in-progress" };
    tx.update(mRef, { pushClaimAt: FV.serverTimestamp() });
    return d;
  });
  if (msg.skip) return { sent: 0, skip: msg.skip };
  const uRef = db.collection("users").doc(msg.recipientId), uSnap = await uRef.get();
  if (!uSnap.exists) { await mRef.update({ pushedAt: FV.serverTimestamp() }); return { sent: 0, skip: "no-user" }; }
  const u = uSnap.data();
  if (u.pushMessages === false) { await mRef.update({ pushedAt: FV.serverTimestamp() }); return { sent: 0, skip: "muted" }; }
  const label = msg.type && TYPES[msg.type] ? TYPES[msg.type] : null;
  let body = "Quelqu'un vient de t'écrire. Ouvre Webnote pour le lire.";
  if (u.pushPreview !== false) { const t = String(msg.message || "").replace(/\s+/g, " ").trim(); if (t) body = t.length > 110 ? t.slice(0, 107) + "…" : t; }
  const out = await sendToUser(uRef, u, { title: label ? `Nouveau message · ${label}` : "Nouveau message anonyme", body, url: "/inbox?source=push", tag: `wn-msg-${messageId}`, kind: "message", silent: isQuiet(u) });
  const hasSubs = Object.keys(u.pushSubs || {}).length > 0;
  if (out.sent > 0 || !hasSubs) await mRef.update({ pushedAt: FV.serverTimestamp() });   // sinon : on laisse une chance au cron
  return out;
}
module.exports = { init, hasAccount, sendToUser, isQuiet, deliverMessage, PUB };
