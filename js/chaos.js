'use strict';
// Chaos game: the old trick of starting anywhere inside a triangle, picking a corner at random and hopping halfway
// to it, over and over, which draws a Sierpinski triangle. Here, after ejgen's posts on r/generative, every hop
// picks several corners (or side midpoints) at random and moves toward their average—either plain, weighted toward
// the farthest picks (nonlinear caustic stars and frost veins), or weighted toward the closest picks (crisp geometric
// kaleidoscopes)—and the polygon itself can be made fractal.
//
// Every dot is plotted as a sharp 1-pixel point (never soft multi-pixel blobs or neighbor-blurred) into an RGBA16F
// density map, and 2D flat patterns fold their exact N-fold rotational (and 2N-fold mirror) symmetry in FS_SHOW to
// multiply effective density up to 24x with zero blur and zero frame-to-frame smear.
window.PhosphorChaos = (() => {
// A loop's settings (the app keeps them with the loop's look): sides 3-12, the rest 0-100. Drift (the app's doing,
// see chaosDrift in js/app.js) moves the faders about by themselves, at chaosSpeed; Corners too unless chaosDriftSides is off.
const DEFAULTS = { chaosSides: 6, chaosMix: 30, chaosJump: 50, chaosDeep: 0, chaosMove: 35, chaosColor: 6, chaosWeight: 1,
  chaosDrift: false, chaosSpeed: 40, chaosDriftSides: true, chaosDriftMove: true,
  chaosDim: 0, chaosView: 0, chaosCrisp: true, chaosSolid: false, chaosMandala: true, chaosShimmer: false };   // Weight: 0 Plain, 1 Farthest, 2 Closest; Flat (0) or 3D (1); in 3D: 0 Turning, 1 Slices, 2 Fly-through
const WEIGHTS = ['Plain', 'Farthest', 'Closest'];
// The sets of colors. A ramp's eight colors run from where few dots land to where the most do; the dark ones in
// between carve crisp contour bands and dark cores into high-density caustic ridges. Corners gives each dot the color
// of the corner it last hopped towards; Rainbow is the Point cloud's rainbow (the whole color wheel, sliding along).
const PALETTES = [
  { name: 'Neon', c: [[0, 0, 0], [.08, .03, .42], [.14, .54, .95], [.02, .04, .18], [.85, .34, .06], [.95, .08, .18], [.04, .10, .18], [.28, 1, .84]] },
  { name: 'Lime', c: [[0, 0, 0], [.02, .32, .05], [.28, .80, .10], [.88, .92, .12], [.03, .08, .32], [.94, .48, .08], [.88, .10, .12], [1, .97, .88]] },
  { name: 'Corners', mode: 1 },
  { name: 'Phosphor', c: [[0, 0, 0], [.18, .03, .32], [.58, .12, .78], [.05, .01, .12], [.98, .28, .74], [.32, .05, .48], [.08, .02, .14], [1, .94, 1]] },
  { name: 'Rainbow', mode: 2 },
  { name: 'Fire', c: [[0, 0, 0], [.36, .02, .02], [.88, .14, .03], [.10, .01, .02], [1, .55, .06], [.58, .08, .02], [.12, .03, .01], [1, .97, .65]] },
  { name: 'Ice', c: [[0, 0, 0], [.02, .10, .32], [.05, .38, .68], [.28, .82, .94], [.90, .99, 1], [.12, .56, .74], [.02, .14, .40], [.01, .04, .18]] },
  { name: 'Sunset', c: [[0, 0, 0], [.25, .04, .38], [.85, .12, .50], [.10, .02, .14], [1, .48, .15], [.72, .10, .32], [.14, .03, .08], [1, .92, .48]] },
  { name: 'Ocean', c: [[0, 0, 0], [.02, .16, .28], [.04, .58, .62], [.01, .06, .14], [.22, .94, .60], [.05, .32, .74], [.02, .08, .16], [.84, 1, .96]] },
  { name: 'Gold', c: [[0, 0, 0], [.26, .13, .02], [.82, .56, .10], [.08, .04, .01], [1, .84, .34], [.52, .28, .05], [.10, .06, .02], [1, .98, .84]] },
  { name: 'Candy', c: [[0, 0, 0], [.45, .05, .40], [1, .35, .70], [.10, .03, .16], [.30, .92, 1], [.96, .86, .25], [.14, .05, .20], [1, 1, 1]] },
  { name: 'Mono', c: [[0, 0, 0], [.24, .24, .26], [.84, .84, .88], [.05, .05, .06], [.58, .58, .62], [1, 1, 1], [.10, .10, .11], [1, 1, 1]] },
];
const COLORS = PALETTES.map((P) => P.name);
// A set's colors as a CSS background, for its button
function preview(i) {
  const P = PALETTES[i] || PALETTES[0];
  if (P.mode === 1) return 'linear-gradient(90deg,#000 0 6%,#e05a5a,#d9d45a,#5ad97a,#5ac8d9,#7a6ee0,#d95ac0)';
  if (P.mode === 2) return 'linear-gradient(90deg,#000 0 6%,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)';
  return 'linear-gradient(90deg,' + P.c.map((c) => `rgb(${c.map((v) => Math.round(v * 255)).join(',')})`).join(',') + ')';
}
const MAX_K = 6, MAX_N = 12, MAX_V3 = 20;
// 3D: the dots hop towards the corners of a solid instead of a flat polygon. The Corners fader (3 to 12) picks one of
// ten solids, from the 4-cornered pyramid (the Sierpinski pyramid) to the 20-cornered dodecahedron. Each is scaled to
// fit a ball of 1. "base" is what's left of a dot's own place at which the solid's copies of itself on its corners
// about touch (nearest two corners apart, against the widest): the middle of the Hop fader, as touchOf is in 2D.
const VIEWS = ['Turning', 'Slices', 'Fly-through'];
const SHAPES = (() => {
  const P = (1 + Math.sqrt(5)) / 2, pm = [-1, 1];
  const ring = (n, y, r, a0 = 0) => Array.from({ length: n }, (_, i) => [r * Math.cos(a0 + 2 * Math.PI * i / n), y, r * Math.sin(a0 + 2 * Math.PI * i / n)]);
  const cube = [], ico = [], cubo = [], dode = [];
  for (const x of pm) for (const y of pm) for (const z of pm) cube.push([x, y, z]);
  for (const a of pm) for (const b of pm) {
    ico.push([0, a, b * P], [a, b * P, 0], [b * P, 0, a]);
    cubo.push([a, b, 0], [a, 0, b], [0, a, b]);
    dode.push([0, a / P, b * P], [a / P, b * P, 0], [a * P, 0, b / P]);
  }
  const axes = [[2, 0, 0], [-2, 0, 0], [0, 2, 0], [0, -2, 0], [0, 0, 2], [0, 0, -2]];
  const list = [
    ['Pyramid', [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]]],
    ['Double pyramid', [[0, 1, 0], [0, -1, 0], ...ring(3, 0, 1)]],
    ['Diamond', [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]],
    ['Gem', [[0, 1, 0], [0, -1, 0], ...ring(5, 0, 1)]],
    ['Cube', cube],
    ['Twisted box', [...ring(4, 0.55, 0.835), ...ring(4, -0.55, 0.835, Math.PI / 4)]],
    ['Icosahedron', ico],
    ['Cuboctahedron', cubo],
    ['Rhombic', [...cube, ...axes]],
    ['Dodecahedron', [...cube, ...dode]],
  ];
  return list.map(([name, L]) => {
    const r = Math.max(...L.map((v) => Math.hypot(...v)));
    L = L.map((v) => v.map((x) => x / r));
    let dmin = Infinity, dmax = 0;
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const d = Math.hypot(L[i][0] - L[j][0], L[i][1] - L[j][1], L[i][2] - L[j][2]); dmin = Math.min(dmin, d); dmax = Math.max(dmax, d); }
    const v = new Float32Array(MAX_V3 * 3); L.forEach((p, i) => v.set(p, i * 3));
    return { name, v, n: L.length, base: dmin / (dmin + dmax) };
  });
})();
const shapeName = (sides) => (SHAPES[Math.round(sides) - 3] || SHAPES[0]).name;
// 3 x 3 turns, as rows, and as GLSL wants them (by columns)
const m3 = {
  axis(ax, a) { const l = Math.hypot(...ax), x = ax[0] / l, y = ax[1] / l, z = ax[2] / l, c = Math.cos(a), s = Math.sin(a), t = 1 - c;
    return [[t * x * x + c, t * x * y - s * z, t * x * z + s * y], [t * x * y + s * z, t * y * y + c, t * y * z - s * x], [t * x * z - s * y, t * y * z + s * x, t * z * z + c]]; },
  mul(A, B) { return A.map((r) => [0, 1, 2].map((j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j])); },
  gl(R) { return new Float32Array([R[0][0], R[1][0], R[2][0], R[0][1], R[1][1], R[2][1], R[0][2], R[1][2], R[2][2]]); },
};
// Mandala view: each solid's symmetry axes, the directions to look along where it repeats evenly round the middle.
// Candidates are the corners, the middles of pairs of corners and the normals of planes through three corners; an axis
// is kept with the most turns (n, 3 to 12) that map the corners onto themselves.
function symAxes(S) {
  const V = []; for (let i = 0; i < S.n; i++) V.push([S.v[i * 3], S.v[i * 3 + 1], S.v[i * 3 + 2]]);
  const cand = new Map();
  const add = (a) => {
    const l = Math.hypot(a[0], a[1], a[2]); if (l < 1e-6) return;
    let u = a.map((x) => x / l);
    if (u[2] < -1e-6 || (Math.abs(u[2]) < 1e-6 && (u[1] < -1e-6 || (Math.abs(u[1]) < 1e-6 && u[0] < 0)))) u = u.map((x) => -x);
    const k = u.map((x) => x.toFixed(3)).join(); if (!cand.has(k)) cand.set(k, u);
  };
  const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  for (const v of V) add(v);
  for (let i = 0; i < V.length; i++) for (let j = i + 1; j < V.length; j++) {
    add([V[i][0] + V[j][0], V[i][1] + V[j][1], V[i][2] + V[j][2]]);
    for (let k = j + 1; k < V.length; k++) add(cr(sub3(V[j], V[i]), sub3(V[k], V[i])));
  }
  const fold = (u) => {
    for (let n = 12; n >= 3; n--) {
      const R = m3.axis(u, 2 * Math.PI / n);
      if (V.every((v) => { const w = [0, 1, 2].map((r) => R[r][0] * v[0] + R[r][1] * v[1] + R[r][2] * v[2]); return V.some((x) => Math.hypot(x[0] - w[0], x[1] - w[1], x[2] - w[2]) < 2e-3); })) return n;
    }
    return 0;
  };
  const out = [];
  for (const u of cand.values()) { const n = fold(u); if (n >= 3) out.push({ a: u, n }); }
  return out;
}
const AXES = [];   // worked out on first use, per solid
const axesOf = (i) => AXES[i] || (AXES[i] = symAxes(SHAPES[i] || SHAPES[0]));
// Quaternions for gliding from one axis to another
const qt = {
  fromTo(a, b) {   // the turn taking direction a to direction b
    const d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    if (d < -0.99999) { const p = Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]; const c = [a[1] * p[2] - a[2] * p[1], a[2] * p[0] - a[0] * p[2], a[0] * p[1] - a[1] * p[0]]; const l = Math.hypot(...c); return [0, c[0] / l, c[1] / l, c[2] / l]; }
    const c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const q = [1 + d, c[0], c[1], c[2]], l = Math.hypot(...q); return q.map((x) => x / l);
  },
  slerp(a, b, t) {
    let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
    if (d < 0) { b = b.map((x) => -x); d = -d; }
    if (d > 0.9995) { const q = a.map((x, i) => x + (b[i] - x) * t), l = Math.hypot(...q); return q.map((x) => x / l); }
    const th = Math.acos(d), s0 = Math.sin((1 - t) * th) / Math.sin(th), s1 = Math.sin(t * th) / Math.sin(th);
    return a.map((x, i) => x * s0 + b[i] * s1);
  },
  mat([w, x, y, z]) {
    return [[1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)], [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)], [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)]];
  },
};
const v3 = { sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  norm: (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; } };
const num = (v, d, a, b) => { v = +v; return Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d; };
function clean(s) {
  s = s || {};
  return { chaosSides: Math.round(num(s.chaosSides, DEFAULTS.chaosSides, 3, MAX_N)), chaosMix: num(s.chaosMix, DEFAULTS.chaosMix, 0, 100),
    chaosJump: num(s.chaosJump, DEFAULTS.chaosJump, 0, 100), chaosDeep: num(s.chaosDeep, DEFAULTS.chaosDeep, 0, 100),
    chaosMove: num(s.chaosMove, DEFAULTS.chaosMove, 0, 100), chaosColor: Math.round(num(s.chaosColor, DEFAULTS.chaosColor, 0, COLORS.length - 1)),
    chaosWeight: Math.round(num(s.chaosWeight, DEFAULTS.chaosWeight, 0, WEIGHTS.length - 1)),
    chaosDrift: !!s.chaosDrift, chaosSpeed: num(s.chaosSpeed, DEFAULTS.chaosSpeed, 0, 100), chaosDriftSides: s.chaosDriftSides !== false, chaosDriftMove: s.chaosDriftMove !== false,
    chaosDim: num(s.chaosDim, 0, 0, 1) >= 0.5 ? 1 : 0, chaosView: Math.round(num(s.chaosView, 0, 0, VIEWS.length - 1)), chaosCrisp: s.chaosCrisp !== false, chaosSolid: !!s.chaosSolid, chaosMandala: s.chaosMandala !== false, chaosShimmer: !!s.chaosShimmer };
}
// Keep it crisp: keeps Corners averaged to whole numbers and caps Hop/Fractal corners to the crisp zones.
const kOf = (mix) => 1 + (MAX_K - 1) * Math.pow(Math.max(0, Math.min(1, mix)), 1.3);   // mix 0-1
const mixFor = (k) => 100 * Math.pow(Math.max(0, (k - 1) / (MAX_K - 1)), 1 / 1.3);     // the fader value for k corners
const kCap = (corners) => corners >= 10 ? 4 : corners >= 8 ? 5 : MAX_K;
const kSnap = (k) => { const f = k - Math.floor(k), x = Math.max(0, Math.min(1, (f - 0.45) / 0.1)); return Math.floor(k) + x * x * (3 - 2 * x); };
const hopFloor = (k) => k <= 1 ? 0.45 : k <= 2 ? 0.35 : k <= 3 ? 0.30 : 0.25;
const DEEP_MAX = 0.45;
const deepCap = (k, corners) => k < 1.5 ? 0.35 : corners >= 10 ? 0.25 : DEEP_MAX;
const cornersOf = (s) => s.chaosDim === 1 ? (SHAPES[Math.round(s.chaosSides) - 3] || SHAPES[0]).n : Math.round(s.chaosSides);
// What a loop's faders really give, held still (for the readouts): corners averaged, Hop and Fractal corners, 0-100
function effective(s) {
  s = clean(s);
  let k = kOf(s.chaosMix / 100), jump = s.chaosJump, deep = s.chaosDeep;
  if (s.chaosCrisp) { k = Math.round(Math.min(k, kCap(cornersOf(s)))); jump = Math.max(jump, 100 * hopFloor(k)); deep = Math.min(deep, 100 * deepCap(k, cornersOf(s))); }
  return { k, jump, deep, cap: s.chaosCrisp ? kCap(cornersOf(s)) : MAX_K, deepMax: s.chaosCrisp ? 100 * deepCap(k, cornersOf(s)) : 100 };
}
// A pattern picked at random (the dice buttons, Surprise me and Autopilot); crisp (the default) keeps to the clean zones;
// dim 0 or 1 asks for a flat or a 3D one (New flat / New 3D), otherwise 3D comes 4 times in 10
function look(crisp = true, dim = null) {
  const r = (a, b) => Math.round(a + Math.random() * (b - a));
  if (dim !== 0 && dim !== 1) dim = Math.random() < 0.4 ? 1 : 0;
  // Favor Farthest (caustic stars/frost) and Closest (kaleidoscope lace) alongside Plain (geometric/cellular mandalas)
  const weight = [1, 1, 1, 2, 2, 0][r(0, 5)];
  if (crisp) {
    const sides = [5, 6, 6, 7, 8, 8, 9, 10, 12, 12][r(0, 9)];
    const corners = cornersOf({ chaosDim: dim, chaosSides: sides }), cap = kCap(corners);
    const kPool = weight === 0 ? [1, 2, 2, 3, 3, 4] : [2, 3, 3, 3, 4, 4];
    const k = Math.min(cap, kPool[r(0, kPool.length - 1)]);
    return { chaosSides: sides, chaosMix: Math.round(mixFor(k)), chaosJump: r(Math.max(38, 100 * hopFloor(k)), 72),
      chaosDeep: Math.random() < 0.55 ? 0 : r(10, Math.round(100 * deepCap(k, corners))), chaosMove: r(20, 60),
      chaosColor: r(0, COLORS.length - 1), chaosWeight: weight, chaosMandala: Math.random() < 0.75, chaosDim: dim, chaosView: r(0, VIEWS.length - 1) };
  }
  return { chaosSides: [3, 4, 5, 6, 6, 8, 8, 10, 12, 12][r(0, 9)], chaosMix: Math.random() < 0.25 ? r(0, 25) : r(25, 100), chaosJump: r(30, 75),
    chaosDeep: Math.random() < 0.4 ? 0 : r(15, 100), chaosMove: r(20, 65), chaosColor: r(0, COLORS.length - 1), chaosWeight: weight,
    chaosDim: dim, chaosView: r(0, VIEWS.length - 1) };
}

