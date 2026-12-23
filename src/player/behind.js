// The picture from behind you: a man with a camera walks after you, he has weight, he never goes through a wall. (First person: player.js cameraUpdate. Which one: P.view, written by the V key.)
//   P.view 'first' | 'behind' what you want   P.seen 'eyes' | 'behind' what is on the screen now   P.behind.k 0 (your eyes) .. 1 (behind you)
//   P.behind.up 0..1 the gun is up   .faces: your body looks where the camera looks   .mark: what the middle of the picture is on   .side -1 | 1 which shoulder
// Once a frame, inside cameraUpdate and before the gun is laid out: step(dt) places the picture and turns your own eyes to what the middle of the picture is on, so everything that means YOU (gun, E, marking) is honest.
import * as THREE from 'three';
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, wrap = a => { a = (a + Math.PI) % (2 * Math.PI); return a < 0 ? a + Math.PI : a - Math.PI; }, damp = (a, b, t, dt) => a + (b - a) * (1 - Math.exp(-dt / Math.max(1e-4, t))), ease = t => t * t * (3 - 2 * t);
// height of the point he films, to the right, back, up; opening of the lens; seconds to get there. Metres for a man of 1.78
export const SHOTS = {
  walk: [1.42, .42, 3.3, .05, 50, .6], gun: [1.42, .48, 2.6, .04, 50, .45], run: [1.36, .40, 3.1, .02, 56, .7], up: [1.50, .48, 1.62, .02, 42, .22],
  crouch: [.92, .46, 2.2, .06, 50, .4], crouchUp: [.99, .50, 1.45, .03, 42, .22], prone: [.42, .50, 2.4, .14, 50, .5], proneUp: [.40, .42, 1.3, .12, 42, .25],
  indoor: [1.46, .36, 1.6, .03, 58, .5], climb: [1.30, .75, 2.9, .10, 52, .4], swim: [.12, .40, 3.0, .55, 52, .5], load: [1.30, .55, 3.1, .25, 52, .5], hurt: [1.24, .42, 2.5, .05, 50, .8], down: [.55, .55, 2.3, .35, 48, .9],
  grab: [1.40, .75, 1.9, 0, 46, .3], sit: [1.0, .45, 2.4, .1, 50, .6], dead: [.9, .3, 4, 1.3, 46, 4], quad: [1.6, 0, 4.4, 0, 56, .8],
};
const posts = [], BALL = .17, POST = .35, TAP = .22;
export function createBehind(P, ctx) {
  const { camera, terrain } = ctx, eyes = ctx.eyes, V = () => new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), qC = new THREE.Quaternion(), qT = new THREE.Quaternion(), m4 = new THREE.Matrix4(), eu = new THREE.Euler(0, 0, 0, 'YXZ');
  const f = V(), r = V(), u = V(), piv = V(), at = V(), A1 = V(), A2 = V(), C = V(), a = V(), b = V(), o = V(), n = V(), prev = V(), muz = V(), cut = { value: new THREE.Vector4(0, 0, 0, 0) };
  const opt = (k, d) => { const v = ctx.settings?.[k]; return v === undefined || v === null ? d : v; };
  const now = new Float64Array(5), solids = [], B = { k: 0, up: 0, side: 1, s: 1, shot: 'walk', faces: false, mark: V(), far: 300, dist: 3, room: 1, tight: false, want: false, blocked: false, cost: 0, shots: SHOTS, sights: {} };
  let said = opt('view', 'first'), ready = false, freeT = 0, tightT = 0, wideT = 0, roof = 9, roofT = 0, askT = 0, blockT = 0, deadT = 0, t = 37, upFor = 0, lag = 0, turnA = null, vy = 0, hy = 0, ty = 0, wasEyes = true, markT = 0, ride = 0, stop = 9;

  // ---- which view, and why not
  B.forced = () => !!(P.holding || ctx.phone?.up || P.scoped || P.hidden?.in || P.self.on && P.self.k > .02 && P.self.hold || P.treating || P.vehicle?.cab?.busy || P.vehicle?.cab?.papers || B.tight);
  const glass = () => { const W = P.arms; return W?.hasGlass?.() || false; };
  B.through = () => (P.aim > .02 || P.wantsAim) && !P.vehicle && (glass() || (B.sights[P.weapon] ?? opt('aimFrom', 'sights')) === 'sights');      // aiming takes you behind the sights
  B.next = () => { if (P.aim > .3 && P.view === 'behind' && !glass()) { B.sights[P.weapon] = B.through() ? 'shoulder' : 'sights'; return; } P.view = P.view === 'behind' ? 'first' : 'behind'; if (ctx.settings) said = ctx.settings.view = P.view; ctx.events?.emit('view', { view: P.view }); };
  B.swap = s => { B.side = s || -B.side; };
  B.keys = (dt, inp) => { if (P.view !== 'behind' || P.vehicle) return; if (inp.tapped?.('leanL')) B.side = -1; if (inp.tapped?.('leanR')) B.side = 1; if (inp.is('leanL') && inp.held?.('leanL') > TAP) B.side = -1; if (inp.is('leanR') && inp.held?.('leanR') > TAP) B.side = 1; if (inp.pad && !(P.aim > .2) && inp.hit('breath')) B.swap(); };
  // the gun comes up when you aim or fire and stays up a moment
  B.raise = (dt, aim, fire) => { upFor = aim || fire ? 1.2 : Math.max(0, upFor - dt); const w = P.weapon && !P.gunAway && P.canUse !== false && (upFor > 0 || P.shot > 0 || P.aim > .05) ? 1 : 0; B.up = clamp(B.up + (w ? dt / (P.arms?.def?.kg > 4 ? .2 : .13) : -dt / .38)); return B.up; };
  B.reset = () => { ready = false; B.tight = false; tightT = wideT = 0; deadT = 0; upFor = B.up = 0; stop = 9; };

  // ---- what stands in the way of the camera. Thin things (a sapling, a post) do not: they are cut open instead (ctx.gfx globals lCut)
  const small = s => { const x = s[0], y = s[1], z = s[2], big = Math.max(x, y, z); return x + y + z - big - Math.min(x, y, z) < POST && big > POST; };
  function ray(o, d, max) {
    let t = max; const g = terrain.ray(o.x, o.y, o.z, d.x, d.y, d.z, max); if (g > 0 && g < t) t = g; const s = ctx.site?.ray?.(o.x, o.y, o.z, d.x, d.y, d.z, t); if (s && !(s.box && s.box.hx < POST / 2 && s.box.hz < POST / 2)) t = Math.min(t, s.t);
    if (ctx.matter?.ray) { let from = 0; for (let i = 0; i < 4 && from < t; i++) { const m = ctx.matter.ray(o.x + d.x * from, o.y + d.y * from, o.z + d.z * from, d.x, d.y, d.z, t - from, { glass: false, skip: P.dragging?.thing }); if (!m) break; if (!m.thing?.held && !(m.part?.size && small(m.part.size))) { t = Math.min(t, from + m.t); break; } from += m.t + .06; } }
    const tow = P.vehicle?.S?.trailer?.view; for (const v of ctx.vehicles?.list || []) if (v !== P.vehicle && v !== tow && v.root.visible && Math.abs(v.pos.x - o.x) < 14 && Math.abs(v.pos.z - o.z) < 14) { const h = v.hit(o.x, o.y, o.z, d.x, d.y, d.z, t); if (h) t = Math.min(t, h.t); } return t;
  }
  // trunks and rocks are upright cylinders: the ball of the camera against them, exactly. from -> the way free, in metres
  function trunks(o, d, len) { const h2 = d.x * d.x + d.z * d.z; let best = len; if (h2 < 1e-6) return best; for (const s of solids) { if (s.soft || s.r < POST / 2) continue; const R = s.r + BALL, px = o.x - s.x, pz = o.z - s.z, c = px * px + pz * pz - R * R, q = px * d.x + pz * d.z; if (q >= 0) continue; if (c < 0) { if (o.y < s.top + BALL) best = Math.min(best, q > 0 ? best : 0); continue; } const D = q * q - h2 * c; if (D < 0) continue; const k = (-q - Math.sqrt(D)) / h2; if (k < best && o.y + d.y * k < s.top + BALL && o.y + d.y * k > s.y - BALL) best = Math.max(0, k); } return best; }
  const free = (o, d, len) => { if (len < .01) return 0; const k = Math.min(len, ray(o, d, len + BALL) - BALL); return Math.max(0, trunks(o, d, k)); };
  B.free = free;

  const pick = () => {
    const S = P.S, v = P.vehicle, up = B.up > .35; if (!P.alive) return 'dead'; if (v) return v.cab || (v.length || 4) > 3 ? 'car' : 'quad'; if (P.mode === 'down') return 'down'; if (P.laid) return 'sit'; if (P.seized || P.grabbing) return 'grab'; if (S.mode === 'swim') return 'swim'; if (S.mode === 'climb' || S.mode === 'mantle') return 'climb';
    if (S.prone > .5) return up ? 'proneUp' : 'prone'; if (S.crouch > .5) return up ? 'crouchUp' : 'crouch'; if (roof < 3.2) return up ? 'up' : 'indoor'; if (P.dragging || P.load?.kg > 45 || (P.carrying || 0) > 12) return 'load'; if (up) return 'up'; if ((P.body?.fx?.limp || 0) > .4) return 'hurt'; if (S.run) return 'run'; return P.weapon && !P.gunAway ? 'gun' : 'walk';
  };
  const goal = new Float64Array(6); function shot(name) {
    const v = P.vehicle; if (name === 'car') { const K = v.K || {}, box = K.box || {}, len = v.length || ((box.z1 - box.z0) || 4.6), top = (box.top ?? (v.cab ? 1.9 : 1.6)); goal[0] = top + .35; goal[1] = 0; goal[2] = .95 * len + 2.4 + (v.S?.trailer ? 3.6 : 0); goal[3] = 0; goal[4] = 58 + 8 * clamp(Math.abs(v.speed) / 25); goal[5] = .8; return; }
    const s = SHOTS[name]; for (let i = 0; i < 6; i++) goal[i] = s[i]; const tall = P.shape?.tall || 1; /* BODY: tall is a factor, 1 for a man of 1.78 m, not metres: he filmed at hip height */ goal[0] *= tall; goal[3] *= tall; if (name === 'quad') goal[4] += 6 * clamp(Math.abs(v.speed) / 20);
    if (name === 'swim') { goal[0] = Math.max(0, (P.S.depth || 0) - .1) + .12; if (P.headUnder) goal[3] = .05; }
    // a wall close before you: he comes nearer and looks over the shoulder, past the edge
    if (P.canUse !== false && name !== 'dead' && name !== 'grab' && B.wall < .7 && !P.S.run) { goal[1] += .12; goal[2] = Math.max(1.2, goal[2] - .3); goal[3] += .08; }
  }
  B.wall = 9;

  // ---- one frame. Your eyes have just been placed (ctx.eyes)
  B.step = dt => {
    const s0 = performance.now(), motion = opt('motion', 1), S = P.S, v = P.vehicle; t += dt; { const w = opt('view', 'first'); if (w !== said) { said = w; P.view = w; } } const want = B.want = P.view === 'behind' && !B.forced() && !(B.through() && P.alive); if (!want && B.k <= 0) { B.k = 0; ready = false; P.seen = 'eyes'; cut.value.w = 0; B.faces = true; B.dot = 0; B.far = 300; tight(dt); wasEyes = true; return; }
    if (wasEyes) { wasEyes = false; if (!turnA && ready === false) snap(); }
    // from the one to the other: what you look at stays in the middle
    const k0 = B.k; B.k = want ? Math.min(1, B.k + dt / .35) : Math.max(0, B.k - dt / .28); const kk = ease(B.k); if ((B.k > k0) !== (B.dirUp === true)) { B.dirUp = B.k > k0; B.pull = null; }
    // where he stands
    if ((roofT -= dt) <= 0) { roofT = .2; a.set(P.pos.x, P.pos.y + 1, P.pos.z); roof = v || S.mode === 'swim' ? 9 : 1 + ray(a, UP, 2.4); if (roof >= 3.39) roof = 9; b.set(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)); a.y = P.pos.y + (S.crouch > .5 ? .7 : S.prone > .5 ? .3 : 1.2); B.wall = v ? 9 : ray(a, b, 1); if (B.wall >= .99) B.wall = 9; }
    B.shot = pick(); shot(B.shot); const T = goal[5] / 3; for (let i = 0; i < 5; i++) now[i] = ready ? damp(now[i], goal[i], T, dt) : goal[i];
    lag = damp(lag, S.run && !v ? .03 : 0, .3, dt); const jump = ready && (Math.abs(piv.x - P.pos.x) > 2 + Math.abs(P.speed) || Math.abs(piv.z - P.pos.z) > 2 + Math.abs(P.speed) || Math.abs(piv.y - P.pos.y) > 3); if (!ready || jump) { piv.copy(P.pos); vy = 0; hy = P.pos.y; ty = 0; if (jump) ctx.gfx?.cut?.(); stop = 9; } else { const h = v ? .05 : .07 + lag; piv.x = damp(piv.x, P.pos.x, h, dt); piv.z = damp(piv.z, P.pos.z, h, dt); 
      // up and down: a spring with his weight on it, so that a stair is a slope for him; on a real slope he keeps up because he knows how fast you climb
      ty = damp(ty, clamp((P.pos.y - hy) / dt, -9, 9), .3, dt); hy = P.pos.y; const w = v ? 16 : 9, n = dt > .02 ? 2 : 1, q = dt / n; for (let i = 0; i < n; i++) { vy += (w * w * (P.pos.y - piv.y) + 2 * w * (ty * .9 - vy)) * q; piv.y += vy * q; } const far = piv.y - P.pos.y; if (Math.abs(far) > .55) { piv.y = P.pos.y + Math.sign(far) * .55; vy = ty; } } ready = true;
    if (!P.alive) { deadT += dt; const e = ease(clamp(deadT / 4)); now[0] = .9 - .65 * e; now[3] = .2 * (1 - e); /* he lies in the middle of the picture */ } else deadT = 0;
    // how he looks: with you, a breath and a step late in height only; his hands are never quite still
    const H = P.head?.out || {}, q = .0011 * motion * (1 + clamp(P.speed / 5) * 1.6), nx = (Math.sin(t * .71) + Math.sin(t * 1.63 + 2) * .5 + Math.sin(t * 3.9 + 1) * .16) * q, ny = (Math.sin(t * .83 + 4) + Math.sin(t * 1.37) * .5 + Math.sin(t * 4.4) * .16) * q, shake = opt('shake', 1);
    const gone = P.alive ? 0 : ease(clamp(deadT / 3)), pitch0 = P.pitch + (-.5 - P.pitch) * gone + (v ? -.105 + (P.pitch < 0 ? 0 : 0) : 0), pitch = clamp(pitch0 + ny + (H.pitch || 0) * .22 * motion + (P.kick || 0) * .004 * shake, -1.45, 1.3), yaw = P.yaw + .03 * gone * deadT + nx + (H.yaw || 0) * .2 * motion, roll = ((H.roll || 0) * .15 + nx * .7) * motion + Math.sin(t * 37) * ((P.kick || 0) * .001 + (P.suppressed || 0) * .0015) * shake; ride = v ? Math.min(1, Math.abs(v.speed) / 20) * .003 * motion : 0;
    eu.set(pitch + Math.sin(t * 19) * ride, yaw + Math.sin(t * 13.3) * ride, roll); qC.setFromEuler(eu); f.set(0, 0, -1).applyQuaternion(qC); r.set(Math.cos(yaw), 0, -Math.sin(yaw)); u.crossVectors(r, f);
    B.s = damp(B.s, B.side, .1, dt); const mid = 1 - B.s * B.s; let back = (now[2] + .25 * mid) * (1 - .45 * clamp(pitch / .61)); const right = now[1] * B.s;
    // the way to there: up the neck, over the shoulder, back. A ball of 17 cm, and four thinner feelers around the last piece
    solids.length = 0; if (!v || true) { ctx.forest?.solids?.(piv.x - f.x * back * .5, piv.z - f.z * back * .5, back * .5 + 1, solids); if (ctx.stones?.solids && !ctx.forest?.joined) ctx.stones.solids(piv.x, piv.z, back + 1, solids); }
    at.copy(piv); at.y += Math.min(now[0], P.S.mode === 'swim' ? 9 : now[0]); if (v) at.y = piv.y + now[0]; else if (P.alive) { /* from his eyes, where there is always room: the pivot lags behind and may go through a low stone beside him */ const E = eyes.position; at.y = piv.y + now[0]; a.copy(at).sub(E); const l = a.length(); if (l > .02) { a.multiplyScalar(1 / l); const k = free(E, a, l); if (k < l) at.copy(E).addScaledVector(a, k); } } else { const low = Math.min(now[0], .5); a.copy(piv); a.y += low; at.y = a.y + free(a, UP, now[0] - low); } A1.copy(at); if (now[3] > .005) A1.y += free(at, UP, now[3]);
    A2.copy(A1); { const w = Math.abs(right); if (w > .01) { a.copy(r).multiplyScalar(Math.sign(right)); A2.addScaledVector(a, free(A1, a, w)); } }
    b.copy(f).negate(); const mid0 = free(A2, b, back); let edge = mid0; if (B.odd = !B.odd) { for (let i = 0; i < 4; i++) { o.copy(A2).addScaledVector(r, i < 2 ? (i ? .12 : -.12) : 0).addScaledVector(u, i > 1 ? (i > 2 ? .10 : -.10) : 0); edge = Math.min(edge, Math.max(0, ray(o, b, mid0 + BALL) - BALL)); } B.edge = edge; } else edge = Math.min(edge, B.edge ?? edge);
    // in: at once when something stands in the middle, softly when only the edge is near. Out: when it has been free a moment
    if (stop > back) stop = back; if (mid0 < stop - .001) { stop = mid0; freeT = 0; } else if (edge < stop - .001) { stop = damp(stop, edge, .05, dt); freeT = 0; } else { freeT += dt; if (freeT > .25 || back - stop < .02) stop = damp(stop, Math.min(back, edge), .35, dt); } B.dist = stop; C.copy(A2).addScaledVector(b, stop);
    { const g = terrain.height(C.x, C.z) + .22; if (C.y < g && C.y > g - 1.2) C.y = g; const w = P.headUnder ? undefined : ctx.water?.level?.(C.x, C.z); if (w !== undefined && w !== null && C.y < w + .14 && C.y > w - 2) C.y = w + .14; }
    // a thin trunk is no wall, but nobody films from inside it
    if (!v && ctx.site?.solids) { posts.length = 0; ctx.site.solids(C.x, C.z, .5, posts); for (const s of posts) if (s.r < POST * .72 && !solids.includes(s)) solids.push(s); } /* posts of the farm, anchors of the mast */
    for (const s of solids) { if (s.soft || s.r >= POST * .72 || C.y > s.top || C.y < s.y) continue; const dx = C.x - s.x, dz = C.z - s.z, d = Math.hypot(dx, dz), m = s.r + .09; if (d < m && d > 1e-4) { C.x += dx / d * (m - d); C.z += dz / d * (m - d); } }
    B.room = v ? 9 : C.distanceTo(at) + .1; tight(dt);
    // what the middle of the picture is on. The ray starts as far away as you stand, so that a trunk behind you is not what you aim at
    aim(dt);
    // the picture
    const near = eyes.position, d0 = C.distanceTo(near); if (kk < 1) { camera.position.lerpVectors(near, C, kk); qT.copy(eyes.quaternion); camera.quaternion.slerpQuaternions(qT, qC, kk); } else { camera.position.copy(C); camera.quaternion.copy(qC); }
    const fov = eyes.fov + (now[4] + (opt('fov', 59) - 59) * .5 - eyes.fov) * kk; camera.fov = fov; camera.aspect = eyes.aspect; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    P.seen = camera.position.distanceTo(near) > (P.seen === 'behind' ? .42 : .58) || !P.alive ? 'behind' : 'eyes'; const L = ctx.gfx?.view; if (L && P.seen === 'behind') { L.ads = 0; L.zoomMask = 0; }
    cut.value.set(P.pos.x, P.pos.y + Math.min(1.2, S.eye * .7), P.pos.z, P.seen === 'behind' ? 1 : 0); void d0;
    // your own eyes look where the picture looks; between the two views they come over smoothly
    look(kk); B.faces = !free_(); B.cost = B.cost * .95 + (performance.now() - s0) * .05;
  };
  const tight = dt => { if (P.view !== 'behind' || P.vehicle) { B.tight = false; tightT = 0; return; } if (B.tight) { // is there room again? asked four times a second
      if ((wideT -= dt) <= 0) { wideT = .13; a.copy(P.pos); a.y += Math.min(P.S.eye ?? 1.5, 1.5); b.set(Math.sin(P.yaw), .08, Math.cos(P.yaw)).normalize(); solids.length = 0; ctx.forest?.solids?.(a.x, a.z, 1.4, solids); B.wide = free(a, b, 1.3) > 1.05 ? (B.wide || 0) + .13 : 0; if (B.wide > .5) { B.tight = false; B.wide = 0; } } } else { tightT = B.room < .62 && B.k >= 1 ? tightT + dt : 0; if (tightT > .3) { B.tight = true; tightT = 0; B.wide = 0; } } };
  const snap = () => { ready = false; stop = 9; };
  // may the body look elsewhere than the camera? Not with the gun up, not with full hands, not at work
  const free_ = () => !(B.up > .02 || P.busy || P.S.lean && Math.abs(P.S.lean) > .1 || P.dragging || P.grabbing || P.seized || ctx.matter?.hands?.main || ctx.matter?.hands?.held || P.throwing || P.playingDead || P.laid);
  B.freely = () => P.view === 'behind' && B.k > .5 && free_();

  function aim(dt) {
    const up = B.up > .01; if (up || (askT -= dt) <= 0) { askT = .066; a.copy(eyes.position).sub(C); const t0 = Math.max(.1, a.dot(f) + .3); o.copy(C).addScaledVector(f, t0); const hit = P.aimAt(o, f, 300), e = Math.hypot(a.x - f.x * a.dot(f), a.y - f.y * a.dot(f), a.z - f.z * a.dot(f)); B.hit = hit < 299.9; B.far = t0 + Math.max(hit, 2.5 - .3); void e; } B.mark.copy(C).addScaledVector(f, B.far);
  }
  function look(kk) { a.copy(B.mark).sub(eyes.position); const l = a.length(); if (l < .3) return; a.multiplyScalar(1 / l); const y = Math.atan2(-a.x, -a.z), p = Math.asin(clamp(a.y, -1, 1)); eu.set(p, y, 0); qT.setFromEuler(eu); eyes.quaternion.slerp(qT, kk); eyes.updateMatrixWorld(); B.reach = l; P.camDir.set(0, 0, -1).applyQuaternion(eyes.quaternion); P.gaze = Math.asin(clamp(P.camDir.y, -1, 1)); }

  // ---- the point and the cross: after the gun has been laid out. line(o): where the round leaves and where it goes
  B.late = dt => {
    const g = P.arms, show = P.seen === 'behind' && B.up > .5 && !P.vehicle && P.alive && g?.holder?.visible, k = show ? clamp((B.up - .5) * 2) * B.k : 0; if (k <= 0) { if (B.dot) { B.dot = 0; ctx.hud?.dot?.(null); } B.blocked = false; return; }
    B.dot = k; a.copy(g.sightDir || f.set(0, 0, -1)).applyQuaternion(eyes.quaternion); n.copy(eyes.position).addScaledVector(a, B.reach || 50); if ((blockT -= dt) <= 0) { blockT = .05; const m = P.gun?.userData?.sockets?.muzzle; if (m) { m.getWorldPosition(muz); o.copy(n).sub(muz); const l = o.length(); o.multiplyScalar(1 / l); const h = P.cast(muz, o, l); B.blocked = h < l - .35; if (B.blocked) prev.copy(muz).addScaledVector(o, h); } }
    const p = n.project(camera); let bl = null; if (B.blocked) { a.copy(prev).project(camera); bl = { x: clamp(a.x, -.98, .98), y: clamp(a.y, -.98, .98) }; } ctx.hud?.dot?.({ x: p.x, y: p.y, k, blocked: bl });
  };
  B.cut = cut; P.view = opt('view', 'first') === 'behind' ? 'behind' : 'first'; P.seen = 'eyes'; void m4;
  return B;
}
