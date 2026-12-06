// Monolit page logic: loads the data, builds the layout, drives the camera, the time cut, the panel and the strip.
import { Monolith, hallSeats, type Layout } from "./gl";

type Meta = {
  seats: number; clubs: { n: string; nez: boolean; i: number }[]; mps: [string, string, number][];
  occ: [number, number, number][][];
  votes: { id: number[]; t: string[]; s: number[]; n: number[]; h: string[]; c: string[]; p: number[] };
};
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const MONTHS = ["jan", "feb", "mar", "apr", "máj", "jún", "júl", "aug", "sep", "okt", "nov", "dec"];
const LBL = ["", "Za", "Proti", "Zdržal sa", "Nehlasoval", "Neprítomný"];
const fmtDate = (t: string) => { const [d, h] = t.split("T"); const [y, m, dd] = d.split("-").map(Number); return { day: `${dd}. ${m}. ${y}`, time: h ?? "" }; };
const nf = new Intl.NumberFormat("sk-SK");
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

function rgb(css: string): [number, number, number] {
  const c = document.createElement("canvas").getContext("2d")!; c.fillStyle = "#000"; c.fillStyle = css.trim() || "#888";
  const v = c.fillStyle as string;
  if (v.startsWith("#")) return [parseInt(v.slice(1, 3), 16), parseInt(v.slice(3, 5), 16), parseInt(v.slice(5, 7), 16)];
  const m = v.match(/[\d.]+/g)!.map(Number); return [m[0], m[1], m[2]];
}
const mix = (a: number[], b: number[], t: number) => a.map((x, i) => Math.round(x + (b[i] - x) * t)) as [number, number, number];

async function load() {
  const [meta, buf] = await Promise.all([
    fetch("/monolit/data.json").then((r) => { if (!r.ok) throw new Error("data"); return r.json() as Promise<Meta>; }),
    fetch("/monolit/cells.bin").then(async (r) => {
      if (!r.ok || !r.body) throw new Error("cells");
      return new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
    }),
  ]);
  return { meta, cells: buf };
}