const VS_TRI = `#version 300 es
void main(){ vec2 p=vec2(float((gl_VertexID<<1)&2), float(gl_VertexID&2)); gl_Position=vec4(p*2.-1.,0.,1.); }`;
// One dot: a run of hops from the middle, each picking kc corners (or side midpoints) and combining them with
// plain average (0), farthest-weighted (1, caustic folds & star lines) or closest-weighted (2, geometric lace).
const VS_DOT = `#version 300 es
precision highp float;
precision highp int;
uniform vec2 uV[${MAX_N}], uVb[${MAX_N}];   // the polygon's corners (on a circle of 1), unturned; and with one corner more
uniform vec2 uSub, uSub2;    // which way the little polygons on each corner are turned, and the smaller ones on theirs
uniform float uN, uNmix, uK, uDeep, uDeep2, uSame, uFit, uAsp, uSize, uWeight, uMid;
uniform vec2 uLeft, uLeftB;  // what's left of a dot's own place after a hop, for floor(uK) corners and for one more
uniform int uSteps;
uniform uint uSeed;
out vec3 vCol;
uint pcg(uint v){ uint s=v*747796405u+2891336453u; uint w=((s>>((s>>28u)+4u))^s)*277803737u; return (w>>22u)^w; }
vec2 mul(vec2 a, vec2 b){ return vec2(a.x*b.x-a.y*b.y, a.x*b.y+a.y*b.x); }
vec2 pickV(bool nb, uint idx, uint n, bool mid){
  if(!mid || idx<n) return nb?uVb[idx]:uV[idx];
  uint i=idx-n, j=(i+1u)%n;
  return 0.5*((nb?uVb[i]:uV[i])+(nb?uVb[j]:uV[j]));
}
void main(){
  uint h=pcg(uint(gl_VertexID)*2654435761u ^ uSeed);
  bool nb=float(pcg(h^0x2c1b3c6du)>>8)/16777216.<uNmix;
  uint n=uint(uN)+(nb?1u:0u);
  float kf=floor(uK+1e-4), more=step(float(h>>8)/16777216., uK-kf);
  int kc=int(kf+more);
  vec2 lf=nb?uLeftB:uLeft;
  float left=mix(lf.x, lf.y, more), s1=uDeep, s2=s1*s1*uDeep2, R=1./(1.+s1+s2);
  bool mid=uMid>.5;
  uint poolN=mid?(n*2u):n;
  vec2 p=vec2(0.), first=vec2(0.);
  for(int s=0;s<uSteps;s++){
    vec2 t=vec2(0.); float wsum=0.; uint g=0u;
    for(int j=0;j<${MAX_K};j++){
      if(j>=kc) break;
      h=pcg(h+uint(j)+1u);
      if(j==0 || float(h>>8)/16777216.>=uSame) g=pcg(h^0x68bc21ebu);
      uint i0=g%poolN, i1=(g/poolN)%n, i2=(g/(poolN*n))%n;
      vec2 a=pickV(nb, i0, n, mid);
      vec2 v=(a+s1*mul(uSub,nb?uVb[i1]:uV[i1])+s2*mul(uSub2,nb?uVb[i2]:uV[i2]))*R;
      float wj=1.;
      if(uWeight>.5 && kc>1){
        vec2 dv=v-p; float d2=dot(dv,dv);
        if(uWeight<1.5){ float q=d2+1e-4; wj=q*q; }          // Farthest: d^4
        else { float q=d2+0.0025; wj=1./(q*q); }              // Closest: 1 / (d^2 + eps)^2
      }
      t+=v*wj; wsum+=wj;
      if(j==0) first=a;
    }
    p=mix(t/max(wsum,1e-6), p, left);
  }
  vCol=vec3(1., first);
  gl_Position=vec4(p.x*uFit/uAsp, p.y*uFit, 0., 1.);
  gl_PointSize=uSize;
}`;
const FS_DOT = `#version 300 es
precision highp float;
uniform float uW;
in vec3 vCol; out vec4 o;
void main(){
  o=vec4(vCol*uW, uW);
}`;
// One dot in 3D: the same hops, towards a solid's corners, with optional Farthest/Closest weighting.
const VS_DOT3 = `#version 300 es
precision highp float;
precision highp int;
uniform vec3 uV[${MAX_V3}], uVb[${MAX_V3}];   // this solid's corners; the next one's (while Corners changes)
uniform mat3 uR1, uR2, uView;
uniform vec3 uCam;
uniform float uN, uNb, uNmix, uK, uDeep, uDeep2, uSame, uFit, uAsp, uSize, uMode, uSlice, uThick, uPsMax, uSolid, uMinPs, uWeight;
uniform vec2 uLeft, uLeftB;
uniform int uSteps;
uniform uint uSeed;
out vec3 vCol;
out float vW, vPs, vNear;
uint pcg(uint v){ uint s=v*747796405u+2891336453u; uint w=((s>>((s>>28u)+4u))^s)*277803737u; return (w>>22u)^w; }
vec3 corner(bool b, uint i){ return b?uVb[i]:uV[i]; }
void main(){
  uint h=pcg(uint(gl_VertexID)*2654435761u ^ uSeed);
  bool nb=float(pcg(h^0x2c1b3c6du)>>8)/16777216.<uNmix;
  uint n=uint(nb?uNb:uN);
  float kf=floor(uK+1e-4), more=step(float(h>>8)/16777216., uK-kf);
  int kc=int(kf+more);
  vec2 lf=nb?uLeftB:uLeft;
  float left=mix(lf.x, lf.y, more), s1=uDeep, s2=s1*s1*uDeep2, R=1./(1.+s1+s2);
  vec3 p=vec3(0.), first=vec3(0.);
  for(int s=0;s<uSteps;s++){
    vec3 t=vec3(0.); float wsum=0.; uint g=0u;
    for(int j=0;j<${MAX_K};j++){
      if(j>=kc) break;
      h=pcg(h+uint(j)+1u);
      if(j==0 || float(h>>8)/16777216.>=uSame) g=pcg(h^0x68bc21ebu);
      vec3 a=corner(nb, g%n);
      vec3 v=(a+s1*(uR1*corner(nb,(g/n)%n))+s2*(uR2*corner(nb,(g/(n*n))%n)))*R;
      float wj=1.;
      if(uWeight>.5 && kc>1){
        vec3 dv=v-p; float d2=dot(dv,dv);
        if(uWeight<1.5){ float q=d2+1e-4; wj=q*q; }
        else { float q=d2+0.0025; wj=1./(q*q); }
      }
      t+=v*wj; wsum+=wj;
      if(j==0) first=a;
    }
    p=mix(t/max(wsum,1e-6), p, left);
  }
  float w=1., ps=uSize, zN=0., near=0.; vec2 xy=vec2(0.); bool keep=true;
  if(uMode<.5){            // Turning: seen from 4 away, so the near side is a little bigger
    vec3 q=uView*p; float D=4.;
    xy=q.xy*(D/(D-q.z))*uFit*1.2*(D-1.)/D;
    w=mix(.3,1.45,clamp(q.z*.5+.5,0.,1.));
    near=clamp(q.z*.42+.5,0.,1.); zN=clamp(-q.z*.8,-.99,.99);
    if(uSolid>.5) ps=max(3.,uSize*2.6);
  } else if(uMode<1.5){    // Slices: a crisp thin slab of the solid, square on
    vec3 q=uView*p; float d=abs(q.z-uSlice)/uThick;
    keep=d<1.; w=1.-d*d; xy=q.xy*uFit*1.2;
  } else {                 // Fly-through: a camera inside it
    vec3 q=uView*(p-uCam);
    keep=q.z>.015;
    xy=q.xy*(1.15/max(q.z,.015));
    ps=clamp(uSize*.28/max(q.z,.01), uSize, uSize*uPsMax);
    w=1./(1.+q.z*q.z*.8);
    near=1./(1.+q.z*1.6); zN=clamp(q.z/2.5,0.,1.)*1.98-.99;
    if(uSolid>.5) ps=clamp(uSize*.6/max(q.z,.01), max(3.,uSize*2.6), uSize*10.);
  }
  vec2 c2=vec2(first.x+.55*first.z, first.y-.45*first.z);
  vCol=vec3(1., c2);
  ps=max(ps,uMinPs);
  vW=keep?w:0.; vPs=ps; vNear=near;
  gl_Position=keep?vec4(xy.x/uAsp, xy.y, zN, 1.):vec4(2.,2.,2.,1.);
  gl_PointSize=ps;
}`;
// A 3D dot: sharp 1px point by default; soft only when scaled up close in Fly-through
const FS_DOT3 = `#version 300 es
precision highp float;
uniform float uW, uSolid;
in vec3 vCol; in float vW, vPs, vNear; out vec4 o;
void main(){
  vec2 q=gl_PointCoord*2.-1.;
  if(uSolid>.5){ if(vPs>1.5 && dot(q,q)>1.) discard; o=vec4(vNear, vCol.y*.35+.5, vCol.z*.35+.5, 1.); return; }
  float w=uW*vW;
  if(vPs>1.5){ w*=max(0., 1.-dot(q,q))/(vPs*vPs*.39); }
  o=vec4(vCol*w, w);
}`;
const FS_FADE = `#version 300 es
precision highp float;
uniform float uKeep; out vec4 o;
void main(){ o=vec4(0.,0.,0.,uKeep); }`;
// The finished picture: exact pixel reads (no 5-tap blur!), with N-fold rotational (and 2N-fold mirror) symmetry
// folding in 2D so every pixel gets up to 24x the hit samples with razor-sharp 1-pixel edges and crisp heat-map bands.
const FS_SHOW = `#version 300 es
precision highp float;
uniform sampler2D uAcc;
uniform vec3 uC[8];
uniform float uNorm, uMode, uGain, uShift, uAsp, uSym, uSymMir;
uniform float uSolid;
uniform vec2 uRot;   // the flat pattern's turn: its dots are added up unturned, and turned only here, so turning never smears them
out vec4 o;
vec3 hue(float h){ return clamp(abs(fract(h+vec3(0.,2./3.,1./3.))*6.-3.)-1.,0.,1.); }
vec4 fetchW(vec2 wp, ivec2 sz){
  vec2 uv=(wp/vec2(uAsp,1.)+1.)*.5;
  if(uv.x<0. || uv.x>=1. || uv.y<0. || uv.y>=1.) return vec4(0.);
  ivec2 q=clamp(ivec2(uv*vec2(sz)), ivec2(0), sz-1);
  return texelFetch(uAcc, q, 0);
}
void main(){
  ivec2 sz=textureSize(uAcc,0);
  if(uSolid>.5){
    ivec2 q=ivec2(gl_FragCoord.xy), m=sz-1;
    vec4 c=texelFetch(uAcc,q,0);
    if(c.a<.5){
      int lit=0; vec4 best=vec4(0.);
      for(int i=0;i<4;i++){
        ivec2 d=i==0?ivec2(1,0):i==1?ivec2(-1,0):i==2?ivec2(0,1):ivec2(0,-1);
        vec4 b=texelFetch(uAcc,clamp(q+d,ivec2(0),m),0);
        if(b.a>.5){ lit++; if(b.r>best.r) best=b; }
      }
      if(lit<3){ o=vec4(0.,0.,0.,1.); return; }
      c=best;
    }
    float n=c.r, e=0.;
    for(int i=0;i<4;i++){
      ivec2 d=i==0?ivec2(1,0):i==1?ivec2(-1,0):i==2?ivec2(0,1):ivec2(0,-1);
      vec4 b=texelFetch(uAcc,clamp(q+d*2,ivec2(0),m),0);
      e=max(e, n-(b.a<.5?n-.4:b.r));
    }
    float edge=1.-.65*smoothstep(.015,.09,e);
    vec3 base;
    if(uMode<.5) base=mix(uC[2],uC[7],n);
    else if(uMode<1.5) base=mix(vec3(.85),hue(atan(c.b-.5,c.g-.5)/6.2831853+uShift),.85);
    else base=hue(n*.9+gl_FragCoord.y/float(sz.y)*.3+uShift);
    o=vec4(base*(.45+.8*n)*edge*(uGain/2.2),1.);
    return;
  }
  vec2 px=1./vec2(sz), w=(gl_FragCoord.xy*px*2.-1.)*vec2(uAsp,1.);
  w=vec2(uRot.x*w.x+uRot.y*w.y, -uRot.y*w.x+uRot.x*w.y);
  vec4 a=vec4(0.);
  int sym=int(uSym+0.5);
  if(sym>1){
    float stepA=6.2831853/float(sym);
    bool mir=uSymMir>.5;
    float invC=1./(float(sym)*(mir?2.:1.));
    for(int m=0;m<12;m++){
      if(m>=sym) break;
      float ang=stepA*float(m), cs=cos(ang), sn=sin(ang);
      vec2 rw=vec2(cs*w.x-sn*w.y, sn*w.x+cs*w.y);
      vec4 s0=fetchW(rw, sz);
      s0.gb=vec2(cs*s0.g+sn*s0.b, -sn*s0.g+cs*s0.b);
      a+=s0;
      if(mir){
        vec2 mw=vec2(-rw.x, rw.y);
        vec4 s1=fetchW(mw, sz);
        s1.g=-s1.g;
        s1.gb=vec2(cs*s1.g+sn*s1.b, -sn*s1.g+cs*s1.b);
        a+=s1;
      }
    }
    a*=invC;
  } else {
    a=fetchW(w, sz);
  }
  if(a.r<=1e-6){ o=vec4(0.,0.,0.,1.); return; }
  float d=a.r*uNorm, x=log2(1.+d*uGain)/5.4;
  vec3 col;
  if(uMode<.5){        // a crisp ramp of eight colors (linear steps keep contour edges razor-sharp)
    float y=clamp(x,0.,1.)*7.; int i=int(min(6., floor(y))); float f=y-float(i);
    col=mix(uC[i], uC[i+1], f);
  } else if(uMode<1.5){ // Corners: each dot takes the color of the corner it last hopped towards
    float sat=clamp(length(a.gb)/max(a.r,1e-5)*1.7, 0., 1.);
    vec3 hcol=hue(atan(a.b,a.g)/6.2831853+uShift);
    float v=smoothstep(0.,.35,x)*(.55+.45*cos(x*20.));
    col=mix(vec3(.82), hcol, sat)*v;
  } else {              // Rainbow, as the Point cloud's: the whole color wheel by how thick the dots are and how high up, sliding along
    float v=smoothstep(0.,.3,x)*(.6+.4*cos(x*20.));
    col=hue(x*1.5+(gl_FragCoord.y/float(sz.y))*.35+uShift)*v;
  }
  o=vec4(col, 1.);
}`;

