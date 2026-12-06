// Monolit renderer. WebGL2, no libraries.
// Geometry: one box per (seat, voting day) = 150 × ~180 instances. The arch cross-section is the plenary
// hemicycle (same layout as the Hall on the home page); the long axis is time.
// Colour: every fragment shows the exact average of the votes it covers (box filter via per-seat prefix sums in an
// RGBA32UI texture, 4 texel fetches), so zoomed out a rod shows true shares, zoomed in single votes; no shimmer.

export interface Seat { x: number; y: number; a: number; row: number }
export interface Layout { seats: Seat[]; RO: number; z: Float32Array; dz: number; days: { i0: number; i1: number }[]; length: number }
type V3 = [number, number, number];

const VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor;
layout(location=2) in vec4 aSeat;   // cx, cy, angle, seat
layout(location=3) in vec4 aSeg;    // i0, i1 (inclusive), z0, _
uniform mat4 uVP; uniform float uCut, uDz, uW, uDepth;
out float vIdx; out vec3 vNor; out vec3 vPos; flat out float vSeat; flat out vec2 vRange; flat out float vCapIdx;
void main(){
  float i0 = aSeg.x, iEnd = min(aSeg.y + 1.0, uCut + 1.0);
  if (i0 > uCut) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float len = iEnd - i0;
  float lz = aPos.z * len;
  vec2 r = vec2(cos(aSeat.z), sin(aSeat.z)), t = vec2(-r.y, r.x);
  vec2 xy = aSeat.xy + t * (aPos.x * uW) + r * (aPos.y * uDepth);
  vec3 p = vec3(xy, aSeg.z + lz * uDz);
  vec3 n = vec3(t * aNor.x + r * aNor.y, aNor.z);
  vIdx = i0 + lz; vNor = n; vPos = p; vSeat = aSeat.w; vRange = vec2(i0, iEnd);
  vCapIdx = aNor.z > 0.5 ? iEnd - 0.5 : (aNor.z < -0.5 ? i0 + 0.5 : -1.0);
  gl_Position = uVP * vec4(p, 1.0);
}`;

const FS = `#version 300 es
precision highp float; precision highp usampler2D;
uniform usampler2D uPre, uFlag; uniform int uTexW, uChunks; uniform vec3 uSpark;
uniform vec3 uBg, uGhost, uEye, uLight; uniform float uFog, uPix, uDzF, uNear;
uniform vec4 uHi[4]; uniform int uHiN; uniform vec2 uHover; uniform int uPick;
in float vIdx; in vec3 vNor; in vec3 vPos; flat in float vSeat; flat in vec2 vRange; flat in float vCapIdx;
out vec4 o;
uvec4 S(int k){ int s = int(vSeat); return texelFetch(uPre, ivec2(k % uTexW, s * uChunks + k / uTexW), 0); }
float F(float x){ int k = int(floor(x)); int s = int(vSeat); return float(texelFetch(uFlag, ivec2(k % uTexW, s * uChunks + k / uTexW), 0).r); }
vec4 P(float x){ int k = int(floor(x)); vec4 a = vec4(S(k)); if (fract(x) < 1e-4) return a; vec4 b = vec4(S(k + 1)); return a + (b - a) * fract(x); }
void main(){
  float x = vCapIdx >= 0.0 ? vCapIdx : vIdx;
  float cell = clamp(floor(x), vRange.x, vRange.y - 1.0);
  if (uPick == 1) {
    o = vec4((vSeat + 1.0) / 255.0, floor(cell / 256.0) / 255.0, mod(cell, 256.0) / 255.0, 1.0); return;
  }
  vec4 sum; float flags; float n;
  // footprint of this pixel along time, in votes; capped analytically because fwidth spikes on box edges
  float dist0 = length(vPos - uEye);
  float fw = vCapIdx >= 0.0 ? 0.0 : min(fwidth(vIdx) * 0.75, dist0 * uPix / uDzF * 2.5);
  if (fw < 0.35) { sum = P(cell + 1.0) - P(cell); flags = F(cell + 1.0) - F(cell); n = 1.0; }
  else { float a = floor(clamp(vIdx - fw, vRange.x, vRange.y)), b = ceil(clamp(vIdx + fw, vRange.x, vRange.y)); b = max(b, a + 1.0);
         sum = P(b) - P(a); flags = F(b) - F(a); n = b - a; }
  float cov = sum.a / (255.0 * n);                   // share of votes with the MP present
  // absent or empty seat: a 'ghost' of the rod, close to the background (holes would expose the hollow boxes)
  vec3 c = mix(uGhost, sum.a > 0.0 ? sum.rgb / sum.a : uGhost, smoothstep(0.15, 1.0, cov));
  vec3 nr = normalize(vNor);
  float lam = 0.6 + 0.4 * max(dot(nr, uLight), 0.0) + (nr.z > 0.5 ? 0.08 : 0.0);
  float ao = 0.78 + 0.22 * smoothstep(0.0, 9.0, vPos.y);   // seats near the floor sit in shadow
  c *= lam * ao;
  bool hov = uHover.x >= 0.0 && abs(vSeat - uHover.x) < 0.5 && abs(cell - uHover.y) < 0.5;
  if (uHiN > 0) {
    bool on = false;
    for (int k = 0; k < 4; k++) { if (k >= uHiN) break; vec4 h = uHi[k]; if (abs(vSeat - h.x) < 0.5 && cell >= h.y && cell <= h.z) on = true; }
    if (!on) c = mix(c, uBg, 0.84);
  }
  float d = max(0.0, length(vPos - uEye) - uNear);   // fog starts at the focus point, so far views stay readable
  c = mix(uBg, c, exp(-pow(d * uFog, 1.6)));
  // votes against the own club: a max-filter glint, visible from any distance (emissive, not fogged)
  // strength follows density: a lone vote tints the rod, dense rebellion glows
  if (flags > 0.5) c = mix(c, uSpark, (n < 12.0 ? 0.32 : 0.62 * sqrt(min(1.0, flags / n * 6.0))) * (uHiN > 0 ? 0.5 : 1.0));
  if (hov) c = mix(c, vec3(1.0), 0.65);
  o = vec4(c, 1.0);
}`;

const LVS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in float aA;
uniform mat4 uVP; out float vA; void main(){ vA = aA; gl_Position = uVP * vec4(aPos, 1.0); }`;
const LFS = `#version 300 es
precision highp float; uniform vec4 uCol; uniform vec3 uBg; in float vA; out vec4 o; void main(){ o = vec4(uCol.rgb, uCol.a * vA); }`;

