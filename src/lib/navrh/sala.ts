// Preview A: "Živá sála" – the plenary hall at night, 150 seats as lights; votes replay as a wave of light.
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { hallSeats } from "../monolit/gl";
import { loadTerm, fmtDay, reduceMotion, clubHex } from "./data";

const COL: Record<number, THREE.Color> = {
  1: new THREE.Color("#2ee59d"), 2: new THREE.Color("#ff4d63"), 3: new THREE.Color("#ffc23d"),
  4: new THREE.Color("#6a7590"), 5: new THREE.Color("#25304a"), 0: new THREE.Color("#1a2236"),
};
const LBL = ["", "Za", "Proti", "Zdržal sa", "Nehlasoval", "Neprítomný"];

export async function startSala(root: HTMLElement) {
  const { meta, cells, S, T, occAt } = await loadTerm();
  const V = meta.votes;
  const canvas = root.querySelector("canvas")!;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene(); scene.background = new THREE.Color("#05070c"); scene.fog = new THREE.FogExp2("#05070c", 0.022);
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 400);

  // ---- hall: raked rows on the floor, podium at the front ----
  const RO = 14, seats = hallSeats(S, RO);
  const pos = seats.map((s) => new THREE.Vector3(s.x, 0.35 + s.row * 0.62, -s.y + 4));
  const desk = new THREE.InstancedMesh(new THREE.BoxGeometry(1.05, 0.5, 0.7), new THREE.MeshStandardMaterial({ color: "#1a2130", roughness: 0.45, metalness: 0.6 }), S);
  const light = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.26, 0.26, 0.08, 24), new THREE.MeshBasicMaterial({ toneMapped: false }), S);
  const halo = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.7, 1.7), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, map: glowTex() }), S);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  seats.forEach((s, i) => {
    q.setFromAxisAngle(up, Math.PI / 2 - s.a);
    m4.compose(pos[i], q, new THREE.Vector3(1, 1, 1)); desk.setMatrixAt(i, m4);
    m4.compose(pos[i].clone().add(new THREE.Vector3(0, 0.3, 0)), q, new THREE.Vector3(1, 1, 1)); light.setMatrixAt(i, m4);
    m4.compose(pos[i].clone().add(new THREE.Vector3(0, 0.36, 0)), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2), new THREE.Vector3(1, 1, 1)); halo.setMatrixAt(i, m4);
    light.setColorAt(i, COL[0]); halo.setColorAt(i, COL[0]);
  });
  scene.add(desk, light, halo);
  // row light strips (architecture)
  for (let r = 0; r < 7; r++) {
    const rr = RO * (0.36 + (0.64 * r) / 6) + 0.75, pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 96; k++) { const a = (Math.PI * k) / 96; pts.push(new THREE.Vector3(rr * Math.cos(a), 0.06 + r * 0.62, -rr * Math.sin(a) + 4)); }
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: "#3c5590", transparent: true, opacity: 0.8 })));
  }
  // podium and the presidium
  const podium = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.1, 1), new THREE.MeshStandardMaterial({ color: "#20293b", roughness: 0.3, metalness: 0.7 }));
  podium.position.set(0, 0.55, 6.2); scene.add(podium);
  const pres = new THREE.Mesh(new THREE.BoxGeometry(9, 1.6, 1.2), new THREE.MeshStandardMaterial({ color: "#161d2b", roughness: 0.4, metalness: 0.6 }));
  pres.position.set(0, 0.8, 8.6); scene.add(pres);
  // mirror floor under a dark glaze
  const mirror = new Reflector(new THREE.PlaneGeometry(120, 120), { textureWidth: 1024, textureHeight: 1024, color: 0x6a7080 });
  mirror.rotation.x = -Math.PI / 2; scene.add(mirror);
  const glaze = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshBasicMaterial({ color: "#05070c", transparent: true, opacity: 0.62 }));
  glaze.rotation.x = -Math.PI / 2; glaze.position.y = 0.01; scene.add(glaze);
  scene.add(new THREE.HemisphereLight("#9fb6ff", "#05070c", 0.55));
  const key = new THREE.DirectionalLight("#cfe0ff", 1.4); key.position.set(-8, 18, 16); scene.add(key);
  // dust in the air
  const dust = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(Array.from({ length: 1800 }, (_, i) => (i % 3 === 1 ? Math.random() * 12 : (Math.random() - 0.5) * 44)), 3)),
    new THREE.PointsMaterial({ color: "#9db7ff", size: 0.05, transparent: true, opacity: 0.45, depthWrite: false }));
  scene.add(dust);

  // ---- post-processing ----
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 1.15, 0.65, 0.18); composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // ---- the show: votes of the latest sitting day ----
  // the most contested sitting day of the last ~60 days: the sum of the smaller side (za vs proti) over its votes
  const byDay = new Map<string, number[]>();
  for (let t = T - 1; t >= 0 && Date.parse(V.t[T - 1]) - Date.parse(V.t[t]) < 60 * 864e5; t--) { const d = V.t[t].slice(0, 10); (byDay.get(d) ?? byDay.set(d, []).get(d)!).unshift(t); }
  let bestDay = V.t[T - 1].slice(0, 10), bestScore = -1;
  for (const [d, ts] of byDay) { const sc = ts.reduce((a, t) => a + Math.min(countOf(t, 1), countOf(t, 2)), 0) / Math.sqrt(ts.length); if (sc > bestScore && ts.length >= 4) { bestScore = sc; bestDay = d; } }
  const list = (byDay.get(bestDay) ?? []).filter((t) => S - countOf(t, 0) - countOf(t, 5) > 20).sort((a, b) => Math.min(countOf(b, 1), countOf(b, 2)) - Math.min(countOf(a, 1), countOf(a, 2))).slice(0, 14).sort((a, b) => a - b);
  const first = list[0];
  function countOf(t: number, code: number) { let n = 0; for (let s = 0; s < S; s++) if ((cells[t * S + s] & 7) === code) n++; return n; }
  const hud = { title: root.querySelector<HTMLElement>("[data-h]")!, za: root.querySelector<HTMLElement>("[data-za]")!, proti: root.querySelector<HTMLElement>("[data-proti]")!, zd: root.querySelector<HTMLElement>("[data-zd]")!, res: root.querySelector<HTMLElement>("[data-res]")!, day: root.querySelector<HTMLElement>("[data-day]")!, prog: root.querySelector<HTMLElement>("[data-prog]")! };
  hud.day.textContent = `${fmtDay(V.t[first])} · ${list.length} hlasovaní`;
  const cur = seats.map(() => COL[0].clone()), from = seats.map(() => COL[0].clone()), to = seats.map(() => COL[0].clone());
  const dist = pos.map((p) => Math.hypot(p.x, p.z - 6.2));
  let k = -1, t0 = 0; const DUR = reduceMotion() ? 6000 : 5200;
  const tween = (a: number, b: number, d = 900) => { const st = performance.now(); const el = [hud.za, hud.proti, hud.zd]; const A = el.map((e) => Number(e.dataset.v || 0)); void a; void b;
    return (vals: number[]) => { const f = Math.min(1, (performance.now() - st) / d); el.forEach((e, i) => { const v = Math.round(A[i] + (vals[i] - A[i]) * (1 - Math.pow(1 - f, 3))); e.textContent = String(v); if (f >= 1) e.dataset.v = String(vals[i]); }); return f < 1; }; };
  let counter: ((v: number[]) => boolean) | null = null, counts = [0, 0, 0];
  function next(now: number) {
    k = (k + 1) % list.length; t0 = now; const t = list[k];
    for (let s = 0; s < S; s++) { from[s].copy(cur[s]); to[s].copy(COL[cells[t * S + s] & 7]); }
    hud.title.textContent = V.h[t]; const p = V.p[t];
    hud.res.textContent = p === 1 ? "Schválené" : p === 0 ? "Neschválené" : ""; hud.res.dataset.r = String(p);
    counts = [countOf(t, 1), countOf(t, 2), countOf(t, 3)]; counter = tween(0, 0);
    hud.prog.style.width = `${((k + 1) / list.length) * 100}%`;
    root.dataset.vote = String(V.id[t]);
  }

  // ---- hover: who sits where ----
  const tip = root.querySelector<HTMLElement>("[data-tip]")!, ray = new THREE.Raycaster(), mouse = new THREE.Vector2(); let hoverAt: PointerEvent | null = null;
  canvas.addEventListener("pointermove", (e) => { hoverAt = e; });
  canvas.addEventListener("pointerleave", () => { hoverAt = null; tip.hidden = true; });

  // ---- loop ----
  const resize = () => { const w = root.clientWidth, h = root.clientHeight; renderer.setSize(w, h, false); composer.setSize(w, h); bloom.setSize(w, h); camera.aspect = w / h;
    if (w > 900) camera.setViewOffset(w, h, -w * 0.13, -h * 0.03, w, h); else camera.clearViewOffset(); camera.updateProjectionMatrix(); };
  new ResizeObserver(resize).observe(root); resize();
  const clock0 = performance.now();
  root.classList.add("ready");
  const loop = (now: number) => {
    if (k < 0 || now - t0 > DUR) next(now);
    const e = (now - t0) / 1000;
    for (let s = 0; s < S; s++) {
      const f = Math.min(1, Math.max(0, (e - dist[s] * 0.045) / 0.55)), ff = f * f * (3 - 2 * f);
      cur[s].copy(from[s]).lerp(to[s], ff);
      const flash = Math.max(0, 1 - Math.abs(e - dist[s] * 0.045 - 0.25) / 0.25) * 0.9;   // the passing wave
      const c = cur[s].clone().multiplyScalar(1.6 + flash * 2.2);
      light.setColorAt(s, c); halo.setColorAt(s, cur[s].clone().multiplyScalar(0.55 + flash));
    }
    light.instanceColor!.needsUpdate = true; halo.instanceColor!.needsUpdate = true;
    if (counter && !counter(counts)) counter = null;
    const tt = (now - clock0) / 1000, ang = reduceMotion() ? 0.35 : 0.35 + Math.sin(tt * 0.07) * 0.55;
    camera.position.set(Math.sin(ang) * 31, 12.5 + Math.sin(tt * 0.05) * 1.5, 4 + Math.cos(ang) * 31); camera.lookAt(0, 1.2, -5);
    dust.rotation.y = tt * 0.01;
    if (hoverAt) {
      const r = canvas.getBoundingClientRect(); mouse.set(((hoverAt.clientX - r.left) / r.width) * 2 - 1, -((hoverAt.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(mouse, camera); const hit = ray.intersectObject(desk)[0];
      if (hit && hit.instanceId !== undefined) { const s = hit.instanceId, t = list[k], m = occAt(s, t), c = cells[t * S + s];
        tip.innerHTML = `<b>${meta.mps[m]?.[1] ?? ""}</b><span>${meta.clubs[c >> 4]?.n ?? ""} · <i style="color:${"#" + COL[c & 7].getHexString()}">${LBL[c & 7]}</i></span>`;
        tip.hidden = false; tip.style.transform = `translate(${hoverAt.clientX - r.left + 14}px, ${hoverAt.clientY - r.top - 44}px)`; } else tip.hidden = true;
    }
    composer.render();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  void clubHex;
}

function glowTex() {
  const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d")!;
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.25, "rgba(255,255,255,.35)"); g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
