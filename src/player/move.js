// How a loaded man moves through this forest: weight, grip, stances, leaning, sliding, climbing, water, falling, roots. Pure numbers: no three.js, no DOM, runs in node.
// The world comes in as functions (see `world` below), so that the same code walks on Rapier, on the plain walker and in the tests.
export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); }, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), G = 9.81;

// Heights of the eye and of the space you take, by stance 0 stand, 1 crouch, 2 prone.
export const EYE = [1.66, 1.06, .3], TALL = [1.78, 1.2, .56];
// grip: share of the push that reaches the ground, dry and soaked. loud: metres heard x. rough: how often something catches a tired foot.
export const GROUND = {
  leaves: { grip: .86, wet: .68, loud: 1.25, rough: 1 }, needles: { grip: .96, wet: .88, loud: .55, rough: .8 }, moss: { grip: .84, wet: .6, loud: .5, rough: .7 }, grass: { grip: .95, wet: .78, loud: .75, rough: .35 }, slash: { grip: .8, wet: .66, loud: 1.7, rough: 2 }, dirt: { grip: .95, wet: .7, loud: .7, rough: .3 }, road: { grip: 1, wet: .92, loud: .9, rough: .05 }, gravel: { grip: .92, wet: .88, loud: 1.2, rough: .15 },
  rock: { grip: 1, wet: .58, loud: .65, rough: .6 }, mud: { grip: .6, wet: .5, loud: .8, rough: .5 }, water: { grip: .7, wet: .7, loud: 1.1, rough: .8 }, wood: { grip: 1, wet: .68, loud: 1, rough: .02 }, concrete: { grip: 1, wet: .92, loud: .8, rough: .02 }, metal: { grip: .95, wet: .6, loud: 1.4, rough: .02 }, hay: { grip: .9, wet: .8, loud: .7, rough: .3 }, snow: { grip: .66, wet: .6, loud: .9, rough: .4 }, frost: { grip: .74, wet: .68, loud: 1.4, rough: .7 },
};
// What the load makes of a man (gear.md section 8). ARMORY's kit.compute may replace any of these numbers.
export const loadOf = (kg = 14, { feet = 1.5, bulk = 2, vault = 1 } = {}) => { const legs = kg + 3 * feet; return { kg, bulk, run: Math.min(kg > 35 ? 4 : 9, 6.6 / (1 + .0145 * (kg + 1.5 * feet - 1.5))), walk: 3.5 / (1 + .0055 * kg), crouch: 1.85 / (1 + .0055 * kg) * (1 - .02 * bulk), prone: .78 / (1 + .012 * kg), wind: 30 / (1 + .045 * legs), rest: 14 + .25 * kg, vault: .72 * (1 + .05 * bulk + .008 * kg) * vault, climb: kg < 32 && bulk < 8, tread: 1, noise: null }; };
// Length of one step at a speed: with these the cadence stays between 2.2 and 3.5 steps a second, as people really walk and run.
export const stepLen = (v, stance) => stance > 1.5 ? .5 + .16 * v : stance > .5 ? .42 + .2 * v : .56 + .2 * v;
export const uphill = g => g > 0 ? 1 / (1 + 1.55 * g + .9 * g * g) : g > -.28 ? 1 - .22 * g : clamp(1.06 + (g + .28) * 1.1, .55, 1.06);        // speed on a slope; g = rise over run in the way you go
const cell = (x, z) => { const a = Math.sin(Math.floor(x / 1.1) * 127.1 + Math.floor(z / 1.1) * 311.7) * 43758.5453; return a - Math.floor(a); };       // where the roots are: always the same places

