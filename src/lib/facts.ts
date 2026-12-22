// "Zaujímavosti" for the home page hero: short facts computed from the voting data at every build, so they change as
// the data does. Each fact may point at MPs or a club (the map lights up their corridors) and links to the details.
import { votes, mps, clubs, NEZ, mpStats, mpTalk, laws, sessions, fmtDate, fmtDur, plural, voteHeadline, shortTitle, dayKey, fmtTime } from "./data";
import { mpExtra } from "./extra";

export interface Fact { k: string; big: string; t: string; href: string; mps?: string[]; club?: string }

const pct = (x: number) => `${Math.round(x * 100)} %`;
const pct1 = (x: number) => `${(x * 100).toFixed(1).replace(".", ",")} %`;
const num = (n: number) => n.toLocaleString("sk-SK").replace(/ /g, " ");
const first = (name: string) => name;
// Slovak past tense agrees with gender; MP data has none, so infer it from the name (-ová/-á surnames, -a first names)
const fem = (name: string) => { const p = name.split(" "); const last = p[p.length - 1], f = p[0]; return /(ová|á)$/i.test(last) || (/a$/i.test(f) && !/^(Nikola|Kosta|Saša)$/i.test(f)); };
const a = (name: string) => (fem(name) ? "a" : "");
const mpHref = (id: string) => `/poslanci/${id}/`;

