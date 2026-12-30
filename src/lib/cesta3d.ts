// The path of a bill: a winding road with a gate for every step. Gates still ahead are dim, a light runs to the last one reached.
import * as T from "three";
export type Gate = "done" | "wait" | "stop" | "end";
const COL: Record<Gate, number> = { done: 0x6fb6ff, wait: 0x35587a, stop: 0xff6b78, end: 0xffd27a };
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

export function startCesta(stage: HTMLElement, canvas: HTMLCanvasElement, gates: Gate[], labels: HTMLElement[], last: number) {
  const R = new T.WebGLRenderer({ canvas, antialias: true, alpha: true }); R.setPixelRatio(Math.min(devicePixelRatio, 2));
  const cam = new T.PerspectiveCamera(36, 1, .1, 200), road = new T.Scene(), n = gates.length;
  const mat = (o: T.MeshStandardMaterialParameters) => new T.MeshStandardMaterial(o);
  road.fog = new T.Fog(0x04101b, 26, 55); road.add(new T.HemisphereLight(0x9cc8ff, 0x06131f, 1));
  const lamp = new T.PointLight(0xbfe0ff, 140, 60, 1.6); lamp.position.set(4, 9, 8); road.add(lamp);
  // the same height and depth for any number of steps
  const pts = gates.map((_, i) => { const k = n > 1 ? i / (n - 1) : 0; return new T.Vector3(i % 2 ? -1.5 : 4.5, 3.2 * k, 5 - 13 * k); });
  const curve = new T.CatmullRomCurve3(pts);
  const band = (from: number, to: number, w: number, y: number, c: number, e: number) => {
    if (to <= from) return; const M = Math.ceil(160 * (to - from)) + 1, v: number[] = [], ix: number[] = [];
    for (let i = 0; i <= M; i++) {
      const u = from + (to - from) * i / M, p = curve.getPoint(u), t = curve.getTangent(u), l = Math.hypot(t.x, t.z);
      for (const s of [-w, w]) v.push(p.x - t.z / l * s, p.y + y, p.z + t.x / l * s);
      if (i < M) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(v, 3)); g.setIndex(ix); g.computeVertexNormals();
    road.add(new T.Mesh(g, mat({ color: c, emissive: c, emissiveIntensity: e, side: T.DoubleSide, roughness: .6 })));
  };
  const reach = n > 1 ? last / (n - 1) : 0;
  band(0, 1, .95, 0, 0x12385a, .25); band(0, reach, .07, .03, 0x6fb6ff, 1); band(reach, 1, .05, .03, 0x2a4c6d, .5);
  const grid = new T.GridHelper(80, 80, 0x12385a, 0x0a2338); grid.position.y = -1; road.add(grid);
  const nodes = pts.map((p, i) => {
    const c = COL[gates[i]], g = new T.Group(); g.position.copy(p);
    const arch = new T.Mesh(new T.TorusGeometry(1.15, .09, 14, 48, Math.PI), mat({ color: c, emissive: c, emissiveIntensity: .8 }));
    const t = curve.getTangent(n > 1 ? i / (n - 1) : 0); arch.rotation.y = Math.atan2(t.x, t.z); g.add(arch);
    const base = new T.Mesh(new T.CylinderGeometry(1.35, 1.5, .16, 40), mat({ color: 0x1b4a74, emissive: c, emissiveIntensity: .08 })); base.position.y = -.1; g.add(base);
    road.add(g); return { g, arch, p };
  });
  const runner = new T.Mesh(new T.SphereGeometry(.2, 20, 16), new T.MeshBasicMaterial({ color: 0xfff1cf })); runner.add(new T.PointLight(0xffd27a, 30, 9)); road.add(runner);

  let W = 1, H = 1, focus = last, seen = true, queued = false; const tmp = new T.Vector3();
  const wake = () => { if (!queued) { queued = true; requestAnimationFrame(frame); } };
  const size = () => { W = stage.clientWidth; H = stage.clientHeight; if (!W || !H) return; R.setSize(W, H, false); cam.aspect = W / H; cam.fov = W / H < 1.15 ? 44 : 35; cam.updateProjectionMatrix(); wake(); };
  function frame(t: number) {
    queued = false; if (!seen || document.hidden) return; const s = calm ? 0 : t / 1000;
    runner.position.copy(curve.getPoint(reach * (calm ? 1 : (t / 9000) % 1))); runner.position.y += .32;
    cam.position.set(9 * Math.sin(Math.sin(s * .22) * .09) + 1.5, 10.6, 18.4); cam.lookAt(1.5, 1.1, -1.1);
    nodes.forEach((x, i) => {
      const on = i === focus; x.arch.material.emissiveIntensity = on ? 1.6 + Math.sin(s * 3) * .3 : gates[i] === "wait" ? .2 : .55; x.g.scale.setScalar(on ? 1.18 : 1);
      tmp.copy(x.p); tmp.y += on ? 1.75 : 1.5; tmp.project(cam); const l = labels[i], w = l.offsetWidth;
      l.style.transform = `translate(${Math.max(8, Math.min(W - w - 8, (tmp.x + 1) / 2 * W - w / 2))}px,${Math.max(4, (1 - tmp.y) / 2 * H - 32)}px)`;
    });
    R.render(road, cam); if (!calm) wake();
  }
  new IntersectionObserver((e) => { seen = e[0].isIntersecting; if (seen) wake(); }).observe(stage);
  document.addEventListener("visibilitychange", wake); new ResizeObserver(size).observe(stage); size();
  return (i: number) => { focus = i; wake(); };
}
