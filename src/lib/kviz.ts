// Questions of the quiz "Rozsvieťte sálu". Every calendar month has its own set: a third of the rules, questions about MPs and
// about the votes of the last month with votes. Everything is computed from data/ at build time, nothing is typed in by hand.
// The page carries this and the next month and the browser picks one, so the set changes at midnight without a new build.
// Independent check of every answer: scripts/test_kviz.py. MPs are drawn club by club, so each club is asked about equally often;
// questions never ask which party or club someone belongs to and never rate anybody.
import { votes, mps, clubs, mpById, photo, isFinal, stageOf, speeches, isChairing, dayKey, plural, type Vote, type Mp } from "./data";
import { committees, changes } from "./extra";
import { lawShort } from "./seo";
import { PRAVIDLA } from "./kviz-pravidla";

export type Otazka = { id: string; /** p = rules, h = MPs, m = votes of the month */ k: "p" | "h" | "m"; tema: string; q: string; foto?: string; meno?: string; text?: string; /** small line under the bill */ pod?: string;
  a?: string[]; ok?: number; odhad?: { min: number; max: number; tol: number; v: number }; f: string[]; src: [string, string];
  /** seats of the hall after the answer: vote codes, or 1 = lit */ s?: string; /** seat of the MP in question */ ja?: number };
export const PRVY = "2027-01";
const MES = ["január", "február", "marec", "apríl", "máj", "jún", "júl", "august", "september", "október", "november", "december"];
const V_MES = ["v januári", "vo februári", "v marci", "v apríli", "v máji", "v júni", "v júli", "v auguste", "v septembri", "v októbri", "v novembri", "v decembri"];
const num = (m: string) => +m.slice(0, 4) * 12 + +m.slice(5) - 1, mon = (n: number) => `${Math.floor(n / 12)}-${String(n % 12 + 1).padStart(2, "0")}`;
export const posun = (m: string, o: number) => mon(num(m) + o);
export const nazovMesiaca = (m: string) => `${MES[+m.slice(5) - 1]} ${m.slice(0, 4)}`;
/** this month in Bratislava, but not before the first one */
export const tento = () => { const m = dayKey(new Date().toISOString()).slice(0, 7); return m < PRVY ? PRVY : m; };

const hash = (t: string) => { let h = 2166136261; for (const c of t) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ (h >>> 13)) >>> 0; };
const mix = <T>(a: readonly T[], seed: string, key: (x: T) => string) => a.map((x) => [hash(`${seed}|${key(x)}`), x] as const).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const nf = (n: number) => n.toLocaleString("sk-SK");
/** answers in a fixed but mixed order */
const moznosti = (seed: string, dobra: string, zle: string[]) => { const a = mix([dobra, ...zle], seed, (x) => x); return { a, ok: a.indexOf(dobra) }; };

// seats: clubs by size from the left, inside a club by vote or by name (not the real seating plan)
const ci = new Map(clubs.map((c, i) => [c.name, i])), ORDER = "Z?NP0";
const sedia = (ids: string[], klub: (id: string) => string, code?: (id: string) => string) => ids.slice().sort((a, b) => (ci.get(klub(a)) ?? 99) - (ci.get(klub(b)) ?? 99)
  || (code ? ORDER.indexOf(code(a)) - ORDER.indexOf(code(b)) : 0) || mpById.get(a)!.sortName.localeCompare(mpById.get(b)!.sortName, "sk"));
const poradie = sedia(mps.map((m) => m.id), (id) => mpById.get(id)!.club);
const svietia = (je: (id: string) => boolean) => poradie.map((id) => (je(id) ? "1" : "0")).join("");
const hlasy = (v: Vote, ja?: string) => { const c = (id: string) => v.votes[id], o = sedia(Object.keys(v.votes).filter((id) => mpById.has(id)), (id) => v.clubs?.[id] ?? mpById.get(id)!.club, c);
  return { s: o.map(c).join(""), ...(ja ? { ja: o.indexOf(ja) } : {}) }; };

