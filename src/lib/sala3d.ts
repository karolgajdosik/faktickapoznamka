// The plenary hall in 3D with 150 figures; each can be repainted (votes on "Čo sa mení", lights in the quiz).
import * as T from "three";

export const VOTE_COL: Record<string, number> = { Z: 0x3ddc97, P: 0xff6b78, "?": 0xf5b947, N: 0x9aa4b6, "0": 0x3a5f86 };
/** brightness from black (top) to white (seat): with additive blending the light disappears upwards */
const fade = () => { const c = Object.assign(document.createElement("canvas"), { width: 4, height: 64 }), x = c.getContext("2d")!, g = x.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, "#000"); g.addColorStop(1, "#fff"); x.fillStyle = g; x.fillRect(0, 0, 4, 64); return new T.CanvasTexture(c); };
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Fills the canvas of the stage (band = low page header, wide = the whole hall beside the text, for the quiz); returns paint(colours, delay in ms per seat). Throws without WebGL. */
export function startSala(stage: HTMLElement, canvas: HTMLCanvasElement, band = false, wide = false) {
  const R = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  R.setPixelRatio(Math.min(devicePixelRatio, 2));
  const cam = new T.PerspectiveCamera(36, 1, .1, 200), hall = new T.Scene();
  const mat = (o: T.MeshStandardMaterialParameters) => new T.MeshStandardMaterial(o);
  const light = (x: number, y: number, z: number, c: number, i: number) => { const l = new T.PointLight(c, i, 60, 1.6); l.position.set(x, y, z); hall.add(l); };
  hall.fog = new T.Fog(0x04101b, 30, 60); hall.add(new T.HemisphereLight(0xffffff, 0x33506e, 1.1));
  const sun = new T.DirectionalLight(0xfff4e2, 1.9); sun.position.set(3, 12, 14); hall.add(sun);
  light(0, 9, 6, 0xbfe0ff, 120); light(-10, 4, -8, 0x2b78c8, 90);

  // seven rows, 150 seats from left to right
  const N = 150, rows = 7, rad = Array.from({ length: rows }, (_, i) => 4.2 + i * 1.12), sum = rad.reduce((a, b) => a + b, 0);
  const per = rad.map((r) => Math.floor(N * r / sum)); let rest = N - per.reduce((a, b) => a + b, 0);
  for (let i = rows - 1; rest > 0; i--, rest--) per[i]++;
  const S: { r: number; a: number; y: number }[] = [];
  rad.forEach((r, i) => {
    for (let k = 0; k < per[i]; k++) S.push({ r, a: Math.PI - (.06 + (Math.PI - .12) * k / (per[i] - 1)), y: i * .42 });
    const ring = new T.Mesh(new T.RingGeometry(r - .56, r + .56, 96, 1, 0, Math.PI), mat({ color: i % 2 ? 0x081c2e : 0x0a2338, roughness: .8, side: T.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.y = i * .42;
    const wall = new T.Mesh(new T.CylinderGeometry(r - .56, r - .56, .42, 96, 1, true, Math.PI / 2, Math.PI), mat({ color: 0x0d2a44, side: T.DoubleSide, emissive: 0x0b2a47, emissiveIntensity: .6 })); wall.position.y = i * .42 - .21;
    hall.add(ring, wall);
  });
  S.sort((p, q) => q.a - p.a || p.r - q.r);
  const floor = new T.Mesh(new T.CircleGeometry(30, 64), mat({ color: 0x061726, roughness: .55, metalness: .3 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -.43;
  const desk = new T.Mesh(new T.BoxGeometry(3.6, .8, .9), mat({ color: 0x1c456b, roughness: .4 })); desk.position.set(0, 0, .9);
  const top = new T.Mesh(new T.BoxGeometry(3.7, .06, 1), mat({ color: 0x6fb6ff, emissive: 0x6fb6ff, emissiveIntensity: .7 })); top.position.set(0, .43, .9);
  hall.add(floor, desk, top);
  for (const x of [-1.1, 0, 1.1]) {
    const h = new T.Mesh(new T.SphereGeometry(.17, 16, 12), mat({ color: 0xd6e6f7 })); h.position.set(x, 1.05, .45);
    const b = new T.Mesh(new T.CylinderGeometry(.16, .27, .5, 14), mat({ color: 0x2f5f8c })); b.position.set(x, .65, .45); hall.add(h, b);
  }
  // body, head and backrest take the colour of the vote
  const inst = (g: T.BufferGeometry) => new T.InstancedMesh(g, mat({ roughness: .45 }), N);
  const body = inst(new T.CylinderGeometry(.17, .29, .5, 12)), head = inst(new T.SphereGeometry(.17, 14, 10)), chair = inst(new T.BoxGeometry(.66, .62, .1));
  const parts = [body, head, chair], o = new T.Object3D(), now: T.Color[] = [], goal: T.Color[] = [], wait: number[] = [];
  S.forEach((s, i) => {
    const x = Math.cos(s.a) * s.r, z = -Math.sin(s.a) * s.r;
    o.rotation.set(0, Math.atan2(-x, -z), 0);
    o.position.set(x, s.y + .4, z); o.updateMatrix(); body.setMatrixAt(i, o.matrix);
    o.position.y = s.y + .82; o.updateMatrix(); head.setMatrixAt(i, o.matrix);
    o.position.set(x * (1 + .3 / s.r), s.y + .36, z * (1 + .3 / s.r)); o.updateMatrix(); chair.setMatrixAt(i, o.matrix);
    now[i] = new T.Color(0x1d3a56); goal[i] = now[i].clone(); wait[i] = 0;
    for (const p of parts) p.setColorAt(i, now[i]);
  });
  hall.add(body, head, chair);
  // a cone of light above one seat (the MP a quiz question is about)
  const beam = new T.Mesh(new T.CylinderGeometry(.2, .62, 5.4, 28, 1, true), new T.MeshBasicMaterial({ color: 0xfff1c9, map: fade(), transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending, fog: false })); beam.visible = false; hall.add(beam);

  let W = 1, H = 1, born = 0, seen = true, queued = false, moving = true;
  const size = () => {
    W = canvas.clientWidth; H = canvas.clientHeight; if (!W || !H) return;
    R.setSize(W, H, false); cam.aspect = W / H; const m = W <= 800; cam.fov = band ? (m ? 26 : 25) : m ? (wide ? 49 : 44) : wide ? 2 * Math.atan(Math.max(.325, .7 / cam.aspect)) * 180 / Math.PI : 36;
    if (band) cam.setViewOffset(W, H, m ? 0 : -Math.min(W * .23, 320 + (W - 1400) * .16), 0, W, H);
    else if (m) cam.setViewOffset(W, H, 0, H * .24, W, H); else cam.setViewOffset(W, H, -W * (wide ? .205 : .2), 0, W, H);
    cam.updateProjectionMatrix(); wake();
  };
  const wake = () => { if (!queued) { queued = true; requestAnimationFrame(frame); } };
  function frame(t: number) {
    queued = false; if (!seen || document.hidden) return;
    const el = t - born, m = W <= 800; moving = false;
    for (let i = 0; i < N; i++) {
      if (now[i].equals(goal[i])) continue;
      moving = true; if (el <= wait[i]) continue;
      now[i].lerp(goal[i], calm ? 1 : .16);
      if (Math.abs(now[i].r - goal[i].r) + Math.abs(now[i].g - goal[i].g) + Math.abs(now[i].b - goal[i].b) < .004) now[i].copy(goal[i]);
      for (const p of parts) { p.setColorAt(i, now[i]); p.instanceColor!.needsUpdate = true; }
    }
    if (beam.visible) (beam.material as T.MeshBasicMaterial).opacity = calm ? .3 : Math.min(1, el / 700) * (.27 + Math.sin(t / 420) * .06);
    const a = calm ? 0 : Math.sin(t / 1000 * .16) * .2;
    if (band) { cam.position.set(Math.sin(a) * 23, 13, m ? 25 : 23); cam.lookAt(0, .9, -4.2); }
    else { cam.position.set(Math.sin(a) * 23, m ? 16 : 13, m ? 30 : 23); cam.lookAt(m ? 0 : .4, m ? .6 : .7, -3.8); }
    R.render(hall, cam); if (!calm || moving) wake();
  }
  new IntersectionObserver((e) => { seen = e[0].isIntersecting; if (seen) wake(); }).observe(stage);
  document.addEventListener("visibilitychange", wake);
  new ResizeObserver(size).observe(canvas); size();
  const paint = (colours: number[], perSeat = 7, mark = -1) => {
    born = performance.now();
    for (let i = 0; i < N; i++) { goal[i].set(colours[i] ?? 0x16324c); wait[i] = calm ? 0 : perSeat * i; }
    beam.visible = mark >= 0; if (mark >= 0) { const s = S[mark]; beam.position.set(Math.cos(s.a) * s.r, s.y + 3.3, -Math.sin(s.a) * s.r); (beam.material as T.MeshBasicMaterial).opacity = 0; }
    wake();
  };
  /** The hall as a still picture (w × h) in its final colours, on a transparent ground: for the share image of the quiz. */
  paint.snap = (w: number, h: number) => {
    for (let i = 0; i < N; i++) { now[i].copy(goal[i]); for (const p of parts) p.setColorAt(i, now[i]); }
    for (const p of parts) p.instanceColor!.needsUpdate = true;
    const ratio = R.getPixelRatio(), out = Object.assign(document.createElement("canvas"), { width: w, height: h });
    R.setPixelRatio(1); R.setSize(w, h, false); cam.clearViewOffset(); cam.aspect = w / h; cam.fov = 2 * Math.atan(.475 / cam.aspect) * 180 / Math.PI; cam.updateProjectionMatrix();
    cam.position.set(0, 15, 24); cam.lookAt(0, .7, -4); beam.visible = false; R.render(hall, cam); const x = out.getContext("2d")!; x.drawImage(canvas, 0, 0);
    const g = x.createLinearGradient(0, h * .72, 0, h); g.addColorStop(0, "#0000"); g.addColorStop(1, "#000"); x.globalCompositeOperation = "destination-out"; x.fillStyle = g; x.fillRect(0, h * .72, w, h * .28 + 1);
    R.setPixelRatio(ratio); size(); return out;
  };
  return paint;
}
