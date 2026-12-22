import type { APIRoute } from "astro";
import { mps, clubColor, photo, initials, mpStats, mpTalk, age, currentIds } from "../../lib/data";
import { committeesOf, legis, hasActivity } from "../../lib/extra";
import { obce, homeOf } from "../../lib/obce";

export const GET: APIRoute = () => {
  const okresy = [...new Set(obce.map((o) => `${o[1]}|${o[2]}`))].map((s) => s.split("|"));
  const oi = new Map(okresy.map((o, i) => [o[0], i]));
  const people = mps.filter((m) => currentIds.has(m.id)).map((m) => {
    const h = homeOf.get(m.id), s = mpStats(m.id), t = mpTalk(m.id), l = hasActivity(m.id) ? legis(m.id) : null;
    return { id: m.id, n: m.name, c: m.club, col: clubColor(m.club), p: photo(m.id), i: initials(m), obec: h?.obec ?? null, okres: h?.okres ?? null, kraj: h?.kraj ?? null, att: s.attendance, loy: s.loyalty,
      // Facts for the MP card in the mobile app (tap on a seat).
      age: age(m.born), party: m.party ?? null, reb: s.rebels.length, sec: Math.round(t.seconds), sp: t.count,
      vyb: committeesOf(m.id).map((c) => [c.short.replace(/ NR SR$/, ""), c.label]),
      nav: l?.bills.length ?? null, navOk: l?.approved ?? null, poz: l?.amendments.length ?? null, int: l?.interpellations.length ?? null };
  });
  return new Response(JSON.stringify({ obce: obce.map((o) => [o[0], oi.get(o[1])]), okresy, people }), { headers: { "content-type": "application/json" } });
};
