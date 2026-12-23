// The humanoid: footsteps that stay where they land, a body that sways over them, arms, hands, falling and getting up again.
import { V, Q, set, copy, qcopy, add, sub, mad, lerp, cross, norm, dot, len, dist, qmul, qrot, qrotI, qaxis, qypr, qslerp, qbasis, limb, limbRest, twoBone, noise, spring, ease, toward, clamp, mix, ss, wrap, TAU } from './math.js';
import { G as FALL } from '../fall.js';          // BODY: an evening may have another gravity
const UP = [0, 1, 0], t0 = V(), t1 = V(), t2 = V(), t3 = V(), K = V(), N = V(), q0 = Q(), q1 = Q(), q2 = Q(), DEEP = .0625, TOE = [0, -DEEP, -.118], HEEL = [0, -DEEP, .056], LAT = .105, SIDES = ['_R', '_L'];
const ctl = () => ({ pel: V(), pq: Q(), cq: Q(), hq: Q(), hand: [V(), V()], ep: [V(), V()], ank: [V(), V()], fq: [Q(), Q()], kp: [V(), V()], roll: [0, 0], wr: [0, 0], curl: [.35, .35] });
const mixC = (o, a, b, t) => { lerp(o.pel, a.pel, b.pel, t); for (const k of ['pq', 'cq', 'hq']) qslerp(o[k], a[k], b[k], t); for (let i = 0; i < 2; i++) { for (const k of ['hand', 'ep', 'ank', 'kp']) lerp(o[k][i], a[k][i], b[k][i], t); qslerp(o.fq[i], a.fq[i], b.fq[i], t); for (const k of ['roll', 'wr', 'curl']) o[k][i] = mix(a[k][i], b[k][i], t); } return o; };

// What hands can do. Points are given on the resting body: x right, y up from the ground, z back; h[0] is the right hand. k says how much the act owns that arm.
const A = (h, x, y, z, o = {}) => { h.k = 1; set(h.p, x, y, z); h.roll = o.roll || 0; h.wr = o.wr || 0; h.curl = o.curl ?? .3; h.point = o.point || 0; if (o.pole) copy(h.pole, o.pole); };
export const ACTS = {
  wave: { time: 2.6, f(t, h) { const u = Math.sin(t * 9.5); A(h[0], .36 + u * .13, 1.70 - Math.abs(u) * .02, -.20, { roll: -1.35, wr: .1, curl: .03, pole: [1, -.6, .2] }); } },
  point: { time: 0, f(t, h, R) { const y = clamp(R.lookYaw, -.9, 1.1), p = clamp(R.lookPitch, -.7, .6); A(h[0], .18 - Math.sin(y) * .52, 1.42 + Math.sin(p) * .52, -.55 * Math.cos(y) * Math.cos(p), { curl: .85, point: 1, roll: -.5, pole: [.5, -1, .3] }); } },
  grab: { time: 1.7, f(t, h, R) { const u = ss(0, .6, t) * (1 - ss(1.15, 1.6, t)), at = R.reach; A(h[0], mix(.25, at[0], u), mix(.95, at[1], u), mix(-.15, at[2], u), { curl: t < .7 ? .02 : .75, roll: -.3 }); if (t > .7 && !R.did) { R.did = 1; R.event('grab'); } } },
  raise: { time: 0, hold: 1, f(t, h) { A(h[0], .30 + Math.sin(t * .9) * .006, 1.78, -.10, { roll: -1.45, curl: .04, pole: [1, -.5, .2] }); } },
  hold: { time: 0, hold: 1, f(t, h, R) { const at = R.reach, y = clamp(at[1], .7, 1.5), z = clamp(at[2], -.75, -.3); A(h[0], clamp(at[0] + .06, -.2, .5), y, z, { curl: .8, roll: -.4 }); if (R.grip2) A(h[1], clamp(at[0] - .10, -.5, .2), y - .03, z, { curl: .8, roll: -.4 }); } },
  hood: { time: 3, f(t, h) { const u = Math.sin(t * 8) * .03; for (const s of [0, 1]) A(h[s], (s ? -1 : 1) * (.13 + u * .4), 1.72 + u, -.10, { curl: .7, roll: -.4, pole: [s ? -1 : 1, -.4, .1] }); } },
  drop: { time: .9, f(t, h) { A(h[0], .26, 1.02, -.36, { curl: t < .3 ? .7 : 0, roll: -.9 }); } },
  carry: { time: 0, hold: 1, f(t, h, R) { const w = R.carryW ?? .2, b = Math.sin(t * 3) * .004; A(h[0], w, 1.06 + b, -.34, { curl: .3, wr: .35, pole: [.7, -.4, 1] }); A(h[1], -w, 1.06 + b, -.34, { curl: .3, wr: .35, pole: [-.7, -.4, 1] }); } },
  salute: { time: 1.9, f(t, h) { A(h[0], .13, 1.76, -.15, { roll: -.7, curl: .02, wr: -.15, pole: [1, -.3, .1] }); } },
  shrug: { time: 1.5, f(t, h) { const u = ss(0, .3, t) * (1 - ss(1, 1.4, t)); A(h[0], .40, .95 + .22 * u, -.26, { roll: -2.1 * u, curl: .1, pole: [.8, -1, .6] }); A(h[1], -.40, .95 + .22 * u, -.26, { roll: -2.1 * u, curl: .1, pole: [-.8, -1, .6] }); } },
  knock: { time: 1.9, f(t, h) { const u = t < 1.4 ? Math.max(0, Math.sin(t * 13.5)) : 0; A(h[0], .17, 1.42, -.42 - .07 * u, { curl: .95, wr: .3 * u, roll: -.6 }); } },
  handsup: { time: 0, hold: 1, f(t, h) { for (const s of [0, 1]) A(h[s], (s ? -1 : 1) * .34, 1.70, -.16, { roll: -1.4, curl: .05, pole: [s ? -1 : 1, -.8, .1] }); } },
  hush: { time: 2.2, f(t, h) { A(h[0], .045, 1.60, -.24, { curl: .9, point: 1, roll: -.2, pole: [1, -.8, 0] }); } },
  lamp: { time: 0, hold: 1, f(t, h) { A(h[1], -.22, 1.30, -.42, { curl: .8, pole: [-.6, -1, .4] }); } },
  tap: { time: 1.5, f(t, h) { const u = Math.max(0, Math.sin(t * 11)); A(h[0], .125 + .02 * (1 - u), 1.74, -.05, { curl: .7, point: 1, pole: [1, -.4, .2] }); } },
  // small things people do when they wait
  scratch: { time: 2.3, f(t, h) { A(h[1], -.10 + Math.sin(t * 17) * .012, 1.79, .02 + Math.sin(t * 17) * .015, { curl: .45, pole: [-1, -.2, .3] }); } },
  lookhand: { time: 3.2, look: [.22, -.52], f(t, h) { A(h[0], .13, 1.33, -.33, { roll: -1.6 + Math.sin(t * 2.2) * .7, curl: .3 + .3 * Math.sin(t * 3.7), pole: [.7, -1, .2] }); } },
  rub: { time: 2.8, f(t, h) { const u = Math.sin(t * 13) * .022; A(h[0], .055, 1.24 + u, -.31, { curl: .15, wr: .5, pole: [1, -.3, .4] }); A(h[1], -.055, 1.24 - u, -.31, { curl: .15, wr: .5, pole: [-1, -.3, .4] }); } },
  hips: { time: 4.2, f(t, h) { for (const s of [0, 1]) A(h[s], (s ? -1 : 1) * .22, 1.02, -.02, { curl: .5, wr: -.7, pole: [s ? -1 : 1, .1, .55] }); } },
};
const FIDGETS = ['scratch', 'lookhand', 'rub', 'hips'];

