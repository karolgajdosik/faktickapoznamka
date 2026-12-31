"""Data watchdog: detects a silently broken scraper.

Prints a Markdown report and exits 1 when something looks wrong:
- a session from the NR SR programme started 3+ days ago and has no votes,
- the newest vote is older than the newest session start by more than 4 days,
- the extra data (committees, declarations, laws) has not refreshed for 3 days,
- the MP list is unexpectedly short or a vote file is malformed,
- the collection of laws (Slov-Lex) has more laws approved on a day than we have passed final votes (missing votes),
- a data file shrank suspiciously (scraper/strazca_poklesu.py).
"""
import json, re, sys, glob, datetime as dt
from pathlib import Path

D = Path(__file__).resolve().parent.parent / "data"
now = dt.datetime.now(dt.timezone.utc)
today = now.date()
problems = []


def load(p):
    return json.loads((D / p).read_text(encoding="utf-8"))


votes = []
for f in glob.glob(str(D / "votes" / "*.json")):
    try:
        v = json.loads(Path(f).read_text(encoding="utf-8"))
        votes.append((v["session"], dt.datetime.fromisoformat(v["datetime"])))
    except Exception as e:  # noqa: BLE001
        problems.append(f"Poškodený súbor hlasovania `{Path(f).name}`: {e}")

sessions_with_votes = {s for s, _ in votes}
newest_vote = max((t for _, t in votes), default=None)

# programme: [{"n": 66, "when": "24. 11. 2026 -"}, ...]
for s in load("extra/program.json")[:6]:
    when = s.get("when", "")
    if re.search(r"SPÄŤ|ZRUŠ|PRESUN", when, re.I):
        continue
    m = re.match(r"\s*(\d{1,2})\.\s*(?:-\s*\d{1,2}\.\s*)?(\d{1,2})\.\s*(\d{4})", when)
    if not m:
        continue
    d, mo, y = map(int, m.groups())
    try:
        start = dt.date(y, mo, d)
    except ValueError:
        continue
    if start <= today - dt.timedelta(days=3) and s["n"] not in sessions_with_votes:
        problems.append(f"{s['n']}. schôdza sa začala {start:%d. %m. %Y}, ale nemáme z nej ani jedno hlasovanie.")
    if newest_vote and start <= today - dt.timedelta(days=4) and newest_vote.date() < start:
        problems.append(f"Posledné hlasovanie je z {newest_vote:%d. %m. %Y}, hoci {s['n']}. schôdza začala {start:%d. %m. %Y}.")

extra = load("extra/meta.json")
g = extra.get("globalAt")
if g and now - dt.datetime.fromisoformat(g) > dt.timedelta(days=3):
    problems.append(f"Doplnkové dáta (výbory, zmeny, program) sa neobnovili od {g[:10]}.")

# data check: every vote's totals match its per-MP list, and every session has all votes nrsr.sk lists
by_session = {}
for f in glob.glob(str(D / "votes" / "*.json")):
    try:
        v = json.loads(Path(f).read_text(encoding="utf-8"))
    except Exception:
        continue
    by_session[str(v.get("session"))] = by_session.get(str(v.get("session")), 0) + 1
    tally = {}
    for c in v["votes"].values(): tally[c] = tally.get(c, 0) + 1
    if any(tally.get(k, 0) != v["counts"].get(k, 0) for k in "ZP?N0"):
        problems.append(f"Hlasovanie {v['id']}: súčty hlasov nesedia so zoznamom poslancov.")
chk = D / "check.json"
if chk.exists():
    for s, e in json.loads(chk.read_text(encoding="utf-8"))["sessions"].items():
        want = e["nrsr"] - len(e.get("skipped", []))
        have = by_session.get(s, 0)
        if have < want:
            problems.append(f"{s}. schôdza: nrsr.sk eviduje {want} hlasovaní s menovitým zoznamom, my máme {have}.")

# second source: every law published in Slov-Lex needs a passed final vote on its approval day
# (in December 2026 nrsr.sk left 85 votes of the 61st session out of its list)
from zakony_hlasovania import missing_finals  # noqa: E402
raw = []
for f in glob.glob(str(D / "votes" / "*.json")):
    try:
        raw.append(json.loads(Path(f).read_text(encoding="utf-8")))
    except Exception:  # noqa: BLE001
        continue
if (D / "zbierka.json").exists():
    for day, laws, finals in missing_finals(load("zbierka.json")["zakony"], raw):
        problems.append(f"{day}: Slov-Lex uvádza {laws} schválených zákonov, my máme len {finals} schválených hlasovaní o zákone ako celku. Chýbajú hlasovania.")

for f in (D / "strazca").glob("*.json"):
    s = json.loads(f.read_text(encoding="utf-8"))
    if now - dt.datetime.fromisoformat(s["kedy"]) < dt.timedelta(days=2):
        for n in s["nalezy"]:
            problems.append(f"Nápadný pokles údajov v {n['subor']}: {n['co']}, {'ostáva predošlá verzia' if n['vratene'] else 'uložené, treba preveriť'}.")

mps = load("mps.json")
if len(mps) < 140:
    problems.append(f"Zoznam poslancov má iba {len(mps)} záznamov.")

problems = list(dict.fromkeys(problems))
if problems:
    print("Strážca dát našiel problém, scraper pravdepodobne prestal fungovať (napr. zmena webu nrsr.sk):\n")
    print("\n".join(f"- {p}" for p in problems))
    print(f"\nPosledné hlasovanie v dátach: {newest_vote:%d. %m. %Y %H:%M}" if newest_vote else "")
    sys.exit(1)
print(f"OK: {len(votes)} hlasovaní, posledné {newest_vote:%d. %m. %Y %H:%M}, {len(mps)} poslancov.")
