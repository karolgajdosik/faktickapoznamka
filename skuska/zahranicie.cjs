// živý web očami návštevníka zo zahraničia (stroj GitHubu je v USA)
const { chromium } = require('playwright');
(async () => { const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] }); let zle = 0;
  for (const [m, w, h, mob, kopie] of JSON.parse(process.env.MIESTA)) {
    const c = await b.newContext({ viewport: { width: w, height: h }, isMobile: mob, hasTouch: mob }), p = await c.newPage(), ch = []; let n = 0, B = 0, zlych = 0;
    p.on('console', (x) => { if (x.type() === 'error') ch.push(x.text().slice(0, 160)); }); p.on('pageerror', (e) => ch.push('ERR ' + e.message));
    p.on('response', async (r) => { if (/mesto-snimky/.test(r.url())) { n++; if (!r.ok()) { zlych++; ch.push(r.status() + ' ' + r.url()); } B += Number(r.headers()['content-length'] || 0); } });
    const t = Date.now(); await p.goto(`${process.env.WEB || 'https://mestovcislach.sk'}/videozona/?m=${m}&prelet=1`, { waitUntil: 'domcontentloaded' }); const meno = `${m.split('/').at(-2)}-${w}`;
    try {
      if (kopie) { await p.waitForFunction(() => window.__prelet, null, { timeout: 90000 }); const ms = Date.now() - t; for (const s of [2, 14]) { await p.evaluate((s) => { window.__prelet.pauza(); window.__prelet.chod(s); }, s); await p.waitForTimeout(2500); await p.screenshot({ path: `foto/${meno}-${s}.jpg`, type: 'jpeg', quality: 85 }); } console.log('OK', meno, ms, 'ms, snímok', n, 'zlých', zlych, Math.round(B / 1e5) / 10, 'MB', await p.locator('.pz-kredit').innerText()); if (zlych) zle++; }
      else { await p.waitForSelector('.pz-filmy a', { timeout: 40000 }); console.log('OK ponuka', meno, Date.now() - t, 'ms', (await p.locator('.pz-cakaj').innerText()).replace(/\n+/g, ' | ')); await p.screenshot({ path: `foto/${meno}-ponuka.jpg`, type: 'jpeg' }); }
    } catch (e) { zle++; console.log('ZLE', meno, e.message.slice(0, 200)); await p.screenshot({ path: `foto/${meno}-zle.jpg`, type: 'jpeg' }); }
    console.log([...new Set(ch)].slice(0, 8)); await c.close(); }
  await b.close(); process.exit(zle ? 1 : 0); })();
// fotky idú aj do logu
//
//
//
//
//
