"""Data from outside parliament, refreshed gradually within a time budget:
  data/zbierka.json     laws of this term in the Collection of Laws (Slov-Lex, see zbierka.py)
  data/gov/drafts.json  bills in the interministerial comment procedure (Slov-Lex)
  data/gov/vlada.json   government meetings: programme, materials, resolutions (rokovania.gov.sk)
  data/gov/firmy.json   MPs as beneficial owners of public-sector partners (RPVS) and those firms' contracts (CRZ)
  data/gov/strany.json  party annual reports (minv.sk, Štátna komisia pre voľby a kontrolu financovania politických strán)
Every section is independent: a failing source leaves its file as it was. Usage: python scraper/gov.py --minutes 10
"""
import argparse, datetime, json, pathlib, re, sys, time, unicodedata
from urllib.parse import urljoin, quote
import requests
from bs4 import BeautifulSoup

DATA = pathlib.Path("data"); G = DATA / "gov"
UA = "Mozilla/5.0 (compatible; faktickapoznamka.sk-bot; +https://faktickapoznamka.sk/o-projekte/; kontakt@faktickapoznamka.sk)"
NOW = lambda: datetime.datetime.now(datetime.timezone.utc)
iso = lambda d: d.isoformat(timespec="seconds")
DELAY = 1.2
_s = requests.Session(); _s.headers["User-Agent"] = UA
_last = 0.0

def rd(p, default):
    try: return json.loads(p.read_text())
    except Exception: return default
def wr(p, obj):
    p.parent.mkdir(parents=True, exist_ok=True)
    new = json.dumps(obj, ensure_ascii=False, indent=1)
    if not p.exists() or p.read_text() != new: p.write_text(new)
def older(ts, **delta): return not ts or ts < iso(NOW() - datetime.timedelta(**delta))
def http(method, url, **kw):
    global _last
    d = DELAY - (time.time() - _last)
    if d > 0: time.sleep(d)
    _last = time.time()
    for attempt in range(3):
        try:
            r = _s.request(method, url, timeout=60, **kw)
            if r.status_code < 500: return r
        except requests.RequestException as e:
            print(f"{url}: {e!r}", flush=True)
        time.sleep(5 * (attempt + 1))
    return None
def soup(html): return BeautifulSoup(html, "lxml")
def norm(s): return " ".join(unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode().lower().split())
def sk_date(s):
    m = re.search(r"(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})", s or "")
    return f"{m[3]}-{int(m[2]):02d}-{int(m[1]):02d}" if m else None

# ---------------------------------------------------------------- Slov-Lex
SL = "https://api-gateway.slov-lex.sk"
SL_H = {"Origin": "https://www.slov-lex.sk", "Referer": "https://www.slov-lex.sk/", "Accept": "application/json"}
SL_WEB = "https://www.slov-lex.sk/elegislativa/legislativne-procesy/"
# legislative material types only (no strategies, reports, EU acts, international treaties)
SL_KINDS = re.compile(r"zákon|nariadenie vlády|vyhláška|výnos|opatrenie", re.I)
SL_FILTER = {"stadium": None, "hladanyVyraz": "", "cisloLegislativnehoMaterialu": "", "rezortneCislo": "", "oblastKodList": [],
             "nazov": "", "rocnik": "", "datumZmenyOd": None, "datumZmenyDo": None}

def sl_filter(stadium, page):
    r = http("POST", f"{SL}/internal/elegislativa/legislativne-materialy/filter?page={page}&size=100&sortBy=MPK&sortDirection=DESC",
             json={**SL_FILTER, "stadium": stadium}, headers={**SL_H, "Content-Type": "application/json"})
    if not r or not r.ok: return None
    return [{"id": x["cisloLegislativnehoMaterialu"], "uuid": x.get("uuid"), "kind": x.get("typNazov"), "title": " ".join((x.get("nazov") or "").split()),
             "stage": (x.get("stadium") or {}).get("nazov"), "stageCode": (x.get("stadium") or {}).get("hodnota"),
             "commentTo": (x.get("datumUkonceniaPkMpk") or "")[:10] or None} for x in (r.json() or {}).get("legMaterialList") or []]

