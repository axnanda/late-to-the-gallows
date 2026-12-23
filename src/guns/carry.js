// The kit in your hands (not the guns): where a thing sits before the eye and where the hands lie on it.
//   guns.carry(id, model, dt) every frame while it is held: places the model (already in the scene) and the hands; guns.carry(null) lets go. Things without a row are held like a small box.
import * as THREE from 'three';
const V3 = THREE.Vector3, V = (x, y, z) => new V3(x, y, z).normalize(), P = (x, y, z) => new V3(x, y, z), damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
// at: x y z of its foot from the eye, then pitch yaw roll. L, R: a point on the thing under the palm, which way the hand points, which way the palm looks, all in the thing's own space (x right, y up, z to you)
const UNDER = { d: V(.42, .20, -.88), n: V(.20, .97, .10), along: .075 };
export const CARRY = {
  dazzle: { at: [-.115, -.150, -.400, .03, -.02, .05], L: { ...UNDER, p: P(0, .013, .012), out: .021, f: 'grip' } }, lamp: { at: [-.115, -.150, -.400, .03, -.02, .05], L: { ...UNDER, p: P(0, .015, .040), out: .022, f: 'grip' } },
  lrf: { at: [-.105, -.175, -.390, .05, -.04, .04], L: { ...UNDER, p: P(.001, 0, .020), out: .016, f: 'hold' } },
  scanner: { at: [-.120, -.235, -.410, -.24, .20, -.05], L: { p: P(0, .058, -.014), d: V(.86, .44, -.12), n: V(.10, .06, .99), along: .080, out: .017, f: 'hold' } }, radio: { at: [-.120, -.225, -.400, -.24, .20, -.05], L: { p: P(0, .055, -.014), d: V(.86, .44, -.12), n: V(.10, .06, .99), along: .080, out: .017, f: 'hold' } },
  oven: { at: [0, -.640, -.640, .10, 0, 0], big: 1, L: { p: P(-.255, .120, .02), d: V(.34, .10, -.93), n: V(.93, .10, .34), along: .078, out: .020, f: 'fist' }, R: { p: P(.255, .120, .02), d: V(-.34, .10, -.93), n: V(-.93, .10, .34), along: .078, out: .020, f: 'fist' } },
};
const PLAIN = { at: [-.115, -.170, -.400, .03, 0, .03], L: { ...UNDER, p: P(0, 0, 0), out: .016, f: 'hold' } };
/* ARSENAL: what you throw. carry.wind 0..1: how far the arm is back over the shoulder */
CARRY.frag = CARRY.stun = { at: [-.120, -.130, -.370, .15, .30, .12], L: { ...UNDER, p: P(0, -.022, 0), out: .020, f: 'grip' } }; CARRY.firebottle = { at: [-.130, -.150, -.400, .10, .10, .10], L: { p: P(0, .07, .036), d: V(.86, .30, -.40), n: V(.05, .10, -.99), along: .080, out: .012, f: 'grip' } };
export function createCarry(ctx) {
  let now = null, up = 0, had = [false, false], t = 0, px = 0, py = 0; const q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), a = new V3(), b = new V3(), old = new THREE.Quaternion(), dq = new THREE.Quaternion(), w = [0, 1].map(() => ({ p: new V3(), o: { d: new V3(), n: new V3(), along: 0, out: 0, fingers: 'hold' } }));
  const let_ = () => { const h = ctx.player?.person?.hands; for (const s of [0, 1]) if (had[s]) { h?.reach?.(s ? 'right' : 'left', null, 0); had[s] = false; } };
  const carry = (id, m, dt = 1 / 60) => {
    if (!id || !m) { if (now) let_(); now = null; up = 0; return; } const C = ctx.eyes || ctx.camera, k = CARRY[id] || PLAIN, h = ctx.player?.person?.hands; if (now !== id) { now = id; up = 0; let_(); old.copy(C.quaternion); } up = Math.min(1, up + dt / (k.big ? .7 : .34)); t += dt; const r = up * up * (3 - 2 * up), g = ctx.player || {};
    // it lags behind the eyes, breathes, and swings a little with your steps
    dq.copy(old).invert().multiply(C.quaternion); old.copy(C.quaternion); const lag = Math.min(.05, dt) > 0 ? 1 : 0; px = damp(px + dq.y * lag * .30, 0, 9, dt); py = damp(py + dq.x * lag * .30, 0, 9, dt); const step = Math.min(1, (g.speed || 0) / 3), s = Math.sin(t * 7.4) * .005 * step, c = Math.abs(Math.cos(t * 7.4)) * .007 * step, br = Math.sin(t * 1.5) * .0016;
    const A = k.at, b_ = carry.wind || 0; a.set(A[0] + px + s - b_ * .20, A[1] - (1 - r) * (k.big ? .30 : .24) + br - c - py + b_ * .13, A[2] + (1 - r) * .06 + b_ * .30); e.set(A[3] + py * 1.4 - (1 - r) * .7, A[4] + px * 1.6, A[5] + s * 3); q.setFromEuler(e); m.quaternion.copy(C.quaternion).multiply(q); m.position.copy(a).applyQuaternion(C.quaternion).add(C.position); m.updateMatrixWorld(true);
    for (const i of [0, 1]) { const H = i ? k.R : k.L; if (!H) { if (had[i]) { h?.reach?.(i ? 'right' : 'left', null, 0); had[i] = false; } continue; } const o = w[i]; o.p.copy(H.p).applyMatrix4(m.matrixWorld); o.o.d.copy(H.d).applyQuaternion(m.quaternion); o.o.n.copy(H.n).applyQuaternion(m.quaternion); o.o.along = H.along; o.o.out = H.out; o.o.fingers = H.f; h?.reach?.(i ? 'right' : 'left', o.p, 1, o.o); had[i] = true; } void b;
  }; carry.wind = 0; return carry;
}
