// How a vehicle moves: a rigid body on four sprung wheels, tyres that grip, slide and load up, an engine, a gearbox and a driver's feet.
// Pure logic at a fixed 120 Hz (tyres and driveline run four times faster inside a step). No three.js, no physics engine: the world is asked through `W`
// (see world.js) and the result is a pose and a velocity that any engine can take over.
import { SURF, TREAD, surfMu, curve } from './specs.js';
export const H = 1 / 120; export let G = 9.81; export const setGravity = k => { G = 9.81 * k; }; /* BODY: mission/evening.js. Springs and tyres were set for the earth and stay so */ const NI = 4;
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, abs = Math.abs, sign = Math.sign, hyp = Math.hypot, sqrt = Math.sqrt, min = Math.min, max = Math.max;
const CURVE = {}; for (const k in SURF) CURVE[k] = curve(SURF[k].slide);
const vec = () => ({ x: 0, y: 0, z: 0 });

// SPEED: tells the browser that a field holds a broken number, not a whole one, before it starts to believe otherwise.
const doubles = (o, whole) => { for (const k in o) if (typeof o[k] === 'number' && !whole.includes(k)) { const v = o[k]; o[k] = .5; o[k] = v; } };

export function createState(K) {
  const S = {
    K, p: vec(), q: { x: 0, y: 0, z: 0, w: 1 }, v: vec(), w: vec(), a: vec(), X: { x: 1, y: 0, z: 0 }, Y: { x: 0, y: 1, z: 0 }, Z: { x: 0, y: 0, z: 1 }, F: vec(), T: vec(),
    m: K.mass, ms: K.mass, com: { ...K.com }, I: { ...K.inertia }, loads: new Map(),
    // what the driver asks for, already shaped
    thr: 0, brk: 0, steer: 0, hand: 1, want: null, on: false, hold: false, low: false, lock: false, four: !!K.awd,
    speed: 0, gear: 1, shiftT: 0, rpm: 0, we: 0, load: 0, clutchK: 0, lockUp: 0, cvt: K.drive?.cvt?.[0] || 0, burnt: 0, mtq: 0, dir: 1,
    // what is broken
    hurt: { power: 1, misfire: 0, bent: 0, brakes: 1, shaft: 0, noShift: 0 }, assist: true,
    ground: 0, slip: 0, bump: 0, squeal: 0, air: 0, rock: 0, gas: 0, g: 0, gx: 0, gy: 0, gz: 0, mu: .7, t: 0, esc: 0, absOn: 0, extra: null, cutT: 0,
    // SPEED: every field that a drive ever writes stands here from the start. A field that turns up later changes the inner form of the whole vehicle, and the browser then throws its fast version of `forces` away:
    // it was translated five times in one drive (half a second each), ran slowly in between and made 350 KB of rubbish a step.
    asleep: false, still: 0, run: false, free: false, frozen: false, quiet: false, belly: false, rolled: false, stuckPlate: false, sh: null, view: null, in: null, at: null, was: null, crash: null, scrape: null, tow: null, trailer: null, pushed: null, auto: null, more: null, close: null, closeT: 0, nearT: 0, lowList: null, solidList: null, escB: null, bent: null, bentT: 0,
    light: 0, stuckT: 0, startT: 0, foot: 0, next: undefined, from: 0, sinceShift: 0, J: 0, tcK: 1, ratioNow: 0, gap0: 0, plate: 0, spin: 0, yawRate: 0, sideR: 0, gradeF: 0, brush: 0, restY: 0, ab: vec(), al: vec(), rb: null, cols: null, actor: null, mass0: 0, set: null, tied: false, at0: null, fq: null, pend: null, locked: false, goV: null, goW: null, wheels: null, axles: 0, Nr: 0,
  };
  S.wheels = []; doubles(S, ['gear', 'dir', 'ground', 'axles', 'from', 'gas']);
  K.axleZ.forEach((z, ax) => { for (const side of [-1, 1]) { const s = ax ? K.susp.r : K.susp.f, r = K.radii[ax] ?? K.r;
    S.wheels.push({ i: S.wheels.length, axle: ax, front: ax === 0 && !K.trailer, side, x: side * (K.tracks[ax] ?? K.track), z, r, ru: r, tw: K.tws[ax] ?? K.tw, su: s, kt: ax && K.tyre.kr || K.tyre.k, I: K.Iws[ax] ?? K.Iw, N0: 0, pre: 0, c: s.droop, cv: 0, om: 0, ux: 0, uy: 0, N: 0, ang: 0, Fx: 0, Fy: 0, Td: 0, Tb: 0, slipV: 0, ratio: 0, angle: 0, s: 'road', on: true, p: 1, dig: 0, digAt: 0,
      d: 0, n: vec(), P: vec(), t: vec(), b: vec(), hub: vec(), Vx: 0, Vy: 0, mu: .6, cap: 0, delta: 0, hit: 0, lockT: 0, rho: 0, who: null, gv: null, down: 0, wear: 0, Nl: -1, stiff: 1, rr: 0, res: 0, sFx: 0, sFy: 0, Fx0: 0, hitT: 0, last: 0, ask: 0, rim: 0, kick: 0, dmg: null }); } }); /* SPEED: all fields, see above */ for (const k of S.wheels) doubles(k, ['i', 'axle', 'side', 'ask']);
  S.axles = K.axleZ.length; weigh(S); return S;
}
// Weight, balance point and turning inertia from the empty vehicle plus whatever is on it.
export function weigh(S) {
  const K = S.K; let m = K.mass, x = K.com.x * m, y = K.com.y * m, z = K.com.z * m; for (const l of S.loads.values()) { m += l.kg; x += l.x * l.kg; y += l.y * l.kg; z += l.z * l.kg; }
  const c = { x: x / m, y: y / m, z: z / m }, I = { ...K.inertia }, add = (kg, a, b, d) => { I.x += kg * (b * b + d * d); I.y += kg * (a * a + d * d); I.z += kg * (a * a + b * b); };
  add(K.mass, K.com.x - c.x, K.com.y - c.y, K.com.z - c.z); for (const l of S.loads.values()) add(l.kg, l.x - c.x, l.y - c.y, l.z - c.z);
  // keep the vehicle where it is while its balance point moves
  const o = S.com, dx = c.x - o.x, dy = c.y - o.y, dz = c.z - o.z; S.p.x += S.X.x * dx + S.Y.x * dy + S.Z.x * dz; S.p.y += S.X.y * dx + S.Y.y * dy + S.Z.y * dz; S.p.z += S.X.z * dx + S.Y.z * dy + S.Z.z * dz;
  S.com = c; S.I = I; S.m = m; S.Nr = K.mass * G * (K.trailer ? .92 : 1) / S.wheels.length; let mu = 0; for (const w of S.wheels) if (w.on) mu += w.su.mu; S.ms = m - mu;
  if (!S.wheels[0]?.N0) { // springs are set for the empty vehicle, level
    const zf = K.axleZ[0], zr = K.axleZ[1]; for (const w of S.wheels) { const share = K.trailer ? .92 : w.axle ? (K.com.z - zf) / (zr - zf) : (zr - K.com.z) / (zr - zf); w.N0 = K.mass * G * share / 2; const st = w.N0 - w.su.mu * G; w.pre = st - w.su.k * w.su.droop; w.ru = w.r + w.N0 / w.kt; } }
}
export function setPose(S, x, y, z, yaw, pitch = 0, roll = 0) { // x y z: where the vehicle's own origin goes. Order YXZ like three.js
  const c1 = Math.cos(pitch / 2), s1 = Math.sin(pitch / 2), c2 = Math.cos(yaw / 2), s2 = Math.sin(yaw / 2), c3 = Math.cos(roll / 2), s3 = Math.sin(roll / 2), q = S.q;
  q.x = s1 * c2 * c3 + c1 * s2 * s3; q.y = c1 * s2 * c3 - s1 * c2 * s3; q.z = c1 * c2 * s3 - s1 * s2 * c3; q.w = c1 * c2 * c3 + s1 * s2 * s3; frame(S);
  const c = S.com; S.p.x = x + S.X.x * c.x + S.Y.x * c.y + S.Z.x * c.z; S.p.y = y + S.X.y * c.x + S.Y.y * c.y + S.Z.y * c.z; S.p.z = z + S.X.z * c.x + S.Y.z * c.y + S.Z.z * c.z;
  S.v.x = S.v.y = S.v.z = S.w.x = S.w.y = S.w.z = 0; for (const w of S.wheels) { w.c = w.su.droop; w.cv = w.om = w.ux = w.uy = 0; w.N = w.N0; w.dig = 0; } S.we = 0; S.gear = 1; S.shiftT = 0; S.steer = 0; S.dir = 1; S.speed = 0;
}
export function frame(S) {
  const { x, y, z, w } = S.q, l = 2 / (x * x + y * y + z * z + w * w), xx = x * x * l, yy = y * y * l, zz = z * z * l, xy = x * y * l, xz = x * z * l, yz = y * z * l, wx = w * x * l, wy = w * y * l, wz = w * z * l, X = S.X, Y = S.Y, Z = S.Z;
  X.x = 1 - yy - zz; X.y = xy + wz; X.z = xz - wy; Y.x = xy - wz; Y.y = 1 - xx - zz; Y.z = yz + wx; Z.x = xz + wy; Z.y = yz - wx; Z.z = 1 - xx - yy;
}
export const toWorld = (S, x, y, z, o) => { const c = S.com, a = x - c.x, b = y - c.y, d = z - c.z, X = S.X, Y = S.Y, Z = S.Z; o.x = S.p.x + X.x * a + Y.x * b + Z.x * d; o.y = S.p.y + X.y * a + Y.y * b + Z.y * d; o.z = S.p.z + X.z * a + Y.z * b + Z.z * d; return o; };
export const toLocal = (S, x, y, z, o) => { const c = S.com, a = x - S.p.x, b = y - S.p.y, d = z - S.p.z, X = S.X, Y = S.Y, Z = S.Z; o.x = X.x * a + X.y * b + X.z * d + c.x; o.y = Y.x * a + Y.y * b + Y.z * d + c.y; o.z = Z.x * a + Z.y * b + Z.z * d + c.z; return o; };
export const velAt = (S, x, y, z, o) => { const a = x - S.p.x, b = y - S.p.y, d = z - S.p.z, w = S.w, v = S.v; o.x = v.x + w.y * d - w.z * b; o.y = v.y + w.z * a - w.x * d; o.z = v.z + w.x * b - w.y * a; return o; };
export const force = (S, fx, fy, fz, x, y, z) => { const a = x - S.p.x, b = y - S.p.y, d = z - S.p.z, F = S.F, T = S.T; F.x += fx; F.y += fy; F.z += fz; T.x += b * fz - d * fy; T.y += d * fx - a * fz; T.z += a * fy - b * fx; };
// Turn a world torque or angular impulse into a change of spin.
const spin = (S, tx, ty, tz, k, o) => { const X = S.X, Y = S.Y, Z = S.Z, I = S.I, a = (X.x * tx + X.y * ty + X.z * tz) / I.x * k, b = (Y.x * tx + Y.y * ty + Y.z * tz) / I.y * k, c = (Z.x * tx + Z.y * ty + Z.z * tz) / I.z * k; o.x += X.x * a + Y.x * b + Z.x * c; o.y += X.y * a + Y.y * b + Z.y * c; o.z += X.z * a + Y.z * b + Z.z * c; };
export const impulse = (S, jx, jy, jz, x, y, z) => { const a = x - S.p.x, b = y - S.p.y, d = z - S.p.z; S.v.x += jx / S.m; S.v.y += jy / S.m; S.v.z += jz / S.m; spin(S, b * jz - d * jy, d * jx - a * jz, a * jy - b * jx, 1, S.w); };
// How hard it is to move the point x along n: 1 / mass as felt there.
export const invMass = (S, x, y, z, nx, ny, nz) => { const a = x - S.p.x, b = y - S.p.y, d = z - S.p.z, cx = b * nz - d * ny, cy = d * nx - a * nz, cz = a * ny - b * nx, X = S.X, Y = S.Y, Z = S.Z, I = S.I, p = X.x * cx + X.y * cy + X.z * cz, q = Y.x * cx + Y.y * cy + Y.z * cz, r = Z.x * cx + Z.y * cy + Z.z * cz; return 1 / S.m + p * p / I.x + q * q / I.y + r * r / I.z; };

