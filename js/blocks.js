'use strict';
// Blocks: the picture built out of chunky, slightly chipped stone blocks standing at different heights, like ASCII
// art made of bricks. Each block takes the color of its bit of the picture; the brighter that bit, the further the
// block stands out. Where the picture is busy (a face, an edge) the blocks split into halves and quarters, as in a
// hand-laid mosaic; where it's plain they stay big. Lit from the top left, so every block casts a shadow.
//
// It all runs on the graphics chip, every frame:
//   prep    the picture averaged into small squares (a quarter of a big block each)
//   cells   for each small square: which block it belongs to (big, half or quarter) and that block's color. A block
//           that was big last frame stays big a little longer (and the same for halves), so they don't flicker.
//   render  looks along each pixel's line of sight into the stone wall, finds the first block face it meets (tops,
//           chipped bevels, the sides of tall blocks when seen at an angle), shades it and checks for shadow.
// js/app.js runs it over the finished picture (the Effect stack's Whole picture, or Classic after Fractal wrap).
window.PhosphorBlocks = (() => {
const DEFAULTS = { blkAmt: 0, blkSize: 35, blkDetail: 55, blkDepth: 60, blkView: 25, blkShadow: 55, blkRough: 70,
  blkGrey: false, blkInvert: false, blkMusic: true };
const RECIPES = {
  'Stone relief': { blkSize: 30, blkDetail: 60, blkDepth: 60, blkView: 15, blkShadow: 60, blkRough: 75, blkGrey: true, blkInvert: false },
  'Mosaic':       { blkSize: 22, blkDetail: 75, blkDepth: 25, blkView: 10, blkShadow: 40, blkRough: 50, blkGrey: false, blkInvert: false },
  'Skyline':      { blkSize: 45, blkDetail: 35, blkDepth: 100, blkView: 70, blkShadow: 75, blkRough: 35, blkGrey: false, blkInvert: false },
  'Rubble':       { blkSize: 55, blkDetail: 85, blkDepth: 80, blkView: 40, blkShadow: 55, blkRough: 100, blkGrey: true, blkInvert: false },
  'Carved':       { blkSize: 30, blkDetail: 60, blkDepth: 55, blkView: 20, blkShadow: 60, blkRough: 70, blkGrey: true, blkInvert: true },
};

const VS = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;
// One texel per small square: its average color
const FS_PREP = `#version 300 es
precision highp float;
uniform sampler2D uSrc;
uniform vec2 uOut;     // the finished picture's size
uniform float uSf;     // a small square's size in pixels
out vec4 o;
void main() {
  vec2 c = gl_FragCoord.xy * uSf;   // the square's middle, in pixels (texel centre x square size)
  vec3 s = vec3(0.0);
  for (int y = 0; y < 3; y++) for (int x = 0; x < 3; x++) {
    vec2 q = c + (vec2(float(x), float(y)) - 1.0) * uSf * 0.33;
    s += texture(uSrc, clamp(q / uOut, vec2(0.0), vec2(1.0))).rgb;
  }
  o = vec4(clamp(s / 9.0, 0.0, 1.0), 1.0);
}`;
// For each small square: the block it belongs to. a = 1 big, 0.5 half, 0 quarter; rgb that block's color.
const FS_CELLS = `#version 300 es
precision highp float;
uniform sampler2D uPrep, uPrev;
uniform ivec2 uGrid;
uniform float uThr, uHavePrev, uRand;
out vec4 o;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
vec3 at(ivec2 f) { return texelFetch(uPrep, min(f, uGrid - 1), 0).rgb; }
void main() {
  ivec2 f = ivec2(gl_FragCoord.xy);
  float prev = uHavePrev > 0.5 ? texelFetch(uPrev, f, 0).a : 0.0;
  // the big block: 4 x 4 small squares
  ivec2 g = (f / 4) * 4;
  vec3 sum = vec3(0.0); float lo = 9.0, hi = -9.0;
  for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) {
    vec3 c = at(g + ivec2(x, y)); float l = lum(c);
    sum += c; lo = min(lo, l); hi = max(hi, l);
  }
  // a block that was this size last frame keeps it a little longer, so the split doesn't flicker
  // some stones are broken up anyway, however plain the picture is there (more with Rough stone)
  bool breakBig = hash(vec2(g) * 0.37 + 11.0) < 0.35 * uRand, breakMid = hash(vec2((f / 2) * 2) * 0.53 + 5.0) < 0.3 * uRand;
  if (!breakBig && hi - lo < uThr * (prev > 0.75 ? 1.4 : 1.0)) { o = vec4(sum / 16.0, 1.0); return; }
  ivec2 h = (f / 2) * 2;
  sum = vec3(0.0); lo = 9.0; hi = -9.0;
  for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) {
    vec3 c = at(h + ivec2(x, y)); float l = lum(c);
    sum += c; lo = min(lo, l); hi = max(hi, l);
  }
  if (!breakMid && hi - lo < uThr * 0.75 * (prev > 0.25 && prev < 0.75 ? 1.4 : 1.0)) { o = vec4(sum / 4.0, 0.5); return; }
  o = vec4(at(f), 0.0);
}`;
const FS_RENDER = `#version 300 es
precision highp float;
uniform sampler2D uCells, uSrc;
uniform ivec2 uGrid;
uniform vec2 uOut;
uniform float uBig, uSf, uScale, uDepth, uRough, uInvert, uGrey, uAmt, uT, uKick, uHmax, uShadow;
uniform vec2 uTilt;     // straight tilt of the view (pixels of shift per pixel of height)
uniform float uPersp;   // how much tall blocks lean away from the middle
uniform vec3 uL;        // the light's direction
out vec4 o;
float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { return 0.65 * vnoise(p) + 0.35 * vnoise(p * 2.37 + 7.7); }
// The grid is bent a little, so the joints between stones wander instead of running in straight lines
vec2 bend(vec2 q) {
  vec2 w = vec2(vnoise(q / (uBig * 1.9)), vnoise(q / (uBig * 1.9) + 31.7)) - 0.5;
  return q + w * uRough * uBig * 0.55;
}
// The stone under point q (pixels): its corner, size, color and random numbers of its own
void cellAt(vec2 q, out vec2 org, out float cs, out vec3 col) {
  ivec2 fi = clamp(ivec2(floor(q / uSf)), ivec2(0), uGrid - 1);
  vec4 c = texelFetch(uCells, fi, 0);
  cs = uSf * (c.a > 0.75 ? 4.0 : c.a > 0.25 ? 2.0 : 1.0);
  org = floor(q / cs) * cs;
  col = c.rgb;
}
vec4 ids(vec2 org, float cs) {
  vec2 c = org / cs + vec2(cs * 0.173, cs * 0.311);
  return vec4(hash(c), hash(c + 7.1), hash(c + 3.7), hash(c + 13.3));
}
// How far point v is outside a box of half-size b with corners rounded by r (negative inside)
float sdBox(vec2 v, vec2 b, float r) { vec2 d = abs(v) - b + r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }
// How high the stone stands at point q, in pixels
float H(vec2 q) {
  vec2 w = bend(q), org; float cs; vec3 col;
  cellAt(w, org, cs, col);
  vec4 id = ids(org, cs);
  float R = uRough;
  float l = lum(col);
  if (uInvert > 0.5) l = 1.0 - l;
  float hb = uDepth * (0.12 + 0.88 * pow(clamp(l, 0.0, 1.0), 0.85));
  hb += (id.x - 0.5) * R * 0.55 * uDepth;                          // stones of different thickness
  hb += sin(uT * 0.7 + id.x * 6.283) * R * 0.04 * uDepth;         // the stones shift a little, as if settling
  hb += uKick * id.y * uDepth * 0.7;                               // a hit on the music jolts some of them up
  hb = max(hb, 0.1 * uDepth);
  // Each stone's outline: a little smaller than its place by a different amount on each side, nudged off centre,
  // turned a few degrees, with rounded corners of its own
  vec2 half_ = cs * (0.5 - 0.02 - R * vec2(0.01 + 0.05 * id.z, 0.01 + 0.05 * id.w));
  vec2 ctr = org + 0.5 * cs + (vec2(id.y, id.w) - 0.5) * R * cs * 0.1;
  float ang = (id.z - 0.5) * R * 0.22, ca = cos(ang), sa = sin(ang);
  vec2 v = mat2(ca, -sa, sa, ca) * (w - ctr);
  float rad = min(min(half_.x, half_.y), cs * (0.03 + 0.2 * R * id.x));
  float d = sdBox(v, half_, rad);
  // chipped, broken edges: big bites and small chips, each stone its own
  d += (fbm(w / (cs * 0.28) + id.y * 23.0) - 0.5) * R * cs * 0.14;
  d += (vnoise(w / (2.5 * uScale) + id.x * 17.0) - 0.5) * R * 1.8 * uScale;
  if (d > -0.4 * uScale) return 0.0;
  float e = -d;
  // a rounded shoulder down to the joint, wider on some stones than others
  float bw = cs * (0.05 + 0.16 * R * (0.4 + id.w)) + uScale;
  float sh = clamp(e / bw, 0.0, 1.0);
  sh = 1.0 - (1.0 - sh) * (1.0 - sh);
  // a top that isn't flat: tilted, slightly domed, lumpy and pitted
  vec2 lc = v / cs;
  vec2 sl = (vec2(id.y, id.z) - 0.5) * R * 0.45;
  float top = hb + dot(lc, sl) * cs;
  top -= dot(lc, lc) * R * id.w * cs * 0.35;
  top += (fbm(w / (cs * 0.22) + id.x * 9.0) - 0.5) * R * cs * 0.14;
  top -= smoothstep(0.62, 0.8, vnoise(w / (3.0 * uScale) + id.z * 5.0)) * R * 1.5 * uScale;   // pits
  return max(0.0, top * mix(0.55, 1.0, sh) - (1.0 - sh) * min(bw, hb) * 0.5);
}
void main() {
  vec2 p = gl_FragCoord.xy;
  vec2 V = uTilt + uPersp * (p - 0.5 * uOut) / uOut.y;   // where a point one pixel high appears to move to
  float vl = length(V);
  // Look down the line of sight from the highest any stone can be, find the first stone it meets
  int n = int(clamp(ceil(vl * uHmax / (1.1 * uScale)), 1.0, 40.0));
  float t = 0.0, prevT = uHmax;
  for (int i = 0; i < 40; i++) {
    if (i >= n) break;
    t = uHmax * (1.0 - float(i + 1) / float(n));
    if (H(p - V * t) >= t) break;
    prevT = t;
  }
  float lo = t, hi = prevT;
  for (int i = 0; i < 5; i++) { float m = 0.5 * (lo + hi); if (H(p - V * m) >= m) lo = m; else hi = m; }
  t = lo;
  vec2 q = p - V * t;
  float hq = H(q);
  if (n == 1) t = hq;   // straight down: the top is where it is
  // Its slope, from the heights around it (steep at the sides of a block)
  float e = uScale;
  vec3 nrm = normalize(vec3(H(q - vec2(e, 0.0)) - H(q + vec2(e, 0.0)), H(q - vec2(0.0, e)) - H(q + vec2(0.0, e)), 2.0 * e));
  vec2 w = bend(q), org; float cs; vec3 col;
  cellAt(w, org, cs, col);
  vec4 id = ids(org, cs);
  // The stone's own color: the picture's, or grey stone getting lighter with the picture
  float l = lum(col), R = uRough;
  vec3 alb = uGrey > 0.5 ? vec3(0.42 + 0.5 * l) * vec3(1.0, 0.985, 0.96) : col * 1.08 + 0.02;
  // no two stones alike: a little lighter or darker, warmer or cooler
  alb *= 1.0 + (id.x - 0.5) * 0.35 * R;
  alb *= mix(vec3(1.0), mix(vec3(1.06, 1.0, 0.92), vec3(0.93, 0.98, 1.06), id.y), R * (uGrey > 0.5 ? 0.9 : 0.4));
  // grain, mottling, dark flecks and pale veins
  alb *= 1.0 - R * 0.25 + R * 0.35 * vnoise(w / (1.3 * uScale) + 3.0);
  alb *= 1.0 - R * 0.25 * (fbm(w / (cs * 0.35) + id.z * 40.0) - 0.3);
  alb *= 1.0 - R * 0.45 * smoothstep(0.7, 0.85, vnoise(w / (1.8 * uScale) + id.w * 50.0));
  alb += R * 0.08 * smoothstep(0.47, 0.5, 0.5 - abs(vnoise(w / (cs * 0.5) + id.x * 70.0) - 0.5)) * (uGrey > 0.5 ? 1.0 : 0.4);
  // The gaps between blocks are dark; so is low down the side of a tall block
  float wall = clamp((hq - t) / (0.08 * hq + uScale), 0.0, 1.0);
  float ao = mix(1.0, mix(0.35, 1.0, clamp(t / max(hq, 1.0), 0.0, 1.0)), wall);
  if (hq < 0.01) ao = 0.3;
  // Shadow: walk towards the light and see if a taller stone is in the way
  float sh = 1.0;
  if (uShadow > 0.0) {
    vec2 ld = normalize(uL.xy); float rise = uL.z / max(0.05, length(uL.xy));
    float reach = min(uHmax / rise, 3.0 * cs + 12.0 * uScale);
    for (int i = 1; i <= 9; i++) {
      float s = reach * (float(i) - 0.5 * hash(p + float(i))) / 9.0;
      float hz = t + s * rise, ho = H(q + ld * s);
      sh = min(sh, clamp(1.0 - (ho - hz) / (2.0 * uScale), 0.0, 1.0));
    }
    sh = mix(1.0, sh, uShadow);
  }
  float dif = max(dot(nrm, normalize(uL)), 0.0);
  vec3 c = alb * (0.26 + 1.15 * dif * sh) * ao;
  // a little shine on the lit edges
  c += pow(max(dot(reflect(-normalize(uL), nrm), vec3(0.0, 0.0, 1.0)), 0.0), 18.0) * 0.12 * sh * (1.0 - uRough * 0.5);
  vec3 orig = texture(uSrc, p / uOut).rgb;
  o = vec4(mix(orig, clamp(c, 0.0, 1.0), uAmt), 1.0);
}`;

function create(gl) {
  function compile(type, src) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('Blocks shader: ' + gl.getShaderInfoLog(s));
    return s;
  }
  function program(fs) {
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, VS)); gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('Blocks program: ' + gl.getProgramInfoLog(p));
    const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const nm = gl.getActiveUniform(p, i).name; u[nm] = gl.getUniformLocation(p, nm); }
    return { p, u };
  }
  const prep = program(FS_PREP), cells = program(FS_CELLS), rend = program(FS_RENDER);
  const vao = gl.createVertexArray();
  function target(w, h, linear) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const f = linear ? gl.LINEAR : gl.NEAREST;
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, f], [gl.TEXTURE_MAG_FILTER, f], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return { t, f: fb, w, h };
  }
  const drop = (x) => { if (x) { gl.deleteTexture(x.t); gl.deleteFramebuffer(x.f); } };

  function state() { return { out: null, prep: null, cells: [null, null], cur: 0, havePrev: false, t: Math.random() * 100, kick: 0, kickV: 0, swell: 0 }; }
  function release(st) {
    if (!st) return;
    drop(st.out); drop(st.prep); drop(st.cells[0]); drop(st.cells[1]);
    st.out = st.prep = null; st.cells = [null, null]; st.havePrev = false;
  }

  // One frame over src (the finished picture, outW x outH). s: the settings. opt: { amt, music: { on, lvl, hit } }
  function run(st, src, outW, outH, s, dt, opt = {}) {
    const vaoWas = gl.getParameter(gl.VERTEX_ARRAY_BINDING), blendWas = gl.isEnabled(gl.BLEND);
    dt = Math.min(0.25, Math.max(1 / 240, dt || 1 / 60));
    const scale = Math.max(0.25, outH / 1080);
    const big = (12 + 108 * Math.pow(s.blkSize / 100, 1.3)) * scale;
    const sf = Math.max(2, big / 4);
    const gw = Math.ceil(outW / sf), gh = Math.ceil(outH / sf);
    if (!st.out || st.out.w !== outW || st.out.h !== outH) { drop(st.out); st.out = target(outW, outH, true); }
    if (!st.prep || st.prep.w !== gw || st.prep.h !== gh) {
      drop(st.prep); drop(st.cells[0]); drop(st.cells[1]);
      st.prep = target(gw, gh, false); st.cells = [target(gw, gh, false), target(gw, gh, false)]; st.havePrev = false;
    }
    // The music: the level lifts every block, a hit jolts some of them up and lets them settle
    const M = opt.music || {}, mOn = !!(M.on && s.blkMusic);
    if (mOn && M.hit > 0) st.kickV += 0.8 + Math.min(1.5, M.hit);
    st.kick += st.kickV * dt * 6; st.kickV *= Math.exp(-dt * 10); st.kick *= Math.exp(-dt * 5);
    st.swell += ((mOn ? Math.min(1.5, M.lvl || 0) : 0) - st.swell) * (1 - Math.exp(-dt * 8));
    st.t += dt;
    const rough = s.blkRough / 100;
    const depth = (4 + 76 * Math.pow(s.blkDepth / 100, 1.2)) * scale * (1 + 0.6 * st.swell);
    const kick = Math.min(1.2, st.kick);
    const hmax = depth * (1.15 + 0.5 * rough + 0.7 * kick) + big * 0.25 * rough + 2 * scale;
    const view = s.blkView / 100;

    gl.bindVertexArray(vao);
    gl.disable(gl.BLEND);
    // prep
    gl.bindFramebuffer(gl.FRAMEBUFFER, st.prep.f); gl.viewport(0, 0, gw, gh);
    gl.useProgram(prep.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src); gl.uniform1i(prep.u.uSrc, 0);
    gl.uniform2f(prep.u.uOut, outW, outH); gl.uniform1f(prep.u.uSf, sf);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // cells (ping-pong, so each frame sees last frame's block sizes)
    const prev = st.cells[st.cur], next = st.cells[1 - st.cur];
    gl.bindFramebuffer(gl.FRAMEBUFFER, next.f);
    gl.useProgram(cells.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, st.prep.t); gl.uniform1i(cells.u.uPrep, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, prev.t); gl.uniform1i(cells.u.uPrev, 1);
    gl.uniform2i(cells.u.uGrid, gw, gh);
    gl.uniform1f(cells.u.uThr, s.blkDetail >= 100 ? 0 : 0.55 * Math.pow(1 - s.blkDetail / 100, 2.2) + 0.008);
    gl.uniform1f(cells.u.uHavePrev, st.havePrev ? 1 : 0); gl.uniform1f(cells.u.uRand, s.blkRough / 100);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    st.cur = 1 - st.cur; st.havePrev = true;
    // render
    gl.bindFramebuffer(gl.FRAMEBUFFER, st.out.f); gl.viewport(0, 0, outW, outH);
    const u = rend.u;
    gl.useProgram(rend.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, next.t); gl.uniform1i(u.uCells, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, src); gl.uniform1i(u.uSrc, 1);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform2i(u.uGrid, gw, gh); gl.uniform2f(u.uOut, outW, outH);
    gl.uniform1f(u.uSf, sf); gl.uniform1f(u.uBig, big); gl.uniform1f(u.uScale, scale); gl.uniform1f(u.uDepth, depth);
    gl.uniform1f(u.uRough, rough); gl.uniform1f(u.uInvert, s.blkInvert ? 1 : 0); gl.uniform1f(u.uGrey, s.blkGrey ? 1 : 0);
    gl.uniform1f(u.uAmt, Math.max(0, Math.min(1, opt.amt ?? 1))); gl.uniform1f(u.uT, st.t); gl.uniform1f(u.uKick, kick);
    gl.uniform1f(u.uHmax, hmax);
    // View: 0 looks straight down; higher tilts the view (the sides of tall blocks show) and leans them away from the middle
    gl.uniform2f(u.uTilt, 0, 0.25 * view); gl.uniform1f(u.uPersp, 0.9 * view);
    // Shadows: a lower sun throws longer shadows
    const sh = s.blkShadow / 100, elev = 1.1 - 0.75 * sh;
    gl.uniform3f(u.uL, -0.62 * Math.cos(elev), 0.78 * Math.cos(elev), Math.sin(elev));
    gl.uniform1f(u.uShadow, sh > 0 ? Math.min(1, 0.35 + sh) * 0.85 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(vaoWas);
    if (blendWas) gl.enable(gl.BLEND);
    return st.out.t;
  }
  return { state, run, release };
}
return { DEFAULTS, RECIPES, create };
})();