def sl_list(pages=3):
    """Every process now in the comment procedure, plus the newest processes in any stage (sorted by start of comments).
    Falls back to the small 'latest in MPK' widget if the search endpoint is unavailable."""
    out = {}
    for page in range(1, 4):
        rows = sl_filter("MPK", page)
        if not rows: break
        out.update({x["id"]: x for x in rows})
        if len(rows) < 100: break
    for page in range(1, pages + 1):
        rows = sl_filter(None, page)
        if not rows: break
        for x in rows: out.setdefault(x["id"], x)
    if not out:
        r = http("GET", f"{SL}/external/elegislativa/legislativne-materialy/MPK/latest", headers=SL_H)
        if r and r.ok:
            out = {x["cisloLegislativnehoMaterialu"]: {"id": x["cisloLegislativnehoMaterialu"], "uuid": x.get("uuid"), "kind": (x.get("typ") or {}).get("nazov"),
                   "title": x.get("nazov"), "stage": "Pripomienkové konanie", "stageCode": "MPK", "commentTo": None} for x in r.json() or []}
    return list(out.values())

def sl_detail(lp):
    r = http("GET", f"{SL}/external/elegislativa/legislativne-materialy/{lp}", headers=SL_H)
    if not r or not r.ok: return None
    x = r.json()
    inst = x.get("zodpovednaInstitucia") or {}
    return {"kind": (x.get("typ") or {}).get("nazov"), "title": " ".join((x.get("nazov") or "").split()),
            "submitter": inst.get("nazov"), "submitterShort": inst.get("skratenyNazov"),
            "stage": (x.get("stadium") or {}).get("nazov"), "stageCode": (x.get("stadium") or {}).get("hodnota"),
            "commentFrom": (x.get("datumZaciatkuPkMpk") or "")[:10] or None, "commentTo": (x.get("datumUkonceniaPkMpk") or "")[:10] or None,
            "short": bool(x.get("skrateneMpk")), "shortReason": x.get("dovodSkratenehoMpk"), "finished": bool(x.get("ukonceny")),
            "resultNrsr": x.get("vysledokNrSr"), "deptNumber": x.get("rezortneCislo"),
            "areas": [a.get("nazov") for a in x.get("oblastList") or [] if a.get("uroven") == 2 or len(x.get("oblastList") or []) == 1][:3],
            "changed": (x.get("poslednaZmena") or "")[:10] or None}

def drafts(deadline):
    f = G / "drafts.json"; cur = rd(f, {"at": None, "items": []})
    items = {d["id"]: d for d in cur["items"]}
    listed = sl_list()
    print(f"slov-lex: {len(listed)} listed", flush=True)
    if not listed and not items: return
    for x in listed:
        if not x["kind"] or not SL_KINDS.search(x["kind"]): continue
        d = items.setdefault(x["id"], {"id": x["id"], "url": SL_WEB + x["id"], "mass": [], "comments": None})
        d.update({k: v for k, v in x.items() if v is not None and k not in ("uuid",)})
        d["uuid"] = x.get("uuid") or d.get("uuid")
    # details: new ones first, then open procedures daily, the rest weekly
    today = NOW().date().isoformat()
    def need(d):
        if not d.get("detailAt"): return 0
        if (d.get("commentTo") or "9") >= today or d.get("stageCode") in ("MPK", "VYHODNOTENIE_MPK"): return 1 if older(d["detailAt"], hours=20) else 9
        return 2 if older(d["detailAt"], days=7) else 9
    n = 0
    for d in sorted(items.values(), key=need):
        if need(d) == 9 or time.time() > deadline: break
        det = sl_detail(d["id"])
        if det: d.update(det); d["detailAt"] = iso(NOW()); n += 1
    # keep a year of procedures
    cutoff = (NOW() - datetime.timedelta(days=365)).date().isoformat()
    keep = [d for d in items.values() if (d.get("commentFrom") or d.get("commentTo") or today) >= cutoff]
    keep.sort(key=lambda d: (d.get("commentFrom") or "", d["id"]), reverse=True)
    wr(f, {"at": iso(NOW()), "items": keep})
    print(f"slov-lex: {len(keep)} kept, {n} details refreshed", flush=True)