// nrsr.sk writes the committee role in the gender of the member ("členka", "podpredsedníčka"): the only source we use for it
const zena = new Map<string, boolean>();
for (const c of committees) for (const m of c.members) zena.set(m.mpId, /ka$|ná$/i.test(m.label));
const kraj = (m: Mp) => (m.region ? `${m.region} kraj` : null);
const krajov = new Map<string, number>(); for (const m of mps) { const k = kraj(m); if (k) krajov.set(k, (krajov.get(k) ?? 0) + 1); }
/** Name of the bill in plain words, without its number: "Novela zákona o službách zamestnanosti". Null when the title says too little
 *  or names the MPs who proposed it; such a vote is not used. */
const zakon = (v: Vote): string | null => {
  const t = lawShort(v.title).replace(/\s*č\.\s*\d+\/\d{4}\s*(?:Z\.\s*z\.?|Zb\.?)/iu, "").replace(/\s+a o zmene a doplnení.*$/iu, "").replace(/\s+/g, " ").trim();
  const s = /^Novela zákona [A-ZÁČĎÉÍĽŇÓŠŤÚÝŽ]/u.test(t) ? `Novela: ${t.slice(14)}` : t;
  return /^(?:Novela(?: zákona o |: )\S|Návrh (?:ústavného )?zákona o \S|Novela Ústavy)/u.test(s) && s.length >= 22 && s.length <= 120 && !/[A-ZÁČĎÉÍĽŇÓŠŤÚÝŽ]{4,}|posl\.|poslan|…/u.test(s) ? s : null;
};
const kedy = (v: Vote) => { const d = dayKey(v.datetime); return `${stageOf(v) === "prvé" ? "Prvé čítanie" : "Záverečné hlasovanie"} ${+d.slice(8)}.\u00a0${+d.slice(5, 7)}.\u00a0${d.slice(0, 4)}`; };
const vysledok = (v: Vote) => `Za ${v.counts.Z}, proti ${v.counts.P}, zdržalo sa ${v.counts["?"]}.`;
const ustavny = (v: Vote) => /ústavn\S+ zákona|Ústava Slovenskej/i.test(v.title);

function mesiacHlasovani(m: string) {
  // last month before m with enough votes on whole bills; parliament does not sit every month
  const n = new Map<string, number>(); for (const v of votes) if (isFinal(v)) { const k = dayKey(v.datetime).slice(0, 7); n.set(k, (n.get(k) ?? 0) + 1); }
  return [...n.keys()].filter((k) => k < m && n.get(k)! >= 9).sort().pop()!;
}

