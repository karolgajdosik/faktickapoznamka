"""Scrape votes of the current term.

Vote IDs are not contiguous, so we discover them from the per-session search
grid on nrsr.sk and download only the ones we don't have yet.
Usage: python scraper/run.py            # newest sessions only (hourly)
       python scraper/run.py --all      # every session of the term (backfill)
"""
import argparse, json, pathlib, re, sys, datetime, time
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import nrsr, parse

DATA = pathlib.Path("data"); VOTES = DATA / "votes"; SPEECHES = DATA / "speeches"
TERM = 9

def save(mps: dict, meta: dict):
    (DATA / "mps.json").write_text(json.dumps(sorted(mps.values(), key=lambda m: m["sortName"]), ensure_ascii=False, indent=1))
    meta["updatedAt"] = datetime.datetime.now(datetime.timezone.utc).isoformat()
    (DATA / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1))

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--all", action="store_true"); ap.add_argument("--max", type=int, default=400)
    ap.add_argument("--refetch", type=int, default=300, help="old vote pages to re-read per run")
    ap.add_argument("--speech-minutes", type=float, default=25, help="time budget for the debate scrape")
    a = ap.parse_args()
    VOTES.mkdir(parents=True, exist_ok=True)
    meta = json.loads((DATA / "meta.json").read_text())
    if meta.get("demo"):
        print("Removing demo data"); [p.unlink() for p in VOTES.glob("*.json")]
        meta = {"demo": False, "term": TERM}; (DATA / "mps.json").write_text("[]")
    meta.pop("lastVoteId", None)
    mps = {m["id"]: m for m in json.loads((DATA / "mps.json").read_text())}

    home = nrsr.get(url=nrsr.HOME)
    if not home.ok: sys.exit("Blocked by nrsr.sk bot check, stopping")
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    item = parse.parse_live(home.text)
    old = json.loads((DATA / "live.json").read_text()) if (DATA / "live.json").exists() else {}
    if item != old.get("item"):  # write only on change to keep commits (and deploys) rare
        (DATA / "live.json").write_text(json.dumps({"item": item, "since": now}, ensure_ascii=False, indent=1))

    sessions = nrsr.session_numbers(TERM)
    if not sessions: sys.exit("No sessions found (page layout changed?)")
    known = {p.stem for p in VOTES.glob("*.json")}
    done = set(meta.get("sessionsDone", []))
    regular = [s for s in sessions if s < 1000]
    latest = live_sessions(regular)
    todo = [s for s in sessions if a.all and s not in done or s in latest or s not in done and s > max(done or {0})]
    # what nrsr.sk lists per session, for the data check in watchdog.py (votes without per-MP data are recorded as skipped)
    check_f = DATA / "check.json"
    check = json.loads(check_f.read_text()) if check_f.exists() else {"sessions": {}}
    check_before = json.dumps(check, sort_keys=True)
    # also verify a few older sessions per run that were never checked (one listing page each), newest first
    todo += [s for s in reversed(sessions) if str(s) not in check["sessions"] and s not in todo][:4]
    print(f"sessions: {len(sessions)}, scanning {todo}", flush=True)

    saved = 0
    for sess in todo:
        ids = nrsr.session_vote_ids(sess, TERM)
        entry = check["sessions"].setdefault(str(sess), {"nrsr": 0, "skipped": []})
        if ids: entry["nrsr"] = len(ids)   # an empty answer is a hiccup of nrsr.sk, keep the last known count
        new = [i for i in ids if i not in known]
        print(f"session {sess}: {len(ids)} votes, {len(new)} new", flush=True)
        for vid in new:
            if saved >= a.max: break
            r = nrsr.get({"sid": "schodze/hlasovanie/hlasklub", "ID": vid})
            if not r.ok and nrsr.is_challenge(r.url, r.text): sys.exit("Blocked by nrsr.sk bot check, stopping")
            v = parse.parse_vote(r.text, vid) if r.ok else None
            if not v or not v["datetime"]:
                if r.ok and vid not in entry["skipped"]: entry["skipped"].append(vid)
                print(f"{vid}: no per-MP data (secret or non-electronic vote?)", flush=True); continue
            store(v, mps)
            known.add(vid); saved += 1
            print(f"{vid}: {v['title'][:70]}", flush=True)
            if saved % 50 == 0: save(mps, meta)
        if saved >= a.max: break
        if sess not in latest: done.add(sess)
        meta["sessionsDone"] = sorted(done)
    # The list of a session on nrsr.sk can miss votes (61st session, December 2026: 78 votes). Vote pages
    # are numbered in one row, so the empty places between recent votes are opened directly.
    today = datetime.date.today()
    tried = check.get("gaps", {})
    for vid in gap_ids(VOTES, {i for e in check["sessions"].values() for i in e["skipped"]}, tried, today)[:max(0, min(150, a.max - saved))]:
        r = nrsr.get({"sid": "schodze/hlasovanie/hlasklub", "ID": vid})
        if not r.ok:
            if nrsr.is_challenge(r.url, r.text): break
            continue
        v = parse.parse_vote(r.text, vid)
        if not v or not v["datetime"]: tried[vid] = today.isoformat(); continue
        store(v, mps, newest=False); known.add(vid); tried.pop(vid, None); saved += 1
        print(f"{vid} (not in the list): {v['title'][:70]}", flush=True)
    check["gaps"] = {i: d for i, d in tried.items() if d > (today - datetime.timedelta(days=60)).isoformat()}
    # nrsr.sk published 54 votes of 8. 12. 2026 named only "Hlasovanie", without the bill. Look once a week if the name was added.
    asked = check.get("nameless", {})
    names = nameless_ids(VOTES, asked, today)
    for vid in names[:60]:
        r = nrsr.get({"sid": "schodze/hlasovanie/hlasklub", "ID": vid})
        if not r.ok:
            if nrsr.is_challenge(r.url, r.text): break
            continue
        asked[vid] = today.isoformat()
        v = parse.parse_vote(r.text, vid)
        if v and v["datetime"] and v["title"].strip() != "Hlasovanie":
            store(v, mps, newest=False); asked.pop(vid); print(f"{vid} (name added): {v['title'][:70]}", flush=True)
    if names: print(f"nameless votes: {len(names)} checked")
    check["nameless"] = {i: d for i, d in asked.items() if d > (today - datetime.timedelta(days=60)).isoformat()}
    save(mps, meta)
    if json.dumps(check, sort_keys=True) != check_before:   # write only on change
        check_f.write_text(json.dumps(check, ensure_ascii=False, indent=1, sort_keys=True))
    print(f"saved {saved} votes")

    # Older files saved before we stored per-vote clubs and the vote detail line: refetch gradually.
    budget = min(a.refetch, a.max - saved) if a.max else a.refetch
    for f in sorted(VOTES.glob("*.json")):
        if budget <= 0: break
        old_v = json.loads(f.read_text())
        if "clubs" in old_v and "detail" in old_v: continue
        r = nrsr.get({"sid": "schodze/hlasovanie/hlasklub", "ID": f.stem})
        v = parse.parse_vote(r.text, f.stem) if r.ok else None
        budget -= 1
        if v and v["datetime"]:
            v.pop("_mps"); f.write_text(json.dumps(v, ensure_ascii=False, indent=1))
    save(mps, meta)

    scrape_speeches(sessions, meta, a.speech_minutes)
    save(mps, meta)

    # Profiles (birth date, residence, region, party on the ballot): refresh weekly.
    week_ago = (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(days=7)).isoformat()
    stale = [m for m in mps.values() if m.get("profileAt", "") < week_ago][:60]
    for m in stale:
        r = nrsr.get({"sid": "poslanci/poslanec", "PoslanecID": m["id"], "CisObdobia": TERM})
        prof = parse.parse_mp(r.text, m["id"]) if r.ok else None
        if prof:
            m.update({k: prof.get(k) for k in ("title", "party", "born", "city", "region")})
            m["profileAt"] = datetime.datetime.now(datetime.timezone.utc).isoformat()
    if stale:
        save(mps, meta); print(f"profiles refreshed: {len(stale)}")

