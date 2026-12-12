"""Probe external sources (Slov-Lex, vláda, RPO, RPVS, CRZ, party finance) from CI.
Saves pages, discovered links and JSON calls made by JS apps into probe/ext/. Temporary."""
import json, pathlib, re, time
from urllib.parse import urljoin
import requests
from playwright.sync_api import sync_playwright

OUT = pathlib.Path("probe/ext"); OUT.mkdir(parents=True, exist_ok=True)
UA = "faktickapoznamka.sk-bot (+https://faktickapoznamka.sk/o-projekte/)"
report = []
def save(name, text): (OUT / name).write_text(text[:400_000], encoding="utf-8")

PLAIN = {
  "rpo_search": "https://api.statistics.sk/rpo/v1/search?fullName=Slovnaft",
  "rpo_search_ico": "https://api.statistics.sk/rpo/v1/search?identifier=31322832",
  "rpvs_meta": "https://rpvs.gov.sk/opendatav2/$metadata",
  "rpvs_ico": "https://rpvs.gov.sk/opendatav2/PartneriVerejnehoSektora?$filter=Ico%20eq%20%2731322832%27&$expand=KonecniUzivateliaVyhod,Partner",
  "rpvs_kuv": "https://rpvs.gov.sk/opendatav2/KonecniUzivateliaVyhod?$top=3",
  "crz_home": "https://www.crz.gov.sk/",
  "crz_ico": "https://www.crz.gov.sk/zmluvy/?art_ico1=31322832",
  "crz_export": "https://www.crz.gov.sk/export/",
  "crz_opendata": "https://www.crz.gov.sk/otvorene-data/",
  "datahub_rpo": "https://datahub.ekosystem.slovensko.digital/api/datahub/corporate_bodies/search?q=cin:31322832",
  "datahub_crz": "https://datahub.ekosystem.slovensko.digital/api/data/crz/contracts/sync",
  "minv_vs": "https://www.minv.sk/?vyrocne-spravy-politickych-stran",
  "minv_strany": "https://www.minv.sk/?zoznam-politickych-stran",
  "minv_financovanie": "https://www.minv.sk/?financovanie-politickych-stran",
  "volby": "https://www.volby.sk/",
  "slovlex_static": "https://static.slov-lex.sk/",
  "rokovania_home": "https://rokovania.gov.sk/",
  "vlada_home": "https://www.vlada.gov.sk/",
}
s = requests.Session(); s.headers["User-Agent"] = UA
for name, u in PLAIN.items():
    try:
        r = s.get(u, timeout=40)
        ext = "json" if "json" in r.headers.get("content-type", "") else "html"
        save(f"{name}.{ext}", r.text)
        save(f"{name}.links.txt", "\n".join(sorted(set(urljoin(r.url, l) for l in re.findall(r'href="([^"#]+)"', r.text)))))
        report.append(f"- {name}: HTTP {r.status_code} {r.headers.get('content-type')} {len(r.text)} B -> {r.url}")
    except Exception as e:
        report.append(f"- {name}: ERROR {e!r}")
    time.sleep(1)

SPA = {
  "slovlex_home": "https://www.slov-lex.sk/",
  "slovlex_lp": "https://www.slov-lex.sk/legislativne-procesy",
  "slovlex_lp_detail": "https://www.slov-lex.sk/legislativne-procesy/SK/LP/2025/1",
  "rokovania_rvl": "https://rokovania.gov.sk/RVL/Negotiation",
  "rokovania_mat": "https://rokovania.gov.sk/RVL/Material",
  "rokovania_res": "https://rokovania.gov.sk/RVL/Resolution",
}
with sync_playwright() as pw:
    b = pw.chromium.launch(); ctx = b.new_context(locale="sk-SK")
    for name, u in SPA.items():
        calls = []; p = ctx.new_page()
        def on_resp(resp, calls=calls):
            ct = resp.headers.get("content-type", "")
            if resp.request.resource_type in ("xhr", "fetch") or "json" in ct:
                try: body = resp.text()[:20000]
                except Exception: body = ""
                calls.append({"url": resp.url, "method": resp.request.method, "post": resp.request.post_data, "status": resp.status, "ct": ct, "body": body})
        p.on("response", on_resp)
        try:
            p.goto(u, wait_until="networkidle", timeout=90_000); p.wait_for_timeout(4000)
            html = p.content(); save(f"{name}.html", html)
            save(f"{name}.text.txt", p.inner_text("body")[:100_000])
            save(f"{name}.links.txt", "\n".join(sorted(set(urljoin(p.url, l) for l in re.findall(r'href="([^"#]+)"', html)))))
            report.append(f"- {name}: {p.url} {len(html)} B, {len(calls)} json calls")
        except Exception as e:
            report.append(f"- {name}: ERROR {e!r}")
        save(f"{name}.calls.json", json.dumps(calls, ensure_ascii=False, indent=1)); p.close()
    b.close()
save("REPORT.md", "\n".join(report) + "\n"); print("\n".join(report))
