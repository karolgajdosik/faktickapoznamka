// Preview D: "Mapa Slovenska" – a white relief-like map of the 8 regions; every MP rises as a pin from the town
// they live in, in the colour of their club. Then the map walks through the clubs one by one.
import * as THREE from "three";
import { studio, project, CLUBS, ease } from "./light";
import { reduceMotion } from "./data";

type Geo = { regions: { n: string; r: number[][][] }[]; mps: [string, string, number, number, number, string][]; clubs: string[] };
const CITIES: [string, number, number][] = [["Bratislava", 17.107, 48.148], ["Košice", 21.258, 48.716], ["Žilina", 18.739, 49.223], ["Banská Bystrica", 19.146, 48.736], ["Prešov", 21.239, 49.0], ["Nitra", 18.087, 48.309], ["Trnava", 17.587, 48.377], ["Trenčín", 18.044, 48.894]];

export async function startMapa(root: HTMLElement) {
  const geo: Geo = await fetch("/navrh/geo.json").then((r) => r.json());
  const { scene, camera, composer, resize } = studio(root, { shadowSize: 26 });
  // ---- regions as white slabs with engraved borders ----
  const clay = new THREE.MeshStandardMaterial({ color: "#fbfcfe", roughness: 0.82, metalness: 0 });
  const borderMat = new THREE.LineBasicMaterial({ color: "#b9c3d6" });
  for (const reg of geo.regions) for (const ring of reg.r) {
    const sh = new THREE.Shape(ring.map(([lo, la]) => { const [x, y] = project(lo, la); return new THREE.Vector2(x, -y); }));
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.7, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 2 });
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, clay); m.castShadow = true; m.receiveShadow = true; scene.add(m);
    const pts = ring.map(([lo, la]) => { const [x, z] = project(lo, la); return new THREE.Vector3(x, 0.79, z); });
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), borderMat));
  }
  // ---- MP pins, clustered by town on a golden-angle spiral ----
  const byTown = new Map<string, number[]>(); geo.mps.forEach((m, i) => { const k = `${m[3]},${m[4]}`; (byTown.get(k) ?? byTown.set(k, []).get(k)!).push(i); });
  const N = geo.mps.length, base = new Float32Array(N * 2), color: THREE.Color[] = [];
  for (const ids of byTown.values()) ids.forEach((i, k) => { const m = geo.mps[i]; const [x, z] = project(m[3], m[4]); const r = 0.36 * Math.sqrt(k), a = k * 2.39996; base[i * 2] = x + r * Math.cos(a); base[i * 2 + 1] = z + r * Math.sin(a); });
  geo.mps.forEach((m) => color.push(new THREE.Color(m[2] < 0 ? "#a3abba" : CLUBS[m[2] % 7])));
  const pin = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.15, 1.5, 6, 14), new THREE.MeshStandardMaterial({ roughness: 0.38, metalness: 0.05 }), N);
  pin.castShadow = true; pin.receiveShadow = true; geo.mps.forEach((_, i) => pin.setColorAt(i, color[i])); scene.add(pin);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  const minX = Math.min(...geo.mps.map((m) => m[3]));
  // ---- labels ----
  const labels = root.querySelector<HTMLElement>("[data-labels]")!;
  labels.innerHTML = CITIES.map((c) => `<span>${c[0]}</span>`).join("");
  const labelEls = [...labels.children] as HTMLElement[];
  const cap = root.querySelector<HTMLElement>("[data-cap]")!, big = root.querySelector<HTMLElement>("[data-big]")!;
  // club tour: largest clubs first
  const counts = new Map<number, number>(); geo.mps.forEach((m) => counts.set(m[2], (counts.get(m[2]) ?? 0) + 1));
  const tour = [...counts.entries()].filter(([c]) => c >= 0).sort((a, b) => b[1] - a[1]).map(([c]) => c);
  const townsOf = (c: number) => { const t = new Map<string, number>(); geo.mps.forEach((m) => { if (m[2] === c) t.set(m[5], (t.get(m[5]) ?? 0) + 1); }); return [...t.entries()].sort((a, b) => b[1] - a[1]); };
  const sk = (n: number, a: string, b: string, c: string) => (n === 1 ? a : n < 5 ? b : c);

  // ---- hover ----
  const tip = root.querySelector<HTMLElement>("[data-tip]")!, ray = new THREE.Raycaster(), mouse = new THREE.Vector2(); let hover: PointerEvent | null = null;
  root.addEventListener("pointermove", (e) => (hover = e)); root.addEventListener("pointerleave", () => { hover = null; tip.hidden = true; });

  const re = () => resize(0.12); new ResizeObserver(re).observe(root); re();
  root.classList.add("ready");
  const t0 = performance.now(), RISE = reduceMotion() ? 0 : 3200, STEP = 4200;
  const hAt = new Float32Array(N).fill(reduceMotion() ? 1 : 0);
  const loop = (now: number) => {
    const t = Math.max(0, now - t0);
    // phase 1: rise west -> east; phase 2: club tour
    const phase = t < RISE + 1200 ? -1 : Math.floor((t - RISE - 1200) / STEP) % (tour.length + 1);
    const focus = phase >= 0 && phase < tour.length ? tour[phase] : null;
    for (let i = 0; i < N; i++) {
      const m = geo.mps[i]; const delay = ((m[3] - minX) / 6) * (RISE * 0.6);
      const rise = RISE ? ease(Math.min(1, Math.max(0, (t - delay) / 900))) : 1;
      const target = focus === null ? 1 : m[2] === focus ? 1.25 : 0.22;
      hAt[i] += (target * rise - hAt[i]) * 0.12;
      const h = Math.max(0.001, hAt[i]);
      v.set(base[i * 2], 0.78 + (1.6 * h), base[i * 2 + 1]); sc.set(1.15, h * 1.8, 1.15); m4.compose(v, q, sc); pin.setMatrixAt(i, m4);
    }
    pin.instanceMatrix.needsUpdate = true;
    if (phase === -1) { big.textContent = `${N} poslancov`; cap.textContent = "Každý stĺpik je poslanec v obci, kde žije. Farba je klub."; }
    else if (focus !== null) { const n = counts.get(focus)!, tw = townsOf(focus).slice(0, 3).map(([o, c]) => (c > 1 ? `${o} (${c})` : o)).join(", "); big.textContent = geo.clubs[focus]; cap.textContent = `${n} ${sk(n, "poslanec", "poslanci", "poslancov")}, najviac z: ${tw}`; big.style.color = CLUBS[focus % 7]; }
    else { big.textContent = "Všetky kluby"; big.style.color = ""; cap.textContent = "Volí sa v jednom celoslovenskom obvode, no poslanci žijú takto."; }
    if (focus === null && phase !== -1) big.style.color = "";
    if (phase === -1) big.style.color = "";
    // camera: slow drift
    const tt = t / 1000, a = reduceMotion() ? 0 : Math.sin(tt * 0.08) * 0.22;
    camera.position.set(Math.sin(a) * 34, 31, 27 + Math.cos(a) * 6); camera.lookAt(1.2, 0, 1.2);
    // labels
    CITIES.forEach((c, k) => { const [x, z] = project(c[1], c[2]); const p = new THREE.Vector3(x, 0.8, z + 0.9).project(camera);
      labelEls[k].style.transform = `translate(${((p.x * 0.5 + 0.5) * root.clientWidth).toFixed(1)}px, ${((0.5 - p.y * 0.5) * root.clientHeight).toFixed(1)}px) translate(-50%, 0)`; });
    if (hover) { const r = root.getBoundingClientRect(); mouse.set(((hover.clientX - r.left) / r.width) * 2 - 1, -((hover.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(mouse, camera); const hit = ray.intersectObject(pin)[0];
      if (hit?.instanceId !== undefined) { const m = geo.mps[hit.instanceId]; tip.innerHTML = `<b>${m[1]}</b><span>${m[5]} · ${m[2] < 0 ? "nezaradený" : geo.clubs[m[2]]}</span>`; tip.hidden = false; tip.style.transform = `translate(${hover.clientX - r.left + 14}px, ${hover.clientY - r.top - 44}px)`; } else tip.hidden = true; }
    composer.render(); requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