def store(v: dict, mps: dict, newest: bool = True):
    for pid, m in v.pop("_mps").items():
        display, sn = parse.sort_name(m["rawName"])
        if newest or pid not in mps: mps[pid] = {**mps.get(pid, {}), "id": pid, "name": display, "sortName": sn, "club": m["club"]}
    (VOTES / f"{v['id']}.json").write_text(json.dumps(v, ensure_ascii=False, indent=1))

def gap_ids(folder, skipped, tried, today, days=45) -> list[str]:
    """Unused vote numbers between two neighbouring votes of the last weeks; an empty page is tried again after a week."""
    since, again = ((today - datetime.timedelta(days=d)).isoformat() for d in (days, 7))
    ids = sorted(int(p.stem) for p in folder.glob("*.json")); out = []
    for lo, hi in zip(reversed(ids[:-1]), reversed(ids[1:])):
        if json.loads((folder / f"{hi}.json").read_text())["datetime"][:10] < since: break
        out += [str(i) for i in range(lo + 1, hi) if str(i) not in skipped and tried.get(str(i), "") <= again]
    return out

def nameless_ids(folder, asked, today, days=90) -> list[str]:
    """Votes of the last months that nrsr.sk published without a name; each is asked again after a week."""
    since, again = ((today - datetime.timedelta(days=d)).isoformat() for d in (days, 7)); out = []
    for p in sorted(folder.glob("*.json"), key=lambda p: -int(p.stem)):
        v = json.loads(p.read_text())
        if v["datetime"][:10] < since: break
        if v["title"].strip() == "Hlasovanie" and asked.get(p.stem, "") <= again: out.append(p.stem)
    return out

