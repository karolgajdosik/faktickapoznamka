// Writes dist/sitemap.xml from the built pages (one URL per index.html; 404 excluded).
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const SITE = "https://faktickapoznamka.sk";
const urls = [];
const walk = (d) => {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (f === "index.html") urls.push("/" + p.slice(5, -10).replace(/\\/g, "/"));
  }
};
walk("dist");
for (let i = urls.length - 1; i >= 0; i--) if (/^\/(navrh|vlozit|sledujem|kviz\/vyzva)\//.test(urls[i])) urls.splice(i, 1);   // design previews, the iframe card (noindex), shared quiz results and the visitor's own list stay out of search
const prio = (u) => (u === "/" ? "1.0" : /^\/(poslanci|zakony|hlasovania|schodze|statistiky)\/$/.test(u) ? "0.9" : /^\/poslanci\/\d+\/$/.test(u) ? "0.8" : "0.5");
urls.sort((a, b) => a.split("/").length - b.split("/").length || a.localeCompare(b, "sk", { numeric: true }));
// lastmod only where the data say when the page last changed. A page about one vote or day is fixed once it happened;
// a bill, a session and an MP change with their last vote or speech.
const day = (iso) => (iso ? new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Europe/Bratislava" }) : "");
const last = { vote: new Map(), law: new Map(), session: new Map(), mp: new Map(), all: "" };
const newer = (m, k, d) => { if (k != null && d && d > (m.get(String(k)) ?? "")) m.set(String(k), d); };
for (const f of existsSync("data/votes") ? readdirSync("data/votes") : []) {
  const v = JSON.parse(readFileSync(`data/votes/${f}`, "utf8")), d = day(v.datetime); if (!d) continue;
  last.vote.set(f.replace(/\.json$/, ""), d); newer(last.law, v.tlac, d); newer(last.session, v.session, d);
  for (const id of Object.keys(v.votes ?? {})) newer(last.mp, id, d);
  if (d > last.all) last.all = d;
}
for (const f of existsSync("data/speeches") ? readdirSync("data/speeches") : [])
  for (const x of JSON.parse(readFileSync(`data/speeches/${f}`, "utf8"))) { const d = day(x.start); newer(last.law, x.tlac, d); newer(last.session, x.session, d); }
const DAILY = new Set(["/", "/hlasovania/", "/poslanci/", "/schodze/", "/statistiky/", "/zakony/", "/temy/", "/tyzden/", "/kraje/"]);
const lastmod = (u) => {
  const [, sec, id, sub] = u.split("/");
  const d = DAILY.has(u) ? last.all : sec === "hlasovania" ? last.vote.get(id) : sec === "zakony" ? last.law.get(id) : sec === "schodze" ? last.session.get(id)
    : sec === "poslanci" && !sub ? last.mp.get(id) : sec === "rozprava" ? sub : "";
  return d ? `<lastmod>${d}</lastmod>` : "";
};
const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
  .map((u) => `<url><loc>${SITE}${encodeURI(u)}</loc>${lastmod(u)}<priority>${prio(u)}</priority></url>`)
  .join("\n")}\n</urlset>\n`;
if (urls.length > 50000) throw new Error("sitemap over 50k URLs; split it");
writeFileSync("dist/sitemap.xml", xml);
console.log(`sitemap: ${urls.length} URLs`);
