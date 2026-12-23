// A loose box that bounces, slides and comes to rest: shot-off parts and crashed flyers.
import { V, Q, set, copy, qcopy, add, sub, cross, qrot, qrotI, qmul, qslerp, len, dot, clamp } from './math.js';
import { G as FALL } from '../fall.js';          // BODY: an evening may have another gravity
const r = V(), w = V(), vel = V(), n = V(), c = V(), q = Q(), F = V(), tmp = V();
export function tumbler(box, H, onHit) { // box: [x0,y0,z0,x1,y1,z1] round its own origin
  const mid = [(box[0] + box[3]) / 2, (box[1] + box[4]) / 2, (box[2] + box[5]) / 2], h = [Math.max(.012, (box[3] - box[0]) / 2), Math.max(.012, (box[4] - box[1]) / 2), Math.max(.012, (box[5] - box[2]) / 2)], I = [0, 1, 2].map(i => (h[(i + 1) % 3] ** 2 + h[(i + 2) % 3] ** 2) / 3 + 2e-5);
  const T = { p: V(), q: Q(), v: V(), w: V(), still: 0, asleep: false, t: 0, hits: 0,
    // put it where the bone is now
    start(P, R, v, spin) { qcopy(T.q, R); qrot(r, R, mid); add(T.p, P, r); copy(T.v, v); copy(T.w, spin); T.asleep = false; T.still = 0; T.t = 0; T.hits = 0; },
    origin(o) { qrot(o, T.q, mid); return sub(o, T.p, o); },
    step(dt) { if (T.asleep) return; T.t += dt; const N = Math.max(1, Math.min(8, Math.ceil(dt * 120))), e = dt / N; for (let k = 0; k < N; k++) sub1(e); if (len(T.v) < .12 && len(T.w) < .5) { T.still += dt; if (T.still > .5) T.asleep = true; } else T.still = 0; if (T.t > 14) T.asleep = true; },
  };
  function sub1(e) {
    T.v[1] -= FALL * e; for (let i = 0; i < 3; i++) { T.p[i] += T.v[i] * e; T.v[i] *= 1 - .05 * e; T.w[i] *= 1 - .4 * e; } const wx = T.w[0] * e / 2, wy = T.w[1] * e / 2, wz = T.w[2] * e / 2; q[0] = wx; q[1] = wy; q[2] = wz; q[3] = 1; qmul(T.q, q, T.q); const l = Math.hypot(T.q[0], T.q[1], T.q[2], T.q[3]); for (let i = 0; i < 4; i++) T.q[i] /= l;
    let deep = 0; for (let i = 0; i < 8; i++) { set(c, i & 1 ? h[0] : -h[0], i & 2 ? h[1] : -h[1], i & 4 ? h[2] : -h[2]); qrot(r, T.q, c); const x = T.p[0] + r[0], y = T.p[1] + r[1], z = T.p[2] + r[2], g = H(x, z), d = g - y; if (d <= 0) continue; deep = Math.max(deep, d);
      set(n, H(x - .05, z) - H(x + .05, z), .1, H(x, z - .05) - H(x, z + .05)); const nl = len(n); n[0] /= nl; n[1] /= nl; n[2] /= nl; cross(vel, T.w, r); add(vel, vel, T.v); const vn = dot(vel, n); if (vn >= 0) continue; if (vn < -1.1 && T.hits < 5) { T.hits++; onHit?.(x, g, z, clamp(-vn / 6)); }
      const inv = d => { cross(tmp, r, d); qrotI(tmp, T.q, tmp); return 1 + tmp[0] ** 2 / I[0] + tmp[1] ** 2 / I[1] + tmp[2] ** 2 / I[2]; }, push = (d, j) => { for (let i = 0; i < 3; i++) T.v[i] += d[i] * j; cross(tmp, r, d); qrotI(tmp, T.q, tmp); for (let i = 0; i < 3; i++) tmp[i] = tmp[i] * j / I[i]; qrot(tmp, T.q, tmp); add(T.w, T.w, tmp); };
      const j = -(1 + (vn < -.6 ? .28 : 0)) * vn / inv(n); push(n, j); for (let i = 0; i < 3; i++) F[i] = vel[i] - n[i] * vn; const ft = len(F); if (ft > 1e-4) { F[0] /= -ft; F[1] /= -ft; F[2] /= -ft; push(F, Math.min(ft / inv(F), .75 * j + .004)); } }
    if (deep > 0) { T.p[1] += deep * .5; const m = Math.hypot(T.w[0], T.w[1], T.w[2]); if (m > 25) for (let i = 0; i < 3; i++) T.w[i] *= 25 / m; for (let i = 0; i < 3; i++) T.w[i] *= 1 - 1.8 * e; }
  }
  return T;
}