export function buildFacts(): Fact[] {
  const out: Fact[] = [];
  const add = (f: Fact | null | false | undefined) => { if (f && f.big && f.t) out.push(f); };
  if (!votes.length) return out;
  const total = votes.length;
  // MPs who sat through at least a third of the term, so substitutes do not top the rankings
  const regular = mps.filter((m) => mpStats(m.id).total >= total / 3);
  const by = <T,>(arr: T[], f: (x: T) => number) => arr.slice().sort((a, b) => f(b) - f(a));

  add({ k: "Hlasovania", big: num(total), t: `Toľkokrát už poslanci v tomto volebnom období hlasovali.`, href: "/hlasovania/" });
  const passed = votes.filter((v) => v.passed).length;
  add({ k: "Výsledky", big: pct(passed / total), t: `hlasovaní skončilo schválením. Neschválených bolo ${num(votes.filter((v) => v.passed === false).length)}.`, href: "/hlasovania/?res=1" });

  // attendance
  const att = by(regular, (m) => mpStats(m.id).attendance ?? 0);
  if (att.length) { const m = att[0]; add({ k: "Dochádzka", big: pct1(mpStats(m.id).attendance!), t: `Najvyššiu účasť na hlasovaniach má ${first(m.name)} (${m.club}).`, href: mpHref(m.id), mps: [m.id] });
    const w = att[att.length - 1]; add({ k: "Dochádzka", big: pct(mpStats(w.id).attendance!), t: `Najnižšiu účasť na hlasovaniach má ${w.name} (${w.club}).`, href: mpHref(w.id), mps: [w.id] }); }
  const avgAtt = regular.reduce((s, m) => s + (mpStats(m.id).attendance ?? 0), 0) / (regular.length || 1);
  add({ k: "Dochádzka", big: pct(avgAtt), t: `je priemerná účasť poslancov na hlasovaniach v tomto volebnom období.`, href: "/statistiky/#rebricky-att" });

  // loyalty to the club
  const loy = by(regular.filter((m) => m.club !== NEZ && mpStats(m.id).loyalty !== null), (m) => -(mpStats(m.id).loyalty ?? 1));
  if (loy.length) { const m = loy[0], s = mpStats(m.id); add({ k: "Proti vlastnému klubu", big: `${num(s.rebels.length)}-krát`, t: `hlasoval${a(m.name)} ${m.name} inak ako väčšina klubu ${m.club}. Je to najviac zo všetkých.`, href: mpHref(m.id), mps: [m.id] }); }
  const clubLoy = clubs.filter((c) => c.name !== NEZ).map((c) => { const ms = regular.filter((m) => m.club === c.name && mpStats(m.id).loyalty !== null);
    return { c, v: ms.reduce((s, m) => s + mpStats(m.id).loyalty!, 0) / (ms.length || 1), n: ms.length }; }).filter((x) => x.n >= 3).sort((a, b) => b.v - a.v);
  if (clubLoy.length > 1) {
    add({ k: "Jednota klubov", big: pct1(clubLoy[0].v), t: `Najjednotnejšie hlasuje klub ${clubLoy[0].c.name}. Toľko hlasov jeho členov sa zhoduje s väčšinou klubu.`, href: "/statistiky/", club: clubLoy[0].c.name });
    const l = clubLoy[clubLoy.length - 1]; add({ k: "Jednota klubov", big: pct1(l.v), t: `Najmenej jednotne hlasuje klub ${l.c.name}. Toľko hlasov jeho členov sa zhoduje s väčšinou klubu.`, href: "/statistiky/", club: l.c.name });
  }

  // close and unanimous votes
  const margin = (v: (typeof votes)[number]) => Math.abs(v.counts.Z - v.counts.P);
  const recent = votes.filter((v) => Date.parse(votes[0].datetime) - Date.parse(v.datetime) < 90 * 864e5 && v.counts.Z + v.counts.P > 100);
  const close = recent.slice().sort((a, b) => margin(a) - margin(b))[0];
  if (close) add({ k: "Tesné hlasovanie", big: `${close.counts.Z} : ${close.counts.P}`, t: `${shortTitle(voteHeadline(close), 110)} (${fmtDate(close.datetime)}, ${close.passed ? "schválené" : "neschválené"})`, href: `/hlasovania/${close.id}/` });
  const tight = votes.filter((v) => v.counts.Z + v.counts.P > 100 && margin(v) <= 3).length;
  add(tight > 0 && { k: "Tesné hlasovania", big: num(tight), t: `${plural(tight, "hlasovanie rozhodli", "hlasovania rozhodli", "hlasovaní rozhodli")} najviac tri hlasy.`, href: "/hlasovania/" });
  const unan = votes.filter((v) => v.counts.P === 0 && v.counts.Z > 75).length;
  add(unan > 0 && { k: "Zhoda", big: num(unan), t: `${plural(unan, "hlasovanie prešlo", "hlasovania prešli", "hlasovaní prešlo")} bez jediného hlasu proti.`, href: "/hlasovania/" });

  // when they vote
  const perDay = new Map<string, number>(); for (const v of votes) { const d = dayKey(v.datetime); perDay.set(d, (perDay.get(d) ?? 0) + 1); }
  const top = [...perDay].sort((a, b) => b[1] - a[1])[0];
  if (top) add({ k: "Rekord", big: num(top[1]), t: `hlasovaní za jediný deň, ${fmtDate(top[0] + "T12:00:00")}. Viac ich nebolo v žiadny iný deň.`, href: "/schodze/" });
  const late = votes.filter((v) => Number(fmtTime(v.datetime).slice(0, 2)) >= 19);
  add(late.length > 0 && { k: "Neskoro večer", big: `${num(late.length)}-krát`, t: `sa hlasovalo po 19. hodine.`, href: "/hlasovania/" });
  const lastWeek = votes.filter((v) => Date.parse(votes[0].datetime) - Date.parse(v.datetime) < 7 * 864e5).length;
  add(lastWeek > 0 && { k: "Posledný týždeň", big: num(lastWeek), t: `${plural(lastWeek, "hlasovanie", "hlasovania", "hlasovaní")} za týždeň do ${fmtDate(votes[0].datetime)}.`, href: "/hlasovania/" });

  // laws and sessions
  const bills = (kind: string) => laws.filter((l) => l.kind === kind && /zákon/i.test(l.title) && (l.status === "schválený" || l.status === "neschválený"));
  const gov = bills("Vládny návrh"), gok = gov.filter((l) => l.status === "schválený").length;
  add(gov.length > 0 && { k: "Zákony", big: num(gok), t: `${plural(gok, "vládny návrh zákona parlament schválil", "vládne návrhy zákonov parlament schválil", "vládnych návrhov zákonov parlament schválil")}. Neprešlo ich ${num(gov.length - gok)}.`, href: "/zakony/" });
  const mpb = bills("Poslanecký návrh"), mok = mpb.filter((l) => l.status === "schválený").length;
  add(mpb.length > 10 && { k: "Poslanecké návrhy", big: pct(mok / mpb.length), t: `poslaneckých návrhov zákonov parlament schválil. Z ${num(mpb.length)} prešlo ${num(mok)}.`, href: "/zakony/" });
  const longS = sessions.slice().sort((a, b) => b.days.length - a.days.length)[0];
  if (longS) add({ k: "Schôdze", big: `${longS.days.length} dní`, t: `rokovala najdlhšia, ${longS.n}. schôdza. Hlasovalo sa na nej ${num(longS.votes.length)}-krát.`, href: `/schodze/${longS.n}/` });
  add({ k: "Schôdze", big: num(sessions.length), t: `${plural(sessions.length, "schôdza s hlasovaním je", "schôdze s hlasovaním sú", "schôdzí s hlasovaním je")} za parlamentom v tomto volebnom období.`, href: "/schodze/" });

  // individual voting habits
  const count = (code: string) => { const n = new Map<string, number>(); for (const v of votes) for (const [id, c] of Object.entries(v.votes)) if (c === code) n.set(id, (n.get(id) ?? 0) + 1); return n; };
  const abst = count("?"), none = count("N");
  const ab = by(mps, (m) => abst.get(m.id) ?? 0)[0];
  if (ab && abst.get(ab.id)) add({ k: "Zdržal sa", big: `${num(abst.get(ab.id)!)}-krát`, t: `sa zdržal${a(ab.name)} hlasovania ${ab.name}. Nikto iný nie je nerozhodný tak často.`, href: mpHref(ab.id), mps: [ab.id] });
  const nn = by(mps, (m) => none.get(m.id) ?? 0)[0];
  if (nn && none.get(nn.id)) add({ k: "Prítomný, nehlasoval", big: `${num(none.get(nn.id)!)}-krát`, t: `bol${a(nn.name)} ${nn.name} v sále, ale nehlasoval${a(nn.name)}.`, href: mpHref(nn.id), mps: [nn.id] });

  // debate
  const talkers = by(mps, (m) => mpTalk(m.id).seconds);
  if (talkers[0] && mpTalk(talkers[0].id).seconds) add({ k: "Rozprava", big: fmtDur(mpTalk(talkers[0].id).seconds), t: `rečnil${a(talkers[0].name)} v pléne ${talkers[0].name}. Nikto iný nehovoril dlhšie.`, href: `${mpHref(talkers[0].id)}vystupenia/`, mps: [talkers[0].id] });
  const fact = by(mps, (m) => mpTalk(m.id).factual)[0];
  if (fact && mpTalk(fact.id).factual) add({ k: "Faktické poznámky", big: num(mpTalk(fact.id).factual), t: `faktických poznámok ${fem(fact.name) ? "predniesla" : "predniesol"} ${fact.name}, najviac zo všetkých.`, href: `${mpHref(fact.id)}vystupenia/`, mps: [fact.id] });
  const allSec = mps.reduce((s, m) => s + mpTalk(m.id).seconds, 0);
  add(allSec > 3600 && { k: "Rozprava", big: `${num(Math.round(allSec / 3600))} h`, t: `trvali v súčte všetky vystúpenia súčasných poslancov v pléne.`, href: "/statistiky/#rebricky-talk" });
  const silent = mps.filter((m) => mpStats(m.id).total >= total / 3 && mpTalk(m.id).count === 0);
  add(silent.length > 0 && { k: "Mlčiaci", big: num(silent.length), t: `${plural(silent.length, "poslanec ešte v pléne nevystúpil", "poslanci ešte v pléne nevystúpili", "poslancov ešte v pléne nevystúpilo")} ani raz.`, href: "/poslanci/", mps: silent.map((m) => m.id) });

  // initiative
  const amend = by(mps, (m) => mpExtra.get(m.id)?.amendments.length ?? 0)[0];
  if (amend && mpExtra.get(amend.id)?.amendments.length) add({ k: "Pozmeňujúce návrhy", big: num(mpExtra.get(amend.id)!.amendments.length), t: `pozmeňujúcich návrhov podal${a(amend.name)} ${amend.name}, najviac zo všetkých.`, href: mpHref(amend.id), mps: [amend.id] });
  const billMp = by(mps, (m) => mpExtra.get(m.id)?.bills.length ?? 0)[0];
  if (billMp && mpExtra.get(billMp.id)?.bills.length) add({ k: "Návrhy zákonov", big: num(mpExtra.get(billMp.id)!.bills.length), t: `návrhov zákonov predložil${a(billMp.name)} ${billMp.name}, sám${fem(billMp.name) ? "a" : ""} alebo s inými poslancami. Je to najviac zo všetkých.`, href: mpHref(billMp.id), mps: [billMp.id] });
  const interp = by(mps, (m) => mpExtra.get(m.id)?.interpellations.length ?? 0)[0];
  if (interp && mpExtra.get(interp.id)?.interpellations.length) add({ k: "Interpelácie", big: num(mpExtra.get(interp.id)!.interpellations.length), t: `interpelácií adresoval${a(interp.name)} členom vlády ${interp.name}, najviac zo všetkých.`, href: mpHref(interp.id), mps: [interp.id] });
  const trips = by(mps, (m) => mpExtra.get(m.id)?.trips.length ?? 0)[0];
  if (trips && mpExtra.get(trips.id)?.trips.length) add({ k: "Zahraničné cesty", big: num(mpExtra.get(trips.id)!.trips.length), t: `zahraničných pracovných ciest absolvoval${a(trips.name)} ${trips.name}, najviac zo všetkých.`, href: mpHref(trips.id), mps: [trips.id] });

  // who they are
  const nez = mps.filter((m) => m.club === NEZ);
  add(nez.length > 0 && { k: "Nezaradení", big: num(nez.length), t: `${plural(nez.length, "poslanec nie je", "poslanci nie sú", "poslancov nie je")} členom žiadneho poslaneckého klubu.`, href: "/poslanci/", club: NEZ });
  const big = clubs.filter((c) => c.name !== NEZ)[0];
  if (big) add({ k: "Kluby", big: num(big.size), t: `poslancov má najväčší klub ${big.name}.`, href: "/poslanci/", club: big.name });
  const now = Date.parse(votes[0].datetime), age = (b: string) => Math.floor((now - Date.parse(b)) / (365.25 * 864e5));
  const withAge = mps.filter((m) => m.born && /^\d{4}-\d\d-\d\d$/.test(m.born));
  if (withAge.length) { const y = by(withAge, (m) => Date.parse(m.born!))[0], o = by(withAge, (m) => -Date.parse(m.born!))[0];
    add({ k: "Vek", big: `${age(y.born!)} rokov`, t: `má ${fem(y.name) ? "najmladšia poslankyňa" : "najmladší poslanec"}, ${y.name} (${y.club}).`, href: mpHref(y.id), mps: [y.id] });
    add({ k: "Vek", big: `${age(o.born!)} rokov`, t: `má ${fem(o.name) ? "najstaršia poslankyňa" : "najstarší poslanec"}, ${o.name} (${o.club}).`, href: mpHref(o.id), mps: [o.id] });
    const avg = withAge.reduce((s, m) => s + age(m.born!), 0) / withAge.length;
    add({ k: "Vek", big: `${Math.round(avg)} rokov`, t: `je priemerný vek poslancov.`, href: "/poslanci/" }); }
  const towns = new Map<string, string[]>(); for (const m of mps) if (m.city) (towns.get(m.city) ?? towns.set(m.city, []).get(m.city)!).push(m.id);
  const topTown = [...towns].sort((a, b) => b[1].length - a[1].length)[0];
  if (topTown && topTown[1].length > 2) add({ k: "Bydlisko", big: num(topTown[1].length), t: `poslancov uvádza ako bydlisko ${topTown[0]}. Žiadne iné miesto nemá viac.`, href: "/moj-poslanec/", mps: topTown[1] });
  return out;
}
