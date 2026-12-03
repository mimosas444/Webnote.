// GET /api/health → état détaillé du serveur d'envoi des notifications (sans rien révéler de secret).
module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const out = { ok: false, api: true, webpush: "ok", account: "missing", firestore: "skipped", projectId: null };
  try { require("web-push"); } catch (e) { out.webpush = "missing"; }
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (raw) {
    let sa = null;
    try { sa = JSON.parse(raw); } catch (e) { try { sa = JSON.parse(Buffer.from(raw, "base64").toString("utf8")); } catch (e2) { sa = null; } }
    if (!sa) out.account = "invalid";
    else if (!sa.client_email || !sa.private_key || !sa.project_id) out.account = "incomplete";
    else {
      out.account = "ok"; out.projectId = sa.project_id;
      if (sa.project_id !== "webnote-63e2b") out.firestore = "wrong-project";
      else if (out.webpush === "ok") {
        try {
          const { init } = require("./_push"); const admin = init();
          await Promise.race([admin.firestore().collection("users").limit(1).get(), new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 6000))]);
          out.firestore = "ok";
        } catch (e) { out.firestore = String((e && (e.code || e.message)) || "error").slice(0, 80); }
      }
    }
  }
  out.ok = out.webpush === "ok" && out.account === "ok" && out.firestore === "ok";
  res.status(200).json(out);
};