// ------------------------------------------------------------------ the driver ------------------------------------------------------------------
// in: {throttle, brake, steer, hand, analog, low, lock}. Fills S.thr S.brk S.hand S.dir and the front wheels' angle.
export function pilot(S, I, h) {
  const K = S.K, D = K.drive, V = abs(S.speed), vf = S.speed, on = S.on, bent = S.bent; let thr = on ? clamp(I.throttle || 0, -1, 1) : 0, brk = on ? clamp(I.brake || 0) : 0; if (!D) { S.thr = S.brk = 0; S.hand = 0; return; }
  if (thr < 0 && (vf > .7 || S.dir > 0 && vf > .25)) { brk = max(brk, -thr); thr = 0; } else if (thr > 0 && (vf < -.7 || S.dir < 0 && vf < -.25)) { brk = max(brk, thr); thr = 0; }
  if (thr < -.02 && S.dir > 0 && V < .8) { S.dir = -1; S.gear = -1; S.shiftT = max(S.shiftT, .25); } else if (thr > .02 && S.dir < 0 && V < .8) { S.dir = 1; S.gear = 1; S.shiftT = max(S.shiftT, .25); }
  // A foot takes a moment to go down: keys are not switches. The right foot also eases off when wheels spin badly on loose ground (a driver feels it).
  const up = I.analog ? 14 : 5.2, t = abs(thr) * (bent && bent.top < 1 ? clamp((K.top * bent.top - V) * .6 + .1) : 1);          /* WORLD: a wish that slows it is a governor */ let grip = 1; if (S.assist && !I.analog && t > .5 && !D.tc) { const spun = S.spin || 0; if (spun > .35 && V > 1.5) grip = clamp(1.25 - spun * .75, .45, 1); } /* LEAD: a key is all or nothing. When the tail swings out he comes off the gas as a driver does, or every wet bend ends backwards */ if (S.assist && !I.analog && t > .3 && V > 3 && S.dir > 0) grip *= clamp(1.35 - abs(Math.atan2(S.sideR || 0, V)) * 3.2, .12, 1); if (S.assist && D.diesel) { const f = (S.wheels[0].N + S.wheels[1].N) / S.wheels[0].N0 / 2; S.light = (S.light || 0) + ((f < .12 ? 1 : 0) - (S.light || 0)) * min(1, h * (f < .12 ? 9 : 2)); grip *= 1 - S.light; }   // the front goes light: ease off before it stands up
  S.thr += clamp(t * grip - S.thr, -h * 9, h * up); S.brk += clamp(brk - S.brk, -h * 9, h * (I.analog ? 16 : 6)); S.hand = on ? clamp(I.hand || 0) : max(clamp(I.hand ?? 1), S.free ? 0 : 1);
  S.low = !!I.low && !!D.low; S.lock = !!I.lock; S.stuckT = clamp((S.stuckT || 0) + ((S.spin || 0) > .3 && V < 9 ? h : V > 13 ? -h * .5 : 0), 0, 1); S.four = K.awd || !!D.part && (S.low || (I.four ?? (S.four ? S.stuckT > 0 : S.stuckT > .6)));
  S.hold = on && t < .02 && brk < .02 && V < (S.hold ? 1.2 : .55) && !S.free; // pulling away uphill: the brake comes off as the clutch bites
  S.startT = t > .02 && V < .6 ? min(2, (S.startT || 0) + h) : V > .6 ? 0 : S.startT * .99; const foot = S.hold ? K.brakes.hold || .6 : max(S.brk, on && t > .02 && brk < .02 && V < .6 && S.speed * S.dir < .05 ? (K.brakes.hold || .6) * clamp(1.15 - S.startT * 1.1) : 0); S.foot = foot;
  // Steering. Full key means "as much as the front tyres can use at this speed", so it neither ploughs on nor runs on rails; hands are quick when slow and calm when fast.
  const L = K.axleZ[1] - K.axleZ[0], s = clamp(I.steer || 0, -1, 1); let goal, rate = K.steer.rate / (1 + V / 26);
  const beta = V > 3 ? Math.atan2(S.sideR, max(V, 3)) : 0;                                  // which way the tail is really going
  if (S.want !== null) { goal = clamp(S.want + clamp(sign(beta) * max(0, abs(beta) - .07), -.5, .5) * .9 * clamp((V - 3) / 4), -K.steer.lock, K.steer.lock); rate = K.steer.rate * 1.2; } else {
    const ay = S.mu * G * .93, lim = min(K.steer.lock, Math.atan(L * ay / max(V * V, .5)) + (.045 + S.mu * .075) * (K.steer.calm || 1)), over = clamp(abs(beta) - .06, 0, .5), into = sign(s) === sign(beta) && s ? 1 : 0;   // tail out: more lock to catch it, less to make it worse
    const e = I.analog ? sign(s) * abs(s) ** 1.25 : s; goal = e * (lim + (into ? over * 1.15 : -min(over * .55, lim * .5))); if (S.assist) goal += clamp(beta, -.5, .5) * .5 * clamp((V - 3) / 5) * (1 - .35 * abs(s)); }
  const back = abs(goal) < abs(S.steer) || sign(goal) !== sign(S.steer); S.steer += clamp(goal - S.steer, -h * rate * (back ? 1.45 : 1), h * rate * (back ? 1.45 : 1)); S.steer = clamp(S.steer, -K.steer.lock, K.steer.lock);
}

