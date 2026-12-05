// Municipalities with their district and region (Government Regulation 258/1996), and where each MP lives.
// Slovakia elects all 150 MPs in one nationwide constituency, so "your MP" means MPs who live near you.
import raw from "../../data/obce.json";
import { mps } from "./data";

export const obce = (raw as { obce: [string, string, string][] }).obce;           // [obec, okres, kraj]
const byName = new Map<string, [string, string, string][]>();
for (const o of obce) { const k = o[0].toLocaleLowerCase("sk"); (byName.get(k) ?? byName.set(k, []).get(k)!).push(o); }

/** Where an MP lives: municipality, district, region (null when unknown). */
export const homeOf = new Map(mps.map((m) => {
  const city = (m.city ?? "").trim();
  const tries = [city, city.split(/\s*[-–]\s*/)[0]].filter(Boolean);
  for (const t of tries) {
    const c = byName.get(t.toLocaleLowerCase("sk")) ?? [];
    const pick = c.filter((o) => o[2] === m.region)[0] ?? c[0];
    if (pick) return [m.id, { obec: pick[0], okres: pick[1], kraj: pick[2] }] as const;
  }
  return [m.id, m.region ? { obec: city || null, okres: null, kraj: m.region } : null] as const;
}));
