// Where your body is, as capsules, for everything that can hit it. From stance, turn and lean alone, so it is the same in the tests and in the game.
import { lerp, clamp } from './move.js';
// zone, r, then standing, crouched, flat: a (x right, y up, f ahead), b
const FORM = [
  ['head', .108, [[0, 1.6, .05], [0, 1.67, .05]], [[0, 1.02, .2], [0, 1.09, .2]], [[0, .26, .78], [0, .32, .8]]],
  ['chest', .165, [[0, 1.4, 0], [0, 1.2, 0]], [[0, .87, .12], [0, .68, .03]], [[0, .2, .55], [0, .19, .32]]],
  ['belly', .15, [[0, 1.12, 0], [0, .94, 0]], [[0, .6, -.02], [0, .44, -.08]], [[0, .17, .22], [0, .16, 0]]],
  ['armR', .056, [[.2, 1.4, .02], [.26, 1.14, .12]], [[.2, .87, .15], [.26, .62, .22]], [[.22, .2, .58], [.34, .08, .72]]], ['armR', .046, [[.26, 1.14, .12], [.1, 1.3, .34]], [[.26, .62, .22], [.1, .78, .46]], [[.34, .08, .72], [.12, .18, .95]]],
  ['armL', .056, [[-.2, 1.4, .02], [-.22, 1.16, .2]], [[-.2, .87, .15], [-.22, .62, .36]], [[-.22, .2, .58], [-.32, .08, .8]]], ['armL', .046, [[-.22, 1.16, .2], [-.03, 1.32, .5]], [[-.22, .62, .36], [-.03, .8, .62]], [[-.32, .08, .8], [-.05, .18, 1.1]]],
  ['legR', .088, [[.1, .9, 0], [.11, .48, .03]], [[.11, .42, -.06], [.15, .4, .34]], [[.11, .15, -.08], [.14, .1, -.48]]], ['legR', .062, [[.11, .48, .03], [.12, .08, -.02]], [[.15, .4, .34], [.15, .06, .2]], [[.14, .1, -.48], [.16, .08, -.88]]],
  ['legL', .088, [[-.1, .9, 0], [-.11, .48, .05]], [[-.11, .42, -.06], [-.14, .16, .1]], [[-.11, .15, -.08], [-.14, .1, -.48]]], ['legL', .062, [[-.11, .48, .05], [-.12, .08, 0]], [[-.14, .16, .1], [-.13, .07, -.3]], [[-.14, .1, -.48], [-.16, .08, -.88]]],
];
const C = FORM.map(f => ({ zone: f[0], r: f[1], a: [0, 0, 0], b: [0, 0, 0] })), out = { t: 0, zone: 'chest', part: 'body', edge: 0 };
const mix = (o, p, q, r, c, f) => { for (let i = 0; i < 3; i++) o[i] = f > 0 ? lerp(q[i], r[i], f) : lerp(p[i], q[i], c); };
// s {x, y, z, yaw, crouch 0..1, prone 0..1, lean -1..1} -> the capsules in the world (shared objects)
export function capsules(s) { const c = Math.cos(s.yaw), n = Math.sin(s.yaw), cr = s.prone > 0 ? 1 : s.crouch, pr = s.prone; FORM.forEach((f, i) => { const q = C[i]; for (const [o, k] of [[q.a, 0], [q.b, 1]]) { mix(o, f[2][k], f[3][k], f[4][k], cr, pr); const x = o[0] + (s.lean || 0) * .32 * clamp(o[1] / 1.6) * (1 - pr * .4), fwd = o[2]; o[0] = s.x + x * c - fwd * n; o[2] = s.z - x * n - fwd * c; o[1] += s.y; } }); return C; }
// Nearest capsule a ray meets. edge: how far from the middle it passed, 0 the bone .. 1 the skin.
export function strike(s, ox, oy, oz, dx, dy, dz, max) {
  const px = s.x - ox, py = s.y + .8 - oy, pz = s.z - oz, t0 = clamp(px * dx + py * dy + pz * dz, 0, max); if ((px - dx * t0) ** 2 + (py - dy * t0) ** 2 + (pz - dz * t0) ** 2 > 2.4) return null; let best = null;
  for (const q of capsules(s)) { const ax = q.a[0] - ox, ay = q.a[1] - oy, az = q.a[2] - oz, ux = q.b[0] - q.a[0], uy = q.b[1] - q.a[1], uz = q.b[2] - q.a[2], uu = ux * ux + uy * uy + uz * uz, ud = ux * dx + uy * dy + uz * dz, ad = ax * dx + ay * dy + az * dz, au = ax * ux + ay * uy + az * uz, den = uu - ud * ud; let k = den > 1e-6 ? clamp((ud * ad - au) / den) : 0; const t = ad + ud * k; if (t < 0 || t > max + q.r) continue; const x = ax + ux * k - dx * t, y = ay + uy * k - dy * t, z = az + uz * k - dz * t, d = Math.sqrt(x * x + y * y + z * z); if (d >= q.r) continue; const tt = Math.max(0, t - Math.sqrt(q.r * q.r - d * d)); if (tt <= max && (!best || tt < best.t)) { best = out; out.t = tt; out.zone = q.zone; out.edge = d / q.r; } }
  if (best) best.part = best.zone === 'head' ? 'head' : best.zone[0] === 'a' || best.zone[0] === 'l' ? 'limb' : 'body'; return best;
}
// The zone next to a point, for blows, burns and splinters.
export function zoneAt(s, x, y, z) { let b = 'chest', d = 1e9; for (const q of capsules(s)) { const ux = q.b[0] - q.a[0], uy = q.b[1] - q.a[1], uz = q.b[2] - q.a[2], k = clamp(((x - q.a[0]) * ux + (y - q.a[1]) * uy + (z - q.a[2]) * uz) / (ux * ux + uy * uy + uz * uz || 1)), e = Math.hypot(x - q.a[0] - ux * k, y - q.a[1] - uy * k, z - q.a[2] - uz * k) - q.r; if (e < d) { d = e; b = q.zone; } } return b; }
