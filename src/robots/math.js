// Small vector and quaternion helpers without garbage. Vectors are arrays [x,y,z], quaternions [x,y,z,w]; the first argument receives the result.
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, TAU = Math.PI * 2;
export const wrap = a => { a = (a + Math.PI) % TAU; return a < 0 ? a + Math.PI : a - Math.PI; }, V = () => new Float64Array(3), Q = () => { const q = new Float64Array(4); q[3] = 1; return q; };
export const set = (o, x, y, z) => { o[0] = x; o[1] = y; o[2] = z; return o; }, copy = (o, a) => { o[0] = a[0]; o[1] = a[1]; o[2] = a[2]; return o; }, qcopy = (o, a) => { o[0] = a[0]; o[1] = a[1]; o[2] = a[2]; o[3] = a[3]; return o; };
export const add = (o, a, b) => { o[0] = a[0] + b[0]; o[1] = a[1] + b[1]; o[2] = a[2] + b[2]; return o; }, sub = (o, a, b) => { o[0] = a[0] - b[0]; o[1] = a[1] - b[1]; o[2] = a[2] - b[2]; return o; }, mad = (o, a, b, k) => { o[0] = a[0] + b[0] * k; o[1] = a[1] + b[1] * k; o[2] = a[2] + b[2] * k; return o; };
export const lerp = (o, a, b, t) => { o[0] = a[0] + (b[0] - a[0]) * t; o[1] = a[1] + (b[1] - a[1]) * t; o[2] = a[2] + (b[2] - a[2]) * t; return o; }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = a => Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]), dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const cross = (o, a, b) => { const x = a[1] * b[2] - a[2] * b[1], y = a[2] * b[0] - a[0] * b[2], z = a[0] * b[1] - a[1] * b[0]; o[0] = x; o[1] = y; o[2] = z; return o; }, norm = o => { const l = Math.sqrt(o[0] * o[0] + o[1] * o[1] + o[2] * o[2]) || 1e-9; o[0] /= l; o[1] /= l; o[2] /= l; return o; };
export const qmul = (o, a, b) => { const ax = a[0], ay = a[1], az = a[2], aw = a[3], bx = b[0], by = b[1], bz = b[2], bw = b[3]; o[0] = aw * bx + ax * bw + ay * bz - az * by; o[1] = aw * by - ax * bz + ay * bw + az * bx; o[2] = aw * bz + ax * by - ay * bx + az * bw; o[3] = aw * bw - ax * bx - ay * by - az * bz; return o; };
export const qrot = (o, q, v) => { const x = v[0], y = v[1], z = v[2], qx = q[0], qy = q[1], qz = q[2], w = q[3], tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x); o[0] = x + w * tx + qy * tz - qz * ty; o[1] = y + w * ty + qz * tx - qx * tz; o[2] = z + w * tz + qx * ty - qy * tx; return o; };
export const qinv = (o, q) => { o[0] = -q[0]; o[1] = -q[1]; o[2] = -q[2]; o[3] = q[3]; return o; }, qrotI = (o, q, v) => { iq[0] = -q[0]; iq[1] = -q[1]; iq[2] = -q[2]; iq[3] = q[3]; return qrot(o, iq, v); }; const iq = Q();
export const qaxis = (o, x, y, z, a) => { const s = Math.sin(a / 2); o[0] = x * s; o[1] = y * s; o[2] = z * s; o[3] = Math.cos(a / 2); return o; };
const qa = Q(), qb = Q(), qc = Q();
// yaw (left), then pitch (up is positive), then roll (right shoulder down is positive)
export const qypr = (o, yaw, pitch, roll = 0) => { qaxis(qa, 0, 1, 0, yaw); qaxis(qb, 1, 0, 0, pitch); qmul(qa, qa, qb); if (roll) { qaxis(qb, 0, 0, -1, roll); qmul(qa, qa, qb); } return qcopy(o, qa); };
export const qslerp = (o, a, b, t) => { let c = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], s = 1; if (c < 0) { c = -c; s = -1; } let k0 = 1 - t, k1 = t * s; if (c < .9995) { const h = Math.acos(c), i = 1 / Math.sin(h); k0 = Math.sin((1 - t) * h) * i; k1 = Math.sin(t * h) * i * s; } const x = a[0] * k0 + b[0] * k1, y = a[1] * k0 + b[1] * k1, z = a[2] * k0 + b[2] * k1, w = a[3] * k0 + b[3] * k1, l = 1 / Math.sqrt(x * x + y * y + z * z + w * w); o[0] = x * l; o[1] = y * l; o[2] = z * l; o[3] = w * l; return o; };
// rotation whose columns are the axes x, y, z (must be at right angles)
export const qbasis = (o, x, y, z) => { const m00 = x[0], m10 = x[1], m20 = x[2], m01 = y[0], m11 = y[1], m21 = y[2], m02 = z[0], m12 = z[1], m22 = z[2], t = m00 + m11 + m22; let s;
  if (t > 0) { s = .5 / Math.sqrt(t + 1); o[3] = .25 / s; o[0] = (m21 - m12) * s; o[1] = (m02 - m20) * s; o[2] = (m10 - m01) * s; } else if (m00 > m11 && m00 > m22) { s = 2 * Math.sqrt(1 + m00 - m11 - m22); o[3] = (m21 - m12) / s; o[0] = .25 * s; o[1] = (m01 + m10) / s; o[2] = (m02 + m20) / s; } else if (m11 > m22) { s = 2 * Math.sqrt(1 + m11 - m00 - m22); o[3] = (m02 - m20) / s; o[0] = (m01 + m10) / s; o[1] = .25 * s; o[2] = (m12 + m21) / s; } else { s = 2 * Math.sqrt(1 + m22 - m00 - m11); o[3] = (m10 - m01) / s; o[0] = (m02 + m20) / s; o[1] = (m12 + m21) / s; o[2] = .25 * s; } return o; };
