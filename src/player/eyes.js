// What lies between the world and you: the eye, or the camera on your head. Fills gfx.lens and P.free, once a frame, nothing else does.
//   lead()   the hand leads, the gun follows it at once, the view a moment later. view + free is always exactly what the hand did: nothing is lost, the shot goes where the barrel points.
//   step()   blinks (only with a cause), what a flash leaves behind, focus on what is near, streaks in fast turns, the bend at the edge
// LENS: look natural|film|cam and lookK 0..100 (gfx/lens.js), what you hold before your eyes, the pressure of a blast, running out of breath, water and mud on the body camera.
// Settings (title.js): look, lookK, pGlare, pShade, pColour, pGrain, pFaults, pGlass, pHeat, pBody (lens.parts), lens eyes|cam, free, bend, blur, soft, blinks 0..1.5, each 0 = not at all.
import { clamp, lerp, ss } from './move.js'; import { createAround } from '../gfx/around.js';
const R = Math.PI / 180, damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
// how much of the hand's way the view takes at once; the window the gun may wander in (degrees); how long the view needs to come after
const LEAD = { eyes: { hip: [.75, 3, 2.2, .16], sights: [.92, .8, .6, .10] }, cam: { hip: [.40, 9, 6, .28], sights: [.55, 4, 3, .22] } };
export const leadOf = (cam, aim, i) => { const L = LEAD[cam ? 'cam' : 'eyes']; return lerp(L.hip[i], L.sights[i], aim); };
// f {yaw, pitch, w, h}, on 0..1.5. Returns what the view turns by. up: what the recoil adds, of which the head takes a third
export function leadStep(f, dt, x, y, kx, ky, { cam = false, aim = 0, on = 1 } = {}, out = { x: 0, y: 0 }) {
  f.w = damp(f.w || 0, leadOf(cam, aim, 1) * R * on, 12, dt); f.h = damp(f.h || 0, leadOf(cam, aim, 2) * R * on, 12, dt); const s = 1 - (1 - leadOf(cam, aim, 0)) * Math.min(1, on), ks = on > .01 ? .35 : 1;
  f.yaw += x * (1 - s) + kx * (1 - ks); f.pitch += y * (1 - s) + ky * (1 - ks); out.x = x * s + kx * ks; out.y = y * s + ky * ks;
  const l = Math.hypot(f.yaw / Math.max(f.w, 1e-6), f.pitch / Math.max(f.h, 1e-6)); if (l > 1) { const k = 1 - 1 / l, a = f.yaw * k, b = f.pitch * k; f.yaw -= a; f.pitch -= b; out.x += a; out.y += b; }
  const p = 1 - Math.exp(-dt / leadOf(cam, aim, 3)), a = f.yaw * p, b = f.pitch * p; f.yaw -= a; f.pitch -= b; out.x += a; out.y += b; return out;
}
export function createEyes(P, ctx) {
  const E = { look: 40, lids: 0, blinks: 0 }, opt = (k, d) => { const v = ctx.settings?.[k]; return v === undefined || v === null ? d : v; }, ev = ctx.events, out = { x: 0, y: 0 }, F = P.free ||= { yaw: 0, pitch: 0 };
  let bt = 9, hard = 1, next = 0, rayT = 0, inv = 1 / 40, smK = 0, smAge = 0, white = 0, wasUnder = false, dust = 0, phoneK = 0, heard = false, shock = 0, spent = 0, around = null;
  const lensNow = () => opt('lens', 'eyes') === 'cam' && P.seen !== 'behind';
  E.cam = lensNow;
  E.lead = (dt, inp, x, y, kx, ky) => {
    const S = P.S, free = P.weapon && !P.gunAway && !P.scoped && !P.holding && !P.busy && !(P.self.k > .2) && S.mode === 'walk' && !P.laid && !P.hidden?.in && P.seen !== 'behind' && P.alive; return leadStep(F, dt, x, y, kx, ky, { cam: lensNow(), aim: P.aim, on: free ? opt('free', 1) * (inp?.pad ? .5 : 1) : 0 }, out);
  };
  // An eye shuts for a reason: 60 ms down, 40 shut, 150 up. k: how far
  E.blink = (k = 1) => { if (lensNow() || !(opt('blinks', 1) > 0) || bt < next) return; bt = 0; hard = clamp(k); next = .9; E.blinks++; };
  // a bright flash seen: white for a moment, then a dull spot where it was; half gone after 1.8 s
  E.flash = (at, k = 1) => {
    const c = ctx.eyes || ctx.camera, L = ctx.gfx?.lens; if (!L?.smudge || !at) return; const e = c.matrixWorldInverse.elements, x = at.x, y = at.y, z = at.z, vz = e[2] * x + e[6] * y + e[10] * z + e[14]; if (vz > -.2) return; const p = c.projectionMatrix.elements, nx = (e[0] * x + e[4] * y + e[8] * z + e[12]) * p[0] / -vz, ny = (e[1] * x + e[5] * y + e[9] * z + e[13]) * p[5] / -vz; if (Math.abs(nx) > 1.1 || Math.abs(ny) > 1.1) return;
    const m = opt('blinks', 1); white = Math.max(white, .5 * k * Math.min(1, m)); if (lensNow() || !m) return; smK = Math.min(.9, k); smAge = 0; E.from = { x: P.yaw, y: P.pitch, nx: nx / 2, ny: ny / 2, size: .035 + .05 * k };
  };
  ev?.on?.('explosion', e => { const c = P.eye, d = Math.hypot(e.x - c.x, (e.y ?? c.y) - c.y, e.z - c.z), k = clamp(14 * Math.cbrt(e.power || 1) / Math.max(d, 1)); if (k < .12) return; E.flash({ x: e.x, y: (e.y ?? c.y) + .5, z: e.z }, k); E.blink(.5 + k); dust = Math.max(dust, clamp(k * 1.4 - .4)); /* LENS: */ shock = Math.max(shock, clamp(k * 1.25 - .2)); if (lensNow() && k > .35) for (let i = 0, n = 1 + Math.random() * k * 4; i < n; i++) spat(.012 + .05 * Math.random() ** 3); });
  // LENS: a clod on the glass of the body camera; it dries and drops off. size: part of the picture's height
  const spat = E.spat = (size = .03) => { const M = ctx.gfx?.lens?.mud; if (!M || !lensNow()) return; if (M.length > 4) M.shift(); M.push({ x: Math.random(), y: Math.random() * .9, r: size, k: 1 }); }; let mudWas = 0;
  ev?.on?.('starshell', e => { if (e?.pos || e?.x !== undefined) E.flash(e.pos || e, .4); });
  ev?.on?.('crack', e => { if (e.by !== 'you' && e.miss < 1.6) E.blink(1 - e.miss / 3); });
  E.hurt = k => E.blink(.6 + k);
  E.step = dt => {
    const G = ctx.gfx, L = G?.lens, cam = lensNow(), v = P.vehicle, m = opt('blinks', 1), S = P.S; if (!L?.smudge) return; const c = ctx.eyes || ctx.camera, glass = P.scoped || P.holding === 'binos';
    if (cam !== heard) { heard = cam; ctx.audio?.lens?.(cam ? 'cam' : 'ears'); } if (P.camOff) { L.plain(); return; } if (c !== ctx.camera && !c.userData.bent) c.userData.bent = ctx.camera.userData.bent; phoneK = damp(phoneK, ctx.phone?.up ? 1 : 0, 9, dt);
    if (S.under !== wasUnder) { wasUnder = S.under; E.blink(1); }
    // how far away is what you look at? One ray, ten times a second
    if ((rayT -= dt) <= 0) { rayT = .1; const t = P.cast && P.alive ? P.cast(c.position, P.camDir, 40, true) : 40; E.want = 1 / clamp(t, .5, 40); } inv += ((E.want ?? .025) - inv) * (1 - Math.exp(-7 * dt)); E.look = 1 / inv;
    bt += dt; const b = bt < .06 ? ss(0, .06, bt) : bt < .10 ? 1 : 1 - ss(.10, .25, bt); E.lids = cam ? 0 : b * hard * (P.alive ? 1 : 0); L.lids = E.lids > .02 ? E.lids : 0;
    white *= Math.exp(-dt / .09); L.white = white > .01 ? white : 0; dust = Math.max(0, dust - dt * .5); L.dirt = cam ? dust : 0;
    // LENS: which look, and how strong; what the pressure of a blast and an empty chest do to an eye; the phone or the notebook before it
    L.style = opt('look', 'natural') === 'film' ? 'film' : 'natural'; L.k = opt('lookK', 50) / 50; { const p = L.parts; p.glare = opt('pGlare', 1); p.shade = opt('pShade', 1); p.colour = opt('pColour', 1); p.grain = opt('pGrain', 1); p.faults = opt('pFaults', 1); p.glass = opt('pGlass', 1); p.heat = opt('pHeat', 1); p.body = opt('pBody', 1); p.soft = opt('soft', 1); } shock *= Math.exp(-dt / .38); L.shock = shock > .02 ? shock * Math.min(1.2, opt('shake', 1)) : 0; spent = damp(spent, P.alive && !v ? ss(.42, .06, P.wind ?? 1) : 0, 2.2, dt); L.spent = spent > .02 ? spent * Math.min(1, opt('blinks', 1)) : 0; L.close.at = .38; L.close.k = phoneK > .02 ? phoneK : 0;
    if (cam) { const d = (P.mud || 0) - mudWas; if (d > .12 || d < 0) { mudWas = P.mud || 0; if (d > 0) spat(.015 + .04 * Math.random()); } const A = G.air || {}, q = G.skyLight?.(P.pos.x, P.pos.y + 1.7, P.pos.z), open = clamp(((q?.open ?? 1) - .15) * 1.4); L.rain = clamp((A.rain || 0) * 1.3) * open * (v ? .25 : 1) * clamp(.55 + (P.pitch || 0) * 1.2, .2, 1); } else L.rain = 0;
    // the spot stays where it was in the eye, so it travels with the view
    if (smK > .02) { smAge += dt; const k = smK * Math.pow(.5, smAge / 1.8); L.smudge.set(E.from.nx, E.from.ny, k > .03 ? k * .55 * Math.min(1, m) : 0, E.from.size * (1 + smAge * .12)); if (k <= .03) smK = 0; } else L.smudge.z = 0;
    const on = P.seen !== 'behind' && !glass; L.cam = cam ? 1 : 0; L.bend = on && P.alive ? (cam ? .22 : .06) * opt('bend', 1) * (1 - phoneK) : 0; if (L.bend < .002) L.bend = 0; L.look = E.look;
    // the pupil is wide in the dark: near things are softer then
    const lux = clamp(G.skyLight?.(P.pos.x, P.pos.y + 1.5, P.pos.z)?.level ?? .6); const open = lerp(1.7, .8, ss(.02, .5, lux)); L.near = on && !cam ? opt('soft', 1) * open * 1.9 * (P.aim > .02 ? lerp(1, .72, P.aim) : 1) * (v ? .5 : 1) * (1 - phoneK) : 0; L.soft = on ? opt('soft', 1) * (cam ? .55 : .5) : 0;
    L.blur = on ? opt('blur', 1) * (cam ? 1 / 90 : 1 / 250) : 0; (around ||= createAround(ctx)).step(P); const dark = 1 - ss(.02, .35, lux); L.noise = cam ? (.15 + .85 * dark) * Math.min(1, L.parts.grain) : 0; L.fringe = cam ? 1.5 * L.parts.faults : 0; const W = G.view; if (W && !glass && !cam) W.ads = 0; else if (W && !glass) W.ads = 0;
  };
  // Where the barrel points, on the screen, -1..1: for the little dot (hud.js), if you want one
  const at = { x: 0, y: 0 }, tmp = { x: 0, y: 0, z: -1, copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; } }; E.at = () => { const c = ctx.eyes || ctx.camera, v = P.arms?.sightDir; if (!v || !P.weapon) { at.x = at.y = 0; return at; } tmp.copy(v); const t = Math.tan(c.fov * R / 2); at.x = tmp.x / -tmp.z / (t * c.aspect); at.y = tmp.y / -tmp.z / t; return ctx.gfx?.toScreen?.(at) || at; };
  E.reset = () => { F.yaw = F.pitch = 0; bt = 9; smK = white = dust = shock = spent = 0; if (ctx.gfx?.lens?.mud) ctx.gfx.lens.mud.length = 0; };
  return E;
}
