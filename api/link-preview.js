// GET /api/link-preview?url=https://...  → { url, host, title, description, image, siteName, favicon }
// Aperçu de lien pour le chat. Protégé contre les accès aux réseaux internes (SSRF), délais courts, taille limitée.
const dns = require("dns").promises;
const net = require("net");

function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const v = ip.toLowerCase();
  return v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe8") || v.startsWith("fe9") || v.startsWith("fea") || v.startsWith("feb") || v.startsWith("::ffff:");
}
async function assertPublic(u) {
  if (!/^https?:$/.test(u.protocol)) throw new Error("protocol");
  if (u.port && !["80", "443"].includes(u.port)) throw new Error("port");
  const host = u.hostname;
  if (!host || host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) throw new Error("host");
  if (net.isIP(host)) { if (isPrivateIp(host)) throw new Error("ip"); return; }
  const addrs = await dns.lookup(host, { all: true });
  if (!addrs.length || addrs.some((a) => isPrivateIp(a.address))) throw new Error("ip");
}
const dec = (s) => String(s || "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&#x27;/g, "'").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
function meta(html, keys) {
  for (const k of keys) {
    const re1 = new RegExp(`<meta[^>]+(?:property|name)=["']${k}["'][^>]*content=["']([^"']*)["']`, "i");
    const re2 = new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${k}["']`, "i");
    const m = re1.exec(html) || re2.exec(html); if (m && m[1]) return dec(m[1]);
  }
  return "";
}
async function getHtml(start) {
  let u = new URL(start);
  for (let i = 0; i < 4; i++) {
    await assertPublic(u);
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 4500);
    let r;
    try { r = await fetch(u.href, { redirect: "manual", signal: ctl.signal, headers: { "User-Agent": "Mozilla/5.0 (compatible; WebnoteLinkPreview/1.0; +https://webnote.app)", Accept: "text/html,application/xhtml+xml", "Accept-Language": "fr,en;q=0.8" } }); }
    finally { clearTimeout(t); }
    if (r.status >= 300 && r.status < 400 && r.headers.get("location")) { u = new URL(r.headers.get("location"), u); continue; }
    const type = r.headers.get("content-type") || "";
    if (!r.ok || !/text\/html|application\/xhtml/.test(type)) return { url: u, html: "" };
    const reader = r.body.getReader(); let size = 0; const chunks = [];
    while (size < 400000) { const { done, value } = await reader.read(); if (done) break; chunks.push(value); size += value.length; }
    try { reader.cancel(); } catch (e) {}
    return { url: u, html: Buffer.concat(chunks.map((c) => Buffer.from(c))).toString("utf8") };
  }
  throw new Error("redirects");
}
async function oembed(u) {
  const host = u.hostname.replace(/^www\./, "");
  let api = "";
  if (/(^|\.)youtube\.com$|^youtu\.be$/.test(host)) api = "https://www.youtube.com/oembed?format=json&url=" + encodeURIComponent(u.href);
  else if (/tiktok\.com$/.test(host)) api = "https://www.tiktok.com/oembed?url=" + encodeURIComponent(u.href);
  if (!api) return null;
  try { const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 3500); const r = await fetch(api, { signal: ctl.signal }); clearTimeout(t); if (!r.ok) return null; const j = await r.json(); return { title: dec(j.title), description: dec(j.author_name ? "Par " + j.author_name : ""), image: j.thumbnail_url || "", siteName: j.provider_name || "" }; } catch (e) { return null; }
}
module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "public, s-maxage=86400, stale-while-revalidate=604800");
  try {
    const raw = req.query && req.query.url; if (!raw || raw.length > 600) return res.status(400).json({ error: "url" });
    let u; try { u = new URL(raw); } catch (e) { return res.status(400).json({ error: "url" }); }
    await assertPublic(u);
    const host = u.hostname.replace(/^www\./, "");
    const out = { url: u.href, host, title: "", description: "", image: "", siteName: "", favicon: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64` };
    const oe = await oembed(u); if (oe) Object.assign(out, oe);
    if (!out.title) {
      const { url: fin, html } = await getHtml(u.href);
      if (html) {
        out.title = meta(html, ["og:title", "twitter:title"]) || dec((/<title[^>]*>([^<]*)<\/title>/i.exec(html) || [])[1]);
        out.description = meta(html, ["og:description", "twitter:description", "description"]);
        out.siteName = meta(html, ["og:site_name"]);
        let img = meta(html, ["og:image", "og:image:url", "twitter:image", "twitter:image:src"]);
        if (img) { try { const iu = new URL(img, fin); if (/^https?:$/.test(iu.protocol)) out.image = iu.href; } catch (e) {} }
      }
    }
    out.title = out.title.slice(0, 140); out.description = out.description.slice(0, 220);
    return res.status(200).json(out);
  } catch (e) {
    res.setHeader("Cache-Control", "public, s-maxage=300");
    return res.status(200).json({ url: String(req.query && req.query.url || ""), host: "", title: "", description: "", image: "", siteName: "", error: "unavailable" });
  }
};
