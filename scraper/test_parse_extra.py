import pathlib, sys, json
here = pathlib.Path(__file__).parent; sys.path.insert(0, str(here))
import parse_extra as P
r = lambda n: (here / f"fixtures/x_{n}.html").read_text(encoding="utf-8")
print(json.dumps({
 "range": [P.date_range("22. - 23. 2. 2024"), P.date_range("28. 6. - 3. 7. 2025")[:2], P.date_range("29. 11. 2023")],
 "excuses": (lambda x: (len(x), x[0]))(P.parse_excuses(r("osp"))),
 "bills": (lambda x: (len(x), x[2]))(P.parse_bills(r("leg"))),
 "amend": (lambda x: (len(x), x[0]))(P.parse_amendments(r("pdn"))),
 "interp": P.parse_interpellations(r("interp")),
 "trips": (lambda x: (len(x), x[0]))(P.parse_trips(r("zpc"))),
 "offices": P.parse_offices(r("kanc")),
 "committee": (lambda x: (len(x), x[:3]))(P.parse_committee(r("vybor176"))),
 "changes": (lambda x: (len(x), x[:2]))(P.parse_changes(r("zmeny"))),
 "program": P.parse_program(r("program"))[:4],
 "law": P.parse_law(r("cpt_f0")),
 "decl": (lambda d: {k: d[k] for k in ["year","function","incomePublic","incomeOther","employment","business","realEstateCount","realEstateKinds","movablesCount"]})(P.parse_declaration(r("vnf_f0"))),
 "declIndex": len(P.parse_declaration_index(r("vnf"))),
}, ensure_ascii=False, indent=1))

for raw, kind in {"RODINNÝ DOM Č.S.24; k. ú. X": "Rodinný dom", "BYT BANSKÁ BYSTRICA": "Byt", "POZEMOK SLATINA": "Pozemok", "Byt v bytovom dome": "Byt v bytovom dome",
                  "Rodinný dom s garážou": "Rodinný dom s garážou", "Byt 2x": "Byt 2x", "Pozemok - lúky a pasienky; LV 5": "Pozemok - lúky a pasienky"}.items():
    assert P.real_estate_kind(raw) == kind, (raw, P.real_estate_kind(raw))

# A page that did not load must never erase known data (nrsr.sk often answers with a rate limit).
import extra, nrsr
def fail(): raise nrsr.PageError("429")
old = {"id": "1", "bills": [{"title": "A"}], "trips": [], "at": "2026-12-01"}
rec, failed = extra.merge_activity("1", old, {"bills": fail, "trips": lambda: [{"desc": "B"}]}, "2026-12-22")
assert rec["bills"] == old["bills"] and rec["trips"] and rec["at"] == "2026-12-01" and "ok" not in rec and failed == ["bills"]
rec, failed = extra.merge_activity("1", old, {"bills": lambda: [], "trips": lambda: []}, "2026-12-22")
assert rec["bills"] == [] and rec["at"] == "2026-12-22" and rec["ok"] and not failed
assert extra.refresh_key({"at": "2026-12-22", "bills": []}) == "" and extra.refresh_key(rec) == "2026-12-22"
assert extra.uniq([{"a": 1}, {"a": 2}, {"a": 1}]) == [{"a": 1}, {"a": 2}]
assert [(c["id"], c["n"]) for c in extra.merge_committees([{"id": 2, "n": "old"}, {"id": 1, "n": "old"}], [{"id": 2, "n": "new"}])] == [(1, "old"), (2, "new")]

# A list of changes that was not read to its end must not drop the oldest known records.
c = lambda d, n: {"date": d, "mp": n}
known = [c("2026-12-01", "A"), c("2024-05-05", "B"), c("2023-10-25", "C"), c("2023-10-25", "D")]
assert extra.merge_changes(known, [c("2026-12-21", "E"), *known[:3]]) == [c("2026-12-21", "E"), *known]
assert extra.merge_changes(known, [c("2026-12-01", "A2"), c("2022-01-01", "old term")]) == [c("2026-12-01", "A2")]

# CRZ: the whole contract list is read across pages; a page that fails must not pass for a complete list.
import types, gov
def crz_page(ids, more):
    rows = "".join(f"<tr><td class='cell1'><span>3.</span><span>október 2023</span></td><td class='cell2'><a href='/zmluva/{i}/'>Zmluva {i}</a></td>"
                   f"<td class='cell3'>1 {i:03d},50 €</td><td class='cell4'>X</td><td class='cell5'>Mesto</td></tr>" for i in ids)
    return types.SimpleNamespace(ok=True, text=f"<table><tbody>{rows}</tbody></table>" + ("<a aria-label='Nasledujuca-strana' href='#'>›</a>" if more else ""))
pages = [crz_page([1, 2], True), crz_page([2, 3], False)]
gov.http = lambda m, url: pages[int(url.split("&page=")[1]) if "&page=" in url else 0]
rows, complete = gov.crz_contracts("1")
assert complete and [c["amount"] for c in rows] == [1001.5, 1002.5, 1003.5] and rows[0]["date"] == "2023-10-03", rows
assert gov.crz_contracts("1", pages=1)[1] is False
pages[1] = None
assert gov.crz_contracts("1") is None

