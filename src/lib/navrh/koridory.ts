// "Koridory" – variants in the style of WWF Blue Corridors (Webby 2026): a dark map where thousands of thin tracks
// glow and light flows along them like migrations.
//  A cesty    – every MP's corridor from their town to the National Council, in club colour, flowing forever
//  B hlasy    – the same corridors replay votes: za/proti light arrives in Bratislava together, result counts up
//  C kluby    – clubs as glowing hubs; MPs as particles around them; club switches leave migration tracks over time
//  D rieky    – Slovakia's rivers flowing, towns of MPs glowing, corridors only whispered
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { loadTerm, fmtDay, reduceMotion, clubHex } from "./data";
import { hallSeats } from "../monolit/gl";

type Geo = { regions: { n: string; r: number[][][] }[]; mps: [string, string, number, number, number, string][]; clubs: string[] };
type Mode = "cesty" | "hlasy" | "kluby" | "rieky";
const BA: [number, number] = [17.1077, 48.1435];
const K = 3.2;   // map scale: 1° lat = 3.2 units
const P = (lo: number, la: number) => new THREE.Vector3((lo - 19.6) * K * Math.cos(48.7 * Math.PI / 180), 0, -(la - 48.65) * K);
const CLUB = ["#4c9bff", "#ff8a3d", "#19c7a2", "#f0b429", "#ff5fa2", "#a48bff", "#3ad15a"];
const VOTE: Record<number, string> = { 1: "#35f0a8", 2: "#ff5a6e", 3: "#ffd04d" };
const LBL = ["", "za", "proti", "zdržal sa", "nehlasoval", "neprítomný"];

