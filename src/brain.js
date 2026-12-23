// WARDEN: one mind with many eyes. Pure logic with an injected world, so it also runs in node tests.
//
// The rule that keeps it fair: only the senses (brain/sense.js) ever receive the player's true state. Everything else (jobs,
// aim, search, radio) reads what was reported: a shared probability map ("belief") and each man's own memory.
//   brain/kinds.js  what each body can do      brain/sense.js  eyes, ears, noses, heat, signs, why you were noticed
//   brain/belief.js where might he be          brain/plan.js   WARDEN's plans, one job for each body
//   brain/squad.js  walking, hiding, shooting  brain/nerve.js  fear, wounds, surrender      brain/talk.js  words and place names
import { SHIFT } from './teleop.js'; import { createStoreys } from './brain/storeys.js'; import { createNav } from './nav.js';
import { KIND, MEN, PLAIN, Unit } from './brain/kinds.js';
import { makeWorld, complete } from './brain/world.js';
import { createBelief } from './brain/belief.js';
import { createTalk } from './brain/talk.js';
import { createSenses } from './brain/sense.js';
import { createNerve } from './brain/nerve.js';
import { createPlanner } from './brain/plan.js';
import { createSquad } from './brain/squad.js'; import { createAim } from './brain/aim.js';
import { createDuty } from './brain/duty.js'; import { createArrest } from './brain/arrest.js';
import { createMachines } from './brain/machines.js'; import { createChat } from './brain/chat.js'; import { createHound } from './brain/hound.js'; import { createCars } from './brain/cars.js'; import { createDoubt } from './brain/doubt.js'; import { createGuise } from './brain/guise.js'; import { createBuild } from './brain/build.js';
import { clamp, dist, lerp, rng, hash, TAU } from './brain/util.js';
export { KIND, MEN, makeWorld };

const MEM = () => ({ lures: 0, lureOff: false, flares: 0, flareOff: false, spots: [], loops: 0, loopKnown: false, kills: 0, vehicle: null, sniper: false, reinforced: 0, shots: 0, checkIn: 1 });

