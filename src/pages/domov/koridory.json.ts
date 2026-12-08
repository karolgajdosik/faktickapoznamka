// Data for the home page hero ("Koridory"): where each current MP lives. Kept small on purpose.
import type { APIRoute } from "astro";
import geo from "../../../data/geo-sk.json";
import { homeOf } from "../../lib/obce";
import { mps, clubs, NEZ } from "../../lib/data";
import { buildFacts } from "../../lib/facts";

const G = geo as unknown as { regions: { n: string; r: number[][][] }[]; places: Record<string, [number, number]> };
export const GET: APIRoute = () => {
  const rows = mps.map((m) => {
    const h = homeOf.get(m.id);
    const xy = h?.obec ? G.places[`${h.obec}|${h.okres ?? ""}`.toLowerCase()] ?? G.places[h.obec.toLowerCase()] : undefined;
    const ci = clubs.findIndex((c) => c.name === m.club);
    return xy ? [m.name, m.club === NEZ ? -1 : ci, xy[0], xy[1], h!.obec, h!.okres ?? "", m.id, h!.kraj ?? ""] : null;
  }).filter((x) => !!x);
  return new Response(JSON.stringify({ regions: G.regions, clubs: clubs.map((c) => c.name), mps: rows, votes: [], facts: buildFacts() }), { headers: { "content-type": "application/json" } });
};
