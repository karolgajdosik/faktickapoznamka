// Preview: "3D čísla" – the result of each vote as big extruded chrome numerals (za : proti) on a bright stage.
// When the next vote comes, every digit flips over to its new value like a split-flap board.
import * as THREE from "three";
import { FontLoader, type Font } from "three/examples/jsm/loaders/FontLoader.js";
import { TextGeometry } from "three/examples/jsm/geometries/TextGeometry.js";
import { studio } from "./light";
import { loadTerm, fmtDay, reduceMotion } from "./data";

export async function startCisla(root: HTMLElement) {
  const [{ meta, cells, S, T }, font] = await Promise.all([loadTerm(), new FontLoader().loadAsync("/globe/digits.json") as Promise<Font>]);
  const V = meta.votes;
  const st = studio(root, { shadowSize: 18 }); const { scene, camera, composer, renderer, sun } = st;
  scene.environmentIntensity = 1.25; renderer.toneMappingExposure = 1.05; sun.position.set(-10, 22, 18);
  const geoCache = new Map<string, THREE.BufferGeometry>();
  const glyph = (ch: string) => { if (!geoCache.has(ch)) { const g = new TextGeometry(ch, { font, size: 3.4, depth: 1.1, curveSegments: 10, bevelEnabled: true, bevelThickness: 0.14, bevelSize: 0.09, bevelSegments: 5 }); g.computeBoundingBox(); const bb = g.boundingBox!; g.translate(-(bb.max.x + bb.min.x) / 2, 0, -0.55); geoCache.set(ch, g); } return geoCache.get(ch)!; };
  const chrome = (c: string) => new THREE.MeshPhysicalMaterial({ color: c, metalness: 0.9, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.3 });
  const mZa = chrome("#21b884"), mProti = chrome("#e5484d"), mGray = chrome("#c3cad8");
  // slots: [za digits] : [proti digits]; each slot keeps a pivot that flips
  type Slot = { pivot: THREE.Group; mesh: THREE.Mesh; ch: string; next: string; t0: number };
  const slots: Slot[] = []; const W = 2.55;
  const layout = [-3 * W - 0.6, -2 * W - 0.6, -1 * W - 0.6, 0, W + 0.6, 2 * W + 0.6, 3 * W + 0.6];
  layout.forEach((x, i) => { const pivot = new THREE.Group(); pivot.position.set(x, 1.9, 0); const mesh = new THREE.Mesh(glyph(i === 3 ? ":" : " "), i < 3 ? mZa : i > 3 ? mProti : mGray); mesh.position.y = -1.7; mesh.castShadow = mesh.receiveShadow = true; pivot.add(mesh); scene.add(pivot); slots.push({ pivot, mesh, ch: " ", next: " ", t0: 0 }); });
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(22, 0.25, 4.5), new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.4 })); plinth.position.y = 0.12; plinth.receiveShadow = true; void plinth;   // digits stand on the page itself (shadow only)
  const cnt = (t: number, c: number) => { let n = 0; for (let s = 0; s < S; s++) if ((cells[t * S + s] & 7) === c) n++; return n; };
  const recent: number[] = []; for (let t = T - 1; t >= 0 && Date.parse(V.t[T - 1]) - Date.parse(V.t[t]) < 60 * 864e5; t--) if (cnt(t, 1) + cnt(t, 2) > 60) recent.push(t);
  const list = recent.sort((a, b) => Math.abs(cnt(a, 1) - cnt(a, 2)) - Math.abs(cnt(b, 1) - cnt(b, 2))).slice(0, 12).sort((a, b) => a - b);
  const hud = { day: root.querySelector<HTMLElement>("[data-day]")!, title: root.querySelector<HTMLElement>("[data-h]")!, res: root.querySelector<HTMLElement>("[data-res]")!, prog: root.querySelector<HTMLElement>("[data-prog]")! };
  let k = -1, tv = 0; const DUR = reduceMotion() ? 7000 : 5200;
  const next = (now: number) => { k = (k + 1) % list.length; tv = now; const t = list[k];
    const za = String(cnt(t, 1)).padStart(3, " "), pr = String(cnt(t, 2)).padEnd(3, " ");
    const chars = [...za, ":", ...pr]; chars.forEach((c, i) => { if (slots[i].ch !== c) { slots[i].next = c; slots[i].t0 = now + i * 90; } });
    hud.day.textContent = `${fmtDay(V.t[t])} · ${V.s[t]}. schôdza`; hud.title.textContent = V.h[t];
    hud.res.textContent = V.p[t] === 1 ? "Schválené" : V.p[t] === 0 ? "Neschválené" : ""; hud.res.dataset.r = String(V.p[t]); hud.prog.style.width = `${((k + 1) / list.length) * 100}%`; };
  const re = () => st.resize(0.1); new ResizeObserver(re).observe(root); re();
  root.classList.add("ready");
  const clock0 = performance.now();
  const loop = (now: number) => {
    if (k < 0 || now - tv > DUR) next(now);
    for (const s of slots) {
      if (s.next === s.ch || now < s.t0) continue;
      const f = Math.min(1, (now - s.t0) / 700);
      // flip forward: first half rotates the old digit away, second half brings the new one in
      if (f < 0.5) s.pivot.rotation.x = -f * Math.PI;
      else { if (s.mesh.geometry !== glyph(s.next)) s.mesh.geometry = glyph(s.next); s.pivot.rotation.x = (1 - f) * Math.PI; }
      if (f >= 1) { s.ch = s.next; s.pivot.rotation.x = 0; }
    }
    const tt = (now - clock0) / 1000, a = reduceMotion() ? 0.2 : Math.sin(tt * 0.18) * 0.32;
    camera.position.set(Math.sin(a) * 23, 6 + Math.sin(tt * 0.12) * 1.2, Math.cos(a) * 23); camera.lookAt(0, 1.9, 0);
    composer.render(); requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
