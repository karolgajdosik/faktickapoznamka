// Home page hero in the style of WWF Blue Corridors (Webby 2026, Best Data Visualization):
// every MP is one thin corridor of light from the town they live in to the National Council in Bratislava.
//  idle  – corridors in club colours, light flowing towards Bratislava
//  vote  – every few seconds one recent close vote is replayed: corridors turn za/proti/zdržal colours,
//          one comet per MP lands in Bratislava at the same moment, the result counts up, then back to idle.
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";

type HeroVote = { id: string; t: string; s: number | null; h: string; x: string; p: number; n: [number, number, number]; c: string };
type HeroData = { regions: { n: string; r: number[][][] }[]; clubs: string[]; mps: [string, number, number, number, string, string, string][]; votes: HeroVote[] };

const BA: [number, number] = [17.1077, 48.1435];
const K = 3.2;
const P = (lo: number, la: number) => new THREE.Vector3((lo - 19.6) * K * Math.cos(48.7 * Math.PI / 180), 0, -(la - 48.65) * K);
export const HERO_CLUB = ["#4c9bff", "#ff8a3d", "#19c7a2", "#f0b429", "#ff5fa2", "#a48bff", "#3ad15a"];
const NEZ_COL = "#9fb0c8";
const VOTE: Record<string, string> = { Z: "#35f0a8", P: "#ff5a6e", "?": "#ffd04d" };
const VLBL: Record<string, string> = { Z: "za", P: "proti", "?": "zdržal sa", N: "nehlasoval", "0": "neprítomný" };
const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const IDLE = 6500, FADE = 700, FLY = 2600, HOLD = 3400;          // ms; one vote phase = FADE + FLY + count-up + HOLD + FADE
const VOTE_LEN = FADE + FLY + 600 + HOLD + FADE;
const fmtDay = (t: string) => { const [y, m, d] = t.slice(0, 10).split("-").map(Number); return `${d}. ${m}. ${y}`; };

