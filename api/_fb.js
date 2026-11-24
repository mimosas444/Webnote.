// Utilitaires partagés par les fonctions serveur (Vercel).
// Variable d'environnement requise : FIREBASE_SERVICE_ACCOUNT (le JSON complet du compte de service).
const admin = require("firebase-admin");

function init() {
  if (!admin.apps.length) {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT manquante");
    let sa;
    try { sa = JSON.parse(raw); } catch (e) { sa = JSON.parse(Buffer.from(raw, "base64").toString("utf8")); }
    if (sa.private_key) sa.private_key = sa.private_key.replace(/\\n/g, "\n");
    admin.initializeApp({ credential: admin.credential.cert(sa) });
  }
  return admin;
}

const DEAD_CODES = new Set([
  "messaging/registration-token-not-registered",
  "messaging/invalid-registration-token",
  "messaging/invalid-argument"
]);

// Envoie un push (données seulement : c'est sw.js qui affiche) à une liste de jetons,
// puis supprime les jetons morts du profil utilisateur.
async function sendToUser(userRef, tokens, data) {
  const a = init();
  tokens = Array.from(new Set((tokens || []).filter(Boolean))).slice(0, 20);
  if (!tokens.length) return { sent: 0, failed: 0 };
  const clean = {};
  for (const [k, v] of Object.entries(data)) clean[k] = String(v == null ? "" : v);
  const res = await a.messaging().sendEachForMulticast({
    tokens,
    data: clean,
    webpush: { headers: { Urgency: "high", TTL: "86400" } },
    android: { priority: "high" }
  });
  const dead = [];
  res.responses.forEach((r, i) => { if (!r.success && r.error && DEAD_CODES.has(r.error.code)) dead.push(tokens[i]); });
  if (dead.length) { try { await userRef.update({ fcmTokens: a.firestore.FieldValue.arrayRemove(...dead) }); } catch (e) {} }
  return { sent: res.successCount, failed: res.failureCount };
}

module.exports = { init, sendToUser };
