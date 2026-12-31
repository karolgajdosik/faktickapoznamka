/// <reference types="@cloudflare/workers-types" />
// Static assets are served directly by Cloudflare (free, not counted as Worker requests).
// This Worker runs only for paths with no matching file: the www redirect, the newsletter API and the quiz counter.
//
// Newsletter (double opt-in, GDPR):
//   POST /api/odber            {email, follows?, web?}  → stores a pending subscription, e-mails a confirmation link
//   GET  /api/odber/potvrdit?t=token                     → confirms (or applies a pending change of followed MPs)
//   GET  /api/odber/zrusit?t=token                       → deletes the subscription
// KV keys: e:<email> = Sub, t:<token> = <email>. Nothing else is stored; no IP addresses.
interface Env { ASSETS: Fetcher; ODBER?: KVNamespace; BREVO_API_KEY?: string; MAIL_FROM?: string; GH_DISPATCH_TOKEN?: string }
interface Sub { s: "pending" | "ok"; t: string; f: string[]; pf?: string[]; c: string; ok?: string; m?: string[] } // m = times of the confirmation e-mails sent in the last 24 h

const SITE = "https://faktickapoznamka.sk";
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const back = (stav: string) => Response.redirect(`${SITE}/odber/?stav=${stav}`, 303);
const EMAIL = /^[^\s@<>"']{1,64}@[^\s@<>"']{1,190}\.[a-z]{2,24}$/i;

async function limited(req: Request): Promise<boolean> {
  // a few attempts per IP and 10 minutes, kept in the edge cache (no storage, nothing personal persisted)
  const ip = req.headers.get("cf-connecting-ip") ?? "x";
  const key = new Request(`${SITE}/__rl/${encodeURIComponent(ip)}/${Math.floor(Date.now() / 600000)}`);
  const cache = caches.default, hit = await cache.match(key);
  const n = hit ? Number(await hit.text()) : 0;
  if (n >= 5) return true;
  await cache.put(key, new Response(String(n + 1), { headers: { "cache-control": "max-age=600" } }));
  return false;
}

async function mail(env: Env, to: string, subject: string, html: string) {
  if (!env.BREVO_API_KEY) throw new Error("BREVO_API_KEY missing");
  const r = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST", headers: { "api-key": env.BREVO_API_KEY, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ sender: { name: "faktickapoznamka.sk", email: env.MAIL_FROM || "upozornenia@mestovcislach.sk" }, to: [{ email: to }], subject, htmlContent: html, tags: ["odber-potvrdenie"] }),
  });
  if (!r.ok) throw new Error(`Brevo ${r.status}`);
}

const confirmHtml = (token: string, change: boolean) => `<!doctype html><html lang="sk"><body style="font-family:Arial,sans-serif;color:#1a2233;max-width:560px;margin:0 auto;padding:16px">
<h2 style="margin:0 0 12px">${change ? "Potvrďte zmenu odberu" : "Potvrďte odber"}</h2>
<p>Niekto (pravdepodobne vy) ${change ? "chce zmeniť sledovaných poslancov v" : "zadal túto adresu pre"} týždenný e-mail stránky <b>faktickapoznamka.sk</b>: zhrnutie týždňa v parlamente a novinky o poslancoch, ktorých sledujete.</p>
<p style="margin:24px 0"><a href="${SITE}/api/odber/potvrdit?t=${token}" style="background:#2f6fed;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:bold">${change ? "Potvrdiť zmenu" : "Potvrdiť odber"}</a></p>
<p style="color:#5b6577;font-size:13px">Ak ste o odber nežiadali, tento e-mail ignorujte; bez potvrdenia vám nič ďalšie nepošleme a adresu do 7 dní vymažeme.<br>Prevádzkovateľ: IT Future s. r. o., IČO 52 966 593 · <a href="${SITE}/ochrana-sukromia/#odber">Ochrana súkromia</a></p>
</body></html>`;

