// ═══════════════════════════════════════════════════════════════════
//  WEBNOTE — wn-push.js  ·  Notifications PUSH (standard Web Push + VAPID)
//  Fonctionne sur Android/Chrome/Edge/Samsung/Firefox, ordinateur, et iPhone (app installée, iOS 16.4+).
//  Aucune clé à créer : la clé publique ci-dessous est déjà fournie.
// ═══════════════════════════════════════════════════════════════════
import { doc, setDoc, updateDoc, deleteField } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

export const VAPID_PUBLIC_KEY = "BByHNp_s34qekJB92Yc-OLTkMhOZUSkvdYimFYQWxvMS1FhaZWXq6pAmlGCllx9W5N0jdHkmDL3Po3rjjZmK5Qg";
export const ICON = "/icons/icon-192.png";
const LS_PREF = "wn-push-pref";   // "1" | "0"
const LS_SUB = "wn-push-subid";

const b64uToBytes = (s) => { const p = "=".repeat((4 - (s.length % 4)) % 4); const b = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(b, (c) => c.charCodeAt(0)); };
async function subId(endpoint) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(endpoint));
  return Array.from(new Uint8Array(d)).slice(0, 10).map((x) => x.toString(16).padStart(2, "0")).join("");
}

export function pushSupported() {
  return typeof Notification !== "undefined" && "serviceWorker" in navigator && "PushManager" in window;
}
/** unsupported | denied | off | on */
export async function pushStatus() {
  if (!pushSupported()) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  if (Notification.permission === "granted" && localStorage.getItem(LS_PREF) !== "0") {
    try { const reg = await navigator.serviceWorker.getRegistration("/"); const sub = reg && (await reg.pushManager.getSubscription()); if (sub) return "on"; } catch (e) {}
  }
  return "off";
}

async function getReg() {
  let reg = await navigator.serviceWorker.getRegistration("/");
  if (!reg) reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  await navigator.serviceWorker.ready;
  return reg;
}
async function subscribe(reg) {
  let sub = await reg.pushManager.getSubscription();
  if (sub) {
    // Si la clé du serveur a changé, on se réabonne proprement
    const cur = sub.options && sub.options.applicationServerKey ? btoa(String.fromCharCode(...new Uint8Array(sub.options.applicationServerKey))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : VAPID_PUBLIC_KEY;
    if (cur !== VAPID_PUBLIC_KEY) { try { await sub.unsubscribe(); } catch (e) {} sub = null; }
  }
  return sub || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToBytes(VAPID_PUBLIC_KEY) });
}
async function saveSub(db, uid, sub) {
  const j = sub.toJSON(); const id = await subId(j.endpoint);
  const entry = { endpoint: j.endpoint, keys: j.keys, ua: (navigator.userAgent || "").slice(0, 120), at: Date.now() };
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Port-au-Prince";
  const ref = doc(db, "users", uid);
  await setDoc(ref, { pushSubs: { [id]: entry }, tz }, { merge: true });
  localStorage.setItem(LS_SUB, id);
}

/** Demande la permission + enregistre l'appareil. Retourne { ok, reason } */
export async function enablePush(db, uid) {
  if (!pushSupported()) return { ok: false, reason: "unsupported" };
  try {
    let perm = Notification.permission;
    if (perm === "default") perm = await Notification.requestPermission();
    if (perm !== "granted") return { ok: false, reason: perm === "denied" ? "denied" : "dismissed" };
    const reg = await getReg();
    const sub = await subscribe(reg);
    await saveSub(db, uid, sub);
    localStorage.setItem(LS_PREF, "1");
    return { ok: true };
  } catch (e) {
    console.error("[wn-push] enablePush", e);
    return { ok: false, reason: "error", error: e };
  }
}
export async function disablePush(db, uid) {
  localStorage.setItem(LS_PREF, "0");
  try {
    const reg = await navigator.serviceWorker.getRegistration("/");
    const sub = reg && (await reg.pushManager.getSubscription());
    const id = localStorage.getItem(LS_SUB) || (sub ? await subId(sub.endpoint) : null);
    if (id) { try { await updateDoc(doc(db, "users", uid), { ["pushSubs." + id]: deleteField() }); } catch (e) {} }
    if (sub) await sub.unsubscribe();
  } catch (e) { console.warn("[wn-push] disablePush", e); }
}
/** À chaque chargement : garde l'abonnement à jour sans rien demander. */
export async function syncPush(db, uid) {
  try {
    if (!pushSupported() || Notification.permission !== "granted" || localStorage.getItem(LS_PREF) === "0") return;
    const reg = await getReg(); const sub = await subscribe(reg);
    const id = await subId(sub.endpoint);
    if (localStorage.getItem(LS_SUB) !== id || Date.now() - (+localStorage.getItem("wn-push-synced") || 0) > 6 * 864e5) { await saveSub(db, uid, sub); localStorage.setItem("wn-push-synced", String(Date.now())); }
  } catch (e) { console.warn("[wn-push] sync", e); }
}
export async function listenForeground() { /* géré par le service worker + wn-app (bannière intégrée) */ }

/** Le serveur d'envoi est-il prêt ? (mis en cache 10 min) */
export async function serverReady() {
  try {
    const c = JSON.parse(sessionStorage.getItem("wn-health") || "null");
    if (c && Date.now() - c.t < 600000) return c.ok;
    const r = await fetch("/api/health", { cache: "no-store" }); const j = await r.json();
    sessionStorage.setItem("wn-health", JSON.stringify({ t: Date.now(), ok: !!j.ok })); return !!j.ok;
  } catch (e) { return false; }
}
export async function showLocal(title, options = {}) {
  try {
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return false;
    const reg = await navigator.serviceWorker.getRegistration("/");
    const opts = { icon: ICON, badge: "/icons/badge-96.png", vibrate: [100, 50, 100], ...options };
    if (reg) { await reg.showNotification(title, opts); return true; }
    new Notification(title, opts); return true;
  } catch (e) { return false; }
}
export async function savePushPrefs(db, uid, prefs) {
  try { await updateDoc(doc(db, "users", uid), prefs); } catch (e) { await setDoc(doc(db, "users", uid), prefs, { merge: true }); }
}
