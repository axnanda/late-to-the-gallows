// Where nothing may grow: the ground that a place's parts stand or lie on, as few round spots as possible. Grass and ferns come right up to the walls that way.
import { V, Q, qmul, qrot, qeuler } from '../../src/matter/math.js';
const C = .25, key = (i, j) => i * 4096 + j;
// Trodden earth: in front of doors, round the fire, where they park (x, z, r in the place's own metres).
export const TRODDEN = {
  tow: [[-1, 3.4, 1.0], [-.8, 5, .8]], camp: [[0, 3, 1.2], [.6, 4.6, .9], [1.4, 6, .8]], sugar: [[0, 5.4, 1.7], [-.4, 7.6, 1.4], [0, 10, 1.2], [4.3, 1, .8]], shelf: [[0, 1.4, 1.3]], tower: [[-2.8, 0, 1.0], [-1, 2.9, .9], [2.6, 2.8, 1.0], [0, 0, 1.6]],
  narrows: [[-4.6, .6, 1.8], [-3.9, 3.3, 1.2]], landing: [[4.6, 4.4, 2.2], [6.2, 6.4, 1.8], [5, 0, 2], [2, 3, 2.4], [-2, 6, 2]], stand1: [[0, .6, .7]], stand2: [[0, .6, .7]], canoe: [[0, 1.4, .7]], register: [[0, .8, .7]], well: [[0, 1.2, .8]],
};
export function footprint() { const S = new Map(), mark = (x, z) => { const i = Math.round(x / C) + 2048, j = Math.round(z / C) + 2048; S.set(key(i, j), [i, j]); };
  return {
    add(bp, at, yaw, g) { const q1 = qeuler(Q(), [0, yaw, 0]), v = V(), w = V(); for (const a of bp.parts) { const q = qmul(Q(), q1, a.q ? Q(...a.q) : qeuler(Q(), a.rot || [0, 0, 0])), c = qrot(V(), q1, V(...a.at)), n = a.size.map(s => Math.min(60, Math.ceil(s / .2))); for (let i = 0; i <= n[0]; i++) for (let j = 0; j <= n[1]; j++) for (let k = 0; k <= n[2]; k++) { if (i && j && k && i < n[0] && j < n[1] && k < n[2]) continue; v.x = (i / n[0] - .5) * a.size[0]; v.y = (j / n[1] - .5) * a.size[1]; v.z = (k / n[2] - .5) * a.size[2]; qrot(w, q, v); const x = w.x + c.x + at[0], z = w.z + c.z + at[2], y = w.y + c.y + at[1] - g(x, z); if (y > -.25 && y < .46) mark(x, z); } } },
    box(b, g) { if (b[1] - g((b[0] + b[3]) / 2, (b[2] + b[5]) / 2) > .9) return; for (let x = b[0]; x <= b[3]; x += C) for (let z = b[2]; z <= b[5]; z += C) mark(x, z); },
    discs(most = 70) { const left = new Map(S), out = [], cells = [...S.values()], far = new Map(); for (const [i, j] of cells) { let d = 9; for (let a = -16; a <= 16; a++) for (let b = -16; b <= 16; b++) { const h = Math.hypot(a, b) * C; if (h < d && !S.has(key(i + a, j + b))) d = h; } far.set(key(i, j), Math.min(d, 4)); }
      while (left.size && out.length < most) { let best = null, score = 0; for (const [i, j] of cells) { const r = far.get(key(i, j)) + .12, n = Math.ceil(r / C); if (Math.PI * (r / C) ** 2 < score) continue; let k = 0; for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) if (Math.hypot(a, b) * C <= r && left.has(key(i + a, j + b))) k++; if (k > score) { score = k; best = [i, j, r, n]; } } if (!best || score < 2) break; const [i, j, r, n] = best; for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) if (Math.hypot(a, b) * C <= r) left.delete(key(i + a, j + b)); out.push([(i - 2048) * C, (j - 2048) * C, r + .08]); }
      return { out, left: left.size, cells: S.size }; },
  };
}