function create(gl) {
  function compile(type, src) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('Chaos game shader: ' + gl.getShaderInfoLog(s));
    return s;
  }
  function program(vs, fs, names) {
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vs)); gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('Chaos game program: ' + gl.getProgramInfoLog(p));
    const u = {}; for (const n of names) u[n] = gl.getUniformLocation(p, n);
    return { p, u };
  }
  // Dots are added up in a picture that can hold more than 255 a spot, where the graphics card can draw to one
  const deep = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  const dot = program(VS_DOT, FS_DOT, ['uV', 'uVb', 'uLeftB', 'uNmix', 'uSub', 'uSub2', 'uN', 'uK', 'uDeep', 'uDeep2', 'uSame', 'uFit', 'uAsp', 'uSize', 'uWeight', 'uMid', 'uLeft', 'uSteps', 'uSeed', 'uW']);
  const dot3 = program(VS_DOT3, FS_DOT3, ['uV', 'uVb', 'uR1', 'uR2', 'uView', 'uCam', 'uN', 'uNb', 'uNmix', 'uK', 'uDeep', 'uDeep2', 'uSame', 'uFit', 'uAsp', 'uSize', 'uMode', 'uSlice', 'uThick', 'uPsMax', 'uSolid', 'uMinPs', 'uWeight', 'uLeft', 'uLeftB', 'uSteps', 'uSeed', 'uW']);
  const fade = program(VS_TRI, FS_FADE, ['uKeep']);
  const show = program(VS_TRI, FS_SHOW, ['uAcc', 'uNorm', 'uMode', 'uC', 'uGain', 'uShift', 'uAsp', 'uSym', 'uSymMir', 'uRot', 'uSolid']);
  const vao = gl.createVertexArray();
  const FIT = 0.95, SAME = 0.25, THICK = 0.055;
  const C3_SLICE = 9, C3_FLY = 1.6;

  function target(w, h, deepOne, depth) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    if (deepOne) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const filt = deepOne ? gl.NEAREST : gl.LINEAR;
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filt], [gl.TEXTURE_MAG_FILTER, filt], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    let d = null;
    if (depth) { d = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); }
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    return { t, f, w, h, d };
  }
  function state() {
    return { acc: null, out: null, total: 0, t: Math.random() * 600, turn: Math.random() * 6.283, sub: Math.random() * 6.283, kick: 0, kickV: 0,
      bass: 0, high: 0, frame: (Math.random() * 1e6) | 0, cur: null,
      yaw: Math.random() * 6.283, slice: Math.random() * 6.283, fly: Math.random() * 100 };
  }
  function release(st) {
    if (!st) return;
    for (const k of ['acc', 'out']) if (st[k]) { gl.deleteTexture(st[k].t); gl.deleteFramebuffer(st[k].f); if (st[k].d) gl.deleteRenderbuffer(st[k].d); st[k] = null; }
    st.total = 0;
  }

  // One frame at outW x outH with settings s (see DEFAULTS). opt: { music: { on, bass, high, hit } }. Returns the picture.
  function run(st, outW, outH, s, dt, opt = {}) {
    const vaoWas = gl.getParameter(gl.VERTEX_ARRAY_BINDING), blendWas = gl.isEnabled(gl.BLEND);
    const bs = gl.getParameter(gl.BLEND_SRC_RGB), bd = gl.getParameter(gl.BLEND_DST_RGB), bsa = gl.getParameter(gl.BLEND_SRC_ALPHA), bda = gl.getParameter(gl.BLEND_DST_ALPHA);
    dt = Math.min(0.25, Math.max(1 / 240, dt || 1 / 60));
    if (!st.acc || st.acc.w !== outW || st.acc.h !== outH) {
      release(st);
      st.acc = target(outW, outH, deep, true); st.out = target(outW, outH, false);
    }
    s = clean(s);
    // The settings glide to where the faders are (the number of corners too: see the two polygons below)
    const want = { sides: s.chaosSides, mix: s.chaosMix / 100, jump: s.chaosJump / 100, deep: s.chaosDeep / 100, move: s.chaosMove / 100 };
    if (!st.cur) st.cur = { ...want };
    const ease = 1 - Math.exp(-dt * 5);
    for (const k of Object.keys(want)) if (k !== 'sides') st.cur[k] += (want[k] - st.cur[k]) * ease;
    if (!Number.isFinite(st.cur.sides)) st.cur.sides = want.sides;
    { const d = want.sides - st.cur.sides, step = dt * Math.max(0.9, Math.abs(d) * 1.2); st.cur.sides = Math.abs(d) <= step ? want.sides : st.cur.sides + Math.sign(d) * step; }
    const c = st.cur, N = Math.min(MAX_N, Math.floor(c.sides + 1e-4)), Nb = Math.min(MAX_N, N + 1);
    const nmix = N === Nb ? 0 : (() => { const f = c.sides - N; return f * f * (3 - 2 * f); })();
    const M = opt.music || {}, mOn = !!M.on;
    st.bass += ((mOn ? Math.min(1, M.bass || 0) : 0) - st.bass) * (1 - Math.exp(-dt * 14));
    st.high += ((mOn ? Math.min(1, M.high || 0) : 0) - st.high) * (1 - Math.exp(-dt * 10));
    if (mOn && M.hit > 0) st.kickV += 0.5 + Math.min(1.5, M.hit) * 0.5;
    st.kick += st.kickV * dt; st.kickV *= Math.exp(-dt * 4);
    const mv = c.move;
    st.t += dt;
    st.turn += dt * 0.045 * mv;
    st.sub += dt * 0.10 * mv;
    const turn = st.turn + st.kick * 0.25, subTurn = -(st.sub + st.kick * 0.6);
    const crisp = s.chaosCrisp, weight = s.chaosWeight;
    let K = kOf(c.mix) + (crisp ? 0 : 0.7 * mv * Math.sin(st.t * 0.083 + 1.3) + 1.2 * st.high);
    K = Math.max(1, Math.min(MAX_K, K));
    const corners = s.chaosDim === 1 ? (SHAPES[N - 3] || SHAPES[0]).n : N;
    if (crisp) K = kSnap(Math.min(K, kCap(corners)));
    // Hop / contraction fraction (left = how much of the dot's previous position is kept):
    // - Plain average: smaller left as k or N grows so self-similar copies separate cleanly into beads/cells.
    // - Farthest (caustics): centered around ~0.52 so nonlinear folds carve sharp star polygons and frost veins.
    // - Closest (kaleidoscope): centered around ~0.36 so short-jump pulls weave crisp geometric rosettes.
    const touchOf = (n) => { let t = 1; for (let i = 1; i <= Math.floor(n / 4); i++) t += Math.cos(2 * Math.PI * i / n); return t; };
    const jumpNow = crisp ? Math.max(c.jump, hopFloor(K)) : c.jump, deepNow = crisp ? Math.min(c.deep, deepCap(Math.round(K), corners)) : c.deep;
    const hop = Math.pow(2, (0.5 - jumpNow) * 2.2) * (1 + 0.10 * mv * Math.sin(st.t * 0.127)) * (1 - (crisp ? 0.07 : 0.20) * st.bass);
    const leftFor = (k, n) => {
      if (weight === 1 && k > 1) return Math.max(0.18, Math.min(0.76, 0.52 * Math.pow(hop, 0.6)));
      if (weight === 2 && k > 1) return Math.max(0.12, Math.min(0.66, 0.36 * Math.pow(hop, 0.65)));
      return Math.max(0.03, Math.min(0.78, (0.5 / touchOf(n) / Math.pow(k, 1.5)) * hop));
    };
    const k0 = Math.floor(K + 1e-4), k1 = Math.min(MAX_K, k0 + 1), left0 = leftFor(k0, N), left1 = leftFor(k1, N);
    const deep1 = 0.42 * deepNow * (1 + 0.22 * mv * Math.sin(st.t * 0.061 + 2.1)), deep2 = Math.min(1, Math.max(0, (deepNow - 0.35) / 0.35));
    const dim3 = s.chaosDim === 1;
    // Always 1-pixel razor-sharp dots (no soft multi-pixel blobs!)
    const px = 1;
    const keep = 0;
    if (st.seed3 === undefined) st.seed3 = (Math.random() * 4294967296) >>> 0;
    const seed = s.chaosShimmer ? (st.frame = (st.frame + 1) >>> 0) * 0x9E3779B9 >>> 0 : st.seed3;
    gl.bindVertexArray(vao);
    gl.bindFramebuffer(gl.FRAMEBUFFER, st.acc.f);
    gl.viewport(0, 0, outW, outH);
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);
    const solid = dim3 && s.chaosSolid && s.chaosView !== 1;
    const steady = dim3 && !solid;
    const depthWas = gl.isEnabled(gl.DEPTH_TEST);
    if (solid) {
      gl.disable(gl.BLEND);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.depthMask(true);
      gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    } else if (deep) {
      gl.blendFunc(gl.ZERO, gl.SRC_ALPHA);
      gl.useProgram(fade.p); gl.uniform1f(fade.u.uKeep, keep);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    } else { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    gl.blendFunc(gl.ONE, gl.ONE);
    let n, cover;
    const fit = FIT * Math.min(1, outW / outH);
    const disc = Math.PI * Math.pow(fit * outH / 2, 2) * 0.48;
    const sameNow = weight === 0 ? SAME : 0;
    if (dim3) {
      const A = SHAPES[N - 3] || SHAPES[0], B = SHAPES[Nb - 3] || A;
      const left3 = (k, S) => {
        if (weight === 1 && k > 1) return Math.max(0.18, Math.min(0.76, 0.50 * Math.pow(hop, 0.6)));
        if (weight === 2 && k > 1) return Math.max(0.12, Math.min(0.66, 0.35 * Math.pow(hop, 0.65)));
        return Math.max(0.03, Math.min(0.78, (S.base / Math.pow(k, 1.5)) * hop));
      };
      const l0 = left3(k0, A);
      const steps = Math.max(6, Math.min(20, Math.ceil(Math.log(0.0015) / Math.log(Math.max(l0, nmix > 0 ? left3(k0, B) : 0)))));
      const view = s.chaosView;
      const slow = steady ? 0.6 : crisp ? 0.4 : 1;
      st.yaw += dt * (0.06 + 0.4 * mv) * slow; st.slice += dt * (0.05 + 0.35 * mv) * slow; st.fly += dt * (0.03 + 0.2 * mv) * slow;
      const yaw = st.yaw + st.kick * 0.3, pitch = 0.35 + 0.4 * Math.sin(st.t * 0.07);
      let M = m3.mul(m3.axis([1, 0, 0], pitch), m3.axis([0, 1, 0], yaw)), cam = [0, 0, 0];
      const man = s.chaosMandala;
      let manAxis = null;
      if (man) {
        const si = Math.max(0, Math.min(SHAPES.length - 1, N - 3)), list = axesOf(si);
        const pickAxis = (avoidN) => {
          const ns = [...new Set(list.map((x) => x.n))], pool = ns.length > 1 && avoidN ? ns.filter((n) => n !== avoidN) : ns;
          const n = pool[Math.floor(Math.random() * pool.length)], of = list.filter((x) => x.n === n);
          return of[Math.floor(Math.random() * of.length)];
        };
        const M0 = st.man;
        if (!M0 || M0.shape !== si) {
          const ax = pickAxis(M0 && M0.ax ? M0.ax.n : 0), q = qt.fromTo(ax.a, [0, 0, 1]);
          st.man = { shape: si, ax, from: M0 ? M0.q : q, to: q, q: M0 ? M0.q : q, t: M0 ? 0 : 1, next: st.t + 14 + Math.random() * 12 };
        } else if (st.t >= M0.next && M0.t >= 1) {
          const ax = pickAxis(M0.ax.n);
          Object.assign(M0, { ax, from: M0.q, to: qt.fromTo(ax.a, [0, 0, 1]), t: 0, next: st.t + (14 + Math.random() * 12) / (0.5 + mv) });
        }
        const G = st.man;
        if (G.t < 1) { G.t = Math.min(1, G.t + dt / 3); const e = G.t * G.t * (3 - 2 * G.t); G.q = qt.slerp(G.from, G.to, e); }
        manAxis = G.ax.a;
        const Al = qt.mat(G.q);
        M = m3.mul(m3.axis([0, 0, 1], yaw), Al);
      }
      if (man && view === 2) {
        const r0 = M[0], r1 = M[1], ax = M[2], d = 0.55 + 0.4 * Math.cos(st.fly * 0.7);
        cam = ax.map((x) => x * d);
        M = [r0, r1.map((x) => -x), ax.map((x) => -x)];
      } else if (view === 2) {
        const at = (f) => [0.55 * Math.sin(f), 0.45 * Math.sin(f * 1.37 + 1.1), 0.55 * Math.sin(f * 0.83 + 2.3)];
        cam = at(st.fly);
        const ahead = at(st.fly + 0.5).map((x) => x * 0.7);
        const fwd = v3.norm(v3.sub(ahead, cam));
        let right = v3.norm(v3.cross(fwd, [0, 1, 0])), up = v3.cross(right, fwd);
        const roll = 0.5 * Math.sin(st.fly * 0.41) + st.kick * 0.3, cr = Math.cos(roll), sr = Math.sin(roll);
        [right, up] = [right.map((x, i) => x * cr + up[i] * sr), up.map((x, i) => x * cr - right[i] * sr)];
        M = [right, up, fwd];
      }
      gl.useProgram(dot3.p);
      gl.uniform3fv(dot3.u.uV, A.v); gl.uniform3fv(dot3.u.uVb, B.v);
      gl.uniform1f(dot3.u.uN, A.n); gl.uniform1f(dot3.u.uNb, B.n); gl.uniform1f(dot3.u.uNmix, nmix);
      gl.uniform2f(dot3.u.uLeft, l0, left3(k1, A)); gl.uniform2f(dot3.u.uLeftB, left3(k0, B), left3(k1, B));
      gl.uniformMatrix3fv(dot3.u.uR1, false, m3.gl(m3.axis(manAxis || [1, 1, 0.3], subTurn)));
      gl.uniformMatrix3fv(dot3.u.uR2, false, m3.gl(m3.axis(manAxis || [0.2, -1, 1], 2.3 * subTurn)));
      gl.uniformMatrix3fv(dot3.u.uView, false, m3.gl(M));
      gl.uniform3f(dot3.u.uCam, cam[0], cam[1], cam[2]);
      gl.uniform1f(dot3.u.uK, K); gl.uniform1f(dot3.u.uDeep, deep1); gl.uniform1f(dot3.u.uDeep2, deep2); gl.uniform1f(dot3.u.uSame, sameNow);
      gl.uniform1f(dot3.u.uFit, fit); gl.uniform1f(dot3.u.uAsp, outW / outH); gl.uniform1f(dot3.u.uSize, px);
      gl.uniform1f(dot3.u.uMode, view); gl.uniform1f(dot3.u.uSlice, 0.75 * Math.sin(st.slice)); gl.uniform1f(dot3.u.uThick, THICK); gl.uniform1f(dot3.u.uPsMax, crisp ? 1.5 : 4); gl.uniform1f(dot3.u.uSolid, solid ? 1 : 0); gl.uniform1f(dot3.u.uMinPs, 1);
      gl.uniform1f(dot3.u.uWeight, weight);
      gl.uniform1i(dot3.u.uSteps, steps); gl.uniform1ui(dot3.u.uSeed, seed);
      gl.uniform1f(dot3.u.uW, deep ? 1 : 2 / 255);
      n = solid ? (deep ? 350000 : 240000) : view === 1 ? (deep ? 500000 : 320000) : (deep ? 320000 : 220000);
      gl.drawArrays(gl.POINTS, 0, n);
      if (solid) gl.disable(gl.DEPTH_TEST);
      cover = view === 0 ? disc * 1.1 : view === 1 ? disc * C3_SLICE : outW * outH * C3_FLY;
    } else {
      const ring = (n) => { const V = new Float32Array(MAX_N * 2); for (let i = 0; i < n; i++) { const a = Math.PI / 2 + (i / n) * 2 * Math.PI; V[i * 2] = Math.cos(a); V[i * 2 + 1] = Math.sin(a); } return V; };
      const V = ring(N), Vb = ring(Nb);
      const steps = Math.max(6, Math.min(20, Math.ceil(Math.log(0.0015) / Math.log(Math.max(left0, nmix > 0 ? leftFor(k0, Nb) : 0)))));
      n = deep ? 400000 : 260000;
      const useMid = weight > 0 ? 1 : 0;
      gl.useProgram(dot.p);
      gl.uniform2fv(dot.u.uV, V); gl.uniform2fv(dot.u.uVb, Vb); gl.uniform1f(dot.u.uNmix, nmix);
      gl.uniform2f(dot.u.uLeftB, leftFor(k0, Nb), leftFor(k1, Nb));
      gl.uniform2f(dot.u.uSub, Math.cos(subTurn), Math.sin(subTurn));
      gl.uniform2f(dot.u.uSub2, Math.cos(2.3 * subTurn), Math.sin(2.3 * subTurn));
      gl.uniform1f(dot.u.uN, N); gl.uniform1f(dot.u.uK, K); gl.uniform2f(dot.u.uLeft, left0, left1);
      gl.uniform1f(dot.u.uDeep, deep1); gl.uniform1f(dot.u.uDeep2, deep2); gl.uniform1f(dot.u.uSame, sameNow);
      gl.uniform1f(dot.u.uFit, fit); gl.uniform1f(dot.u.uAsp, outW / outH); gl.uniform1f(dot.u.uSize, px);
      gl.uniform1f(dot.u.uWeight, weight); gl.uniform1f(dot.u.uMid, useMid);
      gl.uniform1i(dot.u.uSteps, steps); gl.uniform1ui(dot.u.uSeed, seed);
      gl.uniform1f(dot.u.uW, deep ? 1 : 2 / 255);
      gl.drawArrays(gl.POINTS, 0, n);
      cover = disc;
    }
    st.total = st.total * keep + n;

    // Colors by how many dots landed there, against how many there'd be if they were spread evenly over the shape
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, st.out.f);
    gl.useProgram(show.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, st.acc.t); gl.uniform1i(show.u.uAcc, 0);
    gl.uniform1f(show.u.uNorm, (deep ? 1 : 255 / 2) * cover / st.total);
    const P = PALETTES[s.chaosColor] || PALETTES[0];
    gl.uniform1f(show.u.uMode, P.mode || 0);
    if (P.c) gl.uniform3fv(show.u.uC, P.flat || (P.flat = new Float32Array(P.c.flat())));
    gl.uniform1f(show.u.uAsp, outW / outH);
    // In 2D flat mode (when not mid-transition between N and N+1), fold exact N-fold rotational symmetry
    // (and 2N-fold mirror symmetry when sub-polygons aren't twisted) for up to 24x effective density with zero blur.
    const sym = !dim3 && nmix < 0.001 ? N : 1;
    const symMir = sym > 1 && deep1 < 0.001 ? 1 : 0;
    gl.uniform1f(show.u.uSym, sym);
    gl.uniform1f(show.u.uSymMir, symMir);
    gl.uniform1f(show.u.uSolid, solid ? 1 : 0);
    gl.uniform2f(show.u.uRot, dim3 ? 1 : Math.cos(turn), dim3 ? 0 : Math.sin(turn));
    gl.uniform1f(show.u.uGain, 3.0 * (1 + 0.5 * st.bass + (crisp ? 0.4 * st.high : 0)));
    gl.uniform1f(show.u.uShift, P.mode === 1 ? st.t * 0.01 * mv : P.mode === 2 ? st.t * 0.03 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindVertexArray(vaoWas);
    gl.blendFuncSeparate(bs, bd, bsa, bda);
    if (depthWas) gl.enable(gl.DEPTH_TEST); else gl.disable(gl.DEPTH_TEST);
    if (blendWas) gl.enable(gl.BLEND);
    return st.out.t;
  }
  return { state, run, release, deep };
}
return { DEFAULTS, COLORS, PALETTES, VIEWS, WEIGHTS, SHAPES, axesOf, shapeName, preview, clean, look, effective, mixFor, kCap, hopFloor, DEEP_MAX, deepCap, create };
})();
