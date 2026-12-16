// GET /api/cron   (header "Authorization: Bearer <CRON_SECRET>" ou ?key=<CRON_SECRET>)
// À appeler toutes les 5 minutes par un cron externe gratuit (cron-job.org). Envoie les rappels
// (note du jour, habitudes, échéances d'objectifs…) programmés par chaque utilisateur.
const { init, sendToUser, isQuiet, deliverMessage } = require("./_push");

function localParts(tz) {
  let f;
  try {
    f = new Intl.DateTimeFormat("en-CA", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short" });
  } catch (e) {
    f = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Port-au-Prince", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short" });
  }
  const p = {};
  f.formatToParts(new Date()).forEach((x) => { p[x.type] = x.value; });
  const wd = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday);
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: parseInt(p.hour, 10) * 60 + parseInt(p.minute, 10), weekday: wd };
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const secret = process.env.CRON_SECRET;
  const given = (req.headers.authorization || "").replace(/^Bearer\s+/i, "") || (req.query && req.query.key) || "";
  if (!secret || given !== secret) return res.status(401).json({ ok: false, error: "unauthorized" });

  try {
    const admin = init();
    const db = admin.firestore();
    const windowMin = Math.min(Math.max(parseInt((req.query && req.query.w) || "6", 10) || 6, 1), 30);
    // 1) Rattrapage : messages des 20 dernières minutes dont la notification n'est pas partie
    let caught = 0;
    try {
      const recent = await db.collection("messages").where("createdAt", ">=", admin.firestore.Timestamp.fromMillis(Date.now() - 20 * 60 * 1000)).get();
      for (const m of recent.docs) { if (m.data().pushedAt) continue; try { const o = await deliverMessage(m.id, 20 * 60 * 1000); caught += o.sent || 0; } catch (e) { console.warn("rattrapage", e.message); } }
    } catch (e) { console.warn("rattrapage messages", e.message); }
    // 1b) Discussions anonymes expirées (24 h par défaut)
    try { const exp = await db.collection("chats").where("expiresAt", "<", admin.firestore.Timestamp.now()).limit(60).get(); for (const d of exp.docs) { const m = await d.ref.collection("msgs").limit(450).get(); const b = db.batch(); m.docs.forEach((x) => b.delete(x.ref)); b.delete(d.ref); await b.commit(); } } catch (e) { console.warn("purge chats", e.message); }
    // 2) Rappels programmés
    const snap = await db.collection("users").where("remindersOn", "==", true).get();
    let sent = 0, users = 0;

    for (const doc of snap.docs) {
      const u = doc.data();
      if (u.pushReminders === false) continue;
      const tokens = Object.keys(u.pushSubs || {});
      const list = Array.isArray(u.reminders) ? u.reminders : [];
      if (!tokens.length || !list.length) continue;
      users++;
      const now = localParts(u.tz || "America/Port-au-Prince");
      const last = u.remLast || {};
      const updates = {};

      for (const r of list) {
        if (!r || r.enabled === false || !r.id || !/^[A-Za-z0-9_]{1,40}$/.test(r.id)) continue;
        const m = /^(\d{1,2}):(\d{2})$/.exec(r.time || "");
        if (!m) continue;
        const diff = now.minutes - (parseInt(m[1], 10) * 60 + parseInt(m[2], 10));
        if (diff < 0 || diff >= windowMin) continue;
        if (r.date) { if (r.date !== now.date) continue; }
        else if (Array.isArray(r.days) && r.days.length && !r.days.includes(now.weekday)) continue;
        if (last[r.id] === now.date) continue;

        const out = await sendToUser(doc.ref, u, {
          title: String(r.label || "Rappel Webnote").slice(0, 80),
          body: String(r.body || "Ouvre Webnote pour continuer.").slice(0, 140),
          url: r.url || "/growth",
          tag: `wn-rem-${r.id}-${now.date}`, kind: "reminder", silent: isQuiet(u)
        });
        if (out.sent > 0) { sent += out.sent; updates[`remLast.${r.id}`] = now.date; }
      }
      if (Object.keys(updates).length) { try { await doc.ref.update(updates); } catch (e) { console.warn("remLast", e); } }
    }
    return res.status(200).json({ ok: true, users, sent, caught });
  } catch (e) {
    console.error("cron:", e);
    return res.status(500).json({ ok: false, error: "server" });
  }
};
