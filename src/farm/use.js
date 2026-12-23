// Where the farm is used and where not (SURFACE). One small picture of the yard, 25 cm a cell, in the plan's own frame (a along the road, b away from it):
//   r  bare, packed earth: below .3 only trampled (short grass), above it no grass holds      g  soft and wet: mud
//   b  gravel somebody brought, and stones the eaves have washed out                          a  what the wind and the trees leave: leaves in the lee of walls
// The ground shader reads it (it lies below the picture of land.js in the same texture), the grass asks at(), steps and wheels ask surface(). Pure data, no three.js.
import { HOUSES, place, toPlan, toWorld } from './layout.js';
import { ROUTES } from '../site-plan.js';
import { noise } from '../biome.js';
export const A0 = -62, B0 = -46, CELL = .25, W = 496, H = 432, ROWS = 432;
const cl = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, sm = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const N = W * H, R = new Float32Array(N), G = new Float32Array(N), B = new Float32Array(N), D = new Float32Array(N), E = new Float32Array(N).fill(9), IN = new Uint8Array(N);      // E metres to the nearest wall, post, crate; IN under a roof or inside a thing
// ---- what has been driven: middle line, how much (s), how bald between the wheels (c), half the gauge
const TRACKS = [
  { s: 1, c: .62, p: [[18, .6], [12, 3.4], [5, 7], [-2, 8.4], [-9, 7.2], [-15, 3.6], [-21, .4]] }, { s: 1, c: .9, p: [[4, 6.6], [1, 8.6], [0, 12.4]] },
  { s: .95, c: .5, p: [[-17, .8], [-23, 5], [-29, 9.2], [-35, 12], [-38.6, 16.5], [-39, 23]] }, { s: .8, c: .5, p: [[-26, 7], [-29.4, 12], [-31.2, 18.6]] },
  { s: .95, c: .45, p: [[14, 1.4], [19, 5], [20.6, 10], [19.4, 17], [18.2, 26]] }, { s: .7, c: .3, p: [[20.4, 11], [23, 13], [24, 18]] }, { s: .85, c: .4, p: [[43, .8], [44.4, 6.4], [42.6, 12.6], [36, 15.2], [30.4, 18.4], [29.4, 23], [33, 24.4]] },
  { s: .95, c: .55, p: [[-3, -.8], [-8.6, -5], [-12, -11], [-13, -20]] }, { s: .7, c: .4, p: [[-10.6, -8], [-15.6, -13], [-17, -20.4]] }, { s: .5, c: .2, p: [[-14, -11], [-19.6, -15], [-21, -20.4]] },
  { s: .8, c: .3, p: [[17, -.8], [20.4, -5], [21, -11], [20.6, -17.4]] }, { s: .75, c: .3, p: [[20.6, -6], [21.6, -11], [25.4, -14.6], [30.4, -18], [31, -22.6]] },
  { s: .5, c: .02, p: [[-19, 2.4], [-19.4, 12], [-19.6, 24], [-18, 36], [-12.6, 42.4], [-6, 44.6], [-.4, 41], [0, 31]] }];
// ---- aprons and worn places: a, b, half sizes, turn is the plan's own; s how bare, w how wet, g gravel
const SPOTS = [[0, 10, 5.6, 2.5, 1, .55, .1], [-15.4, -18.9, 7.6, 1.7, .9, .4, .1], [18, 24, 3.4, 2.2, .95, .25, .7], [-35.6, 20.2, 4.8, 1.7, .95, .2, .75], [-39, 23, 1.8, 3, .8, .5, .2], [31, 24, 2.4, 3.6, .8, .45, .1], [-27, 8.4, 2.4, 3, .75, .3, .3], [20.4, 7.2, 3, 2.2, .7, .3, .2], [-37, 9.8, 2.6, 2.2, .7, .3, .2],
  [31.6, -23.4, 2.2, 1.6, .85, .3, .3], [46.6, 5, 2.4, 1.6, .85, .3, .5], [-2.6, -16.8, 3, 1.7, .85, .15, 0], [25.4, -24.2, 3.2, 2, .85, .3, 0], [28.2, -19.6, 2.4, 2.2, .8, .2, 0], [4.6, -13.2, 1.5, 1.4, .7, .4, .2], [-41, 31, 2.2, 2, .55, .1, .1], [0, 32, 2.6, 1.6, .8, .2, .2], [17, 17, 2.2, 3.6, .5, .5, 0], [-2.6, 8.6, 1.6, 1.4, 1, .7, 0]];