# Private persons as the other party are not named; institutions and firms are.
for n in ["Ján Vzorový", "MUDr. Eva Vzorová", "MUDr. EVA VZOROVÁ", "Mgr. Eva Vzorová - klinická psychológia", "Eva Vzorová-Malá", "Ján Vzorový, Kežmarok"]:
    assert gov.public_party(n) == "fyzická osoba", n
for n in ["Mesto Trenčín", "Obec Krásna Ves", "Univerzita Karlova", "SLOVAKIA TRAVEL", "VODOHOSPODÁRSKA VÝSTAVBA, ŠTÁTNY PODNIK", "Trenčín región", "Danone s.r.o.", "MBB a.s.", "NŠC", "Slovenská televízia a rozhlas",
          "Creative Industry Košice, n. o.", "MGP, spol. s r.o.", "Fond na podporu umenia", "Mesto Dolný Kubín"]:
    assert gov.public_party(n) == n, n

# A session that stays open next to newer ones is still re-read.
import datetime, run
prog = [{"n": 67, "when": "15. 12. 2026"}, {"n": 64, "when": "16. 11. 2026 - NÁVRH BOL VZATÝ SPÄŤ"}, {"n": 61, "when": "15. 9. 2026 -"},
        {"n": 60, "when": "1. - 3. 9. 2026"}, {"n": 11, "when": "9. 4. 2024 - ZRUŠENÁ -"}]
assert run.live_sessions([11, 60, 61, 64, 66, 67], prog, datetime.date(2026, 12, 30)) == [61, 66, 67]
assert run.live_sessions([60, 61, 64, 66, 67], prog, datetime.date(2026, 9, 10)) == [60, 61, 66, 67]

# Votes missing from the list of a session are looked up by their number; an empty number waits a week.
import json, pathlib, tempfile
with tempfile.TemporaryDirectory() as d:
    for i, day in ((1, "2026-10-01"), (5, "2026-12-01"), (9, "2026-12-08")): (pathlib.Path(d) / f"{i}.json").write_text(json.dumps({"datetime": day + "T10:00:00"}))
    got = run.gap_ids(pathlib.Path(d), {"6"}, {"7": "2026-12-29", "8": "2026-12-20"}, datetime.date(2026, 12, 30))
    assert got == ["8", "2", "3", "4"], got
    for i, day, title in ((20, "2026-06-01", "Hlasovanie"), (21, "2026-12-08", "Hlasovanie"), (22, "2026-12-08", "Zákon (tlač 1)"), (23, "2026-12-08", "Hlasovanie")): (pathlib.Path(d) / f"{i}.json").write_text(json.dumps({"datetime": day + "T10:00:00", "title": title}))
    assert run.nameless_ids(pathlib.Path(d), {"23": "2026-12-29"}, datetime.date(2026, 12, 30)) == ["21"]

# Collection of Laws: dates set by the law itself, and laws matched with bills.
import zbierka as zb
row = lambda d, by: f'<tr class="effectivenessHistoryItem" data-vyhlasene="0" data-ucinnostod="{d}" data-ucinnostdo=""><td class="title">2.</td><td class="title"><a href="x.html"><span>x</span></a></td><td>{by}</td></tr>'
assert zb.parse_history(row("2027-01-01", "") + row("2027-07-01", '<a href="../1/">12/2027&nbsp;Z.&nbsp;z.</a>')) == ["2027-01-01"]
assert zb.parse_law("<b>Dátum schválenia:</b> 08.12.2026 <b>Dátum vyhlásenia:</b> 18.12.2026") == {"schvaleny": "2026-12-08", "vyhlaseny": "2026-12-18"}
assert zb.parse_year('<a href="1/">Zákon o vode</a><a href="2/">Vyhláška o vode</a><a href="3/">Stavebný zákon</a>') == {1: "Zákon o vode", 3: "Stavebný zákon"}
laws = {f"{n}/2026": {"nazov": t, "schvaleny": "2026-12-08"} for n, t in ((10, "Zákon, ktorým sa mení zákon č. 1/2003 Z. z. o dani z príjmov"), (11, "Zákon, ktorým sa mení zákon č. 1/2003 Z. z. o dani z príjmov"), (12, "Zákon o oficiálnej štatistike"))}
bills = [{"tlac": t, "day": "2026-12-08", "title": n} for t, n in (("90", "Návrh na vydanie zákona, ktorým sa mení zákon č. 1/2003 Z. z. o dani z príjmov (tlač 90)"), ("91", "Vládny návrh zákona o oficiálnej štatistike (tlač 91) - tretie čítanie."))]
assert zb.pair(laws, bills, {}) == {"91": "12/2026"}, "two laws with one title on the same day stay unmatched"
assert zb.pair(laws, bills, {"90": "11/2026"}) == {"90": "11/2026", "91": "12/2026"}