// ------------------------------------------------------------------ engine to wheels ------------------------------------------------------------------
const RPM = 60 / 2 / Math.PI;
function gearbox(S, h) {
  const K = S.K, D = K.drive; if (!D || D.kind === 'ev') return; const w = S.wheels, V = abs(S.speed), n = D.gears?.length || 1; if (S.shiftT > 0) { S.shiftT -= h; if (S.shiftT <= 0 && S.next !== undefined) { S.gear = S.next; S.next = undefined; } return; } if (S.dir < 0) { S.gear = -1; return; } if (S.gear < 1) S.gear = 1;
  if (D.kind === 'cvt') { S.gear = 1; const a = D.shiftAt[0] + (D.shiftAt[1] - D.shiftAt[0]) * S.thr, wheel = V / w[2].r * RPM * D.final, want = clamp(a / max(wheel, 1), D.cvt[1], D.cvt[0]); S.cvt += (want - S.cvt) * min(1, h * 5); return; }
  const wheel = V / w[2].r * RPM * D.final * (S.low ? D.low : 1), at = g => wheel * D.gears[g - 1], t = S.thr, dz = D.diesel, up = dz ? D.max * (.80 + .16 * t) : D.kind === 'auto' ? 1750 + 2950 * t ** 1.25 : 2350 + 2150 * t ** 1.1, dn = dz ? D.max * (.30 + .14 * t) : D.kind === 'auto' ? 1050 + 1500 * t ** 1.6 : 1250 + 1300 * t ** 1.4; let g = S.gear;
  // a shut throttle on a downhill keeps the gear, so the engine holds the van back
  const down = S.thr < .05 && S.gradeF > .04; if (g < n && at(g) > (down ? D.max * .86 : up) && S.spin < .5 && (S.sinceShift || 9) > .7 && (D.kind === 'auto' || S.m * G * (max(0, -S.gradeF) + .035) * w[2].r / (D.gears[g] * D.final * (S.low ? D.low : 1) * D.eff) < (dz ? .5 : .82) * D.tq(at(g + 1)))) g++; else if (g > 1 && at(g) < (down ? 1900 : dn) && at(g - 1) < D.max * .92 && (S.sinceShift || 9) > .55) g--; S.sinceShift = (S.sinceShift || 0) + h;
  if (g !== S.gear) { S.next = g; S.from = S.gear; S.shiftT = D.shift || .28; S.sinceShift = 0; S.onGear?.(S.gear, g); }
}
const diff = (a, b, T, L, h, hard) => { // share torque T between two wheels; L: [preload, bias] of the limited slip
  const cap = hard ? 1e6 : L[0] + L[1] * abs(T), m = min(a.I, b.I) * .36 / h, q = clamp((a.om - b.om) * m, -cap, cap); a.Td += T / 2 - q; b.Td += T / 2 + q; };
