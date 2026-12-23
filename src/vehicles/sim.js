// All vehicles together at 120 Hz: wheels, shells, hitches, ropes, crashes. Pure logic; runs in node.
//   const sim = createSim(world, emit); const S = sim.add(K); sim.put(S, x, z, yaw); sim.advance(dt) -> every S has .at (pose to draw, between two steps)
import { H, G, createState, setPose, pilot, forces, integrate, impulse, velAt, toWorld, invMass, weigh, move, felt, frame, force } from './dyn.js';
import { createShell, touchGround, touchSolids, touchPair } from './body.js';
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, hyp = Math.hypot, abs = Math.abs, min = Math.min, max = Math.max, v3 = () => ({ x: 0, y: 0, z: 0 });
export { weigh, toWorld, velAt, impulse, invMass, H, G };

export function createSim(W, emit = () => {}) {
  const cars = [], ropes = [], sim = { cars, ropes, W, t: 0, left: 0, phys: null, onStep: null }, a = v3(), b = v3(), c = v3(), d = v3();
  sim.add = (K, view = null) => { const S = createState(K); S.sh = createShell(K); S.view = view; S.in = { throttle: 0, brake: 0, steer: 0, hand: 1, analog: false, horn: 0, wipers: 0, washer: 0, window: 0, low: 0, lock: 0 }; S.at = { p: v3(), q: { x: 0, y: 0, z: 0, w: 1 } }; S.was = { p: v3(), q: { x: 0, y: 0, z: 0, w: 1 } }; S.asleep = false; S.still = 0; S.run = false; S.crash = { on: false, E: 0, F: 0, t: 0, gm: 0, gf: 0, dvx: 0, dvy: 0, dvz: 0, v: 0, cool: 0, zone: '', dents: [] }; S.scrape = { k: 0, x: 0, y: 0, z: 0, kind: 'ground' }; cars.push(S); return S; };
  sim.remove = S => { const i = cars.indexOf(S); if (i >= 0) cars.splice(i, 1); sim.unhitch(S); for (const o of cars) if (o.tow === S) sim.unhitch(o); for (const r of [...ropes]) if (r.a.S === S || r.b.S === S) r.cut(); };
  const keep = S => { const t = S.was; t.p.x = S.p.x; t.p.y = S.p.y; t.p.z = S.p.z; t.q.x = S.q.x; t.q.y = S.q.y; t.q.z = S.q.z; t.q.w = S.q.w; };
  const calm = S => { if (hyp(S.v.x, S.v.y, S.v.z) > 2e-3 || hyp(S.w.x, S.w.y, S.w.z) > 2e-3) return false; for (const k of S.wheels) if (abs(k.cv) > 2e-3) return false; return true; };
  // Set it down as it lies, at rest on its wheels. Runs a second or two of physics on the spot, brakes on.
  sim.put = (S, x, z, yaw = 0, y) => {
    const K = S.K, s = Math.sin(yaw), k = Math.cos(yaw), zf = K.axleZ[0], zr = K.axleZ[1] ?? zf + 1.2, t = K.track, g = (lx, lz) => W.ground(x + lx * k + lz * s, z - lx * s + lz * k), hf = (g(-t, zf) + g(t, zf)) / 2, hb = (g(-t, zr) + g(t, zr)) / 2, hl = (g(-t, zf) + g(-t, zr)) / 2, hr = (g(t, zf) + g(t, zr)) / 2, pitch = K.trailer ? 0 : Math.atan2(hf - hb, zr - zf), roll = Math.atan2(hr - hl, 2 * t);
    setPose(S, x, y ?? hb + (hf - hb) * (zr / (zr - zf)), z, yaw, pitch, roll); const I = S.in; I.throttle = I.brake = I.steer = 0; I.hand = 1; S.on = false; S.asleep = false; S.still = 0; S.free = false; S.air = 0; S.crash.on = false; S.crash.cool = .5; W.near(S, K.box.z1 - K.box.z0); S.nearT = 9; const quiet = S.quiet; S.quiet = true; if (y === undefined) for (let i = 0; i < 150; i++) { pilot(S, I, H); forces(S, W, H); touchGround(S, S.sh, W, H, struck); integrate(S, H); const f = 1 - H * 6; S.v.x *= f; S.v.z *= f; S.w.y *= f; /* SPEED: it lies still: enough */ if (i > 40 && i % 5 === 0 && calm(S)) break; } S.quiet = quiet; S.nearT = 0; keep(S); show(S, 1); return S; };
  // ---------------------------------------------------------------- hits
  function struck(S, r, h) {
    if (S.quiet) return; const C = S.crash, M = S.m; if (r.vt > .6 && r.F > M * .4) { const q = S.scrape; q.k = max(q.k, clamp(r.vt / 7) * clamp(r.F / (M * 4))); q.x = r.x; q.y = r.y; q.z = r.z; q.kind = r.kind; }
    C.F += r.F; const am = r.F / M / G; C.ax += r.nx * r.F / M; C.ay += r.ny * r.F / M; C.az += r.nz * r.F / M; if (-r.vn > .02) C.E += r.F * -r.vn * h * (r.plastic || r.kind === 'ground' ? 1 : .3);
    if (!C.on) { if (-r.vn < (r.kind === 'ground' ? 1.6 : 1.1) || C.cool > 0 && -r.vn < 4) return; Object.assign(C, { on: true, t: 0, idle: 0, E: 0, gm: 0, gf: 0, dvx: 0, dvy: 0, dvz: 0, ax: 0, ay: 0, az: 0, v: -r.vn, zone: r.zone, kind: r.kind, x: r.x, y: r.y, z: r.z, nx: r.nx, ny: r.ny, nz: r.nz, other: r.other, v0x: S.v.x, v0y: S.v.y, v0z: S.v.z, lost: 0 }); C.dents.length = 0; emit('crash', { S, speed: -r.vn, kind: r.kind, x: r.x, y: r.y, z: r.z, nx: r.nx, ny: r.ny, nz: r.nz, energy: .5 * M * r.vn * r.vn, zone: r.zone, other: r.other }); }
    if (-r.vn > C.v) C.v = -r.vn; if (am > (C.big || 0)) { C.big = am; C.px = r.px; C.py = r.py; C.pz = r.pz; C.r = r.r; C.zone = r.zone; }
    if (r.plastic || r.kind === 'ground' && r.F > M * 30) { let q = C.dents.find(e => abs(e.x - r.px) < .3 && abs(e.z - r.pz) < .3 && abs(e.y - r.py) < .4); if (!q && C.dents.length < 12) C.dents.push(q = { x: r.px, y: r.py, z: r.pz, nx: 0, ny: 0, nz: 0, r: r.r, depth: 0, kind: r.kind, zone: r.zone }); if (q) { const X = S.X, Y = S.Y, Z = S.Z; q.nx += (X.x * r.nx + X.y * r.ny + X.z * r.nz) * r.F; q.ny += (Y.x * r.nx + Y.y * r.ny + Y.z * r.nz) * r.F; q.nz += (Z.x * r.nx + Z.y * r.ny + Z.z * r.nz) * r.F; q.depth += r.plastic || max(0, -r.vn) * h * .25; } }
  }
  sim.struck = struck;
  function crashTick(S, h) {
    const C = S.crash; C.cool = max(0, C.cool - h); S.scrape.k *= 1 - h * 7; if (!C.on) { C.F = 0; return; } C.t += h; C.idle = C.F > S.m * 1.5 ? 0 : C.idle + h; C.F = 0; C.dvx += C.ax * h; C.dvy += C.ay * h; C.dvz += C.az * h; C.lost = max(C.lost, hyp(S.v.x - C.v0x, S.v.y - C.v0y, S.v.z - C.v0z)); const g = hyp(C.ax, C.ay, C.az) / G; C.ax = C.ay = C.az = 0; C.gf += (g - C.gf) * min(1, h / .028); C.gm = max(C.gm, C.gf);
    if (C.idle > .1 || C.t > 1.2) { C.on = false; C.cool = .12; C.big = 0; /* PLAYTEST: what holds a car up that has come to rest on a stump or against a bank is no crash (it summed up to 12 m/s a second: a van leaning on a tree broke your ribs). Never more than the speed it really lost. */ const dv = min(hyp(C.dvx, C.dvy, C.dvz), C.lost); emit('crashEnd', { S, g: C.gm, dv, energy: C.E, zone: C.zone, kind: C.kind, speed: C.v, x: C.x, y: C.y, z: C.z, nx: C.nx, ny: C.ny, nz: C.nz, dvx: C.dvx, dvy: C.dvy, dvz: C.dvz, dents: C.dents.slice(), other: C.other }); }
  }
  // ---------------------------------------------------------------- hitches and ropes
  sim.hitch = (S, T) => { if (!T.K.tongue || !S.K.sockets.hitch) return false; sim.unhitch(T); T.tow = S; S.trailer = T; T.asleep = S.asleep = false; const q = T.K.jack; for (const p of T.sh.pts) if (p.x === q.x && p.z === q.z) p.up = true; return true; };
  sim.unhitch = T => { const S = T.tow; if (!S) { if (T.trailer) sim.unhitch(T.trailer); return; } T.tow = null; S.trailer = null; for (const p of T.sh.pts) p.up = false; };
  function coupled(T, h) {
    const S = T.tow, ha = S.K.sockets.hitch.at, hb = T.K.tongue; toWorld(S, ha.x, ha.y, ha.z, a); toWorld(T, hb.x, hb.y, hb.z, b); velAt(S, a.x, a.y, a.z, c); velAt(T, b.x, b.y, b.z, d); const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = hyp(dx, dy, dz); if (l > 1.2) { sim.unhitch(T); emit('unhitched', { S, T }); return; }
    const m = min(S.m, T.m);
    // SPEED: how hard the two ends are to move, in every direction (a tongue far in front of the axle gives way easily). With the whole mass instead, the coupling shook itself for ever with ten tons, and tractor and trailer never slept.
    const im = (x, y, z) => invMass(S, a.x, a.y, a.z, x, y, z) + invMass(T, b.x, b.y, b.z, x, y, z), r = Math.SQRT1_2, A = im(1, 0, 0), B = im(0, 1, 0), C = im(0, 0, 1), D = im(r, r, 0) - (A + B) / 2, E = im(0, r, r) - (B + C) / 2, F = im(r, 0, r) - (A + C) / 2;
    const ux = -(5200 * dx + 62 * (d.x - c.x)), uy = -(5200 * dy + 62 * (d.y - c.y)), uz = -(5200 * dz + 62 * (d.z - c.z)), p = B * C - E * E, q = F * E - D * C, w = D * E - B * F, det = A * p + D * q + F * w;
    let fx = (p * ux + q * uy + w * uz) / det, fy = (q * ux + (A * C - F * F) * uy + (D * F - A * E) * uz) / det, fz = (w * ux + (D * F - A * E) * uy + (A * B - D * D) * uz) / det; const f = hyp(fx, fy, fz), top = m * 170; if (f > top) { fx *= top / f; fy *= top / f; fz *= top / f; } force(T, fx, fy, fz, b.x, b.y, b.z); force(S, -fx, -fy, -fz, a.x, a.y, a.z); T.pull = f;
  }
  // An end of a rope: {S, x, y, z local} or a fixed {x, y, z} or {pos(), im, push(ix, iy, iz)} for something in the matter world.
  sim.rope = (A, B, o = {}) => { const r = { a: A, b: B, length: o.length, k: o.stiff || 90000, strength: o.strength || 60000, tension: 0, broken: false, reel: 0, max: o.pull || 40000, cut() { const i = ropes.indexOf(r); if (i >= 0) ropes.splice(i, 1); r.broken = true; r.tension = 0; } }; end(A, a); end(B, b); r.length ??= hyp(a.x - b.x, a.y - b.y, a.z - b.z) + .15; ropes.push(r); for (const e of [A, B]) if (e.S) { e.S.asleep = false; e.S.still = 0; } return r; };
  const end = (e, o) => { if (e.S) return toWorld(e.S, e.x, e.y, e.z, o); if (e.pos) { const p = e.pos(); o.x = p.x; o.y = p.y; o.z = p.z; return o; } o.x = e.x; o.y = e.y; o.z = e.z; return o; };
  function pull(r, h) {
    end(r.a, a); end(r.b, b); const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = hyp(dx, dy, dz) || 1, nx = dx / l, ny = dy / l, nz = dz / l; if (r.reel) { if (r.reel > 0 && r.tension < r.max) r.length = max(.6, r.length - r.reel * .16 * h); else if (r.reel < 0) r.length += -r.reel * .3 * h; for (const e of [r.a, r.b]) if (e.S) { e.S.asleep = false; e.S.still = 0; } }
    const x = l - r.length; r.x = x; if (x <= 0) { r.tension = 0; return; } for (const e of [r.a, r.b]) if (e.S?.asleep) { e.S.asleep = false; e.S.still = 0; } if (r.a.S) velAt(r.a.S, a.x, a.y, a.z, c); else c.x = c.y = c.z = 0; if (r.b.S) velAt(r.b.S, b.x, b.y, b.z, d); else d.x = d.y = d.z = 0; const vr = (d.x - c.x) * nx + (d.y - c.y) * ny + (d.z - c.z) * nz, im = (r.a.S ? 1 / r.a.S.m : r.a.im || 0) + (r.b.S ? 1 / r.b.S.m : r.b.im || 0) || 1e-9; let T = max(0, r.k * x + vr * .25 * Math.sqrt(r.k / im)); T = min(T, .45 * (x / h + max(vr, 0)) / (im * h)); r.tension = T; if (T > r.strength) { emit('ropeBreak', { rope: r, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 }); r.cut(); return; }
    if (r.a.S) force(r.a.S, nx * T, ny * T, nz * T, a.x, a.y, a.z); else r.a.push?.(nx * T * h, ny * T * h, nz * T * h); if (r.b.S) force(r.b.S, -nx * T, -ny * T, -nz * T, b.x, b.y, b.z); else r.b.push?.(-nx * T * h, -ny * T * h, -nz * T * h);
  }
  // ---------------------------------------------------------------- one 120 Hz step for everybody
  sim.step = h => {
    sim.t += h; for (const S of cars) { if (S.frozen) continue; if (S.asleep) { if (S.on && !S.view?.dead || S.tow && !S.tow.asleep || S.in.wake) { S.asleep = false; S.still = 0; S.in.wake = false; } else continue; }
      if ((S.nearT = (S.nearT || 0) - 1) <= 0) { S.nearT = 9; const K = S.K; W.near(S, (K.box.z1 - K.box.z0) / 2 + 1.6 + hyp(S.v.x, S.v.z) * .1); }
      pilot(S, S.in, h); S.auto?.(h); forces(S, W, h); touchGround(S, S.sh, W, h, struck); touchSolids(S, S.sh, W, h, struck); S.more?.(S, h, struck); }
    for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) { const A = cars[i], B = cars[j]; if (A.frozen || B.frozen || A.asleep && B.asleep || A.tow === B || B.tow === A) continue; const was = [A.asleep, B.asleep]; if (was[0] || was[1]) { const s = was[0] ? A : B; frame(s); s.F.x = s.F.y = s.F.z = s.T.x = s.T.y = s.T.z = 0; } if (touchPair(A, A.sh, B, B.sh, h, struck)) { for (const s of [A, B]) if (s.asleep && hyp(s.F.x, s.F.z) > s.m * 1.2) { s.asleep = false; s.still = 0; } } }
    for (const S of cars) if (S.tow && !S.asleep && !S.frozen) coupled(S, h); for (let i = ropes.length - 1; i >= 0; i--) pull(ropes[i], h);
    for (const S of cars) { if (S.asleep || S.frozen) continue; const p = S.pushed; if (p) { force(S, p.x / h, p.y / h, p.z / h, p.px, p.py, p.pz); S.pushed = null; } integrate(S, h); crashTick(S, h); watch(S, h); }
    sim.onStep?.(h);
  };
  function watch(S, h) {
    const V = hyp(S.v.x, S.v.y, S.v.z), a0 = S.air; S.air = S.ground === 0 && S.Y.y > .38 && !S.belly ? S.air + h : 0; if (a0 > .25 && !S.air) emit('land', { S, air: a0 }); if (S.brush) S.brush = max(0, S.brush - h * 2);
    for (const k of S.wheels) if (k.hit > 0) { if (k.hit > .12 && (k.hitT || 0) <= 0) { emit('bump', { S, k, hit: k.hit }); k.hitT = .18; } k.last = k.hit; k.hit = 0; } else k.hitT = (k.hitT || 0) - h; for (const k of S.wheels) if (k.rim) { emit('rim', { S, k, F: k.rim }); k.rim = 0; }
    if (S.Y.y < .2 && !S.rolled) { S.rolled = true; emit('roll', { S }); } else if (S.Y.y > .7) S.rolled = false;
    // asleep when nobody drives and nothing moves
    if (!S.on && V < .035 && hyp(S.w.x, S.w.y, S.w.z) < .03 && !(S.tow && !S.tow.asleep && S.tow.on)) { S.still += h; if (S.still > .8) { S.asleep = true; S.v.x = S.v.y = S.v.z = S.w.x = S.w.y = S.w.z = 0; for (const k of S.wheels) { k.cv = 0; k.om = 0; } S.bump = S.slip = 0; S.restY = W.ground(S.p.x, S.p.z); keep(S); } } else S.still = 0;
  }
  const show = (S, k) => { const A = S.was, o = S.at, p = S.p, q = S.q, u = 1 - k; o.p.x = A.p.x * u + p.x * k; o.p.y = A.p.y * u + p.y * k; o.p.z = A.p.z * u + p.z * k; const s = A.q.x * q.x + A.q.y * q.y + A.q.z * q.z + A.q.w * q.w < 0 ? -k : k, x = A.q.x * u + q.x * s, y = A.q.y * u + q.y * s, z = A.q.z * u + q.z * s, w = A.q.w * u + q.w * s, l = 1 / hyp(x, y, z, w); o.q.x = x * l; o.q.y = y * l; o.q.z = z * l; o.q.w = w * l; };
  sim.show = show; sim.keep = keep;
  // Any frame rate gives the same drive: whole steps are run, and the picture lies between the last two.
  sim.advance = dt => { sim.left += min(dt, .12); let n = 0; while (sim.left >= H - 1e-9) { for (const S of cars) if (!S.asleep) keep(S); sim.step(H); sim.left -= H; n++; } const k = clamp(sim.left / H); for (const S of cars) show(S, S.asleep ? 1 : k); return n; };
  // A shove from outside at a world point (kg m/s).
  sim.push = (S, ix, iy, iz, at) => { S.asleep = false; S.still = 0; impulse(S, ix, iy, iz, at?.x ?? S.p.x, at?.y ?? S.p.y, at?.z ?? S.p.z); };
  sim.wake = (x, z, r) => { for (const S of cars) if (S.asleep && hyp(S.p.x - x, S.p.z - z) < r + 3) { S.asleep = false; S.still = 0; } };
  void impulse; void move; void felt; return sim;
}
