// Small vector and quaternion helpers on plain {x,y,z,w} objects (Rapier speaks the same). Results go into `o`.
export const V = (x = 0, y = 0, z = 0) => ({ x, y, z }), Q = (x = 0, y = 0, z = 0, w = 1) => ({ x, y, z, w });
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t, DEG = Math.PI / 180;
export const set = (o, a) => { o.x = a.x; o.y = a.y; o.z = a.z; return o; }, setq = (o, a) => { o.x = a.x; o.y = a.y; o.z = a.z; o.w = a.w; return o; };
export const add = (o, a, b) => { o.x = a.x + b.x; o.y = a.y + b.y; o.z = a.z + b.z; return o; }, sub = (o, a, b) => { o.x = a.x - b.x; o.y = a.y - b.y; o.z = a.z - b.z; return o; };
export const mad = (o, a, b, k) => { o.x = a.x + b.x * k; o.y = a.y + b.y * k; o.z = a.z + b.z * k; return o; }, scl = (o, a, k) => { o.x = a.x * k; o.y = a.y * k; o.z = a.z * k; return o; };
export const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z, len = a => Math.hypot(a.x, a.y, a.z), dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z), dist2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2;
export const cross = (o, a, b) => { const x = a.y * b.z - a.z * b.y, y = a.z * b.x - a.x * b.z, z = a.x * b.y - a.y * b.x; o.x = x; o.y = y; o.z = z; return o; };
export const norm = (o, a) => { const l = Math.hypot(a.x, a.y, a.z) || 1; o.x = a.x / l; o.y = a.y / l; o.z = a.z / l; return o; };
export const qmul = (o, a, b) => { const x = a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, y = a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x, z = a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w, w = a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z; o.x = x; o.y = y; o.z = z; o.w = w; return o; };
export const qinv = (o, a) => { const n = a.x * a.x + a.y * a.y + a.z * a.z + a.w * a.w || 1; o.x = -a.x / n; o.y = -a.y / n; o.z = -a.z / n; o.w = a.w / n; return o; };      // a true inverse, so that rounding cannot grow from step to step
export const qunit = q => { const n = Math.hypot(q.x, q.y, q.z, q.w); if (!(n > 1e-9) || !Number.isFinite(n)) { q.x = q.y = q.z = 0; q.w = 1; return q; } q.x /= n; q.y /= n; q.z /= n; q.w /= n; return q; };
export const qrot = (o, q, v) => { const { x: a, y: b, z: c, w } = q, vx = v.x, vy = v.y, vz = v.z, tx = 2 * (b * vz - c * vy), ty = 2 * (c * vx - a * vz), tz = 2 * (a * vy - b * vx); o.x = vx + w * tx + b * tz - c * ty; o.y = vy + w * ty + c * tx - a * tz; o.z = vz + w * tz + a * ty - b * tx; return o; };
export const qirot = (o, q, v) => { const a = -q.x, b = -q.y, c = -q.z, w = q.w, vx = v.x, vy = v.y, vz = v.z, tx = 2 * (b * vz - c * vy), ty = 2 * (c * vx - a * vz), tz = 2 * (a * vy - b * vx); o.x = vx + w * tx + b * tz - c * ty; o.y = vy + w * ty + c * tx - a * tz; o.z = vz + w * tz + a * ty - b * tx; return o; };
export const qyaw = (o, y) => { o.x = o.z = 0; o.y = Math.sin(y / 2); o.w = Math.cos(y / 2); return o; };
export const qaxis = (o, a, t) => { const s = Math.sin(t / 2); o.x = a.x * s; o.y = a.y * s; o.z = a.z * s; o.w = Math.cos(t / 2); return o; };
// Degrees about X, then Y, then Z in three.js 'YXZ' order: turn (Y) first, then tip (X), then roll (Z). The natural reading for a builder.
export const qeuler = (o, r) => { const a = (r[0] || 0) * DEG / 2, b = (r[1] || 0) * DEG / 2, c = (r[2] || 0) * DEG / 2, c1 = Math.cos(a), s1 = Math.sin(a), c2 = Math.cos(b), s2 = Math.sin(b), c3 = Math.cos(c), s3 = Math.sin(c); o.x = s1 * c2 * c3 + c1 * s2 * s3; o.y = c1 * s2 * c3 - s1 * c2 * s3; o.z = c1 * c2 * s3 - s1 * s2 * c3; o.w = c1 * c2 * c3 + s1 * s2 * s3; return o; };
export const qnorm = q => { const l = Math.hypot(q.x, q.y, q.z, q.w) || 1; q.x /= l; q.y /= l; q.z /= l; q.w /= l; return q; };
export const qlerp = (o, a, b, t) => { const s = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w < 0 ? -1 : 1, u = 1 - t; o.x = a.x * u + b.x * t * s; o.y = a.y * u + b.y * t * s; o.z = a.z * u + b.z * t * s; o.w = a.w * u + b.w * t * s; return qnorm(o); };
// Shortest turn that takes unit vector a to unit vector b.
export const qfrom = (o, a, b) => { const d = dot(a, b); if (d < -.99999) { const t = Math.abs(a.x) < .9 ? V(1) : V(0, 1); cross(o, a, t); const l = Math.hypot(o.x, o.y, o.z); o.x /= l; o.y /= l; o.z /= l; o.w = 0; return o; } cross(o, a, b); o.w = 1 + d; return qnorm(o); };
export const yawOf = q => Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x));
export const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const hash = s => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
// Ray against an oriented box: p centre, q turn, h half sizes. Returns distance or -1; N gets the outward normal.
const a_ = V(), b_ = V(); export function rayBox(ox, oy, oz, dx, dy, dz, max, p, q, hx, hy, hz, N) {
  a_.x = ox - p.x; a_.y = oy - p.y; a_.z = oz - p.z; qirot(a_, q, a_); b_.x = dx; b_.y = dy; b_.z = dz; qirot(b_, q, b_); let t0 = 0, t1 = max, ax = -1, sg = 0;
  for (let k = 0; k < 3; k++) { const o = k ? k > 1 ? a_.z : a_.y : a_.x, d = k ? k > 1 ? b_.z : b_.y : b_.x, h = k ? k > 1 ? hz : hy : hx; if (d < 1e-9 && d > -1e-9) { if (o < -h || o > h) return -1; continue; } let u = (-h - o) / d, w = (h - o) / d, s = -1; if (u > w) { const t = u; u = w; w = t; s = 1; } if (u > t0) { t0 = u; ax = k; sg = s; } if (w < t1) t1 = w; if (t0 > t1) return -1; }
  if (N) { if (ax < 0) { N.x = -dx; N.y = -dy; N.z = -dz; } else { N.x = ax === 0 ? sg : 0; N.y = ax === 1 ? sg : 0; N.z = ax === 2 ? sg : 0; qrot(N, q, N); } } return t0;
}
