"""Nezávislá kontrola kvízu „Rozsvieťte sálu“: každú odpoveď počíta znova z data/, bez kódu webu (src/lib/kviz.ts).

  python scripts/test_kviz.py                                         dist/kviz/index.html po zostavení
  python scripts/test_kviz.py https://faktickapoznamka.sk/kviz/       živý web
Pri chybe skončí kódom 1.
"""
import collections, datetime as dt, glob, html, json, re, sys, urllib.request
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parent.parent; D = ROOT / "data"
load = lambda p: json.loads((D / p).read_text(encoding="utf-8"))
src = sys.argv[1] if len(sys.argv) > 1 else str(ROOT / "dist/kviz/index.html")
page = urllib.request.urlopen(urllib.request.Request(src, headers={"User-Agent": "faktickapoznamka-kontrola"}), timeout=60).read().decode() if src.startswith("http") else Path(src).read_text(encoding="utf-8")
SADY = json.loads(html.unescape(re.search(r'<script type="application/json" id="kviz-data">(.*?)</script>', page, re.S).group(1)))

den = lambda iso: dt.datetime.fromisoformat(iso).astimezone(ZoneInfo("Europe/Bratislava")).date().isoformat()
V = {v["id"]: v for v in (json.loads(Path(f).read_text(encoding="utf-8")) for f in glob.glob(str(D / "votes/*.json"))) if not re.match(r"prezentácia(\s+č\.\s*\d+)?\.?$", v["title"].strip(), re.I)}
MP = {m["id"]: m for m in load("mps.json")}; posledne = max(V.values(), key=lambda v: (v["datetime"], int(v["id"])))
DNES = {i: MP[i] for i in posledne["votes"]}; VYBORY = {str(c["id"]): c for c in load("extra/committees.json")}
kraj = lambda m: re.sub(r"\s*kraj$", "", m["region"]) + " kraj" if m.get("region") else None
KRAJE = collections.Counter(filter(None, map(kraj, DNES.values())))
meno = collections.defaultdict(list)
for m in DNES.values(): meno[m["name"]].append(m)
MES = {"januári": 1, "februári": 2, "marci": 3, "apríli": 4, "máji": 5, "júni": 6, "júli": 7, "auguste": 8, "septembri": 9, "októbri": 10, "novembri": 11, "decembri": 12}
MESN = ["január", "február", "marec", "apríl", "máj", "jún", "júl", "august", "september", "október", "november", "december"]
def zaver(v):
    d = v.get("detail") or ""
    return bool(re.search(r"celk|celok", d, re.I)) and not re.search("uznesen", d, re.I) or not d and re.search(r"[-–]\s*(?:\S+ a )?tretie\s+čítanie", v["title"], re.I) and not re.search("pripomienk\\S* prezident", v["title"], re.I)
FAKT = collections.defaultdict(collections.Counter); kluc = lambda s: re.sub(r"\s+", " ", s.replace(",", "")).strip().lower(); podla = {kluc(m["sortName"]): i for i, m in MP.items()}
for f in glob.glob(str(D / "speeches/*.json")):
    for x in json.loads(Path(f).read_text(encoding="utf-8")):
        if "faktick" in x["kind"].lower() and kluc(x["speaker"]) in podla: FAKT[den(x["start"])[:7]][podla[kluc(x["speaker"])]] += 1