def live_sessions(regular: list[int], programme=None, today=None) -> list[int]:
    """Sessions still worth re-reading: the last two and every older one that is open or ended in the last 14 days.
    A long session can run next to newer ones: the 61st (from 15. 9. 2026) was still voting in December, after the 66th opened."""
    f = DATA / "extra" / "program.json"
    if programme is None: programme = json.loads(f.read_text()) if f.exists() else []
    today = today or datetime.date.today()
    out = set(regular[-2:])
    for p in programme:
        w = p.get("when", "")
        if p.get("n") not in regular or re.search("ZRUŠ|SPÄŤ", w, re.I): continue
        days = re.findall(r"(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})", w)
        if not days: continue
        last = datetime.date(int(days[-1][2]), int(days[-1][1]), int(days[-1][0]))
        if (today - last).days <= (200 if w.rstrip().endswith("-") else 14): out.add(p["n"])
    return sorted(out)

def scrape_speeches(sessions: list[int], meta: dict, minutes: float):
    """Debate transcripts per session. Texts appear days after the speech (authorisation),
    so the newest sessions are re-read on every run; older ones once."""
    SPEECHES.mkdir(parents=True, exist_ok=True)
    deadline = time.time() + minutes * 60
    done = set(meta.get("speechSessionsDone", []))
    regular = [s for s in sessions if s < 1000]
    latest = live_sessions(regular)
    todo = latest[::-1] + [s for s in reversed(regular) if s not in done and s not in latest]
    for sess in todo:
        if time.time() > deadline: break
        f = SPEECHES / f"{sess}.json"
        old = {x["id"]: x for x in json.loads(f.read_text())} if f.exists() else {}
        recent = (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(days=21)).isoformat()
        incremental = sess in latest and bool(old)
        items = nrsr.session_speeches(sess, TERM, stop_before=recent if incremental else None, deadline=deadline)
        complete = time.time() <= deadline
        for x in items:
            prev = old.get(x["id"])
            if prev and prev.get("text") and not x["text"]: x["text"] = prev["text"]  # never lose text
            old[x["id"]] = x
        data = sorted(old.values(), key=lambda x: (x["start"], x["id"]))
        f.write_text(json.dumps(data, ensure_ascii=False, indent=0))
        print(f"speeches {sess}: {len(items)} read, {len(data)} stored{'' if complete else ' (partial)'}", flush=True)
        if complete and sess not in latest: done.add(sess)
        meta["speechSessionsDone"] = sorted(done)

if __name__ == "__main__":
    main()
