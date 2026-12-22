"""HTTP client for nrsr.sk.

nrsr.sk sits behind BunkerWeb with a JavaScript proof-of-work check, so plain
HTTP requests only ever see the challenge page. We open the site once in a
headless Chromium (which completes the check like any visitor's browser), then
reuse that browser context's cookies for ordinary requests. Rate-limited and
self-identifying; if the check reappears we pass it again in the browser.
"""
import time, atexit
from urllib.parse import urlencode

BASE = "https://www.nrsr.sk/web/Default.aspx"
HOME = "https://www.nrsr.sk/web/"
CONTACT = "faktickapoznamka.sk-bot (+https://faktickapoznamka.sk/o-projekte/; kontakt@faktickapoznamka.sk)"
DELAY = 2.0  # seconds between requests

_pw = _browser = _ctx = None
_last = 0.0

class Resp:
    def __init__(self, status: int, url: str, text: str):
        self.status_code, self.url, self.text = status, url, text
        self.ok = 200 <= status < 300 and not is_challenge(url, text)

def is_challenge(url: str, text: str) -> bool:
    return "nrsr-challenge" in url or ("BUNKERWEB" in text.upper() and "PROOF" in text.upper())

def _start():
    global _pw, _browser, _ctx
    if _ctx: return
    from playwright.sync_api import sync_playwright  # only needed to go online, not in tests
    _pw = sync_playwright().start()
    _browser = _pw.chromium.launch()
    ua = _browser.new_page().evaluate("navigator.userAgent").replace("HeadlessChrome", "Chrome")
    _ctx = _browser.new_context(user_agent=f"{ua} {CONTACT}", locale="sk-SK")
    atexit.register(close)
    _solve(HOME)

def _solve(url: str) -> Resp:
    page = _ctx.new_page()
    try:
        page.goto(url, wait_until="domcontentloaded", timeout=60_000)
        for _ in range(60):  # proof-of-work usually takes a second or two
            if "nrsr-challenge" not in page.url: break
            page.wait_for_timeout(1000)
        page.wait_for_load_state("domcontentloaded")
        return Resp(200, page.url, page.content())
    finally:
        page.close()

def _wait():
    global _last
    d = DELAY - (time.time() - _last)
    if d > 0: time.sleep(d)
    _last = time.time()

def get(params: dict | None = None, url: str = BASE, tries: int = 3) -> Resp:
    _start()
    full = url + ("?" + urlencode(params) if params else "")
    r = Resp(0, full, "")
    for attempt in range(tries):
        _wait()
        try:
            res = _ctx.request.get(full, timeout=60_000)
            r = Resp(res.status, res.url, res.text())
            if is_challenge(r.url, r.text):
                r = _solve(full)          # check reappeared: pass it in the browser
            if r.ok or r.status_code in (404, 410): return r
        except Exception as e:
            r = Resp(0, full, f"ERROR {e!r}")
        time.sleep(5 * (attempt + 1))
    return r

def get_bytes(url: str) -> bytes | None:
    """Binary download (documents) through the same browser context; None when blocked or missing."""
    _start(); _wait()
    try:
        res = _ctx.request.get(url, timeout=90_000)
        body = res.body()
        if res.status != 200 or body[:15].lower().startswith((b"<!doctype", b"<html")):
            return None
        return body
    except Exception:
        return None

def close():
    global _pw, _browser, _ctx
    try:
        if _browser: _browser.close()
        if _pw: _pw.stop()
    finally:
        _pw = _browser = _ctx = None


SESSIONS_URL = BASE + "?sid=schodze/hlasovanie/schodze"

def session_numbers(term: int = 9) -> list[int]:
    import re
    r = get({"sid": "schodze/hlasovanie/schodze"})
    return sorted({int(x) for x in re.findall(r"CisObdobia=%d&(?:amp;)?CisSchodze=(\d+)" % term, r.text)})

class PageError(Exception):
    """nrsr.sk did not return the page (rate limit, outage), so nothing can be said about its content."""

