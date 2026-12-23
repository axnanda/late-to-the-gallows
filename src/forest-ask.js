// Fast answers about the wood: what is solid here, what does a line hit, how well does he see me, where is cover.
// Everything upright or lying is a cylinder in an 8 m grid. No three.js: also runs in node.
import { BIOMES } from './biome.js';
import { brushAt } from './forest-place.js';

const HALF = 1024, SG = 8, M = 256, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, sm = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export const WOOD = 0, ROCK = 1, BRUSH = 2; const KINDS = ['wood', 'rock', 'wood'];
// Metres at which half of a view is lost in the middle storey alone (trunks are tested one by one), for eyes 1 to 2 m up; and up to which height it stands thick
const VEIL = [[1e4, 2], [18, 2.4], [90, 2.6], [22, 3.4], [60, 1.6], [110, 1.8], [100, 2], [400, 1.6], [50, 2.2], [40, 2.6], [12, 1.1], [70, 1.0], [1e4, 1], [90, 2.2], [8, 2.7]];

export function createAsk({ terrain, bio, canopyAt, cellsAt, touch, coat = null, clump = 0 }) {
  let cap = 1 << 18, n = 0; const mk = c => ({ x: new Float32Array(c), z: new Float32Array(c), r: new Float32Array(c), y: new Float32Array(c), top: new Float32Array(c), kind: new Uint8Array(c), soft: new Uint8Array(c), id: new Int32Array(c), next: new Int32Array(c) }); let S = mk(cap); const head = new Int32Array(M * M).fill(-1), names = [];
  const cc = v => clamp((v + HALF) / SG | 0, 0, M - 1), A = { get count() { return n; }, names };
  A.add = (x, z, r, y, top, kind = WOOD, soft = 0, id = -1) => { if (n === cap) { const o = S; S = mk(cap *= 2); for (const k in o) S[k].set(o[k]); } S.x[n] = x; S.z[n] = z; S.r[n] = r; S.y[n] = y; S.top[n] = top; S.kind[n] = kind; S.soft[n] = soft; S.id[n] = id; const c = cc(x) + M * cc(z); S.next[n] = head[c]; head[c] = n; return n++; };
  A.kill = k => { S.r[k] = -9; S.top[k] = -1e9; }; A.lower = (k, top) => { S.top[k] = top; };
  const around = A.around = (x, z, r, fn) => { const a = cc(x - r - 1.6), b = cc(x + r + 1.6), c = cc(z - r - 1.6), d = cc(z + r + 1.6); for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) for (let k = head[j * M + i]; k >= 0; k = S.next[k]) { const R = r + S.r[k]; if (S.r[k] <= 0 || R <= 0) continue; const dx = S.x[k] - x, dz = S.z[k] - z; if (dx * dx + dz * dz < R * R) fn(k, dx, dz); } };
  A.of = k => S.id[k]; A.at = (k, o) => { o.x = S.x[k]; o.z = S.z[k]; o.r = S.r[k]; o.y = S.y[k]; o.top = S.top[k]; o.soft = !!S.soft[k]; o.kind = KINDS[S.kind[k]]; o.id = S.id[k]; o.species = names[S.id[k]] || ''; o.solid = k; return o; };
  // Trunks and logs touching a circle, as {x, z, r, y, top, soft, kind, id, species}; the objects are reused: copy them to keep them.
  const pool = Array.from({ length: 1024 }, () => ({ x: 0, z: 0, r: 0, y: 0, top: 0, soft: false, kind: 'wood', id: -1, species: '', solid: -1 })); let pk = 0;
  A.solids = (x, z, r, out = []) => { touch(x, z, r); around(x, z, r, k => { out.push(A.at(k, pool[pk])); pk = (pk + 1) & 1023; }); return out; };
  // Visits grid squares along a line; fn(square) returns true to stop. Neighbours are included because things overlap edges.
  const stamp = new Int32Array(M * M); let mark = 0;
  function along(ax, az, bx, bz, fn) { mark++; const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / (SG * .6))); for (let s = 0; s <= n; s++) { const x = ax + (bx - ax) * s / n, z = az + (bz - az) * s / n, i0 = cc(x - 1.6), i1 = cc(x + 1.6), j0 = cc(z - 1.6), j1 = cc(z + 1.6); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const c = j * M + i; if (stamp[c] === mark) continue; stamp[c] = mark; if (fn(c)) return true; } } return false; }
  // Share of the view lost per metre at a place, h metres above the ground: the middle storey low down, crowns higher up.
  const thick = A.thick = (x, z, h) => wood(x, z, h) + (coat && h >= 0 && h < 1.05 ? coat.veil(x, z, h) : 0);
  const wood = (x, z, h) => {
    if (h < 0) return 9; const op = terrain.open(x, z); if (terrain.roadDist(x, z) < 3.4) return 0; const b = bio.at(x, z), V = VEIL[b]; let k = 0;
    if (op > .4 && b !== 11) return k; if (h < V[1] * 1.5) k += .693 / V[0] * brushAt(x, z) * (h < V[1] ? 1 : 1 - (h - V[1]) / (V[1] * .5)) * (bio.trail(x, z) < .4 ? .25 : 1); if (h < .35) k += .05 * (1 - h / .35);
    const B = BIOMES[b], lo = B.top * B.crown * .8; if (h > 3 && h < B.top + 3) k += canopyAt(x, z) * (h > lo ? .055 : .012) * sm(B.top + 3, B.top * .8, h); return k;
  };
  // WOODS, third round: dry grass is counted for itself, metre by metre near both ends of the line (forest-coat.js), so that it hides as much as it looks as if it did; `wood` below is everything else.
  // How hidden b is from a, 0..1: 1 when a trunk or log stands in the way; brush and crowns add up on the way.
  A.sight = (ax, ay, az, bx, by, bz) => {
    const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz, L = Math.sqrt(L2), dy = by - ay; if (L < .01) return 0; let soft = 0;
    if (along(ax, az, bx, bz, c => { for (let k = head[c]; k >= 0; k = S.next[k]) { const r = S.r[k]; if (r < .02) continue; const t = ((S.x[k] - ax) * dx + (S.z[k] - az) * dz) / L2; if (t < .25 / L || t > 1 - .25 / L) continue; const ex = ax + dx * t - S.x[k], ez = az + dz * t - S.z[k], y = ay + dy * t; if (ex * ex + ez * ez < r * r && y < S.top[k] && y > S.y[k] - 1) { if (!S.soft[k]) return true; soft += .35; } } return false; })) return 1;
    let sum = soft + (coat && Math.min(ay - terrain.height(ax, az), by - terrain.height(bx, bz)) < 1.05 ? coat.hides(ax, ay, az, bx, by, bz) : 0); const n = Math.min(64, Math.ceil(L / 5)), st = L / n; for (let s = 0; s < n && sum < 4.5; s++) { const t = (s + .5) / n, x = ax + dx * t, z = az + dz * t, h = ay + dy * t - terrain.height(x, z); if (h < 0) return 1; sum += st * wood(x, z, h); }
    const k = 1 - Math.exp(-sum); return k > .985 ? 1 : k;
  };
  // First trunk or log on a ray (unit direction): {t, kind, id, species} or null. The result object is reused.
  const hit = { t: 0, kind: 'wood', id: -1, species: '', solid: -1 };
  A.ray = (ox, oy, oz, dx, dy, dz, max = 1000) => {
    const h = Math.hypot(dx, dz); if (h < 1e-5) return null; let best = max, bk = -1; const a = h * h; touch(ox + dx * 20, oz + dz * 20, 24);
    for (let s = 0; s < max && s < best; s += 48) { const e = Math.min(max, s + 48); along(ox + dx * s, oz + dz * s, ox + dx * e, oz + dz * e, c => { for (let k = head[c]; k >= 0; k = S.next[k]) { if (S.soft[k] || S.r[k] < 0) continue; const px = ox - S.x[k], pz = oz - S.z[k], r = S.r[k] * .92, B = px * dx + pz * dz, D = B * B - a * (px * px + pz * pz - r * r); if (D < 0) continue; const t = (-B - Math.sqrt(D)) / a; if (t < 0 || t >= best) continue; const y = oy + dy * t; if (y < S.top[k] && y > S.y[k] - .6) { best = t; bk = k; } else if (dy < 0 && y >= S.top[k]) { const tt = (S.top[k] - oy) / dy, qx = px + dx * tt, qz = pz + dz * tt; if (tt > 0 && tt < best && qx * qx + qz * qz < r * r) { best = tt; bk = k; } } } return false; }); }
    if (bk < 0) return null; hit.t = best; hit.kind = KINDS[S.kind[bk]]; hit.id = S.id[bk]; hit.species = names[S.id[bk]] || ''; hit.solid = bk; return hit;
  };
  // With a radius: a list of things to hide behind {x, z, r, high}. Without: how much brush hides somebody lying here, 0..1.
  A.cover = (x, z, r) => { if (r === undefined) return clamp(1 - Math.exp(-7 * wood(x, z, .45)) * (1 - (coat ? coat.bed(x, z) * .4 /* the rest of it is in sight() already */ : 0))); touch(x, z, r); const o = []; around(x, z, r, k => { const h = S.top[k] - S.y[k]; if (S.soft[k] || h < .4 || S.r[k] < .15) return; o.push({ x: S.x[k], z: S.z[k], r: S.r[k], high: h > 1.35 }); }); return o; };
  A.store = () => S; return A;
}