async function subscribe(req: Request, env: Env) {
  const kv = env.ODBER; if (!kv) return json({ ok: false, error: "Odber zatiaľ nie je zapnutý." }, 503);
  let b: { email?: string; follows?: unknown; web?: string };
  try { b = await req.json(); } catch { return json({ ok: false, error: "Neplatná požiadavka." }, 400); }
  if (b.web) return json({ ok: true }); // honeypot field filled by bots
  const email = String(b.email ?? "").trim().toLowerCase();
  if (!EMAIL.test(email)) return json({ ok: false, error: "Skontrolujte e-mailovú adresu." }, 400);
  if (await limited(req)) return json({ ok: false, error: "Príliš veľa pokusov, skúste to o pár minút." }, 429);
  const follows = (Array.isArray(b.follows) ? b.follows : []).map(String).filter((x) => /^\d{1,6}$/.test(x)).slice(0, 50);
  const old = await kv.get<Sub>(`e:${email}`, "json");
  // at most 3 confirmation e-mails a day to one address, whatever IP the requests come from
  const sent = (old?.m ?? []).filter((x) => Date.now() - Date.parse(x) < 864e5);
  if (sent.length >= 3 && !(old?.s === "ok" && follows.join() === old.f.join())) return json({ ok: false, error: "Príliš veľa pokusov, skúste to zajtra." }, 429);
  const m = [...sent, new Date().toISOString()];
  const token = old?.t ?? crypto.randomUUID().replace(/-/g, "");
  let sub: Sub;
  if (old?.s === "ok") {
    if (follows.join() === old.f.join()) return json({ ok: true, already: true });
    sub = { ...old, pf: follows, m };                 // change of followed MPs waits for confirmation from the inbox
  } else sub = { s: "pending", t: token, f: follows, c: new Date().toISOString(), m };
  // pending entries expire after 7 days unless confirmed
  const ttl = sub.s === "pending" ? { expirationTtl: 7 * 86400 } : {};
  await kv.put(`e:${email}`, JSON.stringify(sub), ttl);
  await kv.put(`t:${token}`, email, ttl);
  try { await mail(env, email, sub.s === "ok" ? "Potvrďte zmenu odberu – faktickapoznamka.sk" : "Potvrďte odber – faktickapoznamka.sk", confirmHtml(token, sub.s === "ok")); }
  catch { return json({ ok: false, error: "E-mail sa nepodarilo odoslať, skúste to neskôr." }, 502); }
  return json({ ok: true, change: sub.s === "ok" });
}

async function confirm(url: URL, env: Env) {
  const kv = env.ODBER; const t = url.searchParams.get("t") ?? "";
  if (!kv || !/^[a-f0-9]{32}$/.test(t)) return back("neplatny");
  const email = await kv.get(`t:${t}`); if (!email) return back("neplatny");
  const sub = await kv.get<Sub>(`e:${email}`, "json"); if (!sub) return back("neplatny");
  if (sub.pf) { sub.f = sub.pf; delete sub.pf; }
  delete sub.m;
  sub.s = "ok"; sub.ok ??= new Date().toISOString();
  await kv.put(`e:${email}`, JSON.stringify(sub));      // confirmed: no expiry
  await kv.put(`t:${t}`, email);
  return back("potvrdene");
}

async function unsubscribe(url: URL, env: Env) {
  const kv = env.ODBER; const t = url.searchParams.get("t") ?? "";
  if (!kv || !/^[a-f0-9]{32}$/.test(t)) return back("neplatny");
  const email = await kv.get(`t:${t}`);
  if (email) await Promise.all([kv.delete(`e:${email}`), kv.delete(`t:${t}`)]);
  return back("zrusene");
}

// GitHub delays or drops scheduled workflows under load; free Cloudflare Cron Triggers start them on time instead.
// One hourly cron (the free plan allows only a few per account) decides what to start, in UTC:
//   update.yml      every hour 6–21 on weekdays (7–22 h in Bratislava), once at 5 h every day
//   statistiky.yml  Monday 6 h (traffic report to the operator)
//   newsletter.yml  Monday 7 h (subscribers), after the 5 h data update
// GitHub's own schedules stay as a fallback; the Monday e-mails skip a run that already went out.
const REPO = "karolgajdosik/faktickapoznamka";
function due(d: Date): string[] {
  const h = d.getUTCHours(), wd = d.getUTCDay(); // 0 = Sunday
  const out: string[] = [];
  if ((wd >= 1 && wd <= 5 && h >= 6 && h <= 21) || h === 5) out.push("update.yml");
  if (wd === 1 && h === 6) out.push("statistiky.yml");
  if (wd === 1 && h === 7) out.push("newsletter.yml");
  return out;
}