function driveline(S, h) {
  const K = S.K, D = K.drive, w = S.wheels, alive = S.on && S.hurt.power > 0 && S.cutT <= 0 && S.run; for (const k of w) k.Td = 0; S.J = 0; if (!D) return; const fw = (w[0].om + w[1].om) / 2, rw = (w[2].om + w[3].om) / 2, L = D.lsd;
  if (D.kind === 'ev') {
    const P = D.kw * 1000 * S.hurt.power, one = (om, share, a, b) => { const v = om * S.dir, top = min(D.nm * D.ratio * share, P * share / max(abs(om), 8)) * (abs(om) * D.ratio * RPM > D.max ? 0 : 1); let T = alive ? S.thr * top * S.dir : 0; if (alive && S.thr < .04 && v > .4) T = -D.regen * S.m * G * K.r * share * clamp(v * K.r / 4) * S.dir; if (D.tc && T * om >= 0) { const sp = max(a.ratio * S.dir, b.ratio * S.dir); if (sp > .10) S.tcK = max(.05, (S.tcK ?? 1) - h * 14); else S.tcK = min(1, (S.tcK ?? 1) + h * 3); T *= S.tcK; } T *= S.bent?.pull ?? 1; diff(a, b, T * D.eff, L, h, false); return T; };
    const T = one(fw, D.split, w[0], w[1]) + one(rw, 1 - D.split, w[2], w[3]); S.we = abs(rw) * D.ratio; S.mtq = T; S.load += (S.thr - S.load) * min(1, h * 9); return;
  }
  const four = S.four, out = (four ? (fw + rw) / 2 : rw), rev = S.gear < 0, ratio = (D.kind === 'cvt' ? rev ? -D.rev : S.cvt : rev ? -D.rev : D.gears[S.gear - 1]) * D.final * (S.low ? D.low : 1), wt = out * ratio, idle = D.idle / RPM, shifting = S.shiftT > 0; S.ratioNow = ratio;
  // engine: what it gives at this speed and pedal, less its own friction and pumping
  const rpm = S.we * RPM, blip = shifting && D.kind === 'manual' ? 0 : 1, fr = (D.fric[0] + D.fric[1] * rpm) * clamp(S.we / 12), pw = S.hurt.power * (S.bent?.pull ?? 1) * (S.hurt.misfire > 0 && Math.sin(S.t * 61) + Math.sin(S.t * 23.7) < S.hurt.misfire * 2.4 - 1.6 ? .1 : 1); let thr = S.thr * blip; const gov = clamp((idle - S.we) * .035 + .10, 0, .6); thr = max(thr, gov); if (D.diesel) thr = max(thr, clamp((D.idle * 1.02 + (D.max - D.idle) * S.thr - rpm) * .02)) * clamp((D.max * 1.04 - rpm) * .02); if (rpm > D.max) thr *= clamp(1 - (rpm - D.max) / 120);
  let Te = alive ? thr * (D.tq(rpm) + fr) * pw - fr : -fr * 1.4, Tp = 0, Tt = 0; S.load += (clamp(max(S.thr * blip, gov * .4)) * (alive ? 1 : 0) - S.load) * min(1, h * 10);
  if (D.kind === 'auto') {
    if (wt < S.we) { const nu = clamp(wt / max(S.we, 1), -1, 1), c = nu < .72 ? 1 : 1 - ((nu - .72) / .28) ** 1.6; Tp = D.kf * S.we * S.we * c; Tt = Tp * max(1, D.tr - (D.tr - 1) * max(nu, 0) / .86); } else { Tp = -min(D.kf * wt * wt, 260) * clamp((wt - S.we) / max(wt, 20) * 5.5); Tt = Tp; }
    // the converter locks in the upper gears at a steady cruise
    S.lockUp += ((S.gear >= 3 && !shifting && S.thr < .7 && abs(wt - S.we) < 60 ? 1 : 0) - S.lockUp) * min(1, h * 3); if (S.lockUp > .02) { const c = clamp((S.we - wt) * D.Ie * .3 / h, -300, 300) * S.lockUp; Tp = Tp * (1 - S.lockUp) + c; Tt = Tt * (1 - S.lockUp) + c; } if (shifting) { Tt *= .35; Tp *= .7; }
  } else {
    const bite = D.bite ? D.bite / RPM : 0; let k; if (shifting) k = 0; else if (D.kind === 'cvt') k = clamp((S.we - bite) / 45) ; else { const slow = abs(wt) < idle * 1.15; k = slow ? S.thr > .02 && wt > -5 ? clamp((S.we - idle * .8) / (idle * (.9 + S.thr * .9))) ** 1.4 : 0 : 1; }
    S.clutchK += clamp(k - S.clutchK, -h * 14, h * (shifting ? 14 : 5)); const cap = (D.clutch || D.tq(4000) * 1.6) * S.clutchK, gap = S.we - wt;
    // the plate slips with a steady drag until both sides turn alike, then engine and wheels are one mass until the drag is not enough
    if (S.stuckPlate && (S.clutchK < .06 || abs(S.plate || 0) > cap * 1.02)) S.stuckPlate = false; else if (!S.stuckPlate && S.clutchK > .06 && (abs(gap) < 2.5 || gap * (S.gap0 ?? gap) < 0)) S.stuckPlate = true; S.gap0 = gap;
    if (S.stuckPlate) { S.J = D.Ie * ratio * ratio; S.we += clamp(wt - S.we, -400 * h, 400 * h); if (abs(wt - S.we) < 4) S.we = max(0, wt); Tt = Tp = Te; } else Tt = Tp = cap * sign(gap);
  }
  if (!S.J) S.we = max(0, S.we + (Te - Tp) / D.Ie * h); if (!alive && S.we < 8) S.we = 0; if (alive && S.we < idle * .35) S.we += (idle * .35 - S.we) * min(1, h * 12);   // the starter
  S.burnt += max(0, Te + fr) * S.we * h; let T = (S.hurt.shaft ? 0 : Tt) * ratio * D.eff; if (Tt * ratio * out < 0) T = Tt * ratio / D.eff * .92; S.mtq = Tp;
  if (S.free && !S.on) return; if (four) { const c = min(w[0].I, w[2].I) * .32 / h * 2, q = clamp((fw - rw) * c, -4000, 4000); diff(w[0], w[1], T / 2 - q, [15, .02], h, false); diff(w[2], w[3], T / 2 + q, L, h, S.lock); } else diff(w[2], w[3], T, L, h, S.lock && D.lock);
}