chyby = []; pocet = 0; opytani = collections.defaultdict(collections.Counter)
for mes, sada in SADY.items():
    ids = [q["id"] for q in sada]; druhy = collections.Counter(q["k"] for q in sada)
    if len(set(ids)) != len(ids): chyby.append(f"{mes}: rovnaká otázka dvakrát")
    if druhy["p"] < 8 or druhy["h"] < 8 or druhy["m"] < 4: chyby.append(f"{mes}: málo otázok {dict(druhy)}")
    for q in sada:
        pocet += 1; i = q["id"]; zle = lambda t: chyby.append(f"{mes} {i}: {t}")
        a = q["a"][q["ok"]] if "a" in q else None; cislo = q["odhad"]["v"] if "odhad" in q else None; text = " ".join(q["f"]); d = i.split("-")
        if re.search(r"undefined|NaN|null|Infinity", json.dumps(q, ensure_ascii=False)): zle("v texte chýba údaj")
        if a is not None and (len(set(q["a"])) != len(q["a"]) or len(q["a"]) < 2): zle("zlé možnosti")
        if cislo is not None and not q["odhad"]["min"] <= cislo <= q["odhad"]["max"]: zle("mimo stupnice")
        if not q["f"] or not all(q["src"]): zle("chýba vysvetlenie alebo zdroj")
        # strana ani klub nesmú byť v otázke
        if any(re.search(rf"(?<!\w){re.escape(k)}(?!\w)", " ".join([q["q"], q.get("text", ""), *q.get("a", []), text])) for k in {m["club"] for m in MP.values()} - {"Nezaradení"}): zle("spomína klub")
        m = re.search(r"\bvo? (\w+) (\d{4})", q["q"]); zdroj = f"{m[2]}-{MES[m[1]]:02d}" if m and m[1] in MES else None
        if q["k"] == "m" and not zdroj: n, r = q["tema"].split(); zdroj = f"{r}-{MESN.index(n.lower()) + 1:02d}"
        if zdroj and zdroj >= mes: zle(f"zdroj {zdroj} nie je skončený mesiac")
        vm = [v for v in V.values() if zdroj and den(v["datetime"]).startswith(zdroj)]; odkaz = V.get(q["src"][1].strip("/").split("/")[-1]) if q["src"][1].startswith("/hlasovania/") else None
        if odkaz:  # počty a farby kresiel podľa menovitého hlasovania, nie podľa súhrnu na nrsr.sk
            c = collections.Counter(odkaz["votes"].values())
            if f"Za {c['Z']}, proti {c['P']}, zdržalo sa {c['?']}." not in text: zle(f"počty hlasov {dict(c)}")
            if collections.Counter(q["s"]) != c: zle("farby kresiel nesedia s hlasovaním")
            if q.get("pod") and "{}. {}. {}".format(int(den(odkaz["datetime"])[8:]), int(den(odkaz["datetime"])[5:7]), den(odkaz["datetime"])[:4]) not in q["pod"].replace("\u00a0", " "): zle("dátum hlasovania")
            for slovo in re.findall(r"\w{5,}", re.sub(r"^(Novela|Návrh)\b[: ]*(ústavného )?(zákona)?|Ústavy", "", q.get("text", ""))):
                if slovo.lower() not in odkaz["title"].lower(): zle(f"názov zákona nesedí: {slovo}")
        if i.startswith("h-kraj"):
            x = MP[d[2]]
            if a != kraj(x) or x["id"] not in DNES or q["meno"] != x["name"] or f"spolu {KRAJE[a]}." not in text or q["s"].count("1") != KRAJE[a]: zle("kraj")
            if not q["foto"].endswith(f"/{x['id']}.jpg"): zle("fotka")
        elif i.startswith("h-foto"):
            if a != MP[d[2]]["name"] or not q["foto"].endswith(f"/{d[2]}.jpg") or not (ROOT / f"public{q['foto']}").exists(): zle("fotka")
            if kraj(MP[d[2]]) and kraj(MP[d[2]]) not in text: zle("kraj")
        elif i.startswith("h-hlas"):
            x, v = MP[d[2]], V[d[3]]; h = {"Za": "Z", "Proti": "P", "Zdržal sa": "?", "Zdržala sa": "?"}[a]
            if v is not odkaz or v["votes"][x["id"]] != h or q["meno"] != x["name"] or not q["foto"].endswith(f"/{x['id']}.jpg") or q["s"][q["ja"]] != h: zle("hlas poslanca")
            if ("Návrh prešiel." in text) != v["passed"]: zle("výsledok hlasovania")
        elif i.startswith("h-vybor"):
            c = VYBORY[d[2]]; p = next(x["mpId"] for x in c["members"] if x["role"].startswith("predsed"))
            if a != MP[p]["name"] or q["text"].split()[0] not in c["name"] or q["s"].count("1") != len({x["mpId"] for x in c["members"]} & set(DNES)): zle("výbor")
        elif i.startswith("h-fakt"):
            r = [(MP[k]["name"], n) for k, n in FAKT[zdroj].most_common() if k in DNES]
            if r[0][0] != a or r[1][1] >= r[0][1] or f"Spolu {r[0][1]} " not in text: zle(f"faktické poznámky {r[:2]}")
        elif i.startswith("h-vek"):
            r = {n: meno[n][0]["born"] for n in q["a"]}
            if max(r, key=r.get) != a or any(f"{n}, ročník {b[:4]}." not in text for n, b in r.items()): zle(f"ročníky {r}")
        elif i.startswith("h-pocet"):
            if KRAJE[q["text"]] != cislo or q["s"].count("1") != cislo: zle("počet z kraja")
        elif i.startswith("h-novy"):
            z = [c for c in load("extra/changes.json") if c["mpId"] == d[2] and c["date"].startswith(zdroj) and "náhradníka získaný" in (c["status"] or "")]
            if not z or MP[d[2]]["name"] != a or any(c["mpId"] and MP.get(c["mpId"], {}).get("name") in set(q["a"]) - {a} for c in load("extra/changes.json") if c["date"].startswith(zdroj)): zle("náhradník")
        elif i.startswith("m-presiel"):
            v = V[d[2]]
            if v is not odkaz or (a == "Prešiel") != v["passed"] or den(v["datetime"])[:7] != zdroj: zle("výsledok")
        elif i.startswith("m-najviac"):
            v = V[d[2]]; norm = lambda t: set(re.findall(r"\w{5,}", t.lower())) - {"novela", "návrh", "zákona"}
            for t in set(q["a"]) - {a}:
                if (z := max((x["counts"]["Z"] for x in vm if zaver(x) and norm(t) <= set(re.findall(r"\w{5,}", x["title"].lower()))), default=999)) >= v["counts"]["Z"]: zle(f"„{t}“ mal {z} hlasov")
            if not norm(a) <= set(re.findall(r"\w{5,}", v["title"].lower())): zle("názov víťazného návrhu")
        elif i.startswith("m-za-"):
            if V[d[2]]["counts"]["Z"] != cislo or odkaz is not V[d[2]]: zle("počet hlasov za")
        elif i.startswith("m-pocet"):
            if len(vm) != cislo: zle(f"hlasovaní je {len(vm)}")
        elif i.startswith("m-zakony"):
            n = len({v["tlac"] for v in vm if zaver(v) and v["passed"]})
            if n != cislo: zle(f"schválených zákonov je {n}")
        elif i.startswith("m-den"):
            r = collections.Counter(den(v["datetime"]) for v in vm).most_common(2); k = r[0][0]
            if a != f"{int(k[8:])}. {int(k[5:7])}. {k[:4]}" or r[1][1] == r[0][1] or f"bolo {r[0][1]} " not in text: zle(f"deň {r}")
        elif not i.startswith("p-"): zle("neznámy druh otázky, doplňte ho do kontroly")
        if i.split("-")[1] in ("kraj", "foto", "hlas"): opytani[mes][MP[d[2]]["club"]] += 1
    if opytani[mes] and max(opytani[mes].values()) > 2: chyby.append(f"{mes}: poslanci nie sú rozdelení medzi kluby {dict(opytani[mes])}")
print(f"Kvíz: {pocet} otázok na {', '.join(SADY)}, kluby v otázkach: " + "; ".join(f"{m}: {len(c)}" for m, c in opytani.items()))
if chyby: print("\n".join(chyby), file=sys.stderr); sys.exit(f"Chýb: {len(chyby)}")
