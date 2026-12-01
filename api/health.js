// GET /api/health → { ok } : le serveur d'envoi des notifications est-il prêt ?
const { hasAccount, PUB } = require("./_push");
module.exports = (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.status(200).json({ ok: hasAccount(), account: hasAccount(), vapid: !!PUB });
};