function sh(gl: WebGL2RenderingContext, type: number, src: string) {
  const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
  return s;
}
function prog(gl: WebGL2RenderingContext, vs: string, fs: string) {
  const p = gl.createProgram()!; gl.attachShader(p, sh(gl, gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl, gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "link");
  return p;
}

// ---------- small matrix helpers (column-major) ----------
export function perspective(fovy: number, aspect: number, near: number, far: number) {
  const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]);
}
export function lookAt(e: V3, c: V3, up: V3) {
  let zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2]; let l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
  let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx; l = Math.hypot(xx, xy, xz); xx /= l; xy /= l; xz /= l;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  return new Float32Array([xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0,
    -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1]);
}
export function mul(a: Float32Array, b: Float32Array) {
  const o = new Float32Array(16);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = s; }
  return o;
}

/** Hall seat layout (identical to components/Hall.astro), unit outer radius scaled by RO. */
export function hallSeats(total: number, RO: number): Seat[] {
  const rows = 7, RI = 0.36;
  const radii = Array.from({ length: rows }, (_, i) => RI + ((1 - RI) * i) / (rows - 1));
  const sumR = radii.reduce((a, b) => a + b, 0);
  const perRow = radii.map((r) => Math.floor((total * r) / sumR));
  let rest = total - perRow.reduce((a, b) => a + b, 0);
  for (let i = rows - 1; rest > 0; i = (i - 1 + rows) % rows, rest--) perRow[i]++;
  const seats: Seat[] = [];
  radii.forEach((r, i) => {
    const n = perRow[i];
    for (let k = 0; k < n; k++) { const a = n === 1 ? Math.PI / 2 : Math.PI - (Math.PI * k) / (n - 1); seats.push({ x: RO * r * Math.cos(a), y: RO * r * Math.sin(a), a, row: i }); }
  });
  seats.sort((p, q) => q.a - p.a || Math.hypot(p.x, p.y) - Math.hypot(q.x, q.y));
  return seats;
}

