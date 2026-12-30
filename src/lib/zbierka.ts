// Laws as published in the Collection of Laws (scraper/zbierka.py) and the path of a bill from submission to effect.
import zbierkaJson from "../../data/zbierka.json";
import overeneJson from "../../data/zhrnutia-overene.json";
import { lawProcess } from "./extra";
import { dayKey, fmtShort, plural, stageOf, type Law, type Vote } from "./data";

export interface Zz { cislo: string; nazov: string; schvaleny: string; vyhlaseny: string; ucinny: string[]; tlace: string[] }
export const zakony: Zz[] = Object.entries((zbierkaJson as { zakony: Record<string, Omit<Zz, "cislo">> }).zakony).map(([cislo, l]) => ({ cislo, ...l }));
export const zzByTlac = new Map(zakony.flatMap((z) => z.tlace.map((t) => [t, z] as const)));
export const zzUrl = (cislo: string) => { const [n, y] = cislo.split("/"); return `https://www.slov-lex.sk/pravne-predpisy/SK/ZZ/${y}/${n}/`; };
/** Checked summaries and notes, e.g. decisions of the Constitutional Court. */
const pozn = (tlac: string) => (overeneJson as Record<string, { pozn?: string }>)[tlac]?.pozn;

export interface Step { label: string; date: string | null; note: string; href?: string; link?: string; state: "done" | "wait" | "stop"; end?: boolean }
const tally = (v: Vote) => `Za ${v.counts.Z}, proti ${v.counts.P}, zdržalo sa ${v.counts["?"]}.`;
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

/** Steps of a bill; empty when there is not enough to draw (resolutions, elections, reports). */
export function cesta(l: Law): Step[] {
  const P = lawProcess.get(l.tlac), z = zzByTlac.get(l.tlac), fv = l.finalVote;
  if (!P || !(l.votes.some((v) => stageOf(v)) || z)) return [];
  const out: Step[] = [];
  // a bill returned by the president comes back as a new print titled "Zákon z 24. apríla 2024, …"
  const again = /^Zákon zo? /.test(l.title), other = z?.tlace.find((t) => t !== l.tlac);
  if (again) out.push({ label: "Vrátený prezidentom", date: P.delivered, note: "Národná rada o ňom hlasovala druhý raz.", ...(other && { href: `/zakony/${other}/`, link: "Pôvodný návrh" }), state: "done" });
  else if (P.delivered) out.push({ label: "Podaný", date: P.delivered, note: P.submitter ? `Navrhovateľ: ${P.submitter}` : "", state: "done" });
  const first = l.votes.filter((v) => stageOf(v) === "prvé"), go = first.filter((v) => /v druhom čítaní/i.test(v.detail ?? "")).pop() ?? first[first.length - 1];
  const stopped = !fv && l.status === "neschválený";
  if (go) out.push({ label: stopped ? "Zastavený v prvom čítaní" : "Prvé čítanie", date: dayKey(go.datetime), note: tally(go), href: `/hlasovania/${go.id}/`, state: stopped ? "stop" : "done" });
  if (fv) out.push({ label: fv.passed ? (again ? "Schválený znova" : "Schválený") : "Neschválený", date: dayKey(fv.datetime), note: tally(fv), href: `/hlasovania/${fv.id}/`, state: fv.passed ? "done" : "stop" });
  // approved according to nrsr.sk, the vote itself is not in our data yet
  const done = !fv && P.state === "Redakcia" && P.stages.find((x) => x.stage === "III. čítanie")?.text.match(/zo dňa (\d+)\. (\d+)\. (\d{4})/);
  if (done) out.push({ label: "Schválený", date: `${done[3]}-${done[2].padStart(2, "0")}-${done[1].padStart(2, "0")}`, note: "Podrobnosti hlasovania zatiaľ nemáme.", state: "done" });
  if (!again && P.returnedByPresident && fv?.passed) out.push({ label: "Vrátený prezidentom", date: null, note: "Národná rada o ňom hlasovala druhý raz.", ...(other && { href: `/zakony/${other}/`, link: "Druhé hlasovanie" }), state: z ? "done" : "stop" });
  if (z) {
    const n = P.delivered ? days(P.delivered, z.vyhlaseny) : 0;
    out.push({ label: "V Zbierke zákonov", date: z.vyhlaseny, note: `Číslo ${z.cislo} Z. z.${n > 0 ? ` Od podania ubehlo ${n} ${plural(n, "deň", "dni", "dní")}.` : ""}`, href: zzUrl(z.cislo), state: "done" });
    const [od, ...dalsie] = z.ucinny;
    if (od) out.push({ label: "Platí od", date: od, note: dalsie.length ? `Ďalšie časti platia od ${dalsie.map((d) => fmtShort(d)).join(", ")}.` : "", state: "done", end: true });
  } else if (l.status === "v procese" || done || (fv?.passed && !P.returnedByPresident && days(dayKey(fv.datetime), new Date().toISOString()) < 90)) {
    // what is still ahead, without dates
    for (const label of [...(done ? [] : ["Prvé čítanie"]), ...(fv || done ? [] : ["Záverečné hlasovanie"]), "V Zbierke zákonov", "Platí od"])
      if (!out.some((s) => s.label === label)) out.push({ label, date: null, note: "Tento krok zatiaľ nemáme potvrdený.", state: "wait" });
  }
  const p = pozn(l.tlac); if (p && out.length) out[out.length - 1].note = p;
  return out.length > 1 ? out : [];
}
/** The step to highlight: the last one that has happened. */
export const poslednyKrok = (s: Step[]) => s.reduce((k, x, i) => (x.state === "wait" ? k : i), 0);
