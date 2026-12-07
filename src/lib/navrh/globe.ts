// Globe hero: a dotted Earth flies in from space to Slovakia; from the towns where MPs live, arcs of light fly to the
// parliament in Bratislava – coloured by how each MP voted – and the result lights up when they land.
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { loadTerm, fmtDay, reduceMotion } from "./data";

type Geo = { regions: { n: string; r: number[][][] }[]; mps: [string, string, number, number, number, string][]; clubs: string[] };
const R = 10, D2R = Math.PI / 180;
const BA: [number, number] = [17.1077, 48.1435];        // National Council, Bratislava
const SK: [number, number] = [19.5, 48.55];             // camera aim over Slovakia
const VOTE_COL: Record<number, string> = { 1: "#33e6a0", 2: "#ff5468", 3: "#ffc83d" };
const LBL = ["", "za", "proti", "zdržal sa", "nehlasoval", "neprítomný"];

const v3 = (lon: number, lat: number, r = R) => { const la = lat * D2R, lo = lon * D2R; return new THREE.Vector3(r * Math.cos(la) * Math.sin(lo), r * Math.sin(la), r * Math.cos(la) * Math.cos(lo)); };

export async function startGlobe(root: HTMLElement) {
  const fast = matchMedia("(max-width: 700px)").matches;
  const [{ meta, cells, S, T, occAt }, geo, borders, mask] = await Promise.all([
    loadTerm(), fetch("/navrh/geo.json").then((r) => r.json() as Promise<Geo>), fetch("/globe/borders.json").then((r) => r.json() as Promise<number[][]>), loadMask("/globe/land.png"),
  ]);
  const V = meta.votes;
  const canvas = root.querySelector("canvas")!;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
  const scene = new THREE.Scene(); scene.background = new THREE.Color("#040a18");
  const camera = new THREE.PerspectiveCamera(36, 1, 0.01, 400);

  // ---- globe body with a soft rim ----
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(R, 128, 96), new THREE.ShaderMaterial({
    uniforms: { c0: { value: new THREE.Color("#07112a") }, c1: { value: new THREE.Color("#1d3d7a") } },
    vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 c0, c1; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1. - max(dot(vN, vV), 0.), 2.6); gl_FragColor = vec4(mix(c0, c1, f), 1.); }`,
  })));
  // atmosphere
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(R * 1.16, 96, 64), new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vN; varying vec3 vV; void main(){ float i = pow(max(0., 0.72 + dot(vN, vV)), 4.0); gl_FragColor = vec4(vec3(0.32, 0.55, 1.0) * i * 1.4, i); }`,
  })));

  // ---- land dots: three densities (world, Europe, central Europe), Slovakia highlighted ----
  const skPolys = geo.regions.flatMap((r) => r.r);
  const inSK = (lo: number, la: number) => lo > 16.8 && lo < 22.6 && la > 47.7 && la < 49.65 && skPolys.some((p) => pip(p, lo, la));
  const pos: number[] = [], col: number[] = [], size: number[] = [];
  const cLand = new THREE.Color("#4f74c4"), cSK = new THREE.Color("#7fb8f0");
  const tiers = [{ s: fast ? 0.7 : 0.5, box: [-180, 180, -90, 90] }, { s: fast ? 0.26 : 0.18, box: [-12, 42, 35, 62] }, { s: fast ? 0.12 : 0.085, box: [11, 27, 45, 52] }];
  const inBox = (b: number[], lo: number, la: number) => lo >= b[0] && lo < b[1] && la >= b[2] && la < b[3];
  tiers.forEach((tr, k) => {
    for (let la = tr.box[2] + tr.s / 2; la < tr.box[3]; la += tr.s) {
      const n = Math.max(1, Math.round(((tr.box[1] - tr.box[0]) * Math.cos(la * D2R)) / tr.s));
      for (let j = 0; j < n; j++) {
        const lo0 = tr.box[0] + ((j + 0.5) * (tr.box[1] - tr.box[0])) / n;
        const lo = lo0 + (Math.random() - 0.5) * tr.s * 0.7, la1 = la + (Math.random() - 0.5) * tr.s * 0.7;   // jitter: no moiré rows
        if (k < 2 && inBox(tiers[k + 1].box, lo, la)) continue;   // finer tier covers it
        if (!land(mask, lo, la1)) continue;
        const sk = k === 2 && inSK(lo, la1);
        const p = v3(lo, la1, R * 1.0015); pos.push(p.x, p.y, p.z);
        const c = sk ? cSK : cLand; const sh = sk ? 1 : 0.55 + 0.45 * Math.random();
        col.push(c.r * sh, c.g * sh, c.b * sh); size.push(tr.s * (sk ? 0.3 : k === 0 ? 0.3 : 0.2));
      }
    }
  });
  const dg = new THREE.BufferGeometry();
  dg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); dg.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); dg.setAttribute("size", new THREE.Float32BufferAttribute(size, 1));
  const dotMat = new THREE.ShaderMaterial({ uniforms: { k: { value: 1 } }, vertexColors: true, transparent: true,
    // dots smaller than a pixel fade out instead of clamping, so the denser tiers never look brighter (241.7: degrees -> world -> pixels)
    vertexShader: `attribute float size; varying vec3 vC; varying float vA; uniform float k; void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position,1.); float ps = size * 241.7 * k / -mv.z; gl_PointSize = max(1.6, ps); vA = min(1.0, (ps / 1.6) * (ps / 1.6)); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vC; varying float vA; void main(){ vec2 d = gl_PointCoord - .5; float r = length(d); if (r > .5) discard; gl_FragColor = vec4(vC, smoothstep(.5, .3, r) * vA); }` });
  scene.add(new THREE.Points(dg, dotMat));

  // ---- borders: Europe faint, Slovakia regions and outline bright ----
  const lineGeo = (rings: number[][], r: number) => { const a: number[] = []; for (const ln of rings) for (let i = 0; i + 3 < ln.length; i += 2) { const p = v3(ln[i], ln[i + 1], r), q = v3(ln[i + 2], ln[i + 3], r); a.push(p.x, p.y, p.z, q.x, q.y, q.z); } return new THREE.Float32BufferAttribute(a, 3); };
  scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", lineGeo(borders, R * 1.002)), new THREE.LineBasicMaterial({ color: "#3b5fa8", transparent: true, opacity: 0.55 })));
  const skRings = skPolys.map((ring) => ring.flat());
  scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", lineGeo(skRings, R * 1.0025)), new THREE.LineBasicMaterial({ color: "#7fc0ff", transparent: true, opacity: 0.45 })));

  // ---- towns and the parliament ----
  const towns = new Map<string, { lo: number; la: number; mps: number[] }>();
  geo.mps.forEach((m, i) => { const k = m[5]; (towns.get(k) ?? towns.set(k, { lo: m[3], la: m[4], mps: [] }).get(k)!).mps.push(i); });
  const townList = [...towns.entries()];
  const tg = new THREE.BufferGeometry(); const tp: number[] = [], ts: number[] = [];
  for (const [, t] of townList) { const p = v3(t.lo, t.la, R * 1.003); tp.push(p.x, p.y, p.z); ts.push(0.022 + 0.008 * Math.sqrt(t.mps.length)); }
  tg.setAttribute("position", new THREE.Float32BufferAttribute(tp, 3)); tg.setAttribute("size", new THREE.Float32BufferAttribute(ts, 1));
  const townMat = new THREE.ShaderMaterial({ uniforms: { k: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float size; uniform float k; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.); gl_PointSize = size * 600.0 * k / -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `void main(){ float r = length(gl_PointCoord - .5); float a = smoothstep(.5, .0, r); gl_FragColor = vec4(vec3(.7,.86,1.) * (a * a * .7 + smoothstep(.18,.1,r) * 1.1), a); }` });
  scene.add(new THREE.Points(tg, townMat));
  const baPos = v3(BA[0], BA[1], R * 1.003);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.022, 0.027, 64), new THREE.MeshBasicMaterial({ color: "#bfe0ff", transparent: true, toneMapped: false, side: THREE.DoubleSide }));
  ring.position.copy(baPos); ring.lookAt(baPos.clone().multiplyScalar(2)); scene.add(ring);
  const burst = ring.clone(); (burst.material as THREE.MeshBasicMaterial) = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, toneMapped: false, side: THREE.DoubleSide }); scene.add(burst);

  // ---- arcs: one tube per MP, animated in the shader ----
  const N = geo.mps.length, SEG = 48, RAD = 6;
  const aPos: number[] = [], aU: number[] = [], aId: number[] = [], idx: number[] = [];
  const arcLen = new Float32Array(N);
  geo.mps.forEach((m, i) => {
    const a = v3(m[3], m[4], R), b = v3(BA[0], BA[1], R); const dist = a.distanceTo(b); arcLen[i] = dist;
    const h = 0.04 + dist * 0.38;   // taller arcs for farther towns
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s <= SEG; s++) { const t = s / SEG; const p = a.clone().lerp(b, t).normalize().multiplyScalar(R * 1.003 + Math.sin(Math.PI * t) * h); pts.push(p); }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.TubeGeometry(curve, SEG, 0.0036, RAD, false);
    const base = aPos.length / 3; const pa = tube.attributes.position, uv = tube.attributes.uv;
    for (let k = 0; k < pa.count; k++) { aPos.push(pa.getX(k), pa.getY(k), pa.getZ(k)); aU.push(uv.getX(k)); aId.push(i); }
    const ix = tube.index!; for (let k = 0; k < ix.count; k++) idx.push(base + ix.getX(k));
  });
  const ag = new THREE.BufferGeometry(); ag.setAttribute("position", new THREE.Float32BufferAttribute(aPos, 3)); ag.setAttribute("u", new THREE.Float32BufferAttribute(aU, 1)); ag.setAttribute("aid", new THREE.Float32BufferAttribute(aId, 1)); ag.setIndex(idx);
  // per-arc state in a small texture: r,g,b colour, a = launch time offset (s)
  const stateData = new Float32Array(N * 4); const stateTex = new THREE.DataTexture(stateData, N, 1, THREE.RGBAFormat, THREE.FloatType); stateTex.minFilter = stateTex.magFilter = THREE.NearestFilter; stateTex.needsUpdate = true;   // float textures cannot be filtered linearly
  const arcMat = new THREE.ShaderMaterial({ uniforms: { st: { value: stateTex }, n: { value: N }, time: { value: 0 }, dur: { value: 2.6 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: `attribute float u; attribute float aid; varying float vU; varying float vId; void main(){ vU = u; vId = aid; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `uniform sampler2D st; uniform float n, time, dur; varying float vU; varying float vId;
      void main(){ vec4 s = texture2D(st, vec2((vId + .5) / n, .5)); if (s.r + s.g + s.b < .01) discard;
        float ph = (time - s.a) / dur; float head = ph; float tail = 0.55;
        float d = head - vU; if (d < 0. || d > tail || ph < 0.) discard;
        float a = pow(1. - d / tail, 1.6); float hot = smoothstep(.06, 0., d);
        gl_FragColor = vec4(s.rgb * (1.0 + hot * 1.6), a * (0.35 + 0.65 * smoothstep(1.0, 0.82, vU))); }` });
  scene.add(new THREE.Mesh(ag, arcMat));

  // ---- post ----
  const composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.42, 0.35, 0.86); composer.addPass(bloom); composer.addPass(new OutputPass());

  // ---- votes: the closest of the last two months ----
  const cnt = (t: number, c: number) => { let k = 0; for (let s = 0; s < S; s++) if ((cells[t * S + s] & 7) === c) k++; return k; };
  const recent: number[] = []; for (let t = T - 1; t >= 0 && Date.parse(V.t[T - 1]) - Date.parse(V.t[t]) < 60 * 864e5; t--) if (cnt(t, 1) + cnt(t, 2) > 110) recent.push(t);
  const list = recent.sort((a, b) => Math.abs(cnt(a, 1) - cnt(a, 2)) - Math.abs(cnt(b, 1) - cnt(b, 2))).slice(0, 10).sort((a, b) => a - b);
  // MP id -> seat index (to read their vote)
  const seatOfMp = new Map<string, number>(); const lastT = T - 1;
  for (let s = 0; s < S; s++) { const m = occAt(s, lastT); if (m >= 0) seatOfMp.set(meta.mps[m][0], s); }
  const hud = { day: root.querySelector<HTMLElement>("[data-day]")!, title: root.querySelector<HTMLElement>("[data-h]")!, nums: [...root.querySelectorAll<HTMLElement>("[data-n]")], res: root.querySelector<HTMLElement>("[data-res]")!, prog: root.querySelector<HTMLElement>("[data-prog]")!, hud: root.querySelector<HTMLElement>("[data-hud]")! };
  const DUR = 2.6, CYCLE = reduceMotion() ? 10 : 8.5; let voteK = -1, voteAt = 0, landAt = 0, target = [0, 0, 0];
  const maxLen = Math.max(...arcLen);
  const launch = (now: number) => {
    voteK = (voteK + 1) % list.length; const t = list[voteK]; voteAt = now;
    // far towns launch first so that all arcs land in Bratislava together
    geo.mps.forEach((m, i) => { const s = seatOfMp.get(m[0]); const c = s === undefined ? 0 : cells[t * S + s] & 7; const k = VOTE_COL[c];
      const col = k ? new THREE.Color(k) : null; const off = now / 1000 + 0.15 + (1 - arcLen[i] / maxLen) * 0.9 + Math.random() * 0.25;
      stateData.set(col ? [col.r, col.g, col.b, off] : [0, 0, 0, 0], i * 4); });
    stateTex.needsUpdate = true; landAt = now + (0.15 + 0.9 + 0.25) * 1000 + DUR * 1000 * 0.8;
    hud.day.textContent = `${fmtDay(V.t[t])} · ${V.s[t]}. schôdza`; hud.title.textContent = V.h[t];
    target = [cnt(t, 1), cnt(t, 2), cnt(t, 3)]; hud.nums.forEach((e) => (e.textContent = "0")); hud.res.textContent = ""; hud.res.dataset.r = "";
    hud.prog.style.width = `${((voteK + 1) / list.length) * 100}%`; root.dataset.vote = String(V.id[t]);
  };

  // ---- labels ----
  const CITIES: [string, number, number][] = [["Bratislava", 17.1077, 48.1435], ["Košice", 21.258, 48.716], ["Žilina", 18.739, 49.223], ["Banská Bystrica", 19.146, 48.736], ["Prešov", 21.239, 49.0]];
  const labels = root.querySelector<HTMLElement>("[data-labels]")!; labels.innerHTML = CITIES.map((c, i) => `<span class="${i ? "" : "ba"}">${i ? c[0] : "Národná rada SR"}</span>`).join("");
  const lab = [...labels.children] as HTMLElement[];

  // ---- camera: from space to Slovakia ----
  const dirSK = v3(SK[0], SK[1], 1).normalize(), dirStart = v3(-25, 18, 1).normalize();
  const endEye = () => { const w = root.clientWidth, h = root.clientHeight; const narrow = w / h < 1; return { dist: narrow ? 1.9 : 1.12, tilt: 0.78 }; };
  const resize = () => { const w = root.clientWidth, h = root.clientHeight; renderer.setSize(w, h, false); composer.setSize(w, h); camera.aspect = w / h;
    if (w > 900) camera.setViewOffset(w, h, -w * 0.15, -h * 0.02, w, h); else camera.clearViewOffset(); camera.updateProjectionMatrix();
    const k = renderer.getPixelRatio() * (h / 900); dotMat.uniforms.k.value = k; townMat.uniforms.k.value = k; };
  new ResizeObserver(resize).observe(root); resize();
  const tip = root.querySelector<HTMLElement>("[data-tip]")!; let hover: PointerEvent | null = null;
  root.addEventListener("pointermove", (e) => (hover = e)); root.addEventListener("pointerleave", () => { hover = null; tip.hidden = true; });
  root.classList.add("ready");
  const t0 = performance.now(), INTRO = reduceMotion() ? 0 : 5200;
  const sm = (x: number) => x * x * x * (x * (x * 6 - 15) + 10);
  const tmp = new THREE.Vector3(), north = new THREE.Vector3(0, 1, 0);
  const loop = (now: number) => {
    const t = Math.max(0, now - t0), k = INTRO ? Math.min(1, t / INTRO) : 1, e = sm(k);
    // direction slerp + distance; at the end the camera sits south of Slovakia looking north over the curve
    const dir = dirStart.clone().lerp(dirSK, Math.min(1, e * 1.15)).normalize();
    const { dist, tilt } = endEye(); const far = 46, d = far + (R + dist - far) * e;
    const east = new THREE.Vector3().crossVectors(north, dirSK).normalize(); const south = new THREE.Vector3().crossVectors(east, dirSK).normalize();   // east x up = south
    const drift = reduceMotion() ? 0 : Math.sin(t / 9000) * 0.05;
    const eye = dir.clone().multiplyScalar(d).add(south.clone().multiplyScalar(tilt * e * (dist + 0.4)).add(east.clone().multiplyScalar(drift * e)));
    camera.position.copy(eye);
    const look = dirSK.clone().multiplyScalar(R).multiplyScalar(e).add(new THREE.Vector3().multiplyScalar(1 - e)).add(north.clone().multiplyScalar(0.25 * e));
    camera.up.copy(north); camera.lookAt(look);
    // replay votes after the intro
    if (t > INTRO + 300 && (voteK < 0 || now - voteAt > CYCLE * 1000)) launch(now);
    arcMat.uniforms.time.value = now / 1000;
    const since = now - landAt;
    if (voteK >= 0 && since > 0) { const f = Math.min(1, since / 900); hud.nums.forEach((el, i) => (el.textContent = String(Math.round(target[i] * (1 - Math.pow(1 - f, 3))))));
      if (f >= 1 && !hud.res.textContent) { const p = V.p[list[voteK]]; hud.res.textContent = p === 1 ? "Schválené" : p === 0 ? "Neschválené" : ""; hud.res.dataset.r = String(p); }
      const bf = Math.min(1, since / 1300); burst.scale.setScalar(1 + bf * 3.2); (burst.material as THREE.MeshBasicMaterial).opacity = (1 - bf) * 0.75;
      (burst.material as THREE.MeshBasicMaterial).color.set(target[0] > target[1] ? VOTE_COL[1] : VOTE_COL[2]); }
    ring.scale.setScalar(1 + 0.25 * Math.sin(now / 300));
    hud.hud.classList.toggle("on", t > INTRO * 0.85);
    // labels
    CITIES.forEach((c, i) => { tmp.copy(v3(c[1], c[2], R * 1.004)); const facing = tmp.clone().normalize().dot(camera.position.clone().sub(tmp).normalize()) > 0.1; tmp.project(camera);
      lab[i].style.opacity = facing && e > 0.9 ? "1" : "0"; lab[i].style.transform = `translate(${((tmp.x * 0.5 + 0.5) * root.clientWidth).toFixed(1)}px, ${((0.5 - tmp.y * 0.5) * root.clientHeight).toFixed(1)}px)`; });
    if (hover && e > 0.95) { const r = root.getBoundingClientRect(), mx = hover.clientX - r.left, my = hover.clientY - r.top; let best: (typeof townList)[number] | null = null, bd = 14;
      for (const tw of townList) { tmp.copy(v3(tw[1].lo, tw[1].la, R)).project(camera); const dd = Math.hypot((tmp.x * 0.5 + 0.5) * r.width - mx, (0.5 - tmp.y * 0.5) * r.height - my); if (dd < bd) { bd = dd; best = tw; } }
      if (best) { const tv = voteK >= 0 ? list[voteK] : -1; tip.innerHTML = `<b>${best[0]}</b>` + best[1].mps.map((i) => { const m = geo.mps[i]; const s = seatOfMp.get(m[0]); const c = s === undefined || tv < 0 ? 0 : cells[tv * S + s] & 7; return `<span>${m[1]}${c ? ` · <i style="color:${VOTE_COL[c] ?? "#9aa7c0"}">${LBL[c]}</i>` : ""}</span>`; }).join("");
        tip.hidden = false; tip.style.transform = `translate(${mx + 14}px, ${my - 20}px)`; } else tip.hidden = true; }
    composer.render(); requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

function pip(poly: number[][], x: number, y: number) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; }
async function loadMask(url: string) {
  const img = new Image(); img.src = url; await img.decode();
  const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const x = c.getContext("2d", { willReadFrequently: true })!; x.drawImage(img, 0, 0);
  return { w: img.width, h: img.height, d: x.getImageData(0, 0, img.width, img.height).data };
}
function land(m: { w: number; h: number; d: Uint8ClampedArray }, lo: number, la: number) { const x = Math.min(m.w - 1, Math.floor(((lo + 180) / 360) * m.w)), y = Math.min(m.h - 1, Math.floor(((90 - la) / 180) * m.h)); return m.d[(y * m.w + x) * 4] > 127; }