export function sada(m: string): Otazka[] {
  const zdroj = mesiacHlasovani(m), M = V_MES[+zdroj.slice(5) - 1] + " " + zdroj.slice(0, 4), out: Otazka[] = [];
  const vs = votes.filter((v) => dayKey(v.datetime).startsWith(zdroj)), finals = vs.filter(isFinal), vyber = mix(finals.filter((v) => zakon(v)), m, (v) => v.id), pouzite = new Set<string>();
  const kluc = (v: Vote) => zakon(v)!; // one question per bill, also when two bills have the same name
  const beriem = (f: (v: Vote) => boolean) => { const v = vyber.find((x) => !pouzite.has(kluc(x)) && f(x)); if (v) pouzite.add(kluc(v)); return v; };
  const add = (o: Otazka) => out.push(o);

  // ---- rules: a different third every month
  const od = (num(m) - num(PRVY) + 1200) * 8;
  for (let i = 0; i < 8; i++) { const p = PRAVIDLA[(od + i) % PRAVIDLA.length]; add({ id: `p-${p.id}`, k: "p", tema: "Pravidlá", q: p.q, ...moznosti(p.id, p.a[0], p.a.slice(1)), f: [p.f], src: p.src }); }

  // ---- MPs: the subject comes from another club every time
  const T = "Poslanci", skupiny = mix(clubs, m, (c) => c.name).map((c) => mix(mps.filter((x) => x.club === c.name && zena.has(x.id)), m, (x) => x.id)), boli = new Set<string>(); let g = 0;
  const poslanec = (f: (x: Mp) => boolean = () => true) => { for (let i = 0; i < skupiny.length; i++) { const s = skupiny[(g + i) % skupiny.length], x = s.find((y) => !boli.has(y.id) && f(y)); if (x) { g = (g + i + 1) % skupiny.length; boli.add(x.id); return x; } } };
  const profil = (x: Mp): [string, string] => ["Profil", `/poslanci/${x.id}/`], sam = (x: Mp) => ({ s: svietia((id) => id === x.id), ja: poradie.indexOf(x.id) });
  for (let i = 0; i < 3; i++) {
    const x = poslanec((y) => !!kraj(y)); if (!x) break; const k = kraj(x)!, n = krajov.get(k)!;
    add({ id: `h-kraj-${x.id}`, k: "h", tema: T, q: "Z ktorého kraja je?", foto: photo(x.id) ?? undefined, meno: x.name, ...moznosti(x.id, k, mix([...krajov.keys()].filter((y) => y !== k), x.id, (y) => y).slice(0, 2)),
      f: [`V sále svietia všetci poslanci z tohto kraja, spolu ${n}.`], src: ["Poslanci podľa krajov", "/kraje/"], s: svietia((id) => kraj(mpById.get(id)!) === k), ja: poradie.indexOf(x.id) });
  }
  for (let i = 0; i < 2; i++) {
    const x = poslanec((y) => !!photo(y.id)); if (!x) break;
    const ine = mix(mps.filter((y) => y.id !== x.id && y.club !== x.club && zena.get(y.id) === zena.get(x.id)), x.id, (y) => y.id).slice(0, 2); for (const y of ine) boli.add(y.id);
    add({ id: `h-foto-${x.id}`, k: "h", tema: T, q: "Kto je na fotografii?", foto: photo(x.id)!, ...moznosti(x.id, x.name, ine.map((y) => y.name)), f: kraj(x) ? [`${kraj(x)}.`] : [], src: profil(x), ...sam(x) });
  }
  for (let i = 0; i < 3; i++) {
    let x: Mp | undefined, v: Vote | undefined;
    // the MP first (another club each time), then a contested bill on which the MP voted for, against or abstained
    x = poslanec((y) => vyber.some((f) => !pouzite.has(kluc(f)) && f.counts.Z >= 20 && f.counts.P + f.counts["?"] >= 20 && "ZP?".includes(f.votes[y.id] ?? "x")));
    if (!x) break; v = beriem((f) => f.counts.Z >= 20 && f.counts.P + f.counts["?"] >= 20 && "ZP?".includes(f.votes[x!.id] ?? "x")); if (!v) break;
    const z = zena.get(x.id)!, L: Record<string, string> = { Z: "Za", P: "Proti", "?": z ? "Zdržala sa" : "Zdržal sa" }, c = v.votes[x.id];
    add({ id: `h-hlas-${x.id}-${v.id}`, k: "h", tema: T, q: z ? "Ako hlasovala o tomto návrhu?" : "Ako hlasoval o tomto návrhu?", foto: photo(x.id) ?? undefined, meno: x.name, text: zakon(v)!, pod: kedy(v), a: ["Z", "P", "?"].map((y) => L[y]), ok: "ZP?".indexOf(c),
      f: [v.passed ? "Návrh prešiel." : "Návrh neprešiel.", vysledok(v)], src: ["Kto ako hlasoval", `/hlasovania/${v.id}/`], ...hlasy(v, x.id) });
  }
  const seda = committees.map((c) => ({ c, p: mpById.get(c.members.find((y) => /^predsed/i.test(y.label))?.mpId ?? "") })).filter((x) => x.p && !/kontroln|preskúmav/i.test(x.c.name));
  for (const { c, p } of mix(seda, m, (x) => String(x.c.id)).slice(0, 2)) {
    const ine = mix(seda.filter((x) => x.p!.id !== p!.id), `${m}${c.id}`, (x) => x.p!.id).slice(0, 2).map((x) => x.p!.name), ids = new Set(c.members.map((y) => y.mpId));
    add({ id: `h-vybor-${c.id}`, k: "h", tema: T, q: "Kto vedie tento výbor?", text: c.name.replace(/\s+NR SR/, ""), ...moznosti(`${m}${c.id}`, p!.name, ine), f: ["V sále svietia členovia výboru."], src: ["Členovia výboru", `/vybory/${c.id}/`], s: svietia((id) => ids.has(id)), ja: poradie.indexOf(p!.id) });
  }
  { // most factual remarks; only counts, the lengths published by nrsr.sk are wrong
    const n = new Map<string, number>(); for (const x of speeches) if (x.mpId && /faktick/i.test(x.kind) && !isChairing(x) && dayKey(x.start).startsWith(zdroj)) n.set(x.mpId, (n.get(x.mpId) ?? 0) + 1);
    const r = [...n].filter(([id]) => mps.some((x) => x.id === id)).sort((a, b) => b[1] - a[1]), x = r[0] && mpById.get(r[0][0])!;
    if (x && r[1] && r[0][1] >= 10 && r[0][1] >= r[1][1] * 1.15) {
      const ine = mix(r.slice(1, 9).filter(([id]) => mpById.get(id)!.club !== x.club), m, (y) => y[0]).slice(0, 2).map(([id]) => mpById.get(id)!.name);
      if (ine.length === 2) add({ id: `h-fakt-${x.id}`, k: "h", tema: T, q: `Kto mal ${M} najviac faktických poznámok?`, ...moznosti(`${m}f`, x.name, ine), f: [`Spolu ${r[0][1]} ${plural(r[0][1], "faktická poznámka", "faktické poznámky", "faktických poznámok")} za mesiac.`], src: profil(x), ...sam(x) });
    }
  }
  { // youngest of three, born at least four years apart from the others
    const s = mix(mps.filter((x) => x.born && !boli.has(x.id)), `${m}v`, (x) => x.id), x = s.find((y) => +y.born!.slice(0, 4) >= 1980);
    const ine = x ? s.filter((y) => y.club !== x.club && +x.born!.slice(0, 4) - +y.born!.slice(0, 4) >= 4 && +x.born!.slice(0, 4) - +y.born!.slice(0, 4) <= 14).slice(0, 2) : [];
    if (x && ine.length === 2) add({ id: `h-vek-${x.id}`, k: "h", tema: T, q: "Kto z nich je najmladší?", ...moznosti(`${m}v`, x.name, ine.map((y) => y.name)), f: [`${x.name}, ročník ${x.born!.slice(0, 4)}.`, ...ine.map((y) => `${y.name}, ročník ${y.born!.slice(0, 4)}.`)], src: profil(x), ...sam(x) });
  }
  { const n = [...krajov].sort((a, b) => b[1] - a[1]), i = num(m) % n.length, [k, c] = n[i]; // a different region every month
    add({ id: `h-pocet-${k}`, k: "h", tema: T, q: "Koľko poslancov je z tohto kraja?", text: k, odhad: { min: 0, max: 60, tol: 4, v: c }, f: [`Spolu ${c}.`, "V sále svietia všetci poslanci z tohto kraja."], src: ["Poslanci podľa krajov", "/kraje/"], s: svietia((id) => kraj(mpById.get(id)!) === k) }); }
  { const z = changes.find((c) => c.date.startsWith(zdroj) && /náhradníka získaný/.test(c.status) && c.mpId && mpById.has(c.mpId)), x = z && mpById.get(z.mpId!)!;
    if (x) { const w = /náhradníčka/.test(z!.reason ?? ""), ine = mix(mps.filter((y) => y.id !== x.id && zena.get(y.id) === w), `${m}n`, (y) => y.id).slice(0, 2).map((y) => y.name);
      add({ id: `h-novy-${x.id}`, k: "h", tema: T, q: w ? `Kto ${M} získal mandát ako náhradníčka?` : `Kto ${M} získal mandát ako náhradník?`, ...moznosti(`${m}n`, x.name, ine), f: [`Mandát získaný ${+z!.date.slice(8)}. ${+z!.date.slice(5, 7)}. ${z!.date.slice(0, 4)}.`], src: profil(x) }); } }

  // ---- votes of the month
  const Z = cap(nazovMesiaca(zdroj)), odk = (v: Vote): [string, string] => ["Kto ako hlasoval", `/hlasovania/${v.id}/`];
  const presiel = (v: Vote) => add({ id: `m-presiel-${v.id}`, k: "m", tema: Z, q: "Prešiel tento návrh?", text: zakon(v)!, pod: kedy(v), a: ["Prešiel", "Neprešiel"], ok: v.passed ? 0 : 1,
    f: [vysledok(v), ...(ustavny(v) ? ["Na zmenu ústavy treba 90 hlasov."] : [])], src: odk(v), ...hlasy(v) });
  // half of them passed, half did not; when few bills failed in the final vote, one stopped in the first reading is added
  const zle = [beriem((v) => v.passed === false && v.counts.Z >= 20), beriem((v) => v.passed === false && v.counts.Z >= 20)].filter((v): v is Vote => !!v);
  for (const v of mix(vs.filter((x) => zakon(x) && stageOf(x) === "prvé" && x.passed === false && /druhom čítaní/i.test(x.detail ?? "") && x.counts.Z >= 20), m, (x) => x.id)) { if (zle.length >= 2) break; if (!pouzite.has(kluc(v))) { pouzite.add(kluc(v)); zle.push(v); } }
  const dobre = zle.map(() => beriem((v) => !!v.passed && v.counts.Z < 100)).filter((v): v is Vote => !!v);
  for (const v of [...zle, ...dobre]) presiel(v);
  { const x = beriem((v) => v.counts.Z >= 110), ine = x ? [0, 1].map(() => beriem((v) => x.counts.Z - v.counts.Z >= 20)).filter((v): v is Vote => !!v) : [];
    if (x && ine.length === 2) {
      add({ id: `m-najviac-${x.id}`, k: "m", tema: Z, q: "Ktorý z týchto návrhov získal najviac hlasov?", ...moznosti(m, zakon(x)!, ine.map((v) => zakon(v)!)), f: [vysledok(x)], src: odk(x), ...hlasy(x) }); } }
  for (let i = 0; i < 2; i++) { const v = beriem((x) => (i ? x.counts.Z < 90 : x.counts.Z >= 90)) ?? beriem(() => true); if (!v) break;
    add({ id: `m-za-${v.id}`, k: "m", tema: Z, q: "Koľko poslancov bolo za?", text: zakon(v)!, pod: kedy(v), odhad: { min: 0, max: 150, tol: 8, v: v.counts.Z }, f: [vysledok(v)], src: odk(v), ...hlasy(v) }); }
  add({ id: `m-pocet-${zdroj}`, k: "m", tema: Z, q: `Koľkokrát poslanci ${M} hlasovali?`, odhad: { min: 0, max: 600, tol: 40, v: vs.length }, f: [`Spolu ${nf(vs.length)} ${plural(vs.length, "hlasovanie", "hlasovania", "hlasovaní")}.`], src: ["Všetky hlasovania", "/hlasovania/"] });
  { const n = new Set(finals.filter((v) => v.passed).map((v) => v.tlac)).size; add({ id: `m-zakony-${zdroj}`, k: "m", tema: Z, q: `Koľko zákonov parlament ${M} schválil?`, odhad: { min: 0, max: 80, tol: 5, v: n }, f: [`Spolu ${n} ${plural(n, "zákon", "zákony", "zákonov")}.`], src: ["Zákony", "/zakony/"] }); }
  { const d = new Map<string, number>(); for (const v of vs) d.set(dayKey(v.datetime), (d.get(dayKey(v.datetime)) ?? 0) + 1); const r = [...d].sort((a, b) => b[1] - a[1]), den = (x: string) => `${+x.slice(8)}. ${+x.slice(5, 7)}. ${x.slice(0, 4)}`;
    if (r.length >= 3 && r[0][1] >= r[1][1] * 1.2) add({ id: `m-den-${zdroj}`, k: "m", tema: Z, q: `V ktorý deň sa ${M} hlasovalo najviac?`, ...moznosti(m, den(r[0][0]), mix(r.slice(1), m, (x) => x[0]).slice(0, 2).map((x) => den(x[0]))), f: [`V ten deň bolo ${r[0][1]} hlasovaní.`], src: ["Schôdze", "/schodze/"] }); }
  return out;
}
/** sets of this and the next month for the page */
export const mesacne = () => { const a = tento(), b = posun(a, 1); return { [a]: sada(a), [b]: sada(b) }; };
