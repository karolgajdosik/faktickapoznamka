import type { APIRoute } from "astro";
import { mps, clubColor, photo, initials, mpStats, currentIds } from "../../lib/data";
import { obce, homeOf } from "../../lib/obce";

export const GET: APIRoute = () => {
  const okresy = [...new Set(obce.map((o) => `${o[1]}|${o[2]}`))].map((s) => s.split("|"));
  const oi = new Map(okresy.map((o, i) => [o[0], i]));
  const people = mps.filter((m) => currentIds.has(m.id)).map((m) => {
    const h = homeOf.get(m.id), s = mpStats(m.id);
    return { id: m.id, n: m.name, c: m.club, col: clubColor(m.club), p: photo(m.id), i: initials(m), obec: h?.obec ?? null, okres: h?.okres ?? null, kraj: h?.kraj ?? null, att: s.attendance, loy: s.loyalty };
  });
  return new Response(JSON.stringify({ obce: obce.map((o) => [o[0], oi.get(o[1])]), okresy, people }), { headers: { "content-type": "application/json" } });
};