// world: { walker {teleport, move, setHeight, fits, ledge, landed}, height(x, z), surface(x, z), wet() 0..1, water(x, z) metres deep, level(x, z), flow(x, z, out), brush(x, z) 0..1, room(x, y, z, dx, dz, max) metres free, drop(x, z, y) height of a place to stand below y or null }
export function createMove(world, emit = () => {}) {
  const pos = { x: 0, y: 0, z: 0 }, vel = { x: 0, y: 0, z: 0 }, S = {
    mode: 'walk', pos, vel, stance: 0, want: 0, crouch: 0, prone: 0, eye: EYE[0], lean: 0, leanTo: 0, leanV: 0, speed: 0, run: false, tired: false, grounded: true, on: 'ground', thing: null, surface: 'leaves', ground: GROUND.leaves, grade: 0, side: 0, depth: 0, under: false, brush: 0, phase: 0, foot: 0, steps: 0, stepK: 0, noise: 0, effort: 0,
    land: 0, stun: 0, air: 0, top: 0, slide: null, vault: null, climb: null, trip: 0, tripDir: 0, wall: null, hop: 0, blocked: 0, cadence: 0, slip: 0, idle: 0, wish: 0,
  };
  // BODY: whose body walks here (bodyOf in shape.js). F holds what the middle man had as fixed numbers; S.fit(body) puts another man in.
  const F = S.body = { eye: EYE, tall: TALL, ledge: 2.15, chest: 1.35, low: 1.2, lean: .32, jump: 1, step: 1, climb: 1, balance: 1, h: 1, leg: 1, float: 0, accel: 1, g: 1 };
  S.fit = (B, g = 1) => { F.g = g; if (W()) W().g = g; if (!B) return; F.girth = B.girth; F.thin = B.thin ?? B.girth; S.sideways = S.tight = 0; F.eye = B.eye; F.tall = B.stand; F.ledge = B.ledge + clamp(.39 * B.jump * B.jump * (1 / g - 1), -.12, 1.2); F.chest = B.chestHigh; F.low = 1.2 * B.chestHigh / 1.35; F.lean = B.lean; F.jump = B.jump; F.step = B.step; F.climb = B.climb; F.balance = B.balance; F.h = B.tall; F.leg = B.leg; F.float = (B.fat - .18) * 60; F.accel = clamp(B.power ** .6, .6, 1.3); if (S.mode === 'walk') S.eye = S.stance < 1 ? lerp(F.eye[0], F.eye[1], S.crouch) : lerp(F.eye[1], F.eye[2], S.prone); };
  const BOW = [-.2, -.06, .04, .12, .2, .3, .42, .55, .68];       // how far ahead of him he looks for a lintel: a board of ten centimetres must not slip through
  // A tall man bows his head under a lintel by himself, as tall men do: how far down (0 .. .5 of the way to bent knees).
  const bow = I => { if (F.tall[0] < 1.86 || !world.roof || S.mode !== 'walk' || S.want !== 0 || S.stance > .97) return 0; const v = Math.hypot(vel.x, vel.z), dx = v > .5 ? vel.x / v : -Math.sin(I.yaw), dz = v > .5 ? vel.z / v : -Math.cos(I.yaw), y = pos.y + 1.15, m = F.tall[0] - 1.15 + .12; let lo = m; for (const f of BOW) lo = Math.min(lo, world.roof(pos.x + dx * f, y, pos.z + dz * f, m) ?? m); if (lo >= m) return 0; const sill = world.drop?.(pos.x + dx * .45, pos.z + dz * .45, pos.y + .55), room = lo + 1.15 - .11 - clamp((sill ?? pos.y) - pos.y, 0, .3); /* the step under a lintel takes from its height */ if (room >= F.tall[0]) return 0; const k = (F.tall[0] - room) / (F.tall[0] - F.tall[1]); return k <= .85 ? k : 0; };
  const W = () => world.walker, flow = { x: 0, z: 0 }; let safe = 0;
  S.place = (x, y, z) => { pos.x = x; pos.y = y; pos.z = z; vel.x = vel.y = vel.z = 0; W().teleport(x, y, z); S.mode = 'walk'; S.slide = S.vault = S.climb = null; S.air = 0; S.top = y; S.grounded = true; safe = .3; };
  S.stand = k => { S.want = k; };                                           // 0 up, 1 crouched, 2 flat
  S.push = (x, z, y = 0) => { vel.x += x; vel.z += z; if (y > 1) { S.kick = y; } };
  S.stumble = (k = 1, dir = 0) => { S.trip = Math.max(S.trip, k); S.tripDir = dir || (Math.random() < .5 ? -1 : 1); S.stun = Math.max(S.stun, .35 + .45 * k); vel.x *= 1 - .45 * k; vel.z *= 1 - .45 * k; if (k > .85 && S.want < 1) { S.want = 1; S.rise = .9; } emit('stumble', { pos, k, dir: S.tripDir }); };
  // is there something over your head? A boulder at your side also stops the taller capsule, but it does not keep you down
  const roofed = h => { if (!world.roof) return true; for (const [x, z] of [[0, 0], [.13, 0], [-.13, 0], [0, .13], [0, -.13]]) if ((world.roof(pos.x + x, pos.y + .5, pos.z + z, h - .45) ?? 9) < h - .5) return true; return false; };
  const setStance = (dt, L, I) => {                                            // stance runs through its poses with weight; it stops where there is no room to rise
    let w = S.mode === 'down' ? 2 : S.mode === 'slide' ? 1 : S.want; const tuck = S.mode === 'mantle' && S.vault; if (S.mode === 'climb') w = 0; else if (tuck) w = tuck.tuck || 0; else if (w === 0) { const q = bow(I); S.bow = damp(S.bow || 0, q, q > (S.bow || 0) ? 18 : 5, dt); if (S.bow > .02) { w = S.bow; S.ducked = true; } else if (S.stance < .02) S.ducked = false; } const s = S.stance, heavy = 1 + .012 * Math.max(0, L.kg - 10), lo = Math.min(s, w), rate = (lo < 1 && s <= 1.001 && w <= 1.001 || s < 1 ? 1 / .34 : 1 / .62) / (w < s ? heavy * 1.12 : 1 + (heavy - 1) * .4); let n = tuck ? w : s < w ? Math.min(w, s + rate * dt) : Math.max(w, s - rate * dt);
    const tall = n < 1 ? lerp(F.tall[0], F.tall[1], n) : lerp(F.tall[1], F.tall[2], n - 1); if (tuck) { S.lowRoof = false; if (!tuck.low) { tuck.low = true; W().setHeight(F.tall[1]); } } else if (n < s && !W().setHeight(tall) && roofed(tall)) { n = s; S.lowRoof = true; if (S.want < s && !S.ducked) /* he only bowed: he straightens by himself where there is room */ S.want = Math.min(2, Math.ceil(s - .01)); } else { S.lowRoof = false; if (n >= s) W().setHeight(tall); }
    if (n !== s && (Math.floor(n + .001) !== Math.floor(s + .001) || Math.abs(n - w) < .001) && n === w && (w === 0 || w >= 1)) emit('stance', { to: w }); S.stance = n; const e = k => k * k * (3 - 2 * k); S.crouch = n < 1 ? e(n) : 1 - e(n - 1); S.prone = n > 1 ? e(n - 1) : 0; S.eye = n < 1 ? lerp(F.eye[0], F.eye[1], S.want === 0 && S.bow > .02 && w === S.bow ? n : e(n)) : lerp(F.eye[1], F.eye[2], e(n - 1)); S.shifting = Math.abs(n - w) > .01 ? 1 : 0;
  };

  // ---- one frame. I {x, y (-1..1), yaw, pitch, run, jump, crouch, prone (pressed), leanL, leanR, held: {crouch, jump}, aim 0..1, slow (x), still (hands busy), carry (kg, arms full), drag}; L load numbers; fx the body's factors; wind 0..1
  S.step = (dt, I, L, fx = {}, wind = 1) => {
    if (dt <= 0) return S; if (dt > .034) { const n = Math.ceil(dt / .034), J = { ...I }; let land = 0; for (let i = 0; i < n; i++) { S.step(dt / n, J, L, fx, wind); land = Math.max(land, S.land); J.jump = J.crouch = J.prone = false; } S.land = land; return S; }
    safe = Math.max(0, safe - dt); S.land = 0; S.stepK = 0; const was = S.mode; S.stun = Math.max(0, S.stun - dt); S.trip = Math.max(0, S.trip - dt * 1.9); S.hop = Math.max(0, S.hop - dt); if (I.fresh) S.tired = false; else if (wind < .15) S.tired = true; else if (wind > .4) S.tired = false;
    S.depth = Math.max(0, (world.level?.(pos.x, pos.z) ?? -1e9) - pos.y); if (S.mode !== 'swim') S.under = false; /* who stands on dry land has his head out of the water: only swim() said so before, and one who climbed out diving, or was put elsewhere, drowned later in the wood */ S.surface = S.depth > .06 ? 'water' : S.on !== 'ground' && S.grounded && GROUND[S.on] ? S.on : world.surface?.(pos.x, pos.z) || 'leaves'; S.ground = GROUND[S.surface] || GROUND.leaves;
    if (S.mode === 'mantle') over(dt, L); else if (S.mode === 'climb') climbing(dt, I, L, wind); else if (S.mode === 'swim') swim(dt, I, L, wind); else walk(dt, I, L, fx, wind);
    setStance(dt, L, I); leaning(dt, I); if (S.mode !== was) emit('mode', { from: was, to: S.mode }); return S;
  };

  function leaning(dt, I) { let k = (I.leanR ? 1 : 0) - (I.leanL ? 1 : 0); if (S.run || S.mode !== 'walk' && S.mode !== 'perch') k = 0; const reach = S.prone > .5 ? .2 : F.lean; if (k && world.room) { const c = Math.cos(I.yaw), s = -Math.sin(I.yaw), free = world.room(pos.x, pos.y + S.eye, pos.z, c * k, s * k, reach + .14) - .14; k *= clamp(free / reach); } S.leanTo = k; const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n; for (let i = 0; i < n; i++) { S.leanV += (620 * (k - S.lean) - 46 * S.leanV) * h; S.lean += S.leanV * h; } if (!k && Math.abs(S.lean) < .002 && Math.abs(S.leanV) < .02) S.lean = S.leanV = 0; }

  function walk(dt, I, L, fx, wind) {
    const mag = Math.min(1, Math.hypot(I.x, I.y)), fwd = I.y > .3 && Math.abs(I.x) < I.y * 1.6, kg = Math.max(0, L.kg + (I.carry || 0) - 10), g = S.ground, wet = clamp(world.wet?.() || 0), grip = lerp(g.grip, Math.min(g.grip, g.wet * (I.sole || 1)), wet), low = S.mode === 'down';
    // what you ask for: stances and jumps
    if (!low) {
      if (S.rise > 0) { S.rise -= dt; if (I.crouch || I.prone || S.want !== 1) S.rise = 0; else if (S.rise <= 0) S.want = 0; }   // caught on bent knees, then up again by itself
      if (I.crouch) { if (S.run && S.speed > 4 && S.grounded && S.depth < .3) slideNow(I, L, grip); else S.want = S.want === 1 ? 0 : 1; }
      if (I.prone && S.depth < .5) S.want = S.want === 2 ? 1 : 2;
      // Space a little early, running at a wall: wait for it instead of hopping into it.
      if (S.wish > 0) { S.wish -= dt; if (climbOver(I, L)) S.wish = 0; } else if (I.jump && S.mode !== 'slide' && S.want === 0 && S.speed > 2.4 && soon(I)) { if (!climbOver(I, L)) S.wish = .34; I.jump = false; }
      // in the air with an edge before the chest: the hands take it
      if (!S.grounded && I.jump) S.grab = .5; if (S.grab > 0) { S.grab -= dt; if (S.grounded && S.hop <= 0) S.grab = 0; else if (!S.grounded && fwd && S.air > .1 && !I.still && !I.drag && (I.carry || 0) < 15 && climbOver(I, L)) { S.grab = 0; I.jump = false; } }
      if (I.jump && S.mode !== 'slide') { if (S.want === 2) S.want = 1; else if (S.want === 1 && S.stance > .5) { if (!climbOver(I, L, true)) S.want = 0; } else if (!climbOver(I, L)) { if (S.grounded && S.stun <= 0 && S.hop <= 0 && !I.still && !I.drag && (I.carry || 0) < 15 && fx.sprint !== 0) { S.jumpNow = 2.75 * F.jump * (1 - .009 * kg) * (.75 + .25 * wind); S.hop = .55; S.grab = .9; emit('jump', { pos }); } } }
    }
    const room = !I.still && !I.drag && (I.carry || 0) < 20 && S.stance < 1.4 && S.depth < .5 && I.aim < .3 && !low; S.brush = damp(S.brush, S.grounded ? world.brush?.(pos.x, pos.z) || 0 : 0, 10, dt);
    let run = !!I.run && fwd && mag > .5 && room && !S.tired && S.stun <= 0 && fx.canRun !== false; S.ran = run ? (S.ran || 0) + dt : Math.max(0, (S.ran || 0) - dt * .7);
    if (run && S.want > 0 && S.mode !== 'slide') S.want = 0; if (S.lowRoof || S.stance > .6) run = false; S.run = run;
    // how fast that is
    const st = S.stance, walkV = lerp(L.walk, 1.75, clamp(I.aim)), flat = st < 1 ? lerp(run ? L.run : walkV, L.crouch, st) : lerp(L.crouch, L.prone || .7, st - 1); let v = low ? .34 : flat * (I.slow ?? 1) * (run ? Math.min(1, .82 + .18 * (fx.walk ?? 1)) : fx.walk ?? 1);
    if (I.y < -.1) v *= .74; else if (Math.abs(I.x) > Math.abs(I.y) + .1) v *= .88; if (S.shifting && st > 1) v *= .45; if (S.sideways) v *= .55; if (S.stun > 0) v *= .4; if (S.landT > 0) { S.landT -= dt; v *= .55; } if (I.still) v = 0; if (I.drag) v = Math.min(v, I.drag); if (I.carry) v *= clamp(1 - I.carry * .009, .4, 1);
    v *= 1 - S.brush * (run ? .42 : .26); if (S.depth > .08) v *= 1 - .62 * clamp(S.depth / (1.15 * F.leg)) ** .8;
    const sn = Math.sin(I.yaw), cs = Math.cos(I.yaw), l = Math.hypot(I.x, I.y) || 1, wx = (I.x * cs - I.y * sn) / l, wz = (-I.x * sn - I.y * cs) / l, mv = Math.hypot(vel.x, vel.z);
    // the slope in the way you move, over the length of a step
    const dx = mv > .4 ? vel.x / mv : wx, dz = mv > .4 ? vel.z / mv : wz, e = .45, onG = S.on === 'ground' && S.grounded; let gr = 0; if (onG && (mag > .1 || mv > .2)) { const h1 = world.height(pos.x + dx * e, pos.z + dz * e), h0 = world.height(pos.x - dx * e, pos.z - dz * e); gr = clamp((h1 - h0) / (2 * e), -1.4, 1.4); } S.upV = S.grounded ? damp(S.upV || 0, clamp(vel.y, -14, 14), 2.5, dt) : 0; if (!onG && S.grounded && mv > .2) gr = clamp(S.upV / Math.max(.7, mv), -.6, 1.1); // stairs cost what a slope costs
    S.grade = damp(S.grade, gr, 9, dt); v *= uphill(S.grade) * mag;
    // the push of the legs: heavy men start slowly and stop slowly, and wet leaves take part of it
    if (S.mode === 'slide') { const s = S.slide; s.t += dt; if (s.t < .12) s.up = Math.max(0, (s.v - mv) / .12); const f = Math.max(0, mv + (s.t < .12 ? s.up : -(s.drag + G * F.g * S.grade * .8)) * dt); if (mv > .01) { vel.x *= f / mv; vel.z *= f / mv; } const turn = clamp(I.x) * 1.4 * dt; const c = Math.cos(turn), q = Math.sin(turn), nx = vel.x * c - vel.z * q; vel.z = vel.x * q + vel.z * c; vel.x = nx; if (f < 2.4 || s.t > 2.2 || !S.grounded && s.t > .3) { S.mode = 'walk'; S.slide = null; S.want = 1; S.stance = Math.max(S.stance, .9); emit('slide', { on: false }); } }
    else if (S.grounded) {
      const heavy = 1 / (1 + .032 * kg), tx = wx * v, tz = wz * v, ex = tx - vel.x, ez = tz - vel.z, el = Math.hypot(ex, ez), braking = tx * vel.x + tz * vel.z < mv * mv * .9 && mv > v; let a = (braking ? 11.5 : run ? mv < 2 ? 9 : 5.2 - .35 * mv : 10.5) * heavy * F.accel * lerp(.45, 1, grip) * (S.grade > 0 && !braking ? 1 - .35 * S.grade : 1); if (st > 1.3) a *= .55; if (S.depth > .3) a *= .6;
      const m = Math.min(a * dt, el * (1 - Math.exp(-13 * dt)) * 1.25); if (el > 1e-5) { vel.x += ex / el * m; vel.z += ez / el * m; }
      S.slip = clamp((el - v * .25) / 3) * (1 - grip) * clamp(mv / 3);
    } else { vel.x += wx * 1.6 * mag * dt; vel.z += wz * 1.6 * mag * dt; }
    // the walker: walls, steps, other things
    const o = W(), jump = S.jumpNow || S.kick; S.jumpNow = S.kick = 0; if (S.depth > .4) { world.flow?.(pos.x, pos.z, flow); const k = clamp(S.depth - .3) * .5; vel.x += (flow.x || 0) * k * dt * 2; vel.z += (flow.z || 0) * k * dt * 2; }
    const px = pos.x, py = pos.y, pz = pos.z, r = o.move(vel, dt, { jump }); S.spin = (S.spin || 0) + (r.turn || 0); pos.x = r.pos.x; pos.y = r.pos.y; pos.z = r.pos.z; S.on = r.on; S.thing = r.thing; S.wall = r.wall; const ax = (pos.x - px) / dt, az = (pos.z - pz) / dt, got = Math.hypot(ax, az), asked = Math.hypot(vel.x, vel.z); vel.y = (pos.y - py) / dt; if (asked > .3 && got < asked * .85) { const k = 1 - Math.exp(-22 * dt); vel.x += (ax - vel.x) * k; vel.z += (az - vel.z) * k; } S.blocked = damp(S.blocked, asked > .5 && got < asked * .4 ? 1 : 0, 8, dt);
    // BODY: too broad for the gap: a moment against it, then you turn your shoulders and work yourself through, and straighten up when there is room
    if (F.girth > F.thin + .005 && o.setRadius) { if (!S.sideways) { S.tight = got < .6 && S.wall && I.y > .3 ? (S.tight || 0) + dt : 0; if (S.tight > .2) { S.sideways = 1; S.tight = 0; o.setRadius(F.thin); emit('squeeze', { pos }); } } else if ((S.tight += dt) > .35) { S.tight = 0; if (o.setRadius(F.girth)) S.sideways = 0; } }
    // you walk against something low and gain no ground (a stone, two stones with a gap, a curb): half a second later you step up onto it by yourself
    const a = S.stay ||= { x: pos.x, z: pos.z, t: 0 }, sill = S.wall ? S.wall.top - pos.y : 0; if (I.y < .6 || !S.grounded || S.want !== 0 || S.stun > 0 || Math.hypot(pos.x - a.x, pos.z - a.z) > .25) { a.x = pos.x; a.z = pos.z; a.t = 0; } else if ((a.t += dt) > .15 && S.blocked > .3 && lip(I)) a.t = 0; else if (a.t > .4 && sill > .12 && sill < .8) { a.t = -.4; if (climbOver(I, L, .85)) return; }
    const airWas = !S.grounded; S.grounded = r.grounded; if (!S.grounded) { S.air += dt; S.top = Math.max(S.top, pos.y); } else if (airWas) { const h = Math.max(0, S.top - pos.y), vy = Math.max(o.landed || 0, h > .12 ? Math.sqrt(2 * G * F.g * h) : 0); if (S.air > .08 && vy > 1.2 && safe <= 0 && S.depth < 1) { S.land = vy; S.fell = h * (1 + .009 * kg); S.landT = clamp(vy * .055, 0, .7); if (vy > 5.5 && S.want < 1) { S.want = 1; S.rise = clamp(vy * .11, .6, 1.3); } if (vy > 3) { vel.x *= .6; vel.z *= .6; } emit('land', { v: vy, h: S.fell, pos, roll: S.rollT > 0 }); } S.air = 0; S.top = pos.y; } else { S.air = 0; S.top = pos.y; }
    if (I.crouch || I.jump && !S.grounded) S.rollT = .4; else S.rollT = Math.max(0, (S.rollT || 0) - dt);
    S.speed = Math.hypot(vel.x, vel.z); S.idle = S.speed < .15 ? S.idle + dt : 0; S.effort = S.run ? 1 + Math.max(0, S.grade) * 1.6 + S.brush * .5 : clamp(S.speed / 5) + Math.max(0, S.grade) * S.speed * .35;
    if (S.depth > (S.stance < .5 ? 1.32 : S.stance < 1.5 ? .95 : .7) * F.h && !low) { const need = 1.32 * F.h; if (S.depth > need) { S.mode = 'swim'; S.slide = null; vel.y = 0; S.stroke = 0; emit('splash', { pos, k: clamp(S.speed / 4 + (airWas ? .6 : .2)) }); return; } if (S.want > 0 && S.depth > .9) S.want = Math.max(0, S.want - 1); }
    walkSteps(dt, I, L, fx, wind, low);
  }

  function walkSteps(dt, I, L, fx, wind, low) {
    const v = S.speed, st = S.stance; S.noise = 0; if (!S.grounded || S.mode === 'slide') { if (S.mode === 'slide') S.noise = 30 * S.ground.loud; return; }
    if (v < .22) { S.phase = damp(S.phase, S.phase > .5 ? 1 : 0, 6, dt); if (S.phase >= .999) S.phase = 0; S.cadence = 0; return; }
    const len = stepLen(v, low ? 2 : st) * F.step * (S.grade > .25 ? .85 : 1), limp = fx.limp ? 1 + .3 * fx.limp * ((S.foot === 0) === (fx.limpSide === 'L') ? 1 : -1) : 1; S.cadence = v / len; S.phase += v * dt / len * limp;
    S.noise = (L.noise ? L.noise(v, st, S.ground.loud, S.brush) : (st > 1.5 ? 3 : st > .5 ? 6.5 : S.run ? 31 : 15) * lerp(.55, 1, clamp(v / (st > 1.5 ? .7 : st > .5 ? 1.7 : S.run ? 5 : 3.2))) * S.ground.loud * (1 + .01 * (L.kg - 10)) + S.brush * 9 * clamp(v / 3)) * (fx.step || 1);
    if (S.phase >= 1) {
      S.phase -= Math.floor(S.phase); S.foot = 1 - S.foot; S.steps++; S.stepK = 1; const c = Math.cos(I.yaw), s = Math.sin(I.yaw), o = (S.foot ? .1 : -.1); emit('step', { pos, foot: S.foot, x: pos.x + c * o, z: pos.z - s * o, surface: S.surface, speed: v, run: S.run, stance: st, heard: S.noise, loud: st > 1.5 ? .15 : st > .5 ? .34 : S.run ? 1.25 : .35 + .35 * clamp(v / 3.3), wet: clamp(world.wet?.() || 0), depth: S.depth, slope: S.grade, thing: S.thing });
      if (S.depth > .12) emit('splash', { pos, k: clamp(v / 5) * .6 });
      // roots and stones: only for the hasty, the tired and the lame, and always in the same places
      if (S.on === 'ground' && st < .4 && v > 3.6) { const tired = clamp((.5 - wind) / .5), risk = .004 + .03 * tired + .05 * clamp(-S.grade - .3) + .05 * (fx.limp || 0) + .03 * S.brush + .03 * (I.dark || 0); if ((tired > .25 || S.grade < -.42 || fx.limp > .2 || I.dark > .6) && cell(pos.x, pos.z) > 1 - risk / F.balance * S.ground.rough * 2.2) S.stumble(clamp(.45 + tired * .55 + (v - 4) * .1, .4, 1)); }
    }
  }

  function slideNow(I, L, grip) { S.mode = 'slide'; const v = Math.max(S.speed, 5.2) * 1.24; S.slide = { t: 0, v, drag: lerp(4, 6.4, clamp((grip - .55) / .45)) }; S.want = 1; S.run = false; emit('slide', { on: true, pos }); }

  // ---- getting over and up things: a hand on it and over (low, at a run), or both hands and a pull
  const soon = I => { const dx = -Math.sin(I.yaw), dz = -Math.cos(I.yaw); for (let r = .98; r <= .9 + S.speed * .3; r += .2) if (W().ledge?.(dx, dz, r, F.ledge)) return true; return false; };
  // a wall too thin or too rough to stand on: its top and the ground behind it
  function across(dx, dz) {
    if (!world.drop) return null; let top = -9, at = 0; for (let f = .36; f < 1.75; f += .12) { const y = world.drop(pos.x + dx * f, pos.z + dz * f, pos.y + 1.6), u = (y ?? 9) - pos.y; if (u > 1.3) return null; if (u > top) { top = u; at = f; } if (top < .42 || u > top - .3 || u > .42) continue;
      const far = f + .3, z = world.drop(pos.x + dx * far, pos.z + dz * far, pos.y + top + .3); if (z === null || z === undefined || z > pos.y + .5) continue; for (const h of [.3, .8]) if ((world.room?.(pos.x, pos.y + top + h, pos.z, dx, dz, far) ?? 9) < far - .05) return null; return { up: top, y: pos.y + top, at, far, land: z }; } return null;
  }
  // a low step the walker cannot take by itself (round stones, a gap to put the foot in): the nearest place a boot would go
  function onto(dx, dz) {
    if (!world.drop) return null; for (const f of [.45, .6, .75, .9]) { const x = pos.x + dx * f, z = pos.z + dz * f, y = world.drop(x, z, pos.y + 1.1), u = (y ?? 9) - pos.y; if (u < .12 || u > .85) continue; if (!free(dx, dz, pos.y + u + .5, f + .3)) continue; return { up: u, x, y, z, at: f }; } return null;
  }
  // the edge of a floor a few centimetres high: a round sole can hang on it for ever, a boot does not
  function lip(I) {
    if (!world.drop) return false; const dx = -Math.sin(I.yaw), dz = -Math.cos(I.yaw); for (const f of [.3, .42]) { const x = pos.x + dx * f, z = pos.z + dz * f, y = world.drop(x, z, pos.y + .6), u = (y ?? 9) - pos.y; if (u < .015 || u > .25 || y < world.height(x, z) + .03 || (world.room?.(pos.x, pos.y + u + .4, pos.z, dx, dz, .6) ?? 9) < .45) continue; pos.y += u + .012; pos.x += dx * .1; pos.z += dz * .1; W().teleport(pos.x, pos.y, pos.z); return true; } return false;
  }
  // room for a body on the way there, a hand's breadth to both sides: a pole beside the edge stops you too
  const free = (dx, dz, y, far) => { if (!world.room) return true; for (const s of [0, .11, -.11, .22, -.22]) if ((world.room(pos.x - dz * s, y, pos.z + dx * s, dx, dz, far) ?? 9) < far - .05) return false; return true; };
  function climbOver(I, L, low) {
    if (I.still || I.drag || (I.carry || 0) > 15) return false; const far = .78 + clamp(S.speed - 2.2, 0, 3.6) * .17, max = typeof low === 'number' ? low : low ? 1.3 : F.ledge; let e = null, at = .78, thin = null, dx = 0, dz = 0;
    // straight ahead first, then a little to either side: two stones with a gap between them stop you just as well
    const w = S.wall, wa = w && w.x !== undefined ? Math.atan2(-(w.x - pos.x), -(w.z - pos.z)) - I.yaw : 0, side = Math.atan2(Math.sin(wa), Math.cos(wa));
    for (const turn of [0, .36, -.36, side]) { if (turn === side && (!side || Math.abs(side) > 1.1)) continue; dx = -Math.sin(I.yaw + turn); dz = -Math.cos(I.yaw + turn); for (const r of [.78, .98, 1.18, 1.38]) if (r <= far + .02 && (e = W().ledge?.(dx, dz, at = r, max)) && (free(dx, dz, e.y + .55, r + .15) || (e = null))) break; if (!e) { thin = across(dx, dz); if (thin && thin.up > max) thin = null; } if (e || thin) break; } if (thin) { e = { up: thin.up, x: pos.x + dx * thin.far, y: thin.y, z: pos.z + dz * thin.far }; at = thin.at + .28; } if (!e && typeof low === 'number') for (const turn of [0, .3, -.3, .6, -.6]) { dx = -Math.sin(I.yaw + turn); dz = -Math.cos(I.yaw + turn); if (e = onto(dx, dz)) { at = e.at; break; } } if (!e) return false; if (e.up > F.chest && !L.climb) { emit('note', { text: L.pull < 8 ? 'You cannot pull your own weight up there.' : 'Too much on your back to pull yourself up there.' }); return false; }
    const lowOne = e.up < F.low, t = lowOne ? .5 * L.vault / .72 : lerp(.8, 1.15, clamp((e.up - F.low) / .9)) * L.vault / .72, to = { x: e.x, y: thin ? thin.land : e.y, z: e.z }; let hop = !!thin;
    if (!thin && lowOne && S.speed > 2.2 && world.drop) { const f = at + .75, y = world.drop(pos.x + dx * f, pos.z + dz * f, e.y + .5); if (y !== null && y !== undefined && y < e.y - .3 && y > pos.y - 1.6) { hop = true; to.x = pos.x + dx * f; to.z = pos.z + dz * f; to.y = y; } }
    S.vault = { t: 0, time: hop ? t * 1.15 : t, from: { ...pos }, to, up: e.up, top: e.y, edge: { x: pos.x + dx * (at - .28), y: e.y, z: pos.z + dz * (at - .28) }, dx, dz, hop, v: S.speed, yaw: I.yaw }; S.mode = 'mantle'; S.run = false; emit('vault', { pos, up: e.up, hop, time: S.vault.time }); return true;
  }
  function over(dt) {
    const m = S.vault; m.t += dt; const k = clamp(m.t / m.time), a = m.from, b = m.to; let y, f;
    if (m.hop) { f = k; const lift = m.top - a.y + .03; y = k < .45 ? a.y + lift * ss(0, .45, k) : lerp(a.y + lift, b.y, ss(.5, 1, k)); } else if (m.up < F.low) { f = ss(.15, 1, k); y = lerp(a.y, b.y, ss(0, .75, k)) + Math.sin(k * Math.PI) * .05; } else { f = .22 * ss(0, .3, k) + .78 * ss(.55, 1, k); y = lerp(a.y, b.y, k < .62 ? .74 * ss(0, .62, k) : lerp(.74, 1, ss(.62, .96, k))); }          // the high one: pull to the chest, then a knee over the edge
    pos.x = lerp(a.x, b.x, f); pos.z = lerp(a.z, b.z, f); pos.y = y; m.k = k; /* the eyes go in one smooth line and the knees make up the difference: over a wall they pass a metre above it, not a man's height */ m.e0 ??= S.eye; const EY = F.eye, e1 = EY[S.want] ?? EY[0], way = lerp(a.y + m.e0, b.y + e1, m.hop ? ss(0, 1, k) : ss(.12, 1, k)), bump = m.hop ? Math.max(0, m.top + .03 + EY[1] + .04 - lerp(a.y + m.e0, b.y + e1, .5)) * Math.sin(Math.PI * k) ** 1.5 : 0, x = clamp((EY[0] - (way + bump - y)) / (EY[0] - EY[1])); m.tuck = .5 - Math.sin(Math.asin(1 - 2 * x) / 3); W().teleport(pos.x, pos.y, pos.z); S.speed = 0; S.noise = 12; S.effort = 1.2; S.air = 0; S.top = pos.y;
    if (k >= 1) { const v = m.hop ? m.v * .8 : m.up < F.low ? Math.min(2, m.v * .5) : .4; vel.x = m.dx * v; vel.z = m.dz * v; S.speed = v; S.mode = 'walk'; S.vault = null; S.grounded = true; safe = .15; if (S.want < 1 && W().setHeight(F.tall[0]) === false && roofed(F.tall[0])) S.want = 1; S.landT = .12; emit('vaulted', { pos }); }
  }

  // ---- ladders, steps in a tower, ropes, trees. c {kind, x, z, y0, y1, yaw (the way you face), top?: {x, y, z}}
  S.climbOn = (c, L) => { if (!L.climb && c.kind === 'rope') return false; S.mode = 'climb'; S.want = 0; S.run = false; S.slide = null; S.climb = { ...c, y: clamp(pos.y, c.y0, c.y1 - .2), t: 0, from: { ...pos }, rung: 0, v: 0, hang: 0 }; vel.x = vel.y = vel.z = 0; emit('climb', { on: true, kind: c.kind }); return true; };
  S.letGo = (push = 1.6) => { const c = S.climb; if (!c) return; S.mode = 'walk'; S.climb = null; vel.x = Math.sin(c.yaw) * push; vel.z = Math.cos(c.yaw) * push; S.grounded = false; S.top = pos.y; S.air = 0; emit('climb', { on: false }); };
  function climbing(dt, I, L, wind) {
    const c = S.climb, off = c.kind === 'tree' ? (c.r || .15) + .42 : .55, // arm's length, or the hands are under your chin
      fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw); c.t += dt; if (I.jump) return S.letGo(I.y < -.2 ? .4 : 2);
    const up = I.still ? 0 : I.y, heavy = 1 / (1 + .012 * Math.max(0, L.kg - 10)), top = (c.kind === 'tree' ? .62 : c.kind === 'rope' ? .6 : 1.1) * F.climb * heavy * (.55 + .45 * wind) * (up < 0 ? I.run ? 2.9 : 1.25 : I.run && !S.tired ? 1.3 : 1), rung = c.kind === 'tree' ? .36 : .3, pulse = .5 + Math.abs(Math.sin(c.rung / rung * Math.PI)) * .78;
    c.v = damp(c.v, up * top * (c.kind === 'rope' && !I.rough ? .75 : 1), 9, dt); const d = c.v * pulse * dt; c.y += d; c.rung += d; if (Math.floor(c.rung / rung) !== Math.floor((c.rung - d) / rung)) { S.foot = 1 - S.foot; emit('rung', { pos, foot: S.foot, kind: c.kind }); }
    const k = ss(0, .32, c.t), sway = c.kind === 'tree' ? clamp((c.y - c.y0) / 9) * .05 : 0, tx = c.x - fx * off + Math.sin(c.t * 1.1) * sway, tz = c.z - fz * off + Math.cos(c.t * .8) * sway; pos.x = lerp(c.from.x, tx, k); pos.z = lerp(c.from.z, tz, k); pos.y = lerp(c.from.y, c.y, k); W().teleport(pos.x, pos.y, pos.z); vel.x = vel.z = 0; vel.y = c.v; S.speed = Math.abs(c.v); S.noise = S.speed > .1 ? c.kind === 'tree' ? 11 : 8 : 0; S.effort = S.speed > .1 ? .85 : .25; S.grounded = true; S.air = 0; S.top = pos.y; S.on = c.kind === 'tree' ? 'wood' : c.metal === false ? 'wood' : 'metal';
    if (c.y <= c.y0 + .02 && up < -.1) { c.y = c.y0; S.mode = 'walk'; S.climb = null; S.place(pos.x - fx * .1, c.y0, pos.z - fz * .1); emit('climb', { on: false }); return; }
    if (c.y >= c.y1 - (c.kind === 'tree' || up <= .1 ? .25 : .8)) { if (c.kind === 'tree') { c.y = Math.min(c.y, c.y1 - .25); return; } const t = c.top || { x: c.x + fx * .45, y: c.y1, z: c.z + fz * .45 }; if (up > .1) { S.climb = null; S.mode = 'mantle'; S.vault = { t: 0, time: 1, from: { ...pos }, to: t, up: 1.25, held: true, top: t.y, edge: { x: c.x, y: t.y, z: c.z }, dx: fx, dz: fz, hop: false, v: .5, yaw: c.yaw }; emit('climb', { on: false, top: true }); } else c.y = Math.min(c.y, c.y1 - .25); }
  }

  // ---- out of your depth: the load pulls you down, and the cold does the rest (body.js)
  function swim(dt, I, L, wind) {
    const lv = world.level?.(pos.x, pos.z), bed = world.height(pos.x, pos.z), deep = lv === undefined || lv === null ? 0 : lv - bed; if (deep < 1.12 * F.h) { S.mode = 'walk'; S.under = false; S.want = 0; emit('swim', { on: false }); return; }
    const mag = Math.min(1, Math.hypot(I.x, I.y)), sn = Math.sin(I.yaw), cs = Math.cos(I.yaw), l = Math.hypot(I.x, I.y) || 1, wx = (I.x * cs - I.y * sn) / l, wz = (-I.x * sn - I.y * cs) / l, load = Math.max(0, L.kg - 12), top = (I.run && !S.tired ? 1.35 : .95) / (1 + .018 * load) * (I.y < 0 ? .6 : 1) * (.6 + .4 * wind);
    S.stroke = (S.stroke || 0) + dt * (mag > .1 ? .85 : .4); const pull = mag > .1 ? .55 + .9 * Math.max(0, Math.sin(S.stroke * Math.PI * 2)) : 0, sink = clamp((load - 10 - F.float) / 25) * (1 - clamp(wind / .3)); vel.x = damp(vel.x, wx * top * mag * pull, 2.4, dt); vel.z = damp(vel.z, wz * top * mag * pull, 2.4, dt); world.flow?.(pos.x, pos.z, flow);
    const dive = I.held?.crouch ? 1 : 0, want = lv - (dive ? 1.75 : .93) * F.h - sink * .9 + (dive ? 0 : Math.sin(S.stroke * Math.PI * 2) * .025), y = Math.max(want, bed + .02), vy = clamp((y - pos.y) * 3.2, -1.3, 1.1); const v = { x: vel.x + (flow.x || 0), y: vy, z: vel.z + (flow.z || 0) }, r = W().move(v, dt, { fly: true }); pos.x = r.pos.x; pos.y = Math.max(r.pos.y, bed); pos.z = r.pos.z; vel.y = vy; S.speed = Math.hypot(vel.x, vel.z); S.under = pos.y + 1.06 * F.h < lv - .03; S.run = !!I.run && mag > .5 && !S.tired; S.want = 1; S.grounded = false; S.air = 0; S.top = pos.y; S.on = 'water'; S.noise = S.under ? 1 : 5 + 9 * mag; S.effort = mag > .1 ? .8 + load * .02 : .35 + load * .02;
    if (mag > .1 && Math.floor(S.stroke) !== Math.floor(S.stroke - dt * .85)) emit('splash', { pos, k: .35 }); if (I.jump) { const e = W().ledge?.(-sn, -cs, .85, 1.6); if (e && e.up < 1.6) { S.want = 0; S.under = false; climbOver({ ...I, still: false }, { ...L, climb: true }); } }
  }
  S.save = () => ({ x: pos.x, y: pos.y, z: pos.z, want: S.want }); S.load = j => { S.place(j.x, j.y, j.z); S.want = S.stance = j.want || 0; };
  return S;
}
