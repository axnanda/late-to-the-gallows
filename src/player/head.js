// What the head does while the body works: steps, breath, weight, leaning, landing, tripping. Pure numbers, drawn as curves by dev/player-test.mjs curves.
// The rule against sickness: whatever the head shifts, the eyes turn back a little, so that what lies some metres ahead stays where it is on the screen.
import { clamp, lerp, ss } from './move.js';
const R = Math.PI / 180, TAU = Math.PI * 2, damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
class Spring { constructor(w, z) { this.w = w; this.z = z; this.x = 0; this.v = 0; } step(dt, to = 0) { const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n; for (let i = 0; i < n; i++) { this.v += (this.w * this.w * (to - this.x) - 2 * this.z * this.w * this.v) * h; this.x += this.v * h; } return this.x; } }
export function createHead() {
  const out = { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0, fov: 0 }, sp = { y: new Spring(9.5, .72), pitch: new Spring(10, .7), roll: new Spring(9, .62), x: new Spring(10, .8), z: new Spring(8, .85), yaw: new Spring(12, .8) }, H = { out, breath: 0, lung: 0, rate: .25, gait: 0, bobX: 0, bobY: 0, floor: null, sp };
  let ph = 0, amp = 0, runK = 0, vx = 0, vz = 0, eyeV = 0, eye0 = null, tT = 9, tK = 0, tD = 1, shakeT = 0, slideK = 0, lat = 0, along = 0, gap = 0;
  H.reset = () => { H.floor = null; gap = 0; eye0 = null; amp = 0; for (const k in sp) sp[k].x = sp[k].v = 0; tT = 9; };
  H.kick = o => { for (const k in o) if (sp[k]) sp[k].v += o[k]; };
  H.trip = (k, dir) => { tT = 0; tK = k; tD = dir; };
  // S: the state of move.js. o {wind 0..1, aim 0..1, motion 0..1.5, fx, yaw, held (holding breath), cold 0..1, seated}
  H.step = (dt, S, o = {}) => {
    const M = o.motion ?? 1, aim = o.aim || 0, fx = o.fx || {}, wind = o.wind ?? 1, st = S.stance, v = S.speed, ground = S.grounded && (S.mode === 'walk' || S.mode === 'down'); let x = 0, y = 0, z = 0, pitch = 0, yaw = 0, roll = 0;
    // steps: down on the heel, up over the standing leg, from side to side. p runs 0..1 from heel to heel
    const p = S.phase, side = S.foot ? 1 : -1; amp = damp(amp, ground ? clamp(v / 1.1) : 0, ground ? 7 : 12, dt); runK = damp(runK, S.run ? 1 : 0, 5, dt); const calm = 1 - .8 * aim, a = amp * calm;
    const ay = (st > 1.4 ? .012 : lerp(.0115, .0085, clamp(st))) * clamp(v / (st > 1.4 ? .7 : 3), .45, 1.1) + runK * .0125, ax = st > 1.4 ? .022 : lerp(.0085, .011, clamp(st)) + runK * .004, limp = (fx.limp || 0) * ((S.foot === 0) === (fx.limpSide === 'L') ? 1 : 0);
    const by = a * (-ay * Math.cos(p * TAU) - .0035 * runK * Math.cos(p * TAU * 2 + .5) - limp * .03 * Math.sin(p * Math.PI)), bx = a * ax * side * Math.sin(p * Math.PI); y += by; x += bx; H.bobX = bx; H.bobY = by; H.gait = a;
    pitch += -by / 7 + a * (.1 + .15 * runK) * R * Math.sin(p * TAU + .6); yaw += bx / 7; roll += -a * side * (.22 + .38 * runK + (st > 1.4 ? .8 : 0)) * R * Math.sin(p * Math.PI) - limp * a * 1.4 * R * (fx.limpSide === 'L' ? -1 : 1) * Math.sin(p * Math.PI);
    // leaning into it: speeding up, slowing down, turning
    const cs = Math.cos(o.yaw || 0), sn = Math.sin(o.yaw || 0), ax2 = (S.vel.x - vx) / dt, az2 = (S.vel.z - vz) / dt; vx = S.vel.x; vz = S.vel.z; lat = damp(lat, clamp(ax2 * cs - az2 * sn, -9, 9), 6, dt); along = damp(along, clamp(-ax2 * sn - az2 * cs, -9, 9), 5, dt); if (ground) { roll += -lat * .1 * R * calm; pitch += -along * .085 * R * calm; z += -along * .003; }
    // breath: slow and small at rest, deep when spent
    const need = clamp(1 - wind); H.rate = damp(H.rate, (o.held ? 0 : lerp(.23, .72, need ** .8)) * (1 + (o.cold || 0) * .25), 1.2, dt); H.breath += H.rate * dt; const b = Math.sin(H.breath * TAU), deep = (o.held ? 0 : lerp(.0022, .0105, need * need)) * (st > 1.4 ? .6 : 1); H.lung = b; y += b * deep; pitch += b * deep * (aim > .5 ? .14 : .3);
    if (o.cold > .02) { shakeT += dt; const q = Math.sin(shakeT * 61) * Math.sin(shakeT * 7.3) * o.cold; x += q * .0012; roll += q * .12 * R; }
    // going down and getting up: the head leads, and nods
    if (eye0 === null) eye0 = S.eye; const ev = (S.eye - eye0) / dt; eye0 = S.eye; eyeV = damp(eyeV, clamp(ev, -3, 3), 14, dt); pitch += clamp(eyeV * 1.5, -3.2, 2.2) * R; z += -.075 * S.crouch - .22 * S.prone; if (S.shifting && st > 1) roll += Math.sin(clamp(st - 1) * Math.PI) * 1.6 * R;
    // round the corner
    const L = S.lean, w = lerp(.32, .2, S.prone); x += L * w * Math.cos(L * .4); y -= Math.abs(L) * L * L * .035 + Math.abs(L) * .02; roll -= L * 9 * R;
    // off the ground and back
    if (S.land > 1.2) { sp.y.v -= Math.min(4.6, S.land * .5); sp.pitch.v -= Math.min(1.5, S.land * .085); sp.roll.v += (S.foot ? 1 : -1) * S.land * .025; }
    if (S.mode === 'mantle' && S.vault) { const k = S.vault.k || 0, big = S.vault.up > 1.2 ? 1 : .55; pitch += ((S.vault.up > 1.2 ? -17 : S.vault.hop ? -22 : -20) * ss(0, .34, k) * (1 - ss(.45, 1, k)) * big + 3 * Math.sin(k * TAU) * big) * R; roll += 2.6 * Math.sin(k * Math.PI) * big * R * (S.vault.hop ? 1.5 : 1); x += .03 * Math.sin(k * TAU) * big; }
    if (S.mode === 'slide') { sp.roll.v += (2.6 * R - sp.roll.x) * dt * 60; shakeT += dt; const j = clamp(v / 6) * .0035; y += Math.sin(shakeT * 47) * j + Math.sin(shakeT * 31) * j * .6; } slideK = damp(slideK, S.mode === 'slide' ? 1 : 0, S.mode === 'slide' ? 13 : 8, dt); y -= .3 * slideK; pitch += 1.2 * R * slideK; z += .12 * slideK;
    if (S.mode === 'climb' && S.climb) { const c = S.climb, q = Math.sin(c.rung / (c.kind === 'tree' ? .36 : .3) * Math.PI) * (S.foot ? 1 : -1) * clamp(Math.abs(c.v) / .5); x += q * .024; roll += q * 1.1 * R; y += Math.abs(q) * .008; }
    if (S.mode === 'swim') { const q = Math.sin((S.stroke || 0) * TAU); roll += Math.sin((S.stroke || 0) * Math.PI) * 1.4 * R; y += q * .018; pitch += q * .8 * R; }
    // caught by a root: down and forward, a hand out, up again
    if (tT < 1.1) { tT += dt; const k = tT / 1.05, q = Math.sin(Math.min(1, k * 1.9) * Math.PI * .5) * (1 - ss(.35, 1, k)); y -= .2 * q * tK; z -= .16 * q * tK; pitch -= 10 * q * tK * R; roll += 5 * q * tK * tD * R; x += .05 * q * tK * tD; }
    if (S.mode === 'down') { roll += (o.downRoll ?? 14) * R; }
    // springs: landings, blows, whatever others kick
    const lim = { y: .5, pitch: .5, roll: .4, x: .2, z: .2, yaw: .3 }; for (const k in sp) { const q = sp[k]; q.step(dt); if (Math.abs(q.x) > lim[k]) { q.x = Math.sign(q.x) * lim[k]; q.v *= .5; } }
    // uneven ground and steps come in softly
    const gy = S.pos.y; if (H.floor === null || Math.abs(gy - H.floor) > 1.2 || S.mode === 'climb') { H.floor = gy; gap = 0; } else { if (!S.grounded && S.mode !== 'swim' || S.mode === 'mantle') H.floor = gy + gap * Math.exp(-7 * dt); else H.floor = damp(H.floor, gy, 15 + v * 2.2, dt); gap = H.floor - gy; }
    const lean = L * w; out.x = (x - lean) * M + lean + sp.x.x * M; out.y = H.floor - gy + y * M + sp.y.x; out.z = z + sp.z.x * M; const ro = -L * 9 * R; out.pitch = (pitch + sp.pitch.x) * M; out.yaw = (yaw + sp.yaw.x) * M; out.roll = (roll - ro + sp.roll.x) * M + ro * (o.leanRoll ?? 1); out.fov = runK * 4 * clamp(v / 5.2) * Math.min(1, M); return out;
  };
  return H;
}
