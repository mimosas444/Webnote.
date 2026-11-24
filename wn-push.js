// ═══════════════════════════════════════════════════════════════════
//  WEBNOTE — wn-push.js
//  Notifications PUSH (fonctionnent même app fermée / navigateur fermé)
//  via Firebase Cloud Messaging + le service worker /sw.js
//
//  ⚠️ UNE SEULE CHOSE À CONFIGURER ICI : la clé VAPID.
//  Firebase Console → Paramètres du projet → Cloud Messaging →
//  "Certificats Web Push" → "Générer une paire de clés" → colle la clé publique ci-dessous.
// ═══════════════════════════════════════════════════════════════════
import { getApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getMessaging, getToken, deleteToken, onMessage, isSupported } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-messaging.js";
import { doc, setDoc, updateDoc, arrayUnion, arrayRemove, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

export const VAPID_KEY = "COLLE_ICI_TA_CLE_VAPID";
export const ICON = "https://i.postimg.cc/K8pBvfp5/file-000000007e8481f7b4efe1e8e7ba5484.png";

const configured = () => VAPID_KEY && !VAPID_KEY.startsWith("COLLE_ICI");
const LS_PREF = "wn-push-pref"; // "1" | "0"

let _supported = null;
export async function pushSupported() {
  if (_supported !== null) return _supported;
  try {
    _supported = !!(typeof Notification !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && await isSupported());
  } catch { _supported = false; }
  return _supported;
}

// Statut lisible : unsupported | unconfigured | denied | off | on
export async function pushStatus() {
  if (!(await pushSupported())) return "unsupported";
  if (!configured()) return "unconfigured";
  if (Notification.permission === "denied") return "denied";
  if (Notification.permission === "granted" && localStorage.getItem(LS_PREF) !== "0") return "on";
  return "off";
}

async function getReg() {
  let reg = await navigator.serviceWorker.getRegistration("/");
  if (!reg) reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  await navigator.serviceWorker.ready;
  return reg;
}

async function fetchToken() {
  const reg = await getReg();
  const messaging = getMessaging(getApp());
  return getToken(messaging, { vapidKey: VAPID_KEY, serviceWorkerRegistration: reg });
}

async function saveToken(db, uid, token) {
  const ref = doc(db, "users", uid);
  const payload = { fcmTokens: arrayUnion(token), pushUpdatedAt: serverTimestamp(), tz: Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Port-au-Prince" };
  try { await updateDoc(ref, payload); } catch { await setDoc(ref, payload, { merge: true }); }
}

// Demande la permission + enregistre l'appareil. Retourne { ok, reason }
export async function enablePush(db, uid) {
  if (!(await pushSupported())) return { ok: false, reason: "unsupported" };
  if (!configured()) return { ok: false, reason: "unconfigured" };
  try {
    let perm = Notification.permission;
    if (perm === "default") perm = await Notification.requestPermission();
    if (perm !== "granted") return { ok: false, reason: perm === "denied" ? "denied" : "dismissed" };
    const token = await fetchToken();
    if (!token) return { ok: false, reason: "no-token" };
    await saveToken(db, uid, token);
    localStorage.setItem(LS_PREF, "1");
    localStorage.setItem("wn-push-token", token);
    return { ok: true };
  } catch (e) {
    console.error("[wn-push] enablePush", e);
    return { ok: false, reason: "error", error: e };
  }
}

export async function disablePush(db, uid) {
  localStorage.setItem(LS_PREF, "0");
  try {
    const token = localStorage.getItem("wn-push-token");
    if (token) { try { await updateDoc(doc(db, "users", uid), { fcmTokens: arrayRemove(token) }); } catch {} }
    try { await deleteToken(getMessaging(getApp())); } catch {}
    localStorage.removeItem("wn-push-token");
  } catch (e) { console.warn("[wn-push] disablePush", e); }
}

// À appeler à chaque chargement : garde le jeton à jour sans rien demander à l'utilisateur.
export async function syncPush(db, uid) {
  try {
    if (!(await pushSupported()) || !configured()) return;
    if (Notification.permission !== "granted" || localStorage.getItem(LS_PREF) === "0") return;
    const token = await fetchToken();
    if (!token) return;
    if (localStorage.getItem("wn-push-token") !== token) await saveToken(db, uid, token);
    localStorage.setItem("wn-push-token", token);
  } catch (e) { console.warn("[wn-push] sync", e); }
}

// Pendant que la page est ouverte, FCM n'affiche rien tout seul : on affiche via le service worker.
export async function listenForeground() {
  try {
    if (!(await pushSupported()) || !configured()) return;
    onMessage(getMessaging(getApp()), async (payload) => {
      const d = payload.data || {};
      const reg = await navigator.serviceWorker.getRegistration("/");
      if (!reg || Notification.permission !== "granted") return;
      reg.showNotification(d.title || "Webnote", {
        body: d.body || "", icon: ICON, badge: ICON, tag: d.tag || undefined,
        data: { url: d.url || "/inbox" }, vibrate: [100, 50, 100]
      });
    });
  } catch (e) { console.warn("[wn-push] foreground", e); }
}

// Notification locale de secours (page ouverte, sans push serveur)
export async function showLocal(title, options = {}) {
  try {
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return false;
    const reg = await navigator.serviceWorker.getRegistration("/");
    const opts = { icon: ICON, badge: ICON, vibrate: [100, 50, 100], ...options };
    if (reg) { await reg.showNotification(title, opts); return true; }
    new Notification(title, opts); return true;
  } catch { return false; }
}

// Préférences d'affichage (sauvegardées dans users/{uid}, lues par le serveur)
export async function savePushPrefs(db, uid, prefs) {
  try { await updateDoc(doc(db, "users", uid), prefs); } catch { await setDoc(doc(db, "users", uid), prefs, { merge: true }); }
}
