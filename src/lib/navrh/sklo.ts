// Preview: "Sklenená sála" – 150 glass pebbles laid out as the plenary; each vote tints the glass (mint za, coral
// proti, amber zdržal) in a wave from the rostrum; absent seats stay clear. Refraction, iridescence, soft shadows.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { studio } from "./light";
import { hallSeats } from "../monolit/gl";
import { loadTerm, fmtDay, reduceMotion } from "./data";

const TINT: Record<number, string> = { 1: "#3fe0a8", 2: "#ff6b6b", 3: "#ffc145", 4: "#c9d3e6", 5: "#f4f7fc", 0: "#f4f7fc" };
const LBL = ["", "za", "proti", "zdržal sa", "nehlasoval", "neprítomný"];

export async function startSklo(root: HTMLElement) {
  const { meta, cells, S, T, occAt } = await loadTerm();
  const V = meta.votes;
  const st = studio(root, { shadowSize: 22, ao: false });
  const { scene, camera, composer, renderer } = st;
  // a soft gradient backdrop so the glass has something to bend
  const bg = document.createElement("canvas"); bg.width = 16; bg.height = 512; const g = bg.getContext("2d")!;
  const gr = g.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, "#e9eefb"); gr.addColorStop(0.55, "#f3f1fb"); gr.addColorStop(1, "#fdf4ee"); g.fillStyle = gr; g.fillRect(0, 0, 16, 512);
  const bgt = new THREE.CanvasTexture(bg); bgt.colorSpace = THREE.SRGBColorSpace; scene.background = bgt; scene.fog = null;
  scene.environmentIntensity = 1.0; renderer.toneMappingExposure = 1.05;
  // colourful soft blobs behind the hall: refracted through the glass they give it life
  const blob = (c: string, x: number, y: number, z: number, r: number) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 32), new THREE.MeshBasicMaterial({ color: c })); m.position.set(x, y, z); scene.add(m); return m; };
  const b1 = blob("#c9d5ff", -30, 2, -70, 16), b2 = blob("#ffdbe7", 34, 0, -80, 18), b3 = blob("#d4f5ea", 2, 22, -95, 22);   // far away: only seen bent through the glass
  const RO = 13, seats = hallSeats(S, RO);
  const pos = seats.map((s) => new THREE.Vector3(s.x, 0.62 + s.row * 0.38, -s.y + 4));
  const glass = new THREE.MeshPhysicalMaterial({ transmission: 1, thickness: 0.9, roughness: 0.06, ior: 1.42, iridescence: 0.35, iridescenceIOR: 1.25, clearcoat: 1, clearcoatRoughness: 0.05, attenuationDistance: 1.1, color: "#ffffff" });
  const peb = new THREE.InstancedMesh(new RoundedBoxGeometry(0.98, 0.98, 0.98, 6, 0.42), glass, S);
  peb.castShadow = true; peb.receiveShadow = false;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(RO + 1.4, RO + 1.8, 0.4, 128, 1, false, -Math.PI / 2, Math.PI), new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.35, metalness: 0 }));
  base.position.set(0, 0.2, 4); base.rotation.y = Math.PI; base.receiveShadow = true; scene.add(base);
  scene.add(peb);
  const cur = seats.map(() => new THREE.Color(TINT[0])), from = seats.map(() => new THREE.Color(TINT[0])), to = seats.map(() => new THREE.Color(TINT[0]));
  const lift = new Float32Array(S), liftTo = new Float32Array(S), liftFrom = new Float32Array(S);
  const dist = pos.map((p) => Math.hypot(p.x, p.z - 6));
  const cnt = (t: number, c: number) => { let n = 0; for (let s = 0; s < S; s++) if ((cells[t * S + s] & 7) === c) n++; return n; };
  const recent: number[] = []; for (let t = T - 1; t >= 0 && Date.parse(V.t[T - 1]) - Date.parse(V.t[t]) < 60 * 864e5; t--) if (cnt(t, 1) + cnt(t, 2) > 110) recent.push(t);
  const list = recent.sort((a, b) => Math.abs(cnt(a, 1) - cnt(a, 2)) - Math.abs(cnt(b, 1) - cnt(b, 2))).slice(0, 10).sort((a, b) => a - b);
  const hud = { day: root.querySelector<HTMLElement>("[data-day]")!, title: root.querySelector<HTMLElement>("[data-h]")!, nums: [...root.querySelectorAll<HTMLElement>("[data-n]")], res: root.querySelector<HTMLElement>("[data-res]")!, prog: root.querySelector<HTMLElement>("[data-prog]")! };
  let k = -1, t0 = 0, shown = [0, 0, 0], target = [0, 0, 0], numT = 0; const DUR = reduceMotion() ? 7500 : 6000;
  const next = (now: number) => { k = (k + 1) % list.length; t0 = now; const t = list[k];
    for (let s = 0; s < S; s++) { const c = cells[t * S + s] & 7; from[s].copy(cur[s]); to[s].set(TINT[c]); liftFrom[s] = lift[s]; liftTo[s] = c === 1 ? 0.55 : c === 2 ? 0.0 : c === 3 ? 0.25 : -0.15; }
    hud.day.textContent = `${fmtDay(V.t[t])} · ${V.s[t]}. schôdza`; hud.title.textContent = V.h[t]; target = [cnt(t, 1), cnt(t, 2), cnt(t, 3)]; numT = now;
    hud.res.textContent = V.p[t] === 1 ? "Schválené" : V.p[t] === 0 ? "Neschválené" : ""; hud.res.dataset.r = String(V.p[t]); hud.prog.style.width = `${((k + 1) / list.length) * 100}%`; };
  const tip = root.querySelector<HTMLElement>("[data-tip]")!, ray = new THREE.Raycaster(), mouse = new THREE.Vector2(); let hover: PointerEvent | null = null;
  root.addEventListener("pointermove", (e) => (hover = e)); root.addEventListener("pointerleave", () => { hover = null; tip.hidden = true; });
  const re = () => st.resize(0.15); new ResizeObserver(re).observe(root); re();
  root.classList.add("ready");
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
  const clock0 = performance.now();
  const loop = (now: number) => {
    if (k < 0 || now - t0 > DUR) next(now);
    const e = (now - t0) / 1000, tt = (now - clock0) / 1000;
    for (let s = 0; s < S; s++) {
      const f = Math.min(1, Math.max(0, (e - dist[s] * 0.04) / 0.8)), ff = f * f * (3 - 2 * f);
      cur[s].copy(from[s]).lerp(to[s], ff); lift[s] = liftFrom[s] + (liftTo[s] - liftFrom[s]) * (1 - Math.pow(1 - f, 3));
      const bob = reduceMotion() ? 0 : Math.sin(tt * 1.3 + s * 0.7) * 0.06;
      q.setFromAxisAngle(up, Math.PI / 2 - seats[s].a + (reduceMotion() ? 0 : Math.sin(tt * 0.6 + s) * 0.08));
      p.copy(pos[s]); p.y += lift[s] + bob; m4.compose(p, q, one); peb.setMatrixAt(s, m4); peb.setColorAt(s, cur[s]);
    }
    peb.instanceMatrix.needsUpdate = true; peb.instanceColor!.needsUpdate = true;
    const nf = Math.min(1, (now - numT) / 1200); hud.nums.forEach((el, i) => { const v = Math.round(shown[i] + (target[i] - shown[i]) * (1 - Math.pow(1 - nf, 3))); el.textContent = String(v); if (nf >= 1) shown[i] = target[i]; });
    b1.position.x = -30 + Math.sin(tt * 0.2) * 6; b2.position.y = Math.sin(tt * 0.17) * 5; b3.position.x = 2 + Math.cos(tt * 0.13) * 8;
    const a = reduceMotion() ? 0.25 : 0.25 + Math.sin(tt * 0.07) * 0.35;
    camera.position.set(Math.sin(a) * 31, 17, 9 + Math.cos(a) * 27); camera.lookAt(0, 0.8, -2.5);
    if (hover) { const r = root.getBoundingClientRect(); mouse.set(((hover.clientX - r.left) / r.width) * 2 - 1, -((hover.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(mouse, camera);
      const hit = ray.intersectObject(peb)[0];
      if (hit?.instanceId !== undefined) { const s = hit.instanceId, t = list[k], m = occAt(s, t), c = cells[t * S + s] & 7; tip.innerHTML = `<b>${meta.mps[m]?.[1] ?? ""}</b><span>${meta.clubs[cells[t * S + s] >> 4]?.n ?? ""} · ${LBL[c]}</span>`; tip.hidden = false; tip.style.transform = `translate(${hover.clientX - r.left + 14}px, ${hover.clientY - r.top - 44}px)`; } else tip.hidden = true; }
    composer.render(); requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