export function createBiped(S, env, R) {
  const id = S.id, H = env.height, P = R.pose, O = k => S.O[id[k]], C = ctl(), C0 = ctl(), C1 = ctl(), CA = ctl(), CB = ctl();
  const L = [0, 1].map(i => { const s = SIDES[i], g = i ? -1 : 1, hip = O('thigh' + s), knee = O('shin' + s), an = O('ankle' + s), sh = O('upperarm' + s), el = O('elbow' + s), wr = O('wrist' + s), hinge = [.9659, 0, -.2588 * g];
    return { g, s, hip, sh, l1: dist(hip, knee), l2: dist(knee, an), a1: dist(sh, el), a2: dist(el, wr), rT: limbRest(sub(V(), knee, hip), [1, 0, 0]), rS: limbRest(sub(V(), an, knee), [1, 0, 0]), rU: limbRest(sub(V(), el, sh), hinge), rF: limbRest(sub(V(), wr, el), hinge), fa: norm(sub(V(), wr, O('forearm' + s))), a: sub(V(), el, sh), b: sub(V(), wr, el),
      thigh: id['thigh' + s], shin: id['shin' + s], ankle: id['ankle' + s], foot: id['foot' + s], hipA: id['hipA' + s], hipB: id['hipB' + s], shA: id['shoulderA' + s], shB: id['shoulderB' + s], up: id['upperarm' + s], elb: id['elbow' + s], fore: id['forearm' + s], wrist: id['wrist' + s], hand: id['hand' + s], fing: [0, 1, 2, 3].map(k => [id[`f${k}a` + s], id[`f${k}b` + s]]), th: [id['ta' + s], id['tb' + s]] }; });
  const REACH = (L[0].l1 + L[0].l2) * .9905, W = id.waist, W2 = id.waist2, CH = id.chest, NK = id.neck, HD = id.head, PE = id.pelvis, WH = id.whip, PO = S.O[PE], hipDy = L[0].hip[1] - PO[1];
  const foot = () => ({ ref: V(), yaw: 0, n: V(), from: V(), fyaw: 0, fn: V(), to: V(), tyaw: 0, tn: V(), sw: false, set: false, pit: 0, u: .5, load: .5, peak: 0 }), F = [foot(), foot()];
  const arm = () => ({ p: V(), v: V(), k: 0, roll: 0, wr: 0, curl: .3, point: 0, pole: V(), h: { k: 0, p: V(), roll: 0, wr: 0, curl: .3, point: 0, pole: V() } }), M = [arm(), arm()], hands = [M[0].h, M[1].h];
  const B = { phase: 0, lat: 0, y: 0, gy: null, lean: [0, 0], roll: [0, 0], cy: 0, hy: 0, hp: 0, hv: [0, 0], hvp: [0, 0], crouch: 0, sit: 0, whipX: [0, 0], whipZ: [0, 0], fid: 3 + R.rand() * 6, idle: 0, blend: 1, blendT: .3, actT: 0, act: null, limp: 0, stag: 0 };
  const L_ = { dolls: null, t: 0, rest: 0, from: 0, dir: 0 };

  const normalAt = (o, x, z) => { const e = .09; set(o, H(x - e, z) - H(x + e, z), 2 * e, H(x, z - e) - H(x, z + e)); return norm(o); };
  const onGround = (o, x, z) => set(o, x, H(x, z) + DEEP, z), align = (o, n, yaw) => { qaxis(q0, 0, 1, 0, yaw); cross(t0, UP, n); const s = len(t0), a = Math.atan2(s, n[1]); if (s < 1e-5) return qcopy(o, q0); qaxis(q1, t0[0] / s, t0[1] / s, t0[2] / s, a); return qmul(o, q1, q0); };
  function plant() { for (let i = 0; i < 2; i++) { const f = F[i], g = L[i].g, c = Math.cos(R.yaw), s = Math.sin(R.yaw); onGround(f.ref, R.pos.x + c * g * LAT, R.pos.z - s * g * LAT); f.yaw = R.yaw; normalAt(f.n, f.ref[0], f.ref[2]); f.sw = false; f.pit = 0; f.load = .5; } B.gy = null; B.phase = .3; }

  // ---- walking ----
  function walk(dt, C) {
    const st = R.style, sp = Math.hypot(R.vx, R.vz), fc = sp > .02 ? Math.max(0, (R.vx * -Math.sin(R.yaw) + R.vz * -Math.cos(R.yaw)) / sp) : 0, run = ss(2.0, 3.0, sp), fast = ss(2.8, 5, sp), cr = B.crouch, w = R.w, limp = B.limp;
    const T = mix(mix(clamp(1.0 - .15 * sp, .58, 1), clamp(1.18 - .25 * sp, .56, 1.18), st) * (1 - .12 * cr), mix(.60, .47, fast), run), be = mix(.62 + .05 * (1 - Math.min(1, sp)), mix(.35, .26, fast), run), hw = LAT * mix(1, 1.12, st * (1 - Math.min(1, sp))) * (1 + .35 * cr), pw = sp / Math.max(.25, sp + .15);
    const cx = -Math.sin(R.yaw), cz = -Math.cos(R.yaw), rx = -cz, rz = cx; let need = sp > .04 || Math.abs(w) > .07, first = -1, worst = 0, busy = F[0].sw || F[1].sw;
    if (!need && !busy) for (let i = 0; i < 2; i++) { const f = F[i], g = L[i].g, dx = R.pos.x + rx * g * hw - f.ref[0], dz = R.pos.z + rz * g * hw - f.ref[2], e = Math.hypot(dx, dz) / .085 + Math.abs(wrap(f.yaw - R.yaw)) / .26; if (e > 1 && e > worst) { worst = e; need = true; first = i; } }
    if (need && !busy && !B.going) { if (first < 0) first = Math.abs(w) > .1 ? (w > 0 ? 1 : 0) : (R.vx * rx + R.vz * rz) * 1 > .1 ? 0 : (R.vx * rx + R.vz * rz) < -.1 ? 1 : B.last ?? 0; B.phase = first ? be - .5 : be; B.phase -= Math.floor(B.phase); B.phase += 1e-6; } B.going = need;
    if (need || busy) B.phase = (B.phase + dt / T) % 1;
    const lift = mix(.055, .06, st) + .035 * Math.min(1.6, sp) + .05 * run + .07 * fast + .02 * cr, th = .24 * Math.min(1, sp / 1.2) * fc * mix(.45, 1, st), to = .62 * Math.min(1, sp / 1.3) * fc * mix(.45, 1, st);
    let ls = 0, lx = 0, gy = 0;
    for (let i = 0; i < 2; i++) { const f = F[i], g = L[i].g, p = (B.phase + i * .5) % 1;
      if (!f.sw && need && p >= be && p < be + (1 - be) * .6 && !(F[1 - i].sw && run < .05)) { f.sw = true; f.set = false; copy(f.from, f.ref); f.fyaw = f.yaw; copy(f.fn, f.n); B.last = 1 - i; }
      if (f.sw) { let s = (p - be) / (1 - be); if (p < be) s = 1; const tr = (1 - clamp(s)) * (1 - be) * T;
        if (!f.set) { const ty = R.yaw + w * (tr + be * T * .4), ah = tr + be * T * .5, tx = -Math.sin(ty), tz = -Math.cos(ty), jit = st * .012 * noise(R.time * 1.3, i + 7), x = R.pos.x + R.vx * ah - tz * g * hw + jit, z = R.pos.z + R.vz * ah + tx * g * hw + jit; f.to[0] = x; f.to[2] = z; f.to[1] = H(x, z) + DEEP; f.tyaw = ty - g * .06 * (.4 + st); if (s > .72) { f.set = true; normalAt(f.tn, x, z); if (f.tn[1] < .82) { f.tn[1] = .82; norm(f.tn); } } else copy(f.tn, UP); }
        const gx = f.to[0] - f.ref[0], gz = f.to[2] - f.ref[2], gap = Math.hypot(gx, gz), reach = 11 * dt;
        if (s >= 1 && gap > reach) { f.ref[0] += gx / gap * reach; f.ref[2] += gz / gap * reach; f.ref[1] = Math.max(f.ref[1] - 1.5 * dt, H(f.ref[0], f.ref[2]) + DEEP + .01); f.yaw += wrap(f.tyaw - f.yaw) * .3; f.u = 2; f.load = 0; }          // the plan changed under it (a sudden stop): hurry, but never jump
        else if (s >= 1) { copy(f.ref, f.to); f.yaw = f.tyaw; copy(f.n, f.tn); f.sw = false; f.u = 0; R.event('step', f.ref[0], f.ref[1] - DEEP, f.ref[2], clamp(.25 + sp * .3 + run * .3)); }
        else { const e = s * s * (3 - 2 * s), k = mix(e, s, .25), b = Math.sin(Math.PI * Math.pow(s, .82)); f.ref[0] = mix(f.from[0], f.to[0], k); f.ref[2] = mix(f.from[2], f.to[2], k); const hi = H(f.ref[0], f.ref[2]) + DEEP; f.ref[1] = Math.max(mix(f.from[1], f.to[1], k), hi - .01) + b * lift * (limp && i === R.hurtLeg ? .5 : 1); f.yaw = f.fyaw + wrap(f.tyaw - f.fyaw) * k; lerp(f.n, f.fn, f.tn, k); norm(f.n); f.u = 1 + s; f.pit = s < .45 ? -to * (1 - ss(0, .45, s)) : th * ss(.5, .95, s); f.load = 0; } }
      if (!f.sw) { const u = need || busy ? clamp(p / be) : .5; f.u = u; const pt = u < .16 ? th * (1 - u / .16) : u > .66 ? -to * ss(.66, 1, u) : 0; f.pit = need || busy ? pt : f.pit * (1 - ease(18, dt)); f.load += ((need || busy ? Math.min(1, u / .14, (1 - u) / .14 + .02) : .5) - f.load) * ease(30, dt); }
      // the sole turns round heel or toe, whichever is down
      align(C.fq[i], f.n, f.yaw); const piv = f.pit < 0 ? TOE : HEEL; qaxis(q2, 1, 0, 0, f.pit); qrot(t1, q2, piv); sub(t1, piv, t1); qrot(t1, C.fq[i], t1); add(C.ank[i], f.ref, t1); qmul(C.fq[i], C.fq[i], q2);
      ls += f.load; lx += f.load * ((f.ref[0] - R.pos.x) * rx + (f.ref[2] - R.pos.z) * rz); gy += (f.sw ? mix(f.from[1], f.to[1], f.u - 1) : f.ref[1]) * .5; }
    // body over the feet
    const shift = need ? 0 : st * (.042 * noise(R.time * .16, 3) + .012 * noise(R.time * .5, 4)), latT = (ls > .05 ? lx / ls : 0) * mix(.62, .5, st) * (1 - run * .5) + shift; B.lat += (latT - B.lat) * ease(9, dt); if (B.gy === null) { B.gy = gy; B.y = 0; } B.gy += (gy - B.gy) * ease(11, dt);
    const lp = spring(B.lean, clamp(-(R.af * .035) - (R.vf * mix(.045, .055, st)) - cr * .06, -.5, .35) + st * .012 * noise(R.time * .7, 5), mix(14, 9, st), mix(.9, .42, st), dt), lr = spring(B.roll, clamp(R.as * .03, -.25, .25) + w * R.vf * .05, mix(14, 9, st), mix(.9, .45, st), dt);
    const a = TAU * B.phase, amp = need || busy ? pw : 0, tw = .11 * st * amp * Math.cos(a), dip = -.05 * mix(.35, 1, st) * amp * Math.sin(a + .35); B.tw = (B.tw || 0) + (tw - (B.tw || 0)) * ease(12, dt); B.dip = (B.dip || 0) + (dip - (B.dip || 0)) * ease(12, dt);
    qypr(C.pq, R.yaw + B.tw, lp * .55 - cr * .12, B.dip + lr * .6); const lx2 = B.lat, back = cr * .07 - lp * .02;
    set(C.pel, R.pos.x + rx * lx2 - cx * back, 0, R.pos.z + rz * lx2 - cz * back);
    let y = B.gy + REACH + .006 - hipDy - mix(.040, .026, st) - .02 * Math.min(1, sp) * (1 - st) - cr * .30 + run * .035 * Math.cos(2 * a + .9) - limp * .05 * (F[R.hurtLeg || 0].load > .5 ? 1 : 0); let cap = 1e9;
    for (let i = 0; i < 2; i++) if (!F[i].sw || run < .2) { sub(t0, L[i].hip, PO); qrot(t0, C.pq, t0); const dx = C.ank[i][0] - C.pel[0] - t0[0], dz = C.ank[i][2] - C.pel[2] - t0[2], d2 = dx * dx + dz * dz; cap = Math.min(cap, C.ank[i][1] + Math.sqrt(Math.max(.04, REACH * REACH - d2)) - t0[1]); }
    y = Math.min(y, cap); const vy = B.y; B.y = B.yInit ? vy + (y - vy) * ease(24, dt) : y; B.yInit = true; C.pel[1] = Math.min(B.y, cap);
    // chest: turns against the hips, leans, follows the eyes when a person is inside
    const follow = clamp(R.lookYaw * mix(.12, .32, st) + (R.aim > 0 ? R.lookYaw * R.aim * .75 : 0), -1, 1); B.cy += (follow - B.cy) * ease(mix(6, 4.5, st), dt); qypr(C.cq, R.yaw + B.cy - B.tw * .9, lp * 1.1 - cr * .30 - (B.peek ? .05 : 0) + st * .012 * noise(R.time * .33, 9), -B.dip * .6 + lr + (R.peek || 0) * .35 + (B.shiftR || 0)); B.shiftR = shift * -.35;
    for (let i = 0; i < 2; i++) { const g = L[i].g; set(t0, Math.sin(F[i].yaw) * -1 + rx * g * (.10 + cr * .35), .12, -Math.cos(F[i].yaw) + rz * g * (.10 + cr * .35)); copy(C.kp[i], t0); }
    return { need: need || busy, a, amp, sp, run: run + fast * .5 };
  }

  // ---- where the head looks ----
  function head(dt, C, blind) {
    const st = R.style, wy = clamp(R.lookYaw + (blind ? Math.sin(R.time * 1.1) * .5 : 0), -1.75, 1.75), wp = clamp(R.lookPitch - (blind ? .25 : 0), -.75, .6);
    if (st < .5) { const r = 2.6 * dt; B.hy = toward(B.hy, wy, r); B.hp = toward(B.hp, wp, r * .7); B.hv[0] = B.hy; B.hv[1] = 0; B.hvp[0] = B.hp; B.hvp[1] = 0; } else { const j = .05 * noise(R.time * .9, 11) + .03 * noise(R.time * 2.7, 12); B.hy = spring(B.hv, wy + j, 10.5, .62, dt); B.hp = spring(B.hvp, wp + j * .5, 10.5, .66, dt); }
    const tilt = st * (.07 * noise(R.time * .4, 13) + clamp(B.hv[1] * .02, -.12, .12)); qypr(C.hq, R.yaw + B.hy, B.hp, tilt + (R.peek || 0) * .25); R.eyeYaw = R.yaw + B.hy; R.eyePitch = B.hp;
  }

  // ---- arms: every hand has a wanted place on the resting body ----
  const swing = (o, i, flex, abd, el) => { const l = L[i]; qaxis(q0, 0, 0, 1, abd * l.g); qaxis(q1, 1, 0, 0, flex); qmul(q0, q0, q1); qaxis(q1, 1, 0, 0, el); qrot(t0, q1, l.b); add(t0, t0, l.a); qrot(t0, q0, t0); return add(o, l.sh, t0); };
  function arms(dt, C, g) {
    const st = R.style; let act = R.actNow(); if (act !== B.act) { B.act = act; B.actT = 0; R.did = 0; } B.actT += dt; hands[0].k = hands[1].k = 0; const X = ACTS[act];
    if (X) { X.f(B.actT, hands, R); if (X.time && B.actT > X.time) { R.actDone(act); B.act = null; } if (X.look && R.fidget) { R.lookYaw = X.look[0]; R.lookPitch = X.look[1]; } }
    if (R.aim > .02) { const p = B.hp, c = Math.cos(p), s = Math.sin(p), pt = (h, x, y, z, k) => { if (h.k && k < .5) return; h.k = Math.max(h.k, 1); set(h.p, x, 1.40 + (y - 1.40) * c - z * s, z * c + (y - 1.40) * s); h.roll = 0; h.wr = 0; h.curl = .72; set(h.pole, x > 0 ? .75 : -.35, -1, .25); }, a = R.aim; pt(hands[0], .125, mix(1.12, 1.41, a), mix(-.20, -.30, a), a); pt(hands[1], mix(-.02, .035, a), mix(1.10, 1.43, a), mix(-.36, -.60, a), a); }
    for (let i = 0; i < 2; i++) { const m = M[i], h = m.h, l = L[i], opp = i ? g.a : g.a + Math.PI, aw = mix(.13, .42, st) * g.amp * (1 + g.run * .8), jig = st * (1 - g.amp) * .035 * noise(R.time * .35, 20 + i);
      swing(t2, i, mix(.10, .04, st) + g.run * .15 + aw * Math.cos(opp + .25) + jig, mix(.10, .07, st) + B.crouch * .1, mix(.42, .26, st) + g.run * .9 + aw * .35 * Math.max(0, Math.cos(opp)) + B.crouch * .4); if (R.dangling?.[i]) swing(t2, i, .02 + g.amp * .1 * Math.cos(opp), .02, .03);
      const k = m.k += clamp((h.k && !R.dangling?.[i] ? 1 : 0) - m.k, -dt * 3.6, dt * mix(3, 4, st)), e = k * k * (3 - 2 * k); if (h.k) copy(m.goal ||= V(), h.p); if (e > 0 && m.goal) { lerp(t2, t2, m.goal, e); const b = 4 * e * (1 - e) * clamp((m.goal[1] - 1.05) * 2); t2[2] -= .17 * b; t2[0] += l.g * .10 * b; } if (!m.on) { copy(m.p, t2); m.on = true; }
      if (st < .5 && h.k) { sub(t3, t2, m.p); const d = len(t3), sp = Math.min(d, 1.9 * dt); if (d > 1e-6) mad(m.p, m.p, t3, sp / d); set(m.v, 0, 0, 0); } else { const w = h.k ? 13 : 17, z = mix(1, .72, st); for (let q = 0; q < 3; q++) { const c = Math.max(1, Math.ceil(dt * 40)), hh = dt / c; for (let r = 0; r < c; r++) { m.v[q] += (w * w * (t2[q] - m.p[q]) - 2 * z * w * m.v[q]) * hh; m.p[q] += m.v[q] * hh; } } }
      m.roll += ((h.k ? h.roll : 0) - m.roll) * ease(9, dt); m.wr += ((h.k ? h.wr : 0) - m.wr) * ease(9, dt); const cu = h.k ? h.curl : mix(.42, .28 + .1 * noise(R.time * .6, 30 + i), st); m.curl = st < .5 ? toward(m.curl, cu, 2.2 * dt) : m.curl + (cu - m.curl) * ease(9, dt); m.point += ((h.k ? h.point : 0) - m.point) * ease(12, dt);
      set(t0, h.k && (h.pole[0] || h.pole[1] || h.pole[2]) ? h.pole[0] : .32 * l.g, h.k && (h.pole[0] || h.pole[1] || h.pole[2]) ? h.pole[1] : -.35, h.k && (h.pole[0] || h.pole[1] || h.pole[2]) ? h.pole[2] : 1); if (!m.pole[0] && !m.pole[2]) copy(m.pole, t0); sub(t1, m.p, l.sh); norm(t1); mad(t0, t0, t1, -dot(t0, t1)); const pl = len(t0); if (pl > .02) { lerp(m.pole, m.pole, t0, ease(9, dt) * Math.min(1, pl * 1.6)); mad(m.pole, m.pole, t1, -dot(m.pole, t1)); if (len(m.pole) < .25) { cross(t2, t1, t0); mad(m.pole, m.pole, t2, .3 / Math.max(.05, len(t2))); } norm(m.pole); }
      // from the resting body into the world, chest carries them
      qrot(C.ep[i], C.cq, m.pole); sub(t0, m.p, l.sh); const near = len(t0); if (near < .25) mad(t0, l.sh, t0, .25 / Math.max(.01, near)); else copy(t0, m.p); sub(t0, t0, S.O[CH]); qrot(t0, C.cq, t0); add(C.hand[i], chestAt(C), t0); C.roll[i] = m.roll * l.g; C.wr[i] = m.wr; C.curl[i] = m.curl; }
  }
  const ca = V(), chestAt = C => { sub(ca, S.O[CH], PO); qrot(ca, C.pq, ca); return add(ca, C.pel, ca); };
  const toChest = (o, x, y, z, C) => { set(o, x, y, z); sub(o, o, chestAt(C)); qrotI(o, C.cq, o); return add(o, o, S.O[CH]); };

  // ---- bones from the controls ----
  function solve(C, dt) {
    P.root(PE, C.pel, C.pq); qslerp(q2, C.pq, C.cq, .34); P.turn(W, q2); qslerp(q2, C.pq, C.cq, .67); P.turn(W2, q2); P.turn(CH, C.cq); qslerp(q2, C.cq, C.hq, .5); P.turn(NK, q2); P.turn(HD, C.hq);
    const ax = -R.af * .02 - R.vf * .03, az = R.as * .02; spring(B.whipX, ax + .03 * noise(R.time * 2.3, 40), 17, .10, dt); spring(B.whipZ, az + .03 * noise(R.time * 2.1, 41), 17, .10, dt); qypr(q2, 0, clamp(B.whipX[0] - B.lean[1] * .05, -.5, .5) * (.1 + .9 * R.sign) + (1 - ss(0, 1, R.sign)) * 2.98, clamp(B.whipZ[0], -.5, .5) * (.1 + .9 * R.sign)); P.local(WH, q2); if (id.pack !== undefined) P.follow(id.pack);
    for (let i = 0; i < 2; i++) { const l = L[i]; P.at(PE, l.hip, t1); twoBone(K, N, t1, C.ank[i], l.l1, l.l2, C.kp[i], 1); sub(t2, K, t1); limb(q2, l.rT, t2, N); qslerp(q0, C.pq, q2, .35); P.turn(l.hipA, q0); qslerp(q0, C.pq, q2, .72); P.turn(l.hipB, q0); P.turn(l.thigh, q2); sub(t2, C.ank[i], K); limb(q2, l.rS, t2, N); P.turn(l.shin, q2); qslerp(q0, q2, C.fq[i], .5); P.turn(l.ankle, q0); P.turn(l.foot, C.fq[i]);
      P.at(CH, l.sh, t1); twoBone(K, N, t1, C.hand[i], l.a1, l.a2, C.ep[i], -1); sub(t2, K, t1); limb(q2, l.rU, t2, N); qrotI(t3, C.cq, norm(copy(t3, t2))); const ab = clamp(Math.atan2(t3[0] * l.g, -t3[1] + .02), -.15, 1.4) * clamp(1.2 - Math.abs(t3[2])); qaxis(q0, 0, 0, 1, ab * l.g * .8); P.local(l.shA, q0); qmul(q0, C.cq, q0); qslerp(q0, q0, q2, .3); P.turn(l.shB, q0);
      P.at(l.shB, l.sh, t1); twoBone(K, N, t1, C.hand[i], l.a1, l.a2, C.ep[i], -1); sub(t2, K, t1); limb(q2, l.rU, t2, N); P.turn(l.up, q2); sub(t2, C.hand[i], K); limb(q2, l.rF, t2, N); P.turn(l.elb, q2); qaxis(q0, l.fa[0], l.fa[1], l.fa[2], C.roll[i]); P.local(l.fore, q0); qaxis(q0, 0, 0, l.g, -C.wr[i] * .4); P.local(l.wrist, q0); qaxis(q0, 0, 0, l.g, -C.wr[i] * .6); P.local(l.hand, q0);
      const c = C.curl[i], pt = M[i].point; for (let k = 0; k < 4; k++) { const e = (k === 0 ? c * (1 - pt) : c) * (1 + k * .06); qaxis(q0, 0, 0, -l.g, e * 1.35 - .05); P.local(l.fing[k][0], q0); qaxis(q0, 0, 0, -l.g, e * 1.55); P.local(l.fing[k][1], q0); } qaxis(q0, .5, -.6 * l.g, -.62 * l.g, c * .8); P.local(l.th[0], q0); qaxis(q0, 0, -.2 * l.g, -.98 * l.g, c * .7); P.local(l.th[1], q0); }
  }

  // ---- falling: a chain of balls and sticks takes over ----
  const NODE = { pel: 0, neck: 1, head: 2, sh: 3, el: 5, ha: 7, hi: 9, kn: 11, an: 13 }, RAD = [.13, .15, .13, .14, .14, .05, .05, .06, .06, .11, .11, .065, .065, .06, .06], D = { p: RAD.map(() => V()), o: RAD.map(() => V()), c: [] };
  function doll(ix, iy, iz, spin = 0) {
    const g = (k, b) => copy(D.p[k], P.P[b]); g(0, PE); g(1, NK); P.at(HD, [0, 1.76, -.02], D.p[2]); for (let i = 0; i < 2; i++) { const l = L[i]; g(3 + i, l.up); g(5 + i, l.elb); P.at(l.hand, [l.g * .24, .78, .02], D.p[7 + i]); g(9 + i, l.thigh); g(11 + i, l.shin); g(13 + i, l.ankle); }
    const hd = 1 / 120; D.p.forEach((p, k) => { const u = clamp((p[1] - (B.gy ?? p[1] - 1)) / 1.4, 0, 1.2); set(D.o[k], p[0] - (R.vx + ix * u) * hd, p[1] - (iy * u) * hd, p[2] - (R.vz + iz * u) * hd); });
    const j = (a, b, lo = 1, hi = 1) => { const d = dist(D.p[a], D.p[b]); return { a, b, lo: d * lo, hi: d * hi }; }; D.c = [[0, 1], [0, 3], [0, 4], [1, 3], [1, 4], [3, 4], [9, 10], [0, 9], [0, 10], [3, 9], [4, 10], [3, 10], [4, 9], [1, 9], [1, 10], [1, 2]].map(x => j(...x)); D.c.push({ a: 2, b: 3, lo: .22, hi: .5 }, { a: 2, b: 4, lo: .22, hi: .5 });
    for (let i = 0; i < 2; i++) { const l = L[i]; D.c.push({ a: 9 + i, b: 11 + i, lo: l.l1, hi: l.l1 }, { a: 11 + i, b: 13 + i, lo: l.l2, hi: l.l2 }, { a: 9 + i, b: 13 + i, lo: .34, hi: .85 }, { a: 3 + i, b: 5 + i, lo: l.a1, hi: l.a1 }, { a: 5 + i, b: 7 + i, lo: l.a2 + .07, hi: l.a2 + .07 }, { a: 3 + i, b: 7 + i, lo: .24, hi: .63 }, { a: 11, b: 12, lo: .14, hi: 2 }); }
    L_.t = 0; L_.rest = 0; L_.acc = 0; L_.hit = 0; L_.drag = 0; R.setState('falling');
  }
  function dollStep(dt) {
    L_.t += dt; L_.acc += Math.min(dt, .1); const h = 1 / 120; let v2 = 0, n = 0;
    while (L_.acc >= h) { L_.acc -= h; n++;
      D.p.forEach((p, k) => { const o = D.o[k], air = .9995; for (let q = 0; q < 3; q++) { const v = (p[q] - o[q]) * air; o[q] = p[q]; p[q] += v; } p[1] -= FALL * h * h; });
      for (let it = 0; it < 7; it++) { for (const c of D.c) { const a = D.p[c.a], b = D.p[c.b], d = dist(a, b) || 1e-6, w = d < c.lo ? c.lo : d > c.hi ? c.hi : 0; if (!w) continue; const k = (d - w) / d * .5; for (let q = 0; q < 3; q++) { const m = (b[q] - a[q]) * k; a[q] += m; b[q] -= m; } }
        for (let i = 0; i < 2; i++) { bend(9 + i, 11 + i, 13 + i, 1, .5); bend(3 + i, 5 + i, 7 + i, -1, .4); }                 // knees and elbows only fold one way
        D.p.forEach((p, k) => { const g = H(p[0], p[2]) + RAD[k]; if (p[1] < g) { const o = D.o[k], deep = g - p[1], vy = o[1] - p[1]; p[1] = g; if (vy > .012 && L_.hit < 6 && it === 0) { L_.hit++; R.event('fall', p[0], g - RAD[k], p[2], clamp(vy / h / 5)); } const f = clamp(.35 + deep * 20, 0, .8); o[0] += (p[0] - o[0]) * f; o[2] += (p[2] - o[2]) * f; o[1] = p[1]; } }); }
    }
    if (n) { D.p.forEach((p, k) => { const o = D.o[k]; v2 = Math.max(v2, ((p[0] - o[0]) ** 2 + (p[1] - o[1]) ** 2 + (p[2] - o[2]) ** 2) / (h * h)); }); L_.rest = v2 < .06 ? L_.rest + dt : 0; }
    fromDoll(C); if (R.state === 'falling' && (L_.rest > .35 || L_.t > 4.5)) { R.setState('down'); L_.still = 0; }
    // the walker's place follows the body so that it stands up where it lies
    R.pos.x = D.p[0][0]; R.pos.z = D.p[0][2]; R.vx = R.vz = 0; R.pos.y = H(R.pos.x, R.pos.z);
  }
  function bend(a, k, b, s, w) { const A_ = D.p[a], K_ = D.p[k], B_ = D.p[b]; sub(t0, D.p[a === 9 || a === 3 ? a : a - 1], D.p[a === 9 || a === 3 ? a + 1 : a]); norm(t0); sub(t1, D.p[1], D.p[0]); cross(t2, t0, t1); norm(t2); for (let q = 0; q < 3; q++) t3[q] = K_[q] - (A_[q] + B_[q]) / 2; const d = dot(t3, t2) * s; if (d > -.008) { const m = (d + .008) * w * s; for (let q = 0; q < 3; q++) { K_[q] -= t2[q] * m; A_[q] += t2[q] * m * .5; B_[q] += t2[q] * m * .5; } } }   // t2 points out of the back
  const X = V(), Y = V(), Z = V(), body = (o, l, r, lo, hi) => { norm(sub(Y, hi, lo)); sub(X, r, l); mad(X, X, Y, -dot(X, Y)); norm(X); cross(Z, X, Y); return qbasis(o, X, Y, Z); };
  function fromDoll(C) {
    body(C.pq, D.p[10], D.p[9], D.p[0], D.p[1]); copy(C.pel, D.p[0]); body(C.cq, D.p[4], D.p[3], D.p[0], D.p[1]); sub(t0, D.p[2], D.p[1]); norm(t0); qrot(X, C.cq, [1, 0, 0]); mad(X, X, t0, -dot(X, t0)); norm(X); cross(Z, X, t0); qbasis(C.hq, X, t0, Z);
    for (let i = 0; i < 2; i++) { const sh = D.p[3 + i], el = D.p[5 + i], ha = D.p[7 + i], hi = D.p[9 + i], kn = D.p[11 + i], an = D.p[13 + i], f = L[i].a2 / (L[i].a2 + .07); lerp(C.hand[i], el, ha, f); for (let q = 0; q < 3; q++) { C.ep[i][q] = el[q] - (sh[q] + ha[q]) / 2; C.kp[i][q] = kn[q] - (hi[q] + an[q]) / 2; } qrot(t0, C.pq, [0, 0, 1]); mad(C.ep[i], C.ep[i], t0, .03); mad(C.kp[i], C.kp[i], t0, -.03); copy(C.ank[i], an);
      sub(Y, kn, an); norm(Y); copy(Z, C.kp[i]); Z[0] *= -1; Z[1] *= -1; Z[2] *= -1; mad(Z, Z, Y, -dot(Z, Y)); norm(Z); cross(X, Y, Z); qbasis(C.fq[i], X, Y, Z); qaxis(q0, 1, 0, 0, -.35); qmul(C.fq[i], C.fq[i], q0); C.curl[i] = .4; C.roll[i] = 0; C.wr[i] = .1; }
  }

  // ---- getting up: hands and knees, one foot forward, push ----
  const place = (o, yaw, x, y, z, abs) => { const s = Math.sin(yaw), c = Math.cos(yaw), px = R.pos.x + c * x + s * z, pz = R.pos.z - s * x + c * z; return set(o, px, (abs ? 0 : H(px, pz)) + y, pz); };
  function key(C, n, yaw) { // x right, z back, heights above the ground
    const g = (o, x, y, z) => place(o, yaw, x, y, z), dir = (o, x, y, z) => { const s = Math.sin(yaw), c = Math.cos(yaw); return set(o, c * x + s * z, y, -s * x + c * z); }, m = R.missLeg;
    const T = [ // pelvis y,z,pitch | chest pitch | head pitch | hands x,y,z | feet R x,y,z,pitch | L
      [[.50, .10, -1.15], -1.35, -.5, [.24, .07, -.62], [.12, .10, .62, -1.1], [-.12, .10, .62, -1.1]],
      [[.50, .10, -.75], -1.15, -.35, [.23, .07, -.50], [.13, DEEP, -.16, 0], [-.12, .11, .55, -1.0]],
      [[.62, .02, -.45], -.80, -.2, [.20, .40, -.34], [.12, DEEP, -.14, 0], [-.11, .10, .30, -.55]],
      [[.82, .00, -.18], -.32, 0, [.26, .82, -.18], [.11, DEEP, -.07, 0], [-.11, DEEP, .05, -.05]]][n];
    g(C.pel, 0, T[0][0], T[0][1]); qypr(C.pq, yaw, T[0][2]); qypr(C.cq, yaw, T[1]); qypr(C.hq, yaw + (n < 2 ? .1 : 0), T[2]);
    for (let i = 0; i < 2; i++) { const s = L[i].g, f = T[4 + i]; g(C.hand[i], T[3][0] * s, T[3][1], T[3][2] + (n === 1 && !i ? .06 : 0)); dir(C.ep[i], .5 * s, .1, 1); g(C.ank[i], f[0], f[1], f[2]); qypr(C.fq[i], yaw, f[3]); dir(C.kp[i], .15 * s, n < 2 ? -.6 : .2, -1); C.roll[i] = 0; C.wr[i] = n < 2 ? -1.0 : 0; C.curl[i] = n < 2 ? .05 : .3; }
    return C;
  }
  const KT = [.42, .62, .55, .55, .5];
  function rise() { copyC(C0, C); L_.k = 0; L_.t = 0; qrot(t0, C.pq, [0, 1, 0]); qrot(t1, C.pq, [0, 0, -1]); const face = t1[1] < 0; L_.yaw = Math.hypot(t0[0], t0[2]) > .3 ? Math.atan2(-t0[0], -t0[2]) : R.yaw; if (!face && Math.abs(t1[1]) > .4) L_.yaw += 0; R.yaw = L_.yaw; R.setState('rising'); }
  const copyC = (o, a) => mixC(o, a, a, 0);
  function riseStep(dt) {
    const st = R.style; L_.t += dt / (KT[L_.k] * mix(.9, 1.25, st)); const u = Math.min(1, L_.t), e = st < .5 ? u * u * (3 - 2 * u) : clamp(u * u * (3 - 2 * u) + .05 * Math.sin(u * 9) * (1 - u));
    if (L_.k < 4) mixC(C, C0, key(C1, L_.k, L_.yaw), e); else { stand(C1); mixC(C, C0, C1, e); }
    if (u >= 1) { copyC(C0, C); L_.t = 0; if (L_.k < 2 || L_.k === 3) R.event(L_.k === 1 ? 'step' : 'servo', R.pos.x, R.pos.y, R.pos.z, .5); if (++L_.k > 4) { settle(C); R.setState('up'); } }
  }
  function stand(C) { const yaw = L_.yaw ?? R.yaw; for (let i = 0; i < 2; i++) { const g = L[i].g; place(C.ank[i], yaw, g * LAT, DEEP, -.02); normalAt(t1, C.ank[i][0], C.ank[i][2]); align(C.fq[i], t1, yaw); place(t0, yaw, .1 * g, 0, -1, true); set(C.kp[i], t0[0] - R.pos.x, .12, t0[2] - R.pos.z); } place(C.pel, yaw, 0, REACH + DEEP - hipDy - .03, 0); qypr(C.pq, yaw, -.03); qypr(C.cq, yaw, -.05); qypr(C.hq, yaw, 0); for (let i = 0; i < 2; i++) { const l = L[i]; swing(t2, i, .06, .08, .35); sub(t0, t2, S.O[CH]); qrot(t0, C.cq, t0); add(C.hand[i], chestAt(C), t0); place(t0, yaw, .3 * l.g, 0, 1, true); set(C.ep[i], t0[0] - R.pos.x, -.35, t0[2] - R.pos.z); C.curl[i] = .3; C.roll[i] = C.wr[i] = 0; } }
  // take over the walking machinery from a given pose
  function settle(C) { for (let i = 0; i < 2; i++) { const f = F[i]; onGround(f.ref, C.ank[i][0], C.ank[i][2]); f.yaw = R.yaw; normalAt(f.n, f.ref[0], f.ref[2]); f.sw = false; f.pit = 0; f.load = .5; M[i].on = false; } B.gy = null; B.yInit = false; B.lat = 0; B.hy = B.hv[0] = 0; B.hv[1] = 0; B.hp = B.hvp[0] = 0; B.cy = 0; blendFrom(C, .35); }
  function blendFrom(C, t) { copyC(CA, C); B.blend = 0; B.blendT = t; }

  // ---- the link is gone: knees fold, it sits down on its heels and hangs its head ----
  function sitPose(C, k) { // k 0..1
    const cx = -Math.sin(R.yaw), cz = -Math.cos(R.yaw), rx = -cz, rz = cx, fx = (F[0].ref[0] + F[1].ref[0]) / 2, fz = (F[0].ref[2] + F[1].ref[2]) / 2, back = .30, px = fx - cx * back, pz = fz - cz * back;
    set(C.pel, px, H(px, pz) + .185, pz); qypr(C.pq, R.yaw + .05, .22, .02); qypr(C.cq, R.yaw + .10, -.42, .05); qypr(C.hq, R.yaw + .16, -.95, .10);
    for (let i = 0; i < 2; i++) { const g = L[i].g, f = F[i]; copy(C.ank[i], f.ref); align(C.fq[i], f.n, f.yaw); set(C.kp[i], cx + rx * g * .42, .8, cz + rz * g * .42); const hx = px + rx * g * .30 + cx * .10, hz = pz + rz * g * .30 + cz * .10; set(C.hand[i], hx, H(hx, hz) + .16, hz); set(C.ep[i], rx * g * .5 - cx * .7, .1, rz * g * .5 - cz * .7); C.curl[i] = .5; C.roll[i] = 0; C.wr[i] = .2; } return C;
  }
  // ---- one leg gone: it pulls itself along on its hands ----
  function crawl(dt) {
    const sp = Math.min(.32, Math.hypot(R.vx, R.vz)), yaw = R.yaw, cx = -Math.sin(yaw), cz = -Math.cos(yaw), rx = -cz, rz = cx; B.cph = ((B.cph || 0) + dt * (sp > .02 ? .45 + sp : .0)) % 1; const wob = Math.sin(B.cph * TAU);
    set(C1.pel, R.pos.x, H(R.pos.x, R.pos.z) + .17, R.pos.z); qypr(C1.pq, yaw + wob * .10, -1.42, wob * .12); qypr(C1.cq, yaw - wob * .14, -1.18, -wob * .14); qypr(C1.hq, yaw + B.hy * .7, -.1 + B.hp * .5);
    for (let i = 0; i < 2; i++) { const g = L[i].g, p = (B.cph + i * .5) % 1, h = B.ch ||= [V(), V()], reach = p < .35; if (reach || !h[i][0]) { const e = ss(0, .35, p), fw = .62 + .22 * e, x = R.pos.x + cx * fw + rx * g * .24, z = R.pos.z + cz * fw + rz * g * .24, y = H(x, z) + .07 + .10 * Math.sin(e * Math.PI); if (!h[i][0]) set(h[i], x, y, z); else lerp(h[i], h[i], set(t0, x, y, z), ease(12, dt)); } if (Math.hypot(h[i][0] - R.pos.x, h[i][2] - R.pos.z) > 1.1) h[i][0] = 0; copy(C1.hand[i], h[i][0] ? h[i] : t0); set(C1.ep[i], rx * g - cx * .2, .35, rz * g - cz * .2); C1.curl[i] = reach ? .1 : .5; C1.wr[i] = -.6; C1.roll[i] = 0;
      const lag = .82, k = i === R.missLeg ? 0 : Math.max(0, wob) * .22, x = R.pos.x - cx * (lag - k) + rx * g * (.13 + k * .5), z = R.pos.z - cz * (lag - k) + rz * g * (.13 + k * .5); set(C1.ank[i], x, H(x, z) + .09, z); qypr(C1.fq[i], yaw + g * -.3, -1.35); set(C1.kp[i], rx * g * .8, -.5, rz * g * .8); if (i === R.missLeg) { set(C1.ank[i], R.pos.x - cx * .86 + rx * g * .16, H(R.pos.x - cx * .5, R.pos.z - cz * .5) + .15, R.pos.z - cz * .86 + rz * g * .16); set(C1.kp[i], rx * g, .15, rz * g); } }
    if (B.blend < 1) { B.blend = Math.min(1, B.blend + dt / B.blendT); mixC(C, CA, C1, ss(0, 1, B.blend)); } else copyC(C, C1); head(dt, CB);
  }

  function update(dt) {
    const s = R.state; B.crouch += (clamp(R.stance === 'crouch' ? 1 : R.stance === 'dock' ? .10 : 0) - B.crouch) * ease(R.style > .5 ? 4.5 : 7, dt); if (!F[0].ref[0] && !F[0].ref[2] && !F[1].ref[0]) plant();
    if (s === 'falling' || s === 'down') { if (s === 'falling' || L_.still < .5 || R.kicked) { R.kicked = false; dollStep(dt); L_.still += dt; } solve(C, dt); return; }
    if (s === 'rising') { riseStep(dt); solve(C, dt); return; }
    if (R.missLeg !== undefined) { if (!B.crawling) { B.crawling = true; blendFrom(C, .9); qrot(t0, C.pq, [0, 1, 0]); if (Math.hypot(t0[0], t0[2]) > .3) R.yaw = Math.atan2(-t0[0], -t0[2]); } crawl(dt); solve(C, dt); return; }
    const sitting = R.stance === 'sit' || R.stance === 'lie' || R.link === 'lost' && R.canSit !== false;
    if (sitting || B.sit > 0) {
      const was = B.sit; if (sitting && !B.sit) { copyC(CA, C); B.blend = 1; for (const f of F) if (f.sw) { onGround(f.ref, f.ref[0], f.ref[2]); normalAt(f.n, f.ref[0], f.ref[2]); f.sw = false; } R.event('servo', R.pos.x, R.pos.y + 1, R.pos.z, .7); }
      B.sit = clamp(B.sit + (sitting ? dt / 1.9 : -dt / 1.7)); R.setState(B.sit >= 1 ? 'sitting' : sitting ? 'sitting' : 'rising0'); sitPose(C1, 1);
      const u = B.sit, e = sitting ? (u < .12 ? 0 : u < .5 ? .55 * ss(.12, .5, u) : u < .62 ? .55 : .55 + .45 * ((u - .62) / .38) ** 1.7) : ss(0, 1, u); if (was < 1 && B.sit >= 1) R.event('fall', C1.pel[0], C1.pel[1] - .15, C1.pel[2], .45);
      if (!sitting && !B.up) { B.up = true; stand2(CA); } if (sitting) B.up = false; mixC(C, CA, C1, e); const arc = Math.sin(Math.PI * e) * .10; C.pel[0] += Math.sin(R.yaw) * arc; C.pel[2] += Math.cos(R.yaw) * arc; if (B.sit <= 0) { B.up = false; settle(C); R.setState('up'); }
      solve(C, dt); return;
    }
    if (R.state !== 'up') R.setState('up');
    if (R.style > .5 && R.link === 'ridden' && Math.hypot(R.vx, R.vz) < .05 && !R.wantAct && R.aim < .05) { B.fid -= dt; if (B.fid < 0) { B.fid = 5 + R.rand() * 11; R.fidget = FIDGETS[Math.floor(R.rand() * FIDGETS.length)]; } } else R.fidget = null;
    const tgt = B.blend < 1 ? C1 : C, g = walk(dt, tgt); head(dt, tgt, R.blind); arms(dt, tgt, g);
    if (B.blend < 1) { B.blend = Math.min(1, B.blend + dt / B.blendT); mixC(C, CA, C1, ss(0, 1, B.blend)); }
    solve(C, dt); R.servo = Math.max(R.servo, clamp(g.sp * .5 + Math.abs(R.w) * .3 + (g.need ? .2 : 0)));
  }
  const stand2 = C => { L_.yaw = R.yaw; const x = R.pos.x, z = R.pos.z; R.pos.x = (F[0].ref[0] + F[1].ref[0]) / 2; R.pos.z = (F[0].ref[2] + F[1].ref[2]) / 2; stand(C); for (let i = 0; i < 2; i++) { copy(C.ank[i], F[i].ref); align(C.fq[i], F[i].n, F[i].yaw); } };
  return { update, plant, feet: F, ctl: C, state: B, doll, dolls: D, rise, toChest: (o, p) => toChest(o, p.x, p.y, p.z, C),
    shoveDoll(ix, iy, iz) { D.o.forEach((o, k) => { if (k < 5) { o[0] -= ix / 120; o[1] -= iy / 120; o[2] -= iz / 120; } }); R.kicked = true; L_.still = 0; },
    eyes(p, d) { P.at(HD, [.012, 1.757, -.165], p); qrot(d, P.R[HD], [0, 0, -1]); },
    hand(i, p, q) { P.at(L[i].hand, [L[i].g * .222, .745, .022], p); qcopy(q, P.R[L[i].hand]); } };
}
