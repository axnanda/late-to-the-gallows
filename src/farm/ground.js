// The earth under the farm: level ground for every building, the earth ramp up to the barn's hay floor, a pit for the cellar.
// farmGround.at(x, z, h) is called once for every 1 m node inside farmGround.box, as the last change of the terrain's heights.
import { HOUSES, BARN, HOUSE, SPOT, place, toPlan, toWorld } from './layout.js';
const step = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t), PADS = HOUSES.map(h => { const w = place(h); return { w, c: Math.cos(w.yaw), s: Math.sin(w.yaw), hw: h.w / 2 + .5, hl: h.l / 2 + .5, y: w.y - (h.ground || h.slab ? 0 : .06), fall: h.id === 'barn' ? 4 : 3 }; });
const house = PADS.find((p, i) => HOUSES[i] === HOUSE), inHouse = (x, z) => { const dx = x - house.w.x, dz = z - house.w.z; return Math.abs(dx * house.c - dz * house.s) < HOUSE.w / 2 - .12 && Math.abs(dx * house.s + dz * house.c) < HOUSE.l / 2 - .12; };
export const isPit = (x, z) => { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) if (!inHouse(x + i, z + j)) return false; return true; };
// The outer nodes of the pit lie deep, below the stone floor: so the earth's slope is steep enough to stay behind the cellar walls.
const rim = (x, z) => { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) if (!isPit(x + i, z + j)) return true; return false; };
const C = [[-62, -46], [62, -46], [62, 62], [-62, 62]].map(p => toWorld(...p));
export const farmGround = {
  box: { x0: Math.floor(Math.min(...C.map(p => p[0]))), x1: Math.ceil(Math.max(...C.map(p => p[0]))), z0: Math.floor(Math.min(...C.map(p => p[1]))), z1: Math.ceil(Math.max(...C.map(p => p[1]))) },
  at(x, z, h) {
    let best = 0, sum = 0, w = 0; for (const p of PADS) { const dx = x - p.w.x, dz = z - p.w.z, a = Math.abs(dx * p.c - dz * p.s) - p.hw, b = Math.abs(dx * p.s + dz * p.c) - p.hl, d = Math.hypot(Math.max(a, 0), Math.max(b, 0)); if (d > p.fall) continue; const k = step(1 - d / p.fall), q = (k * k * k * k + 1e-6) * (1 + 60 * step((.2 - Math.max(a, b)) / .6)); best = Math.max(best, k); sum += p.y * q; w += q; }
    if (best > 0) h += (sum / w - h) * best;
    const [a, b] = toPlan(x, z), R = SPOT.ramp, D = SPOT.door, y = BARN.y;
    if (b > R.b0 - 1.1 && b < R.b1 + 3) { const t = step((b - R.b0) / (R.b1 - R.b0) * .92 + .0), top = b < R.b0 ? b < R.b0 - .55 ? -9 : y + R.top : y + R.top + (h - y - R.top) * Math.min(1, Math.max(0, (b - R.b0) / (R.b1 - R.b0))), k = step(1 - (Math.abs(a) - R.half) / (1.2 + 1.5 * Math.max(0, top - h) * .7)); if (top > h) h += (top - h) * k; }
    if (b > D.b0 - 1 && b < D.b1 + 1) { const t = Math.min(1, Math.max(0, (b - D.b0) / (D.b1 - .5 - D.b0))), top = h + (y + BARN.floor - .05 - h) * t, k = step(1 - (Math.abs(a) - D.half) / 2); if (top > h) h += (top - h) * k; }
    if (isPit(x, z)) h = house.w.y + HOUSE.cellar - (rim(x, z) ? 5 : .16); return h;
  },
};
// Only while the terrain does not call `at` itself (no ctx.terrain.land): the same change made afterwards, on the height map and its normals. Before the forest is planted.
export function level(T, half) {
  const H = T.heightTex?.image?.data, B = farmGround.box, N = T.heightTex?.image?.width, h = (N - 1) / 2; if (!H || T.land) return false;
  for (let j = B.z0 + h; j <= B.z1 + h; j++) for (let i = B.x0 + h; i <= B.x1 + h; i++) H[j * N + i] = farmGround.at(i - h, j - h, H[j * N + i]);
  const D = T.normalTex?.image?.data; if (D) for (let j = B.z0 + h - 1; j <= B.z1 + h + 1; j++) for (let i = B.x0 + h - 1; i <= B.x1 + h + 1; i++) { const k = j * N + i, x = (H[k - 1] - H[k + 1]) / 2, z = (H[k - N] - H[k + N]) / 2, l = 1 / Math.sqrt(x * x + z * z + 1); D[k * 2] = half(x * l); D[k * 2 + 1] = half(z * l); }
  T.heightTex.needsUpdate = true; if (T.normalTex) T.normalTex.needsUpdate = true; return true;
}
