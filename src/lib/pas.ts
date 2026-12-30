// Colours of the 150 seats in the page header (components/Pas.astro). Clubs by size from the left, as in the hall elsewhere.
import { mps, mpById, clubs, clubHex, mpStats, fmtDate, pct, type Mp, type Vote, type Code } from "./data";
export interface Scene { c: string[]; leg: [string, string][]; cap?: string }
const OFF = "#1b3854", GOLD = "#ffd27a";
const ci = new Map(clubs.map((c, i) => [c.name, i])), at = (club: string) => ci.get(club) ?? 99;
const row = mps.slice().sort((a, b) => at(a.club) - at(b.club) || a.sortName.localeCompare(b.sortName, "sk"));
const VOTE: [Code, string, string][] = [["Z", "za", "#3ddc97"], ["P", "proti", "#ff6b78"], ["?", "zdržalo sa", "#f5b947"], ["N", "nehlasovalo", "#9aa4b6"], ["0", "neprítomných", "#3a5f86"]];
const vc = new Map(VOTE.map(([k, , c]) => [k, c])), order = "Z?NP0";

/** Seats of the clubs. */
export const byClub = (cap?: string): Scene => ({ c: row.map((m) => clubHex(m.club)), leg: clubs.map((c) => [clubHex(c.name), `${c.name} ${c.size}`]), cap });
/** Chosen MPs light up in the colour of their club or in one colour, the others stay dark. */
export const lit = (on: (m: Mp) => boolean, cap: string, colour?: string): Scene => ({ c: row.map((m) => (on(m) ? colour ?? clubHex(m.club) : OFF)), leg: [], cap });
export const gold = (on: (m: Mp) => boolean, label: string): Scene => ({ c: row.map((m) => (on(m) ? GOLD : OFF)), leg: [[GOLD, label]] });
/** How the hall voted. */
export const byVote = (v: Vote | undefined, cap?: string): Scene => v ? ({
  c: Object.entries(v.votes).map(([id, c]) => ({ c, k: at(v.clubs?.[id] ?? mpById.get(id)?.club ?? "") })).sort((a, b) => a.k - b.k || order.indexOf(a.c) - order.indexOf(b.c)).map((x) => vc.get(x.c)!),
  leg: VOTE.filter(([k]) => v.counts[k] > 0).map(([k, l, c]) => [c, `${v.counts[k]} ${l}`]), cap: cap ?? `Posledné hlasovanie: ${fmtDate(v.datetime)}`,
}) : byClub();
const mix = (t: number) => { const a = [0x1b, 0x38, 0x54], b = [0xa9, 0xd8, 0xff]; return "#" + a.map((x, i) => Math.round(x + (b[i] - x) * t).toString(16).padStart(2, "0")).join(""); };
/** Seats sorted by attendance in eight shades; brighter means present more often. */
export const byAttendance = (): Scene => {
  const xs = mps.map((m) => mpStats(m.id).attendance ?? 0).sort((a, b) => b - a), lo = xs[xs.length - 1], hi = xs[0], n = xs.length;
  return { c: xs.map((_, i) => mix(1 - Math.floor(i / n * 8) / 7)), leg: [[mix(1), `najvyššia účasť ${pct(hi)}`], [mix(0), `najnižšia účasť ${pct(lo)}`]] };
};
/** One MP and the rest of the club; former MPs have no seat. */
export const mine = (m: Mp): Scene | undefined => row.includes(m) ? { c: row.map((x) => (x === m ? GOLD : x.club === m.club ? clubHex(m.club) : OFF)), leg: [[GOLD, m.name], [clubHex(m.club), m.club]] } : undefined;
