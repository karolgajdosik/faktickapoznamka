// Page titles, descriptions and structured data for search engines. Only shortens and rearranges the official
// wording (what the vote or the bill is about first, legal boilerplate last); it never adds a judgement.
import { votes, voteWhat, voteContext, lawTitle, resultText, fmtShort, clip, clubs, type Vote, type Mp } from "./data";

export const SITE = "https://faktickapoznamka.sk";

const tidy = (s: string) => s.replace(/\s+/g, " ").replace(/N[áa]rodn(?:á rada|ej rady|ej rade|ou radou|ú radu) Slovenskej republiky/giu, "NR SR").replace(/[\s,;:.–-]+$/, "").trim();
/** What follows the subject of an act: "… v znení neskorších predpisov", "… a o zmene a doplnení …", "… a ktorým sa …". */
const TAIL = /\s*(?:,?\s*v\s+znení\s+(?:neskorších|zákona|ústavného|nálezu)|,?\s*a\s+o\s+zmene\b|,?\s*a\s+o\s+doplnení\b|,?\s*a\s+ktorým\s+sa\b|,\s*ktorým\s+sa\b|\s*\((?:Navrhovatel|navrhovatel)).*$/isu;

/** "Vládny návrh zákona, ktorým sa mení a dopĺňa zákon č. 448/2008 Z. z. o sociálnych službách a o zmene…"
 *  → "Novela zákona č. 448/2008 Z. z. o sociálnych službách". Titles it does not recognise only lose the list of proposers. */
export function lawShort(title: string): string {
  const t = tidy(lawTitle(title)).replace(/^\d+\.\s+(?=Návrh)/, "");
  const fast = t.match(/^Návrh\s+(?:vlády\s+)?na\s+skrátené\s+legislatívne\s+konanie\s+o\s+vládnom\s+návrhu\s+(ústavného\s+zákona.*|zákona.*)$/isu);
  if (fast) { const l = lawShort(`Vládny návrh ${fast[1]}`); return `Skrátené konanie: ${l.charAt(0).toLowerCase()}${l.slice(1)}`; }
  const amend = t.match(/^(?:Vládny návrh|Návrh)\b.*?\b(ústavného\s+)?zákona,\s+ktorým\s+sa\s+(?:mení\s+a\s+dop\S{1,2}ňa|dop\S{1,2}ňa\s+a\s+mení|mení|dop\S{1,2}ňa)\s+(Ústava\s+Slovenskej\s+republiky|(ústavný\s+)?zákon\b)\s*(.*)$/isu);
  // "návrh na skrátené konanie o vládnom návrhu zákona…" is a different matter than the bill itself
  const own = !/^Návrh\s+(?:vlády\s+)?na\s+(?!vydanie)/iu.test(t);
  if (amend && own) {
    if (/^Ústava/iu.test(amend[2])) return "Novela Ústavy Slovenskej republiky";
    const rest = tidy(amend[4].replace(/^(?:Slovenskej\s+národnej\s+rady|NR\s+SR)\s+/iu, "").replace(TAIL, ""));
    if (rest) return `Novela ${amend[3] ? "ústavného " : ""}zákona ${rest}`;
  }
  const fresh = t.match(/^(?:Vládny návrh|Návrh)\b.*?\b(ústavného\s+)?zákona\s+(o\s+.*)$/isu);
  if (fresh && own && !/ktorým\s+sa/iu.test(t.slice(0, t.length - fresh[2].length))) return `Návrh ${fresh[1] ? "ústavného " : ""}zákona ${tidy(fresh[2].replace(TAIL, ""))}`;
  // "Návrh poslancov Národnej rady Slovenskej republiky Jána NOVÁKA … na vydanie zákona, …"
  return tidy(t.replace(/^Návrh\s+(?:skupiny\s+)?posl\S+\s+NR\s+SR\b.*?\s+na\s+(vydanie|prijatie|vyslovenie|odvolanie)\b/isu, "Návrh na $1"))
    .replace(/^Návrh na prijatie uznesenia\b/iu, "Návrh uznesenia")
    .replace(/^(?:Vládny návrh|Návrh na vydanie) zákona, ktorým sa (?:menia|dop\S{1,2}ňajú)(?: a (?:menia|dop\S{1,2}ňajú))? niektoré zákony (?=v súvislosti|na )/iu, "Zmena niektorých zákonov ");
}

/** "Hlasovanie o návrhu zákona ako o celku." → "Záverečné hlasovanie": the most frequent wordings, shorter. */
const WHAT: [RegExp, string][] = [
  [/^Hlasovanie o tom, aby bol návrh zákona prerokovaný v druhom čítaní$/i, "Posunutie do druhého čítania"],
  [/^Hlasovanie o pridelení návrhu zákona výborom a určení lehoty na prerokovanie$/i, "Pridelenie výborom"],
  [/^Hlasovanie o návrhu zákona ako o celku$/i, "Záverečné hlasovanie"],
  [/^Hlasovanie o pristúpení k tretiemu čítaniu ihneď$/i, "Pristúpenie k tretiemu čítaniu"],
  [/^Hlasovanie o skrátení lehoty k návrhom podaným v rozprave$/i, "Skrátenie lehoty k návrhom z rozpravy"],
  [/^Hlasovanie o návrhu vlády na skrátené legislatívne konanie$/i, "Skrátené legislatívne konanie"],
  [/^Hlasovanie o pozmeňujúcich a doplňujúcich návrhoch z rozpravy\s*[-–]\s*/i, "Pozmeňujúce návrhy, "],
  [/^Hlasovanie o pozmeňujúc(?:ich|om) návrh(?:och|u) zo spoločnej správy výborov\s*[-–]\s*/i, "Spoločná správa výborov, "],
];
const shortWhat = (v: Vote) => { let s = tidy(voteWhat(v)); for (const [re, to] of WHAT) if (re.test(s)) { s = s.replace(re, to); break; } return s; };

/** Context and subject of a vote. nrsr.sk sometimes splits one title in two ("Návrh … na vydanie" + "zákona, ktorým sa…"): joined back. */
const parts = (v: Vote): [string | null, string] => {
  const ctx = voteContext(v), what = shortWhat(v);
  return ctx && /^zákona\b/iu.test(what) ? [null, `${tidy(ctx)} ${what}`] : [ctx, what];
};
const baseTitle = (v: Vote) => {
  const [ctx, what] = parts(v);
  if (!ctx) return clip(lawShort(what), 90);
  const tl = v.tlac ? ` (tlač ${v.tlac})` : "", law = lawShort(ctx), w = clip(what, 60);
  if (/^Skrátené konanie: /.test(law)) return `${clip(law, 85)}${tl}: hlasovanie`;
  // the bill first: that is what people search for, and it tells hundreds of votes of the same kind apart
  return `${clip(law, Math.max(45, 100 - w.length - tl.length))}${tl}: ${w.charAt(0).toLowerCase()}${w.slice(1)}`;
};
/** Titles are unique: the same question on the same bill gets the date and number of the vote. */
const titles = (() => {
  const all = votes.map((v) => [v, baseTitle(v)] as const), n = new Map<string, number>();
  for (const [, t] of all) n.set(t, (n.get(t) ?? 0) + 1);
  return new Map(all.map(([v, t]) => [v.id, n.get(t)! > 1 ? `${t}, ${fmtShort(v.datetime)}${v.number ? ` č. ${v.number}` : ""}` : t]));
})();
export const voteTitle = (v: Vote) => titles.get(v.id) ?? baseTitle(v);
export const voteDescription = (v: Vote) => {
  const [ctx, what] = parts(v), tl = v.tlac ? ` (tlač ${v.tlac})` : "";
  const head = `Hlasovanie NR SR ${fmtShort(v.datetime)}${v.number ? ` č. ${v.number}` : ""}: ${resultText(v).toLowerCase()}, za ${v.counts.Z}, proti ${v.counts.P}, zdržalo sa ${v.counts["?"]}.`;
  return `${head} ${clip(ctx ? `${lawShort(ctx)}${tl}, ${tidy(voteWhat(v)).replace(/^Hlasovanie/, "hlasovanie")}` : lawShort(what), 190)}. Ako hlasoval každý poslanec a klub.`;
};

/* ---------- structured data (schema.org) ---------- */
type Json = Record<string, unknown>;
const org = { "@type": "Organization", "@id": `${SITE}/#organizacia`, name: "faktická poznámka", url: `${SITE}/`, logo: `${SITE}/apple-touch-icon.png`, legalName: "IT Future s. r. o." };
export const siteLd = (): Json[] => [org,
  { "@type": "WebSite", "@id": `${SITE}/#web`, name: "faktická poznámka", alternateName: ["Faktická poznámka", "faktickapoznamka.sk"], url: `${SITE}/`, inLanguage: "sk", publisher: { "@id": org["@id"] } }];
/** Trail shown in search results; the last step is the page itself. */
export const crumbsLd = (items: [string, string][]): Json => ({ "@type": "BreadcrumbList",
  itemListElement: [["Úvod", "/"], ...items].map(([name, href], i) => ({ "@type": "ListItem", position: i + 1, name, item: `${SITE}${href}` })) });
/** Public office only: name, function and club, nothing about private life. */
export const mpLd = (m: Mp, current: boolean, image: string | null): Json => ({ "@type": "ProfilePage", url: `${SITE}/poslanci/${m.id}/`, inLanguage: "sk",
  mainEntity: { "@type": "Person", name: m.name, url: `${SITE}/poslanci/${m.id}/`, ...(image ? { image: `${SITE}${image}` } : {}),
    ...(current ? { jobTitle: "poslanec / poslankyňa Národnej rady SR", memberOf: [{ "@type": "GovernmentOrganization", name: "Národná rada Slovenskej republiky", url: "https://www.nrsr.sk/" },
      ...(clubs.some((c) => c.name === m.club) && m.club !== "Nezaradení" ? [{ "@type": "Organization", name: `Poslanecký klub ${m.club}` }] : [])] } : {}),
    sameAs: [`https://www.nrsr.sk/web/Default.aspx?sid=poslanci/poslanec&PoslanecID=${m.id}`] } });
