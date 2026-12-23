// Loads in anything that stands: weight flows down through the bonds to the ground. When something is lost the rest takes over its share,
// sags, and lets go where it is asked for too much, so a building comes down bit by bit and for a reason.
// It is a small frame solver (every part may shift and tip, every bond resists), solved by conjugate gradients that carry on
// from the last answer, a few rounds per step. All numbers lie in flat arrays with room to spare: a part that breaks or a board that is
// nailed on changes a few rows, and only what lies near the damage is solved again.
import { V, qirot, clamp } from './math.js';
import { wpos } from './things.js';
const G = 9.81, STIFF = 100;                                                     // a joint at its limit has given 1 cm
const REACH = 4.6, LOCAL = 700;                                                  // in bodies of more than LOCAL parts only what lies within REACH metres (seen from above) of the damage moves; the rest is held where it was
const MOVES = 1, ANCHOR = 0, GONE = 2, HELD = 3, LOOSE = 4;                      // LOOSE: hangs on nothing any more, about to fall
export function createStress(M) {
  const S = new Map(), D = V(), TG = V(), rounds = { big: 14 }; let work = [], waiting = [];   // waiting: packed buildings whose tables are made ahead, one at a time, when nothing else is going on
  const section = p => { const a = p.size[(p.axis + 1) % 3], b = p.size[(p.axis + 2) % 3]; return a * b * Math.max(a, b) / 6 * (p.shape === 'pipe' ? .35 : 1); };
  const weigh = p => (p.mass * (1 + p.wet * p.mat.soak) + (p.load || 0) / G) * G, F64 = n => new Float64Array(n);

  // ---------------------------------------------------------------- the tables of one body
  // Nodes (parts): x shift and tip, x0 the same when it was sound, X place, W weight, den/inv the diagonal, bend what a beam carries, frail how much of that is left.
  // Bonds: I ends, R levers, K stiffness (0: gone), f force, N direction and factors, C strength.
  function table(b, n, m) {
    const c = n + (n >> 3) + 16, e = m + (m >> 3) + 64;
    return { b, n: 0, m: 0, capN: c, capM: e, P: [], B: [], x: F64(c * 6), x0: F64(c * 6), r: F64(c * 6), z: F64(c * 6), d: F64(c * 6), q: F64(c * 6), X: F64(c * 3), W: F64(c * 3), den: F64(c * 2), inv: F64(c * 2), mom: F64(c), bend: F64(c), frail: F64(c), free: new Uint8Array(c), an: new Int32Array(c), nn: 0,
      I: new Int32Array(e * 2), R: new Float32Array(e * 6), K: new Float32Array(e * 2), f: F64(e * 6), N: F64(e * 5), C: F64(e), act: new Int32Array(e), na: 0, pts: [], shown: 0, cuts: [], dead: 0, lost: 0, rebuilt: 0, it: 0, rz: 0, r0: 1, live: false, queued: false, stale: false, raw: false, wait: 0, done: false, age: 0, since: 99 };
  }
  const down = s => qirot(D, s.b.q, { x: 0, y: -1, z: 0 });
  function weight(s, i, p) { const w = weigh(p); s.W[i * 3] = D.x * w; s.W[i * 3 + 1] = D.y * w; s.W[i * 3 + 2] = D.z * w; if (p.tugs) for (const f of p.tugs.values()) { qirot(TG, s.b.q, f); s.W[i * 3] += TG.x; s.W[i * 3 + 1] += TG.y; s.W[i * 3 + 2] += TG.z; } /* MENDER: lines that pull at it */ s.frail[i] = (p.char > 0 ? Math.pow(1 - p.char * .95, 1.6) : 1) * p.left; }
  function node(s, p) { const i = s.n++; p.si = i; s.P[i] = p; s.free[i] = p.anchor ? ANCHOR : MOVES; s.X[i * 3] = p.lp.x; s.X[i * 3 + 1] = p.lp.y; s.X[i * 3 + 2] = p.lp.z; s.bend[i] = p.size[p.axis] > .5 ? p.bend || (p.bend = p.mat.bend * 1e6 * section(p)) : 0; weight(s, i, p); return i; }
  const flip = (s, a) => { s.inv[a] = s.den[a] > 1e-3 ? 1 / s.den[a] : 0; };
  function bond(s, q) {
    const e = s.m++, i = q.a.si, j = q.b.si, k = Math.max(q.S, 200) * STIFF, l = clamp(Math.sqrt(q.area) * .5, .03, .25), R = s.R, o = e * 6, u = e * 5, A = s.X; q.e = e; s.B[e] = q; s.I[e * 2] = i; s.I[e * 2 + 1] = j;
    R[o] = q.p.x - A[i * 3]; R[o + 1] = q.p.y - A[i * 3 + 1]; R[o + 2] = q.p.z - A[i * 3 + 2]; R[o + 3] = q.p.x - A[j * 3]; R[o + 4] = q.p.y - A[j * 3 + 1]; R[o + 5] = q.p.z - A[j * 3 + 2]; s.K[e * 2] = k; s.K[e * 2 + 1] = k * l * l; s.C[e] = q.S;
    s.N[u] = q.n.x; s.N[u + 1] = q.n.y; s.N[u + 2] = q.n.z; s.N[u + 3] = .5 / l; s.N[u + 4] = q.type === 'rest' ? 1 / 12 : 1; diag(s, e, 1);
  }
  function diag(s, e, sign) { const { den, R, K, I } = s, k = K[e * 2] * sign, ll = K[e * 2 + 1] * sign, i = I[e * 2], j = I[e * 2 + 1], o = e * 6; den[i * 2] += k; den[j * 2] += k; den[i * 2 + 1] += ll + k * (R[o] * R[o] + R[o + 1] * R[o + 1] + R[o + 2] * R[o + 2]); den[j * 2 + 1] += ll + k * (R[o + 3] * R[o + 3] + R[o + 4] * R[o + 4] + R[o + 5] * R[o + 5]); flip(s, i * 2); flip(s, i * 2 + 1); flip(s, j * 2); flip(s, j * 2 + 1); }
  const has = (s, q) => q.e < s.m && s.B[q.e] === q && s.K[q.e * 2] !== 0;
  function kill(s, q) { if (!has(s, q)) return; const e = q.e, i = s.I[e * 2] * 3; diag(s, e, -1); s.K[e * 2] = s.K[e * 2 + 1] = 0; for (let c = 0; c < 6; c++) s.f[e * 6 + c] = 0; s.dead++; mark(s, s.X[i] + s.R[e * 6], s.X[i + 2] + s.R[e * 6 + 2]); }
  // Where something happened. Points nearer than a metre and a half to one another count as one.
  function mark(s, x, z) { const L = s.pts; if (L.length > 160) return; for (let k = 0; k < L.length; k += 2) if ((L[k] - x) ** 2 + (L[k + 1] - z) ** 2 < 2.2) return; L.push(x, z); }
  function build(b, old) {
    const Q = []; for (const p of b.parts) for (const q of p.bonds) if (q.a === p && q.b.body === b && !q.broken) Q.push(q); const n = b.parts.length, s = table(b, n, Q.length); down(s);
    for (const p of b.parts) { const k = p.si, i = s.n, known = old && k < old.n && old.P[k] === p; if (known) for (let c = 0; c < 6; c++) { s.x[i * 6 + c] = old.x[k * 6 + c]; s.x0[i * 6 + c] = old.x0[k * 6 + c]; } if (known && old.free[k] === HELD) { node(s, p); s.free[i] = HELD; } else node(s, p); }
    for (const q of Q) bond(s, q); if (old) { s.pts = old.pts; s.shown = old.shown; s.rebuilt = old.rebuilt + 1; s.live = old.live; s.it = old.it; } frame(s); residual(s); return s;
  }
  // Bring the tables up to date. False when there is no room left or a third is dead wood: then build again.
  function refresh(s, more) {                                                  // more: the caller goes on changing things and does the last two sums himself
    const { b, P, free } = s; down(s); for (const q of s.cuts) kill(s, q); s.cuts.length = 0;
    for (let i = 0; i < s.n; i++) { if (free[i] === GONE) continue; const p = P[i]; if (p.gone || p.body !== b) { for (const q of p.bonds) kill(s, q); mark(s, s.X[i * 3], s.X[i * 3 + 2]); free[i] = GONE; s.lost++; s.W[i * 3] = s.W[i * 3 + 1] = s.W[i * 3 + 2] = 0; for (let c = 0; c < 6; c++) s.x[i * 6 + c] = 0; } else { if (!more) weight(s, i, p); if (p.anchor) free[i] = ANCHOR; else if (free[i] === ANCHOR) free[i] = MOVES; } }
    const from = s.n; for (const p of b.parts) if (!(p.si < s.n && P[p.si] === p)) { if (s.n >= s.capN) return false; node(s, p); s.r[(s.n - 1) * 6] = s.z[(s.n - 1) * 6] = 0; }
    for (let i = from; i < s.n; i++) { let first = true; mark(s, s.X[i * 3], s.X[i * 3 + 2]); for (const q of P[i].bonds) { if (q.broken || q.a.body !== b || q.b.body !== b) continue; if (has(s, q)) { if (s.I[q.e * 2] === q.a.si && s.I[q.e * 2 + 1] === q.b.si) continue; kill(s, q); } if (s.m >= s.capM) return false; bond(s, q); const j = q.a.si === i ? q.b.si : q.a.si; if (first && j < from) { first = false; for (let c = 0; c < 6; c++) s.x0[i * 6 + c] = s.x[i * 6 + c] = s.x[j * 6 + c]; } } }
    if (s.dead * 3 > s.m || s.lost * 3 > s.n) return false; if (!more) { frame(s); residual(s); s.raw = false; } return true;
  }
  // Which parts may move (an) and which bonds are worked out (act).
  function frame(s) {
    const { n, m, free, pts, I, K, X, an, act } = s, all = n < LOCAL || !pts.length, from = all ? 0 : s.shown, rr = REACH * REACH; let nn = 0, na = 0;
    for (let i = 0; i < n; i++) { const g = free[i]; if (g !== MOVES && g !== HELD) continue; let near = all || g === MOVES && from > 0; if (!near) { const x = X[i * 3], z = X[i * 3 + 2]; for (let k = from; k < pts.length && !near; k += 2) { const u = x - pts[k], w = z - pts[k + 1]; near = u * u + w * w < rr; } } if (near) { free[i] = MOVES; an[nn++] = i; } else free[i] = HELD; }
    for (let e = 0; e < m; e++) if (K[e * 2] !== 0 && (free[I[e * 2]] === MOVES || free[I[e * 2 + 1]] === MOVES)) act[na++] = e; s.nn = nn; s.na = na; s.shown = all ? 0 : pts.length;
  }

  // Everything that no longer hangs together with the ground, as lists of parts. Brings the tables up to date on the way.
  function islands(b) {
    let s = S.get(b) || (b.rest ? wake(b) : calibrate(b)); if (!refresh(s, true)) { s = build(b, s); S.set(b, s); } s.since = 0; s.stale = false; s.done = false; s.age = 0; queue(s);
    const { n, m, K, I, free, P } = s, up = s.up ||= new Int32Array(s.capN + 1), root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }; for (let i = 0; i <= n; i++) up[i] = i; for (let i = 0; i < n; i++) if (free[i] === ANCHOR) up[i] = n;
    for (let e = 0; e < m; e++) if (K[e * 2] !== 0) { const i = root(I[e * 2]), j = root(I[e * 2 + 1]); if (i !== j) if (i > j) up[j] = i; else up[i] = j; }
    let out = null; for (let i = 0; i < n; i++) { if (free[i] === GONE) continue; const r = root(i); if (r === n) { if (free[i] === LOOSE) free[i] = MOVES; continue; } free[i] = LOOSE; const c = (out ||= new Map()).get(r); if (c) c.push(P[i]); else out.set(r, [P[i]]); }
    s.raw = true; return out ? [...out.values()] : [];
  }

  // ---------------------------------------------------------------- the sums
  // out = K x: what the bonds push back with when the parts are displaced by x
  function apply(s, x, out) {
    S.work = (S.work || 0) + s.na; const { I, R, K, f, free, act, na, n } = s; out.fill(0, 0, n * 6); for (let a = 0; a < na; a++) {
      const e = act[a], i = I[e * 2] * 6, j = I[e * 2 + 1] * 6, o = e * 6, ax = R[o], ay = R[o + 1], az = R[o + 2], bx = R[o + 3], by = R[o + 4], bz = R[o + 5], k = K[e * 2], t = K[e * 2 + 1];
      const wx = x[i + 3], wy = x[i + 4], wz = x[i + 5], vx = x[j + 3], vy = x[j + 4], vz = x[j + 5];
      const fx = k * (x[j] + vy * bz - vz * by - x[i] - wy * az + wz * ay), fy = k * (x[j + 1] + vz * bx - vx * bz - x[i + 1] - wz * ax + wx * az), fz = k * (x[j + 2] + vx * by - vy * bx - x[i + 2] - wx * ay + wy * ax), tx = t * (vx - wx), ty = t * (vy - wy), tz = t * (vz - wz);
      f[o] = fx; f[o + 1] = fy; f[o + 2] = fz; f[o + 3] = tx; f[o + 4] = ty; f[o + 5] = tz;
      out[i] -= fx; out[i + 1] -= fy; out[i + 2] -= fz; out[i + 3] -= tx + ay * fz - az * fy; out[i + 4] -= ty + az * fx - ax * fz; out[i + 5] -= tz + ax * fy - ay * fx;
      out[j] += fx; out[j + 1] += fy; out[j + 2] += fz; out[j + 3] += tx + by * fz - bz * fy; out[j + 4] += ty + bz * fx - bx * fz; out[j + 5] += tz + bx * fy - by * fx;
    }
    for (let i = 0; i < n; i++) if (free[i] !== MOVES) for (let c = 0; c < 6; c++) out[i * 6 + c] = 0;
  }
  // The same without writing down what each bond bears (that is asked for only when the loads are judged): the inner loop of everything here. Bonds between two parts that are held do not occur in act; what is held or gone does not answer.
  function answer(s, x, out) {
    S.work = (S.work || 0) + s.na; const { I, R, K, act, na, an, nn } = s; for (let t = 0; t < nn; t++) { const a = an[t] * 6; out[a] = out[a + 1] = out[a + 2] = out[a + 3] = out[a + 4] = out[a + 5] = 0; }
    for (let a = 0; a < na; a++) {
      const e = act[a], g = e * 2, i = I[g] * 6, j = I[g + 1] * 6, o = e * 6, ax = R[o], ay = R[o + 1], az = R[o + 2], bx = R[o + 3], by = R[o + 4], bz = R[o + 5], k = K[g], t = K[g + 1];
      const wx = x[i + 3], wy = x[i + 4], wz = x[i + 5], vx = x[j + 3], vy = x[j + 4], vz = x[j + 5];
      const fx = k * (x[j] + vy * bz - vz * by - x[i] - wy * az + wz * ay), fy = k * (x[j + 1] + vz * bx - vx * bz - x[i + 1] - wz * ax + wx * az), fz = k * (x[j + 2] + vx * by - vy * bx - x[i + 2] - wx * ay + wy * ax), tx = t * (vx - wx), ty = t * (vy - wy), tz = t * (vz - wz);
      out[i] -= fx; out[i + 1] -= fy; out[i + 2] -= fz; out[i + 3] -= tx + ay * fz - az * fy; out[i + 4] -= ty + az * fx - ax * fz; out[i + 5] -= tz + ax * fy - ay * fx;
      out[j] += fx; out[j + 1] += fy; out[j + 2] += fz; out[j + 3] += tx + by * fz - bz * fy; out[j + 4] += ty + bz * fx - bx * fz; out[j + 5] += tz + bx * fy - by * fx;
    }
  }
  function residual(s) { const { x, r, z, d, q, W, inv, an, nn } = s; answer(s, x, q); let rz = 0, r0 = 0; r.fill(0); z.fill(0); d.fill(0); for (let t = 0; t < nn; t++) { const i = an[t], a = i * 6; for (let c = 0; c < 6; c++) { const w = c < 3 ? W[i * 3 + c] : 0; r[a + c] = w - q[a + c]; r0 += w * w * inv[i * 2]; z[a + c] = r[a + c] * inv[i * 2 + (c > 2 ? 1 : 0)]; d[a + c] = z[a + c]; rz += r[a + c] * z[a + c]; } } s.rz = rz; s.r0 = r0 || 1; s.it = 0; }
  function iterate(s, k, until = 0) {                                             // until: stop at this time, but not before one round (small bodies: three)
    const { x, r, z, d, q, inv, an, nn } = s, least = nn > 1500 ? 0 : 2; for (let it = 0; it < k; it++) {
      if (until && it > least && performance.now() > until) return; if (s.rz < s.r0 * 4e-7) { s.done = true; return; } answer(s, d, q); let dq = 0; for (let t = 0; t < nn; t++) { const a = an[t] * 6; dq += d[a] * q[a] + d[a + 1] * q[a + 1] + d[a + 2] * q[a + 2] + d[a + 3] * q[a + 3] + d[a + 4] * q[a + 4] + d[a + 5] * q[a + 5]; } if (!(dq > 1e-12)) { s.done = true; return; }
      const al = s.rz / dq; let rz = 0; for (let t = 0; t < nn; t++) { const i = an[t], a = i * 6, u = inv[i * 2], v = inv[i * 2 + 1]; for (let c = 0; c < 6; c++) { const o = a + c; x[o] += al * d[o]; const w = r[o] -= al * q[o], y = z[o] = w * (c > 2 ? v : u); rz += w * y; } } const b = rz / s.rz; s.rz = rz; for (let t = 0; t < nn; t++) { const a = an[t] * 6; for (let c = 0; c < 6; c++) d[a + c] = z[a + c] + b * d[a + c]; } s.it++;
    } s.done = s.rz < s.r0 * 4e-7;
  }
  // How hard is each bond and each beam pressed?
  function press(f, N, e) {
    const o = e * 6, u = e * 5, fx = f[o], fy = f[o + 1], fz = f[o + 2], nx = N[u], ny = N[u + 1], nz = N[u + 2], a = fx * nx + fy * ny + fz * nz, sx = fx - a * nx, sy = fy - a * ny, sz = fz - a * nz, k = N[u + 4];
    return (a > 0 ? a : -a * .1 * k) + Math.sqrt(sx * sx + sy * sy + sz * sz) * k * .8 + Math.sqrt(f[o + 3] * f[o + 3] + f[o + 4] * f[o + 4] + f[o + 5] * f[o + 5]) * N[u + 3];
  }
  function moments(s) { const { I, R, f, act, na, mom } = s; mom.fill(0); for (let t = 0; t < na; t++) { const e = act[t], o = e * 6, F = Math.sqrt(f[o] * f[o] + f[o + 1] * f[o + 1] + f[o + 2] * f[o + 2]) * .3; mom[I[e * 2]] += F * Math.sqrt(R[o] * R[o] + R[o + 1] * R[o + 1] + R[o + 2] * R[o + 2]); mom[I[e * 2 + 1]] += F * Math.sqrt(R[o + 3] * R[o + 3] + R[o + 4] * R[o + 4] + R[o + 5] * R[o + 5]); } return mom; }

  // ---------------------------------------------------------------- when it is looked at
  // First look at a sound structure: every joint and beam bears at least 1.8 times what it already carries, so nothing falls that was not hurt.
  // What the player built himself has its real joints and hardly anything to spare: it stands, but load it or shoot at it and it goes.
  function calibrate(b) {
    const s = build(b, null), k = b.parts[0].thing?.made ? 1.15 : 1.8; iterate(s, 900); apply(s, s.x, s.q); for (let e = 0; e < s.m; e++) { const q = s.B[e], u = press(s.f, s.N, e) / s.C[e]; if (u * k > 1 && !q.firm) { q.S *= u * k; q.hp = Math.max(q.hp, q.S * .014); s.C[e] = q.S; } }
    const m = moments(s); for (let i = 0; i < s.n; i++) { const p = s.P[i]; p.bend = Math.max(p.mat.bend * 1e6 * section(p), m[i] * k); if (s.bend[i]) s.bend[i] = p.bend; } s.x0.set(s.x); S.set(b, s); return s;
  }
  // A packed building brings its answer with it.
  function adopt(t, rest) { t.parts.forEach((p, i) => { p.ri = i; const b = p.body; if (b.fixed && b.parts.length > 1 && !b.rest) { b.rest = rest; waiting.push(b); } }); }
  function wake(b) { const s = build(b, null), r = b.rest; for (let i = 0; i < s.n; i++) { const k = s.P[i].ri; if (k !== undefined) for (let c = 0; c < 6; c++) s.x[i * 6 + c] = s.x0[i * 6 + c] = r[k * 6 + c]; } residual(s); S.set(b, s); return s; }
  const queue = s => { s.live = true; if (!s.queued) { s.queued = true; work.push(s); } };
  // Something about body b changed. at: where, in the body's own metres; add: a bond that is new between parts it already had.
  function touch(b, at, add) { if (!b.fixed || b.parts.length < 2) return; let s = S.get(b); if (!s) s = b.rest ? wake(b) : calibrate(b); if (at) mark(s, at.x, at.z); if (add && !has(s, add) && s.P[add.a.si] === add.a && s.P[add.b.si] === add.b && s.m < s.capM) bond(s, add); if (!s.live) s.since = 99; s.stale = true; s.age = 0; queue(s); }
  const cut = q => { const s = q.a.body && S.get(q.a.body) || q.b.body && S.get(q.b.body); if (s && has(s, q)) s.cuts.push(q); };
  const forget = b => { const s = S.get(b); if (s) { S.delete(b); if (s.queued) work = work.filter(w => w !== s); } };
  // ---------------------------------------------------------------- warnings
  // What carries more than four fifths of what it can is heard before it goes: the most loaded first, and the oftener the nearer it is to breaking.
  // A burning beam is followed between two looks at the loads, as the fire eats it. A load that only stays where it is falls silent by and by.
  const LOUD = .8, warn = [], strained = new Map(); let hush = 0;                 // strained: part -> {k: load 0..1 (joint), m: moment, c: what the whole beam bears, at: when that was found out, t: not before}
  const sounds = p => !/^(stone|glass|dirt|water|body)$/.test(p.mat.sound || '');
  const keep = (k, p, m, c) => { let i = warn.length; if (i > 5 && k <= warn[5][0] || p.gone || !sounds(p)) return; if (i > 5) i = 5; while (i > 0 && warn[i - 1][0] < k) { warn[i] = warn[i - 1]; i--; } warn[i] = [k, p, m, c]; };      // the six most loaded, in order
  function note(l) { for (const [k, p, m, c] of l) { const g = strained.get(p); if (g) { if (g.at === M.clock && share(p, g) > k) continue; g.k = k; g.m = m; g.c = c; g.at = M.clock; } else if (strained.size < 40) strained.set(p, { k, m, c, at: M.clock, t: 0 }); } l.length = 0; }
  const share = (p, g) => g.c ? g.m / (g.c * Math.max(1e-6, (p.char > 0 ? Math.pow(1 - p.char * .95, 1.6) : 1) * p.left * clamp(p.hp / p.hp0, .25, 1))) : g.k;
  function voice() {
    if (!strained.size || M.clock < hush && hush - M.clock < 1) return; let best = null, who = null, top = LOUD; for (const [p, g] of strained) { const old = M.clock - g.at; if (p.gone || !p.body?.fixed || old > (p.fire > 0 ? 60 : 15)) { strained.delete(p); continue; } if (M.clock < g.t) continue; const k = share(p, g); if (k > top) { top = k; best = g; who = p; } }
    if (!best) { hush = M.clock + .1; return; } const k = Math.min(1, (top - LOUD) / (1 - LOUD)), rest = who.fire > 0 ? 0 : M.clock - best.at; best.t = M.clock + (3.2 - 2.75 * k) * (.75 + Math.random() * .5) * (1 + rest / 4); hush = M.clock + .5 - .22 * k; M.stats.creaks = (M.stats.creaks || 0) + 1; if (top > 1 && best.c && !(who.body.loadAt > M.clock)) { who.body.loadAt = M.clock + .5; touch(who.body, who.lp); } M.ctx.audio?.creak?.(Math.min(1, top), wpos(who, V()), who.mat.id);
  }
  let cap = 1.8;                                                                 // ms for one big building at a time; less when the machine is behind (index.js, govern), and then its table is renewed four times a second only
  function step(s) {                                                             // returns the table to go on with, or null when it has come to rest
    if (s.b.gone) return null; s.since++; if (s.stale && s.since > (s.n > 1200 ? cap < 1.5 ? 15 : 4 : s.n > 400 ? 2 : 0)) { if (!refresh(s)) { s = build(s.b, s); S.set(s.b, s); } s.since = 0; s.stale = false; s.done = false; }
    if (s.raw) { if (s.n > 1200 && s.since < 4 && s.wait++ < 9) return s; for (let i = 0; i < s.n; i++) if (s.free[i] !== GONE) weight(s, i, s.P[i]); frame(s); residual(s); s.raw = false; s.wait = 0; s.done = false; }   // a big building that is still being hit is solved when the blows pause, at the latest after nine steps
    if (s.n < 2 || !s.na) return null;
    const big = s.na > 1600; s.age++; const beams = big && s.half && !s.done, judge = !big || s.age % 5 === 0; s.half = false;     // a big one is judged in two helpings: first the joints, a step later the beams (with the same forces)
    if (!big || !judge && !beams) iterate(s, big ? rounds.big : 40, performance.now() + cap); if (!judge && !beams && !s.done) return s;
    if (!beams) apply(s, s.x, s.q); const lax = (s.done ? 1 : s.it > 40 ? 1.25 : 1.7) * (M.ctx?.rules?.built ?? 1) / (M.ctx?.rules?.gravity ?? 1), /* BODY: how strong things are built this evening, and what they weigh */ over = [], { B, C, act, na, f, N, P, an, nn, bend, frail } = s;
    if (!beams) { warn.length = 0; for (let t = 0; t < na; t++) { const e = act[t], u = press(f, N, e) / C[e]; if (u > lax * LOUD) keep(u / lax, B[e].a, 0, 0); if (u > lax) over.push([u, B[e], null]); } }
    if (big && !beams && !s.done) s.half = true; else { const m = moments(s); for (let t = 0; t < nn; t++) { const i = an[t], c = bend[i] * frail[i] * lax * 1.3; if (!(c > 0) || m[i] < c * .04) continue; const p = P[i]; if (m[i] < c * .25 && !(p.fire > 0)) continue; const h = c * clamp(p.hp / p.hp0, .25, 1); if (m[i] > h * (p.fire > 0 ? .1 : LOUD)) keep(m[i] / h, p, m[i], bend[i] * 1.3); if (m[i] > h) over.push([m[i] / h * lax, null, p]); } }
    if (warn.length) note(warn);
    if (over.length) { over.sort((a, b) => b[0] - a[0]); let k = 0; for (const [, q, p] of over) { if (k >= 6 + (over.length >> 5)) break; k++; if (q) { if (!q.broken) M.things.breakBond(q, k < 4); } else if (!p.gone && p.body) { M.stats.overload = (M.stats.overload || 0) + 1; M.things.breakPart(p, 1.05, null, { speed: .3 }); } } s.age = 0; return s; }
    if (s.done || s.age > 160) { sag(s); s.pts.length = 0; s.shown = 0; return null; } if (s.age % 6 === 0) sag(s); return s;
  }
  // What bent stays bent, a little more than real so that you see it coming.
  function sag(s) { if (!M.render) return; for (let t = 0; t < s.nn; t++) { const i = s.an[t], o = i * 6, p = s.P[i], x = (s.x[o] - s.x0[o]) * 2.5, y = (s.x[o + 1] - s.x0[o + 1]) * 2.5, z = (s.x[o + 2] - s.x0[o + 2]) * 2.5; if (Math.abs(x) + Math.abs(y) + Math.abs(z) > .006) { const g = p.sag ||= V(); if (Math.abs(g.x - x) + Math.abs(g.y - y) + Math.abs(g.z - z) > .004) { g.x = clamp(x, -.25, .25); g.y = clamp(y, -.35, .25); g.z = clamp(z, -.25, .25); M.render.changed(p); } } } }
  const rouse = b => { if (b.gone || !b.fixed || !b.rest || S.has(b)) return false; wake(b); M.things.near(b.c, .01, () => { }); /* and its grid */ return true; };
  // The inner loops run slowly the first few times (the browser has yet to compile them): that shall not happen when the first wall is hit.
  function warmUp() { let big = null; for (const s of S.values()) if (s.na < 6000 && !s.live && (!big || s.na > big.na)) big = s; if (!big) return; for (let i = 0, n = Math.min(60, 60000 / (big.na + 1)); i < n; i++) { apply(big, big.x, big.q); answer(big, big.x, big.q); moments(big); } for (let e = 0, u = 0; e < 20000; e++) u += press(big.f, big.N, e % Math.max(1, big.m)); }
  // Before play begins: all of them, in slices of so many milliseconds. -> promise of how many
  async function drain(ms = 12, report) { const all = waiting.length || 1; let n = 0, t = performance.now(); M.phys.world.step(M.phys.queue);      /* the first step sorts everything there is: a quarter of a second for a whole farm */ while (waiting.length) { if (rouse(waiting.pop())) n++; if (performance.now() - t > ms) { report?.(1 - waiting.length / all); await new Promise(r => setTimeout(r, 0)); t = performance.now(); } } warmUp(); return n; }
  // A few rounds for whatever is still settling. ms: how long this may take.
  function update(ms = 2.5) { cap = Math.min(1.8, ms); voice();
    if (!work.length) { if (waiting.length && !(M.stats.awake > 12)) { const t = performance.now(); while (waiting.length && !rouse(waiting.pop()) && performance.now() - t < 1); } return; }
    const t = performance.now(); let n = work.length; while (n-- > 0 && performance.now() - t < ms) { const s = work.shift(); s.queued = false; const w = step(s); if (w) queue(w); else { const c = S.get(s.b) || s; if (!c.queued) c.live = false; } }
  }
  return { bench(s, k) { residual(s); s.r0 = 1e-30; iterate(s, k); }, touch, cut, islands, forget, update, drain, calibrate, adopt, get waiting() { return waiting.length; }, get busy() { return work.length; }, rounds, S };
}
