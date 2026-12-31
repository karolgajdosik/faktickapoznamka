// The game on /kviz/ (components/Kviz.astro). Answers stay in the browser; the server only counts started, finished and shared games.
import type { Otazka } from "./kviz";
type Sala = ReturnType<typeof import("./sala3d").startSala>;
const N = 10, KRESIEL = 15, GOLD = 0xffd27a, DARK = 0x16324c, LIT = 0x5cc8ff, F = '"Public Sans Variable", system-ui, sans-serif';
const VOTE: Record<string, number> = { Z: 0x3ddc97, P: 0xff6b78, "?": 0xf5b947, N: 0x9aa4b6, "0": 0x2c4b6b };
const zapocitaj = (u: string) => { try { navigator.sendBeacon?.("/api/kviz", JSON.stringify({ u, k: "/kviz" })); } catch { /* only a counter */ } };
const mix = <T>(a: T[]) => { const p = a.slice(); for (let i = p.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } return p; };

export function hra() {
  const el = document.getElementById("kviz")!, $ = <T extends HTMLElement = HTMLElement>(s: string) => el.querySelector<T>(s)!, calm = matchMedia("(prefers-reduced-motion: reduce)").matches, mobil = matchMedia("(hover: none) and (pointer: coarse)").matches;
  const sady: Record<string, Otazka[]> = JSON.parse(document.getElementById("kviz-data")!.textContent!), mesiace = Object.keys(sady).sort();
  const dnes = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Bratislava", year: "numeric", month: "2-digit" }).format(new Date());
  const mesiac = mesiace.filter((m) => m <= dnes).pop() ?? mesiace[0], sada = sady[mesiac], mEl = $("[data-mesiac]"), nazov: string = JSON.parse(mEl.dataset.mesiac!)[mesiac]; mEl.textContent = nazov;
  const nf = (n: number) => n.toLocaleString("sk-SK"), vyzva = el.dataset.vyzva === undefined ? null : +el.dataset.vyzva;
  let otazky: Otazka[] = [], at = 0, dobre: boolean[] = [], tipy: string[] = [], caka = false, sala: Sala | undefined, hier = 0, obr: Record<string, Promise<Blob | null>> = {};
  const spravne = () => dobre.filter(Boolean).length, zlato = () => Array.from({ length: 150 }, (_, i) => (i < spravne() * KRESIEL ? GOLD : DARK));

  // ---- choice of questions: 4 on MPs, 3 on votes, 3 on rules; those not seen yet come first
  function vyber() {
    let videl: string[] = []; try { videl = JSON.parse(localStorage.getItem("fp-kviz") ?? "[]"); } catch { /* no storage */ }
    const ber = (k: string, n: number) => { const druhy = new Set<string>(), von: Otazka[] = [], p = mix(sada.filter((o) => o.k === k)).sort((a, b) => videl.lastIndexOf(a.id) - videl.lastIndexOf(b.id));
      for (const kolo of [0, 1]) for (const o of p) { const d = o.id.split("-")[1]; if (von.length < n && !von.includes(o) && (kolo || k === "p" || !druhy.has(d))) { von.push(o); druhy.add(d); } } return mix(von); };
    const h = ber("h", 4), m = ber("m", 3), p = ber("p", 3);
    const o = [h[0], p[0], m[0], h[1], p[1], m[1], h[2], p[2], m[2], h[3]].filter(Boolean);
    try { localStorage.setItem("fp-kviz", JSON.stringify([...videl, ...o.map((x) => x.id)].slice(-120))); } catch { /* no storage */ }
    return o;
  }
  const body = () => [...$(".qz-body").children].forEach((x, i) => { x.className = i < dobre.length ? (dobre[i] ? "ok" : "no") : i === at && el.dataset.stav === "hra" ? "now" : ""; });
  const doObrazu = () => { const r = el.getBoundingClientRect(), h = document.querySelector("header.site")?.getBoundingClientRect().bottom ?? 0; if (r.top < 0 || r.top > innerHeight * .4) scrollBy({ top: r.top - Math.max(0, h), behavior: calm ? "auto" : "smooth" }); };

  function start() { otazky = vyber(); at = 0; dobre = []; tipy = []; obr = {}; el.dataset.stav = "hra"; $(".qz-obr").hidden = true; document.getElementById("kviz-prehlad")!.hidden = true; ukaz(); }
  function ukaz() {
    const o = otazky[at], A = $("[data-ans]"); caka = true; body(); delete el.dataset.odp; sala?.(Array(150).fill(DARK), 0);
    $("[data-pos]").textContent = `Otázka ${at + 1} z ${otazky.length}`; $("[data-tema]").textContent = o.tema; $("[data-q]").textContent = o.q.replace(/(^| )([vszkouai]|vo|zo) /gi, "$1$2\u00a0");
    const K = $("[data-karta]"), I = K.querySelector("img")!; K.hidden = !o.foto && !o.text && !o.meno; K.classList.toggle("sama", !!o.foto && !o.meno); I.hidden = !o.foto; if (o.foto) I.src = o.foto; else I.removeAttribute("src");
    for (const [s, t] of [["meno", o.meno], ["text", o.text], ["pod", o.pod]]) { const e = $(`[data-${s}]`); e.textContent = t ?? ""; e.hidden = !t; }
    $("[data-fb]").hidden = true; $("[data-leg]").hidden = true; const d = $("[data-a=dalej]"); d.hidden = true; d.textContent = at < otazky.length - 1 ? "Ďalšia otázka" : "Výsledok";
    A.replaceChildren(); A.classList.toggle("dve", o.a?.length === 2);
    if (o.a) o.a.forEach((t, i) => { const b = document.createElement("button"); b.type = "button"; b.textContent = t; b.addEventListener("click", () => abc(i)); A.append(b); });
    else {
      const z = o.odhad!, s = Math.round((z.min + z.max) / 2); A.innerHTML = `<div class="rng"><output>${nf(s)}</output><div><input type="range" min="${z.min}" max="${z.max}" value="${s}" aria-label="Váš odhad"><i hidden></i></div><p>Za správny berieme odhad s odchýlkou najviac ${z.tol}.</p><button type="button" class="go">Potvrdiť odhad</button></div>`;
      const inp = A.querySelector("input")!; inp.addEventListener("input", () => { A.querySelector("output")!.textContent = nf(+inp.value); }); A.querySelector("button")!.addEventListener("click", () => odhad(+inp.value));
    }
    if (!calm) { const h = $(".qz-hra"); h.classList.remove("in"); void h.offsetWidth; h.classList.add("in"); }
    $("[data-q]").focus({ preventScroll: true }); doObrazu();
  }
  function po(ok: boolean, tip: string, verdikt: string) {
    const o = otazky[at]; caka = false; dobre.push(ok); tipy.push(tip); el.dataset.odp = ok ? "ok" : "no"; body();
    if (at === 0) { zapocitaj("start"); if (vyzva !== null && !hier) zapocitaj("vyzva"); }
    // every sentence is its own node, so the interface translation can find it
    const fb = $("[data-fb]"), b = document.createElement("b"), a = document.createElement("a"); b.textContent = verdikt; a.href = o.src[1]; a.textContent = o.src[0]; a.target = "_blank"; a.rel = "noopener";
    fb.replaceChildren(b, ...o.f.flatMap((t) => { const s = document.createElement("span"); s.textContent = t; return [" ", s]; }), " ", a); fb.hidden = false;
    const hlasy = !!o.s && /[ZP?]/.test(o.s); $("[data-leg]").hidden = !hlasy; if (hlasy) el.querySelectorAll<HTMLElement>("[data-leg] [data-c]").forEach((x) => { x.hidden = !o.s!.includes(x.dataset.c!); });
    sala?.(o.s ? [...o.s].map((c) => (hlasy ? VOTE[c] : c === "1" ? LIT : DARK)) : zlato(), o.s ? 5 : 3, o.ja ?? -1);
    const d = $("[data-a=dalej]"); d.hidden = false; d.focus({ preventScroll: true });
    setTimeout(() => { const r = d.getBoundingClientRect(), dno = innerHeight - (innerWidth < 801 ? 90 : 16); if (r.bottom > dno) scrollBy({ top: r.bottom - dno, behavior: calm ? "auto" : "smooth" }); }, 60);
  }
  function abc(i: number) {
    if (!caka) return; const o = otazky[at]; $("[data-ans]").querySelectorAll("button").forEach((b, j) => { b.disabled = true; b.className = j === o.ok ? "ok" : j === i ? "no" : "gone"; });
    po(i === o.ok, o.a![i], i === o.ok ? "Správne." : "Tentoraz nie.");
  }
  function odhad(v: number) {
    if (!caka) return; const z = otazky[at].odhad!, A = $("[data-ans]"), r = Math.abs(v - z.v), ok = r <= z.tol, i = A.querySelector("i")!; A.querySelector("input")!.disabled = true; A.querySelector("button")!.remove(); A.querySelector("p")!.remove();
    i.hidden = false; i.style.setProperty("--p", String((z.v - z.min) / (z.max - z.min))); i.dataset.t = nf(z.v);
    po(ok, nf(v), r === 0 ? "Úplne presne." : ok ? `Správne, vedľa ste len o ${r}.` : `Tentoraz nie, vedľa ste o ${r}.`);
  }
  function koniec() {
    const b = spravne(); hier++; el.dataset.stav = "koniec"; delete el.dataset.odp; body(); zapocitaj("koniec"); sala?.(zlato(), 9);
    $("[data-res]").textContent = `Rozsvietili ste ${b * KRESIEL} zo 150 kresiel`;
    $("[data-res2]").replaceChildren(...[`Správne odpovede: ${b} z ${otazky.length}`, vyzva === null ? "" : b > vyzva ? "Výzvu ste prekonali." : b === vyzva ? "Výzvu ste vyrovnali." : "Výzva zatiaľ odolala."].filter(Boolean).flatMap((t) => { const s = document.createElement("span"); s.textContent = t; return [s, " "]; }));
    $("[data-pozn]").hidden = true;
    const P = document.getElementById("kviz-prehlad")!; P.hidden = false; P.querySelector("ol")!.replaceChildren(...otazky.map((o, i) => {
      const li = document.createElement("li"), add = (tag: string, t: string, cls = "") => { const e = document.createElement(tag); e.textContent = t; e.className = cls; li.append(e); return e; }; li.className = dobre[i] ? "ok" : "no";
      add("b", o.q); if (o.meno || o.text) add("span", [o.meno, o.text].filter(Boolean).join(", "), "co"); add("span", dobre[i] ? (o.a ? o.a[o.ok!] : nf(o.odhad!.v)) : `Vaša odpoveď: ${tipy[i]}. Správne: ${o.a ? o.a[o.ok!] : nf(o.odhad!.v)}.`);
      (add("a", o.src[0]) as HTMLAnchorElement).href = o.src[1]; return li; }));
    $("[data-res]").focus({ preventScroll: true }); doObrazu(); setTimeout(ukazObr, calm ? 0 : 2300);
  }

  // ---- sharing: the picture is drawn here, nothing is uploaded
  function karta(pribeh: boolean): Promise<Blob | null> {
    const W = 1080, H = pribeh ? 1920 : 1350, L = 72, c = Object.assign(document.createElement("canvas"), { width: W, height: H }), x = c.getContext("2d")!, b = spravne(), svieti = b * KRESIEL;
    const t = (s: string, px: number, y: number, v: number, w: number, f: string) => { x.font = `${w} ${v}px ${F}`; while (x.measureText(s).width > W - 2 * L && v > 20) x.font = `${w} ${--v}px ${F}`; x.fillStyle = f; x.fillText(s, px, y); return x.measureText(s).width; };
    const g = x.createRadialGradient(W * .55, H * .6, 60, W * .5, H * .55, H * .72); g.addColorStop(0, "#114063"); g.addColorStop(.5, "#08233b"); g.addColorStop(1, "#04101b"); x.fillStyle = g; x.fillRect(0, 0, W, H);
    if (pribeh) x.translate(0, 270);
    if (sala) x.drawImage(sala.snap(1080, 680), 0, 540);
    x.letterSpacing = "-1px"; t("faktická poznámka", L, 112, 40, 800, "#ffffff"); x.textAlign = "right"; t(`Kvíz ${nazov}`, W - L, 112, 32, 600, "#8fb6dc"); x.textAlign = "left";
    t("Rozsvietená sála", L, 238, 54, 700, "#c3d3e6");
    x.letterSpacing = "-12px"; x.save(); x.shadowColor = "#ffb84a99"; x.shadowBlur = 70; const w = t(String(svieti), L - 8, 480, 290, 800, "#ffd27a"); x.restore(); x.letterSpacing = "-1px";
    t("zo 150 kresiel", L + w + 24, 480, 62, 700, "#ffffff");
    const r = 17, k = 62; dobre.forEach((d, i) => { x.beginPath(); x.arc(L + r + i * k, 550, r, 0, 7); if (d) { x.fillStyle = "#ffd27a"; x.fill(); } else { x.strokeStyle = "#4b6f92"; x.lineWidth = 4; x.stroke(); } });
    t(b === N ? "Kto to zopakuje?" : "Kto rozsvieti viac?", L, 1232, 76, 800, "#ffffff"); t("faktickapoznamka.sk/kviz", L, 1294, 38, 700, "#ffd27a");
    return new Promise((ok) => (pribeh ? c.toBlob(ok, "image/jpeg", .93) : c.toBlob(ok, "image/png")));
  }
  const obrazok = (pribeh = false) => (obr[pribeh ? "p" : "k"] ??= karta(pribeh));
  async function ukazObr() {
    const h = dobre, b = await obrazok(); if (!b || h !== dobre || el.dataset.stav !== "koniec") return;
    const i = $<HTMLImageElement>(".qz-obr"), r = new FileReader(); r.onload = () => { i.src = String(r.result); i.alt = `Rozsvietili ste ${spravne() * KRESIEL} zo 150 kresiel`; i.hidden = false; }; r.readAsDataURL(b); if (mobil) obrazok(true);
  }
  const odkaz = () => `${location.origin}/kviz/vyzva/${spravne()}/`, text = () => `Rozsvietená sála: ${spravne() * KRESIEL} zo 150 kresiel. Kto rozsvieti viac?`;
  const pozn = (s: string) => { const e = $("[data-pozn]"); e.textContent = s; e.hidden = !s; };
  const uloz = (b: Blob, meno: string) => { const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = meno; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
  const kopiruj = (s: string) => navigator.clipboard?.writeText(s).then(() => true, () => false) ?? Promise.resolve(false);
  async function zdielaj(kam: string) {
    try {
      if (kam === "facebook") { window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(odkaz())}`, "_blank", "noopener,width=640,height=720"); zapocitaj("facebook"); return; }
      if (kam === "obrazok") { const b = await obrazok(); if (b) { uloz(b, "rozsvietena-sala.png"); zapocitaj("zdielanie"); } return; }
      if (kam === "instagram") { // Instagram has no share link for the web: the phone's share sheet, or a download on a computer
        const k = kopiruj(odkaz()), b = await obrazok(mobil); if (!b) return; const f = new File([b], mobil ? "kviz.jpg" : "kviz.png", { type: b.type });
        if (mobil && navigator.canShare?.({ files: [f] })) { await navigator.share({ files: [f] }); if (await k) pozn("Odkaz na kvíz máte skopírovaný. Do príbehu ho pridáte nálepkou Odkaz."); }
        else { uloz(b, f.name); pozn("Obrázok je stiahnutý. Na Instagrame zvoľte Vytvoriť a vyberte ho."); }
        zapocitaj("instagram"); return;
      }
      if (mobil && navigator.share) await navigator.share({ text: text(), url: odkaz() }); else if (await kopiruj(`${text()} ${odkaz()}`)) pozn("Výsledok s odkazom je skopírovaný, vložte ho do správy.");
      zapocitaj("zdielanie");
    } catch { /* sharing cancelled */ }
  }
  el.addEventListener("click", (e) => { const a = (e.target as Element).closest<HTMLElement>("[data-a]")?.dataset.a; if (!a) return; if (a === "start") start(); else if (a === "dalej") { if (!caka) { if (++at < otazky.length) ukaz(); else koniec(); } } else zdielaj(a); });
  import("./sala3d").then((m) => { sala = m.startSala(el, el.querySelector("canvas")!, false, true); el.classList.add("ready"); if (el.dataset.stav === "uvod") sala(Array(150).fill(GOLD), 9); }).catch(() => {});
}
