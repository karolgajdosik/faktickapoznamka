// Data from outside parliament (scraper/gov.py): bills in preparation (Slov-Lex), government meetings
// (rokovania.gov.sk), MPs' links to companies (declarations × RPO × RPVS × CRZ) and party finance.
// Every source is optional: pages show an empty state until the scraper has filled data/gov/.
import { laws, type Law } from "./data";

/** A bill in the government's interministerial comment procedure (medzirezortné pripomienkové konanie). */
export interface Draft {
  id: string;                 // Slov-Lex process id, e.g. "LP/2026/412"
  title: string;
  kind: string | null;        // zákon, nariadenie vlády, vyhláška …
  submitter: string | null;   // ministry or other body
  stage: string | null;       // as Slov-Lex names it
  commentFrom: string | null; // ISO date
  commentTo: string | null;   // ISO date, deadline for comments
  comments: number | null;    // number of comments filed
  mass: { title: string; by: string | null; signatures: number | null }[]; // hromadné pripomienky
  url: string;
  deptNumber?: string | null; // the ministry's file number, also shown on rokovania.gov.sk
  areas?: string[];
  short?: boolean;            // shortened comment procedure
  shortReason?: string | null;
  tlac?: string | null;       // parliamentary print, once the bill reaches NR SR
}
export interface GovItem { n: string | null; title: string; material: string; url: string; number: string | null; submitter: string | null; informative: boolean;
  deptNumber?: string | null; type?: string | null; resolution: string | null; resolutionUrl: string | null }
export interface GovMeeting { id: string; date: string; number: string | null; name: string; url: string; state: string | null; items: GovItem[];
  resolutions: { number: string; title: string; url: string | null }[] }
export interface Contract { subject: string; buyer: string; amount: number | null; date: string | null; url: string }
export interface Firm {
  name: string; ico: string | null; role: string; since: string | null; until: string | null;
  source: "oznámenie" | "rpo";  // where the link comes from
  rpvs: boolean;                // registered partner of the public sector
  rpvsUrl?: string;
  /** `all` is sorted from the highest amount; older records hold only the `top` five. */
  contracts: { count: number; sum: number; top?: Contract[]; all?: Contract[]; capped?: boolean };
}
export interface PartyReport { year: number; party: string; url: string; size: string | null; note: string | null }

const one = import.meta.glob<{ default: unknown }>("../../data/gov/*.json", { eager: true });
const file = <T,>(name: string, d: T): T => (one[`../../data/gov/${name}.json`]?.default as T) ?? d;

type At<T> = { at: string | null } & T;
const draftsF = file<At<{ items: Draft[] }>>("drafts", { at: null, items: [] });
const govF = file<At<{ meetings: GovMeeting[] }>>("vlada", { at: null, meetings: [] });
const firmsF = file<At<{ mps: Record<string, Firm[]> }>>("firmy", { at: null, mps: {} });
const partiesF = file<At<{ reports: PartyReport[] }>>("strany", { at: null, reports: [] });

/* ---------- linking government material to parliamentary prints ---------- */
const norm = (s: string) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  .replace(/^(vladny )?navrh\s+/, "").replace(/\s+/g, " ").replace(/[^a-z0-9 ]/g, "").trim();
const lawsByTitle = new Map<string, Law[]>();
for (const l of laws) if (l.kind === "Vládny návrh") { const k = norm(l.title); if (k.length > 30) lawsByTitle.set(k, [...(lawsByTitle.get(k) ?? []), l]); }
/** The government bill in NR SR with this title that parliament first dealt with after `after` (ISO date).
 *  Amendments often share a title ("…mení a dopĺňa zákon č. 300/2005 Z. z. Trestný zákon…"), so the date keeps
 *  an old print from being linked to a new draft; the earliest print after that date wins. */
export const lawForTitle = (t: string, after: string | null) => {
  if (!after || !/z[aá]kon/i.test(t) || /^n[aá]vrh (vyhl[aá]šky|nariadenia|opatrenia|v[yý]nosu)/i.test(t)) return null;
  return (lawsByTitle.get(norm(t)) ?? []).filter((l) => l.first.slice(0, 10) >= after.slice(0, 10)).sort((a, b) => a.first.localeCompare(b.first))[0] ?? null;
};

export const drafts = draftsF.items.map((d) => ({ ...d, law: d.tlac ? laws.find((l) => l.tlac === d.tlac) ?? null : lawForTitle(d.title, d.commentFrom) }))
  .sort((a, b) => (b.commentFrom ?? "").localeCompare(a.commentFrom ?? ""));
export const draftsAt = draftsF.at;
const draftByDept = new Map(draftsF.items.filter((d) => d.deptNumber).map((d) => [norm(d.deptNumber!), d]));
export const govMeetings = [...govF.meetings].sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""))
  .map((m) => ({ ...m, items: m.items.map((i) => ({ ...i, law: lawForTitle(i.title, m.date),
    draft: i.deptNumber ? draftByDept.get(norm(i.deptNumber)) ?? null : null })) }));
export const govAt = govF.at;
export const firmsOf = (mpId: string) => firmsF.mps[mpId] ?? [];
export const firmsAt = firmsF.at;
export const firmMps = Object.entries(firmsF.mps).filter(([, f]) => f.length);
/** "1 zmluva", "3 zmluvy", "97 zmlúv" */
export const countLabel = (n: number) => `${n} ${n === 1 ? "zmluva" : n >= 2 && n <= 4 ? "zmluvy" : "zmlúv"}`;
/** Contracts of a firm from the highest amount. Totals per buyer and year only when the whole list is known. */
export const contractsOf = (f: Firm) => {
  const list = f.contracts.all ?? f.contracts.top ?? [];
  const full = list.length === f.contracts.count && !f.contracts.capped;
  const sums = (key: (c: Contract) => string) => {
    const by = new Map<string, { count: number; sum: number }>();
    for (const c of full ? list : []) {
      const k = key(c); if (!k) continue;
      const x = by.get(k) ?? { count: 0, sum: 0 };
      x.count++; x.sum += c.amount ?? 0; by.set(k, x);
    }
    return [...by];
  };
  return {
    list, full,
    buyers: sums((c) => c.buyer).map(([name, x]) => ({ name, ...x })).sort((a, b) => b.sum - a.sum || b.count - a.count),
    years: sums((c) => c.date?.slice(0, 4) ?? "").map(([year, x]) => ({ year, ...x })).sort((a, b) => b.year.localeCompare(a.year)),
  };
};
export const partyReports = partiesF.reports;
export const partiesAt = partiesF.at;

const today = () => new Date().toISOString().slice(0, 10);
export const isOpen = (d: Draft) => !!d.commentTo && d.commentTo >= today();
export const daysLeft = (d: Draft) => (d.commentTo ? Math.ceil((Date.parse(d.commentTo) - Date.parse(today())) / 864e5) : null);
export const fmtDate = (d: string | null) => (d ? new Date(d.slice(0, 10) + "T12:00:00Z").toLocaleDateString("sk-SK", { day: "numeric", month: "numeric", year: "numeric", timeZone: "UTC" }) : "–");
export const eur0 = (n: number | null) => (n == null ? "–" : `${Math.round(n).toLocaleString("sk-SK")} €`);
