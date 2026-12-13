"""Probe external sources, round 2. Temporary."""
import json, pathlib, re, time
from urllib.parse import urljoin, quote
import requests
from playwright.sync_api import sync_playwright

OUT = pathlib.Path("probe/ext2"); OUT.mkdir(parents=True, exist_ok=True)
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 faktickapoznamka.sk-bot (+https://faktickapoznamka.sk/o-projekte/)"
report = []
def save(name, text): (OUT / name).write_text(text[:600_000], encoding="utf-8")
s = requests.Session(); s.headers["User-Agent"] = UA
def get(name, u, follow=None, nfollow=4, **kw):
    try:
        r = s.get(u, timeout=60, **kw)
        ext = "json" if "json" in r.headers.get("content-type", "") else "html"
        save(f"{name}.{ext}", r.text)
        links = sorted(set(urljoin(r.url, l.replace("&amp;", "&")) for l in re.findall(r'href="([^"#]+)"', r.text)))
        save(f"{name}.links.txt", "\n".join(links))
        report.append(f"- {name}: HTTP {r.status_code} {r.headers.get('content-type')} {len(r.text)} B -> {r.url}")
        if follow:
            for i, l in enumerate([l for l in links if re.search(follow, l, re.I)][:nfollow]):
                get(f"{name}_f{i}", l)
        return r
    except Exception as e:
        report.append(f"- {name}: ERROR {e!r}")
    finally:
        time.sleep(1)

G = "https://api-gateway.slov-lex.sk"
get("sl_mpk_latest", G + "/external/elegislativa/legislativne-materialy/MPK/latest")
get("sl_mpk_latest50", G + "/external/elegislativa/legislativne-materialy/MPK/latest?limit=50&size=50")
get("sl_detail_internal", G + "/internal/elegislativa/legislativne-materialy/LP/2026/694", headers={"Origin": "https://www.slov-lex.sk", "Referer": "https://www.slov-lex.sk/"})
get("sl_detail_external", G + "/external/elegislativa/legislativne-materialy/LP/2026/694")

get("rk_neg", "https://rokovania.gov.sk/RVL/Negotiation/1491", follow=r"/RVL/Material/\d+", nfollow=2)
get("rk_res", "https://rokovania.gov.sk/RVL/Resolution?NegotiationID=1491", follow=r"/RVL/Resolution/\d+", nfollow=1)
get("rk_neg_p2", "https://rokovania.gov.sk/RVL/Negotiation?page=2")

get("crz_s1", "https://www.crz.gov.sk/2171273-sk/centralny-register-zmluv/?art_ico=31322832&ID=2171273&frm_id_frm_filter_3=1&odoslat=Vyh%C4%BEada%C5%A5", follow=r"/zmluva/\d+", nfollow=1)
get("crz_s2", "https://www.crz.gov.sk/zmluvy/?art_ico=31322832")

O = "https://rpvs.gov.sk/opendatav2/"
get("rpvs_kuv_vc", O + "KonecniUzivateliaVyhod?$filter=JeVerejnyCinitel%20eq%20true&$expand=Partner($expand=PartneriVerejnehoSektora)")
get("rpvs_kuv_name", O + "KonecniUzivateliaVyhod?$filter=Priezvisko%20eq%20%27Matovi%C4%8D%27&$expand=Partner($expand=PartneriVerejnehoSektora)")
get("rpvs_vf_name", O + "VerejniFunkcionari?$filter=Priezvisko%20eq%20%27Matovi%C4%8D%27&$expand=Partner($expand=PartneriVerejnehoSektora)")
get("rpvs_pvs_ico", O + "PartneriVerejnehoSektora?$filter=Ico%20eq%20%2731322832%27&$expand=Partner($expand=KonecniUzivateliaVyhod)")

get("rpo_1", "https://api.statistics.sk/rpo/v1/search?fullName=Slovnaft&onlyActive=true")
get("rpo_2", "https://api.statistics.sk/rpo/v1/search?identifier=31322832")

get("minv_komisia", "https://www.minv.sk/?uvod-komisia-pre-volby", follow=r"vyrocn|financ|annual|spravy|strany", nfollow=6)

with sync_playwright() as pw:
    b = pw.chromium.launch(); ctx = b.new_context(locale="sk-SK")
    for name, u in {"sl_list": "https://www.slov-lex.sk/elegislativa/legislativne-procesy",
                    "sl_detail": "https://www.slov-lex.sk/elegislativa/legislativne-procesy/LP/2026/694",
                    "sl_detail_old": "https://www.slov-lex.sk/elegislativa/legislativne-procesy/LP/2025/500"}.items():
        calls = []; p = ctx.new_page()
        def on_resp(resp, calls=calls):
            if "api-gateway" in resp.url:
                try: body = resp.text()[:30000]
                except Exception: body = ""
                calls.append({"url": resp.url, "method": resp.request.method, "post": resp.request.post_data, "status": resp.status, "headers": resp.request.headers, "body": body})
        p.on("response", on_resp)
        try:
            p.goto(u, wait_until="domcontentloaded", timeout=90_000); p.wait_for_timeout(15000)
            save(f"{name}.text.txt", p.inner_text("body")[:100_000])
            # click any tab with "pripomien" to load comments
            for t in p.get_by_text(re.compile("Pripomienk", re.I)).all()[:3]:
                try: t.click(timeout=3000); p.wait_for_timeout(4000)
                except Exception: pass
            save(f"{name}.text2.txt", p.inner_text("body")[:100_000])
            report.append(f"- {name}: {p.url}, {len(calls)} api calls")
        except Exception as e:
            report.append(f"- {name}: ERROR {e!r}")
        save(f"{name}.calls.json", json.dumps(calls, ensure_ascii=False, indent=1)); p.close()
    b.close()
save("REPORT.md", "\n".join(report) + "\n"); print("\n".join(report))
