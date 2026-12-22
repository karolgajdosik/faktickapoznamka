// How one MP voted, as lists of vote ids per answer: lets /hlasovania/?mp=<id>&hl=<answer> show the votes behind
// the numbers on the profile. "E"/"U" split absences into excused and unexcused, "R" = against the club majority.
import type { APIRoute } from "astro";
import { mps, formerMps, votes, mpStats, dayKey, type Mp } from "../../../lib/data";
import { absence, mpExtra } from "../../../lib/extra";
export function getStaticPaths() { return [...mps, ...formerMps].map((m) => ({ params: { id: m.id }, props: { m } })); }
export const GET: APIRoute = ({ props }) => {
  const m = (props as { m: Mp }).m;
  const out: Record<string, number[]> = { Z: [], P: [], "?": [], N: [], "0": [], R: mpStats(m.id).rebels.map(Number) };
  const excused = absence.has(m.id) ? new Set(mpExtra.get(m.id)!.excuses.flatMap((e) => e.days)) : null;
  if (excused) { out.E = []; out.U = []; }
  for (const v of votes) {
    const c = v.votes[m.id]; if (!c) continue;
    out[c].push(Number(v.id));
    if (c === "0" && excused) out[excused.has(dayKey(v.datetime)) ? "E" : "U"].push(Number(v.id));
  }
  return new Response(JSON.stringify({ id: m.id, name: m.name, v: out }), { headers: { "content-type": "application/json" } });
};