async function dispatch(env: Env, workflow: string) {
  if (!env.GH_DISPATCH_TOKEN) { console.log("GH_DISPATCH_TOKEN missing"); return; }
  const r = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${workflow}/dispatches`, {
    method: "POST",
    headers: { authorization: `Bearer ${env.GH_DISPATCH_TOKEN}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "user-agent": "faktickapoznamka-cron", "content-type": "application/json" },
    body: JSON.stringify({ ref: "main", ...(workflow === "newsletter.yml" ? { inputs: { dry_run: false } } : {}) }),
  });
  console.log(`dispatch ${workflow}: ${r.status}`);
  if (!r.ok) throw new Error(`GitHub ${r.status}: ${(await r.text()).slice(0, 200)}`);
}

// Web Push subscriptions (news about followed MPs). KV: p:<sha256(endpoint)> = {s: PushSubscription JSON, f: [mp ids], c}.
// The VAPID key pair lives in KV (vapid:public / vapid:private), created once by the setup workflow.
async function pushKey(env: Env) {
  const k = await env.ODBER?.get("vapid:public");
  return k ? json({ key: k }) : json({ error: "Upozornenia zatiaľ nie sú zapnuté." }, 503);
}
const sha = async (s: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");
// only the push services of browsers, so nobody can make the notifier call an arbitrary address
const PUSH_HOSTS = /^(fcm\.googleapis\.com|jmt17\.google\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9.-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)$/;
const pushHost = (ep: string) => { try { const u = new URL(ep); return u.protocol === "https:" && !u.port && !u.username && PUSH_HOSTS.test(u.hostname); } catch { return false; } };
async function pushSave(req: Request, env: Env) {
  const kv = env.ODBER; if (!kv) return json({ ok: false }, 503);
  let b: { sub?: { endpoint?: string; keys?: { p256dh?: string; auth?: string } }; follows?: unknown };
  try { b = await req.json(); } catch { return json({ ok: false }, 400); }
  const ep = b.sub?.endpoint ?? "";
  if (ep.length > 1000 || !pushHost(ep) || !b.sub?.keys?.p256dh || !b.sub?.keys?.auth) return json({ ok: false, error: "Neplatné prihlásenie." }, 400);
  if (await limited(req)) return json({ ok: false, error: "Príliš veľa pokusov." }, 429);
  const follows = (Array.isArray(b.follows) ? b.follows : []).map(String).filter((x) => /^\d{1,6}$/.test(x)).slice(0, 50);
  const key = `p:${await sha(ep)}`;
  if (!follows.length) { await kv.delete(key); return json({ ok: true, removed: true }); }
  await kv.put(key, JSON.stringify({ s: { endpoint: ep, keys: { p256dh: b.sub.keys.p256dh, auth: b.sub.keys.auth } }, f: follows, c: new Date().toISOString() }));
  return json({ ok: true });
}
async function pushDelete(req: Request, env: Env) {
  const kv = env.ODBER; if (!kv) return json({ ok: false }, 503);
  let b: { endpoint?: string }; try { b = await req.json(); } catch { return json({ ok: false }, 400); }
  if (b.endpoint) await kv.delete(`p:${await sha(b.endpoint)}`);
  return json({ ok: true });
}

// Anonymous counter of the quiz: how many games were started (first answer), finished and shared in a month. Only these sums are stored:
// no IP addresses, identifiers or answers. KV: kviz:<YYYY-MM> = {"/kviz": [started, finished, shared otherwise, started from a friend's link, Facebook, Instagram]}.
// Same shape as mestovcislach.sk/api/kviz, so the control centre reads both the same way.
const UDALOSTI = ["start", "koniec", "zdielanie", "vyzva", "facebook", "instagram"];
const ROBOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|curl|wget|python|go-http/i;
const mesiac = (posun = 0) => { const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + posun); return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Bratislava", year: "numeric", month: "2-digit" }).format(d); };
async function kvizZapis(req: Request, env: Env) {
  const kv = env.ODBER, nic = new Response(null, { status: 204 }); if (!kv) return json({ ok: false }, 503);
  let host = ""; try { host = new URL(req.headers.get("origin") ?? req.headers.get("referer") ?? "").hostname; } catch { /* no origin */ }
  if (host !== new URL(req.url).hostname || ROBOT.test(req.headers.get("user-agent") ?? "")) return nic;
  let d: { u?: string; k?: string }; try { d = JSON.parse((await req.text()).slice(0, 200)); } catch { return json({ ok: false }, 400); }
  const i = UDALOSTI.indexOf(d?.u ?? ""); if (i < 0 || d.k !== "/kviz") return json({ ok: false }, 400);
  // the free plan has 1,000 KV writes a day shared with the newsletter: the counter stops at 300 a day
  const key = `kviz:${mesiac()}`, den = new Date().toISOString().slice(0, 10), t = (await kv.get<{ "/kviz"?: number[]; d?: [string, number] }>(key, "json")) ?? {};
  const n = t.d?.[0] === den ? t.d[1] : 0; if (n >= 300) return nic;
  const r = t["/kviz"] ?? []; while (r.length < UDALOSTI.length) r.push(0); r[i]++;
  await kv.put(key, JSON.stringify({ "/kviz": r, d: [den, n + 1] }), { expirationTtl: 800 * 86400 }); // two events at the same moment may lose one, fine for a rough count
  return nic;
}
async function kvizSucty(url: URL, env: Env) {
  if (!env.ODBER) return json({ ok: false }, 503);
  const out: Record<string, unknown> = {};
  for (let i = 0, n = Math.min(12, Math.max(1, Number(url.searchParams.get("mesiace")) || 3)); i < n; i++) {
    const m = mesiac(-i), r = (await env.ODBER.get<{ "/kviz"?: number[] }>(`kviz:${m}`, "json"))?.["/kviz"] ?? [], x = (k: number) => r[k] ?? 0;
    out[m] = { spustene: x(0), dohrane: x(1), zdielane: x(2) + x(4) + x(5), siete: { facebook: x(4), instagram: x(5), inak: x(2) }, vyzvy: x(3), kvizov: x(0) ? 1 : 0, druhy: x(0) ? { parlament: [x(0), x(1)] } : {}, top: x(0) ? [["/kviz", x(0), x(1)]] : [] };
  }
  return new Response(JSON.stringify({ ok: true, mesiace: out }), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=300" } });
}

export default {
  async scheduled(event: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(Promise.all(due(new Date(event.scheduledTime)).map((wf) => dispatch(env, wf))));
  },
  async fetch(req: Request, env: Env) {
    const url = new URL(req.url);
    if (url.hostname.startsWith("www.")) {
      url.hostname = url.hostname.slice(4);
      return Response.redirect(url.toString(), 301);
    }
    if (url.pathname === "/api/odber" && req.method === "POST") return subscribe(req, env);
    if (url.pathname === "/api/kviz") return req.method === "POST" ? kvizZapis(req, env) : kvizSucty(url, env);
    if (url.pathname === "/api/push/key") return pushKey(env);
    if (url.pathname === "/api/push" && req.method === "POST") return pushSave(req, env);
    if (url.pathname === "/api/push" && req.method === "DELETE") return pushDelete(req, env);
    if (url.pathname === "/api/odber/potvrdit") return confirm(url, env);
    if (url.pathname === "/api/odber/zrusit") {
      // one-click unsubscribe (RFC 8058) posts here; a GET from the e-mail link works too
      return unsubscribe(url, env);
    }
    return env.ASSETS.fetch(req);
  },
} satisfies ExportedHandler<Env>;
