"""Browser push notifications about followed MPs.

Runs in update.yml after the scrape. Looks for speeches and votes against the club that appeared since the last run
(cursors in data/push_state.json), reads push subscriptions from Workers KV (p:<hash> = {s, f, c}, written by
worker/index.ts) and sends each subscriber one aggregated notification about the MPs they follow.

Env: CF_API_TOKEN (Workers KV Storage Read), CLOUDFLARE_ACCOUNT_ID, optional ODBER_KV_ID, DRY_RUN=1.
The VAPID key pair is in KV (vapid:private / vapid:public), created by the "Worker – nastavenie" workflow.
Never fails the pipeline: problems are printed as warnings.
"""
import datetime as dt
import json
import os
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

import requests

D = Path(__file__).resolve().parent.parent / "data"
STATE = D / "push_state.json"
MAX_AGE = dt.timedelta(days=2)  # never notify about old items (e.g. after a full rescan)


def load(p): return json.loads((D / p).read_text(encoding="utf-8"))
def key_name(s): return re.sub(r"\s+", " ", s.replace(",", "")).strip().lower()
def ts(s): return dt.datetime.fromisoformat(s)
def pl(n, a, b, c): return a if n == 1 else b if 2 <= n <= 4 else c


def club_majority(v, mps):
    t = defaultdict(Counter)
    for i, c in v["votes"].items():
        if c in "ZP?":
            cl = (v.get("clubs") or {}).get(i) or mps.get(i, {}).get("club")
            if cl and cl != "Nezaradení": t[cl][c] += 1
    out = {}
    for cl, cnt in t.items():
        top = cnt.most_common(2)
        if len(top) == 1 or top[0][1] > top[1][1]: out[cl] = top[0][0]
    return out


def collect(state, mps):
    """Return ({mp_id: {"talk": n, "rebel": n}}, new cursors)."""
    by_key = {key_name(m["sortName"]): i for i, m in mps.items()}
    now = dt.datetime.now(dt.timezone.utc)
    ls, lv = ts(state["speech"]), ts(state["vote"])
    ev = defaultdict(lambda: {"talk": 0, "rebel": 0})
    ms, mv = ls, lv
    for f in (D / "speeches").glob("*.json"):
        for s in json.loads(f.read_text(encoding="utf-8")):
            if not s.get("start") or s.get("kind") == "Vstup predsedajúceho": continue
            chairing = not s.get("kind") and re.match(r"^(pod)?predseda NR SR", s.get("role") or "")  # running the sitting, not a speech
            t = ts(s["start"])
            if t <= ls: continue
            ms = max(ms, t)
            i = by_key.get(key_name(s["speaker"]))
            if i and not chairing and now - t < MAX_AGE: ev[i]["talk"] += 1
    for f in (D / "votes").glob("*.json"):
        v = json.loads(f.read_text(encoding="utf-8"))
        t = ts(v["datetime"])
        if t <= lv: continue
        mv = max(mv, t)
        if now - t >= MAX_AGE or re.match(r"^prezentácia", v["title"].strip(), re.I): continue
        maj = club_majority(v, mps)
        for i, c in v["votes"].items():
            cl = (v.get("clubs") or {}).get(i) or mps.get(i, {}).get("club")
            if c in "ZP?" and cl in maj and maj[cl] != c: ev[i]["rebel"] += 1
    return ev, ms.isoformat(), mv.isoformat()


def kv():
    acc, tok = os.environ["CLOUDFLARE_ACCOUNT_ID"].strip(), os.environ["CF_API_TOKEN"].strip()
    ns = os.environ.get("ODBER_KV_ID", "").strip() or re.search(r'"binding":\s*"ODBER",\s*"id":\s*"([0-9a-f]{32})"', (D.parent / "wrangler.jsonc").read_text()).group(1)
    return f"https://api.cloudflare.com/client/v4/accounts/{acc}/storage/kv/namespaces/{ns}", {"Authorization": f"Bearer {tok}"}


def kv_value(base, h, key):
    r = requests.get(f"{base}/values/{key}", headers=h, timeout=30)
    return r.text.strip() if r.status_code == 200 else None


