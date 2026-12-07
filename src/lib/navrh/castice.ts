// Preview E: "Časticová premena" – 24 000 particles morph between four pictures of parliament:
// the number of votes, the hall of the latest close vote, the map of Slovakia with MPs' towns, the clubs by size.
import * as THREE from "three";
import { loadTerm, fmtDay, reduceMotion } from "./data";
import { hallSeats } from "../monolit/gl";
import { project, VOTE, CLUBS, BG } from "./light";

type Geo = { regions: { n: string; r: number[][][] }[]; mps: [string, string, number, number, number, string][]; clubs: string[] };
const N = 24000;

export async function startCastice(root: HTMLElement) {
  const [{ meta, cells, S, T }, geo] = await Promise.all([loadTerm(), fetch("/navrh/geo.json").then((r) => r.json() as Promise<Geo>)]);
  const V = meta.votes;
  const forms: { p: Float32Array; c: Float32Array; big: string; cap: string }[] = [];
  const col = (h: string) => new THREE.Color(h);
  const rnd = (a: number) => (Math.random() - 0.5) * a;

  // 1) the number of votes, sampled from text
  {
    const txt = T.toLocaleString("sk-SK").replace(/\s/g, " ");
    const c = document.createElement("canvas"); c.width = 1400; c.height = 420; const x = c.getContext("2d")!;
    x.fillStyle = "#000"; x.font = `900 360px ${getComputedStyle(document.body).fontFamily}`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(txt, 700, 220);
    const d = x.getImageData(0, 0, 1400, 420).data, pts: number[] = [];
    for (let y = 0; y < 420; y += 2) for (let xx = 0; xx < 1400; xx += 2) if (d[(y * 1400 + xx) * 4 + 3] > 128) pts.push(xx, y);
    const p = new Float32Array(N * 3), cc = new Float32Array(N * 3); const ink = col("#1b2438"), acc = col("#2f6fe0");
    for (let i = 0; i < N; i++) { const k = (Math.floor(Math.random() * (pts.length / 2))) * 2; p.set([(pts[k] - 700) / 40, -(pts[k + 1] - 220) / 40, rnd(1.2)], i * 3); const cl = Math.random() < 0.12 ? acc : ink; cc.set([cl.r, cl.g, cl.b], i * 3); }
    forms.push({ p, c: cc, big: `${T.toLocaleString("sk-SK")} hlasovaní`, cap: "Toľkokrát hlasoval parlament od októbra 2023." });
  }
  // 2) the hall during the closest recent vote
  {
    let best = T - 1, bd = 1e9;
    for (let t = T - 1; t > T - 400 && t > 0; t--) { let z = 0, pr = 0; for (let s = 0; s < S; s++) { const c = cells[t * S + s] & 7; if (c === 1) z++; if (c === 2) pr++; } if (z + pr > 120 && Math.abs(z - pr) < bd) { bd = Math.abs(z - pr); best = t; } }
    const seats = hallSeats(S, 10.5), per = Math.floor(N / S), p = new Float32Array(N * 3), cc = new Float32Array(N * 3); let z = 0, pr = 0;
    for (let i = 0; i < N; i++) { const s = Math.min(S - 1, Math.floor(i / per)), code = cells[best * S + s] & 7; const st = seats[s]; const r = 0.42 * Math.sqrt(Math.random()), a = Math.random() * 6.283;
      p.set([st.x + r * Math.cos(a), st.y - 4.8 + r * Math.sin(a), rnd(0.4)], i * 3); const k = col(VOTE[code] ?? VOTE[0]); cc.set([k.r, k.g, k.b], i * 3); }
    for (let s = 0; s < S; s++) { const c = cells[best * S + s] & 7; if (c === 1) z++; if (c === 2) pr++; }
    forms.push({ p, c: cc, big: `${z} : ${pr}`, cap: `Najtesnejšie hlasovanie posledných mesiacov, ${fmtDay(V.t[best])}. Zelení za, červení proti.` });
  }
  // 3) Slovakia: the land in pale ink, MPs' towns as dense coloured knots
  {
    const polys = geo.regions.flatMap((r) => r.r.map((ring) => ring.map(([lo, la]) => project(lo, la, 6.4))));
    const inside = (x: number, y: number) => polys.some((poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; });
    const xs = polys.flat().map((q) => q[0]), ys = polys.flat().map((q) => q[1]); const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const p = new Float32Array(N * 3), cc = new Float32Array(N * 3), land = col("#b9c4d8"); const nMp = geo.mps.length, perMp = 70;
    for (let i = 0; i < N; i++) {
      if (i < nMp * perMp) { const m = geo.mps[Math.floor(i / perMp)]; const [x, y] = project(m[3], m[4], 6.4); const r = 0.32 * Math.sqrt(Math.random()), a = Math.random() * 6.283;
        p.set([x + r * Math.cos(a), -y + r * Math.sin(a), rnd(0.5) + 0.3], i * 3); const k = col(m[2] < 0 ? "#8d96a8" : CLUBS[m[2] % 7]); cc.set([k.r, k.g, k.b], i * 3); }
      else { let x = 0, y = 0; for (let g = 0; g < 40; g++) { x = x0 + Math.random() * (x1 - x0); y = y0 + Math.random() * (y1 - y0); if (inside(x, y)) break; } p.set([x, -y, rnd(0.3)], i * 3); cc.set([land.r, land.g, land.b], i * 3); }
    }
    forms.push({ p, c: cc, big: "Odkiaľ sú", cap: "Každý farebný bod je poslanec v obci, kde žije. Šedá je zvyšok Slovenska." });
  }
  // 4) clubs by size: one column per club, one dot cluster per seat
  {
    const cnt = new Map<number, number>(); geo.mps.forEach((m) => cnt.set(m[2], (cnt.get(m[2]) ?? 0) + 1));
    const order = [...cnt.entries()].sort((a, b) => b[1] - a[1]); const p = new Float32Array(N * 3), cc = new Float32Array(N * 3);
    const total = geo.mps.length, perSeat = Math.floor(N / total); let seat = 0;
    order.forEach(([c, n], k) => { for (let j = 0; j < n; j++, seat++) { const x = (k - (order.length - 1) / 2) * 3.0 + ((j % 4) - 1.5) * 0.62, y = -6 + Math.floor(j / 4) * 0.62; const kc = col(c < 0 ? "#8d96a8" : CLUBS[c % 7]);
      for (let q = 0; q < perSeat; q++) { const i = seat * perSeat + q; if (i >= N) break; p.set([x + rnd(0.5), y + rnd(0.5), rnd(0.4)], i * 3); cc.set([kc.r, kc.g, kc.b], i * 3); } } });
    for (let i = seat * perSeat; i < N; i++) { p.set([rnd(40), rnd(24), -6 + rnd(4)], i * 3); cc.set([0.86, 0.88, 0.92], i * 3); }
    forms.push({ p, c: cc, big: "Kluby", cap: order.filter(([c]) => c >= 0).slice(0, 4).map(([c, n]) => `${geo.clubs[c]} ${n}`).join(" · ") + " …" });
  }

  // ---- render ----
  const canvas = root.querySelector("canvas")!;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  const scene = new THREE.Scene(); scene.background = new THREE.Color(BG);
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 200);
  const g = new THREE.BufferGeometry(); const pos = new Float32Array(N * 3), cl = new Float32Array(N * 3), seed = new Float32Array(N);
  for (let i = 0; i < N; i++) seed[i] = Math.random();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(cl, 3));
  const mat = new THREE.ShaderMaterial({ uniforms: { px: { value: 1 } }, vertexColors: true, transparent: true,
    vertexShader: `varying vec3 vC; uniform float px; void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position,1.); gl_PointSize = px * 70.0 / -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vC; void main(){ vec2 d = gl_PointCoord - .5; float r = length(d); if (r > .5) discard; float sh = .82 + .18 * smoothstep(.5, .0, length(d - vec2(-.15,-.15))); gl_FragColor = vec4(vC * sh, smoothstep(.5, .38, r)); }` });
  scene.add(new THREE.Points(g, mat));
  const big = root.querySelector<HTMLElement>("[data-big]")!, cap = root.querySelector<HTMLElement>("[data-cap]")!, dots = root.querySelector<HTMLElement>("[data-dots]")!;
  dots.innerHTML = forms.map((_, i) => `<button type="button" aria-label="Obraz ${i + 1}" data-i="${i}"></button>`).join("");
  const resize = () => { const w = root.clientWidth, h = root.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; if (w > 900) camera.setViewOffset(w, h, -w * 0.16, 0, w, h); else camera.clearViewOffset(); camera.updateProjectionMatrix(); mat.uniforms.px.value = renderer.getPixelRatio() * (h / 900) * 2.2; };
  new ResizeObserver(resize).observe(root); resize();
  root.classList.add("ready");
  const HOLD = reduceMotion() ? 7000 : 5200, MORPH = reduceMotion() ? 1 : 1900;
  let cur = 0, from = 0, tStart = performance.now(); const start = new Float32Array(N * 3); pos.set(forms[0].p.map((v, i) => v + (i % 3 === 2 ? 0 : rnd(60)))); start.set(pos);
  const go = (k: number) => { from = cur; cur = k; start.set(pos); tStart = performance.now(); big.textContent = forms[k].big; cap.textContent = forms[k].cap; [...dots.children].forEach((b, i) => b.classList.toggle("on", i === k)); };
  dots.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button"); if (b) go(Number(b.dataset.i)); });
  go(0); void from;
  const loop = (now: number) => {
    const t = now - tStart;
    if (t > MORPH + HOLD) go((cur + 1) % forms.length);
    const F = forms[cur];
    for (let i = 0; i < N; i++) {
      const k = Math.min(1, Math.max(0, (t - seed[i] * MORPH * 0.45) / (MORPH * 0.55))); const e = k * k * (3 - 2 * k);
      const lift = Math.sin(e * Math.PI) * (2 + seed[i] * 3);   // particles arc forward while travelling
      for (let d = 0; d < 3; d++) pos[i * 3 + d] = start[i * 3 + d] + (F.p[i * 3 + d] - start[i * 3 + d]) * e + (d === 2 ? lift : 0);
      for (let d = 0; d < 3; d++) cl[i * 3 + d] += (F.c[i * 3 + d] - cl[i * 3 + d]) * 0.08;
    }
    g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true;
    const tt = now / 1000; camera.position.set(Math.sin(tt * 0.12) * (reduceMotion() ? 0 : 4), 1.5 + Math.sin(tt * 0.09) * 1.2, 34); camera.lookAt(0, 0, 0);
    renderer.render(scene, camera); requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
