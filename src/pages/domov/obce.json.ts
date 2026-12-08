// All municipalities with district, region and coordinates – for "Kto vás zastupuje" in the home page hero (loaded on demand).
import type { APIRoute } from "astro";
import geo from "../../../data/geo-sk.json";
import { obce } from "../../lib/obce";

const places = (geo as unknown as { places: Record<string, [number, number]> }).places;
export const GET: APIRoute = () => {
  const rows = obce.map(([n, okres, kraj]) => {
    const xy = places[`${n}|${okres}`.toLowerCase()] ?? places[n.toLowerCase()];
    return xy ? [n, okres, kraj, xy[0], xy[1]] : null;
  }).filter((x) => !!x);
  return new Response(JSON.stringify(rows), { headers: { "content-type": "application/json" } });
};