export async function startHero(root: HTMLElement) {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [data, borders, rivers] = await Promise.all([
    fetch("/domov/koridory.json").then((r) => r.json() as Promise<HeroData>),
    fetch("/globe/borders.json").then((r) => r.json() as Promise<number[][]>),
    fetch("/globe/rivers-sk.json").then((r) => r.json() as Promise<{ n: string; p: number[] }[]>),
  ]);
  const canvas = root.querySelector("canvas")!;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene(); scene.background = new THREE.Color("#04101b");
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 400);

  // ---- map: Slovakia, neighbours' borders, regions, rivers ----
  const land = new THREE.MeshBasicMaterial({ color: "#0b1d2e" });
  for (const reg of data.regions) for (const ring of reg.r) {
    const sh = new THREE.Shape(ring.map(([lo, la]) => { const p = P(lo, la); return new THREE.Vector2(p.x, -p.z); }));
    const m = new THREE.Mesh(new THREE.ShapeGeometry(sh), land); m.rotation.x = -Math.PI / 2; scene.add(m);
  }
  const seg = (rings: number[][], y: number) => { const a: number[] = []; for (const r of rings) for (let i = 0; i + 3 < r.length; i += 2) { const p = P(r[i], r[i + 1]), q = P(r[i + 2], r[i + 3]); a.push(p.x, y, p.z, q.x, y, q.z); } return new THREE.Float32BufferAttribute(a, 3); };
  scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", seg(borders, 0.001)), new THREE.LineBasicMaterial({ color: "#1d3a57", transparent: true, opacity: 0.7 })));
  scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", seg(data.regions.flatMap((r) => r.r.map((x) => x.flat())), 0.002)), new THREE.LineBasicMaterial({ color: "#22476b", transparent: true, opacity: 0.8 })));
  const rp: number[] = [], ru: number[] = [], rs: number[] = [];
  rivers.forEach((r, k) => { const pts: THREE.Vector3[] = []; for (let i = 0; i < r.p.length; i += 2) pts.push(P(r.p[i], r.p[i + 1]).setY(0.003));
    let L = 0; const acc = [0]; for (let i = 1; i < pts.length; i++) { L += pts[i].distanceTo(pts[i - 1]); acc.push(L); }
    for (let i = 0; i + 1 < pts.length; i++) for (const j of [i, i + 1]) { rp.push(pts[j].x, pts[j].y, pts[j].z); ru.push(acc[j] / 2.2); rs.push(k * 0.37); } });
  const rg = new THREE.BufferGeometry(); rg.setAttribute("position", new THREE.Float32BufferAttribute(rp, 3)); rg.setAttribute("u", new THREE.Float32BufferAttribute(ru, 1)); rg.setAttribute("seed", new THREE.Float32BufferAttribute(rs, 1));
  const riverMat = new THREE.ShaderMaterial({ uniforms: { time: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: `attribute float u; attribute float seed; varying float vU; varying float vS; void main(){ vU = u; vS = seed; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `uniform float time; varying float vU; varying float vS; void main(){ float c = pow(smoothstep(.4, 1., fract(vU - time * .07 + vS)), 2.) * .18; gl_FragColor = vec4(vec3(.184,.561,.847) * (.6 + c * 1.2), .13 + c * 1.1); }` });
  scene.add(new THREE.LineSegments(rg, riverMat));

  // ---- corridors: one curve per MP, two colour sets (club / vote) blended by a uniform ----
  const N = data.mps.length, SEG = 40, ba = P(BA[0], BA[1]);
  const townPos = data.mps.map((m) => P(m[2], m[3]));
  const cp = new Float32Array(N * SEG * 2 * 3), cu = new Float32Array(N * SEG * 2), sA = new Float32Array(N * SEG * 2), sB = new Float32Array(N * SEG * 2);
  const cClub = new Float32Array(N * SEG * 2 * 3), cVote = new Float32Array(N * SEG * 2 * 3), onV = new Float32Array(N * SEG * 2), hlA = new Float32Array(N * SEG * 2);
  const samples: THREE.Vector3[][] = [];   // a few points per corridor, for picking with the pointer
  data.mps.forEach((m, i) => {
    const a = townPos[i].clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.06, 0, (Math.random() - 0.5) * 0.06));
    const d = a.distanceTo(ba); const mid = a.clone().lerp(ba, 0.5);
    const perp = new THREE.Vector3(-(ba.z - a.z), 0, ba.x - a.x).normalize().multiplyScalar(d * (0.12 + Math.random() * 0.14) * (i % 2 ? 1 : -1));
    const pts = new THREE.QuadraticBezierCurve3(a, mid.add(perp).setY(d * 0.16), ba.clone()).getPoints(SEG);
    samples.push(pts.filter((_, j) => j % 4 === 0));
    const col = new THREE.Color(m[1] < 0 ? NEZ_COL : HERO_CLUB[m[1] % 7]); const seedA = Math.random();
    for (let k = 0; k < SEG; k++) for (let j = 0; j < 2; j++) { const o = (i * SEG + k) * 2 + j, q = pts[k + j];
      cp.set([q.x, q.y, q.z], o * 3); cu[o] = (k + j) / SEG; sA[o] = seedA; cClub.set([col.r, col.g, col.b], o * 3); }
  });
  const corGeo = new THREE.BufferGeometry();
  corGeo.setAttribute("position", new THREE.BufferAttribute(cp, 3)); corGeo.setAttribute("u", new THREE.BufferAttribute(cu, 1));
  corGeo.setAttribute("seedA", new THREE.BufferAttribute(sA, 1)); corGeo.setAttribute("seedB", new THREE.BufferAttribute(sB, 1));
  corGeo.setAttribute("cClub", new THREE.BufferAttribute(cClub, 3)); corGeo.setAttribute("cVote", new THREE.BufferAttribute(cVote, 3)); corGeo.setAttribute("onV", new THREE.BufferAttribute(onV, 1)); corGeo.setAttribute("hl", new THREE.BufferAttribute(hlA, 1));
  const corMat = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, mixV: { value: 0 }, vt: { value: -1 }, lit: { value: 0 }, focus: { value: 0 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: `attribute float u; attribute float seedA; attribute float seedB; attribute vec3 cClub; attribute vec3 cVote; attribute float onV; attribute float hl; varying float vH;
      varying float vU; varying float vA; varying float vB; varying vec3 vC1; varying vec3 vC2; varying float vOn;
      void main(){ vU = u; vA = seedA; vB = seedB; vC1 = cClub; vC2 = cVote; vOn = onV; vH = hl; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `uniform float time, mixV, vt, lit, focus; varying float vH; varying float vU; varying float vA; varying float vB; varying vec3 vC1; varying vec3 vC2; varying float vOn;
      void main(){
        float x = fract(vU - time * .12 + vA); float c1 = pow(smoothstep(.84, 1., x), 2.) * .75;
        float a1 = (.07 + c1 * 1.1) * (.25 + .75 * smoothstep(1., .7, vU));
        float d = vt * 1.1 - vB * .12 - vU; float c2 = (d >= 0. && d < .35) ? pow(1. - d / .35, 2.) : 0.;
        float a2 = (.05 + lit * .22 + c2 * 1.8) * vOn;
        float a = mix(a1, a2, mixV) * mix(1., vH > .5 ? 2.4 : .1, focus); if (a < .003) discard;
        vec3 col = mix(vC1 * (.6 + c1 * 1.2), vC2 * (.7 + c2 * 2.), mixV);
        gl_FragColor = vec4(col, a); }`,
  });
  scene.add(new THREE.LineSegments(corGeo, corMat));

  // town lights + Bratislava ring
  const byTown = new Map<string, number[]>(); data.mps.forEach((m, i) => (byTown.get(m[4]) ?? byTown.set(m[4], []).get(m[4])!).push(i));
  const tp: number[] = [], tc: number[] = [], ts: number[] = []; const tcol = new THREE.Color("#dff1ff");
  for (const ids of byTown.values()) { const p = townPos[ids[0]]; tp.push(p.x, 0.01, p.z); tc.push(tcol.r, tcol.g, tcol.b); ts.push(0.5 + Math.sqrt(ids.length) * 0.35); }
  const tg = new THREE.BufferGeometry(); tg.setAttribute("position", new THREE.Float32BufferAttribute(tp, 3)); tg.setAttribute("color", new THREE.Float32BufferAttribute(tc, 3)); tg.setAttribute("size", new THREE.Float32BufferAttribute(ts, 1));
  const glow = new THREE.ShaderMaterial({ uniforms: { px: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true, toneMapped: false,
    vertexShader: `attribute float size; uniform float px; varying vec3 vC; void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position,1.); gl_PointSize = size * px * 120.0 / -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vC; void main(){ float r = length(gl_PointCoord - .5); float a = smoothstep(.5, 0., r); gl_FragColor = vec4(vC * (a * a * 1.2 + smoothstep(.14, .08, r) * 1.4), a); }` });
  scene.add(new THREE.Points(tg, glow));
  const ringMat = new THREE.MeshBasicMaterial({ color: "#e8f4ff", toneMapped: false, transparent: true, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.09, 0.12, 48), ringMat); ring.rotation.x = -Math.PI / 2; ring.position.copy(ba).setY(0.01); scene.add(ring);

  // ---- overlay: city labels, HUD, tooltip ----
  const CITIES: [string, number, number][] = [["Národná rada SR", 17.1077, 48.1435], ["Košice", 21.258, 48.716], ["Žilina", 18.739, 49.223], ["Banská Bystrica", 19.146, 48.736], ["Prešov", 21.239, 49.0], ["Nitra", 18.087, 48.309]];
  const cl = root.querySelector<HTMLElement>("[data-cities]")!;
  cl.innerHTML = CITIES.map((c, i) => `<span${i ? "" : ' class="ba"'}>${c[0]}</span>`).join("");
  const cityEls = [...cl.children] as HTMLElement[];
  const hud = root.querySelector<HTMLElement>("[data-hud]")!;
  const el = { day: hud.querySelector<HTMLElement>("[data-day]")!, title: hud.querySelector<HTMLAnchorElement>("[data-h]")!, ctx: hud.querySelector<HTMLElement>("[data-x]")!, nums: [...hud.querySelectorAll<HTMLElement>("[data-n]")], res: hud.querySelector<HTMLElement>("[data-res]")!, bars: [...hud.querySelectorAll<HTMLElement>("[data-b]")] };
  // when each MP's comet reaches Bratislava (fly units), per vote code – the score counts up as they land
  let arrivals: { code: number; at: number }[] = [], perCode = [0, 0, 0], lastAt = 1;
  const tip = root.querySelector<HTMLElement>("[data-tip]")!;
  const legend = root.querySelector<HTMLElement>("[data-legend]")!;
  const used = [...new Set(data.mps.map((m) => m[1]))].sort((a, b) => (a < 0 ? 99 : a) - (b < 0 ? 99 : b));
  legend.innerHTML = used.map((c) => `<button type="button" data-club="${c}" aria-pressed="false"><i style="color:${c < 0 ? NEZ_COL : HERO_CLUB[c % 7]}"></i>${esc(c < 0 ? "nezaradení" : data.clubs[c])}</button>`).join("");
  const pop = root.querySelector<HTMLElement>("[data-pop]")!;
  const pauseBtn = root.querySelector<HTMLButtonElement>("[data-pause]")!;

  const setVote = (v: HeroVote) => {
    arrivals = []; perCode = [0, 0, 0];
    for (let i = 0; i < N; i++) { const code = v.c[i]; const col = new THREE.Color(VOTE[code] ?? "#000000"); const on = VOTE[code] ? 1 : 0; const sb = Math.random();
      const ci = "ZP?".indexOf(code); if (ci >= 0) { arrivals.push({ code: ci, at: (1 + 0.12 * sb) / 1.1 }); perCode[ci]++; }
      for (let o = i * SEG * 2; o < (i + 1) * SEG * 2; o++) { cVote.set([col.r, col.g, col.b], o * 3); onV[o] = on; sB[o] = sb; } }
    (["cVote", "onV", "seedB"] as const).forEach((k) => (corGeo.attributes[k].needsUpdate = true));
    arrivals.sort((a, b) => a.at - b.at); lastAt = arrivals.length ? arrivals[arrivals.length - 1].at : 1;
    el.day.replaceChildren(Object.assign(document.createElement("span"), { className: "kh-lbl", textContent: "Tesné hlasovanie · " }), `${fmtDay(v.t)}${v.s ? ` · ${v.s}. schôdza` : ""}`);
    el.title.textContent = v.h; el.ctx.textContent = v.x; el.title.href = `/hlasovania/${v.id}/`;
    el.nums.forEach((x) => (x.textContent = "0")); el.bars.forEach((b) => (b.style.width = "0")); el.res.textContent = ""; el.res.removeAttribute("data-r");
  };

  // ---- sizing: on narrow (portrait) screens pull the camera back so all of Slovakia fits ----
  let dist = 1;
  const resize = () => { const w = root.clientWidth, h = root.clientHeight; renderer.setSize(w, h, false); composer.setSize(w, h); camera.aspect = w / h;
    if (w > 900) camera.setViewOffset(w, h, -w * 0.17, root.dataset.v === "b" ? h * 0.03 : -h * 0.02, w, h); else camera.clearViewOffset();
    dist = camera.aspect > 1.3 ? 0.9 : Math.min(3.4, Math.max(1, 1.5 / camera.aspect)); camera.updateProjectionMatrix(); glow.uniforms.px.value = renderer.getPixelRatio() * (h / 900) / Math.sqrt(dist); };
  const composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.6, 0.45, 0.2)); composer.addPass(new OutputPass());
  new ResizeObserver(() => { resize(); redraw(); }).observe(root); resize();

  // ---- interaction state ----
  // priority of what is highlighted: pinned popup > hovered town/corridor > club from the legend
  let hover: { x: number; y: number } | null = null, hoverSet: number[] | null = null, hoverOne = -1;
  let clubPin: number | null = null, clubHover: number | null = null, popSet: number[] | null = null;
  let paused = false, hudHover = false, focusT = 0;
  const hlKey = { v: "" };
  const applyHighlight = () => {
    let ids: Set<number> | null = null;
    if (popSet) ids = new Set(popSet); else if (hoverSet) ids = new Set(hoverSet);
    else { const c = clubHover ?? clubPin; if (c !== null) ids = new Set(data.mps.flatMap((m, i) => (m[1] === c ? [i] : []))); }
    const key = ids ? [...ids].join(",") : "";
    focusT = ids ? 1 : 0;
    if (key === hlKey.v) return; hlKey.v = key;
    if (ids) for (let i = 0; i < N; i++) hlA.fill(ids.has(i) ? 1 : 0, i * SEG * 2, (i + 1) * SEG * 2);
    corGeo.attributes.hl.needsUpdate = true;
    legend.querySelectorAll<HTMLButtonElement>("button").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.club) === clubPin)));
    legend.classList.toggle("has-pin", clubPin !== null);
  };
  const v3 = new THREE.Vector3();
  const scr = (p: THREE.Vector3) => { v3.copy(p).project(camera); return [(v3.x * 0.5 + 0.5) * root.clientWidth, (0.5 - v3.y * 0.5) * root.clientHeight]; };
  // what is under the pointer: a town (its MPs) or a single corridor
  const pick = (mx: number, my: number, r: number): { town: string | null; mp: number } => {
    let best = -1, bd = r;
    townPos.forEach((p, i) => { const [x, y] = scr(p); const d = Math.hypot(x - mx, y - my); if (d < bd) { bd = d; best = i; } });
    if (best >= 0) return { town: data.mps[best][4], mp: -1 };
    let bm = -1; bd = r * 0.6;
    samples.forEach((pts, i) => { let [px, py] = scr(pts[0]); for (let j = 1; j < pts.length; j++) { const [qx, qy] = scr(pts[j]);
      const dx = qx - px, dy = qy - py, L = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((mx - px) * dx + (my - py) * dy) / L));
      const d = Math.hypot(px + dx * t - mx, py + dy * t - my); if (d < bd) { bd = d; bm = i; } px = qx; py = qy; } });
    return { town: null, mp: bm };
  };
  const townIds = (town: string) => data.mps.flatMap((m, i) => (m[4] === town ? [i] : []));
  const voteOf = (i: number) => (inVote && k >= 0 ? votes[k].c[i] : "");
  const mpLine = (i: number) => { const m = data.mps[i], c = voteOf(i);
    return `${esc(m[0])} · ${esc(m[1] < 0 ? "nezaradený" : data.clubs[m[1]])}${c ? ` · <em style="color:${VOTE[c] ?? "#9fb0c8"}">${VLBL[c]}</em>` : ""}`; };

  const showTip = () => {
    if (!hover || popSet || (!hoverSet && hoverOne < 0)) { tip.hidden = true; return; }
    const ids = hoverOne >= 0 ? [hoverOne] : hoverSet!;
    tip.innerHTML = `<b>${esc(data.mps[ids[0]][4])}</b>` + ids.map((i) => `<span>${mpLine(i)}</span>`).join("") + `<small>Kliknutím zobrazíte poslancov</small>`;
    tip.hidden = false; tip.style.transform = `translate(${Math.min(hover.x + 14, root.clientWidth - 270)}px, ${hover.y - 20}px)`;
  };
  const openPop = (town: string, first: number, x: number, y: number) => {
    const ids = townIds(town); if (first >= 0) ids.sort((a, b) => (a === first ? -1 : b === first ? 1 : 0));
    popSet = ids; const m0 = data.mps[ids[0]];
    const q = new URLSearchParams({ obec: m0[4], ...(m0[5] ? { okres: m0[5] } : {}) });
    pop.innerHTML = `<div class="kh-pop-h"><b>${esc(town)}</b><button type="button" data-close aria-label="Zavrieť">×</button></div>`
      + `<p>${ids.length === 1 ? "Poslanec, ktorý tu žije" : ids.length < 5 ? `${ids.length} poslanci, ktorí tu žijú` : `${ids.length} poslancov, ktorí tu žijú`}</p><ul>`
      + ids.map((i) => { const m = data.mps[i], c = voteOf(i); return `<li><a href="/poslanci/${encodeURIComponent(m[6])}/"><i style="color:${m[1] < 0 ? NEZ_COL : HERO_CLUB[m[1] % 7]}"></i><span><b>${esc(m[0])}</b><small>${esc(m[1] < 0 ? "nezaradený" : data.clubs[m[1]])}</small></span>${c ? `<em style="color:${VOTE[c] ?? "#9fb0c8"}">${VLBL[c]}</em>` : ""}</a></li>`; }).join("")
      + `</ul><a class="kh-pop-more" href="/moj-poslanec/?${q}">Všetci poslanci z okresu a kraja</a>`;
    pop.hidden = false; tip.hidden = true;
    const W = root.clientWidth, H = root.clientHeight;
    if (W < 640) pop.style.transform = ""; else if (x >= 0) { const pw = pop.offsetWidth, ph = pop.offsetHeight;
      pop.style.transform = `translate(${Math.max(12, Math.min(x + 16, W - pw - 12))}px, ${Math.max(12, Math.min(y - ph / 2, H - ph - 12))}px)`; }
    pop.dataset.mobile = String(W < 640);
    applyHighlight(); redraw();
  };
  const closePop = () => { if (!popSet) return; popSet = null; pop.hidden = true; applyHighlight(); redraw(); };
  pop.addEventListener("click", (e) => { if ((e.target as HTMLElement).closest("[data-close]")) closePop(); });
  addEventListener("keydown", (e) => { if (e.key === "Escape") closePop(); });

  const canvasEl = canvas;
  canvasEl.style.cursor = "default";
  root.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse" || (e.target as HTMLElement).closest(".kh-hud, .kh-pop")) { if (hover) { hover = null; hoverSet = null; hoverOne = -1; applyHighlight(); showTip(); redraw(); } return; }
    const r = root.getBoundingClientRect(); hover = { x: e.clientX - r.left, y: e.clientY - r.top };
    const p = pick(hover.x, hover.y, 14);
    hoverSet = p.town ? townIds(p.town) : null; hoverOne = p.mp;
    if (hoverOne >= 0) hoverSet = [hoverOne];
    canvasEl.style.cursor = p.town || p.mp >= 0 ? "pointer" : "default";
    applyHighlight(); showTip(); redraw();
  });
  root.addEventListener("pointerleave", () => { hover = null; hoverSet = null; hoverOne = -1; tip.hidden = true; applyHighlight(); redraw(); });
  canvasEl.addEventListener("click", (e) => {
    const r = root.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    const touch = (e as PointerEvent).pointerType === "touch" || matchMedia("(pointer: coarse)").matches;
    const p = pick(x, y, touch ? 24 : 14);
    if (p.town) openPop(p.town, -1, x, y); else if (p.mp >= 0) openPop(data.mps[p.mp][4], p.mp, x, y); else closePop();
  });

  // legend: hover previews a club, click pins it (click again to release)
  legend.addEventListener("pointerover", (e) => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button"); if (b && (e as PointerEvent).pointerType === "mouse") { clubHover = Number(b.dataset.club); applyHighlight(); redraw(); } });
  legend.addEventListener("pointerleave", () => { clubHover = null; applyHighlight(); redraw(); });
  legend.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button"); if (!b) return; const c = Number(b.dataset.club); clubPin = clubPin === c ? null : c; clubHover = null; applyHighlight(); redraw(); });
  hud.addEventListener("pointerenter", () => (hudHover = true)); hud.addEventListener("pointerleave", () => (hudHover = false));
  hud.addEventListener("focusin", () => (hudHover = true)); hud.addEventListener("focusout", () => (hudHover = false));

  // ---- timeline: idle → vote → idle … (its own clock, so it can be held) ----
  const votes = data.votes; let k = -1, inVote = false, clock = 0, phaseAt = -IDLE + 2500, last = performance.now();
  const ease = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
  const startVote = (dir: number) => { if (!votes.length) return; k = (k + dir + votes.length) % votes.length; inVote = true; phaseAt = reduce ? clock - (FADE + FLY + 700) : clock; setVote(votes[k]); hud.dataset.state = "vote"; if (popSet) { const t = data.mps[popSet[0]][4]; openPop(t, popSet[0], -1, -1); } redraw(); };
  root.querySelectorAll<HTMLButtonElement>("[data-next]").forEach((b) => b.addEventListener("click", () => startVote(1)));
  root.querySelector<HTMLButtonElement>("[data-prev]")!.addEventListener("click", () => startVote(-1));
  const setPaused = (p: boolean) => { paused = p; pauseBtn.setAttribute("aria-pressed", String(p)); pauseBtn.setAttribute("aria-label", p ? "Pokračovať v prehrávaní" : "Pozastaviť prehrávanie"); pauseBtn.dataset.p = String(p); };
  pauseBtn.addEventListener("click", () => setPaused(!paused));
  if (reduce) setPaused(true);
  const t0 = performance.now();
  const frame = (now: number) => {
    const dt = Math.min(100, now - last); last = now;
    const tt = reduce ? 4 : (now - t0) / 1000;
    riverMat.uniforms.time.value = tt; corMat.uniforms.time.value = tt;
    // hold the cycle while the reader is busy (paused, popup, pointer on the HUD), but never freeze comets mid-flight
    const f0 = clock - phaseAt, flying = inVote && f0 < FADE + FLY * 1.4;   // until the count-up has finished
    if (!(paused || popSet || hudHover) || flying) clock += dt;
    if (votes.length && !paused) {
      const e = clock - phaseAt;
      if (!inVote && e > IDLE) startVote(1);
      else if (inVote && e > VOTE_LEN) { inVote = false; phaseAt = clock; hud.dataset.state = "idle"; }
    }
    if (inVote && paused && clock - phaseAt > VOTE_LEN - FADE - 1) clock = phaseAt + VOTE_LEN - FADE - 1;   // a paused vote stays on screen
    const f = clock - phaseAt;
    if (inVote) {
      corMat.uniforms.mixV.value = f < FADE ? f / FADE : f > VOTE_LEN - FADE ? (VOTE_LEN - f) / FADE : 1;
      const fly = (f - FADE) / FLY; corMat.uniforms.vt.value = fly;
      corMat.uniforms.lit.value = Math.max(0, Math.min(1, (fly - 1) * 2));
      // score: official totals, scaled by the share of that code's comets that have landed so far
      const v = votes[k], got = [0, 0, 0]; for (const a of arrivals) { if (a.at > fly) break; got[a.code]++; }
      const shown = v.n.map((n, i) => (fly > lastAt ? n : perCode[i] ? Math.round(n * got[i] / perCode[i]) : 0));
      el.nums.forEach((x, i) => (x.textContent = String(shown[i])));
      el.bars.forEach((b, i) => (b.style.width = `${(shown[i] / 150) * 100}%`));
      if (fly > lastAt + 0.08 && !el.res.textContent && v.p >= 0) { el.res.textContent = v.p ? "Schválené" : "Neschválené"; el.res.dataset.r = String(v.p); }
      ringMat.opacity = 0.7 + 0.3 * Math.max(0, 1 - Math.abs(fly - 1.05) * 4);
      ring.scale.setScalar(1 + Math.max(0, 1 - Math.abs(fly - 1.05) * 3) * 0.8);
    } else { corMat.uniforms.mixV.value = 0; ring.scale.setScalar(1); ringMat.opacity = 1; }
    const fu = corMat.uniforms.focus; fu.value = reduce ? focusT : fu.value + (focusT - fu.value) * Math.min(1, dt / 120);
    const a = reduce ? 0 : Math.sin(tt * 0.05) * 0.12;
    const W = root.clientWidth, H = root.clientHeight, cx = W > 900 ? 0.4 : 1.1;   // narrow screens: centre on Slovakia itself
    camera.position.set((Math.sin(a) * 4 + 0.3) * dist + cx - 0.4, 14.5 * dist, 12.5 * dist); camera.lookAt(cx, 0, -0.2);
    CITIES.forEach((c, i) => { const [x, y] = scr(P(c[1], c[2])); cityEls[i].style.transform = `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px)`; });
    void H;
    composer.render();
  };

  // render only while visible; with reduced motion only when something changes
  let visible = true, raf = 0;
  function redraw() { if (reduce) requestAnimationFrame((n) => frame(n)); }
  const loop = (now: number) => { frame(now); raf = visible && !document.hidden ? requestAnimationFrame(loop) : 0; };
  const kick = () => { if (!reduce && !raf && visible && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(loop); } };
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; kick(); }).observe(root);
  document.addEventListener("visibilitychange", kick);
  if (reduce) frame(performance.now()); else kick();
  root.classList.add("ready");
}
