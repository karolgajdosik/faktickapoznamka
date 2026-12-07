// Preview G: "Budova parlamentu" – a white diorama of the castle hill in Bratislava: the castle, the National Council
// building with 150 windows (one per MP, clubs as vertical bands), the Danube and the SNP bridge. The windows light up
// with each vote.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { studio, VOTE } from "./light";
import { loadTerm, fmtDay, reduceMotion } from "./data";

const LBL = ["", "za", "proti", "zdržal sa", "nehlasoval", "neprítomný"];
export async function startBudova(root: HTMLElement) {
  const { meta, cells, S, T, occAt } = await loadTerm();
  const V = meta.votes;
  const { scene, camera, composer, resize, sun } = studio(root, { shadowSize: 34 });
  sun.position.set(-26, 40, 30);
  const white = new THREE.MeshStandardMaterial({ color: "#fbfcfe", roughness: 0.8 });
  const roof = new THREE.MeshStandardMaterial({ color: "#d9774f", roughness: 0.7 });
  const green = new THREE.MeshStandardMaterial({ color: "#a9c9a0", roughness: 0.9 });
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, ry = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = o.receiveShadow = true; scene.add(o); return o; };
  // castle hill: a stepped plateau above the river bank
  add(new RoundedBoxGeometry(46, 3, 18, 4, 0.6), white, -2, 1.5, -5);
  add(new RoundedBoxGeometry(56, 0.6, 30, 4, 0.25), white, 0, 0.3, 0);
  // the castle: four wings around a courtyard, corner towers with roofs
  const cx = -11, cz = -7;
  add(new THREE.BoxGeometry(9, 4.2, 1.6), white, cx, 5.1, cz - 2.6); add(new THREE.BoxGeometry(9, 4.2, 1.6), white, cx, 5.1, cz + 2.6);
  add(new THREE.BoxGeometry(1.6, 4.2, 3.6), white, cx - 3.7, 5.1, cz); add(new THREE.BoxGeometry(1.6, 4.2, 3.6), white, cx + 3.7, 5.1, cz);
  for (const [dx, dz] of [[-4.2, -3.1], [4.2, -3.1], [-4.2, 3.1], [4.2, 3.1]]) { add(new THREE.BoxGeometry(2, 5.6, 2), white, cx + dx, 5.8, cz + dz); add(new THREE.ConeGeometry(1.55, 1.6, 4), roof, cx + dx, 9.4, cz + dz, Math.PI / 4); }
  const hip = new THREE.CylinderGeometry(0.01, 1.4, 1.3, 4, 1); hip.rotateY(Math.PI / 4);
  for (const [w, d, x, z] of [[8.4, 1, cx, cz - 2.6], [8.4, 1, cx, cz + 2.6]]) { const g = new THREE.BoxGeometry(w, 0.9, d + 0.8); add(g, roof, x, 7.65, z); }
  for (const [x, z] of [[cx - 3.7, cz], [cx + 3.7, cz]]) add(new THREE.BoxGeometry(1.6, 0.9, 3.6), roof, x, 7.65, z);
  // National Council building: long modern block with vertical fins; 150 windows on the river facade
  const bx = 7, bz = -4.2, W = 20, H = 4.6, D = 5;
  add(new RoundedBoxGeometry(W, H, D, 2, 0.08), white, bx, 3 + H / 2, bz);
  add(new RoundedBoxGeometry(W + 1.2, 0.35, D + 1.2, 2, 0.08), white, bx, 3 + H + 0.17, bz);
  const COLS = 30, ROWS = 5, ww = (W - 1.4) / COLS, wh = (H - 0.9) / ROWS;
  const win = new THREE.InstancedMesh(new THREE.BoxGeometry(ww * 0.62, wh * 0.72, 0.12), new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.0 }), S);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
  const wpos: THREE.Vector3[] = [];
  for (let i = 0; i < S; i++) { const c = Math.floor(i / ROWS), r = ROWS - 1 - (i % ROWS); const p = new THREE.Vector3(bx - W / 2 + 0.7 + ww * (c + 0.5), 3 + 0.55 + wh * (r + 0.5), bz + D / 2 + 0.03); wpos.push(p); m4.compose(p, q, one); win.setMatrixAt(i, m4); win.setColorAt(i, new THREE.Color(VOTE[0])); }
  win.castShadow = false; win.receiveShadow = true; scene.add(win);
  for (let c = 0; c <= COLS; c++) add(new THREE.BoxGeometry(0.1, H - 0.5, 0.35), white, bx - W / 2 + 0.7 + ww * c, 3 + H / 2, bz + D / 2 + 0.12);
  // flag
  add(new THREE.CylinderGeometry(0.06, 0.06, 6, 8), white, bx + W / 2 + 2, 6, bz + 2);
  const flag = new THREE.Group(); [["#ffffff", 0.66], ["#1c4fb3", 0.33], ["#d6202f", 0]].forEach(([c, y]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(2, 0.42, 0.04), new THREE.MeshStandardMaterial({ color: c as string, roughness: 0.6 })); m.position.set(1, Number(y) * 1.26, 0); flag.add(m); });
  flag.position.set(bx + W / 2 + 2, 7.6, bz + 2); scene.add(flag);
  // trees on the hill
  const tree = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.75, 1), green, 46); tree.castShadow = true;
  for (let i = 0; i < 46; i++) { const x = -22 + Math.random() * 44, z = -12 + Math.random() * 6; if (x > -17 && x < -4 && z > -11) { i--; continue; } m4.compose(new THREE.Vector3(x, 3.6 + Math.random() * 0.4, z + (Math.random() < 0.5 ? 0 : 9.2)), q, new THREE.Vector3(1, 1.1 + Math.random() * 0.5, 1)); tree.setMatrixAt(i, m4); }
  scene.add(tree);
  // the Danube and the SNP bridge ("UFO")
  const river = new THREE.Mesh(new THREE.PlaneGeometry(140, 9), new THREE.MeshStandardMaterial({ color: "#b8d4ec", roughness: 0.15, metalness: 0.1 })); river.rotation.x = -Math.PI / 2; river.position.set(0, 0.62, 10); river.receiveShadow = true; scene.add(river);
  const deck = add(new THREE.BoxGeometry(2.2, 0.5, 26), white, 24, 1.6, 9); void deck;
  const leg = new THREE.CylinderGeometry(0.28, 0.4, 13, 10);
  for (const dx of [-1.1, 1.1]) { const l = add(leg, white, 24 + dx * 1.4, 7.4, 1.6); l.rotation.x = -0.32; l.rotation.z = dx * 0.07; }
  add(new THREE.CylinderGeometry(2.1, 1.4, 1.1, 32), white, 24, 13.6, -0.45);
  const cab = new THREE.LineBasicMaterial({ color: "#9fb0c8" });
  for (let k = 1; k <= 6; k++) for (const dx of [-0.8, 0.8]) scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(24 + dx, 12.6, -0.1), new THREE.Vector3(24 + dx, 1.85, 4 + k * 2.6)]), cab));

  // ---- the vote replay on the windows ----
  const cnt = (t: number, c: number) => { let n = 0; for (let s = 0; s < S; s++) if ((cells[t * S + s] & 7) === c) n++; return n; };
  const recent: number[] = []; for (let t = T - 1; t >= 0 && Date.parse(V.t[T - 1]) - Date.parse(V.t[t]) < 60 * 864e5; t--) if (cnt(t, 1) + cnt(t, 2) > 110) recent.push(t);
  const list = recent.sort((a, b) => Math.abs(cnt(a, 1) - cnt(a, 2)) - Math.abs(cnt(b, 1) - cnt(b, 2))).slice(0, 10).sort((a, b) => a - b);
  const hud = { day: root.querySelector<HTMLElement>("[data-day]")!, title: root.querySelector<HTMLElement>("[data-h]")!, nums: [...root.querySelectorAll<HTMLElement>("[data-n]")], res: root.querySelector<HTMLElement>("[data-res]")!, prog: root.querySelector<HTMLElement>("[data-prog]")! };
  const cur = wpos.map(() => new THREE.Color(VOTE[0])), from = wpos.map(() => new THREE.Color(VOTE[0])), to = wpos.map(() => new THREE.Color(VOTE[0]));
  let k = -1, t0 = 0, shown = [0, 0, 0], target = [0, 0, 0], numT = 0; const DUR = reduceMotion() ? 7000 : 5200;
  const next = (now: number) => { k = (k + 1) % list.length; t0 = now; const t = list[k];
    for (let s = 0; s < S; s++) { from[s].copy(cur[s]); to[s].set(VOTE[cells[t * S + s] & 7] ?? VOTE[0]); }
    hud.day.textContent = `${fmtDay(V.t[t])} · ${V.s[t]}. schôdza`; hud.title.textContent = V.h[t]; target = [cnt(t, 1), cnt(t, 2), cnt(t, 3)]; numT = now;
    hud.res.textContent = V.p[t] === 1 ? "Schválené" : V.p[t] === 0 ? "Neschválené" : ""; hud.res.dataset.r = String(V.p[t]); hud.prog.style.width = `${((k + 1) / list.length) * 100}%`; };
  const tip = root.querySelector<HTMLElement>("[data-tip]")!, ray = new THREE.Raycaster(), mouse = new THREE.Vector2(); let hover: PointerEvent | null = null;
  root.addEventListener("pointermove", (e) => (hover = e)); root.addEventListener("pointerleave", () => { hover = null; tip.hidden = true; });
  const re = () => resize(0.16); new ResizeObserver(re).observe(root); re();
  root.classList.add("ready");
  const clock0 = performance.now();
  const loop = (now: number) => {
    if (k < 0 || now - t0 > DUR) next(now);
    const e = (now - t0) / 1000;
    for (let s = 0; s < S; s++) { const c = Math.floor(s / ROWS); const f = Math.min(1, Math.max(0, (e - c * 0.035) / 0.5)); cur[s].copy(from[s]).lerp(to[s], f * f * (3 - 2 * f)); win.setColorAt(s, cur[s]); }
    win.instanceColor!.needsUpdate = true;
    const nf = Math.min(1, (now - numT) / 1200); hud.nums.forEach((el, i) => { const v = Math.round(shown[i] + (target[i] - shown[i]) * (1 - Math.pow(1 - nf, 3))); el.textContent = String(v); if (nf >= 1) shown[i] = target[i]; });
    flag.rotation.y = Math.sin(now / 900) * 0.12;
    const tt = (now - clock0) / 1000, a = reduceMotion() ? 0.25 : 0.25 + Math.sin(tt * 0.06) * 0.35;
    camera.position.set(6 + Math.sin(a) * 58, 27, 8 + Math.cos(a) * 52); camera.lookAt(8, 3, -1);
    if (hover) { const r = root.getBoundingClientRect(); mouse.set(((hover.clientX - r.left) / r.width) * 2 - 1, -((hover.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(mouse, camera);
      const hit = ray.intersectObject(win)[0];
      if (hit?.instanceId !== undefined) { const s = hit.instanceId, t = list[k], m = occAt(s, t), c = cells[t * S + s] & 7; tip.innerHTML = `<b>${meta.mps[m]?.[1] ?? ""}</b><span>${meta.clubs[cells[t * S + s] >> 4]?.n ?? ""} · <i style="color:${VOTE[c]}">${LBL[c]}</i></span>`; tip.hidden = false; tip.style.transform = `translate(${hover.clientX - r.left + 14}px, ${hover.clientY - r.top - 44}px)`; } else tip.hidden = true; }
    composer.render(); requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
