// The one physics world: Rapier, fixed 60 Hz steps, ground and tree colliders that exist only near something that moves,
// and the walker (first-person character controller).
import { V, Q, clamp, dist2, qrot, qirot } from './math.js';
export const STEP = 1 / 60, G = 9.81;
// Who meets whom. A collider belongs to one layer and lists the layers it touches.
export const L = { GROUND: 1, STATIC: 2, THING: 4, DEBRIS: 8, PLAYER: 16, VEHICLE: 32, PERSON: 64, SENSOR: 128 };
const groups = (me, others) => (me << 16 | others) >>> 0;
export const GROUPS = {
  ground: groups(L.GROUND, 0xffff), static: groups(L.STATIC, 0xffff), thing: groups(L.THING, 0xffff & ~L.SENSOR), debris: groups(L.DEBRIS, L.GROUND | L.STATIC | L.THING | L.VEHICLE), player: groups(L.PLAYER, 0xffff & ~(L.DEBRIS | L.SENSOR)),
  vehicle: groups(L.VEHICLE, 0xffff & ~L.SENSOR), person: groups(L.PERSON, 0xffff & ~(L.SENSOR | L.GROUND | L.STATIC)), held: groups(L.THING, 0), leaf: groups(L.THING, 0xffff & ~(L.SENSOR | L.PERSON)), /* PLAYTEST: a door on its hinges: his own people walk through the edge of it instead of being shot at by it */ slip: groups(L.DEBRIS, L.GROUND | L.STATIC), solids: groups(0xffff, L.GROUND | L.STATIC | L.THING), all: groups(0xffff, 0xffff & ~(L.PLAYER | L.SENSOR)), walk: groups(L.PLAYER, L.STATIC | L.THING | L.VEHICLE),
};
let RP = null;
export async function loadRapier(bytes) {                                  // bytes: only for node tests
  if (RP) return RP; const R = await import('../../vendor/rapier/rapier.js'); await R.init(bytes || fetch(new URL('../../vendor/rapier/rapier.wasm', import.meta.url))); return RP = R;
}

