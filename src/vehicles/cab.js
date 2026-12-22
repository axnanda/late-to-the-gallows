// The driver's place, seen from inside: how the head moves, where the hands go, getting in and out, leaning out, the window.
//   v.cab.update(dt, {lookYaw, lookPitch, lean, aim}); camera.position.copy(v.cab.eye); camera.quaternion.copy(v.cab.quat).multiply(look)     look: YXZ euler (pitch, yaw) relative to the car
import * as THREE from 'three';
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t, ease = t => t * t * (3 - 2 * t), V3 = THREE.Vector3, PI = Math.PI, v3 = (x = 0, y = 0, z = 0) => new V3(x, y, z);
const HOME = { L: 2.72, R: .42 };                       // where each hand likes to be on the rim (radians, anticlockwise from 3 o'clock, as the driver sees it): a little below ten and two
export function createCab(v, host, say) {
  const K = v.K, S = v.S, root = v.root, open = !!K.open, bars = !!K.wheelAt?.bars, E = v3().copy(K.eye), I = S.in, dir = v3(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), tmp = v3(), up = v3(), X = v3(), Y = v3(), Z = v3(), m = new THREE.Matrix4(), head = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, roll: 0, vr: 0 };
  const pivot = new THREE.Group(); pivot.name = 'cab'; root.add(pivot); const sock = {}, add = (n, x, y, z, to = pivot, o = {}) => { const s = new THREE.Object3D(); s.name = 'hand_' + n; s.position.set(x, y, z); if (o.rx || o.ry || o.rz) s.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ'); to.add(s); sock[n] = s; return s; };
  const seat = K.seat, wa = K.wheelAt || { x: 0, y: .1, z: -.5, r: .19, tilt: -.7 }, rim = new THREE.Group(), side = seat.x < -.1 ? -1 : seat.x > .1 ? 1 : -1, doorX = K.ring.side; rim.position.set(seat.x + wa.x, seat.y + wa.y, seat.z + wa.z); rim.rotation.x = bars ? 0 : wa.tilt; pivot.add(rim);
  if (!K.trailer) {
    add('wheelL', 0, 0, 0, rim); add('wheelR', 0, 0, 0, rim); const at = K.cab || {}, P = (n, d, o) => { const p = at[n] || d; add(n, p[0], p[1], p[2], pivot, o); };
    P('shifter', [seat.x + .30, seat.y + .02, seat.z - .42]); P('handbrake', [seat.x + .30, seat.y - .10, seat.z - .10]); P('key', [seat.x + .16, seat.y + .12, seat.z - .60]); P('horn', [seat.x, seat.y + wa.y, seat.z + wa.z + .03]); P('lights', [seat.x - .30, seat.y + .14, seat.z - .70]); P('wipers', [seat.x + .20, seat.y + .14, seat.z - .70]); P('radio', [seat.x + .42, seat.y + .04, seat.z - .74]); P('visor', [seat.x, seat.y + .74, seat.z - .42]);
    P('window', [seat.x + side * .34, seat.y + .06, seat.z - .16]); P('doorL_in', [-doorX + .13, seat.y + .10, seat.z - .22]); P('doorR_in', [doorX - .13, seat.y + .10, seat.z - .22]); add('doorL_out', -doorX - .02, K.box.belt - .16, seat.z + .32, root, { ry: -PI / 2 }); add('doorR_out', doorX + .02, K.box.belt - .16, seat.z + .32, root, { ry: PI / 2 }); add('sill', -doorX + .1, K.box.belt + .02, seat.z - .1, root);
  }
  // ---------------------------------------------------------------- hands on the rim: each holds on until its arm is wound up, then lets go and takes a new hold
  const grip = { L: { g: HOME.L, k: 1, t: 0 }, R: { g: HOME.R, k: 1, t: 0 } }, hands = { L: { socket: 'wheelL', pose: 'grip', k: 1 }, R: { socket: 'wheelR', pose: 'grip', k: 1 } }; let turn = 0, busyR = null;
  function holdRim(dt) {
    const A = bars ? S.steer : S.steer * K.steer.ratio * .92, r = wa.r; cab.wheelAngle = A; turn = A; for (const h of ['L', 'R']) { const g = grip[h], home = HOME[h]; let w = g.g + A - home; if (bars) { const s = sock['wheel' + h], x = (h === 'L' ? -1 : 1) * r; s.position.set(x * Math.cos(A) + .04 * Math.sin(A), 0, .04 * Math.cos(A) - x * Math.sin(A)); s.rotation.set(-.35, A + (h === 'L' ? .25 : -.25), 0, 'YXZ'); continue; }
      const far = Math.abs(w) > (Math.sign(w) === (h === 'L' ? 1 : -1) ? .85 : 1.25), other = grip[h === 'L' ? 'R' : 'L']; if (g.t <= 0 && far && other.t <= 0) { g.t = 1; g.from = g.g; } if (g.t > 0) { g.t = Math.max(0, g.t - dt * 4.2); const goal = home - A - Math.sign(w) * .35; g.g = lerp(goal, g.from, ease(g.t)); g.k = 1 - Math.sin(PI * g.t) * .9; } else g.k = 1;
      const a = g.g + A, s = sock['wheel' + h], lift = (1 - g.k) * .045, c = Math.cos(a), n = Math.sin(a); s.position.set(c * (r + lift * .4), n * (r + lift * .4), lift + .012); Y.set(0, 0, -1); Z.set(-c, -n, 0); X.crossVectors(Y, Z); m.makeBasis(X, Y, Z); s.quaternion.setFromRotationMatrix(m); hands[h].k = g.k; }
  }
  // ---------------------------------------------------------------- the head
  const cab = {
    eye: v3(), quat: new THREE.Quaternion(), motion: 1, sockets: sock, hands, busy: false, lean: 0, rim, wheelAngle: 0, face: null, head, open,
    get shootArc() { const o = open || v.windowOpen > .55 || v.damage.panes[side < 0 ? 'glassL' : 'glassR']?.state === 'gone'; return open ? { yaw: [-2.5, 2.5], pitch: [-.6, 1.0], ok: true } : side < 0 ? { yaw: [.28, 2.7], pitch: [-.45, .7], ok: o } : { yaw: [-2.7, -.28], pitch: [-.45, .7], ok: o }; },
    bind(look) { const n = look.node?.('steer'); if (n) { rim.position.copy(n.position); rim.quaternion.copy(n.quaternion); cab.rest = n.quaternion.clone(); } for (const k in look.hands || {}) if (sock[k]) { sock[k].position.copy(look.hands[k].position); if (look.hands[k].rotation) sock[k].rotation.copy(look.hands[k].rotation); } },
    // Say what a hand is doing for a moment: cab.reach('R', 'shifter', 'grip', .5)
    reach(h, socket, pose = 'grip', sec = .5, then) { if (!sock[socket]) return false; const j = { h, socket, pose, t: 0, sec, then }; if (h === 'R') busyR = j; else busyL = j; return true; },
    update(dt, o = {}) {
      dt = Math.min(dt, .05); const M = cab.motion, k = Math.min(1, dt * 60); if (dt > 0) for (let i = 0, n = Math.max(1, Math.ceil(dt * 120)), h = dt / n; i < n; i++) { // three springs: the neck gives a little and comes back
        const ax = clamp(S.gx, -3, 3), ay = clamp(S.gy - 1, -2.5, 4), az = clamp(S.gz, -9, 6); head.vx += (-(head.x) * 95 - head.vx * 13 - ax * 4.2) * h; head.vy += (-(head.y) * 210 - head.vy * 17 - ay * 5.6) * h; head.vz += (-(head.z) * 85 - head.vz * 13 - az * 3.8) * h; head.x = clamp(head.x + head.vx * h, -.12, .12); head.y = clamp(head.y + head.vy * h, -.07, .05); head.z = clamp(head.z + head.vz * h, -.24, .10); head.vr += (-(head.roll) * 60 - head.vr * 11 - ax * 2.6) * h; head.roll = clamp(head.roll + head.vr * h, -.16, .16); }
      const yaw = o.lookYaw || 0, pitch = o.lookPitch || 0, want = clamp(o.lean || 0, -1, 1) * (cab.shootArc.ok || open ? 1 : .35); cab.lean += (want - cab.lean) * (1 - Math.exp(-dt * 7)); const L = cab.lean, out = Math.abs(L);
      // the eyes sit in front of the neck: turning the head moves them
      const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch); tmp.set(E.x + head.x * M - sy * cp * .095, E.y - .07 + head.y * M + .07 * cp + Math.sin(pitch) * .095, E.z + .095 + head.z * M - cy * cp * .095); const reach = open ? .30 : side < 0 === L > 0 ? .50 : .22; tmp.x -= L * reach; tmp.y += out * (open ? -.05 : .03) - (open ? 0 : .06 * Math.sin(PI * out)); tmp.z -= out * .06; if (!open) tmp.x = side < 0 ? Math.max(tmp.x, -doorX - .22) : Math.min(tmp.x, doorX + .22);
      if (cab.busy && line) stepLine(dt); if (cab.busy) tmp.copy(cab.own); cab.eye.copy(tmp).applyMatrix4(root.matrixWorld);
      // eyes keep the horizon: the head takes back part of the car's roll and quick pitch
      e.set(root.rotation.x, root.rotation.y, root.rotation.z, 'YXZ'); const keep = .72; cab.slowX = (cab.slowX ?? e.x) + (e.x - (cab.slowX ?? e.x)) * (1 - Math.exp(-dt * 2.4)); q.setFromEuler(e); e.set(cab.slowX + (e.x - cab.slowX) * lerp(.35, 1, 1 - M * .6) - head.vz * .012 * M, e.y, e.z * keep + head.roll * M * .5 + L * .16, 'YXZ'); cab.quat.setFromEuler(e); void k; void dir; void up;
      holdRim(dt); if (busyL) act(busyL, dt, 'L'); if (busyR) act(busyR, dt, 'R'); return cab;
    },
    enter(s = 'L') { return begin('enter', s); }, leave(s = 'L') { return begin('leave', s); }, skip() { while (cab.busy && line) stepLine(.1); }, path(out) { return out.copy(cab.eye); }, own: v3(),
  };
  let busyL = null, line = null; const act = (j, dt, h) => { j.t += dt / j.sec; const s = clamp(j.t); hands[h].socket = s < 1 ? j.socket : 'wheel' + h; hands[h].pose = s < 1 ? j.pose : 'grip'; hands[h].k = s < 1 ? Math.sin(PI * clamp(s * 1.05)) ** .5 : 1; if (s >= 1) { if (h === 'R') busyR = null; else busyL = null; j.then?.(); } };
  // ---------------------------------------------------------------- in and out: the eye runs along a line through the door, the hands do their part on the way
  function begin(kind, s) {
    if (cab.busy) cab.skip(); const sx = open ? -1 : s === 'L' ? -1 : 1, door = !open && !v.shut.by['door' + s]?.gone ? 'door' + s : null, d = v.shut.by['door' + s], x = sx * (doorX + .62), sill = sx * (doorX - .22), Z0 = seat.z, y0 = 1.64, own = s === 'L' ? 1 : -1; void own;
    const inn = [[0, x, y0, Z0 + .34, 0], [.42, x * 1.02, y0, Z0 + .30, 0], [.98, x * .97, y0 - .02, Z0 + .10, .2], [1.45, sill * 1.08, E.y + .02, Z0 + .02, .6], [1.95, (sill + E.x) / 2, E.y - .11, E.z + .06, .9], [2.35, E.x, E.y, E.z, 1], [3.05, E.x, E.y, E.z, 1]], quick = [[0, x, y0, Z0 + .2, 0], [.45, x * .8, y0 + .02, Z0 + .1, .4], [.95, E.x + sx * .12, E.y + .14, E.z + .05, .9], [1.35, E.x, E.y, E.z, 1], [1.7, E.x, E.y, E.z, 1]];
    const pts = open ? quick : inn, T = pts[pts.length - 1][0] - (kind === 'leave' && !open ? .35 : 0), acts = kind === 'enter' ? open ? [[1.3, () => { cab.reach('R', 'key', 'pinch', .5); }]] : [[.05, () => cab.reach(s === 'L' ? 'L' : 'R', 'door' + s + '_out', 'grip', .6)], [.30, () => door && v.shut.set(door, 1)], [2.2, () => cab.reach(s, 'door' + s + '_in', 'grip', .6)], [2.35, () => door && v.shut.set(door, 0)], [2.75, () => cab.reach('R', 'key', 'pinch', .55)]] : open ? [] : [[0, () => { cab.reach(s, 'door' + s + '_in', 'grip', .5); }], [.18, () => door && v.shut.set(door, 1)], [2.15, () => door && v.shut.set(door, 0)]];
    void d; return new Promise(done => { line = { kind, pts, T, t: 0, acts: acts.slice(), done, sx, x, s }; cab.busy = true; stepLine(0); say('cab', { kind, side: s }); });
  }
  function stepLine(dt) {
    const L = line; L.t += dt; const u = L.kind === 'enter' ? L.t : L.pts[L.pts.length - 1][0] - .7 - L.t, P = L.pts; let i = 0; while (i < P.length - 2 && P[i + 1][0] < u) i++; const a = P[i], b = P[i + 1], k = ease(clamp((u - a[0]) / (b[0] - a[0]))); cab.own.set(lerp(a[1], b[1], k), lerp(a[2], b[2], k), lerp(a[3], b[3], k)); cab.face = lerp(a[4], b[4], k); while (L.acts.length && L.acts[0][0] <= L.t) L.acts.shift()[1]();
    if (L.t < (L.kind === 'enter' ? L.T : L.T - .1)) return; while (L.acts.length) L.acts.shift()[1](); line = null; cab.busy = false; cab.face = null; const o = v3(L.x, 0, seat.z + .3).applyMatrix4(root.matrixWorld); o.y = host.W.ground(o.x, o.z); L.done(L.kind === 'leave' ? { x: o.x, y: o.y, z: o.z, yaw: v.yaw + L.sx * -PI / 2 } : true);
  }
  // ---------------------------------------------------------------- the small jobs that show: changing gear, wipers, the window
  let gear = 1, wip = 0; cab.tick = dt => {
    if (v.driver && S.gear !== gear) { if (K.drive?.kind === 'manual' && Math.abs(gear) > 0 && !busyR) cab.reach('R', 'shifter', 'grip', .55); gear = S.gear; } const w = clamp(I.window || 0); if (!K.open && v.windowOpen !== w) { v.windowOpen += clamp(w - v.windowOpen, -dt * .55, dt * .55); }
    const on = I.wipers || 0; if (on && v.damage.comp.battery > .1 && v.driver || wip % 1 > .02) { wip += dt * (on > 1 ? 1.15 : .72); if (!on && wip % 1 < dt * 1.3) wip = 0; } else wip = 0; v.wiperPhase = wip % 1; if (I.hornSet !== !!I.horn) { I.hornSet = !!I.horn; if (I.horn && v.driver) { cab.reach('L', 'horn', 'push', .4); say('horn', { on: true }); } }
  };
  return cab;
}