def subscriptions(base, h):
    keys, cursor = [], None
    while True:
        r = requests.get(f"{base}/keys", headers=h, params={"prefix": "p:", "limit": 1000, **({"cursor": cursor} if cursor else {})}, timeout=30)
        r.raise_for_status()
        d = r.json(); keys += [k["name"] for k in d["result"]]
        cursor = (d.get("result_info") or {}).get("cursor")
        if not cursor: break
    out = []
    for i in range(0, len(keys), 100):
        r = requests.post(f"{base}/bulk/get", headers=h, json={"keys": keys[i:i + 100], "type": "json"}, timeout=30)
        r.raise_for_status()
        out += [(k, v) for k, v in (r.json()["result"]["values"] or {}).items() if v and v.get("s")]
    return out


def message(follows, ev, mps):
    hit = [i for i in follows if i in ev and (ev[i]["talk"] or ev[i]["rebel"])]
    if not hit: return None
    parts = []
    for i in hit:
        b = []
        if ev[i]["talk"]: n = ev[i]["talk"]; b.append(f'{n} {pl(n, "vystúpenie", "vystúpenia", "vystúpení")}')
        if ev[i]["rebel"]: b.append(f'{ev[i]["rebel"]}× proti klubu')
        parts.append(f'{mps[i]["name"]}: {", ".join(b)}')
    body = "; ".join(parts[:4]) + (f" a ďalší ({len(parts) - 4})" if len(parts) > 4 else "")
    url = f"/poslanci/{hit[0]}/" if len(hit) == 1 else "/sledujem/"
    title = f'Novinky: {mps[hit[0]]["name"]}' if len(hit) == 1 else "Novinky o sledovaných poslancoch"
    return {"title": title, "body": body, "url": url, "tag": "fp-follow"}


def main():
    mps = {m["id"]: m for m in load("mps.json")}
    now = dt.datetime.now(dt.timezone.utc).isoformat()
    if not STATE.exists():
        STATE.write_text(json.dumps({"speech": now, "vote": now, "dead": []}, indent=1) + "\n")
        print("push: baseline created"); return
    state = json.loads(STATE.read_text())
    ev, ms, mv = collect(state, mps)
    changed = (ms, mv) != (state["speech"], state["vote"])
    state["speech"], state["vote"] = ms, mv
    sent = dead_n = 0
    if ev and os.environ.get("CF_API_TOKEN"):
        try:
            from pywebpush import webpush, WebPushException
            base, h = kv()
            priv = kv_value(base, h, "vapid:private")
            if not priv: print("::warning::push: VAPID key missing in KV – run the 'Worker – nastavenie' workflow")
            else:
                dead = set(state.get("dead", []))
                for k, v in subscriptions(base, h):
                    if k in dead: continue
                    msg = message(v.get("f") or [], ev, mps)
                    if not msg: continue
                    if os.environ.get("DRY_RUN") == "1": print("push (dry):", k[:10], msg); continue
                    try:
                        webpush(v["s"], json.dumps(msg, ensure_ascii=False), vapid_private_key=priv,
                                vapid_claims={"sub": "mailto:upozornenia@mestovcislach.sk"}, ttl=6 * 3600)
                        sent += 1
                    except WebPushException as e:
                        code = getattr(e.response, "status_code", None)
                        if code in (404, 410): dead.add(k); dead_n += 1
                        else: print(f"::warning::push failed {code}: {str(e)[:200]}")
                if dead_n: state["dead"] = sorted(dead); changed = True
        except Exception as e:  # noqa: BLE001 – push must never break the data pipeline
            print(f"::warning::push: {type(e).__name__}: {str(e)[:300]}")
    if changed: STATE.write_text(json.dumps(state, indent=1) + "\n")
    print(f"push: {len(ev)} MPs with news, sent {sent}, dead {dead_n}")


if __name__ == "__main__":
    try: main()
    except Exception as e:  # noqa: BLE001
        print(f"::warning::push: {type(e).__name__}: {e}"); sys.exit(0)
