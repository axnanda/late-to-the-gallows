// The moving skeleton of one person. No three.js objects in here, just numbers.
// Space: the person's own frame in metres, x right, y up, -z ahead, origin between the feet (or at the hip when sitting).
// Every bone's rotation is stored as its change from the standing bind pose, so a bone at rest has the identity rotation.
import { G as FALL } from './fall.js';          // BODY: an evening may have another gravity
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const PI = Math.PI, damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), ease = t => t * t * (3 - 2 * t), seg = (t, a, b) => ease(clamp((t - a) / (b - a), 0, 1));

// ---- small maths, results go into the first argument ----
const v3 = () => [0, 0, 0], q4 = () => [0, 0, 0, 1];
const set = (o, x, y, z) => { o[0] = x; o[1] = y; o[2] = z; return o; }, setq = (o, x, y, z, w) => { o[0] = x; o[1] = y; o[2] = z; o[3] = w; return o; };
const sub = (o, a, b) => set(o, a[0] - b[0], a[1] - b[1], a[2] - b[2]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = a => Math.sqrt(dot(a, a));
const cross = (o, a, b) => set(o, a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]);
const unit = a => { const l = len(a) || 1; a[0] /= l; a[1] /= l; a[2] /= l; return a; };
const mul = (o, a, b) => { const ax = a[0], ay = a[1], az = a[2], aw = a[3], bx = b[0], by = b[1], bz = b[2], bw = b[3]; return setq(o, aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz); };
const rot = (o, q, v) => { const x = v[0], y = v[1], z = v[2], qx = q[0], qy = q[1], qz = q[2], w = q[3], tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x); return set(o, x + w * tx + qy * tz - qz * ty, y + w * ty + qz * tx - qx * tz, z + w * tz + qx * ty - qy * tx); };
const inv = (o, q) => setq(o, -q[0], -q[1], -q[2], q[3]);
const nq = q => { const l = Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]) || 1; q[0] /= l; q[1] /= l; q[2] /= l; q[3] /= l; return q; };
const axis = (o, a, t) => { const s = Math.sin(t / 2); return setq(o, a[0] * s, a[1] * s, a[2] * s, Math.cos(t / 2)); };
const rx = (o, t) => setq(o, Math.sin(t / 2), 0, 0, Math.cos(t / 2)), ry = (o, t) => setq(o, 0, Math.sin(t / 2), 0, Math.cos(t / 2)), rz = (o, t) => setq(o, 0, 0, Math.sin(t / 2), Math.cos(t / 2));
const mix = (o, a, b, t) => { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -t : t, u = 1 - t; return nq(setq(o, a[0] * u + b[0] * s, a[1] * u + b[1] * s, a[2] * u + b[2] * s, a[3] * u + b[3] * s)); };
const A1 = v3(), A2 = v3(), A3 = v3(), A4 = v3(), Q1 = q4(), Q2 = q4(), Q3 = q4();
// rotation that takes the pair (direction a0, side h0) onto (a1, h1); all unit, each pair at right angles
function frame(o, a0, h0, a1, h1) {
  const c = dot(a0, a1); if (c < -.9999) axis(Q1, h0, PI); else { cross(A1, a0, a1); nq(setq(Q1, A1[0], A1[1], A1[2], 1 + c)); }
  rot(A2, Q1, h0); cross(A1, A2, h1); axis(Q2, a1, Math.atan2(dot(A1, a1), dot(A2, h1))); return nq(mul(o, Q2, Q1));
}
const ortho = (h, a) => { const d = dot(h, a); h[0] -= a[0] * d; h[1] -= a[1] * d; h[2] -= a[2] * d; return unit(h); };

