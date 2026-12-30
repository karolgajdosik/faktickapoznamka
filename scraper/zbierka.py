"""Laws passed in this term as published in the Collection of Laws (static.slov-lex.sk), data/zbierka.json:
  {"zakony": {"328/2026": {"nazov", "schvaleny", "vyhlaseny", "ucinny": [dates], "tlace": [bills]}}}
nrsr.sk often says "Redakcia" for weeks after a law was published; here the number and the dates come from the source.
"ucinny" holds only dates set by the law itself, not versions made by later amendments.
A failing source leaves the file as it was. Run by gov.py; alone: python scraper/zbierka.py
"""
import datetime, glob, html, json, pathlib, re, unicodedata

SL = "https://static.slov-lex.sk/static/SK/ZZ/"
FILE = pathlib.Path("data/zbierka.json")
START = "2023-10-25"  # first day of the term
LAW = re.compile(r"^(?:Zákon|[^\W\d_]+ý zákon|Občiansky zákonník|Trestný poriadok)\b", re.I)  # also "Ústavný zákon", "Stavebný zákon"

def text(h): return re.sub(r"\s+", " ", html.unescape(re.sub(r"<script.*?</script>|<style.*?</style>|<[^>]+>", " ", h, flags=re.S))).strip()
def iso_date(s): return f"{s[6:]}-{s[3:5]}-{s[:2]}"

def parse_year(h):
    """{number: title} of the acts passed as laws, from the list of one year."""
    rows = re.findall(r'<a href="(\d+)/">(.*?)</a>', h, flags=re.S)
    return {int(n): t for n, t in ((n, text(t)) for n, t in rows) if LAW.match(t)}

def parse_law(h):
    """Approval and publication date from the published wording."""
    t = text(h); out = {}
    for key, label in (("schvaleny", "Dátum schválenia"), ("vyhlaseny", "Dátum vyhlásenia")):
        m = re.search(label + r": (\d\d\.\d\d\.\d{4})", t)
        if not m: return None
        out[key] = iso_date(m[1])
    return out

def parse_history(h):
    """Effective dates set by the law itself: rows without an amending act."""
    out = []
    for d, row in re.findall(r'<tr class="effectivenessHistoryItem"[^>]*data-ucinnostod="(\d{4}-\d\d-\d\d)"[^>]*>(.*?)</tr>', h, flags=re.S):
        cells = re.findall(r"<td[^>]*>(.*?)</td>", row, flags=re.S)
        if not text(cells[-1]): out.append(d)
    return sorted(set(out))

def words(s):
    s = unicodedata.normalize("NFKD", s.lower()).encode("ascii", "ignore").decode()
    return set(re.findall(r"\d+/\d{4}|[a-z]{5,}", s))
NUM = re.compile(r"\d+/\d{4}")
def likeness(a, b):
    """0 when the two titles amend different acts, otherwise the share of common words."""
    x, y = NUM.search(a), NUM.search(b)
    if bool(x) != bool(y) or (x and x[0] != y[0]): return 0
    A, B = words(a), words(b)
    return len(A & B) / max(1, len(A | B))
def bill_title(t):
    t = re.sub(r"\((?:tl(?:ač|\.)?\s*\d+|Vládny návrh rozpočtu)[^)]*\).*", "", t, flags=re.S)
    return re.sub(r"^.*?(?=(?:ústavného )?zákona\b)", "", t, count=1, flags=re.S | re.I)