// one shader for every flowing line: dim base track + travelling comets (repeating along the path)
const flowMat = (opts: { base: number; speed: number; reps: number; len: number; gain?: number; endFade?: boolean }) => new THREE.ShaderMaterial({
  uniforms: { time: { value: 0 }, base: { value: opts.base }, speed: { value: opts.speed }, reps: { value: opts.reps }, len: { value: opts.len }, gain: { value: opts.gain ?? 1 }, endFade: { value: opts.endFade ? 1 : 0 } },
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, vertexColors: true,
  vertexShader: `attribute float u; attribute float seed; attribute float on; varying float vU; varying float vS; varying vec3 vC; varying float vOn;
    void main(){ vU = u; vS = seed; vC = color; vOn = on; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
  fragmentShader: `uniform float time, base, speed, reps, len, gain, endFade; varying float vU; varying float vS; varying vec3 vC; varying float vOn;
    void main(){ float x = fract(vU * reps - time * speed + vS); float c = pow(smoothstep(1. - len, 1., x), 2.) * gain;
      float a = (base + c * 1.1) * vOn * mix(1., .25 + .75 * smoothstep(1., .7, vU), endFade); if (a < .003) discard; gl_FragColor = vec4(vC * (0.6 + c * 1.2), a); }`,
});

export async function startKoridory(root: HTMLElement, mode: Mode) {
  const [{ meta, cells, S, T, occAt }, geo, borders, rivers] = await Promise.all([
    loadTerm(), fetch("/navrh/geo.json").then((r) => r.json() as Promise<Geo>),
    fetch("/globe/borders.json").then((r) => r.json() as Promise<number[][]>), fetch("/globe/rivers-sk.json").then((r) => r.json() as Promise<{ n: string; p: number[] }[]>),
  ]);
  const V = meta.votes;
  const canvas = root.querySelector("canvas")!;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene(); scene.background = new THREE.Color("#04101b");
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 400);
  const lines: THREE.ShaderMaterial[] = [];
  const geoMap = mode !== "kluby";

  // ---- the map: Slovakia slightly lighter than the "ocean", neighbours as faint borders, rivers ----
  if (geoMap) {
    const land = new THREE.MeshBasicMaterial({ color: "#0b1d2e" });
    for (const reg of geo.regions) for (const ring of reg.r) {
      const sh = new THREE.Shape(ring.map(([lo, la]) => { const p = P(lo, la); return new THREE.Vector2(p.x, -p.z); }));
      const m = new THREE.Mesh(new THREE.ShapeGeometry(sh), land); m.rotation.x = -Math.PI / 2; scene.add(m);
    }
    const seg = (rings: number[][], y: number) => { const a: number[] = []; for (const r of rings) for (let i = 0; i + 3 < r.length; i += 2) { const p = P(r[i], r[i + 1]), q = P(r[i + 2], r[i + 3]); a.push(p.x, y, p.z, q.x, y, q.z); } return new THREE.Float32BufferAttribute(a, 3); };
    scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", seg(borders, 0.001)), new THREE.LineBasicMaterial({ color: "#1d3a57", transparent: true, opacity: 0.7 })));
    scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", seg(geo.regions.flatMap((r) => r.r.map((x) => x.flat())), 0.002)), new THREE.LineBasicMaterial({ color: "#22476b", transparent: true, opacity: 0.8 })));
    // rivers: flowing lines (brighter in mode D)
    const rp: number[] = [], ru: number[] = [], rs: number[] = [], rc: number[] = [], ro: number[] = []; const rcol = new THREE.Color("#2f8fd8");
    rivers.forEach((r, k) => { const pts: THREE.Vector3[] = []; for (let i = 0; i < r.p.length; i += 2) pts.push(P(r.p[i], r.p[i + 1]).setY(0.003));
      let L = 0; const acc = [0]; for (let i = 1; i < pts.length; i++) { L += pts[i].distanceTo(pts[i - 1]); acc.push(L); }
      for (let i = 0; i + 1 < pts.length; i++) for (const j of [i, i + 1]) { rp.push(pts[j].x, pts[j].y, pts[j].z); ru.push(acc[j] / 2.2); rs.push(k * 0.37); rc.push(rcol.r, rcol.g, rcol.b); ro.push(1); } });
    const rg = new THREE.BufferGeometry(); rg.setAttribute("position", new THREE.Float32BufferAttribute(rp, 3)); rg.setAttribute("u", new THREE.Float32BufferAttribute(ru, 1)); rg.setAttribute("seed", new THREE.Float32BufferAttribute(rs, 1)); rg.setAttribute("color", new THREE.Float32BufferAttribute(rc, 3)); rg.setAttribute("on", new THREE.Float32BufferAttribute(ro, 1));
    const rm = flowMat({ base: mode === "rieky" ? 0.75 : 0.13, speed: 0.07, reps: 1, len: 0.6, gain: mode === "rieky" ? 1.1 : 0.18 }); lines.push(rm); scene.add(new THREE.LineSegments(rg, rm));
  }

  // ---- corridors from towns to Bratislava (A, B, D) ----
  const N = geo.mps.length; const corridorOn = new Float32Array(N).fill(1);
  let corGeo: THREE.BufferGeometry | null = null, corMat: THREE.ShaderMaterial | null = null;
  const segOfMp: [number, number][] = [];
  const townPos = geo.mps.map((m) => P(m[3], m[4]));
  if (geoMap) {
    const cp: number[] = [], cu: number[] = [], cs: number[] = [], cc: number[] = [], co: number[] = [];
    const ba = P(BA[0], BA[1]);
    geo.mps.forEach((m, i) => {
      const a = townPos[i].clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.06, 0, (Math.random() - 0.5) * 0.06));
      const d = a.distanceTo(ba); const mid = a.clone().lerp(ba, 0.5); const perp = new THREE.Vector3(-(ba.z - a.z), 0, ba.x - a.x).normalize().multiplyScalar(d * (0.12 + Math.random() * 0.14) * (i % 2 ? 1 : -1));
      const ctrl = mid.add(perp).setY(d * 0.16);
      const curve = new THREE.QuadraticBezierCurve3(a, ctrl, ba.clone()); const pts = curve.getPoints(40);
      const col = new THREE.Color(m[2] < 0 ? "#9fb0c8" : CLUB[m[2] % 7]); const start = cp.length / 3;
      for (let k = 0; k < 40; k++) for (const j of [k, k + 1]) { cp.push(pts[j].x, pts[j].y, pts[j].z); cu.push(j / 40); cs.push(Math.random()); cc.push(col.r, col.g, col.b); co.push(1); }
      segOfMp.push([start, cp.length / 3]);
    });
    corGeo = new THREE.BufferGeometry(); corGeo.setAttribute("position", new THREE.Float32BufferAttribute(cp, 3)); corGeo.setAttribute("u", new THREE.Float32BufferAttribute(cu, 1)); corGeo.setAttribute("seed", new THREE.Float32BufferAttribute(cs, 1)); corGeo.setAttribute("color", new THREE.Float32BufferAttribute(cc, 3)); corGeo.setAttribute("on", new THREE.Float32BufferAttribute(co, 1));
    corMat = mode === "hlasy" ? flowMat({ base: 0.05, speed: 0.0, reps: 1, len: 0.35 }) : flowMat({ base: mode === "rieky" ? 0.025 : 0.07, speed: mode === "rieky" ? 0.05 : 0.12, reps: 1, len: 0.16, gain: mode === "rieky" ? 0.2 : 0.75, endFade: true });
    if (mode !== "hlasy") lines.push(corMat);
    scene.add(new THREE.LineSegments(corGeo, corMat));
    // town lights
    const tg = new THREE.BufferGeometry(); const tp: number[] = [], tc: number[] = [], ts: number[] = [];
    const byTown = new Map<string, number[]>(); geo.mps.forEach((m, i) => (byTown.get(m[5]) ?? byTown.set(m[5], []).get(m[5])!).push(i));
    for (const ids of byTown.values()) { const p = townPos[ids[0]]; tp.push(p.x, 0.01, p.z); const c = new THREE.Color(mode === "rieky" ? "#bfe6ff" : "#dff1ff"); tc.push(c.r, c.g, c.b); ts.push(0.5 + Math.sqrt(ids.length) * 0.35); }
    tg.setAttribute("position", new THREE.Float32BufferAttribute(tp, 3)); tg.setAttribute("color", new THREE.Float32BufferAttribute(tc, 3)); tg.setAttribute("size", new THREE.Float32BufferAttribute(ts, 1));
    scene.add(new THREE.Points(tg, glowPoints()));
    const baDot = new THREE.Mesh(new THREE.RingGeometry(0.09, 0.12, 48), new THREE.MeshBasicMaterial({ color: "#e8f4ff", toneMapped: false, transparent: true, side: THREE.DoubleSide })); baDot.rotation.x = -Math.PI / 2; baDot.position.copy(ba).setY(0.01); scene.add(baDot);
  }

  // ---- C: clubs as hubs, MPs as particles, switches as migration tracks ----
  let clubTick: ((now: number) => void) | null = null;
  if (mode === "kluby") {
    const M = meta.mps.length;
    // club of every MP at every vote (via the seat they held)
    const clubAt = new Int16Array(M * T).fill(-1);
    for (let t = 0; t < T; t++) for (let s = 0; s < S; s++) { const m = occAt(s, t); if (m >= 0) clubAt[m * T + t] = cells[t * S + s] >> 4; }
    const NEZ = meta.clubs.findIndex((c) => c.nez);
    let start = 0; for (let t = 0; t < T; t++) { let n = 0, z = 0; for (let m = 0; m < M; m++) { const c = clubAt[m * T + t]; if (c >= 0) { n++; if (c === NEZ) z++; } } if (z / n < 0.5) { start = t; break; } }
    const events: { m: number; t: number; a: number; b: number }[] = [];
    for (let m = 0; m < M; m++) { let prev = -1; for (let t = start; t < T; t++) { const c = clubAt[m * T + t]; if (c < 0) continue; if (prev >= 0 && c !== prev) events.push({ m, t, a: prev, b: c }); prev = c; } }
    // hubs on an arc, ordered like the hall
    const used = [...new Set(Array.from({ length: M }, (_, m) => clubAt[m * T + T - 1]).concat(events.flatMap((e) => [e.a, e.b])).filter((c) => c >= 0))].sort((a, b) => (meta.clubs[a].nez ? 99 : meta.clubs[a].i) - (meta.clubs[b].nez ? 99 : meta.clubs[b].i));
    const hub = new Map<number, THREE.Vector3>(); used.forEach((c, k) => { const ang = Math.PI * (1 - (k + 0.5) / used.length); hub.set(c, new THREE.Vector3(Math.cos(ang) * 7, 0, -Math.sin(ang) * 4.5 + 2)); });
    const hubCol = (c: number) => new THREE.Color(meta.clubs[c].nez ? "#9fb0c8" : CLUB[meta.clubs[c].i % 7]);
    // particles
    const pg = new THREE.BufferGeometry(); const pp = new Float32Array(M * 3), pc = new Float32Array(M * 3), psz = new Float32Array(M);
    pg.setAttribute("position", new THREE.BufferAttribute(pp, 3)); pg.setAttribute("color", new THREE.BufferAttribute(pc, 3)); pg.setAttribute("size", new THREE.BufferAttribute(psz, 1));
    scene.add(new THREE.Points(pg, glowPoints()));
    const off = Array.from({ length: M }, (_, m) => { const r = 0.35 + Math.sqrt(Math.random()) * 1.25, a = Math.random() * 6.283; return [Math.cos(a) * r, Math.sin(a) * r, 0.3 + Math.random() * 0.5]; });
    // tracks (grow as time passes)
    const trackGeo = new THREE.BufferGeometry(); const TS = 48; const tp = new Float32Array(events.length * TS * 2 * 3), tu = new Float32Array(events.length * TS * 2), tsd = new Float32Array(events.length * TS * 2), tc = new Float32Array(events.length * TS * 2 * 3), ton = new Float32Array(events.length * TS * 2);
    const curves = events.map((e, k) => { const a = hub.get(e.a)!, b = hub.get(e.b)!; const mid = a.clone().lerp(b, 0.5).setY(0.8 + a.distanceTo(b) * 0.35).add(new THREE.Vector3(0, 0, (Math.random() - 0.5) * 1.6)); const cv = new THREE.QuadraticBezierCurve3(a.clone(), mid, b.clone()); const pts = cv.getPoints(TS); const col = hubCol(e.b);
      for (let s = 0; s < TS; s++) for (let j = 0; j < 2; j++) { const q = pts[s + j], o = (k * TS + s) * 2 + j; tp.set([q.x, q.y, q.z], o * 3); tu[o] = (s + j) / TS; tsd[o] = k * 0.13; tc.set([col.r, col.g, col.b], o * 3); }
      return cv; });
    trackGeo.setAttribute("position", new THREE.BufferAttribute(tp, 3)); trackGeo.setAttribute("u", new THREE.BufferAttribute(tu, 1)); trackGeo.setAttribute("seed", new THREE.BufferAttribute(tsd, 1)); trackGeo.setAttribute("color", new THREE.BufferAttribute(tc, 3)); trackGeo.setAttribute("on", new THREE.BufferAttribute(ton, 1));
    const tm = flowMat({ base: 0.12, speed: 0.25, reps: 1, len: 0.3, gain: 0.8 }); lines.push(tm); scene.add(new THREE.LineSegments(trackGeo, tm));
    // hub labels
    const labels = root.querySelector<HTMLElement>("[data-labels]")!; labels.innerHTML = used.map((c) => `<span style="color:${"#" + hubCol(c).getHexString()}"><b>${meta.clubs[c].n}</b><i></i></span>`).join("");
    const lab = [...labels.children] as HTMLElement[];
    const when = root.querySelector<HTMLElement>("[data-when]")!, cap = root.querySelector<HTMLElement>("[data-cap]")!;
    const DUR = reduceMotion() ? 1 : 32000; const t0 = performance.now();
    clubTick = (now) => {
      const u = reduceMotion() ? 1 : Math.min(1, ((now - t0) % (DUR + 6000)) / DUR); const t = Math.round(start + (T - 1 - start) * u);
      when.textContent = fmtDay(V.t[t]);
      let moved = 0;
      events.forEach((e, k) => { const done = e.t <= t; if (done) moved++; for (let s = 0; s < TS * 2; s++) ton[k * TS * 2 + s] = done ? 1 : 0; });
      trackGeo.attributes.on.needsUpdate = true;
      const counts = new Map<number, number>();
      for (let m = 0; m < M; m++) {
        const c = clubAt[m * T + t]; if (c < 0) { psz[m] = 0; continue; }
        counts.set(c, (counts.get(c) ?? 0) + 1);
        // an MP who just switched flies along their track for a moment
        const ev = events.find((e) => e.m === m && e.t <= t && e.t > t - (T - start) * 0.03);
        let p: THREE.Vector3;
        if (ev) { const f = (t - ev.t) / ((T - start) * 0.03); p = curves[events.indexOf(ev)].getPoint(Math.min(1, f)); }
        else { const h = hub.get(c)!, o = off[m]; const sp = now / 4000 + m; p = new THREE.Vector3(h.x + o[0] * Math.cos(sp * 0.3) - o[1] * Math.sin(sp * 0.3) * 0.4, o[2] + Math.sin(sp) * 0.08, h.z + o[1]); }
        pp.set([p.x, p.y, p.z], m * 3); const col = hubCol(c); pc.set([col.r, col.g, col.b], m * 3); psz[m] = ev ? 2.6 : 1.1;
      }
      pg.attributes.position.needsUpdate = pg.attributes.color.needsUpdate = pg.attributes.size.needsUpdate = true;
      cap.textContent = `${moved} ${moved === 1 ? "zmena" : moved < 5 ? "zmeny" : "zmien"} klubu od začiatku obdobia`;
      used.forEach((c, k) => { const v = hub.get(c)!.clone().setY(-0.2).project(camera); lab[k].style.transform = `translate(${((v.x * 0.5 + 0.5) * root.clientWidth).toFixed(0)}px, ${((0.5 - v.y * 0.5) * root.clientHeight + 26).toFixed(0)}px) translate(-50%, 0)`; (lab[k].querySelector("i") as HTMLElement).textContent = String(counts.get(c) ?? 0); });
    };
  }

  // ---- B: vote replay along the corridors ----
  let voteTick: ((now: number) => void) | null = null;
  if (mode === "hlasy" && corGeo) {
    const seatOfMp = new Map<string, number>(); for (let s = 0; s < S; s++) { const m = occAt(s, T - 1); if (m >= 0) seatOfMp.set(meta.mps[m][0], s); }
    const cnt = (t: number, c: number) => { let k = 0; for (let s = 0; s < S; s++) if ((cells[t * S + s] & 7) === c) k++; return k; };
    const recent: number[] = []; for (let t = T - 1; t >= 0 && Date.parse(V.t[T - 1]) - Date.parse(V.t[t]) < 60 * 864e5; t--) if (cnt(t, 1) + cnt(t, 2) > 110) recent.push(t);
    const list = recent.sort((a, b) => Math.abs(cnt(a, 1) - cnt(a, 2)) - Math.abs(cnt(b, 1) - cnt(b, 2))).slice(0, 10).sort((a, b) => a - b);
    const col = corGeo.attributes.color as THREE.BufferAttribute, on = corGeo.attributes.on as THREE.BufferAttribute, seed = corGeo.attributes.seed as THREE.BufferAttribute;
    const hud = { day: root.querySelector<HTMLElement>("[data-day]")!, title: root.querySelector<HTMLElement>("[data-h]")!, nums: [...root.querySelectorAll<HTMLElement>("[data-n]")], res: root.querySelector<HTMLElement>("[data-res]")!, prog: root.querySelector<HTMLElement>("[data-prog]")! };
    let k = -1, at = 0, target = [0, 0, 0]; const CYCLE = 7000, FLY = 2600;
    const maxD = Math.max(...townPos.map((p) => p.distanceTo(P(BA[0], BA[1]))));
    voteTick = (now) => {
      if (k < 0 || now - at > CYCLE) { k = (k + 1) % list.length; at = now; const t = list[k];
        geo.mps.forEach((m, i) => { const s = seatOfMp.get(m[0]); const c = s === undefined ? 0 : cells[t * S + s] & 7; const vc = new THREE.Color(VOTE[c] ?? "#000000"); const [a, b] = segOfMp[i];
          const dl = Math.random();   // tiny spread so the comets do not move as one block
          for (let j = a; j < b; j++) { col.setXYZ(j, vc.r, vc.g, vc.b); on.setX(j, VOTE[c] ? 1 : 0); seed.setX(j, dl); } });
        col.needsUpdate = on.needsUpdate = seed.needsUpdate = true;
        hud.day.textContent = `${fmtDay(V.t[t])} · ${V.s[t]}. schôdza`; hud.title.textContent = V.h[t]; target = [cnt(t, 1), cnt(t, 2), cnt(t, 3)];
        hud.res.textContent = ""; hud.prog.style.width = `${((k + 1) / list.length) * 100}%`; }
      // travel: one comet per corridor; time = progress (0 → departure, ~1 → everything lands in Bratislava)
      const e = (now - at) / FLY;
      corMat!.uniforms.time.value = e;
      corMat!.uniforms.base.value = 0.05 + Math.max(0, Math.min(1, (e - 1.0) * 2)) * 0.22;   // afterwards the corridors stay lit in vote colours
      const land = Math.min(1, Math.max(0, (e - 1.05) / 0.4));
      hud.nums.forEach((el, i) => (el.textContent = String(Math.round(target[i] * (1 - Math.pow(1 - land, 3))))));
      if (land >= 1 && !hud.res.textContent) { const p = V.p[list[k]]; hud.res.textContent = p === 1 ? "Schválené" : p === 0 ? "Neschválené" : ""; hud.res.dataset.r = String(p); }
    };
    // comet shape for B: head at u = time+seed (speed 0 → time acts as an offset)
    corMat!.fragmentShader = `uniform float time, base, speed, reps, len, gain, endFade; varying float vU; varying float vS; varying vec3 vC; varying float vOn;
      void main(){ float head = time * 1.1 - vS * 0.12; float d = head - vU;   /* every comet lands in Bratislava at about the same moment */
        float c = (d >= 0. && d < len) ? pow(1. - d / len, 2.) : 0.;
        float a = (base + c * 1.8) * vOn; if (a < .003) discard; gl_FragColor = vec4(vC * (0.7 + c * 2.0), a); }`;
    corMat!.needsUpdate = true;
  }

  // ---- labels for cities (map modes) ----
  const CITIES: [string, number, number][] = [["Bratislava", 17.1077, 48.1435], ["Košice", 21.258, 48.716], ["Žilina", 18.739, 49.223], ["Banská Bystrica", 19.146, 48.736], ["Prešov", 21.239, 49.0], ["Nitra", 18.087, 48.309], ["Trenčín", 18.044, 48.894], ["Trnava", 17.587, 48.377]];
  const cl = root.querySelector<HTMLElement>("[data-cities]"); let cityEls: HTMLElement[] = [];
  if (cl && geoMap) { cl.innerHTML = CITIES.map((c, i) => `<span class="${i ? "" : "ba"}">${i ? c[0] : "Národná rada SR"}</span>`).join(""); cityEls = [...cl.children] as HTMLElement[]; }

  const composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.6, 0.45, 0.2); composer.addPass(bloom); composer.addPass(new OutputPass());
  const resize = () => { const w = root.clientWidth, h = root.clientHeight; renderer.setSize(w, h, false); composer.setSize(w, h); camera.aspect = w / h; if (w > 900) camera.setViewOffset(w, h, -w * 0.14, -h * 0.02, w, h); else camera.clearViewOffset(); camera.updateProjectionMatrix(); for (const m of scene.children) { const mat = (m as THREE.Points).material as THREE.ShaderMaterial; if (mat?.uniforms?.px) mat.uniforms.px.value = renderer.getPixelRatio() * (h / 900); } };
  new ResizeObserver(resize).observe(root); resize();
  // hover: towns -> MPs (map modes)
  const tip = root.querySelector<HTMLElement>("[data-tip]")!; let hover: PointerEvent | null = null;
  root.addEventListener("pointermove", (e) => (hover = e)); root.addEventListener("pointerleave", () => { hover = null; tip.hidden = true; });
  root.classList.add("ready");
  const t0 = performance.now(), v = new THREE.Vector3();
  const loop = (now: number) => {
    const tt = Math.max(0, now - t0) / 1000;
    for (const m of lines) m.uniforms.time.value = reduceMotion() ? 0 : tt;
    voteTick?.(now); clubTick?.(now);
    const a = reduceMotion() ? 0 : Math.sin(tt * 0.05) * 0.12;
    if (mode === "kluby") { camera.position.set(Math.sin(a) * 14, 12, 14 + Math.cos(a) * 2); camera.lookAt(0.6, 0.6, -0.6); }
    else { camera.position.set(Math.sin(a) * 4 + 0.3, 14.5, 12.5); camera.lookAt(0.4, 0, -0.2); }
    CITIES.forEach((c, i) => { if (!cityEls[i]) return; v.copy(P(c[1], c[2])).project(camera); cityEls[i].style.transform = `translate(${((v.x * 0.5 + 0.5) * root.clientWidth).toFixed(0)}px, ${((0.5 - v.y * 0.5) * root.clientHeight).toFixed(0)}px)`; });
    if (hover && geoMap) { const r = root.getBoundingClientRect(), mx = hover.clientX - r.left, my = hover.clientY - r.top; let best = -1, bd = 14;
      townPos.forEach((p, i) => { v.copy(p).project(camera); const d = Math.hypot((v.x * 0.5 + 0.5) * r.width - mx, (0.5 - v.y * 0.5) * r.height - my); if (d < bd) { bd = d; best = i; } });
      if (best >= 0) { const town = geo.mps[best][5]; tip.innerHTML = `<b>${town}</b>` + geo.mps.filter((m) => m[5] === town).map((m) => `<span>${m[1]} · ${m[2] < 0 ? "nezaradený" : geo.clubs[m[2]]}</span>`).join(""); tip.hidden = false; tip.style.transform = `translate(${mx + 14}px, ${my - 20}px)`; } else tip.hidden = true; }
    composer.render(); requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  void clubHex; void hallSeats; void LBL;
}

function glowPoints() {
  return new THREE.ShaderMaterial({ uniforms: { px: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true, toneMapped: false,
    vertexShader: `attribute float size; uniform float px; varying vec3 vC; void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position,1.); gl_PointSize = size * px * 120.0 / -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vC; void main(){ float r = length(gl_PointCoord - .5); float a = smoothstep(.5, 0., r); gl_FragColor = vec4(vC * (a * a * 1.2 + smoothstep(.14, .08, r) * 1.4), a); }` });
}