const PELVIS = 0, SPINE = 1, SPINE1 = 2, SPINE2 = 3, NECK = 4, HEAD = 5, CLAV = [6, 10], ARM = [7, 11], FORE = [8, 12], HAND = [9, 13], THIGH = [14, 18], CALF = [15, 19], FOOT = [16, 20], TOE = [17, 21], JAW = 22, EYE = [23, 24], LID = [25, 26], FINGER = [27, 42];
// finger bend in radians, thumb to little finger, three joints each
export const HANDS = {
  rest: [[.05, .15, .15], [.18, .3, .2], [.25, .38, .25], [.3, .42, .28], [.34, .45, .3]],
  trigger: [[.8, -.75, -.45], [.32, .75, .45], [.95, 1.15, .7], [1.0, 1.2, .75], [1.05, 1.2, .75]],
  hold: [[.1, .2, .2], [.78, .78, .5], [.8, .84, .5], [.82, .9, .5], [.85, .9, .5]],
  fist: [[.4, .5, .4], [1.1, 1.3, .8], [1.15, 1.3, .8], [1.2, 1.3, .8], [1.2, 1.3, .8]],
  wheel: [[.3, .3, .2], [.95, 1.05, .7], [1.0, 1.05, .7], [1.0, 1.1, .7], [1.05, 1.1, .7]],
  flat: [[.1, .1, .1], [.12, .15, .1], [.12, .15, .1], [.14, .15, .1], [.16, .18, .1]],
  // for tools and small work
  grip: [[.55, .35, .35], [1.0, 1.2, .7], [1.05, 1.22, .7], [1.1, 1.22, .7], [1.12, 1.2, .7]], open: [[-.12, .05, .05], [-.05, .1, .08], [-.04, .1, .08], [-.02, .12, .08], [0, .14, .1]], press: [[.12, .1, .1], [.2, .16, .08], [.18, .16, .08], [.2, .18, .08], [.24, .2, .1]],
  // the thumb has two more numbers: how far its root swings across the palm, and how far it turns
  pinch: [[0, 0, .02, -.21, -.28], [.39, 1.02, .7], [.46, 1.02, .66], [.5, 1.0, .62], [.52, .98, .6]], pen: [[.02, 0, .02, -.15, -.3], [.55, .83, .56], [.62, .95, .6], [.85, 1.1, .7], [1.0, 1.15, .7]], slab: [[.06, .10, .10, .12, 0], [-.12, -.05, .02], [-.13, -.06, .02], [-.12, -.06, .02], [-.08, -.04, .02]], cradle: [[.3, .25, .15], [.42, .5, .35], [.5, .62, .42], [.55, .68, .45], [.6, .72, .5]],
  claw: [[.2, .25, .25], [.35, .75, .55], [.35, .8, .55], [.38, .8, .55], [.4, .8, .55]], point: [[.6, .5, .4], [.08, .1, .08], [1.05, 1.25, .75], [1.1, 1.25, .75], [1.1, 1.25, .75]], can: [[.35, .3, .25], [.55, .62, .45], [.58, .66, .45], [.62, .68, .45], [.66, .7, .45]], limp: [[.12, .2, .2], [.3, .45, .3], [.36, .5, .32], [.42, .55, .35], [.46, .55, .35]],
};
// A fist closed round a handle of that radius (metres), worked out from the bones: each finger bends until it touches.
const GRIPS = [[.006, [[0, 0, 0, -.1, .3], [.71, 1.09, 1.11], [1.0, 1.25, 1.12], [.87, 1.09, .98], [.73, .92, .87]]], [.011, [[0, 0, 0, -.06, .15], [.58, .72, 1.11], [.81, 1.02, .97], [.72, .89, .69], [.54, .67, .68]]], [.016, [[.04, .02, 0, 0, 0], [.46, .58, .92], [.68, .85, .75], [.59, .74, .46], [.41, .52, .5]]], [.022, [[.08, .12, 0, .04, 0], [.36, .45, .7], [.56, .7, .57], [.49, .61, .38], [.3, .38, .38]]], [.029, [[.32, .02, 0, .07, .01], [.3, .37, .43], [.46, .57, .45], [.4, .5, .31], [.22, .27, .31]]], [.037, [[.48, .02, 0, .13, .07], [.23, .29, .34], [.37, .47, .29], [.31, .39, .24], [.14, .18, .25]]], [.046, [[.63, .03, 0, .17, .15], [.18, .23, .14], [.31, .38, .24], [.26, .33, .2], [.09, .11, .17]]]];
export function gripSet(r) { let i = 0; while (i < GRIPS.length - 2 && r > GRIPS[i + 1][0]) i++; const [r0, a] = GRIPS[i], [r1, b] = GRIPS[i + 1], t = clamp((r - r0) / (r1 - r0), 0, 1); return a.map((f, j) => f.map((v, k) => v + (b[j][k] - v) * t)); }
export const PALM = .0245; // from the hand's bone line to the skin of the palm
HANDS.grip = gripSet(.014);
// ---- what hands can do. Each entry gives, for one side (m = -1 left, 1 right), a place, the way the fingers point, the way the palm looks and a finger set.
// 'v' places are metres in front of the eyes (x right, y up, z back) and turn with the view; 'b' places are on a bone, for looking after your own body.
// t is a phase the caller may set (0..1, one stroke of the action); left alone it runs by itself.
const HOLDS = { grip: 1, can: 1, fist: 1, cradle: 1, slab: 1, pinch: 1, pen: 1 }; // fingers that take the shape of what they hold
const wave = t => Math.sin(t * PI * 2), hump = (t, a, b, c, d) => clamp((t - a) / (b - a), 0, 1) * (1 - clamp((t - c) / (d - c), 0, 1)), V = (p, d, n, f, x) => ({ p, d, n, f, ...x });
export const HAND_POSES = {
  empty: { v: (m, t, T) => V([m * .18, -.225 + Math.sin(T * 1.6 + m) * .004, -.38], [-m * .35, .12, -1], [-m * .75, -.65, 0], 'rest') },
  ready: { v: (m, t, T) => V([m * .15, -.155 + Math.sin(T * 1.6 + m) * .004, -.40], [-m * .3, .5, -1], [-m * .8, -.3, -.4], 'open') },
  phone: { per: 1.7, side: -1, v: (m, t) => V([-.035, -.075, -.26], [.55, .83, -.10], [.10, .20, .97], 'slab', { thumb: [.06 + .1 * hump(t, .1, .2, .24, .34), .10 + .25 * hump(t, .1, .2, .24, .34) + .2 * hump(t, .55, .62, .66, .76), .1, .12 + .42 * hump(t, .1, .2, .24, .34) + .30 * hump(t, .55, .62, .66, .76), 0] }) },
  phone2: { per: 1.1, v: (m, t) => m < 0 ? V([-.035, -.075, -.28], [.55, .83, -.10], [.10, .20, .97], 'slab') : V([.075, -.095 + .014 * hump(t, .2, .4, .45, .6), -.225 - .02 * hump(t, .2, .4, .45, .6)], [-.62, .5, -.62], [-.45, -.35, -.6], 'point') },
  notebook: { per: 2.3, lead: -1, v: (m, t) => m < 0 ? V([-.075, -.135, -.33], [.80, .42, -.45], [.05, .72, .62], 'slab') : V([.050 + .032 * (t * 2 % 1) + wave(t * 9) * .004, -.105 + wave(t * 11) * .003 - .012 * Math.floor(t * 2), -.31], [-.62, .12, -.75], [-.62, -.68, .1], 'pen') },
  map: { v: (m, t, T) => V([m * .205, -.125 + Math.sin(T * .9 + m) * .003, -.39], [-m * .30, .75, -.55], [-m * .85, .10, .40], 'pinch') },
  binos: { v: m => V([m * .068, -.035, -.115], [-m * .28, .82, -.5], [-m * .93, -.2, -.25], 'can') },
  stick: { side: 1, v: (m, t, T) => V([.16, -.135 + Math.sin(T * 1.6) * .004, -.41], [-.55, .15, -.8], [-.80, -.10, .55], 'grip') },
  torch: { side: 1, v: (m, t, T) => V([.20, -.075 + Math.sin(T * 1.9) * .005, -.42], [-.5, .2, -.85], [-.85, -.05, .5], 'grip') },
  tool: { side: 1, v: (m, t, T) => V([.13, -.14, -.42 + Math.sin(T * 1.6) * .003], [-.55, .1, -.82], [-.82, -.25, .5], 'grip') },
  hammer: { per: .85, v: (m, t) => { const up = hump(t, 0, .42, .5, .62), hit = Math.max(0, 1 - Math.abs(t - .66) * 14); return m < 0 ? V([-.07, -.21, -.50], [.55, -.15, -.8], [0, -1, .15], 'pinch') : V([.13, -.145 + up * .16 - hit * .02, -.44 + up * .10], [-.45, .15 + up * .75, -.9 + up * .3], [-.88, -.3 + up * .1, .35], 'grip', { kick: hit }); } },
  saw: { per: .75, v: (m, t) => { const x = wave(t) * .085; return m < 0 ? V([-.13, -.20, -.50], [.35, -.25, -.9], [.05, -1, .2], 'press') : V([.09, -.165 + x * .25, -.40 + x], [-.2, -.2, -.94], [-.98, 0, .15], 'grip'); } },
  chop: { per: 1.2, v: (m, t) => { const up = hump(t, 0, .45, .52, .64); return V([m < 0 ? .02 : .09, -.20 + up * .27 + (m < 0 ? -.05 : .03), -.45 + up * .16], [m * -.6, .1 + up * .7, -.8], [-m * .85, -.3, .35], 'grip'); } },
  match: { per: 1.6, v: (m, t) => { const go = clamp((t - .35) / .12, 0, 1), aft = clamp((t - .5) / .25, 0, 1); return m < 0 ? V([-.045, -.135, -.30], [.72, .32, -.6], [.2, .35, .9], 'pinch') : V([.022 + go * .075 - aft * .03, -.115 - go * .02 + aft * .045, -.285 - go * .015], [-.72, .28, -.62], [-.35, -.62, .3], 'pinch'); } },
  cup: { v: m => V([m * .035, -.12, -.28], [-m * .45, .72, -.5], [-m * .55, .1, .8], 'cradle') },
  push: { v: (m, t, T) => V([m * .155, -.10 + Math.sin(T * 1.3) * .004, -.47], [-m * .12, 1, -.1], [0, .12, -1], 'press') },
  shove: { per: .7, v: (m, t) => V([m * .15, -.12, -.36 - .17 * hump(t, .15, .4, .55, .95)], [-m * .1, 1, -.15], [0, .1, -1], 'press') },
  pull: { v: (m, t, T) => V([m * .10, -.17, -.42 + Math.sin(T * 2.2) * .015], [-m * .3, -.1, -.95], [-m * .5, -.8, .1], 'fist') },
  pickup: { per: 1.4, side: 1, look: -.6, bow: .45, v: (m, t) => { const d = hump(t, 0, .4, .5, 1); return V([.13 - .03 * d, -.13 - .08 * d, -.44 - .16 * d], [-.15, -.55 - .4 * d, -.75], [-.45, -.75, .1], t > .42 ? 'can' : 'open'); } },
  climb: { per: 1.6, v: (m, t) => { const u = clamp(t / .75, 0, 1), e = u * u * (3 - 2 * u); return V([m * (.20 - .02 * e), .10 - .56 * e, -.40 + .13 * e], [-m * .12 * (1 + e * 3), .25 - .5 * e, -1], [0, -1, -.15], e < .55 ? 'claw' : 'press'); } },
  haul: { v: (m, t, T) => V([m * .20, -.19 + Math.sin(T * 1.6) * .005, -.43], [-m * .35, .15, -.95], [-m * .75, .62, 0], 'can') },
  drag: { level: 1, look: -.75, bow: .62, v: m => V([m * .11, -.52, -.36], [-m * .15, -.85, -.5], [-m * .8, 0, .5], 'fist') },
  drink: { per: 3, side: 1, v: (m, t) => { const u = hump(t, 0, .22, .78, 1); return V([.10 - .055 * u, -.21 + .135 * u, -.33 + .165 * u], [-.78, .25 + .1 * u, -.4], [-.45, .1, .75], 'can', { roll: u * .75 }); } },
  eat: { per: 1.5, side: 1, v: (m, t) => { const u = hump(t, .1, .4, .6, .9); return V([.09 - .05 * u, -.15 + .08 * u, -.34 + .17 * u], [-.65, .5, .1 * u - .5], [-.3, .1, .85], 'pinch'); } },
  teeth: { per: 1.3, v: (m, t) => { const u = clamp((t - .25) / .3, 0, 1); return m > 0 ? V([.035 + .05 * u, -.075 - .09 * u, -.15 - .10 * u], [-.7, .55, -.1], [-.35, .1, .85], 'pinch') : V([-.10, -.24, -.33], [.6, .2, -.7], [.3, .5, .7], 'pinch'); } },
  pouch: { per: 1.6, side: -1, b: 1, look: -1.1, v: (m, t, T, B) => B(0, [m * .155, .055 + .035 * hump(t, .1, .35, .5, .8), -.155], [-m * .25, -.85, -.35], [-m * .2, -.1, 1], t > .3 && t < .85 ? 'pinch' : 'open') },
  knot: { per: 1.2, v: (m, t) => { const u = .5 + .5 * wave(t); return V([m * (.030 + .045 * u), -.145 + (m > 0 ? .012 : -.004) * wave(t + .25), -.30], [-m * .72, .22, -.62], [-m * .3, -.55, .45], 'pinch'); } },
  type: { per: .9, v: (m, t, T) => V([m * .075 + wave(t * 1.3 + m) * .012, -.17 + .008 * Math.abs(wave(t * 3 + m * .3)), -.42], [-m * .12, -.12, -1], [0, -1, .1], 'cradle') },
  button: { per: 1.1, side: 1, v: (m, t) => V([.075, -.085, -.40 - .035 * hump(t, .2, .4, .5, .7)], [-.30, .55, -.78], [-.55, -.65, -.4], 'point') },
  throw: { per: 1.1, side: 1, v: (m, t) => { const back = hump(t, 0, .4, .45, .55), out = hump(t, .5, .62, .7, 1); return V([.20 - .08 * out, -.12 + .16 * back + .08 * out, -.30 + .17 * back - .24 * out], [-.1, .75 - .5 * out, -.6], [-.3, -.2, -.9], out > .4 ? 'open' : 'can'); } },
  handsup: { v: (m, t, T) => V([m * .27, .015 + Math.sin(T * 2.1 + m) * .006, -.36], [m * .10, 1, -.05], [-m * .1, .05, -1], 'open') },
  startle: { v: (m, t, T) => V([m * .21, -.10 + Math.sin(T * 7 + m) * .003, -.34], [m * .12, .9, -.35], [-m * .1, .1, -1], 'open') },
  // somebody working a machine far away: slow, exact, both hands closing on things that are not there
  teleop: { v: (m, t, T) => { const a = T * .55 + m * 1.9, g = Math.sin(a * 1.7) + Math.sin(a * .63 + 2) * .8; return V([m * (.17 + .05 * Math.sin(a * .8)), -.14 + .06 * Math.sin(a * 1.13 + 1) + .02 * Math.sin(a * 3.1), -.40 - .07 * Math.sin(a * .71 + m)], [-m * (.3 + .3 * Math.sin(a * .5)), .1 + .35 * Math.sin(a * .9), -1], [-m * .7, -.7 + .4 * Math.sin(a * .77), 0], g > .5 ? 'pinch' : g > -.4 ? 'can' : 'open'); } },
  // ---- looking after a wound. The hurt arm comes up in front of the eyes; for a leg or the belly, look down.
  treat: { per: 1.5, level: 1, look: -.8, bow: .62, body: 'crouch', v: (m, t) => { const u = wave(t + (m > 0 ? 0 : .37)); return V([m * .085 + u * .015, -.47 + Math.max(0, u) * .03, -.33], [-m * .4, -.62, -.65], [-m * .3, -.8, .3], u > .1 ? 'pinch' : 'press'); } },
};
export const handInfo = name => { const d = HAND_POSES[name]; return d ? { side: d.side || 0, look: d.look ?? 0, body: d.body || 'any', secs: d.per || 1 } : null; };
const ARMUP = (m, t, T) => V([-m * .03, -.225 + Math.sin(T * 1.6) * .003, -.36], [-m * .95, .10, -.28], [0, -.45, .9], 'limp');
for (const [name, m0] of [['armL', -1], ['armR', 1]]) {
  const S = m0 < 0 ? 0 : 1, on = (k, fn) => ({ lead: m0, hurt: m0, level: 1, look: -.6, v: (m, t, T, B) => m === m0 ? ARMUP(m, t, T) : fn(m, t, B) , per: k });
  HAND_POSES['press_' + name] = on(3, (m, t, B) => B([8, 12][S], [0, .1, .046 + .002 * wave(t)], null, null, 'press'));
  HAND_POSES['wrap_' + name] = on(1.15, (m, t, B) => B([8, 12][S], [t * PI * 2, .1 + .02 * wave(t * .5), .072], null, null, 'pinch'));
  HAND_POSES['strap_' + name] = on(1.3, (m, t, B) => B([8, 12][S], [.5, .06, .055 + .09 * hump(t, .1, .5, .6, .95)], null, null, 'fist'));
}
for (const [name, m0] of [['legL', -1], ['legR', 1]]) { const S = m0 < 0 ? 0 : 1;
  HAND_POSES['press_' + name] = { per: 3, b: 1, look: -1.15, body: 'floor', leg: m0, v: (m, t, T, B) => B([14, 18][S], [m === m0 ? .55 * m0 : -.25 * m0, .335 + (m === m0 ? .03 : -.03), .088 + .002 * wave(t)], null, null, 'press') };
  HAND_POSES['wrap_' + name] = { per: 1.5, b: 1, look: -1.15, body: 'floor', leg: m0, v: (m, t, T, B) => B([14, 18][S], [(m > 0 ? t : t + .5) * PI * 2, .335, .112], null, null, 'pinch') };
  HAND_POSES['strap_' + name] = { per: 1.3, b: 1, look: -1.15, body: 'floor', leg: m0, v: (m, t, T, B) => B([14, 18][S], [m * .75, .27, .10 + (m > 0 ? .13 : .03) * hump(t, .1, .5, .6, .95)], null, null, 'fist') };
}
HAND_POSES.press_belly = { per: 3, b: 1, look: -1.0, body: 'floor', v: (m, t, T, B) => B(1, [m * .035, .02 + m * .022, -.155 - .002 * wave(t)], [-m * .92, -.2, -.25], [0, 0, 1], 'press') };
HAND_POSES.press_chest = { per: 3, side: 1, b: 1, look: -.95, v: (m, t, T, B) => B(3, [-.07, .03, -.155], [-.85, .35, -.25], [0, 0, 1], 'press') };
HAND_POSES.wrap_belly = { per: 1.8, b: 1, look: -1.0, body: 'floor', v: (m, t, T, B) => { const a = m * (.35 + .9 * (.5 + .5 * wave(t + (m > 0 ? 0 : .5)))); return B(1, [Math.sin(a) * .185, .02, -Math.cos(a) * .165], [-m * Math.cos(a), -.1, -Math.sin(Math.abs(a))], [-Math.sin(a), 0, Math.cos(a)], 'pinch'); } };
HAND_POSES.wrap_head = { per: 1.6, v: (m, t) => { const a = m * (.5 + .7 * (.5 + .5 * wave(t + (m > 0 ? 0 : .5)))); return V([Math.sin(a) * .125, .06, .02 - Math.cos(a) * .15], [-m * Math.cos(a), .2, -Math.sin(Math.abs(a)) * .6], [-Math.sin(a), 0, Math.cos(a)], 'pinch'); } };
const CAPS = [[HEAD, -1, .115, 'head'], [PELVIS, SPINE2, .165, 'body'], [SPINE2, NECK, .17, 'body'], [ARM[0], ARM[1], .1, 'body'], [ARM[0], FORE[0], .065, 'limb'], [ARM[1], FORE[1], .065, 'limb'], [FORE[0], HAND[0], .055, 'limb'], [FORE[1], HAND[1], .055, 'limb'], [THIGH[0], CALF[0], .095, 'limb'], [THIGH[1], CALF[1], .095, 'limb'], [CALF[0], FOOT[0], .07, 'limb'], [CALF[1], FOOT[1], .07, 'limb']];

// Things that are the same for everybody, worked out once from the pack.
export function rigData(pack) {
  const n = pack.bones.length, off = pack.bind.map((b, i) => pack.parents[i] < 0 ? b.slice() : sub(v3(), b, pack.bind[pack.parents[i]])), D = { n, bind: pack.bind.map(b => b.slice()), par: pack.parents, off, clips: pack.clips, hip: pack.hip, limb: [], hand: [] };
  for (let s = 0; s < 2; s++) {
    const m = s ? 1 : -1, B = pack.bind, leg = { u: unit(sub(v3(), B[CALF[s]], B[THIGH[s]])), l: unit(sub(v3(), B[FOOT[s]], B[CALF[s]])), h: [1, 0, 0], lu: 0, ll: 0 }; leg.lu = len(off[CALF[s]]); leg.ll = len(off[FOOT[s]]); leg.hu = ortho([1, 0, 0], leg.u); leg.hl = ortho([1, 0, 0], leg.l);
    const arm = { u: unit(sub(v3(), B[FORE[s]], B[ARM[s]])), l: unit(sub(v3(), B[HAND[s]], B[FORE[s]])) }; arm.lu = len(off[FORE[s]]); arm.ll = len(off[HAND[s]]); arm.hu = unit(cross(v3(), arm.u, arm.l)); arm.hl = arm.hu.slice(); D.limb[s] = { leg, arm };
    const F = FINGER[s], dir = unit(sub(v3(), B[F + 6], B[HAND[s]])), ac = unit(sub(v3(), B[F + 3], B[F + 12])), palm = cross(v3(), dir, ac); if (s) { palm[0] *= -1; palm[1] *= -1; palm[2] *= -1; } ortho(palm, dir); const curl = unit(cross(v3(), dir, palm)), t = unit(sub(v3(), B[F + 2], B[F])), tc = unit(cross(v3(), t, palm));
    D.hand[s] = { dir, palm, curl, thumb: tc, side: m };
  }
  // sizes against the middle man: k legs (the clips' hips and steps), fat of trunk, limbs and head for what bullets meet
  D.k = pack.k || 1; D.fat = pack.fat || { body: 1, limb: 1, head: 1 }; return D;
}
// Another body for a skeleton that is already moving: everything is written into the same arrays. bones = 57 heads of the bind pose, one after the other.
export function reshape(D, pack, bones, k = 1, fat) {
  const N = rigData({ ...pack, bind: pack.bind.map((b, i) => [bones[i * 3], bones[i * 3 + 1], bones[i * 3 + 2]]), k, fat }), into = (o, n) => { for (const q in n) { if (Array.isArray(n[q]) && Array.isArray(o[q])) into(o[q], n[q]); else if (n[q] && typeof n[q] === 'object') into(o[q], n[q]); else o[q] = n[q]; } };
  for (const q of ['bind', 'off', 'limb', 'hand']) into(D[q], N[q]); D.k = N.k; D.fat = N.fat;
}
// How somebody walks. stride: length of his steps, sway: hips from side to side, bounce, toe: feet turned out (radians), wide: feet apart (metres), slump: rounded back, arms: how far they swing, chin: head down, limp 0..1
export const GAITS = {
  plain: { stride: 1, sway: 0, bounce: 0, toe: 0, wide: 0, slump: 0, arms: 1, chin: 0, limp: 0 }, soldier: { stride: 1.04, sway: 0, bounce: -.004, toe: .03, wide: .01, slump: -.05, arms: .8, chin: -.03, limp: 0 }, heavy: { stride: .90, sway: .045, bounce: .004, toe: .2, wide: .035, slump: -.03, arms: .8, chin: 0, limp: 0 },
  old: { stride: .84, sway: .02, bounce: -.006, toe: .12, wide: .02, slump: .17, arms: .55, chin: .06, limp: .08 }, young: { stride: 1.06, sway: .012, bounce: .012, toe: .02, wide: -.005, slump: .06, arms: 1.25, chin: .04, limp: 0 }, woman: { stride: .97, sway: .035, bounce: .002, toe: .02, wide: -.022, slump: -.02, arms: .9, chin: 0, limp: 0 },
  farmer: { stride: .95, sway: .03, bounce: 0, toe: .14, wide: .03, slump: .10, arms: .8, chin: .03, limp: 0 }, knee: { stride: .9, sway: .03, bounce: 0, toe: .1, wide: .015, slump: .06, arms: .9, chin: .02, limp: .3 }, slouch: { stride: .93, sway: .015, bounce: 0, toe: .06, wide: .005, slump: .14, arms: .7, chin: .12, limp: 0 }, brisk: { stride: .98, sway: .01, bounce: .006, toe: .03, wide: 0, slump: 0, arms: 1.15, chin: 0, limp: 0 },
};

