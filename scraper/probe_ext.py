"""Probe external sources, round 3. Temporary."""
import json, pathlib, re, time, io
from urllib.parse import urljoin
import requests
from playwright.sync_api import sync_playwright

OUT = pathlib.Path("probe/ext3"); OUT.mkdir(parents=True, exist_ok=True)
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 faktickapoznamka.sk-bot (+https://faktickapoznamka.sk/o-projekte/)"
report = []
def save(name, text): (OUT / name).write_text(text[:600_000], encoding="utf-8")
s = requests.Session(); s.headers["User-Agent"] = UA
def req(name, u, method="GET", **kw):
    try:
        r = s.request(method, u, timeout=60, **kw)
        ct = r.headers.get("content-type", "")
        if "pdf" in ct or r.content[:4] == b"%PDF":
            from pypdf import PdfReader
            txt = "\n".join((p.extract_text() or "") for p in PdfReader(io.BytesIO(r.content)).pages[:30])
            save(f"{name}.pdf.txt", txt)
        else:
            save(f"{name}.{'json' if 'json' in ct else 'html'}", r.text)
            save(f"{name}.links.txt", "\n".join(sorted(set(urljoin(r.url, l.replace("&amp;", "&")) for l in re.findall(r'href="([^"#]+)"', r.text)))))
        report.append(f"- {name}: HTTP {r.status_code} {ct} {len(r.content)} B -> {r.url}")
        return r
    except Exception as e:
        report.append(f"- {name}: ERROR {e!r}")
    finally:
        time.sleep(1)

G = "https://api-gateway.slov-lex.sk"
H = {"Origin": "https://www.slov-lex.sk", "Referer": "https://www.slov-lex.sk/", "Content-Type": "application/json"}
body = {"stadium": None, "hladanyVyraz": "", "cisloLegislativnehoMaterialu": "", "rezortneCislo": "", "oblastKodList": [], "nazov": "", "rocnik": "", "datumZmenyOd": None, "datumZmenyDo": None}
req("sl_filter_all", G + "/internal/elegislativa/legislativne-materialy/filter?page=1&size=100&sortBy=MPK&sortDirection=DESC", "POST", json=body, headers=H)
req("sl_filter_mpk", G + "/internal/elegislativa/legislativne-materialy/filter?page=1&size=100&sortBy=MPK&sortDirection=DESC", "POST", json={**body, "stadium": "MPK"}, headers=H)
req("sl_filter_p2", G + "/internal/elegislativa/legislativne-materialy/filter?page=2&size=100&sortBy=MPK&sortDirection=DESC", "POST", json=body, headers=H)
for suffix in ["pripomienky", "pripomienky/statistika", "hromadne-pripomienky", "dokumenty", "sprievodne-dokumenty", "historia"]:
    req("sl_x_" + suffix.replace("/", "_"), G + f"/internal/elegislativa/legislativne-materialy/LP/2026/600/{suffix}", headers=H)
req("sl_ext_hist", G + "/external/evidencna-aplikacia/legislativne-materialy/4d71a521-f988-4e3b-88ef-e34cc0fa99c0/historia", headers=H)

O = "https://rpvs.gov.sk/opendatav2/"
req("rpvs_kuv_name", O + "KonecniUzivateliaVyhod?$filter=Priezvisko%20eq%20%27Matovi%C4%8D%27&$expand=Partner")
req("rpvs_kuv_vc", O + "KonecniUzivateliaVyhod?$filter=JeVerejnyCinitel%20eq%20true%20and%20Priezvisko%20eq%20%27Kotl%C3%A1r%27&$expand=Partner")
req("rpvs_partner", O + "Partneri(1)?$expand=PartneriVerejnehoSektora,KonecniUzivateliaVyhod")
req("rpvs_vf", O + "VerejniFunkcionari?$filter=Priezvisko%20eq%20%27Matovi%C4%8D%27&$expand=Partner")

for y in (2024, 2025):
    r = req(f"minv_vs{y}", f"https://www.minv.sk/?vyrocne-spravy-politickych-stran-a-politickych-hnuti-za-rok-{y}")
    if r is not None and r.ok:
        pdfs = [urljoin(r.url, l.replace("&amp;", "&")) for l in re.findall(r'href="([^"#]+\.pdf)"', r.text)]
        save(f"minv_vs{y}.pdfs.txt", "\n".join(pdfs))
        for i, l in enumerate([l for l in pdfs if re.search(r"SMER|PS\b|_PS|KDH", l)][:2]):
            req(f"minv_vs{y}_pdf{i}", l)
req("crz_p2", "https://www.crz.gov.sk/2171273-sk/centralny-register-zmluv/?art_ico=31322832&page=1")

with sync_playwright() as pw:
    b = pw.chromium.launch(); ctx = b.new_context(locale="sk-SK")
    calls = []
    def on_resp(resp):
        if "api-gateway" in resp.url:
            try: body = resp.text()[:30000]
            except Exception: body = ""
            calls.append({"url": resp.url, "method": resp.request.method, "post": resp.request.post_data, "status": resp.status, "body": body})
    p = ctx.new_page(); p.on("response", on_resp)
    try:
        p.goto("https://www.slov-lex.sk/elegislativa/legislativne-procesy", wait_until="domcontentloaded", timeout=90_000); p.wait_for_timeout(12000)
        links = p.eval_on_selector_all("a", "els => els.map(e => e.href)")
        save("sl_list.links.txt", "\n".join(sorted(set(links))))
        det = [l for l in links if re.search(r"LP/20\d\d/\d+", l)]
        report.append(f"- sl_list: {len(links)} links, detail examples {det[:3]}")
        target = det[0] if det else None
        # click the first row title if no anchors
        if not target:
            p.get_by_text(re.compile("^Návrh")).first.click(timeout=5000); p.wait_for_timeout(10000); target = p.url
        else:
            p.goto(target, wait_until="domcontentloaded"); p.wait_for_timeout(12000)
        report.append(f"- sl_detail url: {p.url}")
        save("sl_detail.text.txt", p.inner_text("body")[:100_000])
        for t in p.get_by_role("tab").all()[:8] + p.get_by_text(re.compile("Pripomienk|Hromadn", re.I)).all()[:4]:
            try: t.click(timeout=3000); p.wait_for_timeout(4000)
            except Exception: pass
        save("sl_detail.text2.txt", p.inner_text("body")[:150_000])
    except Exception as e:
        report.append(f"- slovlex browser: ERROR {e!r}")
    save("sl_browser.calls.json", json.dumps(calls, ensure_ascii=False, indent=1))
    b.close()
save("REPORT.md", "\n".join(report) + "\n"); print("\n".join(report))