const idx = (i, j) => j * W + i, up = (A, k, v) => { if (v > A[k]) A[k] = v; };
const far = new Float32Array(N).fill(1e9), way = new Float32Array(N), list = new Int32Array(N);
function near(pts, reach, fn) {                                       // calls fn(cell, distance, metres along, a, b) for every cell within reach of a line
  let run = 0, n = 0; const r2 = reach * reach; for (let q = 0; q + 1 < pts.length; q++) { const [a, b] = pts[q], [c, d] = pts[q + 1], ex = c - a, ey = d - b, L2 = ex * ex + ey * ey || 1e-9, L = Math.sqrt(L2);
    const i0 = Math.max(0, Math.floor((Math.min(a, c) - reach - A0) / CELL)), i1 = Math.min(W - 1, Math.ceil((Math.max(a, c) + reach - A0) / CELL)), j0 = Math.max(0, Math.floor((Math.min(b, d) - reach - B0) / CELL)), j1 = Math.min(H - 1, Math.ceil((Math.max(b, d) + reach - B0) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = A0 + (i + .5) * CELL - a, y = B0 + (j + .5) * CELL - b, t = cl((x * ex + y * ey) / L2), u = x - ex * t, v = y - ey * t, e = u * u + v * v; if (e > r2) continue; const k = j * W + i; if (e < far[k]) { if (far[k] > 1e8) list[n++] = k; far[k] = e; way[k] = run + t * L; } } run += L; }
  for (let q = 0; q < n; q++) { const k = list[q], e = Math.sqrt(far[k]); far[k] = 1e9; fn(k, e, way[k], A0 + (k % W + .5) * CELL, B0 + ((k / W | 0) + .5) * CELL); } }
const curve = P => { const o = []; for (let i = 0; i + 1 < P.length; i++) { const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)]; for (let q = 0; q < 6; q++) { const t = q / 6, f = k => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t); o.push([f(0), f(1)]); } } o.push(P[P.length - 1]); return o; };
let made = false;
function make() {
  if (made) return; made = true; const n = (a, b, f, s) => noise(a + 700, b + 700, f, s);
  for (const [q, t] of TRACKS.entries()) near(curve(t.p), 2.6, (k, e, s, a, b) => { const wob = (n(a, b, 2.1, 201) - .5) * .28, x = Math.abs(e + wob * .5 - .78), lane = sm(.46, .14, x), mid = sm(.80, .3, e) * t.c * (.35 + 1.3 * n(a, b, 1.7, 202)), side = sm(1.62, 1.05, e + wob) * t.c, v = t.s * (.55 + .75 * n(a, b, 4.3, 203 + q)); up(R, k, cl(Math.max(lane * (.35 + .65 * v), mid * v, side * v * .85))); up(R, k, .28 * t.s * sm(2.6, 1.1, e)); up(G, k, t.s * lane * sm(.52, .74, n(a, b, 5.5, 210)) * .95); });
  const path = (pts, s, w = .3) => near(pts, 1.5, (k, e, d, a, b) => { const v = s * (.4 + 1.0 * n(a, b, 2.7, 220)); up(R, k, cl(v * sm(w * 2.1, w * .7, e + (n(a, b, 1.1, 221) - .5) * .3))); up(R, k, .24 * s * sm(1.5, .5, e)); });
  for (const r of ROUTES) if (r.id !== 'road') path(curve(r.pts.map(p => [p[0], p[1]])), .52, .21);      // men in boots, not wheels: a line that comes and goes
  for (const [a0, b0, ra, rb, s, w, g] of SPOTS) { const r = Math.max(ra, rb) + 1.6; near([[a0, b0]].concat([[a0, b0]]), r * 1.2, (k, e, d, a, b) => { const q = Math.hypot((a - a0) / ra, (b - b0) / rb) + (n(a, b, 1.9, 230) - .5) * .7 + (n(a, b, .8, 231) - .5) * .25, v = sm(1.18, .62, q); up(R, k, v * s); up(R, k, .28 * sm(1.7, 1.1, q)); up(G, k, v * w * sm(.38, .66, n(a, b, 2.6, 232)) * 1.4); up(B, k, v * g * (.5 + .8 * n(a, b, 1.3, 233))); }); }
  // houses: bare under the roof, a path from every door, the strip the eaves wash out, weeds and drifts at the foot of the wall
  for (const h of HOUSES) { const p = place(h), [pa, pb] = [h.a, h.b], c = Math.cos(p.yaw), s = Math.sin(p.yaw), loc = (x, z) => toPlan(p.x + x * c + z * s, p.z - x * s + z * c), hw = h.w / 2, hl = h.l / 2, eavesX = h.ridgeAxis === 'x';
    near([[pa, pb], [pa, pb]], Math.hypot(hw, hl) + 3.2, (k, e, d, a, b) => { const [wx, wz] = toWorld(a, b), dx = wx - p.x, dz = wz - p.z, x = Math.abs(dx * c - dz * s) - hw, z = Math.abs(dx * s + dz * c) - hl, out = Math.max(x, z) < 0 ? Math.max(x, z) : Math.hypot(Math.max(x, 0), Math.max(z, 0)); if (out < E[k]) E[k] = out; if (out < -.06) { IN[k] = 1; return; } if (out > 2.4) return;
      const eave = eavesX ? z : x, drip = (eavesX ? x : z) < .3 && h.id !== 'server' && h.id !== 'trailer' && h.id !== 'latrine' && h.id !== 'booth' ? Math.exp(-(((eave - .47) / .15) ** 2)) : 0, br = .35 + .9 * n(a, b, 1.4, 240); up(R, k, .74 * drip * br); up(B, k, drip * (.5 + .6 * n(a, b, .7, 241))); up(G, k, drip * .5 * sm(.5, .8, n(a, b, 1.9, 242)));
      const lee = wx - p.x + (wz - p.z) * .6 > 0 ? 1 : .45; up(D, k, lee * sm(1.5, .1, out + (n(a, b, 1.6, 243) - .5) * 1.2) * sm(.34, .62, n(a, b, 3.1, 244))); });
    for (const w of h.walls || []) { const [[x0, z0], [x1, z1]] = w.p, L = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / L, uz = (z1 - z0) / L; for (const o of w.holes || []) { if (o.kind === 'window' || o.y0 > .9 || (h.skip || []).includes(w.id)) continue; const m = (o.u0 + o.u1) / 2, x = x0 + ux * m, z = z0 + uz * m, wide = (o.u1 - o.u0) / 2, at = d => loc(x + uz * d, z - ux * d); path([at(.1), at(3.4)], .95, Math.min(.42, wide * .7)); const q = at(.9); near([q, q], 2.6, (k, e, d, a, b) => { const v = sm(1.2, .5, e / (.7 + wide * .7) + (n(a, b, 1.1, 250) - .5) * .6); up(R, k, v * .96); up(G, k, v * .5 * sm(.5, .7, n(a, b, 1.7, 251))); up(B, k, v * .35 * n(a, b, .8, 252)); }); } } }
}
// Things that stand in the yard (site-plan's boxes): grass comes up round them, not through them; and leaves gather there.
function join(plan) { make(); for (const b of plan.all || plan.boxes) { if (b.farm || b.wall) continue; const [pa, pb] = toPlan(b.x, b.z), r = b.rad + 1; if (pa < A0 - r || pa > A0 + W * CELL + r || pb < B0 - r || pb > B0 + H * CELL + r) continue; near([[pa, pb], [pa, pb]], r, (k, e, d, a, c) => { const [x, z] = toWorld(a, c), rx = x - b.x, rz = z - b.z, u = Math.abs(rx * b.c - rz * b.s) - b.hx, v = Math.abs(rx * b.s + rz * b.c) - b.hz, o = Math.max(u, v) < 0 ? Math.max(u, v) : Math.hypot(Math.max(u, 0), Math.max(v, 0)); if (o < E[k]) E[k] = o; if (o < -.04 && !b.see) IN[k] = 1; }); } }
const cell = (x, z) => { const [a, b] = toPlan(x, z), i = Math.floor((a - A0) / CELL), j = Math.floor((b - B0) / CELL); return i < 0 || j < 0 || i >= W || j >= H ? -1 : idx(i, j); }, OUT = { bare: 0, wet: 0, stone: 0, drift: 0, edge: 9, inside: false, k: 0 };
export const farmUse = {
  make, join, rows: ROWS, box: { a0: A0, b0: B0, a1: A0 + W * CELL, b1: B0 + H * CELL },
  // {bare, wet, stone, drift, edge, inside}, the same object every time; null outside the farm. k: 0 at the rim of the picture, 1 well inside
  at(x, z) { const k = cell(x, z); if (k < 0) return null; const i = k % W, j = (k - i) / W; OUT.bare = R[k]; OUT.wet = G[k]; OUT.stone = B[k]; OUT.drift = D[k]; OUT.edge = E[k]; OUT.inside = !!IN[k]; OUT.k = cl(Math.min(i, j, W - 1 - i, H - 1 - j) * CELL / 8); return OUT; },
  surface(x, z) { const k = cell(x, z); return k < 0 || R[k] < .5 ? null : G[k] > .45 ? 'mud' : 'road'; },
  // the picture for the chip, written into the rows below land's own: M a Uint8Array of width n
  paint(M, n, row0) { make(); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = idx(i, j), o = ((row0 + j) * n + i) * 4; M[o] = R[k] * 255; M[o + 1] = G[k] * 255; M[o + 2] = B[k] * 255; M[o + 3] = D[k] * 255; } },
  arrays: { R, G, B, D, E, IN },
};