export const newPose = () => ({ moveX: 0, moveZ: 0, crouch: 0, prone: 0, aim: 0, pitch: 0, yaw: 0, lean: 0, reload: 0, sit: 0, wheel: 0, look: 0, lookPitch: 0, scan: 0, relax: 0, hurt: 0, seat: 0, floor: 0, recline: .5, hang: 0 });
export function createRig(D, env, pose = newPose(), style = { ...GAITS.plain }) {
  const { n, bind, par, off, clips } = D, hip = D.hip, lq = [], wq = [], wp = [], aq = [];
  for (let i = 0; i < n; i++) { lq.push(q4()); wq.push(q4()); wp.push(bind[i].slice()); aq.push(q4()); }
  const S = { crouch: 0, prone: 0, aim: 0, sit: 0, vx: 0, vz: 0, run: 0, relax: 0, phase: Math.random(), hipYaw: 0, stride: 0, back: false, gait: 0, t: Math.random() * 100, idleT: Math.random() * 15, pel: 0, tilt: 0, bank: 0, yawRate: 0, lastYaw: null, breath: Math.random() * 6, blink: 2, blinkT: 0, sacX: 0, sacY: 0, sacT: 0, pitch: 0, yaw: 0, hold: 0, ledge: 0, floor: 0, recline: .5, bent: 0, tend: 0, bow: 0, view: false };
  const spring = { kick: 0, kickV: 0, fx: 0, fxV: 0, fz: 0, fzV: 0 };
  const feet = [0, 1].map(() => ({ x: 0, z: 0, yaw: 0, locked: false, ox: 0, oz: 0, oy: 0, step: 1, sx: 0, sz: 0, syaw: 0, px: 0, pz: 0, pyaw: 0, gy: 0, nx: 0, nz: 0, ready: false }));
  const gun = { on: false, q: q4(), p: v3(), fore: v3(), mag: v3(), sight: v3(), muzzle: v3(), butt: 0, len: .8, pistol: false, heavy: false, handq: q4() };
  const fingers = [{ a: HANDS.rest, now: null }, { a: HANDS.rest, now: null }]; for (const f of fingers) f.now = HANDS.rest.map(x => x.slice());
  const work = { set: [null, null], list: [], far: [null, null], mix: [HANDS.rest.map(x => x.slice()), HANDS.rest.map(x => x.slice())], k: [0, 0], roll: [0, 0], kick: 0, stow: 0 };
  const wheel = { x: 0, y: .34, z: -.44, r: .185, tilt: .5, on: true }; let dead = null;
  const T = v3(), U = v3(), W = v3(), X = v3(), Y = v3(), Z = v3(), E = v3(), G = q4(), H = q4(), K = q4(), L = q4(), M = q4(), pelvisP = v3(), eye = v3(), clipP = v3();

  const REST = [q4(), q4()];
  // ---- clips ----
  const acc = Array.from({ length: 22 }, q4); let accW = 0;
  function clear() { for (const a of acc) setq(a, 0, 0, 0, 0); set(clipP, 0, 0, 0); accW = 0; }
  function add(name, ph, w) {
    if (w < .002) return; const c = clips[name], N = c.frames; let f = (ph - Math.floor(ph)) * N; if (!c.loop) f = Math.min(ph * (N - 1), N - 1.001); const i = Math.floor(f), u = f - i, j = c.loop ? (i + 1) % N : Math.min(i + 1, N - 1), q = c.Q, a = i * 88, b = j * 88, P = c.P;
    for (let k = 0; k < 22; k++) { const o = acc[k], p = a + k * 4, r = b + k * 4; let x = q[p] * (1 - u) + q[r] * u, y = q[p + 1] * (1 - u) + q[r + 1] * u, z = q[p + 2] * (1 - u) + q[r + 2] * u, v = q[p + 3] * (1 - u) + q[r + 3] * u; const s = (o[0] * x + o[1] * y + o[2] * z + o[3] * v < 0 ? -w : w) / 32767; o[0] += x * s; o[1] += y * s; o[2] += z * s; o[3] += v * s; }
    for (let k = 0; k < 3; k++) clipP[k] += (P[i * 3 + k] * (1 - u) + P[j * 3 + k] * u) * w; accW += w;
  }
  const planted = (name, ph, s) => { const c = clips[name], str = c.con[s]; return str && str.length ? str.charCodeAt(Math.floor((ph - Math.floor(ph)) * c.frames)) === 49 ? 1 : 0 : 1; };
  const GAIT = [['walk0', 0], ['walk1', 0], ['walk2', 0], ['run0', 0], ['run1', 0], ['run2', 0]].map(([k]) => [k, clips[k].speed, clips[k].dist]);

  const chain = i => { const p = par[i]; rot(T, wq[p], off[i]); set(wp[i], wp[p][0] + T[0], wp[p][1] + T[1], wp[p][2] + T[2]); };
  const fk = i => { mul(wq[i], wq[par[i]], lq[i]); chain(i); };

  // Two bones reaching for a point. pole says which way the joint points; the hinge follows from it.
  function reach(limb, a, b, c, target, pole, arm) {
    const L1 = limb.lu, L2 = limb.ll; sub(X, target, wp[a]); let d = len(X); const max = (L1 + L2) * .9985; if (d < 1e-4) return; const k = Math.min(d, max); X[0] /= d; X[1] /= d; X[2] /= d; d = Math.max(k, Math.abs(L1 - L2) + .02);
    ortho(set(Y, pole[0], pole[1], pole[2]), X); const co = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1), si = Math.sqrt(1 - co * co);
    set(U, X[0] * co + Y[0] * si, X[1] * co + Y[1] * si, X[2] * co + Y[2] * si); set(W, (X[0] * d - U[0] * L1) / L2, (X[1] * d - U[1] * L1) / L2, (X[2] * d - U[2] * L1) / L2); unit(W);
    // hinge: for arms the axis of the natural bend, for legs the sideways axis
    if (arm) cross(Z, Y, X); else cross(Z, X, Y); unit(Z);
    ortho(set(E, Z[0], Z[1], Z[2]), U); frame(wq[a], limb.u, limb.hu, U, E); chain(b); ortho(set(E, Z[0], Z[1], Z[2]), W); frame(wq[b], limb.l, limb.hl, W, E); chain(c);
  }

  // ---- legs ----
  const fp = [v3(), v3()], fq = [q4(), q4()];
  function legs(dt, spd, idle, root, near) {
    const c = Math.cos(root.yaw), s = Math.sin(root.yaw), G0 = env.ground, moving = spd > .1;
    // where the clip wants each foot, measured under an unturned pelvis
    set(wp[PELVIS], clipP[0], clipP[1], clipP[2]); for (let k = 0; k < 4; k++) wq[PELVIS][k] = lq[PELVIS][k]; const kneel = S.crouch * idle * (1 - S.prone);
    for (let i = 0; i < 2; i++) { fk(THIGH[i]); fk(CALF[i]); fk(FOOT[i]); const f = wp[FOOT[i]], o = feet[i], m = i ? 1 : -1; let x = f[0], z = f[2] * (1 - .24 * S.crouch * (1 - idle)), y = f[1];
      const ready = idle * (gun.on ? 1 - S.relax : .15) * (1 - kneel); x += m * (.035 * ready + style.wide); z += (i ? .11 : -.13) * ready * (gun.pistol ? .5 : 1); x += kneel * (i ? .04 : -.05); z += kneel * (i ? .3 : -.24); y += kneel * (i ? .085 : 0);
      const hy = S.hipYaw, sy = S.stride, tx = x * Math.cos(hy) + z * Math.sin(sy), tz = -x * Math.sin(hy) + z * Math.cos(sy); fp[i][0] = tx; fp[i][1] = y; fp[i][2] = tz;
      mul(fq[i], ry(Q1, hy * .35 + sy * .65 + (kneel ? 0 : -m * (.06 * ready + style.toe))), wq[FOOT[i]]); if (kneel > .01 && i) mul(fq[i], rx(Q2, -.75 * kneel), fq[i]);
      // plant the ball of the foot in the world, so the heel can roll up off the ground around it
      rot(T, fq[i], off[TOE[i]]); const bx = tx + T[0], bz = tz + T[2], wx = root.x + bx * c + bz * s, wz = root.z - bx * s + bz * c, yaw = root.yaw; if (!o.ready) { o.x = wx; o.z = wz; o.yaw = yaw; o.ready = true; o.locked = false; o.step = 1; }
      let lift = 0; if (S.gait < .5) { // standing: feet stay put until they are too far from home, then take a step
        const other = feet[1 - i], ex = wx - o.x, ez = wz - o.z, ey = wrap(yaw - o.yaw); if (!o.locked) { o.locked = true; o.step = 1; if (Math.hypot(ex, ez) > .05) { o.sx = o.x; o.sz = o.z; o.syaw = o.yaw; o.step = 0; } }
        if (o.step >= 1 && other.step >= 1 && (Math.hypot(ex, ez) > .13 || Math.abs(ey) > .55)) { o.step = 0; o.sx = o.x; o.sz = o.z; o.syaw = o.yaw; }
        if (o.step < 1) { o.step = Math.min(1, o.step + dt / .3); const u = ease(o.step); o.x = o.sx + (wx - o.sx) * u; o.z = o.sz + (wz - o.sz) * u; o.yaw = o.syaw + wrap(yaw - o.syaw) * u; lift = Math.sin(o.step * PI) * .07; }
        o.ox = o.oz = 0;
      } else { const down = S.plant[i] > .5 && moving, ex = o.x - wx, ez = o.z - wz;
        if (down && Math.hypot(ex, ez) < .2 && (o.locked || Math.hypot(ex, ez) < .09)) { if (!o.locked) { o.locked = true; } o.ox = ex; o.oz = ez; } else { o.locked = false; const k = Math.exp(-14 * dt); o.ox = clamp(o.ox, -.2, .2) * k; o.oz = clamp(o.oz, -.2, .2) * k; o.x = wx + o.ox; o.z = wz + o.oz; }
        o.yaw = yaw; o.step = 1; }
      const dy = wrap(o.yaw - yaw); if (Math.abs(dy) > .002) mul(fq[i], ry(Q1, dy), fq[i]); rot(T, fq[i], off[TOE[i]]); const dx = o.x - root.x, dz = o.z - root.z, ax = dx * c - dz * s - T[0], az = dx * s + dz * c - T[2]; fp[i][0] = ax; fp[i][2] = az; const wx2 = root.x + ax * c + az * s, wz2 = root.z - ax * s + az * c;
      // ground under this foot
      let g = 0; if (near && !(pose.hang > .5)) { g = clamp(G0(wx2, wz2, root.y) - root.y, -.5, .5); const e = .13; const gx = (G0(wx2 + e, wz2, root.y) - root.y - g) / e, gz = (G0(wx2, wz2 + e, root.y) - root.y - g) / e; o.nx = damp(o.nx, clamp(gx * c - gz * s, -.7, .7), 16, dt); o.nz = damp(o.nz, clamp(gx * s + gz * c, -.7, .7), 16, dt); } else { g = 0; o.nx = o.nz = 0; }
      o.gy = damp(o.gy, g, 20, dt); fp[i][1] += o.gy + lift; }
  }
  function solveLegs(dt) {
    // the hips sink until the lower foot can reach
    let y = pelvisP[1]; for (let i = 0; i < 2; i++) { const l = D.limb[i].leg, m = (l.lu + l.ll) * .992; rot(T, wq[PELVIS], off[THIGH[i]]); const dx = fp[i][0] - pelvisP[0] - T[0], dz = fp[i][2] - pelvisP[2] - T[2], r = m * m - dx * dx - dz * dz; y = Math.min(y, fp[i][1] + Math.sqrt(Math.max(r, .02)) - T[1]); }
    S.pel = damp(S.pel, y - pelvisP[1], 22, dt); pelvisP[1] += Math.min(S.pel, y - pelvisP[1] + .015); for (let k = 0; k < 3; k++) wp[PELVIS][k] = pelvisP[k];
  }
  const POLE = v3();
  function bendLegs() {
    for (let i = 0; i < 2; i++) { const o = feet[i]; chain(THIGH[i]); const m = i ? 1 : -1, y = S.hipYaw * .5 + S.stride * .5 - m * (.1 + .16 * S.crouch); set(POLE, -Math.sin(y), .1, -Math.cos(y)); reach(D.limb[i].leg, THIGH[i], CALF[i], FOOT[i], fp[i], POLE, false);
      setq(Q3, o.nz * .5, 0, -o.nx * .5, 1); nq(Q3); mul(wq[FOOT[i]], Q3, fq[i]); mul(wq[TOE[i]], wq[FOOT[i]], lq[TOE[i]]); chain(TOE[i]); }
  }

  // ---- arms ----
  const hd = v3(), hp = v3(), hq = [q4(), q4()], ht = [v3(), v3()];
  // hand with fingers along dir and palm facing palm (both in the space of base), its palm on point p
  function handAt(s, base, p, dx, dy, dz, px, py, pz, along, out) { unit(set(hd, dx, dy, dz)); ortho(set(hp, px, py, pz), hd); const h = D.hand[s]; frame(K, h.dir, h.palm, hd, hp); mul(hq[s], base, K); set(T, -hd[0] * along - hp[0] * out, -hd[1] * along - hp[1] * out, -hd[2] * along - hp[2] * out); rot(U, base, T); set(ht[s], p[0] + U[0], p[1] + U[1], p[2] + U[2]); }
  function arm(s, w, pole) { // w: how much of the reach to use over the clip's own arm
    const a = D.limb[s].arm, C = CLAV[s], m = s ? 1 : -1;
    if (w > .001) { // the shoulder helps when the hand is far away
      sub(T, ht[s], wp[ARM[s]]); const far = clamp((len(T) - .47) / .12, 0, 1) * .42 * w; if (far > .001) { unit(T); sub(U, wp[ARM[s]], wp[C]); unit(U); cross(W, U, T); const l = len(W); if (l > .01) { unit(W); axis(L, W, Math.min(far, Math.asin(Math.min(1, l)))); mul(wq[C], L, wq[C]); chain(ARM[s]); } } }
    fk(FORE[s]); fk(HAND[s]); if (w <= .001) return; for (let k = 0; k < 4; k++) { aq[0][k] = wq[ARM[s]][k]; aq[1][k] = wq[FORE[s]][k]; aq[2][k] = wq[HAND[s]][k]; }
    reach(a, ARM[s], FORE[s], HAND[s], ht[s], pole, true);
    // share the twist of the wrist with the forearm
    inv(Q1, wq[FORE[s]]); mul(Q2, Q1, hq[s]); const tw = 2 * Math.atan2(Q2[0] * a.l[0] + Q2[1] * a.l[1] + Q2[2] * a.l[2], Q2[3]), t = wrap(tw); axis(Q3, a.l, t * .55); mul(wq[FORE[s]], wq[FORE[s]], Q3); for (let k = 0; k < 4; k++) wq[HAND[s]][k] = hq[s][k];
    if (w < .999) { mix(wq[ARM[s]], aq[0], wq[ARM[s]], w); mix(wq[FORE[s]], aq[1], wq[FORE[s]], w); mix(wq[HAND[s]], aq[2], wq[HAND[s]], w); chain(FORE[s]); chain(HAND[s]); }
  }
  function curl(s, dt) { const h = D.hand[s], now = fingers[s].now, to = fingers[s].a, k = 1 - Math.exp(-14 * dt), F = FINGER[s]; for (let f = 0; f < 5; f++) for (let j = 0; j < 3; j++) { now[f][j] += (to[f][j] - now[f][j]) * k; const i = F + f * 3 + j; if (f || now[f][j] >= 0) axis(lq[i], f ? h.curl : h.thumb, now[f][j]); else axis(lq[i], h.curl, now[f][j]); if (!f && !j) { // the thumb's root also swings across the palm and turns to face the fingers
        for (let o = 3; o < 5; o++) now[0][o] = (now[0][o] || 0) + ((to[0][o] || 0) - (now[0][o] || 0)) * k; if (now[0][3] || now[0][4]) { mul(Q1, axis(Q2, h.palm, -h.side * now[0][3]), axis(Q3, h.dir, h.side * now[0][4])); mul(lq[i], Q1, lq[i]); } } fk(i); } }

  // ---- the rifle ----
  const gq = q4(), gp = v3(), tq = q4(), tp = v3(), PR = v3(), PL = v3();
  // carry positions in the chest's frame: where the butt sits, then yaw, pitch, roll of the barrel
  const CARRY = { ready: [.13, .075, -.13, .2, -.62, .1], relax: [.15, -.01, -.13, .62, -.92, .35], run: [.2, -.13, -.13, .95, .38, .5] };
  const PCARRY = { ready: [.03, -.13, -.3, .15, -.75, 0], relax: [.1, -.3, -.2, .1, -1.15, .1], run: [.14, -.12, -.24, .3, .5, 0] };
  function place(c) { // -> tq, tp in model space
    ry(G, c[3]); mul(G, G, rx(H, c[4])); mul(G, G, rz(H, c[5])); ry(M, S.chestYaw); mul(M, M, rx(H, S.chestPitch)); mul(tq, M, G); rot(T, M, c); set(tp, wp[SPINE2][0] + T[0], wp[SPINE2][1] + T[1], wp[SPINE2][2] + T[2]);
    if (!gun.pistol) { rot(T, tq, set(U, 0, 0, -gun.butt)); tp[0] += T[0]; tp[1] += T[1]; tp[2] += T[2]; } }
  function holdGun(dt) {
    const C = gun.pistol ? PCARRY : CARRY; place(C.ready); mix(gq, tq, tq, 0); set(gp, tp[0], tp[1], tp[2]); const lerpTo = w => { if (w < .001) return; mix(gq, gq, tq, w); for (let k = 0; k < 3; k++) gp[k] += (tp[k] - gp[k]) * w; };
    if (S.relax > .001) { place(C.relax); lerpTo(S.relax * (1 - S.run)); } if (S.run > .001) { place(C.run); lerpTo(S.run); }
    const rl = S.reload, away = rl > 0 ? seg(rl, 0, .12) * (1 - seg(rl, .84, 1)) : 0; let aim = S.aim * (1 - away * .75);
    // seen from his own eye the gun rides low on the right of the view; aim .55 and below is 'from the hip', 1 is on the sights
    const fp = S.first = damp(S.first || 0, S.view ? 1 : 0, 20, dt); if (S.view && fp > .98) S.first = 1; const hip = fp * (1 - ease(clamp((S.aim - .55) / .45, 0, 1))); aim = Math.max(aim * (1 - fp), fp * (1 - away * .35) * 1);
    if (aim > .001) { // sights to the eye, butt to the shoulder
      const pitch = S.pitch + spring.kick * .07; ry(tq, S.yaw); mul(tq, tq, rx(H, pitch)); rot(X, tq, set(T, 1, 0, 0)); rot(Y, tq, set(T, 0, 1, 0)); rot(Z, tq, set(T, 0, 0, -1)); set(E, vue[0], vue[1], vue[2]);
      const sh = wp[ARM[1]], b = gun.pistol ? dot(E, Z) + .37 + gun.sight[2] : dot(sh, Z) + .075 + gun.butt, relief = .055, sz = -gun.sight[2]; let along = b - spring.kick * (gun.heavy ? .05 : .045); if (!gun.pistol) along = Math.max(along, dot(E, Z) + relief - sz);
      const w = S.phase * PI * 2, sway = S.gait * hip * clamp(Math.hypot(S.vx, S.vz) / 3, .4, 1.6), side = gun.pistol ? .06 : .072, ax = dot(E, X) - gun.sight[0] + hip * (side + S.run * .02) + Math.sin(w) * .007 * sway, ay = dot(E, Y) - gun.sight[1] - hip * ((gun.heavy ? .13 :   .095) + S.run * .02 - away * .055) - Math.abs(Math.cos(w)) * .009 * sway; along += hip * (gun.pistol ? -.06 : .1 + away * .05); for (let k = 0; k < 3; k++) tp[k] = X[k] * ax + Y[k] * ay + Z[k] * along; if (hip > .001) { mul(tq, tq, ry(H, hip * (.035 + S.run * .42))); mul(tq, tq, rx(H, hip * (.02 + S.run * .06))); mul(tq, tq, rz(H, hip * (.07 + S.run * .35))); } lerpTo(ease(aim)); }
    if (away > .001) { mul(gq, gq, rz(H, .35 * away)); mul(gq, gq, rx(H, .28 * away)); }
    if (work.stow > .01) { const w = ease(work.stow); rot(T, wq[SPINE2], set(U, .1, -.55, -.12)); for (let k = 0; k < 3; k++) gp[k] += (wp[SPINE2][k] + T[k] - gp[k]) * w * .8; mul(gq, gq, rx(H, -.9 * w)); }
    if (S.prone > .3) gp[1] = Math.max(gp[1], .1); for (let k = 0; k < 3; k++) gun.p[k] = gp[k]; for (let k = 0; k < 4; k++) gun.q[k] = gq[k];
  }
  const armLong = () => D.limb[0].arm.lu + D.limb[0].arm.ll + .035;
  function gunHands() {
    const rl = S.reload; rot(T, gun.q, set(U, .002, .022, -.008)); set(X, gun.p[0] + T[0], gun.p[1] + T[1], gun.p[2] + T[2]); handAt(1, gun.q, X, -.1, -.1, -1, -1, 0, .1, .07, .032);
    // left hand: fore-end, or the reload: magazine out, down to the pouch, back in, slap the catch
    rot(T, gun.q, gun.fore); set(X, gun.p[0] + T[0], gun.p[1] + T[1], gun.p[2] + T[2]); const slide = f => { rot(T, gun.q, set(U, gun.fore[0], gun.fore[1], gun.fore[2] * f)); set(X, gun.p[0] + T[0], gun.p[1] + T[1], gun.p[2] + T[2]); return Math.hypot(X[0] - wp[ARM[0]][0], X[1] - wp[ARM[0]][1], X[2] - wp[ARM[0]][2]) > armLong(); };
    const f0 = 1 - .4 * S.prone; if (!gun.pistol && slide(f0)) { let lo = .45, hi = f0; for (let k = 0; k < 7; k++) { const f = (lo + hi) / 2; if (slide(f)) hi = f; else lo = f; } slide(lo); } // a short arm holds nearer the magazine
    if (gun.pistol) { rot(T, gun.q, set(U, -.012, -.02, -.012)); set(X, gun.p[0] + T[0], gun.p[1] + T[1], gun.p[2] + T[2]); }
    if (rl > 0 && rl < 1) { rot(T, gun.q, gun.mag); set(Y, gun.p[0] + T[0], gun.p[1] + T[1], gun.p[2] + T[2]); ry(M, S.hipYaw); rot(T, M, set(U, -.2, .1, -.1)); set(Z, wp[PELVIS][0] + T[0], wp[PELVIS][1] + T[1], wp[PELVIS][2] + T[2]);
      const a = seg(rl, .06, .2), b = seg(rl, .26, .42), c = seg(rl, .48, .66), d = seg(rl, .82, .96); for (let k = 0; k < 3; k++) { let v = X[k] + (Y[k] - X[k]) * a; v += (Z[k] - v) * b; v += (Y[k] - v) * c; X[k] = v + (X[k] - v) * d; } }
    if (gun.pistol) handAt(0, gun.q, X, .35, -.15, -.9, .95, 0, .3, .068, .045); else handAt(0, gun.q, X, .42, .2, -.88, .2, .97, .1, .075, .032);
    fingers[1].a = HANDS.trigger; fingers[0].a = rl > .22 && rl < .82 ? HANDS.fist : HANDS.hold;
  }
  function wheelHands() { // hands at a quarter to three, following the rim
    const turn = clamp((pose.wheel || 0) * 1.35, -1.35, 1.35); rx(M, wheel.tilt); // the wheel's face looks back at the driver and up
    for (let s = 0; s < 2; s++) { const m = s ? 1 : -1, a = m * (1.35) + turn * -1 * .8, r = wheel.r; set(T, Math.sin(a) * r, Math.cos(a) * r, 0); rot(U, M, T); set(X, wheel.x + U[0], wheel.y + U[1], wheel.z + U[2]); const tx = -Math.cos(a) * m, ty = Math.sin(a) * m; // along the rim, upward
      handAt(s, M, X, -tx * -.35 * 1 + T[0] / r * -.25, .45, -.8, -m * .9, -.1, -.45, .072, .03); fingers[s].a = HANDS.wheel; }
  }
  function lapHands() { for (let s = 0; s < 2; s++) { const m = s ? 1 : -1; const k = wp[CALF[s]], h = wp[THIGH[s]]; set(X, k[0] * .62 + h[0] * .38 + m * -.02, k[1] * .62 + h[1] * .38 + .085, k[2] * .62 + h[2] * .38); setq(M, 0, 0, 0, 1); handAt(s, M, X, -m * .25, -.12, -1, 0, -1, .1, .07, .02); fingers[s].a = HANDS.flat; } }

  // ---- hands at work: the named poses and free reaches are laid over whatever the arms were doing ----
  const vue = v3(), hv = q4(), ly = q4(), cam = v3(), wt = v3(), w0 = v3(), wqs = q4(), PO = v3();
  const onLimb = (b, [ang, dn, out], f) => { // on a limb, dn metres down from its joint, out metres from the bone; angle 0 looks ahead of the chest, + to the right
    const i = FORE.indexOf(b), limb = i >= 0 ? D.limb[i].arm.l : D.limb[THIGH.indexOf(b)].leg.u; rot(X, wq[b], limb); unit(X); ry(M, S.chestYaw); if (i >= 0) mul(M, M, rx(H, S.pitch)); rot(Y, M, set(T, 0, .35, i >= 0 ? 1 : -1)); ortho(Y, X); cross(Z, X, Y); const c = Math.cos(ang), s = Math.sin(ang); for (let k = 0; k < 3; k++) U[k] = Y[k] * c + Z[k] * s; unit(U); return { w: [wp[b][0] + X[0] * dn + U[0] * out, wp[b][1] + X[1] * dn + U[1] * out, wp[b][2] + X[2] * dn + U[2] * out], ax: X.slice(), n: [-U[0], -U[1], -U[2]], f }; };
  const onBody = (b, p, d, n, f) => d ? { b, p, d, n, f } : onLimb(b, p, f);
  const TRIG0 = [.26, .62, .38], TRIG1 = [.38, .95, .62]; // first finger resting on the trigger, and pulling it
  function putHand(s, h, k, lvl) { // one pose for one hand, k of it
    if (!h || k <= .001) return; const F = h.f, held = work.set[s], own = typeof F !== 'string' && F; set(w0, ht[s][0], ht[s][1], ht[s][2]); for (let j = 0; j < 4; j++) wqs[j] = hq[s][j];
    if (h.ax) { cross(Y, h.n, h.ax); const g = Math.sign((wp[ARM[s]][0] - h.w[0]) * Y[0] + (wp[ARM[s]][1] - h.w[1]) * Y[1] + (wp[ARM[s]][2] - h.w[2]) * Y[2]) || 1; setq(M, 0, 0, 0, 1); handAt(s, M, h.w, -Y[0] * g + h.ax[0] * .25, -Y[1] * g + h.ax[1] * .25, -Y[2] * g + h.ax[2] * .25, h.n[0], h.n[1], h.n[2], .07, .016); }
    else if (h.w) { setq(M, 0, 0, 0, 1); handAt(s, M, h.w, ...h.d, ...h.n, h.along ?? .09, h.out ?? .02); }
    else if (h.b !== undefined) { rot(T, wq[h.b], h.p); set(wt, wp[h.b][0] + T[0], wp[h.b][1] + T[1], wp[h.b][2] + T[2]); handAt(s, wq[h.b], wt, ...h.d, ...h.n, .07, .02); }
    else { const q = lvl ? ly : hv; rot(T, q, h.p); set(wt, cam[0] + T[0], cam[1] + T[1], cam[2] + T[2]); handAt(s, q, wt, ...h.d, ...h.n, .07, .03); }
    const K = work.k[s]; if (K > .001 || work.base[s]) { for (let j = 0; j < 3; j++) ht[s][j] = w0[j] + (ht[s][j] - w0[j]) * k; mix(hq[s], wqs, hq[s], k); }
    const src = own || (held && HOLDS[F] ? held : HANDS[F] || HANDS.rest), out = work.mix[s]; if (K <= .001) { const b = fingers[s].a; for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) out[i][j] = b[i][j]; out[0][3] = b[0][3] || 0; out[0][4] = b[0][4] || 0; } for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) { const v = i === 0 && h.thumb ? h.thumb[j] : h.trig != null && i === 1 ? TRIG0[j] + (TRIG1[j] - TRIG0[j]) * h.trig : src[i][j]; out[i][j] += (v - out[i][j]) * k; } for (let j = 3; j < 5; j++) { const v = (h.thumb || src[0])[j] || 0; out[0][j] = (out[0][j] || 0) + (v - (out[0][j] || 0)) * k; } fingers[s].a = out; work.k[s] = K + (1 - K) * k; work.roll[s] = (h.roll || 0) * k; if (h.kick) work.kick = h.kick * k; }
  function workHands(dt, base, PRr, PLl) {
    work.base = base; work.at = ht; work.k[0] = work.k[1] = 0; work.kick = 0; work.roll[0] = work.roll[1] = 0; let lead = 1; ry(ly, S.yaw); mul(hv, ly, rx(H, S.pitch)); rot(T, hv, set(U, 0, 0, -.09)); if (api.view) set(cam, vue[0], vue[1], vue[2]); else set(cam, vue[0] + T[0], vue[1] + T[1] + .03, vue[2] + T[2]); if (S.bow > .01) { cam[0] += Math.sin(S.yaw) * S.bow * .35; cam[1] -= S.bow * .36; cam[2] += Math.cos(S.yaw) * S.bow * .35; } for (const e of work.list) { const d = HAND_POSES[e.name]; if (d.lead && e.k > .3) lead = d.lead; e.clock = (e.clock + dt / (d.per || 1)) % 1; }
    for (const s of lead < 0 ? [0, 1] : [1, 0]) { const m = s ? 1 : -1; for (const e of work.list) { const d = HAND_POSES[e.name]; if (e.k < .002 || d.side && d.side !== m && !e.side || e.side && e.side !== m) continue; let h = d.v(e.side && d.side && e.side !== d.side ? d.side : m, e.t ?? e.clock, S.t, onBody); if (e.side && d.side && e.side !== d.side && h.p && h.b === undefined) h = { ...h, p: [-h.p[0], h.p[1], h.p[2]], d: [-h.d[0], h.d[1], h.d[2]], n: [-h.n[0], h.n[1], h.n[2]] }; putHand(s, h, e.k, d.level); }
      const r = work.far[s]; let off = 0; /* THIRD: who throws lets go of the gun with that hand */ for (const e of work.list) if (e.name === 'throw' && (e.side || 1) === m) off = e.k; if (r && r.k * (1 - off) > .002) putHand(s, r, r.k * (1 - off));
      const w = base[s] ? 1 : work.k[s]; if (w > .001 || !base[s]) { const P0 = s ? PRr : PLl, k = work.k[s]; ry(M, S.chestYaw); rot(PO, M, set(T, m * .8, -1, .25)); for (let j = 0; j < 3; j++) PO[j] = P0[j] * (1 - k) + PO[j] * k; arm(s, w, PO); } }
  }

  const api = { view: null }; // view: where the camera is, if somebody says so
  S.plant = [1, 1]; S.chestYaw = S.chestPitch = 0; S.reload = 0;
  // One step. root: {x,y,z,yaw} in the world. detail 2 near, 1 middle, 0 far.
  function update(dt, root, detail) {
    if (dead) { ragdoll(dt, root); if (detail > 1) { curl(0, dt); curl(1, dt); } else rest(detail); face(0, dt, true); return; }
    const p = pose, near = detail > 0; S.t += dt; S.breath += dt * (1.5 + S.run * 3 + Math.hypot(S.vx, S.vz) * .3);
    S.crouch = damp(S.crouch, p.crouch, 11, dt); S.prone = damp(S.prone, p.prone, 9, dt); S.aim = damp(S.aim, gun.on ? p.aim : 0, 16, dt); S.sit = damp(S.sit, p.sit, p.seat ? 7 : 30, dt); if (p.sit >= 1 && (!p.seat || S.sit > .995 || S.t0 === undefined)) S.sit = 1; S.t0 = 0; S.floor = damp(S.floor, p.floor || 0, 6, dt); S.recline = damp(S.recline, p.recline ?? .5, 5, dt); S.relax = damp(S.relax, p.relax * (1 - S.aim), 5, dt); S.pitch = damp(S.pitch, p.pitch, 30, dt); S.yaw = damp(S.yaw, p.yaw, 30, dt); S.reload = p.reload;
    S.vx = damp(S.vx, p.moveX, 14, dt); S.vz = damp(S.vz, p.moveZ, 14, dt); const spd = Math.hypot(S.vx, S.vz), low = S.crouch; S.run = damp(S.run, spd > 3.9 && S.aim < (S.view ? .7 : .3) ? 1 : 0, 7, dt);
    const yr = S.lastYaw === null || dt <= 0 ? 0 : clamp(wrap(root.yaw - S.lastYaw) / dt, -5, 5); S.lastYaw = root.yaw; S.yawRate = damp(S.yawRate, yr, 7, dt); S.bank = damp(S.bank, clamp(S.yawRate * spd * .022, -.2, .2), 6, dt);
    // recoil and hits are springs
    for (let r = Math.min(dt, .6); r > 1e-5; r -= .02) { const h = Math.min(r, .02); spring.kickV += (-spring.kick * 420 - spring.kickV * 30) * h; spring.kick += spring.kickV * h; spring.fxV += (-spring.fx * 120 - spring.fxV * 14) * h; spring.fx += spring.fxV * h; spring.fzV += (-spring.fz * 120 - spring.fzV * 14) * h; spring.fz += spring.fzV * h; } // small steps: men far away are updated a few times a second, one long step would run to infinity
    if (!(Math.abs(spring.kick) + Math.abs(spring.fx) + Math.abs(spring.fz) < 9)) spring.kick = spring.kickV = spring.fx = spring.fxV = spring.fz = spring.fzV = 0;
    // ---- gait ----
    S.gait = damp(S.gait, spd > .12 ? 1 : 0, 9, dt); clear(); const mv = clamp(spd / .55, 0, 1) * clamp(S.gait * 1.6, 0, 1), idle = 1 - mv;
    if (spd > .1) { const a = Math.atan2(-S.vx, -S.vz); if (S.back ? Math.abs(a) < 1.65 : Math.abs(a) > 1.95) S.back = !S.back; const b = S.back ? wrap(a + PI) : a; S.stride += wrap(b - S.stride) * (1 - Math.exp(-12 * dt)); } else S.stride = damp(S.stride, 0, 8, dt);
    S.hipYaw = damp(S.hipYaw, clamp(S.stride * .55, -.8, .8) - (gun.on && !gun.pistol ? .14 * S.aim + .12 * (1 - S.relax) * idle : 0), 12, dt); let i = 0, stride = 0; const v = clamp(spd, GAIT[0][1], GAIT[5][1]); while (i < 4 && GAIT[i + 1][1] < v) i++; const u = clamp((v - GAIT[i][1]) / (GAIT[i + 1][1] - GAIT[i][1]), 0, 1), limp = Math.max(p.hurt, style.limp * (1 - S.run)) * mv;
    if (mv > .001) { add(GAIT[i][0], S.phase, mv * (1 - u) * (1 - limp)); add(GAIT[i + 1][0], S.phase, mv * u * (1 - limp)); if (limp > .01) add('hurt', S.phase, limp); stride = ((GAIT[i][2] * (1 - u) + GAIT[i + 1][2] * u) * (1 - limp) + clips.hurt.dist * .5 * limp) * D.k * (1 + (style.stride - 1) * (1 - S.run)); const big = u > .5 ? GAIT[i + 1][0] : GAIT[i][0]; for (let s = 0; s < 2; s++) S.plant[s] = planted(big, S.phase, s); S.phase += (S.back ? -1 : 1) * spd / Math.max(stride * (1 - .24 * S.crouch) * clamp(spd / GAIT[0][1], .62, 1), .1) * dt; if (p.step !== undefined && !S.back && spd > .5) { let e = p.step + .04 - S.phase; e -= Math.round(e); S.phase += e * (1 - Math.exp(-4 * dt)); } /* THIRD: the player's boots land when his steps are heard */ S.phase -= Math.floor(S.phase); }
    if (idle > .001) { S.idleT += dt; add('idle2', S.idleT / 15.5, idle); } const scale = clamp(spd / GAIT[0][1], .62, 1);
    for (let k = 0; k < 22; k++) { const o = lq[k], q = acc[k]; setq(o, q[0], q[1], q[2], q[3]); nq(o); } if (accW > 0) for (let k = 0; k < 3; k++) clipP[k] *= D.k / accW; 
    // his own way of swinging the arms: less or more than the clip, about where they are on average
    for (let s = 0; s < 2; s++) { mix(REST[s], REST[s], lq[ARM[s]], 1 - Math.exp(-1.5 * dt)); if (style.arms !== 1 && mv > .01) mix(lq[ARM[s]], lq[ARM[s]], REST[s], clamp((1 - style.arms) * .8, -.3, .8) * mv * (1 - S.aim)); }

    const sit = S.sit, worn = S.view ? 0 : S.worn = damp(S.worn || 0, p.tired || 0, 1.2, dt), kilo = S.view ? 0 : S.kilo = damp(S.kilo || 0, p.kilo || 0, 1.5, dt), breath = Math.sin(S.breath) * (.006 + .008 * S.run + .016 * worn); S.breath += worn * dt * 2.2; /* THIRD: out of breath he heaves and bends, a heavy pack pulls him forward, cold draws the shoulders up (p.tired, p.kilo, p.cold: 0..1, seen from outside only) */
    if (sit < .5) legs(dt, spd * (scale > 0 ? 1 : 1), idle, root, near && S.prone < .9);

    // ---- hips and back ----
    const lean = clamp((spd - 1.2) * .045, 0, .21) * (S.back ? -.4 : 1), kneel = low * idle, scan = p.scan * Math.sin(S.t * .55) * .7 + p.scan * Math.sin(S.t * .23 + 1) * .35;
    pelvisP[0] = clipP[0] * Math.cos(S.hipYaw); pelvisP[1] = clipP[1] - low * (.25 + .11 * idle) * D.k + style.bounce * Math.abs(Math.sin(S.phase * PI * 2)) * mv - S.aim * .025; pelvisP[2] = clipP[2] + low * .06 * mv + kneel * .03; const drop = Math.min(feet[0].gy, feet[1].gy); pelvisP[1] += drop * .75 + (feet[0].gy + feet[1].gy) * .125;
    { let w = 0; if (!S.view) for (const e of work.list) w = Math.max(w, e.k * (HAND_POSES[e.name].bow || 0)); S.bow = damp(S.bow, w, 6, dt); } // others bend over what they do; in first person the camera does that
    /* THIRD: lame: over the bad leg the hip gives and the body tips to that side, quickly over to the good one */ const lame = S.view ? 0 : (p.hurt || 0) * mv, badly = p.limpSide === 'L' ? -1 : 1, onBad = lame > .01 ? Math.pow(Math.max(0, Math.sin((S.phase - (badly < 0 ? 0 : .5)) * PI * 2)), .8) : 0; pelvisP[1] -= .055 * lame * onBad; pelvisP[0] += badly * .02 * lame * onBad;
    const torsoYaw = S.yaw * (.55 + .35 * S.aim) - (gun.on && !gun.pistol ? .3 * S.aim + .1 * (1 - S.relax) : 0) + (S.aim < .5 ? (p.look + scan) * .25 : 0), back = -S.bow - lean - style.slump * (1 - S.aim) * (1 - S.run * .5) - low * (.30 + .2 * mv) - S.aim * .1 - (gun.heavy ? .05 : 0) - lame * (.05 + .07 * onBad) - (worn * .10 * idle + worn * .05 + kilo * .13) * (1 - S.aim * .7), up = S.pitch * S.aim * .45 + (1 - S.aim) * clamp(S.pitch, -.6, .5) * .2, side = -S.bank * .8 - p.lean * .3 - badly * lame * (.17 * onBad - .03);
    for (let k = 0; k < 4; k++) wq[PELVIS][k] = lq[PELVIS][k]; mul(wq[PELVIS], rz(Q1, S.bank * .6 + style.sway * Math.sin(S.phase * PI * 2) * mv * (1 - S.run * .6)), wq[PELVIS]); mul(wq[PELVIS], rx(Q1, back * .35), wq[PELVIS]); mul(wq[PELVIS], ry(Q1, S.hipYaw), wq[PELVIS]);
    if (sit > .01) { pelvisP[0] *= 1 - sit; pelvisP[1] += (.015 + (p.seat || 0) - (p.duck || 0) - pelvisP[1]) * sit; /* THIRD: duck = how far he slides down in the seat to fit under a low roof */ pelvisP[2] *= 1 - sit; if (p.seat) pelvisP[2] += .14 * sit; mix(wq[PELVIS], wq[PELVIS], rx(Q1, .3), sit); }
    if (sit < .5) solveLegs(dt); else for (let k = 0; k < 3; k++) wp[PELVIS][k] = pelvisP[k];
    // each vertebra turns a little further from the hips to the chest; the clip's own sway is kept underneath
    setq(M, 0, 0, 0, 1); for (let k = 0; k < 4; k++) M[k] = lq[PELVIS][k];
    for (let b = SPINE; b <= SPINE2; b++) { const f = b / 3; mul(M, M, lq[b]); for (let k = 0; k < 4; k++) wq[b][k] = M[k]; if (sit > .01) mix(wq[b], wq[b], setq(Q1, 0, 0, 0, 1), sit * .8);
      mul(wq[b], rz(Q1, side * f + spring.fx * f + S.bank * .5 * (1 - f)), wq[b]); mul(wq[b], rx(Q1, (back + up) * (.35 + .65 * f) + spring.fz * f + (b > 1 ? breath * .6 : 0) + sit * (.3 - .22 * f) - (b === 3 ? spring.kick * -.02 : 0)), wq[b]); mul(wq[b], ry(Q1, S.hipYaw * (1 - f) * (1 - sit) + torsoYaw * f * (1 - sit * .8)), wq[b]); chain(b); }
    S.chestYaw = torsoYaw; S.chestPitch = (back + up) * .8 + spring.fz + sit * .1;
    // head: eyes stay level and on the target, cheek on the stock when aiming
    const lookYaw = clamp(S.yaw + (S.aim > .5 ? 0 : p.look + scan), -1.45, 1.45), lookPitch = clamp(-style.chin * (1 - S.aim) * (S.view ? 0 : 1) + S.pitch * (S.aim * .75 + .75 * (1 - S.aim)) + p.lookPitch - S.bow * .7, -.95, .8), cheek = gun.pistol ? .25 : 1;
    const nk = (S.aim * .17 * cheek) + low * .05 + S.run * .12; ry(Q1, torsoYaw * .5 + lookYaw * .5); mul(Q1, Q1, rx(Q2, back * .5 + up * .8 - nk + lookPitch * .3 + breath)); mul(Q1, Q1, rz(Q2, -S.aim * .24 * cheek + side * .5)); for (let k = 0; k < 4; k++) wq[NECK][k] = Q1[k]; chain(NECK);
    ry(Q1, lookYaw + S.aim * .1 * cheek); mul(Q1, Q1, rx(Q2, lookPitch - S.aim * .1 * cheek - S.run * .03 + spring.fz * .7)); mul(Q1, Q1, rz(Q2, -S.aim * .4 * cheek + side * .4 + spring.fx * .8)); mul(M, M, lq[NECK]); mul(M, M, lq[HEAD]); mix(wq[HEAD], Q1, mul(Q2, Q1, M), .35 * (1 - S.aim)); chain(HEAD);
    if (S.prone > .001) prone(dt, spd, root); if (sit > .01) seated(dt); else if (S.prone < .999) { if (S.prone < .001) bendLegs(); else { for (let s = 0; s < 2; s++) for (const b of [THIGH[s], CALF[s], FOOT[s], TOE[s]]) for (let k = 0; k < 4; k++) aq[b][k] = wq[b][k]; bendLegs(); for (let s = 0; s < 2; s++) for (const b of [THIGH[s], CALF[s], FOOT[s], TOE[s]]) { mix(wq[b], wq[b], aq[b], ease(S.prone)); chain(b); } } }
    if (S.floor > .003) onFloor(dt); if (p.deed) deed(p.deed); /* THIRD: climbing, vaulting, swimming, sliding, falling: src/player/limbs.js */
    // eyes sit in the head; the right one does the aiming
    for (let s = 0; s < 2; s++) chain(EYE[s]); const ew = .5 + .5 * clamp(S.aim * (gun.pistol ? .6 : 1), 0, 1); for (let k = 0; k < 3; k++) eye[k] = wp[EYE[0]][k] * (1 - ew) + wp[EYE[1]][k] * ew; rot(T, wq[HEAD], set(U, 0, 0, -.012)); for (let k = 0; k < 3; k++) eye[k] += T[k]; { const v = api.view; for (let k = 0; k < 3; k++) vue[k] = v ? v[k] : eye[k]; }
    // shoulders and arms
    let busy = false; { const l = work.list; for (let i = l.length - 1; i >= 0; i--) { const e = l[i]; e.k = e.rate ? damp(e.k, e.to, e.rate, dt) : e.to; if (e.to <= 0 && e.k < .004) l.splice(i, 1); else busy = true; } let st = 0; for (const e of l) { const d = HAND_POSES[e.name]; if ((e.side || d.side) !== -1) st = Math.max(st, e.k); } for (const r of work.far) if (r) { r.k = r.rate ? damp(r.k, r.to, r.rate, dt) : r.to; if (r.k > .002) busy = true; } if (work.far[1]) st = Math.max(st, work.far[1].k); work.stow = st; }
    for (let s = 0; s < 2; s++) { const m = s ? 1 : -1, w = gun.on ? (.12 + .2 * S.aim) * (1 - S.sit) : 0; mul(wq[CLAV[s]], wq[SPINE2], lq[CLAV[s]]); if (p.cold > .02 && !S.view) mul(wq[CLAV[s]], wq[CLAV[s]], rz(Q1, m * p.cold * (.16 + .012 * Math.sin(S.t * 61 + s) * Math.max(0, Math.sin(S.t * 1.7))))); if (w) { ry(Q1, S.chestYaw + m * w); mul(Q1, Q1, rz(Q2, m * (.05 + .1 * S.aim) + breath)); mix(wq[CLAV[s]], wq[CLAV[s]], Q1, .8); } chain(CLAV[s]); fk(ARM[s]); }
    if (gun.on && sit < .5) { holdGun(dt); gunHands(); ry(M, S.chestYaw); rot(PR, M, set(T, .75 - .35 * S.prone, -1 + .3 * S.run, .5)); rot(PL, M, set(T, -.55 + .3 * S.prone, -1, .1)); if (busy) workHands(dt, [1, 1], PR, PL); else { arm(1, 1, PR); arm(0, 1, PL); } }
    else if (sit > .5) { if (pose.wheel === null || !wheel.on) lapHands(); else wheelHands(); set(PR, .75, -1, .25); set(PL, -.75, -1, .25); if (busy) workHands(dt, [1, 1], PR, PL); else { arm(1, 1, PR); arm(0, 1, PL); } }
    else { // empty hands keep the clip's swing, turned with the body
      ry(Q3, torsoYaw); for (let s = 0; s < 2; s++) { fingers[s].a = S.run > .5 ? HANDS.fist : HANDS.rest; if (!busy) arm(s, 0, PR); } if (busy) workHands(dt, [0, 0], set(PR, .75, -1, .25), set(PL, -.75, -1, .25)); }
    if (detail > 1) { curl(0, dt); curl(1, dt); } else rest(detail); face(detail, dt, false);
  }
  function rest(detail) { for (let s = 0; s < 2; s++) for (let i = FINGER[s]; i < FINGER[s] + 15; i++) fk(i); }
  function face(detail, dt, shut) {
    mul(wq[JAW], wq[HEAD], setq(Q1, 0, 0, 0, 1)); chain(JAW); S.blink -= dt; if (S.blink < 0) { S.blink = 1.5 + Math.random() * 4.5; S.blinkT = .16; } S.blinkT = Math.max(0, S.blinkT - dt); S.sacT -= dt; if (S.sacT < 0) { S.sacT = .4 + Math.random() * 2; S.sacX = (Math.random() - .5) * .16; S.sacY = (Math.random() - .5) * .07; }
    const lid = shut ? .62 : S.blinkT > 0 ? Math.sin(S.blinkT / .16 * PI) * .62 : S.aim * .05 + .09, ex = clamp(pose.look * .3, -.35, .35) + S.sacX * (1 - S.aim), ey = S.sacY * (1 - S.aim);
    for (let s = 0; s < 2; s++) { ry(Q1, ex); mul(Q1, Q1, rx(Q2, ey)); mul(wq[EYE[s]], wq[HEAD], Q1); chain(EYE[s]); rx(Q1, -lid); mul(wq[LID[s]], wq[HEAD], Q1); sub(T, bind[LID[s]], bind[EYE[s]]); rot(U, wq[LID[s]], T); set(wp[LID[s]], wp[EYE[s]][0] + U[0], wp[EYE[s]][1] + U[1], wp[EYE[s]][2] + U[2]); }
  }
  // flat on the ground, up on the elbows, following the slope
  function prone(dt, spd, root) {
    const w = ease(clamp(S.prone, 0, 1)), c = Math.cos(root.yaw), s = Math.sin(root.yaw), g = env.ground, a = g(root.x - s * .8, root.z - c * .8), b = g(root.x + s * .9, root.z + c * .9); S.tilt = damp(S.tilt, clamp(Math.atan2(a - b, 1.7), -.6, .6), 8, dt); const mid = (a + b) / 2 - root.y;
    rx(L, S.tilt); const crawl = Math.sin(S.phase * PI * 2) * clamp(spd * 1.4, 0, 1); set(T, 0, .118 + (D.fat.body - 1) * .06, .42); rot(U, L, T); for (let k = 0; k < 3; k++) wp[PELVIS][k] += (U[k] + (k === 1 ? mid : 0) - wp[PELVIS][k]) * w;
    const put = (i, pitch, yaw, roll) => { rx(Q1, pitch); mul(Q1, Q1, rz(Q2, yaw)); mul(Q1, Q1, ry(Q3, roll)); mul(Q1, L, Q1); mix(wq[i], wq[i], Q1, w); };
    put(PELVIS, -1.53, crawl * .1, crawl * .12); put(SPINE, -1.42, crawl * .06, crawl * .06); chain(SPINE); put(SPINE1, -1.28, 0, 0); chain(SPINE1); put(SPINE2, -1.13, -crawl * .05, 0); chain(SPINE2); put(NECK, -.55, 0, 0); chain(NECK);
    ry(Q1, S.yaw + pose.look * (1 - S.aim)); mul(Q1, Q1, rx(Q2, S.pitch * .8 - .06)); mul(Q1, Q1, rz(Q2, -S.aim * .16)); mix(wq[HEAD], wq[HEAD], Q1, w); chain(HEAD);
    for (let k = 0; k < 2; k++) { const m = k ? 1 : -1, cr = Math.max(0, m * crawl); chain(THIGH[k]); const keep = [THIGH[k], CALF[k], FOOT[k], TOE[k]]; rx(Q1, -1.48 + cr * .25); mul(Q1, Q1, rz(Q2, m * (.16 + cr * .75))); mul(Q1, Q1, ry(Q3, -m * .5)); mul(wq[keep[0]], L, Q1); rx(Q1, -1.47 - cr * .1); mul(Q1, Q1, rz(Q2, m * (.14 - cr * .55))); mul(Q1, Q1, ry(Q3, -m * .5)); mul(wq[keep[1]], L, Q1); rx(Q1, -2.35); mul(Q1, Q1, ry(Q3, 0)); mul(Q1, rz(Q2, -m * .5), Q1); mul(wq[keep[2]], L, Q1); for (let j = 0; j < 4; j++) wq[keep[3]][j] = wq[keep[2]][j]; chain(CALF[k]); chain(FOOT[k]); chain(TOE[k]); }
  }
  // sitting or lying on the ground, leaning back by pose.recline (radians): hurt against a wall, or dragged by the shoulders
  function onFloor(dt) {
    let own = 0, bent = 0; for (const e of work.list) { const g = HAND_POSES[e.name].leg; if (g) { own = Math.max(own, e.to); bent = g > 0 ? 1 : 0; } } S.tend = damp(S.tend, own, 6, dt); if (own > .5) S.bent = damp(S.bent, bent, 5, dt); // tending a leg: that knee comes up and the back bends over it
    const w = ease(clamp(S.floor, 0, 1)), r = S.recline + (.12 - S.recline) * S.tend, pull = clamp(Math.hypot(S.vx, S.vz) * 1.2, 0, 1) * Math.sin(S.t * 7) * .04; for (let k = 0; k < 3; k++) wp[PELVIS][k] += ([0, .125, .12][k] - wp[PELVIS][k]) * w; const put = (b, a, y = 0) => { rx(Q1, a); if (y) mul(Q1, Q1, ry(Q2, y)); mix(wq[b], wq[b], Q1, w); };
    put(PELVIS, r * .9 + .12); put(SPINE, r * .95 - .02); chain(SPINE); put(SPINE1, r - .10); chain(SPINE1); put(SPINE2, r - .18 + pull); chain(SPINE2); put(NECK, r * .55 - .12); chain(NECK); ry(Q1, pose.look + S.yaw * .5); mul(Q1, Q1, rx(Q2, r * .3 - .12 + pose.lookPitch + S.pitch * .55)); mul(Q1, Q1, rz(Q2, .08)); mix(wq[HEAD], wq[HEAD], Q1, w); chain(HEAD);
    for (let s = 0; s < 2; s++) { const m = s ? 1 : -1, L4 = [THIGH[s], CALF[s], FOOT[s], TOE[s]]; for (const b of L4) for (let k = 0; k < 4; k++) aq[b][k] = wq[b][k]; chain(THIGH[s]); const up = s ? S.bent : 1 - S.bent; set(X, m * (.12 + .08 * up), .075, -.70 + (.28 - r * .16) * up); for (let k = 0; k < 3; k++) fp[s][k] = X[k]; set(POLE, m * .3, 1, -.15); reach(D.limb[s].leg, THIGH[s], CALF[s], FOOT[s], fp[s], POLE, false); rx(wq[FOOT[s]], 1.15 - .9 * up); mul(wq[FOOT[s]], ry(Q1, -m * .5), wq[FOOT[s]]); for (let k = 0; k < 4; k++) wq[TOE[s]][k] = wq[FOOT[s]][k]; for (const b of L4) { mix(wq[b], aq[b], wq[b], w); chain(b); } }
    S.chestYaw *= 1 - w; S.chestPitch += (r - S.chestPitch) * w;
  }
  // THIRD: hips, back and legs somewhere else than on the ground, worked out by src/player/limbs.js in the space of his root
  function deed(d) {
    const w = clamp(d.k, 0, 1); if (w < .004) return; for (let s = 0; s < 2; s++) for (const b of [THIGH[s], CALF[s], FOOT[s], TOE[s]]) for (let k = 0; k < 4; k++) aq[b][k] = wq[b][k];
    for (let k = 0; k < 3; k++) wp[PELVIS][k] += (d.pel[k] * (k === 1 ? D.k : 1) - wp[PELVIS][k]) * w; const put = (b, a, f) => { ry(Q1, d.turn * f + S.yaw * .5 * f); mul(Q1, Q1, rx(Q2, a)); mul(Q1, Q1, rz(Q2, d.roll * (1 - f * .6))); mix(wq[b], wq[b], Q1, w); if (b !== PELVIS) chain(b); };
    if (w > .01) { put(PELVIS, d.tilt, 0); chain(SPINE); put(SPINE, d.tilt + d.bend * .3, .3); chain(SPINE1); put(SPINE1, d.tilt + d.bend * .7, .6); chain(SPINE2); put(SPINE2, d.tilt + d.bend, 1); const a = d.tilt + d.bend; chain(NECK); ry(Q1, (S.yaw + pose.look) * .5); mul(Q1, Q1, rx(Q2, a * .5 + d.head * .3)); mix(wq[NECK], wq[NECK], Q1, w); chain(HEAD); ry(Q1, S.yaw + pose.look); mul(Q1, Q1, rx(Q2, a * .22 + d.head * .5)); mix(wq[HEAD], wq[HEAD], Q1, w); }
    for (let s = 0; s < 2; s++) { chain(THIGH[s]); set(fp[s], d.feet[s][0], d.feet[s][1], d.feet[s][2]); set(POLE, d.pole[s][0], d.pole[s][1], d.pole[s][2]); reach(D.limb[s].leg, THIGH[s], CALF[s], FOOT[s], fp[s], POLE, false); rx(wq[FOOT[s]], -d.toe[s]); mul(wq[FOOT[s]], ry(Q1, -(s ? 1 : -1) * .12), wq[FOOT[s]]); for (let k = 0; k < 4; k++) wq[TOE[s]][k] = wq[FOOT[s]][k]; for (const b of [THIGH[s], CALF[s], FOOT[s], TOE[s]]) { mix(wq[b], aq[b], wq[b], w); chain(b); } }
    S.chestYaw += (d.turn + S.yaw * .5 - S.chestYaw) * w; S.chestPitch += (d.tilt + d.bend - S.chestPitch) * w;
  }
  function seated() { for (let s = 0; s < 2; s++) { const m = s ? 1 : -1; chain(THIGH[s]); if (pose.seat) set(X, m * .14, .09, -.27 - (s ? .06 : -.08)); else set(X, m * .15 + (s ? -.03 : 0), -.31, -.68 - (s ? .04 : 0)); for (let k = 0; k < 3; k++) fp[s][k] = X[k]; set(POLE, m * .25, 1, -.5); reach(D.limb[s].leg, THIGH[s], CALF[s], FOOT[s], fp[s], POLE, false); rx(wq[FOOT[s]], pose.seat ? .02 : .55); mul(wq[FOOT[s]], ry(Q1, -m * .1), wq[FOOT[s]]); for (let k = 0; k < 4; k++) wq[TOE[s]][k] = wq[FOOT[s]][k]; chain(TOE[s]); } }

  // ---- falling down ----
  // sixteen points joined by sticks; the joints of the living pose are the start, the ground stops them
  const PT = [THIGH[0], THIGH[1], ARM[0], ARM[1], NECK, -1, FORE[0], -2, FORE[1], -3, CALF[0], FOOT[0], CALF[1], FOOT[1], TOE[0], TOE[1]], RAD = [.115, .115, .1, .1, .08, .1, .05, .04, .05, .04, .07, .065, .07, .065, .035, .035], MASS = [.25, .25, .3, .3, .4, .5, 1, 1.4, 1, 1.4, .7, 1, .7, 1, 1.5, 1.5];
  const STICK = [[0, 1, 1], [2, 3, 1], [2, 4, 1], [3, 4, 1], [0, 2, .5], [1, 3, .5], [0, 3, .25], [1, 2, .25], [0, 4, .3], [1, 4, .3], [4, 5, 1], [2, 5, .25], [3, 5, .25], [2, 6, 1], [6, 7, 1], [3, 8, 1], [8, 9, 1], [0, 10, 1], [10, 11, 1], [1, 12, 1], [12, 13, 1], [11, 14, 1], [13, 15, 1], [10, 14, .3], [12, 15, .3]];
  const APART = [[0, 11, .34], [1, 13, .34], [2, 7, .24], [3, 9, .24], [10, 12, .17], [11, 13, .14], [5, 10, .5], [5, 12, .5], [7, 9, .1], [6, 0, .16], [8, 1, .16]];
  function die(dx, dy, dz, root) {
    const P = [], O = []; for (let i = 0; i < 16; i++) { const b = PT[i]; let q; if (b >= 0) q = wp[b].slice(); else if (b === -1) { rot(T, wq[HEAD], [0, .1, -.015]); q = [wp[HEAD][0] + T[0], wp[HEAD][1] + T[1], wp[HEAD][2] + T[2]]; } else { const s = b === -2 ? 0 : 1, h = D.hand[s].dir; rot(T, wq[HAND[s]], h); q = [wp[HAND[s]][0] + T[0] * .07, wp[HAND[s]][1] + T[1] * .07, wp[HAND[s]][2] + T[2] * .07]; } P.push(q); O.push(q.slice()); }
    const c = Math.cos(root.yaw), s = Math.sin(root.yaw), lx = dx * c - dz * s, lz = dx * s + dz * c, h = 1 / 120; const rnd = (Math.random() - .5) * .5;
    for (let i = 0; i < 16; i++) { const up = i === 5 || i === 4 || i === 2 || i === 3 ? 1.5 : i < 2 ? .6 : i > 9 ? -.05 : .7; O[i][0] -= (S.vx * (i > 9 ? .55 : 1) + lx * 1.1 * up + (i === 2 ? rnd : i === 3 ? -rnd : 0)) * h; O[i][2] -= (S.vz * (i > 9 ? .55 : 1) + lz * 1.1 * up + (i === 2 ? -rnd : rnd) * .4) * h; }
    const R = STICK.map(([a, b]) => Math.hypot(P[a][0] - P[b][0], P[a][1] - P[b][1], P[a][2] - P[b][2])); const lim = [D.limb[0], D.limb[1]]; R[13] = lim[0].arm.lu; R[15] = lim[1].arm.lu; R[17] = lim[0].leg.lu; R[18] = lim[0].leg.ll; R[19] = lim[1].leg.lu; R[20] = lim[1].leg.ll;
    dead = { P, O, R, t: 0, acc: 0, still: 0, sleep: false, stand: P.map(p => p.slice()), fwd: v3(), hinge: [v3(), v3(), v3(), v3()], gun: gun.on ? { a: v3(), b: v3(), oa: v3(), ob: v3(), l: gun.butt + Math.max(gun.fore[2] * -1, .1) } : null, hp: wp[PELVIS].slice() };
    if (dead.gun) { const g = dead.gun; rot(T, gun.q, set(U, 0, 0, gun.butt)); rot(W, gun.q, set(U, 0, 0, gun.fore[2])); for (let k = 0; k < 3; k++) { g.a[k] = gun.p[k] + T[k]; g.b[k] = gun.p[k] + W[k]; g.oa[k] = g.a[k] + (k === 1 ? -.004 : 0) - (k === 0 ? S.vx : k === 2 ? S.vz : 0) * h; g.ob[k] = g.b[k] - (k === 0 ? S.vx : k === 2 ? S.vz : 0) * h; } g.l = Math.hypot(g.a[0] - g.b[0], g.a[1] - g.b[1], g.a[2] - g.b[2]); }
  }
  const floorAt = (x, z, root) => { const c = Math.cos(root.yaw), s = Math.sin(root.yaw); return env.ground(root.x + x * c + z * s, root.z - x * s + z * c) - root.y; };
  function ragdoll(dt, root) {
    const d = dead, { P, O, R } = d; d.t += dt; if (!d.sleep) { d.acc = Math.min(d.acc + dt, .06); const h = 1 / 120; let moved = 0;
      while (d.acc >= h) { d.acc -= h; const tone = Math.max(0, 1 - d.t / .45), g = FALL * h * h;
        for (let i = 0; i < 16; i++) { const p = P[i], o = O[i], k = .994; for (let j = 0; j < 3; j++) { const v = (p[j] - o[j]) * k; o[j] = p[j]; p[j] += v; } p[1] -= g; moved = Math.max(moved, Math.abs(p[0] - o[0]) + Math.abs(p[1] - o[1]) + Math.abs(p[2] - o[2])); }
        if (tone > 0) { // the legs give way first: knees forward, the back still holds for a moment
          for (const k of [10, 12]) { P[k][2] -= .0009 * tone; } }
        for (let it = 0; it < 9; it++) {
          for (let k = 0; k < STICK.length; k++) { const [a, b, st] = STICK[k], p = P[a], q = P[b], x = q[0] - p[0], y = q[1] - p[1], z = q[2] - p[2], l = Math.sqrt(x * x + y * y + z * z) || 1e-5, w = MASS[a] + MASS[b], f = (l - R[k]) / l * st / w, u = f * MASS[a], v = f * MASS[b]; p[0] += x * u; p[1] += y * u; p[2] += z * u; q[0] -= x * v; q[1] -= y * v; q[2] -= z * v; }
          for (const [a, b, m] of APART) { const p = P[a], q = P[b], x = q[0] - p[0], y = q[1] - p[1], z = q[2] - p[2], l = Math.sqrt(x * x + y * y + z * z) || 1e-5; if (l < m) { const f = (l - m) / l * .5; p[0] += x * f; p[1] += y * f; p[2] += z * f; q[0] -= x * f; q[1] -= y * f; q[2] -= z * f; } }
          // knees bend back, elbows bend forward: push the joint to its own side of the limb
          sub(X, P[1], P[0]); unit(X); set(Y, (P[2][0] + P[3][0] - P[0][0] - P[1][0]), (P[2][1] + P[3][1] - P[0][1] - P[1][1]), (P[2][2] + P[3][2] - P[0][2] - P[1][2])); unit(Y); cross(Z, Y, X); unit(Z); // ahead
          for (const [a, k, b, sg] of [[0, 10, 11, 1], [1, 12, 13, 1], [2, 6, 7, -1], [3, 8, 9, -1]]) { const mx = P[k][0] - (P[a][0] + P[b][0]) / 2, my = P[k][1] - (P[a][1] + P[b][1]) / 2, mz = P[k][2] - (P[a][2] + P[b][2]) / 2, e = (mx * Z[0] + my * Z[1] + mz * Z[2]) * sg; if (e < .015) { const f = (.015 - e) * .35 * sg; for (let j = 0; j < 3; j++) { P[k][j] += Z[j] * f; P[a][j] -= Z[j] * f * .3; P[b][j] -= Z[j] * f * .5; } } }
          if (it % 3 === 2) for (let i = 0; i < 16; i++) { const p = P[i], fl = floorAt(p[0], p[2], root) + RAD[i]; if (p[1] < fl) { const o = O[i]; p[1] = fl; const fr = i > 9 ? .8 : .55; o[0] += (p[0] - o[0]) * fr; o[2] += (p[2] - o[2]) * fr; o[1] = Math.max(o[1], fl - .002); } }
        }
        const G1 = d.gun; if (G1) { for (const [p, o] of [[G1.a, G1.oa], [G1.b, G1.ob]]) { for (let j = 0; j < 3; j++) { const v = (p[j] - o[j]) * .995; o[j] = p[j]; p[j] += v; } p[1] -= g; } for (let it = 0; it < 3; it++) { sub(X, G1.b, G1.a); const l = len(X), f = (l - G1.l) / l * .5; for (let j = 0; j < 3; j++) { G1.a[j] += X[j] * f; G1.b[j] -= X[j] * f; } for (const [p, o] of [[G1.a, G1.oa], [G1.b, G1.ob]]) { const fl = floorAt(p[0], p[2], root) + .035; if (p[1] < fl) { p[1] = fl; o[1] = fl; o[0] += (p[0] - o[0]) * .35; o[2] += (p[2] - o[2]) * .35; } } } }
      }
      d.still = moved < .0012 ? d.still + dt : 0; if (d.t > 1.2 && (d.still > .3 || d.t > 5)) d.sleep = true; }
    // points back to bones
    sub(X, P[1], P[0]); unit(X); set(Y, (P[2][0] + P[3][0] - P[0][0] - P[1][0]), (P[2][1] + P[3][1] - P[0][1] - P[1][1]), (P[2][2] + P[3][2] - P[0][2] - P[1][2])); unit(Y); ortho(set(Z, X[0], X[1], X[2]), Y); frame(G, [0, 1, 0], [1, 0, 0], Y, Z); sub(X, P[3], P[2]); unit(X); set(U, P[4][0] - (P[0][0] + P[1][0]) / 2, P[4][1] - (P[0][1] + P[1][1]) / 2, P[4][2] - (P[0][2] + P[1][2]) / 2); unit(U); ortho(X, U); frame(H, [0, 1, 0], [1, 0, 0], U, X);
    const fade = clamp(d.t / .12, 0, 1); mix(wq[PELVIS], wq[PELVIS], G, fade); rot(T, wq[PELVIS], set(U, 0, off[THIGH[0]][1], off[THIGH[0]][2])); for (let k = 0; k < 3; k++) wp[PELVIS][k] = (P[0][k] + P[1][k]) / 2 - T[k]; for (let b = SPINE; b <= SPINE2; b++) { mix(M, G, H, b / 3); mix(wq[b], wq[b], M, fade); chain(b); }
    mix(wq[NECK], wq[NECK], H, fade * .3); chain(NECK); sub(Y, P[5], P[4]); unit(Y); rot(X, H, set(T, 1, 0, 0)); ortho(X, Y); frame(M, [0, 1, 0], [1, 0, 0], Y, X); mix(wq[HEAD], wq[HEAD], M, fade); mix(wq[NECK], H, M, .5); chain(NECK); chain(HEAD);
    rot(E, G, set(T, 1, 0, 0)); for (let s = 0; s < 2; s++) { chain(THIGH[s]); for (let k = 0; k < 3; k++) fp[s][k] = P[s ? 13 : 11][k]; sub(X, P[s ? 12 : 10], P[s]); sub(Y, P[s ? 13 : 11], P[s]); unit(Y); ortho(X, Y); rot(W, G, set(T, 0, 0, -1)); set(POLE, X[0] + W[0] * .15, X[1] + W[1] * .15, X[2] + W[2] * .15); reach(D.limb[s].leg, THIGH[s], CALF[s], FOOT[s], fp[s], POLE, false); const a = s ? 13 : 11, t = s ? 15 : 14; sub(X, P[t], P[a]); unit(X); sub(U, bind[TOE[s]], bind[FOOT[s]]); unit(U); rot(E, wq[CALF[s]], set(T, 1, 0, 0)); ortho(E, X); set(W, 1, 0, 0); ortho(W, U); frame(wq[FOOT[s]], U.slice(), W.slice(), X.slice(), E.slice()); for (let k = 0; k < 4; k++) wq[TOE[s]][k] = wq[FOOT[s]][k]; chain(TOE[s]);
      mul(wq[CLAV[s]], wq[SPINE2], setq(Q1, 0, 0, 0, 1)); chain(CLAV[s]); chain(ARM[s]); const el = P[s ? 8 : 6], ha = P[s ? 9 : 7]; sub(X, el, wp[ARM[s]]); sub(Y, ha, wp[ARM[s]]); const hl = len(Y); unit(Y); ortho(X, Y); rot(W, H, set(T, 0, 0, 1)); set(POLE, X[0] + W[0] * .15, X[1] + W[1] * .15, X[2] + W[2] * .15); reach(D.limb[s].arm, ARM[s], FORE[s], HAND[s], ha, POLE, true); for (let k = 0; k < 4; k++) wq[HAND[s]][k] = wq[FORE[s]][k]; fingers[s].a = HANDS.rest; const fl = floorAt(wp[HAND[s]][0], wp[HAND[s]][2], root) + .03; if (wp[HAND[s]][1] < fl) wp[HAND[s]][1] = fl; }
    const g = d.gun; if (g) { sub(X, g.b, g.a); unit(X); set(Z, 0, .15, 0); Z[0] += -X[2]; Z[2] += X[0]; ortho(Z, X); if (d.t < .5) { rot(Y, gun.q, set(T, 0, 1, 0)); const f = d.t / .5; for (let k = 0; k < 3; k++) Z[k] = Y[k] * (1 - f) + Z[k] * f; ortho(Z, X); } frame(gun.q, [0, 0, -1], [0, 1, 0], X, Z); rot(T, gun.q, set(U, 0, 0, -gun.butt)); for (let k = 0; k < 3; k++) gun.p[k] = g.a[k] + T[k]; }
    for (let s = 0; s < 2; s++) chain(EYE[s]); for (let k = 0; k < 3; k++) eye[k] = (wp[EYE[0]][k] + wp[EYE[1]][k]) / 2;
  }

  // bone matrices for the shader
  function write(out) {
    for (let i = 0; i < n; i++) { const q = wq[i], p = wp[i], b = bind[i], o = i * 16, x = q[0], y = q[1], z = q[2], w = q[3], xx = x * x * 2, yy = y * y * 2, zz = z * z * 2, xy = x * y * 2, xz = x * z * 2, yz = y * z * 2, wx = w * x * 2, wy = w * y * 2, wz = w * z * 2;
      const a = 1 - yy - zz, d = xy + wz, g = xz - wy, e = xy - wz, f = 1 - xx - zz, h = yz + wx, k = xz + wy, l = yz - wx, m = 1 - xx - yy; out[o] = a; out[o + 1] = d; out[o + 2] = g; out[o + 3] = 0; out[o + 4] = e; out[o + 5] = f; out[o + 6] = h; out[o + 7] = 0; out[o + 8] = k; out[o + 9] = l; out[o + 10] = m; out[o + 11] = 0;
      out[o + 12] = p[0] - a * b[0] - e * b[1] - k * b[2]; out[o + 13] = p[1] - d * b[0] - f * b[1] - l * b[2]; out[o + 14] = p[2] - g * b[0] - h * b[1] - m * b[2]; out[o + 15] = 1; } }
  // ray against the capsules, in the person's own frame
  function hit(o, d, max) {
    let best = max, part = null; for (const [a, b, r0, name] of CAPS) { const p = wp[a]; let q = b < 0 ? null : wp[b], r = r0 * D.fat[name]; if (b < 0) { rot(T, wq[a], set(U, 0, .11, -.02)); q = set(W, p[0] + T[0], p[1] + T[1], p[2] + T[2]); }
      const ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2], wx = o[0] - p[0], wy = o[1] - p[1], wz = o[2] - p[2], uu = ux * ux + uy * uy + uz * uz, ud = ux * d[0] + uy * d[1] + uz * d[2], uw = ux * wx + uy * wy + uz * wz, dw = d[0] * wx + d[1] * wy + d[2] * wz, ww = wx * wx + wy * wy + wz * wz, A = uu - ud * ud, B = uu * dw - uw * ud, C = uu * ww - uw * uw - r * r * uu, disc = B * B - A * C; let t = -1;
      if (A > 1e-8 && disc >= 0) { const s = (-B - Math.sqrt(disc)) / A, y = uw + s * ud; if (y > 0 && y < uu) t = s; } if (t < 0) for (const e of [p, q]) { const ex = o[0] - e[0], ey = o[1] - e[1], ez = o[2] - e[2], bb = d[0] * ex + d[1] * ey + d[2] * ez, cc = ex * ex + ey * ey + ez * ez - r * r, di = bb * bb - cc; if (di >= 0) { const s = -bb - Math.sqrt(di); if (s >= 0 && (t < 0 || s < t)) t = s; } }
      if (t >= 0 && t < best) { best = t; part = name; } } return part ? { t: best, part } : null; }
  const hands = {
    // Blend a named pose in or out: pose('phone', 1), later pose('phone', 0). o: { side: -1 | 1 (one hand only), t: phase 0..1 if you want to lead the action yourself, rate: how fast (0 = k is used as it is) }
    pose(name, k = 1, o = {}) { if (!HAND_POSES[name]) return false; let e = work.list.find(x => x.name === name); if (!e) { if (k <= 0) return true; e = { name, k: 0, to: 0, clock: 0 }; work.list.push(e); } e.to = clamp(k, 0, 1); e.side = o.side === 'left' ? -1 : o.side === 'right' ? 1 : o.side || 0; e.t = o.t ?? null; e.rate = o.rate ?? 11; return true; },
    // One hand to a place, given in this person's own space. d: where the fingers point, n: where the palm looks
    reach(s, p, k, o = {}, d = o.d, n = o.n) { let r = work.far[s]; if (!r) { if (!p) return; r = work.far[s] = { k: 0, w: [0, 0, 0], d: [0, 0, 0], n: [0, 0, 0] }; } if (p) { const a = wp[ARM[s]]; for (let i = 0; i < 3; i++) { r.w[i] = p[i]; r.d[i] = d ? d[i] : p[i] - a[i]; r.n[i] = n ? n[i] : i ? i > 1 ? -.3 : -.75 : s ? -.35 : .35; } unit(r.d); r.f = o.fingers || 'open'; r.along = o.along; r.out = o.out; r.trig = o.trigger; } r.to = p ? clamp(k ?? 1, 0, 1) : 0; r.rate = o.rate ?? 11; },
    clear(rate = 11) { for (const e of work.list) { e.to = 0; e.rate = rate; } for (const r of work.far) if (r) { r.to = 0; r.rate = rate; } }, get now() { return work.list.filter(e => e.to > 0).map(e => e.name); }, work,
  };
  return Object.assign(api, { hands, pose, S, style, D, gun, wheel, wp, wq, eye, feet, update, write, hit, die, isDead: () => !!dead, asleep: () => !!dead && dead.sleep,
    kick(k) { spring.kickV += k * 16; }, flinch(x, z, k = 1) { spring.fxV += -x * 1.9 * k; spring.fzV += z * 1.9 * k; }, revive() { dead = null; for (const f of feet) f.ready = false; } });
}