const fx = V(), fy = V(), fz = V(), qf = Q();
// the turn that brings a limb from its rest direction (unit) with hinge h (unit) to direction d with hinge n
export const limbRest = (dir, hinge) => { const y = norm(copy(V(), dir)), x = V(); mad(x, hinge, y, -dot(hinge, y)); norm(x); const z = cross(V(), x, y), q = qbasis(Q(), x, y, z); return qinv(Q(), q); };
export const limb = (o, restInv, d, n) => { norm(copy(fy, d)); mad(fx, n, fy, -dot(n, fy)); norm(fx); cross(fz, fx, fy); qbasis(qf, fx, fy, fz); return qmul(o, qf, restInv); };
// Two-bone chain from S to T: gives the middle joint K and the hinge direction n. pole: where the middle joint should point; side: +1 or -1 picks the hinge sign.
const dv = V(), pv = V();
export const twoBone = (K, n, S, T, l1, l2, pole, side) => { sub(dv, T, S); let d = len(dv) || 1e-6; const m = (l1 + l2) * .9995, r = Math.abs(l1 - l2) * 1.02 + .01, D = clamp(d, r, m); dv[0] /= d; dv[1] /= d; dv[2] /= d; mad(pv, pole, dv, -dot(pole, dv)); if (len(pv) < 1e-4) { pv[0] = dv[2]; pv[1] = .1; pv[2] = -dv[0]; mad(pv, pv, dv, -dot(pv, dv)); } norm(pv);
  const a = (l1 * l1 - l2 * l2 + D * D) / (2 * D), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)); for (let i = 0; i < 3; i++) K[i] = S[i] + dv[i] * a + pv[i] * h; cross(n, dv, pv); if (side < 0) { n[0] = -n[0]; n[1] = -n[1]; n[2] = -n[2]; } return d - D; };
