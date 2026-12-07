// Data for the home page hero ("Koridory"): where each current MP lives, plus a handful of recent close votes
// encoded as one character per MP (Z/P/?/N/0). Kept small on purpose – the hero must not load the 1 MB Monolit data.
import type { APIRoute } from "astro";
import geo from "../../../data/geo-sk.json";
import { homeOf } from "../../lib/obce";
import { mps, clubs, NEZ, votes, voteHeadline, voteContext, shortTitle } from "../../lib/data";

const G = geo as unknown as { regions: { n: string; r: number[][][] }[]; places: Record<string, [number, number]> };
export const GET: APIRoute = () => {
  const located = mps.map((m) => {
    const h = homeOf.get(m.id);
    const xy = h?.obec ? G.places[`${h.obec}|${h.okres ?? ""}`.toLowerCase()] ?? G.places[h.obec.toLowerCase()] : undefined;
    const ci = clubs.findIndex((c) => c.name === m.club);
    return xy ? { id: m.id, row: [m.name, m.club === NEZ ? -1 : ci, xy[0], xy[1], h!.obec, h!.okres ?? "", m.id] } : null;
  }).filter((x): x is NonNullable<typeof x> => !!x);
  // closest votes of the last 60 days with a real majority at stake; fall back to the newest ones
  const last = votes[0] ? Date.parse(votes[0].datetime) : 0;
  const recent = votes.filter((v) => last - Date.parse(v.datetime) < 60 * 864e5 && v.counts.Z + v.counts.P > 110);
  const pick = (recent.length >= 4 ? recent : votes.slice(0, 40)).slice().sort((a, b) => Math.abs(a.counts.Z - a.counts.P) - Math.abs(b.counts.Z - b.counts.P)).slice(0, 10)
    .sort((a, b) => a.datetime.localeCompare(b.datetime));
  const out = {
    regions: G.regions, clubs: clubs.map((c) => c.name), mps: located.map((x) => x.row),
    votes: pick.map((v) => ({ id: v.id, t: v.datetime, s: v.session, h: shortTitle(voteHeadline(v), 150), x: shortTitle(voteContext(v) ?? "", 130), p: v.passed === null ? -1 : v.passed ? 1 : 0,
      n: [v.counts.Z, v.counts.P, v.counts["?"]], c: located.map((x) => v.votes[x.id] ?? "0").join("") })),
  };
  return new Response(JSON.stringify(out), { headers: { "content-type": "application/json" } });
};