# ---------------------------------------------------------------- government meetings
RK = "https://rokovania.gov.sk"

def rk_meetings(pages=2):
    out = []
    for page in range(1, pages + 1):
        r = http("GET", f"{RK}/RVL/Negotiation" + (f"?page={page}" if page > 1 else ""))
        if not r or not r.ok: break
        for tr in soup(r.text).select("tr"):
            tds = tr.find_all("td"); a = tr.find("a", href=re.compile(r"/RVL/Negotiation/\d+"))
            if len(tds) < 3 or not a: continue
            out.append({"id": re.search(r"/(\d+)$", a["href"])[1], "number": tds[0].get_text(strip=True) or None,
                        "name": tds[1].get_text(" ", strip=True), "date": sk_date(tds[2].get_text())})
    return out

def rk_program(mid):
    r = http("GET", f"{RK}/RVL/Negotiation/{mid}")
    if not r or not r.ok: return None
    b = soup(r.text); items = []; state = None
    for dl in b.select("dl"):
        if "Stav rokovania" in dl.get_text(): state = dl.find("dd").get_text(" ", strip=True)
    for fs in b.select("fieldset fieldset"):
        a = fs.find("a", href=re.compile(r"/RVL/Material/\d+"))
        if not a: continue
        t = " ".join(a.get_text(" ", strip=True).split())
        m = re.match(r"^([0-9]+|[a-z]|[IVXLC]+)\.\s*(.*)$", t)
        info = {dt.get_text(strip=True).rstrip(":"): dd.get_text(" ", strip=True) for dt, dd in zip(fs.select("dt"), fs.select("dd"))}
        items.append({"n": m[1] if m else None, "title": m[2] if m else t, "material": re.search(r"/RVL/Material/(\d+)", a["href"])[1],
                      "url": urljoin(RK, a["href"]), "number": info.get("Číslo materiálu"), "submitter": info.get("Predkladateľ"),
                      "informative": bool(m and m[1].isalpha() and m[1].islower())})
    return {"state": state, "items": items}

def rk_resolutions(mid):
    r = http("GET", f"{RK}/RVL/Resolution?NegotiationID={mid}")
    if not r or not r.ok: return []
    out = []
    for tr in soup(r.text).select("tr"):
        tds = tr.find_all("td")
        if len(tds) < 4 or not re.match(r"\d+/\d{4}", tds[0].get_text(strip=True)): continue
        a = tds[1].find("a")
        out.append({"number": tds[0].get_text(strip=True), "title": " ".join(tds[1].get_text(" ", strip=True).split()), "url": urljoin(RK, a["href"]) if a else None})
    return out

def rk_material(mat):
    r = http("GET", f"{RK}/RVL/Material/{mat}/1")
    if not r or not r.ok: return {}
    b = soup(r.text)
    info = {dt.get_text(strip=True).rstrip(":"): dd.get_text(" ", strip=True) for dl in b.select("dl") for dt, dd in zip(dl.select("dt"), dl.select("dd"))}
    return {"dept": info.get("Rezort"), "deptNumber": info.get("Rezortné číslo"), "type": info.get("Typ materiálu"), "state": info.get("Stav materiálu")}

def _stems(t):
    t = re.sub(r"^k\s+", "", norm(t))
    return {w[:5] for w in re.findall(r"[a-z0-9]+", t) if len(w) > 3} - {"vlad", "navrh", "navrhu", "vladn"}
def match_resolution(title, res, used=()):
    """Resolutions are titled 'k návrhu zákona, ktorým…' / 'k Analýze …' (inflected) or repeat the material title:
    compare word stems and take the best match above a threshold."""
    a = _stems(title); best, score = None, 0.0
    for x in res:
        if x["number"] in used: continue
        b = _stems(x["title"])
        if not a or not b: continue
        j = len(a & b) / len(a | b)
        if j > score: best, score = x, j
    return best if score >= 0.6 else None

