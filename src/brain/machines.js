// WARDEN's bodies and the few people who drive them: src/teleop.js decides who is in which machine, this file gives it real ground to
// walk on, real eyes and ears, and real people in the chairs. Pure logic; the shapes come from brain/bodies.js and drones.js.
import { createTeleop, furnish, layLoop, loopAt, BODY, LEVEL, MODE, PEOPLE } from '../teleop.js'; import { ab } from '../site-plan.js';
import { clamp, dist, lerp, rng, TAU, turn, wrap } from './util.js'; import { PLAIN } from './kinds.js';

const SAY = { grab: ['Got you. Easy. Easy now.', 'Hold still, will you.', 'I have him! I have him by the arm!'], pen: 0, seen: ['...what is that?', 'Hold on. What is that?', 'Hey. Is that somebody?'], back: ['{n} is back.', 'There we go. {n}.'] };
const LANDING = { x: 160, z: 250 }, SMOKE = [40.5, -30.5], CHAIRS = [[34.2, -27], [36.6, -27], [38.8, -27]], OUT = new Set(['break', 'yard']);

export function createMachines(B) {
  const { world, units, W, nav, talk, home } = B, wd = {}, pose = {}, now = () => B.clock, api = { tele: null, on: false, bodies: [], crew: [], place: null }; let T = null, sentT = -99, planT = 0, polled = {}, jams = 0, seat0 = 0, R = null;
  const ground = {
    where: u => { const s = u.seen && now() - u.seen.t < 6 ? u.seen : u.x !== undefined ? u : null; return s ? talk.place(s.x, s.z).at.split(',')[0] : ''; },
    height: world.height, hour: () => world.hour?.() ?? 16.5, temp: () => world.temp?.() ?? 4, wet: () => (world.rain?.() || 0) > .2, wind: () => { wd.w = .3; world.wind?.(wd); return clamp(wd.w ?? .3); },
    blocked: (x, z, r) => (nav.room(x, z) ?? 9) < (r || .3) + .15 || (world.depth?.(x, z) || 0) > .15, clear: (x0, z0, x1, z1) => nav.free(x0, z0, x1, z1, 1),
  };
  // Everything the machines and their riders say or do goes out through here.
  const bus = { emit(n, d) {
    if (n === 'say') return speak(d); if (n === 'shout') { B.raise(2); B.senses.know?.(crewOf(d.op) || units[0], d.x, d.z, 5); if (B.net({ jammed: 0 })) B.senses.point?.(d.x, d.z, 6, .9); talk.say(d.op.name, 'Hey! There is a guy in here! In the trailer!', 'chair', 1); return; }
    if (n === 'hand') B.emit('hand', d); else if (n === 'look') B.emit('rider', { unit: d.unit, who: d.op.name, op: d.op }); else if (n === 'mode') { const u = d.unit; u.modeT = now(); if (d.was === 'ridden') B.emit('empty', d); if (d.now === 'lost' && u.alive) B.emit('lost', d); if (d.now === 'yours') { u.sees = false; u.aware = 0; u.job = null; } }
    else if (n === 'staff') { for (const u of units) if (u.alive && u.K.person) B.nerve.add(u, .2); B.emit('staff', d); } else if (n === 'gohome') { const u = crewOf(d.op); if (u) leave(u); B.emit('gohome', { ...d, unit: u }); } else if (n === 'dock') { d.unit.docked = d.dock; B.emit('docked', d); } else B.emit('tele:' + n, d);
  } };
  const crewOf = p => api.crew.find(u => u.op === p);
  function speak(d) {
    const p = d.op, b = p?.on || d.unit, mic = b?.alive ? b : null, me = p && crewOf(p); if (d.key === 'staff') { talk.urgent('WARDEN', d.text, 'staff'); return; }
    const say = (u, loud, robot) => B.emit('mutter', { unit: u, who: d.who, text: d.text, key: 'tele:' + d.key, loud, robot, op: p, x: u.x, y: u.y + (u.K.eye || .3), z: u.z }); if (mic) say(mic, 30, true); if (me?.alive && me.seated) say(me, 9, false);
    if (d.key === 'contact' && B.net({ jammed: 0 })) talk.say(d.who, d.text, 'ride' + d.who, 7);
  }

  // ---------------------------------------------------------------- the farm gets its machines
  // o: {level: 'easy|normal|hard|live' or numbers, seed, hunters: more of them, only: ['dog', ...]}
  function deploy(o = {}) {
    const D = B.difficulty, L = { ...(typeof o.level === 'object' ? o.level : LEVEL[o.level || (D < .35 ? 'easy' : D < .75 ? 'normal' : 'hard')]) }, seed = o.seed ?? Math.floor(B.rand() * 1e6); if (o.hunters) L.quad += o.hunters; if (o.fibre) L.fibre += o.fibre; R = rng(seed + 17); if (!B.site) return api;
    T = api.tele = createTeleop(ground, { level: L, seed, events: bus, rate: world.rate?.() ?? 4 }); api.place = furnish(T, B.site, ab, R); for (const d of world.docks?.() || []) { const n = T.nodes.get(d.id); if (n && d.bays?.length) { n.places = d.bays; n.x = d.x; n.z = d.z; } } api.on = true; api.level = L; api.bodies.length = api.crew.length = 0; B.tele = api; const O = B.site.objectives, goals = [O.server, O.relay].filter(Boolean).map(g => ({ x: g.x, z: g.z })); let num = 11;
    const add = (kind, i, total, wide) => {
      const K = BODY[kind], fly = !!K.fly, G = fly ? { ...ground, blocked: () => false, clear: () => true } : ground, loop = K.rideOnly ? null : layLoop(G, R, { x: home.x, z: home.z, rad: wide ? 160 : fly ? 95 : K.post ? 52 : 74, inner: wide ? 95 : fly ? 60 : K.post ? 18 : 0, pace: K.walk, goals, post: K.post }), homeId = kind === 'hunter' ? 'landing' : kind === 'dog' ? 'shed' : kind === 'fibre' ? 'landing' : 'barn'; if (!loop && !K.rideOnly) return null;
      const n = num++, bl = T.nodes.get('blind'), at = loop ? loopAt(loop, 0, {}) : { x: bl.x + 2.5 + i, z: bl.z + 1.5, yaw: 0 }, u = B.brain.addUnit({ name: `${K.name} ${n}`, kind, x: at.x, z: at.z, yaw: at.yaw || 0 }), rack = !K.post && !fly && i >= total * (1 - L.rack) - .001;
      T.adopt(u, { num: n, loop, home: homeId, phase: R() * 300, docked: kind === 'hunter' && i % 3 > 0, rack, armed: kind === 'humanoid' && i < L.armed, seat: K.rideOnly ? 'blind' : undefined, line: { ok: true, x: bl.x, z: bl.z } });
      if (u.tele.st === 'walk' && loop) { loopAt(loop, u.tele.phase, pose); u.x = pose.x; u.z = pose.z; u.yaw = pose.yaw; } else if (!K.rideOnly) { const q = spotAt(T.nodes.get(homeId), api.bodies.filter(v => v.tele.home === homeId && v.tele.st !== 'walk').length); u.x = q.x; u.z = q.z; u.yaw = q.yaw; }
      u.y = world.height(u.x, u.z) + (fly && u.tele.st === 'walk' ? K.fly : 0); u.yawV = 0; api.bodies.push(u); return u;
    };
    for (const [key, kind] of [['humanoid', 'humanoid'], ['dog', 'dog'], ['mule', 'mule'], ['sentry', 'sentry'], ['quad', 'hunter'], ['fibre', 'fibre']]) if (!o.only || o.only.includes(kind)) for (let i = 0; i < (L[key] || 0); i++) add(kind, i, L[key]);
    for (let i = 0; i < (o.scouts || 0); i++) { const u = add('dog', 0, 9, true); if (u) u.scout = true; }                       // the four-legged one that walks the woods
    T.staffUp(); hire(true); return api;
  }
  // Places on the rack: the farm's own bays; what has none stands beside them in the same line. Without a farm: side by side along the wall.
  const spotAt = (n, i) => { const B_ = n.places, m = B_?.length || 0; if (i < m) return B_[i]; if (m) { const a = B_[0], z = B_[m - 1], q = m > 1 ? { x: (z.x - a.x) / (m - 1), z: (z.z - a.z) / (m - 1) } : { x: Math.cos(a.yaw) * 1.36, z: -Math.sin(a.yaw) * 1.36 }, j = i - m, end = j % 2 ? a : z, s = (j % 2 ? -1 : 1) * ((j >> 1) + 1); return { x: end.x + q.x * s, z: end.z + q.z * s, yaw: a.yaw }; } const k = i % 9, row = (i / 9) | 0; return { x: n.x + (n.qx ?? 1) * (k - 3) * 1.15 + (n.qz ?? 0) * row * 1.3, z: n.z + (n.qz ?? 0) * (k - 3) * 1.15 - (n.qx ?? 1) * row * 1.3, yaw: Math.atan2(-(n.qz ?? 0), n.qx ?? 1) }; };

  // ---------------------------------------------------------------- the people in the chairs are people: they stand up, smoke, get cold, go home
  function chairAt(p) {
    const S = world.seats?.() || [], mine = S.filter(s => (s.seat || s.room || s.id || '').includes(p.seat)), taken = api.crew.filter(u => u.op !== p && u.op.seat === p.seat).map(u => u.chairN); let n = Math.max(0, mine.findIndex((s, i) => s.op === p.name && !taken.includes(i))); while (taken.includes(n)) n++; if (mine[n]) return { ...mine[n], n };
    const N = T.nodes.get(p.seat); if (p.seat === 'trailer') { const q = ab(...CHAIRS[n % 3]); return { x: B.site.x + q[0], z: B.site.z + q[1], yaw: Math.atan2(-.694, -.72) + Math.PI, n }; } return { x: N.x + (n ? .9 : 0), z: N.z, yaw: Math.atan2(-(home.x - N.x), -(home.z - N.z)), n };
  }
  function hire(first) {
    for (const p of T.ops) {
      if (p.valley || crewOf(p) || p.state === 'home' || p.state === 'dead') continue; const c = chairAt(p); let u = first && units.filter(v => v.K.person).length >= 10 ? units.find(v => v.alive && v.kind === 'guard' && !v.op && ['Two-Five', 'Two-Six', 'Two-Four', 'Two-Three', 'Three-Two'].includes(v.name)) : null;
      if (u) { units.splice(units.indexOf(u), 1); for (const v of units) if (v.pair === u) { v.pair = null; v.trail = false; } } else if (units.filter(v => v.K.person && v.alive && !v.gone).length >= 18) continue;
      const from = first ? c : world.wayOut?.() || { x: home.x - 60, z: home.z }; u = B.brain.addUnit({ name: p.name, who: p.name, kind: 'operator', x: from.x, z: from.z, yaw: c.yaw, nerve: clamp(p.nerve / 100, .2, .9) }); u.x = from.x; u.z = from.z; u.op = p; u.chair = c; u.chairN = c.n; u.seated = !!first; u.style = PLAIN; u.liftT = 30 + R() * 60; p.unit = u; p.x = c.x; p.z = c.z; api.crew.push(u); if (first && c.y !== undefined) u.y = u.y0 = c.y;
    }
  }
  function leave(u) { if (!u.alive || u.goneHome) return; u.goneHome = true; u.seated = false; B.plan.order(u, { order: 'leave', for: 900 }); talk.mutter(u, 'I am going home. Nobody shoot me.', 'home', 20); }
  function sitter(u, dt) {
    const p = u.op, o = u.out, c = u.chair; if (u.goneHome || u.surrendered || u.out_ || u.tied) return false; if (u.job && ['flee', 'surrender', 'order', 'cower', 'leave'].includes(u.job.type)) { if (u.seated) stand(u, 30); return false; }
    if (OUT.has(p.state)) { stand(u, 0); if (!u.errandT) { u.errandT = 1; const q = ab(...(p.seat === 'trailer' ? SMOKE : [0, 0])), g = p.seat === 'trailer' ? { x: B.site.x + q[0], z: B.site.z + q[1] } : { x: c.x + 3, z: c.z + 3 }; u.job = { type: 'post', goal: g, start: now(), t: now() }; u.post = { x: g.x, z: g.z, yaw: u.yaw }; u.goal = u.post; u.arrived = false; u.wantPath = true; } if (u.arrived) o.act = p.state === 'break' ? 'smoke' : 'shift'; return false; }
    if (u.seated) { // in the headset he hears the room only at his elbow; now and then he lifts one side and listens
      u.liftT -= dt; if (u.liftT < -4) u.liftT = 45 + R() * 45; u.headset = u.liftT > 0; u.ears = u.headset ? .06 : .6; o.act = u.headset ? 'teleop' : 'listen'; o.crouch = 0; o.aim = 0; o.moveX = o.moveZ = 0; u.yaw = c.yaw; o.yaw = u.yaw; u.x = c.x; u.z = c.z; p.x = u.x; p.z = u.z; if (u.fear > .85 && p.state !== 'yard') { T.scare(p, 60); u.fear = .4; } return true;
    }
    // back to the chair; until he sits he drives nothing
    p.t = Math.max(p.t, 1.5); u.errandT = 0; if (u.post !== c) { u.post = c; u.job = { type: 'post', goal: c, start: now(), t: now() }; u.goal = c; u.arrived = false; u.wantPath = true; } if (u.arrived && dist(u, c) < 2.2 || now() - u.job?.start > 90) { u.seated = true; u.job = u.goal = null; B.emit('seat', { unit: u, on: true }); } return false;
  }
  function stand(u, secs) { if (!u.seated) return; u.seated = false; u.ears = undefined; u.headset = false; u.errandT = 0; u.arrived = false; B.emit('seat', { unit: u, on: false }); if (secs) { const p = u.op; T.scare(p, 200); p.t = secs; } }

  // ---------------------------------------------------------------- one frame of one machine
  const fix = (a, b, k) => a + (b - a) * k;
  function face(u, yaw, dt, b) { // a loop turns slow and stops exact, WARDEN fast and dead square, a person swings past and comes back
    if (b.mode === 'ridden' || b.mode === 'yours') { const w = 5.2, z = T.lag(u) > 300 ? .3 : .46, e = wrap(yaw - u.yaw), top = b.K.post ? 1 : 2.4; u.yawV = clamp((u.yawV || 0) + (e * w * w - 2 * z * w * (u.yawV || 0)) * dt, -top, top); u.yaw = wrap(u.yaw + u.yawV * dt); } else { u.yawV = 0; u.yaw = turn(u.yaw, yaw, dt * (b.mode === 'warden' ? 2.2 : .8)); }
  }
  function move(u, dt) {
    const b = u.tele, o = u.out, w = T.steer(u), K = b.K; o.lampColor = b.batt < .1 ? 'red' : b.hand && b.mode === 'loop' ? 'amber' : MODE[b.mode].lamp; o.stutter = b.link < .5; o.hood = b.hood > T.clock; if (b.bound || !u.on) { o.act = 'off'; o.aim = 0; return true; }
    if (b.down > T.clock) { o.act = 'fallen'; o.prone = 1; return true; } o.prone = 0; if (b.mode === 'yours') return yours(u, dt);
    const dock = b.st === 'dock' || b.st === 'rack'; if (dock) { const n = T.nodes.get(b.home); u.docked = n; if (u.bay === undefined) { let i = 0; const used = new Set(api.bodies.filter(v => v !== u && v.bay !== undefined && v.tele.home === b.home).map(v => v.bay)); while (used.has(i)) i++; u.bay = i; } if (!K.fly) { o.act = 'dock'; u.sees = false; return true; } } else { u.docked = null; u.bay = undefined; }
    if (K.fly) { hover(u, w, dt, dock); return true; }
    if (u.offT > now()) { reel(u, dt); return true; }          // PLAYTEST
    const seen = u.sees && now() - u.seen.t < .6, gun = T.canFire(u); let v = w.v, dx = w.x - u.x, dz = w.z - u.z, d = Math.hypot(dx, dz); u.scan = b.mode === 'loop' || b.mode === 'ridden' ? fix(u.scan || 0, clamp(w.head || 0, -2.6, 2.6), Math.min(1, dt * (b.mode === 'loop' ? 9 : 3.5))) : 0; o.scan = u.scan;
    if (seen && b.mode === 'ridden' && W.alert >= 2 && !b.hand && !K.post && !(gun && !K.hands)) { const e = Math.hypot(u.seen.x - u.x, u.seen.z - u.z) || 1, q = K.hands ? .55 : 2.1; dx = (u.seen.x - u.x) / e * Math.max(0, e - q); dz = (u.seen.z - u.z) / e * Math.max(0, e - q); d = Math.max(0, e - q); w.x = u.x + dx; w.z = u.z + dz; w.v = v = d > .1 ? e < 5 ? Math.max(2, K.run * .6) : K.run : 0; }      // he has you on his own screen
    if (b.hand && !w.v && b.mode === 'loop') o.act = 'wave'; if (b.mode === 'lost' && !w.v) o.act = 'off';
    if (w.hold) { u.path = null; u.goal = null; const m = Math.min(3, d / Math.max(dt, .004)) / (d || 1); o.moveX = dx * m; o.moveZ = dz * m; face(u, w.yaw, dt * (w.v ? 2 : 1), b); return true; }   // the same foot on the same stone, every lap
    if (v > 0 && d > (seen ? .1 : .35)) {
      const wood = world.trees ? 1 - clamp((world.open?.(u.x, u.z) ?? 1)) : 0, top = wood > .5 ? lerp(K.run, K.woods, .8) : K.run; v = Math.min(v * lerp(1, .8, wood), top); if (seen && gun && !K.hands) v = 0;
      const S = level(u, w, b); if (!S && !u.deck && !u.lift && (b.mode === 'lost' || d < 3 && b.mode !== 'loop')) { u.path = null; u.goal = null; const q = b.mode === 'lost' ? .8 : 1; o.moveX = dx / d * Math.min(v, d * 3) * q; o.moveZ = dz / d * Math.min(v, d * 3) * q; }      // straight on, over its own footprints
      else { const g = u.goal, far = g ? Math.hypot(g.x - w.x, g.z - w.z) : 1e9; if ((far > Math.max(1.2, d * .16) || (g?.deck || null) !== S) && (now() - (u.askT ?? -9) > .8 || !g)) { u.askT = now(); u.goal = S && B.storeys.place(S, w.x, w.z) || { x: w.x, z: w.z }; u.arrived = false; u.liftN = 0; if (d < 16 && !S && !u.deck && !u.lift && nav.free(u.x, u.z, w.x, w.z, u.K.walker)) { u.path = [u.goal]; u.pathAt = 0; u.pathOk = true; u.way = null; u.wantPath = false; } else u.wantPath = true; } u.speedTo = v; B.squad.walk(u, dt, null, false, false); }
      const m = Math.hypot(o.moveX, o.moveZ); if (seen && (gun || b.mode === 'warden')) face(u, Math.atan2(-(u.seen.x - u.x), -(u.seen.z - u.z)), dt, b); else if (b.mode === 'lost') face(u, Math.atan2(o.moveX, o.moveZ), dt * .6, b); else if (m > .15) face(u, Math.atan2(-o.moveX, -o.moveZ), dt * 1.6, b);
    } else { u.goal = u.path = null; if (b.mode !== 'lost') face(u, seen ? Math.atan2(-(u.seen.x - u.x), -(u.seen.z - u.z)) : w.yaw ?? u.yaw, dt * 1.3, b); }
    o.yaw = u.yaw; const mv = Math.hypot(o.moveX, o.moveZ); o.aim = clamp(o.aim + (gun && seen ? dt * 4 : -dt * 3)); if (b.mode === 'ridden' && !seen && mv < .2 && b.look) o.act = 'peek';
    if (gun && seen) { if (!u.warned || now() - u.warned > 40) { u.warned = now(); u.react = T.warn(u); const p = b.op; if (p) speak({ op: p, who: p.name, key: 'warn', text: PEOPLE[p.id]?.slow > 2 ? 'Stand still. Please. I do not want to do this.' : talk.pick(['Last time I ask, bud.', 'Hands. Let me see hands.', 'Do not run. I am in a chair, I do not get tired.']), unit: u }); B.emit('aiming', { unit: u, secs: u.react }); } B.squad.shoot(u, dt, false, mv, true); }
    grab(u, b); return true;
  }
  // You are in the loft: what has legs like yours, or four, takes the stairs after you, when somebody is in it who knows that you are up there.
  const level = (u, w, b) => { const H = B.W.high; if (!H || !B.storeys || b.mode !== 'ridden' && b.mode !== 'warden' || u.kind !== 'humanoid' && u.kind !== 'dog' || W.alert < 2 || now() - H.t > 45 || Math.hypot(w.x - H.x, w.z - H.z) > 12) return null; return B.storeys.over(w.x, w.z).includes(H.S) ? H.S : null; };
  // A hand on your sleeve. Only a person may do that, unless you killed one of them. PLAYTEST (NOTICE 14:55): who loses his grip is off balance for 2.5 s and does not try again for 12; the others near him wait 5.
  const holds = u => { const q = B.player?.seized; return !!q && (q.u === u || q.v === u); };
  function grab(u, b) {
    const P = B.player; if (!b.K.hands || !P) return; if (holds(u)) { u.out.act = 'grab'; return; } if (!u.sees || W.alert < 2 || !T.canTouch(u) || P.vehicle || b.down > T.clock || now() < (u.grabT || 0) || now() < (u.offT || 0)) return;
    const s = u.seen; if (now() - s.t > .4 || Math.hypot(s.x - u.x, s.z - u.z) > 1.35) return; u.grabT = now() + 4; u.out.act = 'grab'; B.emit('seize', { unit: u, who: b.op?.name, secs: 3 });
  }
  function loose(u) { const t = now(); u.offT = t + 2.5; u.grabT = t + 12; u.shake = 1; for (const v of api.bodies) if (v !== u && v.alive && v.tele.K.hands && dist(v, u) < 4 && !holds(v)) v.grabT = Math.max(v.grabT || 0, t + 5); }
  const letGo = u => { if (u?.tele && holds(u)) world.ctx?.player?.letGo?.(u, 'hurt'); };
  api.grip = { loose: e => { if (!e.on && e.unit?.tele && e.unit.alive && e.why !== 'gone') loose(e.unit); }, hurt: e => letGo(e.unit) };          // brain.js listens
  // thrown off balance: two steps back, then it stands while its rider finds the picture again
  function reel(u, dt) { const o = u.out, P = B.player?.pos, k = u.offT - now() - 1.5; o.act = null; o.aim = 0; o.stutter = true; if (P && k > 0) { const dx = u.x - P.x, dz = u.z - P.z, l = Math.hypot(dx, dz) || 1; o.moveX = dx / l * 1.5; o.moveZ = dz / l * 1.5; } u.path = u.goal = null; }

  // Flying bodies: where to, how high, how fast. drones.js flies them there, round the trees.
  function hover(u, w, dt, dock) {
    const b = u.tele, o = u.out, K = b.K, g = world.height(u.x, u.z), t = T.view?.T; o.mode = 'fly'; o.land = false; let v = w.v, gx = w.x, gz = w.z, top = K.fly;
    if (dock || b.st === 'parked' || b.st === 'sat' || b.st === 'broken' || b.via === 'fibre' && b.line?.ok === false) {          // a cut thread has no radio to go home by: it sits down where it is
      o.land = true; o.toX = u.x; o.toZ = u.z; o.moveX = o.moveZ = 0; o.y = g; if (dock) { const q = spotAt(u.docked, u.bay || 0); o.toX = q.x; o.toZ = q.z; } return; }
    // Cut off for the fifth time it no longer goes home: it flies on to where you were last, looks for twelve seconds and sits down.
    if (u.auto) { if (b.mode !== 'lost') { if (now() > u.auto) u.auto = 0; } else if (now() < u.auto && u.autoAt) { gx = u.autoAt.x; gz = u.autoAt.z; v = K.run * .7; top = Math.hypot(gx - u.x, gz - u.z) < 14 ? 9 : 15; } else { o.land = true; o.toX = u.x; o.toZ = u.z; o.moveX = o.moveZ = 0; o.y = g; return; } }
    if (b.st === 'walk to dock') { const d = Math.hypot(gx - u.x, gz - u.z); if (d < 5) { top = 2.2; } else top = 18; v = Math.min(v || K.walk, Math.max(1, d * .6)); } else if ((b.mode === 'ridden' || b.mode === 'warden') && W.alert >= 2 && t) { // nothing seen from above for a while: down between the trunks
      const d = Math.hypot(t.x - u.x, t.z - u.z); if (u.sees) u.lowT = 0; else if (d < 22) u.lowT = (u.lowT || 0) + dt; if (u.lowT > 4) { top = 3.4; o.mode = 'under'; v = Math.min(v || 3, 4.5); const a = now() * .35 + u.num; gx = t.x + Math.cos(a) * 9; gz = t.z + Math.sin(a) * 9; } else if (d > 60) top = 24; else top = u.sees ? 10 : 13; if (!v) { const a = now() * .5 + (u.tele.op ? 1 : 0); gx = t.x + Math.cos(a) * 12; gz = t.z + Math.sin(a) * 12; v = 6; } if (u.lowT > 24) u.lowT = 0;
      if (b.via === 'fibre' && !(u.lowT > 4)) { const w_ = 1 - clamp(world.open?.(u.x, u.z) ?? 1); if (w_ > .4) { o.mode = 'under'; top = 3.4; v = Math.min(v || 5, K.woods || 6); } }                       // a thread goes between the trunks, not over them
    } else if (b.mode === 'lost' && !(u.auto > now())) top = T.clock - b.lostAt < 3 ? Math.max(2, u.y - g) : 15; else if (b.look) top = 6;
    // Over your head it would be blind and an easy shot: it goes round you.
    if (W.alert >= 2 && t && b.mode !== 'lost' && o.mode === 'fly' && Math.hypot(t.x - gx, t.z - gz) < 9) { const r = u.sees ? 9 : 13, a = Math.atan2(u.z - t.z, u.x - t.x) + (u.num & 1 ? .5 : -.5); if (Math.hypot(u.x - t.x, u.z - t.z) < r + 8) { gx = t.x + Math.cos(a) * r; gz = t.z + Math.sin(a) * r; v = Math.max(3.2, Math.min(v || 3.2, 5)); } }
    const dx = gx - u.x, dz = gz - u.z, d = Math.hypot(dx, dz) || 1, s = Math.min(v || (w.hold ? 9 : 0), w.hold ? d / Math.max(dt, .01) : d * .8, K.run); o.moveX = dx / d * s; o.moveZ = dz / d * s; o.toX = gx; o.toZ = gz; o.y = g + top; const yaw = u.sees ? Math.atan2(-(u.seen.x - u.x), -(u.seen.z - u.z)) : b.hand ? w.yaw : s > .5 ? Math.atan2(-dx, -dz) : u.yaw; face(u, yaw, dt * 2, b); o.yaw = u.yaw; u.scan = clamp(w.head || 0, -.6, .6);
  }

  // ---------------------------------------------------------------- your side of the glass
  const stick = { x: 0, z: 0, yaw: null, pitch: 0, run: false, act: null, fire: false, up: 0 };
  function yours(u, dt) { const o = u.out, K = u.tele.K, l = Math.hypot(stick.x, stick.z), v = (stick.run ? K.run * .8 : K.walk * 1.25) * Math.min(1, l) * (T.lag(u) > 400 ? .6 : 1); if (stick.yaw !== null) face(u, stick.yaw, dt, u.tele); if (l > .05) { const c = Math.cos(u.yaw), s = Math.sin(u.yaw), f = -stick.z / Math.max(1, l), r = stick.x / Math.max(1, l); o.moveX = (-s * f + c * r) * v; o.moveZ = (-c * f - s * r) * v; } o.yaw = u.yaw; o.act = stick.act; o.pitch = stick.pitch; if (K.fly) { u.high = clamp((u.high ?? 6) + stick.up * dt * 4, .5, 40); o.y = world.height(u.x, u.z) + u.high; o.toX = u.x + o.moveX; o.toZ = u.z + o.moveZ; } if (stick.run) T.odd(15 * dt / 3); return true; }

  Object.defineProperty(api, 'you', { get: () => T?.you, enumerable: true, configurable: true });          // assign() would copy its value once and for all
  Object.assign(api, {
    deploy, move, sitter, crewOf, stick, spotAt, BODY, MODE,
    notice: (u, q) => T.notice(u, q), canFire: u => T.canFire(u), canTouch: u => T.canTouch(u), tells: u => T.tells(u),
    flag(u, x, z, r, sure) { T.flag(u, x, z, r, sure, 'shape'); },
    saw(u) { const s = u.seen; T.saw(u, s.x, s.z, 3); }, warn: u => T.warn(u),
    // It heard something. from: where a thrown thing came from; WARDEN's own eyes follow the arc back.
    heard(u, n) { return T.act(u, 'noise', { x: n.x, z: n.z, kind: n.kind === 'foot' ? 'step' : n.kind, from: n.from }); },
    canSmell: u => u.alive && u.on && !['dock', 'rack', 'broken', 'sat'].includes(u.tele.st) && u.tele.mode !== 'lost' && u.tele.mode !== 'yours' && !(u.tele.hood > T.clock),
    act: (u, what, q) => T ? T.act(u, what, q) : 'nothing',
    chair(id, what) { const p = typeof id === 'string' ? T?.ops.find(q => q.id === id || q.name === id) : id?.op || id; if (!p) return 'nothing'; const r = T.chair(p, what), u = crewOf(p); if (r === 'sees you' && u) { B.senses.know(u, B.player?.x ?? u.x, B.player?.z ?? u.z, 2); talk.mutter(u, 'What the... HEY!', 'chair', 40); B.raise(1); } return r; },
    ride(u, q) { if (!T) return false; const r = T.ride(u, q); if (r && u) B.mem.rode = (B.mem.rode || 0) + 1; Object.assign(stick, { x: 0, z: 0, yaw: u ? u.yaw : null, pitch: 0, run: false, act: null, fire: false, up: 0 }); return r; }, odd: n => T?.odd(n), fake: n => T?.fake(n), swap: s => T?.swap(s),
    drop(u) { if (u.op) { const p = u.op; if (p.state !== 'dead' && p.state !== 'home') T.chair(p, u.asleep || u.tied ? 'sleep' : 'kill'); u.seated = false; } else if (u.tele) T.drop(u); },
    // Jam gun, jam box: a hole in the radio around one body. A thread does not care. They learn: after two they change channels, so it takes longer.
    jam(u, secs) { if (!u.tele || u.tele.via === 'fibre') return; const k = 'jam' + u.id; if (u.jamT === undefined || u.jamT < now() - 3) { jams++; u.jamHop = jams > 4 ? 6 : jams > 2 ? 3 : 0; if (jams === 3) talk.adapt('hop', 'Somebody jams us. Machines change channel now. It will not hold them long.'); } u.jamT = now() + secs; u.jamHop -= secs; if (u.jamHop <= 0) { T.jam(k, u.x, u.z, 8); u.tele.jammedT = now() + Math.max(1.2, secs);
      if (jams > 4 && u.tele.K.fly && !(u.auto > now() - 30)) { u.auto = now() + 12; const t = T.view?.T || W.target; u.autoAt = t ? { x: t.x, z: t.z } : null; if (!T.threads) { T.threads = true; talk.adapt('thread', 'Radio is no good up there. The small ones think for themselves now, and Micah flies on a thread.'); } } } },
    set(id, on) { if (!T) return; if (id === 'mast' || id === 'core') T.set(id, { alive: on }); else T.set(id, { on }); },
    cut(u) { if (u.tele?.line) { u.tele.line.ok = false; talk.say('WARDEN', 'Thread is cut. That one is on its own.', 'thread', 20); B.emit('threadCut', { unit: u }); } },
    // Services of the farm, as the mission runs them. Without a mission the generator starts by itself after 10 s.
    poll() { const L = world.layers?.(); if (!L) return; const s = { line: L.power?.line !== false, gen: L.power?.gen === 'running', outside: L.fibre?.on !== false, mast: W.relay && L.mast?.on !== false, core: L.server?.on !== false }; for (const k in s) if (polled[k] !== s[k]) { polled[k] = s[k]; api.set(k, s[k]); } },
    update(dt) {
      if (!T) return; T.update(dt); planT -= dt; if (planT > 0) return; planT += .5; api.poll(); if (!world.layers?.() && T.nodes.get('mast').alive !== W.relay) api.set('mast', W.relay);
      let t = null; const age = now() - Math.max(W.contactAt, W.clueAt); if (W.alert >= 1 && W.relay && age < 90) t = { x: W.target.x, z: W.target.z, r: W.target.r, t: T.clock - age }; else if (!W.relay) for (const p of T.ops) if (p.mem && (!t || p.mem.t > t.t)) t = p.mem;
      let s = null; for (const u of units) if (u.sees && u.alive && (W.relay ? B.net(u) : u.tele) && (!s || u.seen.t > s.t)) s = u.seen; if (s && W.alert >= 1) t = { x: s.x, z: s.z, r: 1.5, t: T.clock - (now() - s.t) };        // somebody has him in sight: that place, not the map's square
      const long = !!t && B.mem.sniper && W.relay && now() - (B.mem.longT ?? -99) < 150 && now() - (B.mem.long0 ?? 0) > 14 - 10 * B.difficulty && Math.hypot(t.x - home.x, t.z - home.z) > 140; T.assign({ T: t, alert: W.alert, long }); hire(false);
      // A rifle far out: nobody walks into that, so the ones who do not bleed go. It says so once.
      if (long && now() - (sentT ?? -99) > 60) { const L = units.filter(u => u.alive && u.tele?.mode === 'warden' && !u.tele.K.post && Math.hypot(u.x - t.x, u.z - t.z) > 60); if (L.length && talk.say('WARDEN', `${talk.list(L)}, go out to him. ${(s => s[0].toUpperCase() + s.slice(1))(talk.place(t.x, t.z).at)}.`, 'sendout', 60)) sentT = now(); }
      for (const u of api.bodies) { const b = u.tele; if (!u.alive) continue; if (b.jammedT && now() > b.jammedT) { b.jammedT = 0; T.jam('jam' + u.id, 0, 0, 0); } if (b.bound && u.on) { u.on = false; u.why = 'held'; } else if (!u.on && b.bound === false && u.why === 'held') { u.on = true; u.why = null; } else if (u.on === false && b.bound && u.fixedBy) { u.fixedBy = null; } }
      for (const u of api.crew) { const p = u.op; if (u.tied && !['tied', 'dead', 'home'].includes(p.state)) T.chair(p, 'tie'); else if (u.surrendered && !u.tied && p.state !== 'yard') { T.scare(p, 200); p.t = 60; stand(u, 0); } else if (p.state === 'tied' && u.alive && !u.tied && !u.asleep && !u.out_) { p.state = 'yard'; p.t = 20; } }
    },
    // A man brought it back: button, pack, a kick.
    repaired(u) { if (u.tele) { T.release(u, true); u.on = true; u.why = null; talk.say('WARDEN', `${u.name} is up again.`, 'up' + u.id, 8); } },
    // Round shapes for whoever walks: the bodies are real.
    solids(x, z, r, out) { for (const u of units) if (u.alive && u.K.machine && u.K.ground && Math.hypot(u.x - x, u.z - z) < r + u.K.r) out.push({ x: u.x, z: u.z, r: u.K.r, y: u.y, top: u.y + (u.kind === 'dog' ? .75 : u.kind === 'mule' ? 1.2 : 1.8), unit: u }); return out; },
    save: () => T ? { T: T.save(), jams, crew: api.crew.map(u => ({ id: u.op.id, seated: u.seated, home: u.goneHome })) } : null,
    load(s) { if (!s || !T) return; T.load(s.T); jams = s.jams; for (const u of api.crew) { const p = T.ops.find(q => q.id === u.op.id), c = s.crew.find(q => q.id === u.op.id); if (p) { u.op = p; p.unit = u; p.x = u.chair.x; p.z = u.chair.z; } u.seated = !!c?.seated && u.alive; u.goneHome = !!c?.home; } },
  });
  return api;
}
