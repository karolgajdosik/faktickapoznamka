// Monolit: the whole term as one object. 150 seats (the hemicycle cross-section) extruded through every vote.
// Built once per deploy from the vote files. Two outputs:
//  - meta (JSON): clubs, MPs, which MP sat in which seat when, and a compact list of votes;
//  - cells (gzipped bytes): one byte per (vote, seat) = vote code | rebel bit | club index.
// Seat assignment: when an MP leaves (minister, resignation), the substitute takes the free seat of an MP of the
// same party; an MP who returns gets their own seat back if it is free. Seats are then ordered like the Hall
// on the home page: clubs by current size (a neutral order, not political left/right).
import { gzipSync } from "node:zlib";
import { votes, clubs, mpById, NEZ, voteHeadline, voteContext, shortTitle, type Code, type Vote } from "./data";

const CODE: Record<Code, number> = { Z: 1, P: 2, "?": 3, N: 4, "0": 5 };
export const SEATS = 150;

const chron = votes.slice().sort((a, b) => a.datetime.localeCompare(b.datetime) || Number(a.id) - Number(b.id));
const clubAt = (v: Vote, id: string) => v.clubs?.[id] ?? mpById.get(id)?.club ?? NEZ;
const clubNames = [...clubs.map((c) => c.name).filter((n) => n !== NEZ), NEZ];
// clubs that existed earlier in the term but no longer have members (e.g. renamed) still need an index
for (const v of chron) for (const id of Object.keys(v.votes)) { const c = clubAt(v, id); if (!clubNames.includes(c)) clubNames.splice(clubNames.length - 1, 0, c); }
const clubIdx = new Map(clubNames.map((n, i) => [n, i]));

// "party" of an MP = the club they spent most votes in (ignoring the unaffiliated start of the term)
const partyCount = new Map<string, Map<string, number>>();
for (const v of chron) for (const id of Object.keys(v.votes)) {
  const c = clubAt(v, id); if (c === NEZ) continue;
  const m = partyCount.get(id) ?? new Map(); m.set(c, (m.get(c) ?? 0) + 1); partyCount.set(id, m);
}
const party = (id: string) => [...(partyCount.get(id) ?? new Map<string, number>()).entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? NEZ;

// ---- seat (slot) assignment, online through time ----
const slotOf = new Map<string, number>(); const occ = new Map<number, string>(); const lastOcc = new Map<number, string>();
const occupancy: [string, number, number][][] = [];   // per slot: [mpId, fromVote, toVote]
let prev = new Set<string>(); let nSlots = 0;
chron.forEach((v, t) => {
  const cur = new Set(Object.keys(v.votes));
  for (const id of prev) if (!cur.has(id)) { const s = slotOf.get(id)!; occ.delete(s); lastOcc.set(s, id); }
  for (const id of [...cur].filter((i) => !prev.has(i)).sort()) {
    let s = slotOf.get(id);
    if (s === undefined || occ.has(s)) {
      const free = Array.from({ length: nSlots }, (_, k) => k).filter((k) => !occ.has(k));
      const same = free.filter((k) => party(lastOcc.get(k) ?? "") === party(id));
      s = same[0] ?? free[0] ?? nSlots++;
    }
    slotOf.set(id, s); occ.set(s, id);
    (occupancy[s] ??= []).push([id, t, t]);
  }
  for (const [s, id] of occ) { const r = occupancy[s]; r[r.length - 1][2] = t; }
  prev = cur;
});

// ---- order slots like the Hall: by club (current size order), then name of the longest occupant ----
const slotClub = occupancy.map((runs) => {
  const n = new Map<string, number>();
  for (const [id, a, b] of runs) n.set(party(id), (n.get(party(id)) ?? 0) + b - a + 1);
  return [...n.entries()].sort((x, y) => y[1] - x[1])[0][0];
});
const mainOcc = occupancy.map((runs) => runs.slice().sort((x, y) => (y[2] - y[1]) - (x[2] - x[1]))[0][0]);
const order = occupancy.map((_, s) => s).sort((a, b) =>
  (clubIdx.get(slotClub[a])! - clubIdx.get(slotClub[b])!) ||
  (mpById.get(mainOcc[a])?.sortName ?? "").localeCompare(mpById.get(mainOcc[b])?.sortName ?? "", "sk"));
const seatOfSlot = new Map(order.map((s, i) => [s, i]));   // slot -> seat position index (0 = first in Hall order)

// ---- MPs list ----
const mpIds = [...new Set(occupancy.flat().map((r) => r[0]))].sort((a, b) => (mpById.get(a)?.sortName ?? "").localeCompare(mpById.get(b)?.sortName ?? "", "sk"));
const mpIdx = new Map(mpIds.map((id, i) => [id, i]));

// ---- cells ----
const T = chron.length;
const cells = new Uint8Array(T * SEATS);
let rebelsTotal = 0;
chron.forEach((v, t) => {
  const tally = new Map<string, Record<string, number>>();
  for (const [id, c] of Object.entries(v.votes)) {
    if (c !== "Z" && c !== "P" && c !== "?") continue;
    const cl = clubAt(v, id); if (cl === NEZ) continue;
    const r = tally.get(cl) ?? {}; r[c] = (r[c] ?? 0) + 1; tally.set(cl, r);
  }
  const major = new Map<string, string>();
  for (const [cl, r] of tally) { const s = Object.entries(r).sort((a, b) => b[1] - a[1]); if (s[0] && (!s[1] || s[0][1] > s[1][1])) major.set(cl, s[0][0]); }
  for (const [id, c] of Object.entries(v.votes)) {
    const seat = seatOfSlot.get(slotOf.get(id)!)!;
    const cl = clubAt(v, id); const mj = major.get(cl);
    const rebel = mj && (c === "Z" || c === "P" || c === "?") && c !== mj ? 1 : 0;
    rebelsTotal += rebel;
    cells[t * SEATS + seat] = CODE[c] | (rebel << 3) | (Math.min(clubIdx.get(cl) ?? 15, 15) << 4);
  }
});

export const monolitCells = () => gzipSync(cells, { level: 9 });

export const monolitMeta = () => ({
  v: 1,
  seats: SEATS,
  clubs: clubNames.map((n) => ({ n, nez: n === NEZ, i: clubs.findIndex((c) => c.name === n) })),
  mps: mpIds.map((id) => { const m = mpById.get(id); return [id, m?.name ?? id, clubIdx.get(party(id)) ?? 15]; }),
  // per seat (Hall order): runs of [mpIndex, fromVote, toVote]
  occ: order.map((s) => occupancy[s].map(([id, a, b]) => [mpIdx.get(id)!, a, b])),
  // columnar vote list (chronological)
  votes: {
    id: chron.map((v) => Number(v.id)),
    t: chron.map((v) => v.datetime.slice(0, 16)),
    s: chron.map((v) => v.session ?? 0),
    n: chron.map((v) => v.number ?? 0),
    h: chron.map((v) => shortTitle(voteHeadline(v), 150)),
    c: chron.map((v) => { const c = voteContext(v); return c ? shortTitle(c, 150) : ""; }),
    p: chron.map((v) => (v.passed === null ? 2 : v.passed ? 1 : 0)),
  },
});

/** Numbers for the page text (screen readers and the intro line). */
export const monolitFacts = { votes: T, mps: mpIds.length, seats: SEATS, rebels: rebelsTotal, first: chron[0]?.datetime, last: chron[T - 1]?.datetime,
  days: new Set(chron.map((v) => v.datetime.slice(0, 10))).size };
