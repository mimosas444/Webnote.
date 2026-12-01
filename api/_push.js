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
  let sent = 0, failed = 0; const dead = {};
  await Promise.all(subs.map(async ([id, s]) => {
    try { await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, body, { TTL: 86400, urgency: "high" }); sent++; }
    catch (e) { failed++; if (e && (e.statusCode === 404 || e.statusCode === 410)) dead["pushSubs." + id] = a.firestore.FieldValue.delete(); }
  }));
  if (Object.keys(dead).length) { try { await userRef.update(dead); } catch (e) {} }
  return { sent, failed };
}
module.exports = { init, hasAccount, sendToUser, PUB };