export async function start() {
  const stage = $("mo-stage"), canvas = $<HTMLCanvasElement>("mo-canvas"), status = $("mo-status");
  let data: Awaited<ReturnType<typeof load>>;
  try { data = await load(); } catch { status.textContent = "Dáta sa nepodarilo načítať. Skúste obnoviť stránku."; return; }
  const { meta, cells } = data; const V = meta.votes; const T = V.id.length; const S = meta.seats;

  // ---------- layout ----------
  const RO = 12, dz = 0.045;
  const seats = hallSeats(S, RO);
  const z = new Float32Array(T); const days: { i0: number; i1: number }[] = [];
  const dayOf = (t: string) => t.slice(0, 10);
  // Rods are continuous through a sitting; they break only where parliament did not vote for more than 10 days,
  // and the break grows with the length of the pause (summer recess = the widest gap).
  const segs: { i0: number; i1: number }[] = [];
  for (let i = 0; i < T; i++) {
    if (i === 0) { days.push({ i0: 0, i1: 0 }); segs.push({ i0: 0, i1: 0 }); continue; }
    const same = dayOf(V.t[i]) === dayOf(V.t[i - 1]);
    const gap = same ? 0 : (Date.parse(dayOf(V.t[i])) - Date.parse(dayOf(V.t[i - 1]))) / 864e5;
    if (same) days[days.length - 1].i1 = i; else days.push({ i0: i, i1: i });
    if (gap > 10) { z[i] = z[i - 1] + dz + 0.18 + 0.7 * Math.log2(gap / 10); segs.push({ i0: i, i1: i }); }
    else { z[i] = z[i - 1] + dz; segs[segs.length - 1].i1 = i; }
  }
  const length = z[T - 1] + dz;
  const L: Layout = { seats, RO, z, dz, days: segs, length };
  const dayIdx = new Int32Array(T); days.forEach((d, k) => { for (let i = d.i0; i <= d.i1; i++) dayIdx[i] = k; });

  // ---------- per-vote facts ----------
  const cnt = Array.from({ length: T }, () => [0, 0, 0, 0, 0, 0]); const reb = new Int32Array(T);
  for (let t = 0; t < T; t++) for (let s = 0; s < S; s++) { const c = cells[t * S + s]; cnt[t][c & 7]++; if (c & 8) reb[t]++; }
  const occAt = (seat: number, t: number) => { for (const [m, a, b] of meta.occ[seat]) if (t >= a && t <= b) return m; return -1; };
  const clubName = (c: number) => meta.clubs[c >> 4]?.n ?? "";

  // ---------- colours ----------
  const theme = () => {
    const cs = getComputedStyle(document.documentElement); const v = (n: string) => cs.getPropertyValue(n);
    const dark = cs.getPropertyValue("color-scheme").trim() !== "light";
    return {
      dark, bg: rgb(v("--bg")), line: rgb(v("--line-2")), accent: rgb(v("--accent")), text: rgb(v("--text")), muted: rgb(v("--muted")),
      club: meta.clubs.map((c) => rgb(c.nez || c.i < 0 ? v("--club-nez") : v(`--club-${c.i % 7}`))),
      vote: ["", "--za", "--proti", "--zdrzal", "--nehlasoval", "--nepritomny"].map((n) => (n ? rgb(v(n)) : [0, 0, 0] as [number, number, number])),
      absent: rgb(v("--nepritomny")),
    };
  };
  let mode: "club" | "vote" = "club"; let th = theme();
  const colors = () => {
    // absent (code 5) and empty seats stay transparent: they render as gaps. Rebels go to the flag channel.
    const col = new Uint8Array(T * S * 4), flag = new Uint8Array(T * S);
    for (let i = 0, n = T * S; i < n; i++) {
      const c = cells[i], code = c & 7; if (!code || code === 5) continue;
      let k: number[];
      if (mode === "vote") k = th.vote[code];
      else if (code === 4) k = mix(th.club[c >> 4] ?? th.muted, th.bg, 0.55);
      else k = th.club[c >> 4] ?? th.muted;
      if (mode === "club" && c & 8) flag[i] = 1;
      col[i * 4] = k[0]; col[i * 4 + 1] = k[1]; col[i * 4 + 2] = k[2]; col[i * 4 + 3] = 255;
    }
    return [col, flag] as const;
  };

  // ---------- renderer ----------
  let gl: Monolith | null = null;
  try { gl = new Monolith(canvas, L, T); } catch (e) { console.warn("Monolit: WebGL2 unavailable", e); stage.classList.add("no-gl"); }
  const applyTheme = () => {
    th = theme();
    if (gl) { gl.bg = th.bg.map((x) => x / 255) as [number, number, number]; gl.accent = th.accent.map((x) => x / 255) as [number, number, number];
      const l = th.line.map((x) => x / 255); gl.lineCol = [l[0], l[1], l[2], 0.85]; gl.ghost = mix(th.bg, th.line, 0.45).map((x) => x / 255) as [number, number, number]; gl.spark = (th.dark ? [1, 1, 1] : th.text.map((x) => x / 255)) as [number, number, number]; gl.setColors(...colors()); }
    drawStrip(); dirty();
  };

  // ---------- camera ----------
  const cam = { yaw: 0.62, pitch: 0.3, dist: 46, zt: 0, focus: 0 };   // focus 0 = the cut, 1 = middle of the past
  let cut = T - 1, cutShown = T - 1;
  const fitDist = () => { const a = canvas.clientWidth / Math.max(1, canvas.clientHeight); return a < 1 ? 58 * Math.min(1.9, 1.15 / a) : 58; };
  const camera = () => {
    if (!gl) return;
    const target: [number, number, number] = [0, RO * 0.42, cam.zt];
    const cp = Math.cos(cam.pitch);
    const eye: [number, number, number] = [target[0] + cam.dist * Math.sin(cam.yaw) * cp, target[1] + cam.dist * Math.sin(cam.pitch), target[2] + cam.dist * Math.cos(cam.yaw) * cp];
    const pn = document.querySelector<HTMLElement>(".mo-panel");
    const over = pn && getComputedStyle(pn).position === "absolute" ? (pn.offsetWidth + 24) / canvas.clientWidth : 0;
    gl.setCamera(eye, target, canvas.clientWidth / Math.max(1, canvas.clientHeight), -over);
  };

  // ---------- guides (floor rails, month ticks, cut ring) ----------
  const months: { i: number; label: string; year: boolean }[] = [];
  for (let i = 0; i < T; i++) { const ym = V.t[i].slice(0, 7); if (i === 0 || ym !== V.t[i - 1].slice(0, 7)) { const m = Number(ym.slice(5)) - 1; months.push({ i, label: m === 0 || i === 0 ? ym.slice(0, 4) : MONTHS[m], year: m === 0 || i === 0 }); } }
  const FY = -0.9, FX = RO + 1.1;
  const guides = () => {
    if (!gl) return;
    const zc = z[Math.round(cutShown)] + dz, lines: number[] = [];
    for (const sx of [-1, 1]) lines.push(sx * FX, FY, 0, 0.9, sx * FX, FY, zc, 0.9, sx * FX, FY, zc, 0.35, sx * FX, FY, length, 0.15);
    for (const m of months) { const zz = z[m.i]; const a = zz <= zc ? (m.year ? 1 : 0.6) : 0.18; for (const sx of [-1, 1]) lines.push(sx * FX, FY, zz, a, sx * (FX + (m.year ? 1.1 : 0.55)), FY, zz, a); }
    const ring: number[] = []; const N = 64;
    for (const r of [RO + 0.75, RO * 0.36 - 0.75]) for (let k = 0; k < N; k++) {
      const a0 = (Math.PI * k) / N, a1 = (Math.PI * (k + 1)) / N;
      ring.push(r * Math.cos(a0), r * Math.sin(a0), zc + 0.02, 1, r * Math.cos(a1), r * Math.sin(a1), zc + 0.02, 1);
    }
    ring.push(-(RO + 0.75), 0, zc + 0.02, 1, -(RO * 0.36 - 0.75), 0, zc + 0.02, 1, RO * 0.36 - 0.75, 0, zc + 0.02, 1, RO + 0.75, 0, zc + 0.02, 1);
    ring.push(-FX - 1.4, FY, zc, 1, FX + 1.4, FY, zc, 1);
    gl.setGuides(lines, ring);
  };
  const labelsEl = $("mo-labels");
  labelsEl.innerHTML = months.map((m) => `<span class="${m.year ? "y" : ""}">${m.label}</span>`).join("");
  const labelEls = [...labelsEl.children] as HTMLElement[];
  const placeLabels = () => {
    if (!gl) return;
    let lastX = -1e9; const zc = z[Math.round(cutShown)] + dz;
    // labels on the side facing the camera
    const side = Math.sin(cam.yaw) >= 0 ? 1 : -1;
    const pts = months.map((m) => gl!.project([side * (FX + 1.6), FY, z[m.i]]));
    const fade = Math.min(1, Math.max(0, (Math.abs(Math.sin(cam.yaw)) - 0.18) / 0.2));   // head-on view: labels would sit inside the arch
    labelsEl.style.opacity = String(fade);
    // walk from near (cut) to far so the nearest labels win when they collide
    const ord = months.map((_, k) => k).sort((a, b) => Math.abs(z[months[b].i] - zc) - Math.abs(z[months[a].i] - zc)).reverse();
    const placed: [number, number][] = [];
    for (const k of ord) {
      const p = pts[k], el = labelEls[k];
      const ok = p && p[0] > 0 && p[0] < canvas.clientWidth && p[1] > 0 && p[1] < canvas.clientHeight && !placed.some(([x, y]) => Math.abs(x - p[0]) < (months[k].year ? 44 : 34) && Math.abs(y - p[1]) < 16);
      if (!ok || (!months[k].year && p![2] > 140)) { el.style.opacity = "0"; continue; }
      placed.push([p![0], p![1]]);
      el.style.opacity = z[months[k].i] <= zc ? "1" : "0.35";
      el.style.transform = `translate(${p![0].toFixed(1)}px, ${p![1].toFixed(1)}px) translate(${side > 0 ? "0" : "-100%"}, -50%)`;
      lastX = p![0];
    }
    void lastX;
  };

  // ---------- frame loop (on demand) ----------
  let raf = 0; let anim: ((t: number) => boolean) | null = null;
  const frame = (now: number) => {
    raf = 0;
    const more = anim ? anim(now) : false; if (!more) anim = null;
    const zc = z[Math.round(cutShown)] + dz; cam.zt = (zc - 3.2) * (1 - cam.focus) + (zc / 2) * cam.focus;
    if (gl) { gl.cut = Math.round(cutShown); camera(); guides(); gl.render(); placeLabels(); }
    hud(Math.round(cutShown));
    if (more) dirty();
  };
  function dirty() { if (!raf) raf = requestAnimationFrame(frame); }

  // ---------- HUD, panel, strip ----------
  const hudDate = $("mo-hud-date"), hudSub = $("mo-hud-sub");
  let hudAt = -1;
  function hud(t: number) {
    if (t === hudAt) return; hudAt = t;
    const d = fmtDate(V.t[t]);
    hudDate.textContent = d.day; hudSub.textContent = `${d.time} · hlasovanie ${nf.format(t + 1)} z ${nf.format(T)}`;
    range.value = String(t); range.setAttribute("aria-valuetext", `${d.day}, ${V.h[t]}`);
    drawHandle(t);
  }
  const panel = (t: number) => {
    const d = fmtDate(V.t[t]); const c = cnt[t];
    $("mo-p-date").textContent = `${d.day} o ${d.time}`;
    $("mo-p-meta").textContent = `${V.s[t]}. schôdza · hlasovanie č. ${V.n[t]}`;
    $("mo-p-head").textContent = V.h[t]; const ctx = $("mo-p-ctx"); ctx.textContent = V.c[t]; ctx.hidden = !V.c[t];
    const res = $("mo-p-res"); res.textContent = V.p[t] === 1 ? "Schválené" : V.p[t] === 0 ? "Neschválené" : "Bez výsledku"; res.dataset.r = String(V.p[t]);
    $<HTMLAnchorElement>("mo-p-link").href = `/hlasovania/${V.id[t]}/`;
    const present = S - c[0];
    $("mo-p-bar").innerHTML = [1, 2, 3, 4, 5].map((k) => c[k] ? `<span class="b${k}" style="flex:${c[k]}" title="${LBL[k]}: ${c[k]}"></span>` : "").join("");
    $("mo-p-nums").innerHTML = [1, 2, 3, 4, 5].map((k) => `<span><i class="d b${k}"></i>${LBL[k]} <b>${c[k]}</b></span>`).join("") + (present < S ? `<span class="muted">neobsadené ${S - present}</span>` : "");
    const rebs: string[] = [];
    for (let s = 0; s < S; s++) { const cc = cells[t * S + s]; if (cc & 8) { const m = occAt(s, t); if (m >= 0) rebs.push(`<li><button type="button" data-mp="${m}">${esc(meta.mps[m][1])}</button> <span class="muted">${esc(clubName(cc))} · ${LBL[cc & 7].toLowerCase()}</span></li>`); } }
    $("mo-p-reb-n").textContent = String(rebs.length);
    $("mo-p-reb").innerHTML = rebs.length ? rebs.join("") : `<li class="muted">Všetci prítomní hlasovali s väčšinou svojho klubu.</li>`;
  };
  let panelAt = -1, panelTimer = 0;
  const schedulePanel = (t: number) => { if (t === panelAt) return; clearTimeout(panelTimer); panelTimer = window.setTimeout(() => { panelAt = t; panel(t); syncUrl(); }, anim ? 120 : 0); };

  const strip = $<HTMLCanvasElement>("mo-strip"), range = $<HTMLInputElement>("mo-range");
  range.max = String(T - 1);
  let stripImg: ImageData | null = null;
  function drawStrip() {
    const w = strip.clientWidth, h = strip.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
    strip.width = Math.round(w * dpr); strip.height = Math.round(h * dpr);
    const x = strip.getContext("2d", { willReadFrequently: true })!; x.scale(dpr, dpr); x.clearRect(0, 0, w, h);
    const css = (a: number[], al = 1) => `rgba(${a[0]},${a[1]},${a[2]},${al})`;
    // day bands
    x.fillStyle = css(th.line, 0.35); x.fillRect(0, h - 16, w, 1);   // baseline
    // rebels per vote as bars
    const maxR = Math.max(...reb, 1); const base = h - 16;
    x.fillStyle = css(th.dark ? [255, 255, 255] : th.text, 0.85);
    for (let t = 0; t < T; t++) if (reb[t]) { const bh = Math.max(1.5, (reb[t] / maxR) * (base - 8)); x.fillRect((t / T) * w, base - bh, Math.max(1, w / T), bh); }
    // year ticks
    x.fillStyle = css(th.muted); x.font = `600 11px ${getComputedStyle(document.body).fontFamily}`; x.textBaseline = "alphabetic";
    let lastX = -99;
    for (const m of months) { if (!m.year) continue; const px = (m.i / T) * w; if (px - lastX < 36) continue; x.fillRect(px, base, 1, 4); x.fillText(m.label, px + 3, h - 2); lastX = px; }
    stripImg = x.getImageData(0, 0, strip.width, strip.height);
    drawHandle(hudAt < 0 ? T - 1 : hudAt);
  }
  function drawHandle(t: number) {
    if (!stripImg) return;
    const x = strip.getContext("2d", { willReadFrequently: true })!; x.setTransform(1, 0, 0, 1, 0, 0); x.putImageData(stripImg, 0, 0);
    const dpr = strip.width / Math.max(1, strip.clientWidth); x.scale(dpr, dpr);
    const px = ((t + 0.5) / T) * strip.clientWidth;
    const H = strip.clientHeight;
    x.fillStyle = `rgba(${th.accent.join(",")},.16)`; x.fillRect(0, 0, px, H - 16);         // the past, already in the object
    x.fillStyle = `rgb(${th.accent.join(",")})`; x.fillRect(px - 1, 0, 2, H - 14);
    x.beginPath(); x.arc(px, 5, 5, 0, Math.PI * 2); x.fill();
  }

  const tip = $("mo-tip");
  // ---------- moving the cut ----------
  const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  function setCut(t: number, animate = !reduce) {
    t = Math.max(0, Math.min(T - 1, Math.round(t))); cut = t; schedulePanel(t); tip.hidden = true;
    if (!animate || Math.abs(t - cutShown) < 2) { cutShown = t; anim = null; dirty(); return; }
    const from = cutShown, t0 = performance.now(), dur = Math.min(1400, 350 + Math.abs(t - from) * 0.4);
    anim = (now) => { const k = Math.min(1, (now - t0) / dur); cutShown = from + (t - from) * ease(k); return k < 1; };
    dirty();
  }
  range.addEventListener("input", () => { stopPlay(); cut = Number(range.value); cutShown = cut; anim = null; schedulePanel(cut); dirty(); });

  // ---------- pointer: orbit, zoom, hover, click ----------
  let drag: { x: number; y: number; moved: number } | null = null; const pts = new Map<number, { x: number; y: number }>(); let pinch = 0;
  canvas.addEventListener("pointerdown", (e) => { canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); drag = { x: e.clientX, y: e.clientY, moved: 0 }; stopPlay(); if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); } });
  canvas.addEventListener("pointermove", (e) => {
    if (pts.has(e.pointerId)) pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) { const [a, b] = [...pts.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) cam.dist = Math.max(8, Math.min(280, cam.dist * (pinch / d))); pinch = d; if (drag) drag.moved += 10; dirty(); return; }
    if (drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
      cam.yaw -= dx * 0.006; cam.pitch = Math.max(-0.12, Math.min(1.35, cam.pitch + dy * 0.005)); tip.hidden = true; dirty(); return;
    }
    hoverAt(e);
  });
  const end = (e: PointerEvent) => {
    pts.delete(e.pointerId); if (pts.size < 2) pinch = 0;
    if (drag && drag.moved < 6 && e.type === "pointerup" && gl) { const r = canvas.getBoundingClientRect(); const p = gl.pick(e.clientX - r.left, e.clientY - r.top); if (p) setCut(p[1]); }
    if (!pts.size) drag = null;
  };
  canvas.addEventListener("pointerup", end); canvas.addEventListener("pointercancel", end);
  canvas.addEventListener("pointerleave", () => { tip.hidden = true; if (gl && gl.hover[0] >= 0) { gl.hover = [-1, -1]; dirty(); } });
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); stopPlay(); cam.dist = Math.max(8, Math.min(280, cam.dist * Math.exp(e.deltaY * 0.0012))); dirty(); }, { passive: false });
  let hoverQ: PointerEvent | null = null;
  function hoverAt(e: PointerEvent) {
    if (e.pointerType === "touch") return;
    const q = !hoverQ; hoverQ = e; if (!q) return;
    requestAnimationFrame(() => {
      const ev = hoverQ!; hoverQ = null; if (!gl) return;
      const r = canvas.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top;
      const p = gl.pick(x, y);
      if (!p) { tip.hidden = true; if (gl.hover[0] >= 0) { gl.hover = [-1, -1]; dirty(); } canvas.style.cursor = "grab"; return; }
      const [s, t] = p; const c = cells[t * S + s]; const m = occAt(s, t);
      gl.hover = [s, t]; dirty(); canvas.style.cursor = "pointer";
      tip.innerHTML = `<b>${esc(m >= 0 ? meta.mps[m][1] : "")}</b><span>${esc(clubName(c))}</span><span>${fmtDate(V.t[t]).day} · <em class="v${c & 7}">${LBL[c & 7]}</em>${c & 8 ? " · proti klubu" : ""}</span><span class="muted">${esc(V.h[t].slice(0, 90))}${V.h[t].length > 90 ? "…" : ""}</span>`;
      tip.hidden = false;
      const tw = tip.offsetWidth, sw = stage.clientWidth;
      tip.style.transform = `translate(${Math.min(x + 16, sw - tw - 8)}px, ${Math.max(8, y - tip.offsetHeight - 12)}px)`;
    });
  }

  // ---------- keyboard ----------
  stage.addEventListener("keydown", (e) => {
    if ((e.target as HTMLElement).closest("input, button, a")) return;
    const k = e.key; let t: number | null = null;
    if (k === "ArrowLeft") t = cut - 1; else if (k === "ArrowRight") t = cut + 1;
    else if (k === "PageUp") t = days[Math.max(0, dayIdx[cut] - 1)].i0; else if (k === "PageDown") t = days[Math.min(days.length - 1, dayIdx[cut] + 1)].i0;
    else if (k === "Home") t = 0; else if (k === "End") t = T - 1;
    else if (k === "+" || k === "=") { cam.dist = Math.max(8, cam.dist * 0.85); dirty(); e.preventDefault(); return; }
    else if (k === "-") { cam.dist = Math.min(280, cam.dist / 0.85); dirty(); e.preventDefault(); return; }
    if (t !== null) { e.preventDefault(); stopPlay(); setCut(t, false); }
  });

  // ---------- modes, highlight, stories, play, views ----------
  const legend = () => {
    $("mo-legend").innerHTML = mode === "club"
      ? `<span><i class="d club"></i>Hlas s väčšinou klubu (farba klubu)</span><span><i class="d spark"></i>Hlas proti vlastnému klubu</span><span><i class="d gap"></i>Medzera: poslanec nebol prítomný</span><span class="muted">Slabšia farba: časť hlasovaní chýbal</span>`
      : [1, 2, 3, 4].map((k) => `<span><i class="d b${k}"></i>${LBL[k]}</span>`).join("") + `<span><i class="d gap"></i>Medzera: neprítomný</span>`;
  };
  for (const b of document.querySelectorAll<HTMLButtonElement>("[data-mode]")) b.addEventListener("click", () => {
    mode = b.dataset.mode as typeof mode;
    for (const x of document.querySelectorAll<HTMLButtonElement>("[data-mode]")) x.setAttribute("aria-pressed", String(x === b));
    if (gl) gl.setColors(...colors()); legend(); dirty();
  });

  const find = $<HTMLInputElement>("mo-find"), found = $("mo-found");
  $("mo-mps").innerHTML = meta.mps.map((m) => `<option value="${esc(m[1])}"></option>`).join("");
  let selMp = -1;
  const highlight = (m: number) => {
    selMp = m;
    if (gl) { gl.hi = []; if (m >= 0) meta.occ.forEach((runs, s) => runs.forEach(([mm, a, b]) => { if (mm === m) gl!.hi.push([s, a, b]); })); }
    if (m < 0) { found.hidden = true; find.value = ""; }
    else {
      let pres = 0, tot = 0, cmp = 0, agree = 0;
      meta.occ.forEach((runs, s) => runs.forEach(([mm, a, b]) => { if (mm !== m) return; for (let t = a; t <= b; t++) { const c = cells[t * S + s]; tot++; if ((c & 7) !== 5) pres++; if ((c & 7) >= 1 && (c & 7) <= 3 && clubName(c) !== "Nezaradení") { cmp++; if (!(c & 8)) agree++; } } }));
      const pc = (a: number, b: number) => (b ? `${Math.round((a / b) * 1000) / 10} %`.replace(".", ",") : "–");
      found.innerHTML = `<a href="/poslanci/${meta.mps[m][0]}/">${esc(meta.mps[m][1])}</a> <span class="muted">${esc(meta.clubs[meta.mps[m][2]]?.n ?? "")}</span><span>Účasť <b>${pc(pres, tot)}</b> · s klubom <b>${pc(agree, cmp)}</b> · proti klubu <b>${nf.format(cmp - agree)}×</b></span><button type="button" id="mo-unfind" aria-label="Zrušiť zvýraznenie">×</button>`;
      found.hidden = false; find.value = meta.mps[m][1];
      $("mo-unfind").addEventListener("click", () => highlight(-1));
    }
    syncUrl(); dirty();
  };
  find.addEventListener("change", () => { const m = meta.mps.findIndex((x) => x[1] === find.value.trim()); if (m >= 0) highlight(m); });
  $("mo-p-reb").addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-mp]"); if (b) highlight(Number(b.dataset.mp)); });

  // stories computed from the data
  let maxR = T - 1, closest = -1, lowest = T - 1;
  for (let t = 0; t < T; t++) {
    if (S - cnt[t][0] - cnt[t][5] < 20) continue;        // vote without per-MP data (almost everyone listed as absent)
    if (reb[t] > reb[maxR]) maxR = t;
    const c = cnt[t]; if (c[1] + c[2] >= 100 && (closest < 0 || Math.abs(c[1] - c[2]) <= Math.abs(cnt[closest][1] - cnt[closest][2]))) closest = t;
    if (cnt[t][5] > cnt[lowest][5]) lowest = t;
  }
  const stories: [string, number][] = [
    [`Najviac hlasov proti klubu (${reb[maxR]})`, maxR],
    ...(closest >= 0 ? [[`Najtesnejší výsledok (${cnt[closest][1]} : ${cnt[closest][2]})`, closest] as [string, number]] : []),
    [`Najnižšia účasť (${cnt[lowest][5]} neprítomných)`, lowest],
    ["Prvé hlasovanie obdobia", 0],
    ["Posledné hlasovanie", T - 1],
  ];
  $("mo-stories").innerHTML = stories.map(([l, t]) => `<button type="button" data-t="${t}">${esc(l)}</button>`).join("");
  $("mo-stories").addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-t]"); if (b) { stopPlay(); setCut(Number(b.dataset.t)); } });

  let playing = false; const playBtn = $<HTMLButtonElement>("mo-play");
  const panelEl = document.querySelector<HTMLElement>(".mo-panel");
  function stopPlay() { if (!playing) return; playing = false; panelEl?.setAttribute("aria-live", "polite"); playBtn.setAttribute("aria-pressed", "false"); playBtn.textContent = "Prehrať obdobie"; if (anim) anim = null; }
  playBtn.addEventListener("click", () => {
    if (playing) { stopPlay(); return; }
    playing = true; playBtn.setAttribute("aria-pressed", "true"); playBtn.textContent = "Zastaviť"; panelEl?.setAttribute("aria-live", "off");
    if (cut >= T - 1) { cut = 0; cutShown = 0; }
    let last = performance.now(); const speed = T / 45000;   // whole term in 45 s
    anim = (now) => { if (!playing) return false; cutShown = Math.min(T - 1, cutShown + (now - last) * speed); last = now; cut = Math.round(cutShown); schedulePanel(cut); if (cutShown >= T - 1) { stopPlay(); return false; } return true; };
    dirty();
  });
  $("mo-overview").addEventListener("click", () => { const zc = z[cut] + dz; flyTo({ yaw: -1.32, pitch: 0.66, dist: Math.max(fitDist(), (zc * 1.32 + 20) * Math.max(1, 1.6 / (canvas.clientWidth / Math.max(1, canvas.clientHeight)))), focus: 1 }); });
  $("mo-front").addEventListener("click", () => { flyTo({ yaw: 0.0, pitch: 0.1, dist: fitDist() * 0.92, focus: 0 }); });
  $("mo-reset").addEventListener("click", () => { flyTo({ yaw: 0.62, pitch: 0.3, dist: fitDist(), focus: 0 }); });
  function flyTo(to: { yaw: number; pitch: number; dist: number; focus: number }) {
    stopPlay(); tip.hidden = true;
    if (reduce) { Object.assign(cam, to); dirty(); return; }
    const from = { ...cam }, t0 = performance.now();
    const prev = anim;
    anim = (now) => { const k = Math.min(1, (now - t0) / 1000), e = ease(k);
      cam.yaw = from.yaw + (to.yaw - from.yaw) * e; cam.pitch = from.pitch + (to.pitch - from.pitch) * e; cam.dist = from.dist + (to.dist - from.dist) * e; cam.focus = from.focus + (to.focus - from.focus) * e;
      const p = prev ? prev(now) : false; return k < 1 || p; };
    dirty();
  }

  // ---------- URL state ----------
  let urlTimer = 0;
  function syncUrl() {
    clearTimeout(urlTimer);
    urlTimer = window.setTimeout(() => {
      const u = new URL(location.href);
      if (cut < T - 1) u.searchParams.set("h", String(V.id[cut])); else u.searchParams.delete("h");
      if (selMp >= 0) u.searchParams.set("p", meta.mps[selMp][0]); else u.searchParams.delete("p");
      history.replaceState(null, "", u);
    }, 300);
  }

  // ---------- sizing & theme ----------
  const resize = () => {
    const dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(canvas.clientWidth * dpr); canvas.height = Math.round(canvas.clientHeight * dpr);
    drawStrip(); dirty();
  };
  new ResizeObserver(resize).observe(stage);
  new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  matchMedia("(prefers-color-scheme: light)").addEventListener("change", applyTheme);

  // ---------- go ----------
  legend(); resize(); applyTheme();
  const q = new URLSearchParams(location.search);
  const qh = Number(q.get("h")), qi = qh ? V.id.indexOf(qh) : -1;
  const qp = q.get("p"), qm = qp ? meta.mps.findIndex((m) => m[0] === qp) : -1;
  cam.dist = fitDist();
  if (qm >= 0) highlight(qm);
  stage.classList.add("ready"); status.hidden = true;
  if (qi >= 0 || reduce || !gl) { setCut(qi >= 0 ? qi : T - 1, false); }
  else {
    // the one orchestrated moment: the term builds itself while the camera settles
    cut = T - 1; schedulePanel(T - 1); cutShown = 0;
    const t0 = performance.now(), d0 = cam.dist * 2.1, y0 = 1.25;
    anim = (now) => { const k = Math.min(1, (now - t0) / 2800), e = ease(k); cutShown = (T - 1) * e; cam.dist = d0 + (fitDist() - d0) * e; cam.yaw = y0 + (0.62 - y0) * e; return k < 1; };
    dirty();
  }
}