def vlada(deadline):
    f = G / "vlada.json"; cur = rd(f, {"at": None, "meetings": []})
    by = {m["id"]: m for m in cur["meetings"]}
    mats = rd(G / "vlada_materials.json", {})
    listed = rk_meetings()
    print(f"vláda: {len(listed)} meetings listed", flush=True)
    recent = (NOW() - datetime.timedelta(days=21)).date().isoformat()
    for m in listed:
        if time.time() > deadline: break
        old = by.get(m["id"])
        if old and old.get("final") and not older(old.get("at"), days=30): continue
        if old and (m["date"] or "") < recent and old.get("resolutions"): old["final"] = True; continue
        prog = rk_program(m["id"])
        if not prog: continue
        res = rk_resolutions(m["id"])
        items = []; used = set()
        for it in prog["items"]:
            if it["material"] not in mats and time.time() < deadline: mats[it["material"]] = rk_material(it["material"])
            x = match_resolution(it["title"], res, used)
            if x: used.add(x["number"])
            items.append({**it, **{k: v for k, v in mats.get(it["material"], {}).items() if k in ("deptNumber", "type")},
                          "resolution": x["number"] if x else None, "resolutionUrl": x["url"] if x else None})
        by[m["id"]] = {**m, "url": f"{RK}/RVL/Negotiation/{m['id']}", "state": prog["state"], "items": items,
                       "resolutions": res, "at": iso(NOW())}
    meetings = sorted(by.values(), key=lambda m: m.get("date") or "", reverse=True)[:120]
    wr(G / "vlada_materials.json", mats)
    wr(f, {"at": iso(NOW()), "meetings": meetings})
    print(f"vláda: {len(meetings)} meetings stored", flush=True)

# ---------------------------------------------------------------- MPs × RPVS × CRZ
RPVS = "https://rpvs.gov.sk/opendatav2/"
CRZ = "https://www.crz.gov.sk/2171273-sk/centralny-register-zmluv/"

def odata_str(s): return "'" + s.replace("'", "''") + "'"
def rpvs_owner(first, last, born=None):
    """Public-sector partners where a person with this name is the beneficial owner and flagged as a public official."""
    q = f"KonecniUzivateliaVyhod?$filter=Priezvisko eq {odata_str(last)} and Meno eq {odata_str(first)}&$expand=Partner"
    r = http("GET", RPVS + quote(q, safe="?$=&(),'"))
    if not r or not r.ok: return None
    out = []
    for k in r.json().get("value", []):
        if k.get("PlatnostDo") and k["PlatnostDo"][:10] < NOW().date().isoformat(): continue
        if born and k.get("DatumNarodenia") and k["DatumNarodenia"][:10] != born: continue   # a namesake
        if not (born and k.get("DatumNarodenia")) and not k.get("JeVerejnyCinitel"): continue  # unconfirmed: only if flagged as a public official
        pid = (k.get("Partner") or {}).get("Id")
        if not pid: continue
        pr = http("GET", RPVS + f"Partneri({pid})?$expand=PartneriVerejnehoSektora")
        if not pr or not pr.ok: continue
        for p in pr.json().get("PartneriVerejnehoSektora", []):
            if p.get("PlatnostDo") and p["PlatnostDo"][:10] < NOW().date().isoformat(): continue
            out.append({"name": p.get("ObchodneMeno") or f"{p.get('Meno', '')} {p.get('Priezvisko', '')}".strip(), "ico": p.get("Ico"),
                        "official": bool(k.get("JeVerejnyCinitel")), "since": (k.get("PlatnostOd") or "")[:10] or None, "partnerId": pid})
    return out

TITLE = r"(?:(?:prof|doc|mgr|mudr|mddr|mvdr|judr|phdr|paeddr|rndr|pharmdr|thdr|ing|bc|dr|arch|art)\.\s*)"
ORG = re.compile(r"\b(mesto|obec|mestsk\w*|obecn\w*|okresn\w*|krajsk\w*|univerzit\w*|fakult\w*|akad[eé]mi\w*|[sš]kol\w*|gymn[aá]zi\w*|nemocnic\w*|poliklinik\w*|"
                 r"ambulanci\w*|minister\w*|[uú]rad\w*|[uú]stav\w*|in[sš]tit[uú]t\w*|fond\w*|m[uú]ze\w*|gal[eé]ri\w*|divadl\w*|knižnic\w*|dom|centrum|stredisko|"
                 r"spr[aá]va|slu[zž]by|zv[aä]z\w*|zdru[zž]en\w*|klub\w*|nad[aá]ci\w*|charita|[zž]eleznic\w*|lesy|podnik|v[yý]stavba|regi[oó]n\w*|kraj|slovensk\w*|slovakia|travel|group|agel)\b", re.I)