// opts: {events, plan (from site-plan), difficulty 0..1, senseRand, fx (dossier)}
export function createBrain(world, opts = {}) {
  const { events, plan: site } = opts, rand = world.rand || Math.random, home = site ? { x: site.x, z: site.z } : opts.home || { x: 0, z: 0 }; complete(world, site);
  const units = [], timers = [], W = { relay: true, alert: 0, phase: 'calm', target: { x: home.x, z: home.z, r: 300, y: 0 }, contactAt: -99, clueAt: -99, sightings: 0, plan: null, said: '', truce: false };
  // B: what the modules share.
  const B = {
    world, site, home, units, W, mem: MEM(), rand, eyes: opts.senseRand || rand, clock: 0, work: 0, looks: 0, limit: 420, difficulty: opts.difficulty ?? .5, skill: opts.skill, fx: opts.fx || {}, whys: [], tele: null, player: null,
    emit: (n, d) => events?.emit(n, d), later: (s, f) => timers.push({ t: B.clock + s, f }), byName: n => units.find(u => u.name === n), net: u => W.relay && !(u.jammed > 0) && !u.lost && !(u.tele && (u.tele.mode === 'lost' || u.tele.mode === 'mine' || u.tele.bound)),
    raise(n) { if (n > W.alert) { const was = W.alert; W.alert = n; B.emit('alert', { level: n, was }); } }, leader: () => world.ctx?.player?.pos,
  };
  const belief = B.belief = createBelief(world), nav = B.nav = createNav(world), mem = B.mem; B.storeys = world.storeys ||= createStoreys(world); if (!world.boards) { const see = world.sight; world.boards = true; world.sight = (...q) => world.storeys.shut(...q) ? 1 : see.apply(world, q); } B.talk = createTalk(B); B.senses = createSenses(B); B.aim = createAim(B); B.nerve = createNerve(B); B.plan = createPlanner(B); const squad = B.squad = createSquad(B), machines = B.machines = createMachines(B), duty = B.duty = createDuty(B), arrest = B.arrest = createArrest(B), S = B.senses, plan = B.plan, nerve = B.nerve, talk = B.talk; const chat = B.chat = createChat(B), hound = B.hound = createHound(B), cars = B.cars = createCars(B), doubt = B.doubt = createDoubt(B), guise = B.guise = createGuise(B); B.build = createBuild(B);          /* BODY: what they work out about your body */
  let uid = 0, spreadT = 0, nerveAt = 0, brainOff = false, figT = 1;
  const find = u => typeof u === 'string' ? units.find(q => q.id === u || q.name === u) : u, runTimers = () => { for (let i = timers.length - 1; i >= 0; i--) if (timers[i].t <= B.clock) { const f = timers[i].f; timers.splice(i, 1); f(); } };

  const brain = B.brain = {
    units, belief, nav, mem, state: W, W, B, home, meter: S.meter, whys: B.whys, signs: S.signs, places: talk, get why() { return B.lastWhy; }, get world() { return world; }, get hound() { return B.hound; }, get chat() { return B.chat; }, get clock() { return B.clock; }, get work() { return B.work; }, cover: B.cover,
    get relay() { return W.relay; }, get phase() { return W.phase; }, get alert() { return W.alert; }, get plan() { return W.plan; },
    get difficulty() { return B.difficulty; }, set difficulty(v) { B.difficulty = clamp(v); }, setDifficulty(v) { B.difficulty = clamp(v); }, get bird() { return units.find(u => u.kind === 'uav'); },

    addUnit(o) {
      const K = KIND[o.kind] || KIND.guard, n = units.filter(u => u.K.person).length, me = MEN.find(m => m.call === o.name) || MEN[n % MEN.length], u = new Unit({
        id: o.id || o.kind + ++uid, name: o.name || o.id || o.kind, who: K.person ? o.who || (MEN.some(m => m.call === o.name) ? me.who : ['Kane', 'Doyle', 'Marsh', 'Tully', 'Roy', 'Burke', 'Stark', 'Gage'][n % 8]) : '', tell: K.person ? me.tell : '', nerve: o.nerve ?? (K.person ? clamp(me.nerve + (rand() - .5) * .16, .1, .95) : 1), kind: o.kind || 'guard', K, x: o.x, z: o.z, y: o.y ?? (K.fly ? world.height(o.x, o.z) : world.ground?.(o.x, o.z) ?? world.height(o.x, o.z)) + (K.fly || 0), yaw: o.yaw || 0, hp: o.hp || K.hp, maxHp: o.hp || K.hp, alive: true, on: o.on ?? true, style: o.style || PLAIN,
        route: o.route || null, routeAt: o.routeAt || 0, post: o.post || null, pair: o.pair || null, inside: !!o.inside, helmet: !!o.helmet, tubes: !!o.tubes, wait: 0, group: o.group || '', fear: 0, scent: 0, itch: 0, itchT: -99, lamp: 0, jammed: 0, noWay: 0, wpTry: 0, wait_: 0, sight: o.sight,
        aware: 0, sees: false, seesT: 0, seen: { x: 0, y: 0, z: 0, vx: 0, vz: 0, t: -99, face: undefined, veh: 0, truce: false, aimAt: false, gunUp: false }, know: { x: 0, z: 0, r: 999, t: -99 }, lookAt: null, lookT: 0,
        job: null, jobT: 0, path: null, pathAt: 0, goal: null, stuck: 0, stuckN: 0, fromX: o.x, fromZ: o.z, lastX: o.x, lastZ: o.z, moveT: 0, senseT: rand() * .2, blind: 0, loop: 0, hacked: 0, suppressed: 0, hurtT: -99, deadT: -99,
        mag: 30, magSize: o.kind === 'sentry' ? 100 : 30, reloadT: 0, burst: 0, shotT: 0, onTarget: 0, react: 0, warm: 0, sweep: rand() * TAU, speedNow: 0, peek: 0, hold: null, orbit: rand() * TAU, baseYaw: o.yaw || 0, sweepR: o.sweep || .7,
        out: { moveX: 0, moveZ: 0, yaw: o.yaw || 0, pitch: 0, crouch: 0, prone: 0, aim: 0, aimPoint: { x: 0, y: 0, z: 0 }, fire: false, reload: false, say: null, alert: 0, y: 0, act: null, lean: 0, lamp: 0, scan: undefined, actK: undefined, mode: undefined, lampColor: undefined, stutter: undefined, hood: undefined, land: undefined, toX: undefined, toZ: undefined, stairs: undefined } });
      u.mag = u.magSize; B.aim.attach(u); if (K.ground) for (let i = 0; i < 8 && world.blocked(u.x, u.z, K.r); i++) { const a = i * 2.4, r = .6 + i * .5; if (!world.blocked(o.x + Math.cos(a) * r, o.z + Math.sin(a) * r, K.r)) { u.x = o.x + Math.cos(a) * r; u.z = o.z + Math.sin(a) * r; } }
      Object.defineProperty(u, 'person_', { value: null, writable: true, enumerable: false }); units.push(u); return u;
    },
    // Put the standard garrison on the plan: 9 guards, an officer, cameras; the drones are added by drones.js. fx: what the dossier changed.
    garrison(fx) {
      if (!site) return units; if (fx) B.fx = fx;
      // the yard is looked at while the doors of your van are still shut, the rest little by little
      nav.warm(home.x, home.z, 150); for (let n = nav.wish - 46; nav.wish > n && nav.wish;) nav.update(5000); belief.learn(home.x, home.z, 1600);
      const X = B.fx, r = id => site.routes.find(q => q.id === id), s = id => site.posts.find(q => q.id === id);
      const G = (name, kind, route, at) => { const p = r(route).pts[at]; return brain.addUnit({ name, kind, x: p.x, z: p.z, yaw: p.yaw || 0, route: r(route).pts, routeAt: at }); }, H = (name, kind, post) => { const p = s(post); return brain.addUnit({ name, kind, x: p.x, z: p.z, yaw: p.yaw, post: p, inside: p.inside }); }, pair = (a, b) => { a.pair = b; b.pair = a; b.trail = true; b.route = a.route; b.x = a.x + 2; b.z = a.z + 1.5; };
      const a = G('Two-One', 'guard', 'road', 0), b = brain.addUnit({ name: 'Two-Two', kind: 'guard', x: a.x + 2, z: a.z + 1.5, route: r('road').pts, routeAt: 0 }); a.pair = b; b.pair = a; b.trail = true;
      const c = G('Two-Three', 'guard', 'yard', 2), d = G('Two-Four', 'guard', 'south', 1), e = G('Two-Five', 'guard', 'house', 1), f = G('Two-Six', 'guard', 'wire', 3);
      const g = H('Gate', 'guard', 'gate'), h = H('Three-One', 'guard', 'server'), k = H('Three-Two', 'guard', 'west'), o = H('Actual', 'officer', 'officer');
      for (const q of site.cameras) brain.addUnit({ id: q.id, name: q.id, kind: 'camera', x: q.x, z: q.z, y: q.y, yaw: q.yaw, sweep: q.sweep });
      // the dossier: habits of yours that they have an answer to
      if (X.pairs) { if (X.pairs === 'always') { pair(c, d); pair(e, f); } else B.pairsAtNight = [[c, d], [e, f]]; } if (X.helmets) for (const u of [a, c, g, h].slice(0, X.helmets)) { u.helmet = true; u.maxHp = u.hp = 125; } if (X.tubes) for (const u of [b, d, f, k].slice(0, X.tubes)) u.tubes = true; if (X.lamps) for (const u of [a, b, e, f].slice(0, X.lamps)) u.bright = true; if (X.checkin) mem.checkIn = 2.2;
      const O = site.objectives || {}; if (X.genGuard && O.generator) { const p = { x: O.generator.x + 2.4, z: O.generator.z + 1.5, yaw: 0 }; d.route = null; d.post = p; d.x = p.x; d.z = p.z; d.placed = true; } if (X.officerGate) { const p = s('gate'); o.post = { x: p.x + 2, z: p.z + 1, yaw: p.yaw }; o.inside = false; o.x = o.post.x; o.z = o.post.z; }
      if (X.spotters) for (const [i, p] of [[0, { x: 134, z: 352 }], [1, { x: 137, z: 353.5 }]]) if (units.filter(u => u.K.person).length < 14) { const u = brain.addUnit({ name: i ? 'Eyes-Two' : 'Eyes-One', kind: 'guard', x: p.x, z: p.z, yaw: Math.atan2(-(home.x - p.x), -(home.z - p.z)), post: { ...p, yaw: Math.atan2(-(home.x - p.x), -(home.z - p.z)) }, sight: 1.7 }); u.spotter = true; }
      // a man at the mast who does not leave it; the picture boxes on the trees
      if (X.repeaterGuard && O.relay) { const p = { x: O.relay.x + 2.6, z: O.relay.z + 1.2, yaw: 0 }; k.post = p; k.x = p.x; k.z = p.z; k.placed = true; }
      const cams = world.trailcams?.() || [], spare = cams.filter(q => !q.always); for (const q of cams.filter(q => q.always).concat(spare.map(q => [rand(), q]).sort((p, q) => p[0] - q[0]).slice(0, 5).map(e => e[1])).slice(0, 9)) brain.addUnit({ id: 'trail:' + (q.id ?? Math.round(q.x) + ',' + Math.round(q.z)), name: 'Trail camera', kind: 'trailcam', x: q.x, z: q.z, y: q.y, yaw: q.yaw ?? 0, sweep: 0 });
      return units;
    },
    dossier(fx) { B.fx = fx || {}; },
    shifts: SHIFT.map(q => q[0]),          // hours at which the people in the chairs change

    // {x,y,z, kind:'shot'|'crack'|'foot'|'engine'|'glass'|'lure'|'impact'|'explosion'|'body'|.., loud: metres it carries, by, friendly: made by WARDEN's own people, civ, floor}
    noise(n) { if (!n || n.friendly || n.by?.K && !n.by.hacked || n.by && units.includes(n.by)) return 0; if ((n.kind === 'shot' || n.kind === 'explosion') && !n.civ) B.tele?.draw?.(n.kind); const m = n.loud === undefined ? { ...n, loud: n.r || 20 } : n; hound.hear(m); return S.hear(m); },
    // A radio bearing from signal.js: {x,z,angle,sigma,id}
    bearing(b) { S.rf(b); },
    // A hot spot that is not a person (a road flare), or one that looks like one ({shape:'person', life: 1800}). WARDEN learns.
    flare(x, z, o) { S.flare(x, z, o); },
    // Something out of place: see sense.js. brain.sign({kind:'door', x, z, door: id}); brain.clearSign(sign)
    sign: o => S.sign(o), clearSign: s => S.clearSign(s),
    // One of ours is hit. dir: the way the bullet travelled {x,z}; by: 'you'.
    hit(u, { damage = 40, dir, part, blast, by, quiet, what, thing, bit } = {}) {
      u = find(u); if (!u?.alive) return; if (by?.isActor) by = by.ref; const own = by && typeof by === 'object' && by.K && !(by.hacked > 0) ? by : null; if (own || what) dir = null;          /* WORLD: what: a log, a door, a fire. It tells nobody where you are */ else arrest.hurt(u); u.hp -= damage; if (!what) B.aim.kick(u, clamp(damage / 40, .3, 1));          /* ENEMIES: a hit throws his aim off */ u.hurtT = u.shotAtT = B.clock; u.suppressed = Math.min(1, u.suppressed + .6); nerve.add(u, .16 + damage * .0015); if (u.asleep && u.hp > 0) nerve.wake(u);
      if (dir) { const a = Math.atan2(-dir.x, dir.z), fx = u.x + Math.sin(a) * 60, fz = u.z - Math.cos(a) * 60; S.know(u, fx, fz, 45); /* ARSENAL: one blast hits many at once with its splinters; the map of where you may be is worked out anew once for all of them, not once for each (15 ms apiece) */ const one = !(blast || bit) || B.clock - (W.blastRay ?? -9) > .4; if ((blast || bit) && one) W.blastRay = B.clock; if (one && B.net(u) && !u.out_) { belief.ray(u.x, u.z, a, .16, 0, 0, .85); W.clueAt = B.clock; B.raise(2); u.lookAt = { x: fx, z: fz }; u.lookT = 6; if (dist(u, home) > 0 && W.alert >= 2) W.contactAt = Math.max(W.contactAt, B.clock - 5); } }
      // One of our own rounds says nothing about you. It costs whoever fired it a second, and a word on the radio.
      if (own && !what) { doubt.burned(u, own); if (own.foe !== u) { own.burst = 0; own.shotT = Math.max(own.shotT || 0, 1.4); } if (u.hp > 0) { if (u.K.person) talk.say(u.name, ['Watch your fire! That is me!', `${own.name}! You are shooting at me!`, 'Friendly! Friendly, damn it!'][Math.floor(rand() * 3)], 'own' + u.id, 20); else if (W.relay) talk.say('WARDEN', `Check your fire, ${own.name}. That was ${u.name}.`, 'own', 45); return; } }
      if (u.hp <= 0) {                                                     // not every wound kills at once: some lie there and call
        const spare = u.K.person && !u.out_ && !blast && part !== 'head' && u.hp > -45 && (part === 'limb' || rand() < .38) && units.filter(v => v.out_ === 'down').length < 3; if (spare) { u.hp = Math.max(6, u.maxHp * .1); nerve.down(u, dir); } else brain.kill(u, dir, { by }); if (what) doubt.fell(u, { what, by, thing, hard: true }); return;
      }
      if (what) { if (part === 'head' && u.K.person && damage > 38 && !u.out_) { doubt.fell(u, { what, by, thing, hard: true }); brain.takedown(u, 'sleep'); } else doubt.fell(u, { what, by, thing, hard: damage > 24 }); return; }          /* WORLD: a heavy knock on the head puts him out, it does not kill him */
      if (u.K.person && !u.out_) talk.say(u.name, `I'm hit! ${dir ? 'Fire from the ' + sideOf(Math.atan2(-dir.x, dir.z)) + '!' : ''}`, 'hit' + u.id, 9); if (by === 'you' || by?.isPlayer) B.tele?.draw?.('shot'); if (u.K.machine && u.K.ground && B.net(u)) talk.say('WARDEN', `${u.name[0].toUpperCase() + u.name.slice(1)} is taking fire ${talk.place(u.x, u.z).at}.`, 'mhit' + u.id, 15);
    },
    kill(u, dir, o = {}) {
      u = find(u); if (!u || !u.alive) return; u.alive = false; u.hp = 0; u.out.fire = false; u.out.moveX = u.out.moveZ = 0; u.out.act = null; u.deadT = B.clock; u.vitals = false; u.found = false; if (u.call !== undefined) { u.call = undefined; B.emit('callCut', { unit: u }); } u.out_ = null; u.vault = null; u.silent = !dir && !o.bled; nav.cancel(u); B.tele?.drop?.(u); if (u.job?.done) { const f = u.job.done; u.job = null; f(false); } mem.kills++; if (u.K.person && B.clock - (mem.longT ?? -99) < 1.5) u.byFar = true;
      for (const v of units) if (v !== u && v.pair === u) { v.lost_ = { who: u, t: B.clock, x: u.x, z: u.z }; v.trail = false; v.pair = null; } u.pair = null; if (u.K.machine && u.K.ground) S.sign({ kind: 'wreck', x: u.x, z: u.z, y: u.y + .5, what: u.name, shot: !!dir, by: o.by, key: u.id }); B.emit('unitDown', { unit: u, dir, bled: o.bled });
    },
    // From behind. stage: 'grab' (he cannot act or call), 'sleep' (asleep, his band goes on pulsing), 'free' (let go: he shouts)
    // You dress the wound of a man who lies there. He remembers it.
    treat(u) { u = find(u); if (!u?.alive || !u.K.person || !u.out_) return false; B.nerve.treated(u); u.helper = null; u.spared = true; u.fear = Math.min(u.fear, .5); events?.emit('mercy', { unit: u }); return true; },
    takedown(u, stage) {
      u = find(u); if (!u?.alive && stage !== 'free') return false; if (stage === 'grab') { u.held = true; if (u.call !== undefined) { u.call = undefined; B.emit('callCut', { unit: u }); } u.vault = null; nav.cancel(u); u.sees = false; u.aware = 0; return true; } u.held = false;
      if (stage === 'free') { if (!u.alive) return false; u.aware = 1; const P = B.player; S.know(u, P?.x ?? u.x, P?.z ?? u.z, 3); talk.mutter(u, 'HERE! HE IS ON ME!', 'grabbed', 60); B.raise(2); u.job = null; return true; }
      u.asleep = true; u.takenAt = { x: u.x, z: u.z, t: B.clock }; brain.kill(u); u.asleep = true; return true;
    },
    // Tell him to give up / tie him / ask him what he knows / wake him.
    demand: (u, o) => nerve.demand(find(u), o), tie: u => nerve.tie(find(u)), ask: u => nerve.ask(find(u)), wake: u => nerve.wake(find(u)),
    // Rounds passing by: {pos, dir, by}. Whoever is near the line ducks and learns the direction.
    shotAt(o, d, by) { if (by && by !== 'you' && by.K && !by.hacked) return; const l = Math.hypot(d.x, d.z) || 1, dx = d.x / l, dz = d.z / l; for (const u of units) { if (!u.alive || !u.K.ground || u.asleep) continue; const ex = u.x - o.x, ez = u.z - o.z, t = ex * dx + ez * dz; if (t < 1 || t > 420) continue; const miss = Math.hypot(ex - dx * t, ez - dz * t, (u.y + 1.2 - (o.y + (d.y || 0) / l * t))); if (miss < 3.2) { u.shotAtT = B.clock; nerve.near(u, miss, { x: dx, z: dz }, t); } } },
    // The server or your deck can fake a dead man's vital signs, so WARDEN does not notice.
    spoof(u) { find(u).vitals = true; },
    relayDown() {
      if (!W.relay) return; W.relay = false; W.alert = Math.max(W.alert, 1); belief.reset(); W.plan = null; W.said = ''; B.emit('radio', { who: 'WARDEN', text: 'Link lo-', cut: true }); B.emit('warden', { relay: false }); for (const u of units) { if (u.job?.shared && !['rescue', 'surrender', 'errand', 'flee', 'leave', 'order', 'wake'].includes(u.job.type)) u.job = null; u.react += .35; nerve.add(u, .08); }
      B.later(3.5, () => { const u = units.find(q => plan.able(q)); if (u) B.emit('radio', { who: u.name, text: "Net is down. I can't see anyone. Sound off!", voice: true, unit: u }); }); const l = plan.men(); if (l[1]) B.later(6.5, () => { const u = l[1]; if (u.alive && !W.relay) B.emit('radio', { who: u.name, text: `${u.who} here. ${talk.place(u.x, u.z).at[0].toUpperCase() + talk.place(u.x, u.z).at.slice(1)}. I am not moving.`, voice: true, unit: u }); });
    },
    relayUp() { if (W.relay) return; W.relay = true; B.emit('warden', { relay: true }); for (const u of units) { if ((u.kind === 'hunter' || u.kind === 'uav') && u.alive) u.on = true; if (u.job?.type === 'drift') u.job = null; if (u.alive && u.K.person && B.clock - u.know.t < 90 && u.know.r < 60) belief.point(u.know.x, u.know.z, u.know.r + (B.clock - u.know.t) * 1.2, .5); } talk.urgent('WARDEN', 'Link is back. Everybody, report what you saw.', 'relayup'); },
    // Hacks and tricks. cameraLoop shows an old picture for some seconds; it is found out if a guard stands in it or it is used too often.
    cameraLoop(u, secs = 45) { u = find(u); if (!u) return false; if (mem.loopKnown && rand() < .5) { talk.say('WARDEN', 'Camera feed repeats. Rejecting it.', 'loop2', 10); return false; } u.loop = secs; mem.loops++; if (mem.loops >= 3 && !mem.loopKnown) B.later(12, () => { if (!mem.loopKnown) { mem.loopKnown = true; talk.adapt('loops', 'Camera frames repeat. Someone is in the video. Go to eyes: extra patrol checks.'); } }); return true; },
    blind(u, secs = 25) { u = find(u); if (u) { u.blind = secs; talk.say('WARDEN', `Lost picture from ${u.name}.`, 'blind', 15); } }, jam(u, secs = 1) { u = find(u); if (u) { u.jammed = Math.max(u.jammed, secs); if (u.tele) machines.jam(u, secs); } },
    // The machines and the people who drive them (brain/machines.js, src/teleop.js). o: {level: 'easy|normal|hard|live', seed, hunters, only}
    machines, bodies: o => machines.deploy(o), robotAct: (u, what, q) => machines.act(find(u), what, q), chair: (p, what) => machines.chair(p, what), ride: (u, q) => machines.ride(u && find(u), q), solids: (x, z, r, out) => machines.solids(x, z, r, out),
    hijack(u, secs = 30) { u = find(u); if (u) { u.hacked = secs; u.job = null; talk.say('WARDEN', `${u.name} is not taking orders. Treat as hostile.`, 'hijack', 15); } },
    reinforce: () => plan.reinforce(), unitsOf: kind => units.filter(u => u.alive && u.kind === kind),
    order: (u, o, d) => plan.order(find(u), typeof o === 'string' ? { order: o, ...d } : o),
    // Send a man somewhere to do something: {x, z, secs, work(dt)->true when done, look?, name}. done(true | false when he was stopped)
    errand(u, o, done) { u = find(u); if (!u || !plan.able(u)) { done?.(false); return false; } if (u.pair) { const p = u.pair; if (u.trail || p.trail) { u.pair = p.pair = null; u.trail = p.trail = false; } } plan.give(u, 'errand', plan.ground(o.x, o.z), { keep: 0, secs: o.secs, work: o.work, look: o.look, name: o.name, done }); return true; },
    // A machine drops out of the sky or stops on the path.
    stop(u, why) { u = find(u); if (u) { u.on = false; u.why = why; } },
    // Time leaps ahead (waiting in the van): nobody is hunted through a leap.
    skip(s) { machines.skip(s); for (const t of timers) t.t -= 0; B.clock += s; for (let i = 0; i < 4 && belief.live; i++) belief.spread(Math.min(30, s / 4), 1.2); W.contactAt = Math.min(W.contactAt, B.clock - 99); for (const u of units) { u.fear = Math.max(0, u.fear - s * .01); u.itch = 0; if (u.alive && u.reloadT > 0) { u.reloadT = 0; u.mag = u.magSize; } if (u.route && u.job?.type === 'patrol' && u.alive) { u.routeAt = (u.routeAt + 1 + Math.floor(rand() * u.route.length)) % u.route.length || 0; const p = u.route[u.routeAt]; if (!p) continue; const q = plan.ground(p.x ?? p[0], p.z ?? p[1]); u.x = q.x; u.z = q.z; u.y0 = undefined; u.goal = null; u.path = null; u.job = null; } } },
    save() { const f = v => Math.round(v * 100) / 100; return { v: 2, clock: f(B.clock), W: { relay: W.relay, alert: Math.min(2, W.alert), sightings: W.sightings, clue: f(B.clock - W.clueAt), contact: f(B.clock - W.contactAt), target: { ...W.target } }, mem: JSON.parse(JSON.stringify({ ...mem, storm: undefined, siege: undefined })), belief: belief.live ? belief.dump() : null, whys: B.whys.slice(0, 12), signs: S.signs.filter(s => !s.put && !s.sign).slice(0, 40).map(s => ({ kind: s.kind, x: f(s.x), y: f(s.y), z: f(s.z), known: s.known, what: s.what, by: typeof s.by === 'string' ? s.by : undefined, door: s.door, key: s.key, age: f(B.clock - s.t) })), men: units.map(u => ({ id: u.id, x: f(u.x), z: f(u.z), yaw: f(u.yaw), hp: f(u.hp), alive: u.alive, on: u.on, asleep: u.asleep, found: u.found, out: u.out_, tied: u.tied, gone: u.gone, trust: u.trust, tired: u.tired, told: u.told, fear: f(u.fear), y: u.deck ? f(u.y) : undefined, dead: f(B.clock - u.deadT), at: u.routeAt, vitals: u.vitals, duty: duty.save(u) })), machines: machines.save() }; },
    load(d) {
      if (!d) return; if (d.v !== 2) { Object.assign(mem, d.mem || {}, { spots: [] }); if (d.alert) W.alert = d.alert; return; } B.clock = d.clock; timers.length = 0; plan.reset(); mem.storm = mem.siege = W.high = null; for (const s of B.storeys.list) s.checked = undefined; for (const k in mem) delete mem[k]; Object.assign(mem, MEM(), d.mem); W.relay = d.W.relay; W.alert = d.W.alert; W.sightings = d.W.sightings; W.clueAt = B.clock - d.W.clue; W.contactAt = B.clock - Math.max(20, d.W.contact); W.phase = d.W.alert && d.belief ? 'search' : 'calm'; Object.assign(W.target, d.W.target); if (d.belief) belief.fill(d.belief); else belief.reset(); chat.reset(); hound.reset(); B.whys.length = 0; B.whys.push(...d.whys || []); S.signs.length = 0; for (const s of d.signs || []) { const q = S.sign(s); q.t = B.clock - s.age; q.known = s.known; }
      for (const m of d.men || []) { const u = find(m.id); if (!u) continue; Object.assign(u, { x: m.x, z: m.z, yaw: m.yaw, hp: m.hp, alive: m.alive, on: m.on, asleep: m.asleep, found: m.found, out_: m.out || null, tied: m.tied, gone: m.gone, trust: m.trust, tired: m.tired, foe: undefined, told: m.told, fear: m.fear, deadT: B.clock - m.dead, routeAt: m.at, vitals: m.vitals, job: null, path: null, goal: null, y0: undefined, sees: false, aware: 0, call: undefined }); u.seen.t = -99; u.lift = u.deck = null; if (m.y !== undefined) { u.y = u.y0 = m.y; u.deck = B.storeys.at(u.x, u.z, u.y); } else if (!u.K.fly) u.y = Math.max(world.height(u.x, u.z), world.floor?.(u.x, u.z) ?? -Infinity); } machines.load(d.machines); for (const m of d.men || []) if (m.duty) duty.load(find(m.id) || {}, m.duty);
    },
    // Move a body by its own wish: collides with trees and walls, stands on the ground or a floor.
    step: (u, dt, floor) => squad.step(u, dt, world.floor || floor),
    // Every frame. player: {x,y,z (feet), eye (metres above feet), stance 0 stand..1 prone, speed, light 0..1, heat, seen (camouflage), alive, vehicle:{x,z,speed}|null, lean, yaw, civ, scent, lamp}
    update(dt, player) {
      dt = Math.min(dt, .1); B.clock += dt; B.work = 0; B.looks = 26; B.peeks = 7; runTimers(); if (player) { world.player?.(player); B.player = player; W.truce = !!player.truce; }
      S.sense(dt, player); S.calls(dt);
      /* PLAYTEST: "Fire!", the buckets and the bucket chain were all written, but nobody ever told them that something burns: a barn in full flame, 980 boards, and not a word */
      if ((B.fireT = (B.fireT || 0) - dt) <= 0) { B.fireT = 1.5; const L = world.fires?.(); if (L) for (let i = 0; i < L.length && i < 4; i++) { const f = L[i]; if (f.kw < 90 || f.age < 2) break; const q = S.sign({ kind: 'fire', key: 'blaze', x: f.x, y: f.kw > 1500 ? f.top + f.height : f.y + .8, z: f.z, by: 'you', see: Math.min(260, 60 + f.kw * .12) }); q.kw = f.kw; } }
      nav.update(420); B.work += 40; belief.learn(home.x, home.z, 4); machines.update(dt); duty.update(dt); chat.update(dt); hound.update(dt, player); cars.update(dt); doubt.step(dt);
      spreadT += dt; if (belief.busy) { belief.work(5200); } else if (spreadT > .5) { belief.begin(spreadT, W.phase === 'contact' ? 2.2 : 1.7); spreadT = 0; } S.lookAround(units.length > 24 ? 2 : 1);
      plan.step(dt); if (world.figures && (figT -= dt) <= 0) { figT = 2; S.figures(world.figures()); if (world.vans) S.vans(world.vans()); }
      // nerves: one man a frame
      const u = units[nerveAt++ % (units.length || 1)]; if (u?.K.person && (u.alive || false)) nerve.tick(u, Math.min(2, B.clock - (u.nerveT ?? B.clock))); if (u) { u.nerveT = B.clock; nerve.fit(u); }
      squad.frame(); B.aim.frame(dt); for (const u of units) if (u.alive && !u.gone_) { if (u.asleep) continue; squad.act(u, dt); if (u.carT > B.clock) cars.leap(u); const o = u.out; if (u.fit !== undefined && u.fit !== 1 && !u.vault) { o.moveX *= u.fit; o.moveZ *= u.fit; } if (u.flung) squad.reel(u, dt); }          /* WORLD: how fast he is right now, whoever moves him; and a shove */
    },
    destroy() { for (const f of off) f?.(); off.length = 0; },
  };
  const sideOf = a => ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(((a % TAU + TAU) % TAU) * 8 / TAU) % 8];

  // ---- what the rest of the game says without calling us
  const off = [], on = (n, f) => { const r = events?.on?.(n, e => { if (!world.ctx || world.ctx.brain === brain) f(e || {}); }); off.push(typeof r === 'function' ? r : null); };
  // Words said nearby are read as well as heard: whoever is close enough to hear them gets the line, with the side it comes from. A wall between takes half.
  on('hound', e => { const c = world.ctx; if (e.kind === 'eats') { if (e.trust >= .6 && c?.camera && Math.hypot(e.x - c.camera.position.x, e.z - c.camera.position.z) < 30) c.hud?.note?.('It has decided about you.', 3); return; } c?.audio?.dog?.(e.kind === 'bark' ? 'bark' : 'growl', { x: e.x, y: e.y, z: e.z }); const q = c?.camera?.position; if (q && e.kind === 'growl' && Math.hypot(e.x - q.x, e.z - q.z) < 40) c.hud?.say?.('Dog', 'A growl, from under the porch.', { from: { x: e.x, z: e.z } }); });
  const heard = []; on('mutter', e => { const c = world.ctx, q = c?.camera?.position; if (!q || !c.hud?.say || !e.text || c.mission?.phase && c.mission.phase !== 'play') return; const d = Math.hypot(e.x - q.x, (e.y ?? q.y) - q.y, e.z - q.z), far = (e.loud || 14) * 1.15; if (d > far || d > far * .5 && world.sight(q.x, q.y, q.z, e.x, e.y ?? q.y, e.z) > .8) return; if (e.key?.startsWith?.('chat')) heard.push(e.key); if (e.fact) machines.learn(e.fact); const V = mem.voices ||= []; if (!e.robot && !V.includes(e.who)) V.push(e.who); c.hud.say(e.robot && !V.includes(e.who) ? 'a voice, from the machine' : e.who, e.text, { from: { x: e.x, z: e.z }, robot: !!e.robot, voice: (e.loud || 14) > 40 }); });
  // Whoever listened to the end of it has learned something: at least two lines, and the last one. In plain words, once.
  on('radio', e => { if (e.who === 'You') guise.said(e.text); }); on('overheard', e => { if (e.id === 'word') guise.heard(); const n = heard.filter(k => k.startsWith('chat' + e.id)).length; heard.length = 0; if (n >= 2) { world.ctx?.hud?.note?.(e.text, 6); B.emit('learned', e); } });
  if (events) {
    on('matter:changed', e => { if (e.r < 1.6 && (world.doors?.() || []).some(d => Math.abs(d.x - e.x) < 1 && Math.abs(d.z - e.z) < 1) && world.doorAt?.(e.x, e.y ?? world.height(e.x, e.z), e.z, 1.4)) return; nav.touch(e.x, e.z, e.r || 1); B.storeys.touch(e.x, e.z, e.r || 1); });          // a door that swings is no new way
    on('site:door', e => { const mine = e.by === 'you' || e.by && e.by === world.ctx?.player, s = S.signs.find(q => q.kind === 'door' && q.key === e.id); if (e.open && mine) S.sign({ kind: 'door', key: e.id, door: e.id, x: e.x, y: (e.y ?? world.height(e.x, e.z)) + 1, z: e.z, by: 'you' }); else if (!e.open && s) S.clearSign(s); }); on('wild', e => e.pos && S.wild(e)); on('shot', e => { if (e.pos && e.dir && (e.by === 'you' || !e.by || e.by === world.ctx?.player)) brain.shotAt(e.pos, e.dir, 'you'); });
    on('blood', e => { if (e.tier !== undefined && Math.floor(e.x * 3) % 3 === 0) return; S.sign({ kind: 'blood', x: e.x, y: e.y, z: e.z, by: 'you' }); }); on('explosion', e => { nav.touch(e.x, e.z, 4); if (e.power > 1) S.sign({ kind: 'broken', what: 'a hole in the ground', see: 30, x: e.x, y: e.y, z: e.z, by: e.by }); });
    on('bodyHit', e => { const q = e.who?.ref || e.who, u = q && (q.K ? units.find(v => v === q) : units.find(v => v.id === q.id)); if (u) cars.struck(u, !!e.by && e.by === world.ctx?.player, e.pos || u); });
    on('collapse', e => { nerve.shock(e.x, e.z, 26, .4); S.sign({ kind: 'broken', what: e.what || 'a wall', x: e.x, y: e.y, z: e.z, see: 45, by: e.by }); });
    on('layer', e => { if (e.id === 'line' || e.id === 'gen' || e.id === 'power') { const dark = (world.light?.() ?? 1) < .3; if (!e.on) { for (const u of plan.men()) { if (dark) nerve.add(u, .08); if (dist(u, home) < 70) { u.lookT = 2.5; u.lookAt = { x: home.x, z: home.z }; } } const m = plan.men().filter(u => dist(u, home) < 80); if (m[0] && dark) B.later(1.4, () => talk.say(m[0].name, 'Lights are out.', 'dark', 20)); } } });
    on('site:hole', e => { nav.touch(e.x, e.z, 2.5); B.storeys.touch(e.x, e.z, 2); S.sign({ kind: 'broken', what: 'the wall', x: e.x, y: world.height(e.x, e.z) + 1, z: e.z, see: 45, by: 'you' }); });
    // a home-made transmitter: the mast hears it, when it is strong enough to reach it
    on('matter:radio', e => { const m = site?.objectives?.relay; if (!m || !W.relay || e.by?.K || !Number.isFinite(e.x) || Math.hypot(e.x - m.x, e.z - m.z) > Math.max(120, (e.metres || 100) * 3)) return; S.rf({ x: m.x, z: m.z, angle: (Math.atan2(e.x - m.x, -(e.z - m.z)) + (rand() - .5) * .3 + TAU) % TAU, sigma: .2, id: 'mast', what: 'home-made transmitter' }); });
    on('seized', e => { machines.grip?.loose(e); arrest.loose(e); }); on('tele:drawn', e => arrest.drew(e.why)); on('machineHit', e => machines.grip?.hurt(e));          // PLAYTEST: who lost his hold of you
    on('groan', e => e.pos && S.hear({ ...e.pos, kind: 'groan', loud: e.r || 12 }));
  }
  // ways for everybody who walks, and the MATTER language's orders ("guards, look over there")
  if (world.ctx) { const c = world.ctx; c.nav = nav; if (site) nav.warm?.(home.x, home.z, 90); const give = (u, order, d) => { if (c.brain === brain) return brain.order(u, { order, ...d }); }; if (c.matter) c.matter.guards = give; else B.later(1, () => { if (c.matter) c.matter.guards = give; hooks(); }); function hooks() { const H = c.matter?.hooks; if (H) c.matter.reads?.({ speed: 'guard robot drone', see: 'guard robot drone camera', hear: 'guard', seen: 'you' }); if (H) H.hack = (a, s) => { const B_ = c.brain, u = a?.ref; if (!B_ || !u) return a?.hack?.(s); if (a.kind === 'camera' || u.K?.battery || u.K?.fixed && !u.K?.gun) B_.blind(u, s); else B_.jam(u, s); }; } hooks(); }
  return brain;
}
