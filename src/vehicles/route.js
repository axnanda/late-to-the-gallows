// A driver who follows a line: looks ahead, slows for bends and for whoever is in front, backs out when stuck.
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), G = 9.81, hyp = Math.hypot;
export function createRoute(S, path, speed = 9, o = {}) {
  const P = path.map(p => Array.isArray(p) ? { x: p[0], z: p[p.length - 1] } : { x: p.x, z: p.z }), K = S.K, L0 = K.axleZ[1] - K.axleZ[0], a = {}, b = {}; let i = 0, best = 1e9; const ox = () => S.p.x - (S.X.x * S.com.x + S.Y.x * S.com.y + S.Z.x * S.com.z), oz = () => S.p.z - (S.X.z * S.com.x + S.Y.z * S.com.y + S.Z.z * S.com.z);
  P.forEach((p, k) => { const d = hyp(p.x - ox(), p.z - oz()); if (d < best) { best = d; i = k; } }); const r = { P, i, speed, end: o.end || 'stop', stuck: 0, back: 0, over: false }, seg = i => hyp(P[i + 1].x - P[i].x, P[i + 1].z - P[i].z) || 1e-3; let I0 = 0;
  // the line at every 2 m, and how sharply it bends there (measured over 14 m, so a corner in the drawing is a bend on the road)
  const at = [0]; for (let k = 0; k < P.length - 1; k++) at.push(at[k] + seg(k)); const n2 = Math.max(2, Math.ceil(at[at.length - 1] / 2) + 1), qx = new Float32Array(n2), qz = new Float32Array(n2), bend = new Float32Array(n2); for (let j = 0, k = 0; j < n2; j++) { const d = Math.min(at[at.length - 1], j * 2); while (k < P.length - 2 && at[k + 1] < d) k++; const f = clamp((d - at[k]) / seg(k)); qx[j] = lerp(P[k].x, P[k + 1].x, f); qz[j] = lerp(P[k].z, P[k + 1].z, f); }
  for (let j = 0; j < n2; j++) { const u = Math.max(0, j - 4), w = Math.min(n2 - 1, j + 4), A = Math.atan2(qx[j] - qx[u], qz[j] - qz[u]), B = Math.atan2(qx[w] - qx[j], qz[w] - qz[j]); bend[j] = u < j && w > j ? Math.abs(wrap(B - A)) / ((w - u)) : 0; }
  // others: [{x, z, speed, soft}] things on the road to keep clear of; soft: people, behind whom one brakes to a crawl
  r.steer = (dt, others) => {
    if (r.over) return; const I = S.in, X = S.X, Z = S.Z, px = ox(), pz = oz(), sp = Math.max(0, S.speed); while (r.i < P.length - 2) { const p = P[r.i], n = P[r.i + 1], L = seg(r.i); if (((px - p.x) * (n.x - p.x) + (pz - p.z) * (n.z - p.z)) / (L * L) > 1) r.i++; else break; }
    const p = P[r.i], n = P[Math.min(P.length - 1, r.i + 1)], L = hyp(n.x - p.x, n.z - p.z) || 1e-3, t = clamp(((px - p.x) * (n.x - p.x) + (pz - p.z) * (n.z - p.z)) / (L * L)), point = (d, q) => { let k = r.i, u = t * L + d; while (k < P.length - 1 && u > seg(k)) { u -= seg(k); k++; } if (k >= P.length - 1) { q.x = P[P.length - 1].x; q.z = P[P.length - 1].z; return q; } const f = u / seg(k); q.x = lerp(P[k].x, P[k + 1].x, f); q.z = lerp(P[k].z, P[k + 1].z, f); return q; };
    const loc = q => { const dx = q.x - px, dz = q.z - pz, h = hyp(Z.x, Z.z) || 1; return [dx * Z.z / h - dz * Z.x / h, dx * Z.x / h + dz * Z.z / h]; };
    point(K.type === 'tractor' ? 3 + sp * .6 : 3.6 + sp * .62, a); const [lx, lz] = loc(a), ang = Math.atan2(-lx, -lz), d = hyp(lx, lz); I0 = Math.atan(2 * L0 * Math.sin(ang) / Math.max(d, 2)); const mu = S.mu || .6; S.want = I0 * (1 + sp * sp * .0022);
    // speed the road ahead allows: bends at several distances, and the braking they need on this slope
    let want = r.speed; { const d0 = at[r.i] + t * L, dec = Math.max(.7, mu * G * .42 - Math.max(0, S.Z.y) * G);          // Z.y > 0: nose down
      for (let j = Math.max(0, Math.floor(d0 / 2) - 1), e = Math.min(n2 - 1, j + 3 + Math.ceil(sp * sp / (4 * dec) + 4)); j <= e; j++) { const v = Math.sqrt(G * mu * .55 / Math.max(bend[j], .002)); want = Math.min(want, Math.sqrt(v * v + 2 * dec * Math.max(0, j * 2 - d0 - 2))); } }
    let left = (1 - t) * L; for (let k = r.i + 1; k < P.length - 1; k++) left += seg(k); if (r.end === 'stop') want = Math.min(want, Math.sqrt(Math.max(0, left - 1.5) * 2 * 1.6)); if (Math.abs(ang) > 1) want = Math.min(want, 2.5);
    for (const q of others || []) { const [ax, bz] = loc(q), az = -bz; if (az > 0 && az < 7 + sp * 1.5 && Math.abs(ax) < (q.soft ? 1.5 : 2.4)) want = q.soft ? Math.min(want, 1 + Math.max(0, az - 5.5) * .7) : Math.min(want, Math.max(0, az - 7.5) * .8 + Math.max(0, q.speed || 0) * .9); }
    const e = want - sp; I.analog = true; I.hand = 0; I.brake = e < -.6 ? clamp((-e - .3) * .22) : 0; I.throttle = e > 0 ? clamp(e * .35 + .14) * clamp(1.15 - (S.spin || 0) * 1.1 - Math.abs(S.sideR || 0) * .12, .12, 1) : 0; if (r.back > 0) { r.back -= dt; I.throttle = -.6; I.brake = 0; S.want *= -1; } else if (want > .4 && sp < .35) { r.stuck += dt; if (r.stuck > 2.6) { r.stuck = 0; r.back = 2; } } else r.stuck = 0;
    if (r.end === 'stop' && (left < 2.4 || left < 16 && (want < .3 || r.stuck > 1)) && sp < .8 || r.end !== 'stop' && left < 6) r.finish();
  };
  r.finish = () => { r.over = true; S.want = null; const I = S.in; I.throttle = I.steer = 0; I.brake = 1; I.hand = 1; I.analog = false; o.done?.(); };
  return r;
}