def pair(laws, bills, known):
    """{bill (tlač): law number}. known = the same from nrsr.sk or checked by hand; a bill returned by the president has
    a new print, so two prints can lead to one law. The others by the day of approval and the wording of the title,
    only when no other law or bill of that day is about as similar."""
    score = lambda n, b: likeness(laws[n]["nazov"], bill_title(b["title"]))
    by_day = lambda d: [n for n, l in laws.items() if l["schvaleny"] == d]
    out = {}
    for b in bills:
        n = known.get(b["tlac"])
        if n not in laws: continue
        best = max(by_day(b["day"]), key=lambda m: score(m, b), default=n)
        out[b["tlac"]] = best if score(best, b) > score(n, b) + .3 and laws[n]["schvaleny"] == b["day"] else n  # a wrong number on nrsr.sk
    taken = set(out.values())
    for b in bills:
        if b["tlac"] in out or b["tlac"] in known: continue
        free = sorted(((score(n, b), n) for n in by_day(b["day"]) if n not in taken), reverse=True)
        if not free or free[0][0] < .3 or (len(free) > 1 and free[0][0] - free[1][0] < .1): continue
        rivals = [x for x in bills if x["day"] == b["day"] and x["tlac"] != b["tlac"] and x["tlac"] not in out and score(free[0][1], x) > free[0][0] - .1]
        if not rivals: out[b["tlac"]] = free[0][1]
    return out

def passed_bills():
    """Bills passed in the final vote: [{tlac, day, title}]. Same rule as isFinal in src/lib/data.ts."""
    out = []
    for f in glob.glob("data/votes/*.json"):
        v = json.loads(pathlib.Path(f).read_text()); d = v.get("detail") or ""; t = v["title"]
        whole = re.search("celk|celok", d, re.I)
        final = (whole and not re.search("uznesen", d, re.I)) or (not d and re.search(r"tretie\s+čítanie", t, re.I)
                 and (not re.search(r"pripomienk\S* prezident", t, re.I) or re.search("celk|celok", t, re.I)))
        if v["tlac"] and v["passed"] and final:
            out.append({"tlac": v["tlac"], "title": t, "day": v["datetime"][:10]})
    return out

def known_numbers():
    out = {}
    for f in glob.glob("data/extra/law/*.json"):
        z = json.loads(pathlib.Path(f).read_text()).get("zbierka")
        if z: out[pathlib.Path(f).stem] = z
    p = pathlib.Path("data/zhrnutia-overene.json")
    if p.exists(): out.update({t: o["zz"] for t, o in json.loads(p.read_text()).items() if o.get("zz")})
    return out

def update(get, more=lambda: True, today=None):
    """get(url) -> html or None. more() is False when the time budget is spent."""
    today = today or datetime.date.today().isoformat()
    old = json.loads(FILE.read_text())["zakony"] if FILE.exists() else {}
    laws = {n: dict(l) for n, l in old.items()}
    recent = (datetime.date.fromisoformat(today) - datetime.timedelta(days=30)).isoformat()
    first = int(today[:4]) - 1 if old else int(START[:4])
    for y in range(first, int(today[:4]) + 1):
        lst = get(f"{SL}{y}/")
        if not lst: continue
        for num, title in sorted(parse_year(lst).items()):
            n = f"{num}/{y}"; l = laws.get(n)
            if l and (l["ucinny"] or l["vyhlaseny"] < recent): continue
            if not more(): break
            if y == int(START[:4]) and num < 400: continue
            page, hist = get(f"{SL}{y}/{num}/vyhlasene_znenie.html"), get(f"{SL}{y}/{num}/")
            d = page and hist and parse_law(page)
            if not d or d["schvaleny"] < START: continue
            laws[n] = {"nazov": title, **d, "ucinny": parse_history(hist)}
    pairs = pair(laws, passed_bills(), known_numbers())
    for n, l in laws.items():
        l["tlace"] = sorted((t for t, m in pairs.items() if m == n), key=int)
    key = lambda n: (int(n.split("/")[1]), int(n.split("/")[0]))
    out = json.dumps({"zakony": {n: laws[n] for n in sorted(laws, key=key)}}, ensure_ascii=False, indent=1)
    if laws and (not FILE.exists() or FILE.read_text() != out): FILE.write_text(out)
    print(f"zbierka: {len(laws)} laws, {sum(bool(l['tlace']) for l in laws.values())} paired with bills", flush=True)
    return laws

if __name__ == "__main__":
    import gov
    gov.zbierka(float("inf"))