def paginate(url: str, extract, max_pages: int = 1000, deadline: float | None = None, strict: bool = False) -> list:
    """Read every page of an ASP.NET GridView. Pages are requested directly with
    __doPostBack(grid, 'Page$N') (works even when the pager shows only "1 2 … 10 …"),
    and we wait until the content really changes before reading it.
    strict: raise PageError when a page fails to load instead of returning an empty or partial list."""
    import re
    _start()
    items: list = []
    page = _ctx.new_page()
    try:
        _wait(); res = page.goto(url, wait_until="domcontentloaded", timeout=60_000)
        for _ in range(60):
            if "nrsr-challenge" not in page.url: break
            page.wait_for_timeout(1000)
        html = page.content()
        if strict and ((res and res.status >= 400) or is_challenge(page.url, html)):
            raise PageError(f"HTTP {res.status if res else 0} {url}")
        items.extend(extract(html))
        m = re.search(r"__doPostBack\('([^']+)','Page\$\d+'\)", html)
        if not m: return items
        grid = m.group(1)
        sig = lambda h: hash(re.sub(r"\s+", " ", h[h.find("<body"):])[:200000])
        prev = sig(html)
        for k in range(2, max_pages + 1):
            if deadline and time.time() > deadline: break
            _wait()
            try:
                with page.expect_navigation(wait_until="domcontentloaded", timeout=60_000):
                    page.evaluate("([t, a]) => __doPostBack(t, a)", [grid, f"Page${k}"])
            except Exception:
                page.wait_for_timeout(1500)  # partial postback (no navigation)
            html = page.content()
            cur = sig(html)
            if cur == prev: break           # past the last page: grid stays the same
            got = extract(html)
            if not got:
                if strict and grid not in html: raise PageError(f"page {k} did not load: {url}")
                break
            items.extend(got); prev = cur
            if f"'Page${k + 1}'" not in html and "Page$Last" not in html and "Page$Next" not in html and k % 10 != 0:
                break                        # no further pages linked
    finally:
        page.close()
    return items

def session_vote_ids(session: int, term: int = 9) -> list[str]:
    import re
    url = BASE + f"?sid=schodze/hlasovanie/vyhladavanie_vysledok&ZakZborID=13&CisObdobia={term}&CisSchodze={session}&ShowCisloSchodze=False"
    ids = paginate(url, lambda html: re.findall(r"hlasovanie/hlasklub&(?:amp;)?ID=(\d+)", html))
    return list(dict.fromkeys(ids))

def session_speeches(session: int, term: int = 9, stop_before: str | None = None, deadline: float | None = None) -> list[dict]:
    """Debate of one session, newest first, walking back in time with plain GET requests
    (DatumDo = start of the oldest item seen). Avoids the ASP.NET pager entirely."""
    import parse
    from urllib.parse import quote
    def local(iso: str, shift: int = 0) -> str:
        import datetime
        t = datetime.datetime.fromisoformat(iso) + datetime.timedelta(seconds=shift)
        return f"{t.year}-{t.month}-{t.day} {t.hour}:{t.minute}:{t.second}"
    until, out = "2100-1-1 0:0:0", {}
    while True:
        if deadline and time.time() > deadline: break
        url = (BASE + f"?sid=schodze%2frozprava%2fvyhladavanie&CisObdobia={term}&CPT=&CisSchodze={session}&PoslanecID=0"
               f"&DatumOd={quote('1900-1-1 0:0:0')}&DatumDo={quote(until)}&TypVystupenia=")
        r = get(url=url)
        if not r.ok: break
        items = parse.parse_speeches(r.text)
        if not items: break
        new = [x for x in items if x["id"] not in out]
        for x in items: out.setdefault(x["id"], x)
        oldest = min(x["start"] for x in items)
        # +1 s keeps items sharing the boundary second; if nothing new came back, step past it
        until = local(oldest, 1 if new else -1)
        if stop_before and oldest < stop_before: break
    return list(out.values())