// ------------------------------------------------------------------ one step ------------------------------------------------------------------
const hubV = vec(), tmp = vec(), acc = vec(), wacc = vec();
export function forces(S, W, h) {
  const K = S.K, { p, v, w: om, X, Y, Z, F, T, com } = S, wheels = S.wheels, u = Y; frame(S); F.x = F.y = F.z = T.x = T.y = T.z = 0; S.t += h; S.ground = 0;
  const vx = X.x * v.x + X.y * v.y + X.z * v.z, vz = Z.x * v.x + Z.y * v.y + Z.z * v.z, lz = Z.x * om.x + Z.y * om.y + Z.z * om.z, yr = Y.x * om.x + Y.y * om.y + Y.z * om.z; S.speed = -vz; const V = abs(vz); S.yawRate = yr;
  const zr = (K.axleZ[1] ?? 0) - com.z; S.sideR = -(vx + yr * zr) * sign(-vz || 1); S.gradeF = Z.y;                                                              // sideways speed of the back axle, positive when steering left (positive) would catch it
  const flat = Y.y > .38, d0 = S.steer + S.hurt.bent * .06; let muF = 0, muN = 0, bump = 0;
  // ---- wheels on the ground
  // PLAYTEST: rocking it out. Every change from forward to back while it hardly moves lets the wheels climb out of half of their holes and packs what is under them; three or four of them and it goes. Without this a wet ditch beside the road was the end of every drive.
  { const g = S.on && abs(S.in?.throttle || 0) > .4 ? sign(S.in.throttle) : 0; if (g && g !== S.gas) { if (S.gas && V < 1.4) { S.rock = min(1, S.rock + .3); for (const k of wheels) k.dig *= .5; } S.gas = g; } if (S.rock > 0) S.rock = max(0, S.rock - h * (V > 2.5 ? .7 : .035)); }
  for (const k of wheels) {
    k.N = k.N || 0; const ax = wheels[k.i ^ 1], su = k.su, L = K.axleZ[1] - K.axleZ[0]; k.delta = 0; if (k.front) { k.delta = d0; if (abs(d0) > .02) { const R = L / Math.tan(d0); k.delta = Math.atan(L / (R + k.side * k.x * k.side)); } }   // the inner wheel turns further (R is to the left for positive angles)
    const hy = k.r - su.droop + k.c; toWorld(S, k.x, hy, k.z, k.hub); const cd = Math.cos(k.delta), sd = Math.sin(k.delta), fx = -Z.x * cd - X.x * sd, fy = -Z.y * cd - X.y * sd, fz = -Z.z * cd - X.z * sd, fl = hyp(fx, fz) || 1;
    k.d = 0; k.who = null; if (!flat) { k.N = 0; k.cv += (-k.c * 40 - k.cv * 6) * h; k.c = clamp(k.c + k.cv * h, 0, su.travel); k.om *= .995; continue; }
    const ru = k.on ? k.ru - (1 - k.p) * K.tyre.wall * .82 * (K.radii[k.axle] / K.r) : .17; W.probe(k, k.hub, fx / fl, fz / fl, ru, S);
    // the tyre is a spring too; past its side wall the rim meets the ground
    velAt(S, k.hub.x, k.hub.y, k.hub.z, hubV); hubV.x += u.x * k.cv; hubV.y += u.y * k.cv; hubV.z += u.z * k.cv; const n = k.n, gv = k.gv, vn = (hubV.x - (gv ? gv.x : 0)) * n.x + (hubV.y - (gv ? gv.y : 0)) * n.y + (hubV.z - (gv ? gv.z : 0)) * n.z, wall = K.tyre.wall * .85 * (.3 + .7 * k.p); let N = 0;
    if (k.d > 0) { const kt = k.on ? k.kt * (.35 + .65 * k.p) : 9e5; N = kt * k.d + K.tyre.c * -vn * clamp(k.d / .008) * (1 + 2 * (1 - k.p)); if (k.d > wall) { N += kt * 5 * (k.d - wall); k.rim = max(k.rim || 0, (k.d - wall) * kt * 6); } N = clamp(N, 0, S.m * G * 6); }
    k.N = N; if (N > 0) S.ground++;
    // spring, damper, anti-roll bar, bump stop
    const nu = n.x * u.x + n.y * u.y + n.z * u.z, v1 = k.cv, damp = (v1 > 0 ? su.bump : su.reb) * v1 / (1 + abs(v1) * .55); let c = k.c; if (K.pivotF && !k.axle) c = (k.c + ax.c) / 2; let Fs = k.pre + su.k * c + damp + (su.arb > 0 ? su.arb * (k.c - ax.c) : 0); const x = c - (su.travel - .035); if (x > 0) Fs += su.k * x * (3 + (x / .016) ** 2 * 2.2); Fs = clamp(Fs, 0, S.m * G * 5.5);
    if (x > .012 && v1 > .5) k.hit = max(k.hit, clamp(v1 / 2.6));
    // the hub's own up and down, relative to a body that is itself being thrown about
    const rx = k.hub.x - p.x, ry = k.hub.y - p.y, rz = k.hub.z - p.z, al = S.al || wacc, ab = S.ab || acc, au = (ab.x + al.y * rz - al.z * ry) * u.x + (ab.y + al.z * rx - al.x * rz) * u.y + (ab.z + al.x * ry - al.y * rx) * u.z;
    k.cv += ((N * nu - Fs - k.down) / su.mu - G * u.y - au) * h / (1 + ((v1 > 0 ? su.bump : su.reb) + K.tyre.c) * h / su.mu); k.cv = clamp(k.cv, -9, 9); k.c += k.cv * h; let push = Fs; if (k.c > su.travel + .02) { k.c = su.travel + .02; if (k.cv > 0) { k.hit = max(k.hit, clamp(k.cv / 2.6)); k.cv = 0; } push = max(Fs, N * nu); } if (k.c < 0) { k.c = 0; if (k.cv < 0) k.cv = 0; }
    force(S, u.x * push, u.y * push, u.z * push, k.hub.x, k.hub.y, k.hub.z); bump += k.Nl < 0 ? 0 : abs(N - k.Nl); k.Nl = N;
    if (N <= 0) { k.ux *= .9; k.uy *= .9; k.Fx = k.Fy = 0; k.cap = 0; continue; }
    // what of the ground's push does not go along the strut goes straight into the body (a wheel climbing a rock shoves the van back)
    const bx = N * (n.x - nu * u.x), by = N * (n.y - nu * u.y), bz = N * (n.z - nu * u.z); force(S, bx, by, bz, k.hub.x, k.hub.y, k.hub.z);
    // directions along and across the wheel, in the plane of the ground
    let fn = fx * n.x + fy * n.y + fz * n.z, tx = fx - n.x * fn, ty = fy - n.y * fn, tz = fz - n.z * fn, tl = hyp(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl; k.t.x = tx; k.t.y = ty; k.t.z = tz; k.b.x = ty * n.z - tz * n.y; k.b.y = tz * n.x - tx * n.z; k.b.z = tx * n.y - ty * n.x;
    velAt(S, k.P.x, k.P.y, k.P.z, tmp); if (gv) { tmp.x -= gv.x; tmp.y -= gv.y; tmp.z -= gv.z; } k.Vx = tmp.x * tx + tmp.y * ty + tmp.z * tz; k.Vy = tmp.x * k.b.x + tmp.y * k.b.y + tmp.z * k.b.z;
    const G0 = SURF[k.s] || SURF.road, tr = TREAD[K.tyre.tread]; let mu = surfMu(k.s, W.wet || 0, W.frost || 0, G0.mu) * (tr[k.s] ?? 1) * K.grip * (S.bent?.grip ?? 1) * (k.on ? .62 + .38 * k.p : .55); const nr = N / S.Nr; mu *= clamp(1.09 - .09 * nr, .70, 1.09); k.stiff = 1 / clamp(.62 + .38 * nr, .7, 1.5); if (k.s === 'water') mu *= clamp(1.2 - V * .02, .4, 1); if (S.rock > 0 && mu < .62) mu = min(.62, mu * (1 + .9 * S.rock)); k.mu = mu; k.cap = mu * N; if (k.front) { muF += mu; muN++; }
    // a wheel that spins in soft ground digs a hole; it climbs out by rolling
    const soft = G0.soft * (1 + (W.wet || 0) * .6); if (soft > 0) { const sv = max(0, abs(k.om * k.r) - abs(k.Vx)); k.dig = clamp(k.dig + soft * sv * clamp(1 - V / 2) * h * .035 * (k.dig < k.r * .55 ? 1 : 0) - k.dig * max(0, V - .25) * h * 1.6, 0, k.r * .6); } else k.dig *= 1 - min(1, V * h * 3);
    k.rr = (min(G0.rr, .02) + (1 - k.p) * .16) * N * k.r; k.res = (max(0, G0.rr - .02) * (tr[k.s] > 1.2 ? .8 : 1) + k.dig / k.r * .85 + (k.on ? 0 : .35)) * N;
  }
  if (muN) S.mu += (muF / muN - S.mu) * min(1, h * 6); S.bump += (clamp(bump / (S.m * G) * 1.6 * clamp(V / 3)) - S.bump) * min(1, h * 7);
  // ---- pedals to wheel brakes, with ABS where the vehicle is young enough
  gearbox(S, h); const B = K.brakes, foot = S.foot || 0, dec = clamp(S.gz || 0); S.absOn = max(0, S.absOn - h * 4); let locked = 0;
  for (const k of wheels) { let t = foot * (k.axle ? B.r * (1 - .38 * dec) : B.f) * S.hurt.brakes; const lockd = abs(k.om * k.r) < abs(k.Vx) * .25 && abs(k.Vx) > 2.2 && t > 0; if (B.abs) { const e = (SURF[k.s] || SURF.road).kp * 1.05 + k.ratio * sign(k.Vx); const most = abs(k.Vx) < 1.4 ? 1e9 : max(0, abs(k.Fx) * k.r + clamp(e, -.4, .25) * k.N * k.r * 3.2); if (most < t) { t = most; if (foot > .05) S.absOn = 1; }  }
    else if (S.assist) { k.lockT = lockd ? k.lockT + h : max(0, k.lockT - h * 2.5); t *= 1 - .52 * clamp((k.lockT - .22) * 4); }                  // no ABS: a sliding wheel is given back a little pedal, as a driver would
    if (S.escB && S.escB.i === k.i) t += S.escB.t; if (k.axle || K.pivotF) t += k.axle ? S.hand * B.hand : 0; if (lockd) locked++; k.Tb = t; }
  S.squeal += (clamp(foot * clamp(V / 3) * clamp(6 - V) * .3 + (locked ? .2 : 0)) - S.squeal) * min(1, h * 6);
  // ---- tyres and driveline, four small steps
  const hi = h / NI, slow = 1 - clamp(V / 2.2); let sm = 0, spun = 0; for (const k of wheels) k.sFx = k.sFy = 0; const tL = K.tyre;
  for (let it = 0; it < NI; it++) {
    driveline(S, hi); const n0 = S.four ? 0 : 2, nd = S.J ? wheels.length - n0 : 0;
    if (nd) { // the engine's flywheel hangs on the driven wheels: share what it holds back between them
      let t = 0, I = S.J; for (let i = n0; i < wheels.length; i++) { const k = wheels[i]; I += k.I; t += k.Td - (k.Fx0 || 0) * k.r - sign(k.om) * min(k.Tb + (k.rr || 0), abs(k.om) * k.I / hi + abs(k.Td)); } const hold = -S.J * t / I; S.plate = S.J ? hold * -1 / (abs(S.ratioNow) || 1) - 0 : 0; for (let i = n0; i < wheels.length; i++) wheels[i].Td += hold / nd; }
    for (const k of wheels) {
      if (k.N <= 0 || !flat) { let o = k.om + k.Td / k.I * hi; const d = (k.Tb + 6) / k.I * hi; k.om = abs(o) < d ? 0 : clamp(o - sign(o) * d, -260, 260); k.ratio = 0; k.ang += k.om * hi; continue; }
      const G0 = SURF[k.s] || SURF.road, Q = CURVE[k.s] || CURVE.road, sx = k.om * k.r - k.Vx, Vt = max(abs(k.Vx), abs(k.om * k.r)); k.ux = (k.ux + sx * hi) / (1 + hi * Vt / tL.Lx); k.uy = (k.uy - k.Vy * hi) / (1 + hi * Vt / tL.Ly);
      let a = k.ux / tL.Lx / G0.kp, b = k.uy / tL.Ly / G0.ap * k.stiff, rho = hyp(a, b); const top = 1.25 + 9 * clamp(Vt / 5); if (rho > top) { const q = top / rho; k.ux *= q; k.uy *= q; a *= q; b *= q; rho = top; }
      const f = rho > 1e-5 ? Math.sin(Q.C * Math.atan(Q.B * rho)) / rho : Q.B * Q.C; let Fx = k.cap * f * a + sx * 1800 * slow * min(1, k.N / k.N0), Fy = k.cap * f * b - k.Vy * 5200 * slow * min(1, k.N / k.N0) * (S.m / 2500); const q = hyp(Fx, Fy); if (q > k.cap) { Fx *= k.cap / q; Fy *= k.cap / q; }
      k.Fx0 = Fx; k.rho = rho; k.ratio = k.ux / tL.Lx; k.sFx += Fx; k.sFy += Fy; const o = k.om + (k.Td - Fx * k.r) / k.I * hi, d = (k.Tb + k.rr) / k.I * hi, roll = k.Vx / k.r;
      // brakes and rolling drag are dry friction: they stop a wheel, they never push it
      k.om = abs(o) <= d ? 0 : o - sign(o) * d; if (k.on === false) k.om = 0; k.ang += k.om * hi; void roll;
    }
  }
  for (const k of wheels) {
    k.down = 0; if (k.N <= 0 || !flat) { k.slipV = 0; continue; } const Fx = k.sFx / NI, Fy = k.sFy / NI, su = k.su, rc = su.rc; k.Fx = Fx; k.Fy = Fy;
    const drag = (SURF[k.s] || SURF.road).drag * k.Vx * abs(k.Vx) + k.res * clamp(k.Vx * 9, -1, 1); force(S, k.t.x * (Fx - drag), k.t.y * (Fx - drag), k.t.z * (Fx - drag), k.P.x, k.P.y, k.P.z); force(S, k.b.x * Fy, k.b.y * Fy, k.b.z * Fy, k.P.x + u.x * rc, k.P.y + u.y * rc, k.P.z + u.z * rc);
    const sx = abs(k.om * k.r - k.Vx), past = clamp((k.rho - .85) / 1.6) * clamp((sx + abs(k.Vy)) / 2); k.slipV += (past - k.slipV) * min(1, h * 16); sm = max(sm, k.slipV); if (abs(k.om * k.r) > abs(k.Vx)) spun = max(spun, clamp((sx - 1) / 6) * past); k.wear += sx * h;
  }
  for (let a = 0; a < S.axles; a++) { const l = wheels[a * 2], r = wheels[a * 2 + 1], q = (l.Fy + r.Fy) * l.su.rc / (r.x - l.x); l.down = q; r.down = -q; }     // the part of the weight shift that goes through the linkage, not the springs
  S.slip += (sm - S.slip) * min(1, h * 12); S.spin = (S.spin || 0) + (spun - (S.spin || 0)) * min(1, h * 8);
  // ---- stability control brakes one wheel when the car turns more, or less, than the wheel asks for
  if (B.esc && S.on && V > 6) { const L = K.axleZ[1] - K.axleZ[0], ref = clamp(S.speed * Math.tan(S.steer) / (L * (1 + V * V / 900)), -S.mu * G / V, S.mu * G / V), e = yr - ref; S.escB = abs(e) > .14 ? { i: abs(yr) > abs(ref) || sign(yr) !== sign(ref) ? (e > 0 ? 1 : 0) : (ref > 0 ? 2 : 3), t: min(2600, (abs(e) - .14) * 9000) } : null; S.esc = S.escB ? 1 : max(0, S.esc - h * 4); } else S.escB = null;
  // ---- air
  const sp = hyp(v.x, v.y, v.z), ka = K.aero * sp; force(S, -v.x * ka, -v.y * ka, -v.z * ka, p.x, p.y + .1, p.z); T.x -= om.x * S.I.x * .02; T.y -= om.y * S.I.y * .02; T.z -= om.z * S.I.z * .02;
}
export function integrate(S, h) {
  const { F, T, Y, v, w, p, q } = S, fu = F.x * Y.x + F.y * Y.y + F.z * Y.z, k = fu * (1 / S.ms - 1 / S.m), ab = S.ab ||= vec(), al = S.al ||= vec(); ab.x = F.x / S.m + Y.x * k; ab.y = F.y / S.m + Y.y * k - G; ab.z = F.z / S.m + Y.z * k; al.x = al.y = al.z = 0; spin(S, T.x, T.y, T.z, 1, al);
  v.x += ab.x * h; v.y += ab.y * h; v.z += ab.z * h; w.x += al.x * h; w.y += al.y * h; w.z += al.z * h; const sp = hyp(w.x, w.y, w.z); if (sp > 14) { w.x *= 14 / sp; w.y *= 14 / sp; w.z *= 14 / sp; }
  felt(S, ab, h); move(S, h);
}
// what the people inside feel, in g, own frame: x right, y up (1 at rest), z back
export function felt(S, a, h) { const { X, Y, Z } = S, k = min(1, h * 28), ay = a.y + G, gx = (X.x * a.x + X.y * ay + X.z * a.z) / G, gy = (Y.x * a.x + Y.y * ay + Y.z * a.z) / G, gz = (Z.x * a.x + Z.y * ay + Z.z * a.z) / G; S.gx += (gx - S.gx) * k; S.gy += (gy - S.gy) * k; S.gz += (gz - S.gz) * k; }
export function move(S, h) {
  const { v, w, p, q } = S; p.x += v.x * h; p.y += v.y * h; p.z += v.z * h; const hx = w.x * h / 2, hy = w.y * h / 2, hz = w.z * h / 2, { x, y, z, w: r } = q;
  q.x = x + hx * r + hy * z - hz * y; q.y = y + hy * r + hz * x - hx * z; q.z = z + hz * r + hx * y - hy * x; q.w = r - hx * x - hy * y - hz * z; const l = 1 / hyp(q.x, q.y, q.z, q.w); q.x *= l; q.y *= l; q.z *= l; q.w *= l; frame(S);
}
