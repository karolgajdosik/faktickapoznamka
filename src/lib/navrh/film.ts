// Preview C: "Monolit filmovo" – full-screen fly-through of the term, driven by scrolling, with story stops.
import { Monolith, hallSeats, type Layout } from "../monolit/gl";
import { loadTerm, fmtDay } from "./data";

export async function startFilm(root: HTMLElement) {
  const { meta, cells, S, T } = await loadTerm();
  const V = meta.votes; const RO = 12, dz = 0.045;
  const z = new Float32Array(T), segs: { i0: number; i1: number }[] = [];
  const day = (t: string) => t.slice(0, 10);
  for (let i = 0; i < T; i++) {
    if (!i) { segs.push({ i0: 0, i1: 0 }); continue; }
    const gap = day(V.t[i]) === day(V.t[i - 1]) ? 0 : (Date.parse(day(V.t[i])) - Date.parse(day(V.t[i - 1]))) / 864e5;
    if (gap > 10) { z[i] = z[i - 1] + dz + 0.18 + 0.7 * Math.log2(gap / 10); segs.push({ i0: i, i1: i }); } else { z[i] = z[i - 1] + dz; segs[segs.length - 1].i1 = i; }
  }
  const L: Layout = { seats: hallSeats(S, RO), RO, z, dz, days: segs, length: z[T - 1] + dz };
  const canvas = root.querySelector("canvas")!;
  const gl = new Monolith(canvas, L, T);
  // colours: club, rebels as glints, absence as ghost
  const CL = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#9887ef", "#0aac23"].map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
  const col = new Uint8Array(T * S * 4), flag = new Uint8Array(T * S);
  for (let i = 0; i < T * S; i++) { const c = cells[i], code = c & 7; if (!code || code === 5) continue;
    const k = meta.clubs[c >> 4]; const rgb = !k || k.nez || k.i < 0 ? [154, 164, 182] : CL[k.i % 7];
    const f = code === 4 ? 0.45 : 1; col.set([rgb[0] * f, rgb[1] * f, rgb[2] * f, 255], i * 4); if (c & 8) flag[i] = 1; }
  gl.bg = [0.012, 0.018, 0.035]; gl.ghost = [0.05, 0.065, 0.1]; gl.lineCol = [0.25, 0.33, 0.5, 0.6]; gl.accent = [0.55, 0.72, 1];
  gl.setColors(col, flag);

  // story stops (fraction of the scroll -> vote index + camera)
  const rebM = new Map<string, number>(); for (let t = 0; t < T; t++) { let r = 0; for (let s = 0; s < S; s++) if (cells[t * S + s] & 8) r++; const k = V.t[t].slice(0, 7); rebM.set(k, (rebM.get(k) ?? 0) + r); }
  const hot = [...rebM.entries()].sort((a, b) => b[1] - a[1])[0];
  const idxOf = (ym: string) => V.t.findIndex((t) => t.startsWith(ym));
  const lastOfMonth = (ym: string) => { let i = -1; V.t.forEach((t, k) => { if (t.startsWith(ym)) i = k; }); return i; };
  const summer = (() => { let best = 0, at = 0; for (let i = 1; i < T; i++) { const g = Date.parse(day(V.t[i])) - Date.parse(day(V.t[i - 1])); if (g > best) { best = g; at = i; } } return at; })();
  const cap = (ym: string) => { const [y, m] = ym.split("-"); return `${["Január", "Február", "Marec", "Apríl", "Máj", "Jún", "Júl", "August", "September", "Október", "November", "December"][Number(m) - 1]} ${y}`; };
  const stops = [
    { t: 30, yaw: 0.0, pitch: 0.08, dist: 40, txt: `Október 2023. Nová sála, 150 kresiel. Každé svetlo je jeden poslanec.` },
    { t: lastOfMonth(hot[0]), yaw: 0.75, pitch: 0.35, dist: 46, txt: `${cap(hot[0])}: ${hot[1].toLocaleString("sk-SK")} hlasov proti vlastnému klubu. Najviac za celé obdobie.` },
    { t: summer - 1, yaw: -0.9, pitch: 0.3, dist: 52, txt: `Najdlhšia prestávka: ${Math.round((Date.parse(day(V.t[summer])) - Date.parse(day(V.t[summer - 1]))) / 864e5)} dní bez hlasovania. V objekte je to zlom.` },
    { t: Math.round(T * 0.75), yaw: 1.25, pitch: 0.6, dist: 120, txt: `Pohľad zboku: kluby sú vrstvy, schôdze bloky. Svetlé body sú vzbury.` },
    { t: T - 1, yaw: 0.0, pitch: 0.1, dist: 44, txt: `Dnes. ${T.toLocaleString("sk-SK")} hlasovaní v jednom objekte.` },
  ];
  void idxOf;
  const cap1 = root.querySelector<HTMLElement>("[data-cap]")!, date = root.querySelector<HTMLElement>("[data-date]")!;
  const scroller = root.closest<HTMLElement>(".film-scroll")!;
  const resize = () => { const d = Math.min(2, devicePixelRatio); canvas.width = canvas.clientWidth * d; canvas.height = canvas.clientHeight * d; };
  new ResizeObserver(resize).observe(canvas); resize();
  root.classList.add("ready");
  const ease = (x: number) => x * x * (3 - 2 * x);
  let sm = 0;
  const loop = () => {
    const r = scroller.getBoundingClientRect(); const p = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - innerHeight)));
    sm += (p - sm) * 0.08;
    const u = sm * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(u)), f = ease(u - i), A = stops[i], B = stops[i + 1];
    const t = Math.round(A.t + (B.t - A.t) * f), yaw = A.yaw + (B.yaw - A.yaw) * f, pitch = A.pitch + (B.pitch - A.pitch) * f, dist = A.dist + (B.dist - A.dist) * f;
    gl.cut = t; const zc = z[t] + dz, focus = Math.min(1, Math.max(0, (dist - 50) / 70)), zt = (zc - 3) * (1 - focus) + (zc / 2) * focus;
    const tgt: [number, number, number] = [0, RO * 0.42, zt], cp = Math.cos(pitch);
    gl.setCamera([tgt[0] + dist * Math.sin(yaw) * cp, tgt[1] + dist * Math.sin(pitch), tgt[2] + dist * Math.cos(yaw) * cp], tgt, canvas.clientWidth / canvas.clientHeight);
    gl.render();
    const near = Math.round(u); const k = Math.abs(u - near) < 0.32 ? near : -1;
    cap1.textContent = k >= 0 ? stops[k].txt : ""; cap1.classList.toggle("on", k >= 0);
    date.textContent = fmtDay(V.t[t]);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