def public_party(name):
    """Contracting party as we may publish it: names of private persons (donors, tenants…) are replaced."""
    n = " ".join((name or "").split())
    bare = re.sub(rf"^{TITLE}+", "", n, flags=re.I)
    if bare != n and not re.search(r"s\.\s?r\.\s?o|a\.\s?s\.|n\.\s?o\.", n): return "fyzická osoba"
    words = bare.split(",")[0].split()
    if 2 <= len(words) <= 3 and all(re.fullmatch(r"[^\W\d_]+(?:-[^\W\d_]+)?", w) and w[0].isupper() for w in words) and not ORG.search(bare) \
            and not re.search(r"\b(s\.|a\.|n\.|o\.|spol)", n): return "fyzická osoba"
    return n

def crz_contracts(ico, pages=40):
    """Every contract where this IČO is the supplier: (rows, complete). None when a page did not load, so known data stay."""
    rows = {}; more = False
    for page in range(pages):
        r = http("GET", f"{CRZ}?art_ico={ico}" + (f"&page={page}" if page else ""))
        if not r or not r.ok: return None
        b = soup(r.text); got = 0; before = len(rows)
        for tr in b.select("tbody tr"):
            a = tr.select_one("td.cell2 a[href*='/zmluva/']")
            if not a: continue
            amt = tr.select_one("td.cell3").get_text(" ", strip=True).replace("\xa0", " ")
            m = re.search(r"([\d ]+,\d\d)", amt)
            date = " ".join(s.get_text(strip=True) for s in tr.select("td.cell1 span"))
            url = urljoin("https://www.crz.gov.sk", a["href"])
            rows.setdefault(url, {"subject": a.get_text(" ", strip=True), "url": url,
                         "amount": float(m[1].replace(" ", "").replace(",", ".")) if m else None,
                         "buyer": public_party(tr.select_one("td.cell5").get_text(" ", strip=True)), "date": crz_date(date)})
            got += 1
        more = bool(got and b.find("a", attrs={"aria-label": "Nasledujuca-strana"}))
        if not more or len(rows) == before: break
    return list(rows.values()), not more

MONTHS = {m: i + 1 for i, m in enumerate("január február marec apríl máj jún júl august september október november december".split())}
def crz_date(s):
    m = re.match(r"(\d{1,2})\.\s+(\S+)\s+(\d{4})", s or "")
    if not m: return None
    mo = MONTHS.get(m[2].lower()) or MONTHS.get(norm(m[2]).replace("a", "á", 0), 0)
    for k, v in MONTHS.items():
        if norm(k) == norm(m[2]): mo = v
    return f"{m[3]}-{mo:02d}-{int(m[1]):02d}" if mo else None

def name_parts(mp):
    """sortName is 'Priezvisko Meno'; titles are stored separately."""
    parts = mp["sortName"].split()
    return (parts[-1], " ".join(parts[:-1])) if len(parts) >= 2 else (None, None)

