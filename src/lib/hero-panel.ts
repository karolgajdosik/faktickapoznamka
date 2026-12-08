// "Kto vás zastupuje" – the panel in the home page hero. Slovakia elects all MPs nationwide, so "your" MPs are the ones
// who live near you: type a town (or use your location) and the map lights up the MPs of your region.
type Hero = {
  mps: [string, number, number, number, string, string, string, string][];   // name, club, lon, lat, obec, okres, id, kraj
  clubs: string[]; clubColor: (c: number) => string;
  select(ids: number[] | null, at: [number, number] | null): void;
};
type Obec = { n: string; okres: string; kraj: string; lon: number; lat: number; f: string };

const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const loc = (kraj: string) => kraj.replace(/[ýy]$/, "om");                     // Žilinský → Žilinskom (kraji)
const km = (a: [number, number], b: [number, number]) => { const r = Math.PI / 180, dLa = (b[1] - a[1]) * r, dLo = (b[0] - a[0]) * r;
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dLo / 2) ** 2; return 12742 * Math.asin(Math.sqrt(h)); };
const plural = (n: number) => (n === 1 ? "poslanec" : n >= 2 && n <= 4 ? "poslanci" : "poslancov");
const lives = (n: number) => (n >= 2 && n <= 4 ? "žijú" : "žije");

