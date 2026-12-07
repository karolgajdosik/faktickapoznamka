// Preview: "Dátová krajina" – the whole term as a living fabric of ~90 000 points: across = the 150 seats,
// along = time (every vote). Za lifts the fabric, proti presses it down; a slow wave runs through it and the camera
// glides over the term. Colours follow the vote.
import * as THREE from "three";
import { loadTerm, fmtDay, reduceMotion } from "./data";

export async function startKrajina(root: HTMLElement) {
  const { meta, cells, S, T } = await loadTerm();
  const V = meta.votes;
  const STEP = matchMedia("(max-width: 700px)").matches ? 6 : 3;          // every n-th vote
  const cols = Math.floor(T / STEP), N = cols * S;
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), h = new Float32Array(N);
  const W = 120, D = 22; const C: Record<number, THREE.Color> = { 1: new THREE.Color("#2fd69a"), 2: new THREE.Color("#ff5f6d"), 3: new THREE.Color("#ffbf3c"), 4: new THREE.Color("#7c8aa8"), 5: new THREE.Color("#2a3550"), 0: new THREE.Color("#1d2638") };
  const H: Record<number, number> = { 1: 1, 2: -1, 3: 0.3, 4: 0, 5: -0.2, 0: -0.2 };
  for (let c = 0; c < cols; c++) for (let s = 0; s < S; s++) {
    // smooth over the votes in this step
    let hv = 0, r = 0, g = 0, b = 0; for (let k = 0; k < STEP; k++) { const code = cells[(c * STEP + k) * S + s] & 7; hv += H[code]; r += C[code].r; g += C[code].g; b += C[code].b; }
    const i = c * S + s; pos[i * 3] = (c / cols - 0.5) * W; pos[i * 3 + 2] = (s / S - 0.5) * D; h[i] = hv / STEP;
    col.set([r / STEP, g / STEP, b / STEP], i * 3);
  }
  const canvas = root.querySelector("canvas")!;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  const scene = new THREE.Scene(); scene.background = new THREE.Color("#0b1020"); scene.fog = new THREE.FogExp2("#0b1020", 0.018);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 300);
  const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("color", new THREE.BufferAttribute(col, 3)); geo.setAttribute("h", new THREE.BufferAttribute(h, 1));
  const mat = new THREE.ShaderMaterial({ uniforms: { time: { value: 0 }, px: { value: 1 }, amp: { value: 0 } }, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float h; uniform float time, px, amp; varying vec3 vC; varying float vA;
      void main(){ vec3 p = position; float w = sin(p.x * .12 - time * .9) * .5 + sin(p.z * .45 + time * .6) * .25;
        p.y = (h * 2.4 + w) * amp; vC = color * (0.75 + .5 * max(h, 0.)); vA = .55 + .45 * abs(h);
        vec4 mv = modelViewMatrix * vec4(p, 1.); gl_PointSize = px * 9.0 / -mv.z * 10.0; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vC; varying float vA; void main(){ float r = length(gl_PointCoord - .5); if (r > .5) discard; gl_FragColor = vec4(vC, smoothstep(.5, .1, r) * vA); }` });
  scene.add(new THREE.Points(geo, mat));
  // year markers
  const labels = root.querySelector<HTMLElement>("[data-labels]")!; const years: [string, number][] = [];
  for (let t = 0; t < T; t++) { const y = V.t[t].slice(0, 4); if (!years.length || years[years.length - 1][0] !== y) years.push([y, t]); }
  labels.innerHTML = years.map(([y]) => `<span>${y}</span>`).join(""); const lab = [...labels.children] as HTMLElement[];
  const when = root.querySelector<HTMLElement>("[data-when]")!;
  const resize = () => { const w = root.clientWidth, hh = root.clientHeight; renderer.setSize(w, hh, false); camera.aspect = w / hh; if (w > 900) camera.setViewOffset(w, hh, -w * 0.12, 0, w, hh); else camera.clearViewOffset(); camera.updateProjectionMatrix(); mat.uniforms.px.value = renderer.getPixelRatio() * (hh / 900); };
  new ResizeObserver(resize).observe(root); resize();
  root.classList.add("ready");
  const t0 = performance.now(), v = new THREE.Vector3();
  const loop = (now: number) => {
    const t = Math.max(0, now - t0) / 1000;
    mat.uniforms.time.value = reduceMotion() ? 0 : t; mat.uniforms.amp.value = reduceMotion() ? 1 : Math.min(1, t / 3) ** 2 * (3 - 2 * Math.min(1, t / 3));
    // glide along the term (35 s per pass), always looking a little ahead
    const u = reduceMotion() ? 0.85 : ((t / 35) % 1), x = (u - 0.5) * W;
    camera.position.set(x - 14, 9 + Math.sin(t * 0.2) * 1.5, 17); camera.lookAt(x + 10, 0, -1);
    const vi = Math.min(T - 1, Math.max(0, Math.round(((x + 8) / W + 0.5) * T))); when.textContent = fmtDay(V.t[vi]);
    years.forEach(([, ti], k) => { v.set((ti / T - 0.5) * W, 0, D / 2 + 1.5).project(camera); lab[k].style.opacity = v.z < 1 && Math.abs(v.x) < 1.1 ? "1" : "0"; lab[k].style.transform = `translate(${((v.x * 0.5 + 0.5) * root.clientWidth).toFixed(0)}px, ${((0.5 - v.y * 0.5) * root.clientHeight).toFixed(0)}px)`; });
    renderer.render(scene, camera); requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