export function createPhysics(R, ctx) {
  const world = new R.World(V(0, -G, 0)), queue = new R.EventQueue(true); world.timestep = STEP; world.numSolverIterations = 4;
  // These housekeeping calls walk every collider after every step, and only soft bodies need them (we have none).
  world.mapNewSoftBodies = () => {}; world.colliders.unmapRemovedColliders = () => {};
  const phys = { R, world, queue, GROUPS, L, owner: new Map(), stats: { tiles: 0, trees: 0 } }, own = phys.owner;
  // owner: collider handle -> what it belongs to ({kind:'part'|'body'|'ground'|'tree'|'site'|'actor', ...})
  // A size below zero (or no number at all) aborts Rapier for good, so sizes are looked at here, whoever asks.
  const good = (o, k) => { const v = o[k]; if (v !== undefined && !(v > 0 && v < 1e6)) o[k] = .01; };
  phys.make = (desc, body, o) => { const f = desc.shape; if (f) { good(f, 'radius'); good(f, 'halfHeight'); if (f.halfExtents) { good(f.halfExtents, 'x'); good(f.halfExtents, 'y'); good(f.halfExtents, 'z'); } } const c = world.createCollider(desc, body); own.set(c.handle, o); return c; };
  phys.drop = (c, wake = true) => { own.delete(c.handle); world.removeCollider(c, wake); };
  phys.body = desc => world.createRigidBody(desc); phys.dropBody = b => { for (let i = 0, n = b.numColliders(); i < n; i++) own.delete(b.collider(i).handle); world.removeRigidBody(b); };

  // ---------------------------------------------------------------- the world that never moves, near things that do
  const T = 16, N = 16, tiles = new Map(), key = (i, j) => (i + 4096) * 8192 + j + 4096, H = (x, z) => ctx.terrain?.bed?.(x, z) ?? ctx.terrain?.height?.(x, z) ?? 0; let clock = 0;
  const heights = new Float32Array((N + 1) * (N + 1)), found = [];
  function build(t) {
    const x0 = t.i * T, z0 = t.j * T, c = T / N; let k = 0; for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) heights[k++] = H(x0 + i * c, z0 + j * c);   // Rapier wants columns: z runs fastest
    t.cols.push(phys.make(R.ColliderDesc.heightfield(N, N, heights.slice(), { x: T, y: 1, z: T }, R.HeightFieldFlags?.FIX_INTERNAL_EDGES /* MENDER: the ground pushes up only. Without this a flat thing with a pole under a bump was held from above and below and nobody could move it */).setTranslation(x0 + T / 2, 0, z0 + T / 2).setFriction(.9).setCollisionGroups(GROUPS.ground), undefined, { kind: 'ground' }));
    const mx = x0 + T / 2, mz = z0 + T / 2; found.length = 0; ctx.forest?.solids?.(mx, mz, T * .72, found);
    for (const s of found) { if (!(s.r > 0) || s.soft || s.x < x0 || s.x >= x0 + T || s.z < z0 || s.z >= z0 + T) continue; const y = H(s.x, s.z) - .4, h = Math.max(.2, (s.top ?? y + 8) - y), rock = s.kind === 'rock', o = { kind: 'tree', x: s.x, z: s.z, r: s.r, rock, top: s.top };
      t.cols.push(phys.make((rock ? R.ColliderDesc.roundCylinder(Math.max(.02, h / 2 - .1), Math.max(.05, s.r * .85 - .1), .1) : R.ColliderDesc.cylinder(h / 2, Math.max(.01, s.r / (s.r > .12 ? 1.12 : 1)))).setTranslation(s.x, y + h / 2, s.z).setFriction(.8).setCollisionGroups(GROUPS.static), undefined, o)); phys.stats.trees++; }
    phys.stats.tiles++;
  }
  function kill(t) { for (const c of t.cols) { if (own.get(c.handle)?.kind === 'tree') phys.stats.trees--; phys.drop(c, true); } t.cols.length = 0; phys.stats.tiles--; }
  // Make sure there is ground under a circle.
  phys.need = (x, z, r) => { const i0 = Math.floor((x - r) / T), i1 = Math.floor((x + r) / T), j0 = Math.floor((z - r) / T), j1 = Math.floor((z + r) / T); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = key(i, j); let t = tiles.get(k); if (!t) { tiles.set(k, t = { i, j, k, cols: [], at: 0 }); build(t); } else if (t.stale) { kill(t); build(t); t.stale = false; } t.at = clock; } };
  phys.refresh = (x, z, r) => { for (const t of tiles.values()) if (t.i * T < x + r && (t.i + 1) * T > x - r && t.j * T < z + r && (t.j + 1) * T > z - r) t.stale = true; };  // a tree fell or a hole was dug
  phys.tidy = () => { clock++; for (const t of tiles.values()) if (clock - t.at > 40) { kill(t); tiles.delete(t.k); } };
  // The old farm (site.js): its boxes become solid until they are rebuilt out of matter.
  const boxes = []; phys.syncSite = () => { const L = ctx.site?.plan?.boxes; if (!L) return; if (!boxes.length) for (const b of L) if (!b.see && b.y1 - b.y0 > .05) boxes.push({ b, c: null });
    for (const q of boxes) { const b = q.b; if (!q.c && !b.dead) q.c = phys.make(R.ColliderDesc.cuboid(b.hx, (b.y1 - b.y0) / 2, b.hz).setTranslation(b.x, (b.y0 + b.y1) / 2, b.z).setRotation(Q(0, Math.sin(b.yaw / 2), 0, Math.cos(b.yaw / 2))).setCollisionGroups(GROUPS.static), undefined, { kind: 'site', box: b }); else if (q.c && b.dead) { phys.drop(q.c); q.c = null; } } };
  phys.dropSite = () => { for (const q of boxes) if (q.c) phys.drop(q.c); boxes.length = 0; };

  // ---------------------------------------------------------------- walking
  // The walker is a capsule that slides along the world, climbs steps, rides on things, shoves light ones and is shoved by heavy ones.
  const clampV = x => x > 40 ? 40 : x < -40 ? -40 : x;
  phys.walker = (o = {}) => {
    let r = o.r ?? .28; const kcc = world.createCharacterController(.02); kcc.setApplyImpulsesToDynamicBodies(true); kcc.setCharacterMass(o.mass ?? 85); kcc.setMaxSlopeClimbAngle(50 * Math.PI / 180); kcc.setMinSlopeSlideAngle(58 * Math.PI / 180); kcc.enableAutostep(.4, .12, false); kcc.enableSnapToGround(.3);
    const body = phys.body(R.RigidBodyDesc.kinematicPositionBased()), col = phys.make(R.ColliderDesc.capsule(.6, r).setCollisionGroups(GROUPS.player), body, { kind: 'actor', get actor() { return o.actor && !o.actor.gone ? o.actor : phys.you?.() || null; } }), pos = V(), d = V(), m = V(), hit = { translationDeltaApplied: V(), translationDeltaRemaining: V(), witness1: V(), witness2: V(), normal1: V(), normal2: V(), toi: 0 };
    phys.youBody = body; const W = { body, col, kcc, pos, height: 1.78, vy: 0, grounded: true, on: 'ground', thing: null, bumped: null, out: { pos, grounded: true, on: 'ground', thing: null, wall: null } }; let half = .6;
    const UP = { x: 0, y: 0, z: 0 }, still = Q(), vel = V(), REACH = .42; let perch = null, lost = 0, far = .14, floor = null; const ride = V(), spot = V(), foot0 = V(), own1 = V(); let was0 = -1;                      // floor: the moving thing under the feet (a raft, a truck bed, a sled); ride: how fast it goes there
    // How high is the floor just ahead, seen from above? 0 = no step there.
    const stepAt = (ux, uz) => { for (far = .14; far < .3; far += .1) { const h = stepTry(ux, uz, .22) || stepTry(ux, uz, REACH); if (h) return h; } return 0; }, stepTry = (ux, uz, most) => { const shape = new R.Capsule(half, r * .96), p = UP, cast = (vx, vy, vz, max) => { vel.x = vx; vel.y = vy; vel.z = vz; return world.castShape(p, still, vel, shape, 0, max, true, undefined, GROUPS.walk, col, body); };
      p.x = pos.x; p.y = pos.y + mid() + .01; p.z = pos.z; const lid = cast(0, 1, 0, most), up = Math.min(most, (lid ? (lid.time_of_impact ?? lid.toi) : 9) - .01); if (up < .06) return 0; p.y += up; if (cast(ux, 0, uz, far)) return 0; p.x += ux * far; p.z += uz * far; const h = cast(0, -1, 0, up + .02); if (!h) return 0;
      const n = h.normal1 || h.normal2, b = h.collider?.parent?.(); if (Math.abs(n?.y ?? 1) < .62 || b?.isDynamic?.() && b.mass() < 6) return 0; const rise = up - (h.time_of_impact ?? h.toi) + .01, edge = rise + r * .96 * (1 - Math.abs(n?.y ?? 1)); return rise > .03 && edge < REACH + .02 ? rise : 0; };   // edge: how high the thing itself is; the round sole may rest lower
    const mid = () => half + r + .02, sync = () => { col.setHalfHeight(half); };
    W.teleport = (x, y, z) => { pos.x = x; pos.y = y; pos.z = z; W.vy = 0; perch = floor = null; was0 = -1; ride.x = ride.y = ride.z = 0; body.setTranslation({ x, y: y + mid(), z }, true); body.setNextKinematicTranslation({ x, y: y + mid(), z }); phys.youGoal = null; phys.need(x, z, 6); };
    // Is there room to stand this tall here?
    W.fits = h => { const hh = Math.max(.02, h / 2 - r); if (hh <= half) return true; let ok = true; world.intersectionsWithShape({ x: pos.x, y: pos.y + hh + r + .06, z: pos.z }, Q(), new R.Capsule(hh, r * .92), c => { if (own.get(c.handle)?.kind !== 'actor') ok = false; return ok; }, undefined, GROUPS.walk, col); return ok; };
    W.setHeight = h => { if (Math.abs(h - W.height) < .01) return true; if (h > W.height && !W.fits(h)) return false; W.height = h; half = Math.max(.02, h / 2 - r); sync(); body.setTranslation({ x: pos.x, y: pos.y + mid(), z: pos.z }, true); return true; };
    // BODY: shoulders turned in a narrow place, and straight again when there is room: false = there is none
    W.setRadius = n => { if (Math.abs(n - r) < .002) return true; if (n > r) { let ok = true; const hh = Math.max(.02, W.height / 2 - n); world.intersectionsWithShape({ x: pos.x, y: pos.y + hh + n + .08, z: pos.z }, Q(), new R.Capsule(hh, n + .015), c => { if (own.get(c.handle)?.kind !== 'actor') ok = false; return ok; }, undefined, GROUPS.walk, col); if (!ok) return false; } r = n; half = Math.max(.02, W.height / 2 - r); col.setRadius(r); sync(); body.setTranslation({ x: pos.x, y: pos.y + mid(), z: pos.z }, true); return true; };
    // desired: velocity {x, z} in m/s and optional y for climbing or flying; jump: upward speed.  Call once a frame.
    W.move = (v, dt, opt = {}) => {
      // What one stands on takes one along, turns included; who jumps off keeps its speed until he lands.
      W.turn = 0; if (floor && !floor.isValid()) floor = null; if (floor && !opt.fly) { const w = floor.velocityAtPoint({ x: pos.x, y: pos.y, z: pos.z }), a = floor.angvel(); ride.x = clampV(w.x); ride.y = clampV(w.y); ride.z = clampV(w.z); W.turn = Math.abs(a.y) > .01 ? a.y * dt : 0; } else if (W.grounded || opt.fly) ride.x = ride.y = ride.z = 0;
      const px = pos.x, pz = pos.z; if (floor) { const q = floor.rotation(), p = floor.translation(), k = Math.min(1, dt * 14); qrot(foot0, q, spot); pos.x += (foot0.x + p.x - pos.x) * k; pos.y += (foot0.y + p.y - pos.y) * k; pos.z += (foot0.z + p.z - pos.z) * k; }      // the very spot on it: friction and bumps are in there too
      if (Math.abs(ride.x) + Math.abs(ride.y) + Math.abs(ride.z) > .02) { pos.x += ride.x * dt; pos.z += ride.z * dt; if (floor) pos.y += ride.y * dt; }
      { const cx = pos.x - px, cz = pos.z - pz, c = Math.hypot(cx, cz); if (c > .002) { const h2 = half * .7; still.w = 1; vel.x = cx / c; vel.y = 0; vel.z = cz / c; const w = world.castShape({ x: px, y: pos.y + half * 2 - h2 + r + .02, z: pz }, still, vel, new R.Capsule(h2, r * .95), 0, c + .02, false, R.QueryFilterFlags.ONLY_FIXED, GROUPS.walk, col, body); if (w) { const t = Math.max(0, (w.time_of_impact ?? w.toi) - .02); pos.x = px + vel.x * t; pos.z = pz + vel.z * t; was0 = -1; } } }      // a wall or a trunk takes him off it
      if (opt.jump && W.grounded) { W.vy = opt.jump; W.grounded = false; kcc.disableSnapToGround(); } else if (W.vy <= 0) kcc.enableSnapToGround(opt.snap ?? .3);
      W.vy = opt.fly ? v.y || 0 : W.grounded && W.vy <= 0 ? -1.2 : Math.max(-55, W.vy - G * (W.g ?? 1) * dt); /* BODY: W.g, the evening's gravity */ d.x = v.x * dt; d.y = W.vy * dt; d.z = v.z * dt;
      // The ground itself is asked for its height (exact and nearly free); the controller deals with everything that stands on it.
      const g0 = H(pos.x, pos.z), low = pos.y - g0 < .02 && W.vy <= 0; if (low && !opt.fly) d.y = Math.max(d.y, H(pos.x + d.x, pos.z + d.z) - pos.y);
      const wx = d.x, wz = d.z, L = Math.hypot(wx, wz), foot = (W.grounded || lost < .2 && W.vy > -2.5) && W.vy <= 0 && !opt.fly && !opt.jump; lost = W.grounded ? 0 : lost + dt; if (perch && (!foot || L > 1e-5 && (wx * perch.x + wz * perch.z) / L < .2)) perch = null; if (perch) d.y = 0;
      body.setTranslation({ x: pos.x, y: pos.y + mid(), z: pos.z }, false); world.propagateModifiedBodyPositionsToColliders(); kcc.computeColliderMovement(col, d, undefined, GROUPS.walk); kcc.computedMovement(m); const air = !W.grounded, was = pos.y; W.grounded = (kcc.computedGrounded() || !!perch) && W.vy <= 0;
      if (foot && L > 1e-4 && (m.x * wx + m.z * wz) / L < L * .35) { const h = stepAt(wx / L, wz / L); if (h) { m.x = m.z = 0; m.y = h; perch = { x: wx / L, z: wz / L, left: far + .01, y: pos.y + h }; W.grounded = true; } }
      pos.x += m.x; pos.y += m.y; pos.z += m.z; if (perch) { pos.y = Math.max(pos.y, perch.y); perch.left -= Math.max(0, m.x * perch.x + m.z * perch.z); }
      const g = H(pos.x, pos.z), snap = !air && !perch && W.vy <= 0 && !opt.fly && !opt.jump ? opt.snap ?? .3 : 0; let onEarth = false; if (pos.y <= g + (W.grounded ? .005 : snap)) { onEarth = true; pos.y = g; if (W.vy <= 0) W.grounded = true; }
      if (onEarth && !opt.fly) { const e = .3, nx = (H(pos.x - e, pos.z) - H(pos.x + e, pos.z)) / (2 * e), nz = (H(pos.x, pos.z - e) - H(pos.x, pos.z + e)) / (2 * e), k = Math.hypot(nx, nz); W.slope = k; if (k > 1.25) { pos.x += nx / k * dt * Math.min(4, k * 2); pos.z += nz / k * dt * Math.min(4, k * 2); pos.y = Math.min(pos.y, Math.max(H(pos.x, pos.z), was - 9 * dt)); } }
      if (perch && perch.left <= 0) perch = null; W.landed = air && W.grounded ? -W.vy : 0; if (W.grounded && W.vy < 0) W.vy = 0; if (m.y < d.y * .3 && W.vy > 0) W.vy = 0; const o = W.out; floor = null; o.turn = W.turn; o.on = 'ground'; o.thing = null; o.wall = null; o.slope = W.slope || 0;
      for (let i = 0, n = Math.min(8, kcc.numComputedCollisions()); i < n; i++) { const c = kcc.computedCollision(i, hit), w = c?.collider && own.get(c.collider.handle); if (!w) continue; if (c.normal1.y > .5) { o.on = w.kind === 'part' ? w.part.mat.id : w.kind === 'body' ? w.body.parts[0]?.mat.id || 'wood' : w.kind === 'site' ? w.box.kind : w.kind === 'tree' ? w.rock ? 'stone' : 'wood' : w.kind; o.thing = w.part?.thing || w.body?.parts[0]?.thing || null; const b = c.collider.parent?.(); if (b && !b.isFixed() && (b.isKinematic() || b.mass() > 30)) floor = b; } else if (c.normal1.y > -.5) o.wall = w; }
      phys.youGoal = { x: pos.x, y: pos.y + mid(), z: pos.z }; /* PLAYTEST: spread over the steps of this picture, see actors.js move() */ body.setNextKinematicTranslation(phys.youGoal); if (floor) { const p = floor.translation(); const w = floor.velocityAtPoint({ x: pos.x, y: pos.y, z: pos.z }); foot0.x = pos.x - w.x * dt - p.x; foot0.y = pos.y - w.y * dt - p.y; foot0.z = pos.z - w.z * dt - p.z; const q = floor.rotation(); qirot(foot0, q, foot0); spot.y = foot0.y; if (was0 === floor.handle) { qirot(own1, q, m); spot.x += own1.x; spot.z += own1.z; } else { spot.x = foot0.x; spot.z = foot0.z; } was0 = floor.handle; } else was0 = -1; o.grounded = W.grounded; return o;
    };
    // A ledge you could pull yourself onto, straight ahead. Returns {y, x, z} of the spot to stand on, or null.
    const ray = new R.Ray(V(), V(0, -1, 0)); W.ledge = (dx, dz, reach = .75, max = 2.2) => {
      for (const f of [reach, reach * .6]) { ray.origin.x = pos.x + dx * f; ray.origin.y = pos.y + max + .1; ray.origin.z = pos.z + dz * f; const h = world.castRayAndGetNormal(ray, max - .3, false, undefined, GROUPS.walk, col); if (!h || h.normal.y < .7) continue; const y = ray.origin.y - (h.timeOfImpact ?? h.toi), up = y - pos.y; if (up < .42 || up > max) continue;
        let ok = true; world.intersectionsWithShape({ x: ray.origin.x, y: y + .62, z: ray.origin.z }, Q(), new R.Capsule(.28, r * .8), c => { if (own.get(c.handle)?.kind !== 'actor') ok = false; return ok; }, undefined, GROUPS.walk, col); if (ok) return { x: ray.origin.x, y, z: ray.origin.z, up }; } return null; };
    W.free = () => { if (phys.youBody === body) phys.youBody = null; world.removeCharacterController(kcc); phys.dropBody(body); }; W.enable = on => body.setEnabled(on); return W;
  };

  // Nearest solid along a ray. mask: a GROUPS value. Fills and returns `hitOut` or null.
  const ray = new R.Ray(V(), V()), hitOut = { t: 0, n: V(), o: null, c: null }; phys.cast = (ox, oy, oz, dx, dy, dz, max, mask = GROUPS.all, skipBody) => { ray.origin.x = ox; ray.origin.y = oy; ray.origin.z = oz; ray.dir.x = dx; ray.dir.y = dy; ray.dir.z = dz; const h = world.castRayAndGetNormal(ray, max, true, undefined, mask, undefined, skipBody); if (!h) return null; hitOut.t = h.timeOfImpact ?? h.toi; hitOut.n = h.normal; hitOut.c = h.collider; hitOut.o = own.get(h.collider.handle) || null; return hitOut; };
  phys.free = () => { queue.free(); world.free(); };
  return phys;
}
