// POST /api/notify  { messageId }
// Appelé par la page d'envoi juste après la création d'un message anonyme → push immédiat au destinataire.
// Sécurité : le message doit exister, être récent (5 min) et n'est notifié qu'une seule fois.
const { deliverMessage } = require("./_push");
module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "method" });
  try {
    let body = req.body; if (typeof body === "string") { try { body = JSON.parse(body); } catch (e) { body = {}; } }
    const id = body && body.messageId;
    if (typeof id !== "string" || !/^[A-Za-z0-9]{10,40}$/.test(id)) return res.status(400).json({ ok: false, error: "bad-id" });
    const out = await deliverMessage(id, 5 * 60 * 1000);
    return res.status(200).json({ ok: true, sent: out.sent || 0, skip: out.skip || null });
  } catch (e) {
    console.error("notify:", e); return res.status(500).json({ ok: false, error: "server" });
  }
};
