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
  tlac?: string | null;       // parliamentary print, once the bill reaches NR SR
}
export interface GovItem { n: string | null; title: string; submitter: string | null; url: string | null; resolution: string | null; resolutionUrl: string | null; lp: string | null }
export interface GovMeeting { id: string; date: string; number: string | null; url: string; items: GovItem[] }
export interface Contract { subject: string; buyer: string; amount: number | null; date: string; url: string }
export interface Firm {
  name: string; ico: string | null; role: string; since: string | null; until: string | null;
  source: "oznámenie" | "rpo";  // where the link comes from
  rpvs: boolean;                // registered partner of the public sector
  contracts: { count: number; sum: number; top: Contract[] };
}
export interface PartyYear {
  party: string; year: number; income: number | null; expenses: number | null; stateContribution: number | null;
  donations: number | null; donors: number | null; loans: number | null; membershipFees: number | null;
  reportUrl: string | null; accountUrl: string | null;
  topDonors: { name: string; amount: number }[];
}

const one = import.meta.glob<{ default: unknown }>("../../data/gov/*.json", { eager: true });
const file = <T,>(name: string, d: T): T => (one[`../../data/gov/${name}.json`]?.default as T) ?? d;

type At<T> = { at: string | null } & T;
const draftsF = file<At<{ items: Draft[] }>>("drafts", { at: null, items: [] });
const govF = file<At<{ meetings: GovMeeting[] }>>("vlada", { at: null, meetings: [] });
const firmsF = file<At<{ mps: Record<string, Firm[]> }>>("firmy", { at: null, mps: {} });
const partiesF = file<At<{ years: PartyYear[] }>>("strany", { at: null, years: [] });

/* ---------- linking government material to parliamentary prints ---------- */
const norm = (s: string) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase()
  .replace(/^(vladny )?navrh\s+/, "").replace(/\s+/g, " ").replace(/[^a-z0-9 ]/g, "").trim();
const lawByTitle = new Map<string, Law>();
for (const l of laws) { const k = norm(l.title); if (k.length > 30 && !lawByTitle.has(k)) lawByTitle.set(k, l); }
/** The parliamentary print of a bill with this title, matched on the normalised title. */
export const lawForTitle = (t: string) => lawByTitle.get(norm(t)) ?? null;

export const drafts = draftsF.items.map((d) => ({ ...d, law: d.tlac ? laws.find((l) => l.tlac === d.tlac) ?? null : lawForTitle(d.title) }))
  .sort((a, b) => (b.commentFrom ?? "").localeCompare(a.commentFrom ?? ""));
export const draftsAt = draftsF.at;
export const govMeetings = [...govF.meetings].sort((a, b) => b.date.localeCompare(a.date))
  .map((m) => ({ ...m, items: m.items.map((i) => ({ ...i, law: /zákon/i.test(i.title) ? lawForTitle(i.title) : null })) }));
export const govAt = govF.at;
export const firmsOf = (mpId: string) => firmsF.mps[mpId] ?? [];
export const firmsAt = firmsF.at;
export const firmMps = Object.entries(firmsF.mps).filter(([, f]) => f.length);
export const partyYears = partiesF.years;
export const partiesAt = partiesF.at;

const today = () => new Date().toISOString().slice(0, 10);
export const isOpen = (d: Draft) => !!d.commentTo && d.commentTo >= today();
export const daysLeft = (d: Draft) => (d.commentTo ? Math.ceil((Date.parse(d.commentTo) - Date.parse(today())) / 864e5) : null);
export const fmtDate = (d: string | null) => (d ? new Date(d.slice(0, 10) + "T12:00:00Z").toLocaleDateString("sk-SK", { day: "numeric", month: "numeric", year: "numeric", timeZone: "UTC" }) : "–");
export const eur0 = (n: number | null) => (n == null ? "–" : `${Math.round(n).toLocaleString("sk-SK")} €`);
