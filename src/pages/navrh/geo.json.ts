// Geometry for the map previews: simplified regions and where each current MP lives (with club colour index).
import type { APIRoute } from "astro";
import geo from "../../../data/geo-sk.json";
import { homeOf } from "../../lib/obce";
import { mps, clubs, NEZ } from "../../lib/data";

const G = geo as unknown as { regions: { n: string; r: number[][][] }[]; places: Record<string, [number, number]> };
export const GET: APIRoute = () => {
  const out = mps.map((m) => {
    const h = homeOf.get(m.id);
    const xy = h?.obec ? G.places[`${h.obec}|${h.okres ?? ""}`.toLowerCase()] ?? G.places[h.obec.toLowerCase()] : undefined;
    const ci = clubs.findIndex((c) => c.name === m.club);
    return xy ? [m.id, m.name, m.club === NEZ ? -1 : ci, xy[0], xy[1], h!.obec] : null;
  }).filter(Boolean);
  return new Response(JSON.stringify({ regions: G.regions, mps: out, clubs: clubs.map((c) => c.name) }), { headers: { "content-type": "application/json" } });
};