export class Monolith {
  gl: WebGL2RenderingContext; canvas: HTMLCanvasElement;
  private p: WebGLProgram; private lp: WebGLProgram; private vao: WebGLVertexArrayObject; private lvao: WebGLVertexArrayObject;
  private tex: WebGLTexture; private ftex: WebGLTexture; spark: V3 = [1, 1, 1]; ghost: V3 = [0.1, 0.12, 0.17]; private texW = 2048; private chunks = 1; private nInst = 0; private nLine = 0; private nRing = 0;
  private lbuf: WebGLBuffer; private pickFb: WebGLFramebuffer | null = null; private pickTex: WebGLTexture | null = null; private pickW = 0; private pickH = 0;
  private U: Record<string, WebGLUniformLocation | null> = {}; private LU: Record<string, WebGLUniformLocation | null> = {};
  vp = new Float32Array(16); eye: V3 = [0, 0, 0]; focusDist = 40;
  bg: V3 = [0.05, 0.07, 0.11]; lineCol: [number, number, number, number] = [1, 1, 1, 0.1]; accent: V3 = [0.54, 0.7, 1];
  cut = 0; hover: [number, number] = [-1, -1]; hi: number[][] = [];
  constructor(canvas: HTMLCanvasElement, private L: Layout, private T: number) {
    this.canvas = canvas;
    const gl = canvas.getContext("webgl2", { antialias: true, alpha: false, preserveDrawingBuffer: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("webgl2");
    this.gl = gl;
    this.p = prog(gl, VS, FS); this.lp = prog(gl, LVS, LFS);
    for (const n of ["uVP", "uCut", "uDz", "uW", "uDepth", "uPre", "uTexW", "uChunks", "uBg", "uEye", "uLight", "uFog", "uHi", "uHiN", "uHover", "uPick", "uFlag", "uSpark", "uPix", "uDzF", "uGhost", "uNear"]) this.U[n] = gl.getUniformLocation(this.p, n);
    for (const n of ["uVP", "uCol", "uBg"]) this.LU[n] = gl.getUniformLocation(this.lp, n);

    // unit box: x,y in [-.5,.5], z in [0,1]; 6 faces with normals
    const F: [V3, V3[]][] = [
      [[0, 0, 1], [[-.5, -.5, 1], [.5, -.5, 1], [.5, .5, 1], [-.5, .5, 1]]], [[0, 0, -1], [[.5, -.5, 0], [-.5, -.5, 0], [-.5, .5, 0], [.5, .5, 0]]],
      [[1, 0, 0], [[.5, -.5, 1], [.5, -.5, 0], [.5, .5, 0], [.5, .5, 1]]], [[-1, 0, 0], [[-.5, -.5, 0], [-.5, -.5, 1], [-.5, .5, 1], [-.5, .5, 0]]],
      [[0, 1, 0], [[-.5, .5, 1], [.5, .5, 1], [.5, .5, 0], [-.5, .5, 0]]], [[0, -1, 0], [[-.5, -.5, 0], [.5, -.5, 0], [.5, -.5, 1], [-.5, -.5, 1]]],
    ];
    const vb: number[] = [];
    for (const [n, q] of F) for (const k of [0, 1, 2, 0, 2, 3]) vb.push(...q[k], ...n);
    // instances: one per (seat, day)
    const inst = new Float32Array(L.seats.length * L.days.length * 8);
    let o = 0;
    L.seats.forEach((s, si) => L.days.forEach((d) => { inst.set([s.x, s.y, s.a, si, d.i0, d.i1, L.z[d.i0], 0], o); o += 8; }));
    this.nInst = L.seats.length * L.days.length;
    this.vao = gl.createVertexArray()!; gl.bindVertexArray(this.vao);
    const b1 = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b1); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vb), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    const b2 = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b2); gl.bufferData(gl.ARRAY_BUFFER, inst, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, 0); gl.vertexAttribDivisor(2, 1);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 32, 16); gl.vertexAttribDivisor(3, 1);
    gl.bindVertexArray(null);
    // guide lines (floor rails, month ticks, cut outline): rebuilt with setGuides
    this.lvao = gl.createVertexArray()!; this.lbuf = gl.createBuffer()!;
    gl.bindVertexArray(this.lvao); gl.bindBuffer(gl.ARRAY_BUFFER, this.lbuf);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 16, 12);
    gl.bindVertexArray(null);
    this.tex = gl.createTexture()!; this.ftex = gl.createTexture()!;
    const max = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE) as number);
    this.chunks = Math.ceil((T + 1) / max); this.texW = Math.ceil((T + 1) / this.chunks);
  }

  /** colours: RGBA8 per cell [t*seats + seat]; builds per-seat prefix sums and uploads them. */
  setColors(col: Uint8Array, flag: Uint8Array) {
    const gl = this.gl, S = this.L.seats.length, W = this.texW, C = this.chunks, T = this.T;
    const pre = new Uint32Array(W * S * C * 4), fp = new Uint32Array(W * S * C);
    for (let s = 0; s < S; s++) {
      let r = 0, g = 0, b = 0, a = 0, f = 0; const base = s * C * W;
      for (let k = 0; k <= T; k++) {
        const q = base + Math.floor(k / W) * W + (k % W), o = q * 4;
        pre[o] = r; pre[o + 1] = g; pre[o + 2] = b; pre[o + 3] = a; fp[q] = f;
        if (k < T) { const c = (k * S + s) * 4; r += col[c]; g += col[c + 1]; b += col[c + 2]; a += col[c + 3]; f += flag[k * S + s]; }
      }
    }
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32UI, W, S * C, 0, gl.RGBA_INTEGER, gl.UNSIGNED_INT, pre);
    gl.bindTexture(gl.TEXTURE_2D, this.ftex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32UI, W, S * C, 0, gl.RED_INTEGER, gl.UNSIGNED_INT, fp);
  }

  /** guide lines as x,y,z,alpha per vertex (pairs); `ring` is drawn in the accent colour. */
  setGuides(lines: number[], ring: number[]) {
    const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, this.lbuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([...lines, ...ring]), gl.DYNAMIC_DRAW);
    this.nLine = lines.length / 4; this.nRing = ring.length / 4;
  }

  /** shift: horizontal offset of the image centre in NDC (negative = left), to keep the object clear of the panel. */
  setCamera(eye: V3, target: V3, aspect: number, shift = 0) {
    this.eye = eye;
    const dist = Math.hypot(eye[0] - target[0], eye[1] - target[1], eye[2] - target[2]); this.focusDist = dist;
    const P = perspective(0.56, aspect, Math.max(0.1, dist * 0.02), dist + this.L.length + 400); P[8] = -shift;
    this.vp = mul(P, lookAt(eye, target, [0, 1, 0]));
  }

  project(p: V3): [number, number, number] | null {
    const m = this.vp, x = p[0], y = p[1], z = p[2];
    const w = m[3] * x + m[7] * y + m[11] * z + m[15]; if (w <= 0.01) return null;
    const cx = (m[0] * x + m[4] * y + m[8] * z + m[12]) / w, cy = (m[1] * x + m[5] * y + m[9] * z + m[13]) / w;
    return [(cx * 0.5 + 0.5) * this.canvas.clientWidth, (0.5 - cy * 0.5) * this.canvas.clientHeight, w];
  }

  private drawBoxes(pick: boolean) {
    const gl = this.gl, U = this.U, L = this.L;
    gl.useProgram(this.p);
    gl.uniformMatrix4fv(U.uVP, false, this.vp);
    gl.uniform1f(U.uCut, this.cut); gl.uniform1f(U.uDz, L.dz);
    const sp = (L.RO * (1 - 0.36)) / 6; gl.uniform1f(U.uW, sp * 0.44); gl.uniform1f(U.uDepth, sp * 0.44);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.uniform1i(U.uPre, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.ftex); gl.uniform1i(U.uFlag, 1); gl.uniform3fv(U.uSpark, this.spark);
    gl.uniform1i(U.uTexW, this.texW); gl.uniform1i(U.uChunks, this.chunks);
    gl.uniform3fv(U.uBg, this.bg); gl.uniform3fv(U.uGhost, this.ghost); gl.uniform3fv(U.uEye, this.eye);
    const l = [-0.45, 0.8, 0.4], n = Math.hypot(...l); gl.uniform3f(U.uLight, l[0] / n, l[1] / n, l[2] / n);
    gl.uniform1f(U.uFog, 1 / (L.length * 0.75)); gl.uniform1f(U.uNear, this.focusDist * 0.85);
    gl.uniform1f(U.uPix, (2 * Math.tan(0.28)) / Math.max(1, this.canvas.height)); gl.uniform1f(U.uDzF, L.dz);
    const hi = new Float32Array(16); this.hi.slice(0, 4).forEach((h, k) => hi.set([h[0], h[1], h[2], 1], k * 4));
    gl.uniform4fv(U.uHi, hi); gl.uniform1i(U.uHiN, Math.min(4, this.hi.length));
    gl.uniform2f(U.uHover, this.hover[0], this.hover[1]); gl.uniform1i(U.uPick, pick ? 1 : 0);
    gl.bindVertexArray(this.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, this.nInst); gl.bindVertexArray(null);
  }

  render() {
    const gl = this.gl, c = this.canvas;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, c.width, c.height);
    gl.clearColor(this.bg[0], this.bg[1], this.bg[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
    this.drawBoxes(false);
    if (this.nLine || this.nRing) {
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      gl.useProgram(this.lp); gl.uniformMatrix4fv(this.LU.uVP, false, this.vp); gl.uniform4fv(this.LU.uCol, this.lineCol); gl.uniform3fv(this.LU.uBg, this.bg);
      gl.bindVertexArray(this.lvao); gl.drawArrays(gl.LINES, 0, this.nLine);
      if (this.nRing) { gl.uniform4f(this.LU.uCol, this.accent[0], this.accent[1], this.accent[2], 0.9); gl.drawArrays(gl.LINES, this.nLine, this.nRing); }
      gl.bindVertexArray(null);
      gl.depthMask(true); gl.disable(gl.BLEND);
    }
  }

  /** seat and vote under a CSS-pixel position, or null. */
  pick(px: number, py: number): [number, number] | null {
    const gl = this.gl, c = this.canvas, w = c.width, h = c.height;
    if (!this.pickFb || this.pickW !== w || this.pickH !== h) {
      this.pickFb = this.pickFb ?? gl.createFramebuffer(); this.pickTex = this.pickTex ?? gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.pickTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      const rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.pickFb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.pickTex, 0);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
      this.pickW = w; this.pickH = h;
    }
    const sx = Math.round(px * (w / c.clientWidth)), sy = h - 1 - Math.round(py * (h / c.clientHeight));
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.pickFb); gl.viewport(0, 0, w, h);
    gl.enable(gl.SCISSOR_TEST); gl.scissor(sx, sy, 1, 1);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    const hv = this.hover, hn = this.hi; this.hover = [-1, -1]; this.hi = [];
    this.drawBoxes(true);
    this.hover = hv; this.hi = hn;
    const px4 = new Uint8Array(4); gl.readPixels(sx, sy, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px4);
    gl.disable(gl.SCISSOR_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (!px4[0]) return null;
    return [px4[0] - 1, px4[1] * 256 + px4[2]];
  }
}