export function initPanel(root: HTMLElement, hero: Hero) {
  const q = root.querySelector<HTMLInputElement>("#kh-q")!, list = root.querySelector<HTMLUListElement>("#kh-list")!;
  const out = root.querySelector<HTMLElement>("[data-out]")!, geo = root.querySelector<HTMLButtonElement>("[data-geo]")!;
  const intro = out.innerHTML;

  // idle line: where MPs live, by region
  const byKraj = new Map<string, number>(); for (const m of hero.mps) if (m[7]) byKraj.set(m[7], (byKraj.get(m[7]) ?? 0) + 1);
  const ranked = [...byKraj].sort((a, b) => b[1] - a[1]);
  const fact = root.querySelector<HTMLElement>("[data-fact]");
  if (fact && ranked.length > 1) { const [hi, lo] = [ranked[0], ranked[ranked.length - 1]];
    fact.textContent = `Najviac poslancov žije v ${loc(hi[0])} kraji (${hi[1]}), najmenej v ${loc(lo[0])} (${lo[1]}).`; }

  let obce: Obec[] | null = null, loading: Promise<Obec[]> | null = null, hits: Obec[] = [], act = -1;
  const load = () => (loading ??= fetch("/domov/obce.json").then((r) => r.json() as Promise<[string, string, string, number, number][]>)
    .then((rows) => (obce = rows.map(([n, okres, kraj, lon, lat]) => ({ n, okres, kraj, lon, lat, f: fold(n) })))));
  q.addEventListener("focus", () => void load(), { once: true });

  const renderList = (none = true) => {
    list.innerHTML = hits.map((o, i) => `<li role="option" id="kh-o-${i}" aria-selected="${i === act}" data-i="${i}">${esc(o.n)}<small>okres ${esc(o.okres)}</small></li>`).join("")
      || (none && q.value.trim().length > 1 ? `<li class="kh-none">Obec sme nenašli</li>` : "");
    list.hidden = !list.innerHTML; q.setAttribute("aria-expanded", String(!list.hidden));
    if (act >= 0) q.setAttribute("aria-activedescendant", `kh-o-${act}`); else q.removeAttribute("aria-activedescendant");
  };
  q.addEventListener("input", async () => {
    const t = fold(q.value.trim()); if (t.length < 2) { hits = []; act = -1; renderList(); return; }
    const all = obce ?? await load();
    const pre = all.filter((o) => o.f.startsWith(t)), mid = all.filter((o) => !o.f.startsWith(t) && o.f.includes(t));
    hits = [...pre.sort((a, b) => a.n.length - b.n.length || a.n.localeCompare(b.n, "sk")), ...mid].slice(0, 7); act = hits.length ? 0 : -1; renderList();
  });
  q.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { if (!hits.length) return; e.preventDefault(); act = (act + (e.key === "ArrowDown" ? 1 : -1) + hits.length) % hits.length; renderList(); }
    else if (e.key === "Enter") { e.preventDefault(); if (hits[act]) choose(hits[act]); }
    else if (e.key === "Escape") { hits = []; renderList(); }
  });
  list.addEventListener("pointerdown", (e) => { const li = (e.target as HTMLElement).closest<HTMLElement>("[data-i]"); if (li) { e.preventDefault(); choose(hits[Number(li.dataset.i)]); } });
  q.addEventListener("blur", () => setTimeout(() => { hits = []; renderList(false); }, 120));

  const clear = () => { out.innerHTML = intro; if (fact && out.querySelector("[data-fact]")) out.querySelector<HTMLElement>("[data-fact]")!.textContent = fact.textContent; hero.select(null, null); q.value = ""; root.dataset.found = ""; };
  out.addEventListener("click", (e) => { if ((e.target as HTMLElement).closest("[data-clear]")) { clear(); q.focus(); } });

  function choose(o: Obec) {
    hits = []; q.value = o.n; renderList(false); q.blur(); root.dataset.found = "1";
    const here: [number, number] = [o.lon, o.lat];
    const idx = hero.mps.map((m, i) => ({ i, m, d: km(here, [m[2], m[3]]) }));
    const inObec = idx.filter((x) => x.m[4] === o.n && x.m[5] === o.okres), inKraj = idx.filter((x) => x.m[7] === o.kraj);
    const near = idx.slice().sort((a, b) => a.d - b.d).slice(0, 3);
    const line = inObec.length
      ? `V obci ${lives(inObec.length)} ${inObec.length} ${plural(inObec.length)}, v ${loc(o.kraj)} kraji spolu ${inKraj.length}.`
      : `V obci nežije žiadny poslanec. V ${loc(o.kraj)} kraji ich ${lives(inKraj.length)} ${inKraj.length}. Najbližšie bývajú:`;
    const qs = new URLSearchParams({ obec: o.n, okres: o.okres });
    out.innerHTML = `<div class="kh-place"><b>${esc(o.n)}</b><span>okres ${esc(o.okres)} · ${esc(o.kraj)} kraj</span><button type="button" data-clear aria-label="Zrušiť výber">×</button></div>`
      + `<p class="kh-line">${line}</p><ul class="kh-near">`
      + near.map(({ m, d }) => `<li><a href="/poslanci/${encodeURIComponent(m[6])}/"><i style="color:${hero.clubColor(m[1])}"></i><span><b>${esc(m[0])}</b><small>${esc(m[1] < 0 ? "nezaradený" : hero.clubs[m[1]])} · ${esc(m[4])}</small></span><em>${d < 1 ? "tu" : `${Math.round(d)} km`}</em></a></li>`).join("")
      + `</ul><a class="kh-more" href="/moj-poslanec/?${qs}">Všetci poslanci z kraja a ako hlasujú</a>`;
    hero.select(inKraj.map((x) => x.i), here);
  }

  // "use my location": the position stays in the browser, it only picks the nearest municipality
  if (!("geolocation" in navigator)) geo.hidden = true;
  geo.addEventListener("click", () => {
    geo.disabled = true; geo.dataset.busy = "1";
    navigator.geolocation.getCurrentPosition(async (p) => {
      const all = obce ?? await load(); const me: [number, number] = [p.coords.longitude, p.coords.latitude];
      let best = all[0], bd = Infinity; for (const o of all) { const d = km(me, [o.lon, o.lat]); if (d < bd) { bd = d; best = o; } }
      geo.disabled = false; delete geo.dataset.busy;
      if (bd > 60) { out.querySelector(".kh-line, [data-fact]")!.textContent = "Vaša poloha je mimo Slovenska. Zadajte obec ručne."; return; }
      choose(best);
    }, () => { geo.disabled = false; delete geo.dataset.busy; const f = out.querySelector(".kh-line, [data-fact]"); if (f) f.textContent = "Polohu sa nepodarilo zistiť. Zadajte obec ručne."; },
    { maximumAge: 6e5, timeout: 10000 });
  });
}