// smooth noise in time, about -1..1
const h1 = (i, s) => { let x = Math.imul(i * 374761393 + s * 668265263 | 0, 1274126177); x = Math.imul(x ^ x >>> 15, 2246822519); return ((x ^ x >>> 13) >>> 0) / 2147483648 - 1; };
export const noise = (t, s = 0) => { const i = Math.floor(t), f = t - i, u = f * f * f * (f * (f * 6 - 15) + 10); return h1(i, s) * (1 - u) + h1(i + 1, s) * u; }, hash = (i, s = 0) => h1(i, s) * .5 + .5;
export const rng = seed => { let a = (seed * 2654435761) >>> 0 || 1; return () => { a ^= a << 13; a >>>= 0; a ^= a >>> 17; a ^= a << 5; a >>>= 0; return a / 4294967296; }; };
// one step of a damped spring: s = [value, speed]
export const spring = (s, to, w, z, dt) => { const n = Math.max(1, Math.ceil(dt * w / .35)), h = dt / n; for (let i = 0; i < n; i++) { s[1] += (w * w * (to - s[0]) - 2 * z * w * s[1]) * h; s[0] += s[1] * h; } return s[0]; };
export const toward = (a, b, d) => a < b ? Math.min(b, a + d) : Math.max(b, a - d), ease = (rate, dt) => 1 - Math.exp(-rate * dt);

// A machine's bones: rest pose has no rotation; Rw, Pw are the world pose of every bone.
export function skeleton(def) {
  const n = def.bones.length, O = def.bones.map(b => Float64Array.of(b[2], b[3], b[4])), up = def.bones.map(b => b[1]), id = {}, off = O.map((o, i) => up[i] < 0 ? V() : sub(V(), o, O[up[i]])); def.bones.forEach((b, i) => id[b[0]] = i);
  if (id.neck !== undefined && id.forearm_R !== undefined) off[id.neck][1] -= .045;        // the neck stands deeper in the collar than in the drawing: closer to a person's outline
  return { n, O, up, id, off, names: def.bones.map(b => b[0]), box: def.box, sub: def.sub || [] };
}
export function makePose(S) {
  const R = S.O.map(() => Q()), P = S.O.map(o => copy(V(), o)), hide = new Uint8Array(S.n), t = V();
  return { S, R, P, hide,
    root(i, p, q) { copy(P[i], p); qcopy(R[i], q); },
    follow(i) { const u = S.up[i]; qcopy(R[i], R[u]); qrot(t, R[u], S.off[i]); add(P[i], P[u], t); },                 // stiff with its parent
    local(i, q) { const u = S.up[i]; qmul(R[i], R[u], q); qrot(t, R[u], S.off[i]); add(P[i], P[u], t); },
    turn(i, q) { const u = S.up[i]; qcopy(R[i], q); qrot(t, R[u], S.off[i]); add(P[i], P[u], t); },                     // own world rotation, hangs on its parent
    at(i, rest, o) { sub(t, rest, S.O[i]); qrot(o, R[i], t); return add(o, o, P[i]); },                                  // where a point of the rest pose is now
    write(a, k) { for (let i = 0; i < S.n; i++, k += 12) { if (hide[i]) { for (let j = 0; j < 12; j++) a[k + j] = 0; a[k + 3] = P[i][0]; a[k + 7] = P[i][1]; a[k + 11] = P[i][2]; continue; } const q = R[i], x = q[0], y = q[1], z = q[2], w = q[3], xx = 2 * x * x, yy = 2 * y * y, zz = 2 * z * z, xy = 2 * x * y, xz = 2 * x * z, yz = 2 * y * z, wx = 2 * w * x, wy = 2 * w * y, wz = 2 * w * z, o = S.O[i], p = P[i], a0 = 1 - yy - zz, a1 = xy - wz, a2 = xz + wy, b0 = xy + wz, b1 = 1 - xx - zz, b2 = yz - wx, c0 = xz - wy, c1 = yz + wx, c2 = 1 - xx - yy;
      a[k] = a0; a[k + 1] = a1; a[k + 2] = a2; a[k + 3] = p[0] - a0 * o[0] - a1 * o[1] - a2 * o[2]; a[k + 4] = b0; a[k + 5] = b1; a[k + 6] = b2; a[k + 7] = p[1] - b0 * o[0] - b1 * o[1] - b2 * o[2]; a[k + 8] = c0; a[k + 9] = c1; a[k + 10] = c2; a[k + 11] = p[2] - c0 * o[0] - c1 * o[1] - c2 * o[2]; } },
  };
}
