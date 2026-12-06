// Preview B: "Galaxia" – MPs as stars; those who vote alike attract. Positions: classical MDS of vote agreement
// in a rolling 3-month window, month by month, aligned frame to frame (Procrustes) so the galaxy morphs smoothly.
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { loadTerm, clubHex, reduceMotion } from "./data";

const MONTHS = ["január", "február", "marec", "apríl", "máj", "jún", "júl", "august", "september", "október", "november", "december"];

export async function startGalaxia(root: HTMLElement) {
  const { meta, cells, S, T, occAt } = await loadTerm();
  const V = meta.votes, M = meta.mps.length;
  // per vote: MP -> vote code (1 za, 2 proti, 3 zdržal)
  const months: { key: string; i0: number; i1: number }[] = [];
  for (let t = 0; t < T; t++) { const k = V.t[t].slice(0, 7); if (!months.length || months[months.length - 1].key !== k) months.push({ key: k, i0: t, i1: t }); else months[months.length - 1].i1 = t; }
  const mpVote = (t: number) => { const r = new Int8Array(M); for (let s = 0; s < S; s++) { const c = cells[t * S + s] & 7; if (c >= 1 && c <= 3) { const m = occAt(s, t); if (m >= 0) r[m] = c; } } return r; };
  const voteRows = Array.from({ length: T }, (_, t) => mpVote(t));
  const clubOfMp = new Int16Array(M).fill(-1);

  const frames: { key: string; P: Float32Array; on: Uint8Array; club: Int16Array }[] = [];
  let prev: Float32Array | null = null;
  for (let mi = 2; mi < months.length; mi++) {
    const a = months[mi - 2].i0, b = months[mi].i1;
    const on = new Uint8Array(M), club = new Int16Array(M).fill(-1);
    for (let s = 0; s < S; s++) { const m = occAt(s, b); if (m >= 0) { on[m] = 1; club[m] = cells[b * S + s] >> 4; clubOfMp[m] = club[m]; } }
    const ids = [...on.keys()].filter((m) => on[m]); const n = ids.length;
    // agreement -> squared distances
    const D = new Float64Array(n * n);
    for (let x = 0; x < n; x++) for (let y = x + 1; y < n; y++) {
      let same = 0, both = 0; const p = ids[x], q2 = ids[y];
      for (let t = a; t <= b; t++) { const u = voteRows[t][p], w = voteRows[t][q2]; if (u && w) { both++; if (u === w) same++; } }
      const d = both > 10 ? 1 - same / both : 0.5; D[x * n + y] = D[y * n + x] = d * d;
    }
    // double centring
    const rm = new Float64Array(n); let tot = 0;
    for (let x = 0; x < n; x++) { let s2 = 0; for (let y = 0; y < n; y++) s2 += D[x * n + y]; rm[x] = s2 / n; tot += s2; }
    tot /= n * n;
    const B = new Float64Array(n * n);
    for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) B[x * n + y] = -0.5 * (D[x * n + y] - rm[x] - rm[y] + tot);
    // top 3 eigenvectors by power iteration with deflation
    const U = new Float64Array(n * 3), X = new Float64Array(n * 3);   // U: unit eigenvectors (for deflation), X: scaled coordinates
    for (let e = 0; e < 3; e++) {
      let v = new Float64Array(n).map((_, i) => Math.sin(i * (e + 1) * 1.7) + 0.3); let lam = 0;
      for (let it = 0; it < 90; it++) {
        const w = new Float64Array(n);
        for (let x = 0; x < n; x++) { let s2 = 0; for (let y = 0; y < n; y++) s2 += B[x * n + y] * v[y]; w[x] = s2; }
        for (let f = 0; f < e; f++) { let d = 0; for (let x = 0; x < n; x++) d += w[x] * U[x * 3 + f]; for (let x = 0; x < n; x++) w[x] -= d * U[x * 3 + f]; }
        let nr = 0; for (let x = 0; x < n; x++) nr += w[x] * w[x]; lam = Math.sqrt(nr); v = w.map((z) => z / (lam || 1));
      }
      const sc = Math.sqrt(Math.max(lam, 1e-9));
      for (let x = 0; x < n; x++) { U[x * 3 + e] = v[x]; X[x * 3 + e] = v[x] * sc; }
    }
    const P = new Float32Array(M * 3);
    ids.forEach((m, x) => { P[m * 3] = X[x * 3] * 26; P[m * 3 + 1] = X[x * 3 + 2] * 26 * 1.6; P[m * 3 + 2] = X[x * 3 + 1] * 26 * 1.4; });
    // align to previous frame: best rotation (Kabsch via 3x3 power-iteration polar decomposition) over shared MPs
    if (prev) align(P, prev, on, frames[frames.length - 1].on);
    frames.push({ key: months[mi].key, P, on, club });
    prev = P;
  }

  // ---- scene ----
  const canvas = root.querySelector("canvas")!;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene(); scene.background = new THREE.Color("#03050a");
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 500);
  const tex = glow();
  const geo = new THREE.BufferGeometry();
  const posA = new Float32Array(M * 3), colA = new Float32Array(M * 3), sizeA = new Float32Array(M);
  geo.setAttribute("position", new THREE.BufferAttribute(posA, 3)); geo.setAttribute("color", new THREE.BufferAttribute(colA, 3)); geo.setAttribute("size", new THREE.BufferAttribute(sizeA, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: tex }, px: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
    vertexShader: `attribute float size; varying vec3 vC; uniform float px; void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position,1.); gl_PointSize = size * px * (380.0 / -mv.z); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D map; varying vec3 vC; void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vC * t.rgb * 1.25, t.a * 0.9); }`,
  });
  const stars = new THREE.Points(geo, mat); scene.add(stars);
  // trails
  const TR = 16, trailPos = new Float32Array(M * TR * 3), trailCol = new Float32Array(M * TR * 3);
  const tgeo = new THREE.BufferGeometry(); tgeo.setAttribute("position", new THREE.BufferAttribute(trailPos, 3)); tgeo.setAttribute("color", new THREE.BufferAttribute(trailCol, 3));
  const idx: number[] = []; for (let m = 0; m < M; m++) for (let k = 0; k < TR - 1; k++) idx.push(m * TR + k, m * TR + k + 1); tgeo.setIndex(idx);
  scene.add(new THREE.LineSegments(tgeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
  // background dust
  const bg = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(Array.from({ length: 9000 }, () => (Math.random() - 0.5) * 300), 3)),
    new THREE.PointsMaterial({ color: "#6f86c7", size: 0.35, transparent: true, opacity: 0.55, depthWrite: false })); scene.add(bg);
  const composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.95, 0.7, 0.1); composer.addPass(bloom); composer.addPass(new OutputPass());
  const colors = meta.mps.map((_, m) => new THREE.Color(clubHex(meta, clubOfMp[m] < 0 ? 15 : clubOfMp[m])));
  for (let m = 0; m < M; m++) { const p = frames[0].P; for (let k = 0; k < TR; k++) trailPos.set([p[m * 3], p[m * 3 + 1], p[m * 3 + 2]], (m * TR + k) * 3); }

  const hudM = root.querySelector<HTMLElement>("[data-month]")!, hudY = root.querySelector<HTMLElement>("[data-year]")!, prog = root.querySelector<HTMLElement>("[data-prog]")!;
  const legend = root.querySelector<HTMLElement>("[data-legend]")!;
  const shown = new Set<number>(); frames[frames.length - 1].club.forEach((c) => c >= 0 && shown.add(c));
  legend.innerHTML = [...shown].sort((a, b) => a - b).map((c) => `<span><i style="background:${clubHex(meta, c)}"></i>${meta.clubs[c].n}</span>`).join("");

  const resize = () => { const w = root.clientWidth, h = root.clientHeight; renderer.setSize(w, h, false); composer.setSize(w, h); camera.aspect = w / h;
    if (w > 900) camera.setViewOffset(w, h, -w * 0.15, 0, w, h); else camera.clearViewOffset(); camera.updateProjectionMatrix(); mat.uniforms.px.value = renderer.getPixelRatio() * (h / 900); };
  new ResizeObserver(resize).observe(root); resize();
  root.classList.add("ready");
  const STEP = reduceMotion() ? 2600 : 1500, start = performance.now();
  const tip = root.querySelector<HTMLElement>("[data-tip]")!; let hover: PointerEvent | null = null;
  canvas.addEventListener("pointermove", (e) => (hover = e)); canvas.addEventListener("pointerleave", () => { hover = null; tip.hidden = true; });
  let lastTrail = 0;
  const loop = (now: number) => {
    const u = Math.max(0, now - start) / STEP, F = frames.length, cyc = u % (F + 2);   // rAF time can precede performance.now()
    const fi = Math.min(F - 1, Math.floor(cyc)), f = Math.min(1, Math.max(0, cyc - fi)), e = f * f * (3 - 2 * f);
    const A = frames[fi], Bf = frames[Math.min(F - 1, fi + 1)];
    for (let m = 0; m < M; m++) {
      const onA = A.on[m], onB = Bf.on[m]; const vis = onA && onB ? 1 : onA ? 1 - e : onB ? e : 0;
      for (let d = 0; d < 3; d++) { const a2 = onA ? A.P[m * 3 + d] : Bf.P[m * 3 + d], b2 = onB ? Bf.P[m * 3 + d] : A.P[m * 3 + d]; posA[m * 3 + d] = a2 + (b2 - a2) * e; }
      const c = colors[m]; colA[m * 3] = c.r * vis; colA[m * 3 + 1] = c.g * vis; colA[m * 3 + 2] = c.b * vis; sizeA[m] = 1.5 * vis;
    }
    geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = geo.attributes.size.needsUpdate = true;
    if (now - lastTrail > 90) { lastTrail = now;
      for (let m = 0; m < M; m++) { trailPos.copyWithin(m * TR * 3 + 3, m * TR * 3, (m * TR + TR - 1) * 3); trailPos.set([posA[m * 3], posA[m * 3 + 1], posA[m * 3 + 2]], m * TR * 3);
        for (let k = 0; k < TR; k++) { const a2 = Math.pow(1 - k / TR, 2) * 0.22 * (colA[m * 3] + colA[m * 3 + 1] + colA[m * 3 + 2] > 0 ? 1 : 0); trailCol.set([colors[m].r * a2, colors[m].g * a2, colors[m].b * a2], (m * TR + k) * 3); } }
      tgeo.attributes.position.needsUpdate = tgeo.attributes.color.needsUpdate = true; }
    const [y, mo] = (f > 0.5 ? Bf : A).key.split("-"); hudM.textContent = MONTHS[Number(mo) - 1]; hudY.textContent = y; prog.style.width = `${(Math.min(F, cyc) / F) * 100}%`;
    const tt = Math.max(0, now - start) / 1000, ang = reduceMotion() ? 0.6 : tt * 0.06;
    camera.position.set(Math.sin(ang) * 36, 10 + Math.sin(tt * 0.1) * 5, Math.cos(ang) * 36); camera.lookAt(0, 0, 0);
    bg.rotation.y = tt * 0.004;
    if (hover) { const r = canvas.getBoundingClientRect(); let best = -1, bd = 18; const v = new THREE.Vector3();
      for (let m = 0; m < M; m++) { if (sizeA[m] < 0.5) continue; v.set(posA[m * 3], posA[m * 3 + 1], posA[m * 3 + 2]).project(camera); const sx = (v.x * 0.5 + 0.5) * r.width, sy = (0.5 - v.y * 0.5) * r.height; const d = Math.hypot(sx - (hover.clientX - r.left), sy - (hover.clientY - r.top)); if (d < bd) { bd = d; best = m; } }
      if (best >= 0) { tip.innerHTML = `<b>${meta.mps[best][1]}</b><span>${meta.clubs[clubOfMp[best]]?.n ?? ""}</span>`; tip.hidden = false; tip.style.transform = `translate(${hover.clientX - r.left + 14}px, ${hover.clientY - r.top - 40}px)`; } else tip.hidden = true; }
    composer.render(); requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

// rotate/reflect P onto Q (shared rows) with the Kabsch algorithm (3x3 SVD via Jacobi on H^T H)
function align(P: Float32Array, Q: Float32Array, onP: Uint8Array, onQ: Uint8Array) {
  const H = [0, 0, 0, 0, 0, 0, 0, 0, 0]; const M = onP.length;
  for (let m = 0; m < M; m++) if (onP[m] && onQ[m]) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) H[i * 3 + j] += P[m * 3 + i] * Q[m * 3 + j];
  // polar decomposition R = H (H^T H)^(-1/2) by Newton iteration: R_{k+1} = (R_k + R_k^{-T}) / 2
  let R = H.slice();
  for (let it = 0; it < 30; it++) { const inv = invT(R); if (!inv) return; R = R.map((x, i) => (x + inv[i]) / 2); }
  for (let m = 0; m < M; m++) { const x = P[m * 3], y = P[m * 3 + 1], z = P[m * 3 + 2];
    P[m * 3] = x * R[0] + y * R[3] + z * R[6]; P[m * 3 + 1] = x * R[1] + y * R[4] + z * R[7]; P[m * 3 + 2] = x * R[2] + y * R[5] + z * R[8]; }
}
function invT(a: number[]) {
  const [a0, a1, a2, a3, a4, a5, a6, a7, a8] = a;
  const c0 = a4 * a8 - a5 * a7, c1 = a5 * a6 - a3 * a8, c2 = a3 * a7 - a4 * a6, det = a0 * c0 + a1 * c1 + a2 * c2; if (Math.abs(det) < 1e-12) return null;
  const inv = [c0, a2 * a7 - a1 * a8, a1 * a5 - a2 * a4, c1, a0 * a8 - a2 * a6, a2 * a3 - a0 * a5, c2, a1 * a6 - a0 * a7, a0 * a4 - a1 * a3].map((x) => x / det);
  return [inv[0], inv[3], inv[6], inv[1], inv[4], inv[7], inv[2], inv[5], inv[8]];   // transpose
}
function glow() {
  const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d")!;
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.18, "rgba(255,255,255,.75)"); g.addColorStop(0.45, "rgba(255,255,255,.12)"); g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
}
