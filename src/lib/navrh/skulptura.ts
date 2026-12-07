// Preview F: "Svetlá skulptúra" – the plenary as a white clay model; for each vote, coloured columns grow out of
// the seats (green za, red proti, amber zdržal), in a wave from the rostrum. Soft daylight, contact shadows.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { studio, VOTE } from "./light";
import { hallSeats } from "../monolit/gl";
import { loadTerm, fmtDay, reduceMotion } from "./data";

const LBL = ["", "za", "proti", "zdržal sa", "nehlasoval", "neprítomný"];
const HEIGHT: Record<number, number> = { 1: 3.2, 2: 3.2, 3: 1.6, 4: 0.5, 5: 0.0, 0: 0.0 };

export async function startSkulptura(root: HTMLElement) {
  const { meta, cells, S, T, occAt } = await loadTerm();
  const V = meta.votes;
  const { scene, camera, composer, resize } = studio(root, { shadowSize: 24 });
  const RO = 14, seats = hallSeats(S, RO);
  const pos = seats.map((s) => new THREE.Vector3(s.x, s.row * 0.42, -s.y + 5));
  // stepped amphitheatre: one white terrace per row
  const clay = new THREE.MeshStandardMaterial({ color: "#fbfcfe", roughness: 0.78 });
  for (let r = 0; r < 7; r++) {
    const rIn = RO * (0.36 + (0.64 * r) / 6) - 0.75, rOut = rIn + 1.5 + (6 - r) * 0.0;
    const sh = new THREE.Shape(); sh.absarc(0, 0, rOut, 0, Math.PI, false); sh.absarc(0, 0, rIn, Math.PI, 0, true);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.42 * (r + 1), bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2, curveSegments: 64 });
    g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, clay); m.position.z = 5; m.castShadow = m.receiveShadow = true; scene.add(m);
  }
  const rostrum = new THREE.Mesh(new RoundedBoxGeometry(2.6, 1.2, 1.2, 4, 0.15), clay); rostrum.position.set(0, 0.6, 7.6); rostrum.castShadow = rostrum.receiveShadow = true; scene.add(rostrum);
  const bench = new THREE.Mesh(new RoundedBoxGeometry(10, 1.6, 1.6, 4, 0.2), clay); bench.position.set(0, 0.8, 10.2); bench.castShadow = bench.receiveShadow = true; scene.add(bench);
  // seats (small white blocks) and vote columns (coloured)
  const seat = new THREE.InstancedMesh(new RoundedBoxGeometry(0.9, 0.5, 0.75, 3, 0.12), clay, S); seat.castShadow = seat.receiveShadow = true;
  const col = new THREE.InstancedMesh(new RoundedBoxGeometry(0.62, 1, 0.62, 3, 0.14), new THREE.MeshStandardMaterial({ roughness: 0.42 }), S); col.castShadow = col.receiveShadow = true;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), sc = new THREE.Vector3(1, 1, 1);
  seats.forEach((s, i) => { q.setFromAxisAngle(up, Math.PI / 2 - s.a); m4.compose(pos[i].clone().add(new THREE.Vector3(0, 0.25 + 0.42 * (s.row + 1) - s.row * 0.42, 0)), q, sc); seat.setMatrixAt(i, m4); col.setColorAt(i, new THREE.Color(VOTE[0])); });
  scene.add(seat, col);

  // votes: the closest of the last ~2 months
  const cnt = (t: number, c: number) => { let n = 0; for (let s = 0; s < S; s++) if ((cells[t * S + s] & 7) === c) n++; return n; };
  const recent: number[] = []; for (let t = T - 1; t >= 0 && Date.parse(V.t[T - 1]) - Date.parse(V.t[t]) < 60 * 864e5; t--) if (cnt(t, 1) + cnt(t, 2) > 110) recent.push(t);
  const list = recent.sort((a, b) => Math.abs(cnt(a, 1) - cnt(a, 2)) - Math.abs(cnt(b, 1) - cnt(b, 2))).slice(0, 10).sort((a, b) => a - b);
  const hud = { day: root.querySelector<HTMLElement>("[data-day]")!, title: root.querySelector<HTMLElement>("[data-h]")!, nums: [...root.querySelectorAll<HTMLElement>("[data-n]")], res: root.querySelector<HTMLElement>("[data-res]")!, prog: root.querySelector<HTMLElement>("[data-prog]")! };
  const hNow = new Float32Array(S), hFrom = new Float32Array(S), hTo = new Float32Array(S); const cNow = seats.map(() => new THREE.Color(VOTE[0])), cTo = seats.map(() => new THREE.Color(VOTE[0]));
  const dist = pos.map((p) => Math.hypot(p.x, p.z - 7.6));
  let k = -1, t0 = 0, shown = [0, 0, 0], target = [0, 0, 0], numT = 0; const DUR = reduceMotion() ? 7000 : 5600;
  const next = (now: number) => {
    k = (k + 1) % list.length; t0 = now; const t = list[k];
    for (let s = 0; s < S; s++) { const c = cells[t * S + s] & 7; hFrom[s] = hNow[s]; hTo[s] = HEIGHT[c]; cTo[s].set(VOTE[c] ?? VOTE[0]); }
    hud.day.textContent = `${fmtDay(V.t[t])} · ${V.s[t]}. schôdza`; hud.title.textContent = V.h[t];
    target = [cnt(t, 1), cnt(t, 2), cnt(t, 3)]; numT = now;
    hud.res.textContent = V.p[t] === 1 ? "Schválené" : V.p[t] === 0 ? "Neschválené" : ""; hud.res.dataset.r = String(V.p[t]);
    hud.prog.style.width = `${((k + 1) / list.length) * 100}%`;
  };
  const tip = root.querySelector<HTMLElement>("[data-tip]")!, ray = new THREE.Raycaster(), mouse = new THREE.Vector2(); let hover: PointerEvent | null = null;
  root.addEventListener("pointermove", (e) => (hover = e)); root.addEventListener("pointerleave", () => { hover = null; tip.hidden = true; });
  const re = () => resize(0.17); new ResizeObserver(re).observe(root); re();
  root.classList.add("ready");
  const clock0 = performance.now();
  const loop = (now: number) => {
    if (k < 0 || now - t0 > DUR) next(now);
    const e = (now - t0) / 1000;
    for (let s = 0; s < S; s++) {
      const f = Math.min(1, Math.max(0, (e - dist[s] * 0.035) / 0.7)), ff = 1 - Math.pow(1 - f, 3);
      // columns sink, change colour at the bottom, then grow again: a visible "vote" per seat
      const down = Math.min(1, f * 2), upp = Math.max(0, f * 2 - 1);
      hNow[s] = f < 0.5 ? hFrom[s] * (1 - down) : hTo[s] * (1 - Math.pow(1 - upp, 3)); void ff;
      if (f >= 0.5) cNow[s].copy(cTo[s]);
      const h = Math.max(0.001, hNow[s]); const st = seats[s];
      q.setFromAxisAngle(up, Math.PI / 2 - st.a); m4.compose(new THREE.Vector3(pos[s].x, 0.42 * (st.row + 1) + 0.5 + h / 2, pos[s].z), q, new THREE.Vector3(1, h, 1)); col.setMatrixAt(s, m4); col.setColorAt(s, cNow[s]);
    }
    col.instanceMatrix.needsUpdate = true; col.instanceColor!.needsUpdate = true;
    const nf = Math.min(1, (now - numT) / 1200); hud.nums.forEach((el, i) => { const v = Math.round(shown[i] + (target[i] - shown[i]) * (1 - Math.pow(1 - nf, 3))); el.textContent = String(v); if (nf >= 1) shown[i] = target[i]; });
    const tt = (now - clock0) / 1000, a = reduceMotion() ? 0.3 : 0.3 + Math.sin(tt * 0.07) * 0.45;
    camera.position.set(Math.sin(a) * 38, 23, 9 + Math.cos(a) * 34); camera.lookAt(0, 1.2, -3);
    if (hover) { const r = root.getBoundingClientRect(); mouse.set(((hover.clientX - r.left) / r.width) * 2 - 1, -((hover.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(mouse, camera);
      const hit = ray.intersectObjects([col, seat])[0];
      if (hit?.instanceId !== undefined) { const s = hit.instanceId, t = list[k], m = occAt(s, t), c = cells[t * S + s] & 7; tip.innerHTML = `<b>${meta.mps[m]?.[1] ?? ""}</b><span>${meta.clubs[cells[t * S + s] >> 4]?.n ?? ""} · <i style="color:${VOTE[c]}">${LBL[c]}</i></span>`; tip.hidden = false; tip.style.transform = `translate(${hover.clientX - r.left + 14}px, ${hover.clientY - r.top - 44}px)`; } else tip.hidden = true; }
    composer.render(); requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
