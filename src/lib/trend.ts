// Month by month for each MP: attendance (present at a vote) and agreement with the majority of their club.
import { votes, mpById, dayKey, NEZ } from "./data";

export interface MonthPoint { m: string; att: number | null; loy: number | null; n: number }
const acc = new Map<string, Map<string, { here: number; total: number; agree: number; voted: number }>>();
for (const v of votes) {
  const month = dayKey(v.datetime).slice(0, 7);
  const tally = new Map<string, Record<string, number>>();
  for (const [id, c] of Object.entries(v.votes)) {
    if (c !== "Z" && c !== "P" && c !== "?") continue;
    const cl = v.clubs?.[id] ?? mpById.get(id)?.club; if (!cl || cl === NEZ) continue;
    const t = tally.get(cl) ?? {}; t[c] = (t[c] ?? 0) + 1; tally.set(cl, t);
  }
  const maj = new Map<string, string>();
  for (const [cl, t] of tally) { const s = Object.entries(t).sort((a, b) => b[1] - a[1]); if (s[0] && (!s[1] || s[0][1] > s[1][1])) maj.set(cl, s[0][0]); }
  for (const [id, c] of Object.entries(v.votes)) {
    const per = acc.get(id) ?? acc.set(id, new Map()).get(id)!;
    const r = per.get(month) ?? { here: 0, total: 0, agree: 0, voted: 0 }; per.set(month, r);
    r.total++; if (c !== "0") r.here++;
    const cl = v.clubs?.[id] ?? mpById.get(id)?.club; const m = cl ? maj.get(cl) : undefined;
    if (m && (c === "Z" || c === "P" || c === "?")) { r.voted++; if (c === m) r.agree++; }
  }
}
export const monthly = (id: string): MonthPoint[] =>
  [...(acc.get(id) ?? new Map()).entries()].sort((a, b) => a[0].localeCompare(b[0]))
    .map(([m, r]) => ({ m, n: r.total, att: r.total ? r.here / r.total : null, loy: r.voted >= 5 ? r.agree / r.voted : null }));
