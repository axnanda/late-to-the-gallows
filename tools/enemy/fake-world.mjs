// A stand-in forest around the real terrain and the real outpost plan, for running the squad AI in node.
import { readFileSync } from 'node:fs'; import { sitePlan } from '../../src/site-plan.js';
const R = new URL('../../assets/terrain/', import.meta.url), J = JSON.parse(readFileSync(new URL('terrain.json', R))), B = readFileSync(new URL('height.bin', R)), M = readFileSync(new URL('mask.bin', R)), H = new Uint16Array(B.buffer.slice(B.byteOffset, B.byteOffset + 1025 * 1025 * 2)), K = (J.max - J.min) / 65535;
export const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const height = (x, z) => { x = Math.max(0, Math.min(1023.99, (x + 1024) / 2)); z = Math.max(0, Math.min(1023.99, (z + 1024) / 2)); const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, k = j * 1025 + i; return J.min + K * ((H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + 1025] * (1 - u) + H[k + 1026] * u) * v); };
const mask = (x, z, c) => { const i = Math.max(0, Math.min(1024, Math.round((x + 1024) / 2))), j = Math.max(0, Math.min(1024, Math.round((z + 1024) / 2))); return M[(j * 1025 + i) * 2 + c]; };
export const info = J;
let shared;
export function fakeWorld(seed = 1) {
  const plan = sitePlan({ x: J.site[0], z: J.site[1] }, height);
  if (!shared) { const r = rng(7), G = 8, N = 256, cells = Array.from({ length: N * N }, () => []); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) for (let n = 0; n < 2; n++) { const x = -1024 + (i + r()) * G, z = -1024 + (j + r()) * G, open = mask(x, z, 1) / 255, road = mask(x, z, 0) / 8; if (road < 6 || r() < open * .985) continue; if (plan.keepClear.some(c => (c.x - x) ** 2 + (c.z - z) ** 2 < c.r * c.r)) continue; const rock = r() < .12, rad = rock ? .5 + r() * .9 : .12 + r() * .24, y = height(x, z); cells[j * N + i].push({ x, z, r: rad, top: y + (rock ? rad * 1.2 : 16), rock }); } shared = { cells, G, N }; }
  const { cells, G, N } = shared, each = (x, z, r, f) => { const a = Math.max(0, Math.floor((x - r + 1024) / G)), b = Math.min(N - 1, Math.floor((x + r + 1024) / G)), c = Math.max(0, Math.floor((z - r + 1024) / G)), d = Math.min(N - 1, Math.floor((z + r + 1024) / G)); for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) for (const t of cells[j * N + i]) f(t); };
  let calls = 0;
  const w = {
    plan, rand: rng(seed), height, open: (x, z) => mask(x, z, 1) / 255, roadDist: (x, z) => mask(x, z, 0) / 8, get calls() { return calls; },
    sight(ax, ay, az, bx, by, bz) {
      calls++; if (plan.sight(ax, ay, az, bx, by, bz)) return 1; const dx = bx - ax, dy = by - ay, dz = bz - az, d = Math.hypot(dx, dz); let s = 0; const n = Math.max(1, Math.ceil(d / 6));
      for (let i = 1; i < n; i++) { const t = i / n, x = ax + dx * t, y = ay + dy * t, z = az + dz * t, h = height(x, z); if (h > y) return 1; if (mask(x, z, 1) < 100 && mask(x, z, 0) > 40) s += y - h < 2.2 ? .055 : y - h < 14 && y - h > 5 ? .075 : .012; }          // undergrowth and crowns
      if (s >= 1) return 1; const l2 = d * d || 1; let hit = false; const m = Math.ceil(d / G); for (let i = 0; i <= m && !hit; i++) { const t = i / Math.max(1, m); each(ax + dx * t, az + dz * t, G * .5, q => { if (hit) return; const u = ((q.x - ax) * dx + (q.z - az) * dz) / l2; if (u < .02 || u > .985) return; const ex = ax + dx * u - q.x, ez = az + dz * u - q.z; if (ex * ex + ez * ez < q.r * q.r && ay + dy * u < q.top) hit = true; }); }
      return hit ? 1 : Math.min(1, s);
    },
    solids(x, z, r, out) { each(x, z, r + 1.5, t => { if ((t.x - x) ** 2 + (t.z - z) ** 2 < (r + t.r) ** 2) out.push(t); }); return plan.solids(x, z, r, out); },
    trees(x, z, r, out) { each(x, z, r + 1.5, t => { if ((t.x - x) ** 2 + (t.z - z) ** 2 < (r + t.r) ** 2) out.push(t); }); return out; },
    blocked: plan.blocked, push: plan.push,
    cover(x, z, r) { const o = []; each(x, z, r, t => { if ((t.rock || t.r > .22) && (t.x - x) ** 2 + (t.z - z) ** 2 < r * r) o.push({ x: t.x, z: t.z, r: t.r, high: !t.rock || t.r > 1.2 }); }); for (const c of plan.cover) if ((c.x - x) ** 2 + (c.z - z) ** 2 < r * r) o.push(c); return o; },
  };
  return w;
}