def firmy(deadline):
    f = G / "firmy.json"; cur = rd(f, {"at": None, "mps": {}, "checked": {}})
    mps = [m for m in rd(DATA / "mps.json", [])]
    checked = cur.setdefault("checked", {})
    n = failed = 0
    # Records from before the full contract list go first, whatever their age.
    for i, fs in cur["mps"].items():
        for x in fs:
            for c in x["contracts"].get("all") or x["contracts"].get("top") or []: c["buyer"] = public_party(c["buyer"])
        if any("all" not in x["contracts"] for x in fs): checked.pop(i, None)
    for m in sorted(mps, key=lambda m: checked.get(m["id"], "")):
        if time.time() > deadline: break
        if not older(checked.get(m["id"]), days=14): break
        first, last = name_parts(m)
        if not last: continue
        owned = rpvs_owner(first, last, m.get("born"))
        if owned is None: break      # source down: try again next run
        firms = []
        for o in owned:
            got = crz_contracts(o["ico"]) if o["ico"] else ([], True)
            if got is None: break
            cs, complete = got
            cs.sort(key=lambda c: c["amount"] or 0, reverse=True)
            firms.append({"name": o["name"], "ico": o["ico"], "role": "konečný užívateľ výhod", "since": o["since"], "until": None,
                          "source": "rpvs", "rpvs": True, "rpvsUrl": f"https://rpvs.gov.sk/rpvs/Partner/Partner/Detail/{o['partnerId']}",
                          "contracts": {"count": len(cs), "sum": round(sum(c["amount"] or 0 for c in cs), 2), "all": cs, "capped": not complete}})
        if len(firms) < len(owned):      # CRZ did not answer: keep what we have and try again next run
            failed += 1
            if failed >= 3: break        # the source is down; one bad firm must not hold up the others
            continue
        if firms: cur["mps"][m["id"]] = firms
        else: cur["mps"].pop(m["id"], None)
        checked[m["id"]] = iso(NOW()); n += 1
    cur["at"] = iso(NOW()); wr(f, cur)
    print(f"firmy: {n} MPs checked, {len(cur['mps'])} with firms", flush=True)

# ---------------------------------------------------------------- party finance
# Annual reports are scanned PDFs (OCR text with errors), so figures are not extracted: we keep a clean index
# party × year with links, which the site cross-references with parties of current MPs.
MINV = "https://www.minv.sk/"
def strany(deadline):
    f = G / "strany.json"; cur = rd(f, {"at": None, "reports": []})
    if not older(cur.get("at"), days=3) and cur.get("reports"): return
    reports = {(r["year"], r["url"]): r for r in cur.get("reports", [])}
    for y in range(2019, NOW().year + 1):
        if time.time() > deadline: break
        if any(k[0] == y for k in reports) and y < NOW().year - 1: continue   # older years do not change
        r = http("GET", f"{MINV}?vyrocne-spravy-politickych-stran-a-politickych-hnuti-za-rok-{y}")
        if not r or not r.ok or "vyrocne-spravy" not in r.url: continue
        main = soup(r.text).find(id="hlavny-obsah") or soup(r.text)
        for a in main.find_all("a", href=re.compile(r"/30_annual_report/ar\d{4}/[^/]+\.pdf$", re.I)):
            u = urljoin(r.url, a["href"]); text = " ".join(a.get_text(" ", strip=True).split())
            name = (a.get("title") or re.sub(r"\s*\(PDF.*$", "", text)).strip()
            size = re.search(r"PDF,\s*([\d,]+\s*[kKMG]B)", text)
            note = " ".join((a.parent.get_text(" ", strip=True).replace(text, "")).split()).strip(" *") if a.parent else ""
            if name: reports[(y, u)] = {"year": y, "party": name, "url": u, "size": size[1] if size else None, "note": note or None}
    out = sorted(reports.values(), key=lambda x: (-x["year"], x["party"]))
    if out: wr(f, {"at": iso(NOW()), "reports": out})
    print(f"strany: {len(out)} annual reports", flush=True)

# ---------------------------------------------------------------- Collection of Laws
def zbierka(deadline):
    import zbierka as z
    def get(url):
        r = http("GET", url)
        if not r or not r.ok: return None
        r.encoding = "utf-8"; return r.text
    z.update(get, lambda: time.time() < deadline)

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--minutes", type=float, default=10)
    ap.add_argument("--only", default="zbierka,drafts,vlada,firmy,strany"); a = ap.parse_args()
    start = time.time(); budget = a.minutes * 60
    parts = [p for p in a.only.split(",") if p]
    share = {"zbierka": .1, "drafts": .25, "vlada": .3, "firmy": .3, "strany": .15}
    for name in parts:
        dl = min(start + budget, time.time() + budget * share.get(name, .25))
        try: globals()[name](dl)
        except Exception as e: print(f"{name} failed: {e!r}", flush=True)

if __name__ == "__main__":
    main()
