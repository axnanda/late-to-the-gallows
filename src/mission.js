// The job: arm yourself in the van, drive down, take WARDEN's mast, pull the drive, get away. Ties every module together.
import * as THREE from 'three';
import { createBrain, makeWorld } from './brain.js';
import { createSignal, SOUND } from './signal.js';
import { createDrones } from './drones.js';
import { WEAPONS } from './player.js';
import { WAYS } from './loadout.js';
import { createLod } from './lod.js';
import { createClock, daylight } from './clock.js';
import { roll, fresh } from './mission/seed.js';
import { createWeather } from './mission/weather.js';
import { createLayers } from './mission/layers.js';
import { createHands } from './mission/hands.js';
import { createCrew } from './mission/crew.js'; import { createHomeward } from './mission/homeward.js'; import { createTold } from './mission/told.js';          /* WORLD */
import { createStory } from './mission/story.js';
import { createSaves } from './mission/save.js';
import { store } from './mission/store.js';
import { createDossier } from './dossier.js';
import { createJobs, READY } from './woods-jobs.js';
import { createRest } from './mission/rest.js';
import { createRoad } from './mission/road.js';
import { createSpots } from './mission/spots.js';
import { createAnswers } from './mission/answers.js';
import { createMap } from './mission/map.js';
import { createDoors } from './mission/doors.js';
import { firstLook } from './mission/firstlook.js';
import { createMen } from './mission/men.js';
import { createRide } from './mission/ride.js'; import { createHeld } from './mission/held.js'; import { createField } from './mission/field.js'; import { createWheel } from './mission/wheel.js'; import { createHerd } from './mission/deer.js';
import { createTeach } from './mission/teach.js';
import { createWatch } from './mission/watch.js';
import { nameOf } from './kit.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const HARD = [.22, .55, .92, .92], SKILL = [.22, .8, 1, 1], HURT = [.42, .7, 1.25, 1.25], HUNTERS = [2, 3, 4, 4], MEN = [8, 10, 11, 11], TRUCKS = [1, 2, 2, 2], GAIN = [15, 30, 30, 45], LOOKS = ['guard', 'guard2', 'guard3'], WORN = ['smart', 'visor', 'suit'];

// Where the farm pickup stands. Needed before the forest is planted, so nothing grows through it.
export function pickupSpot(terrain) {
  const P = terrain.roads[0].map(p => Array.isArray(p) ? { x: p[0], z: p[p.length - 1] } : p); let run = 0;
  for (let i = 1; i < P.length; i++) { const dx = P[i].x - P[i - 1].x, dz = P[i].z - P[i - 1].z, l = Math.hypot(dx, dz); run += l; if (run > 905) { const nx = -dz / l, nz = dx / l; let best = null; for (const s of [1, -1]) { const x = P[i].x + nx * 5.2 * s, z = P[i].z + nz * 5.2 * s, h = Math.abs(terrain.height(x + nx * 1.5 * s, z + nz * 1.5 * s) - terrain.height(P[i].x, P[i].z)); if (!best || h < best.h) best = { x, z, h, yaw: Math.atan2(-dx, -dz) }; } return best; } }
}

export function createMission(ctx, spot) {
  const { scene, camera, terrain, site, people, guns, vehicles, hud, audio, events, input, gfx } = ctx, P = ctx.player, M = { phase: 'title', time: 0, load: null }, O = site.objectives, T0 = terrain.start, S0 = { x: T0.x ?? T0[0], z: T0.z ?? T0[1] };
  const a = V(), b = V(), dir = V(), near = [], road = i => terrain.roads[i].map(p => Array.isArray(p) ? { x: p[0], z: p[p.length - 1] } : p), brainView = { x: 0, y: 0, z: 0, eye: 1.6, stance: 0, speed: 0, light: 1, heat: 1, seen: 1, alive: true, vehicle: null }, car = { x: 0, z: 0, speed: 0 };

  // ---------------------------------------------------------------- the evening: its number, the hour, the weather, the four services
  M.seed = 1; M.difficulty = 1; ctx.clock ||= createClock(ctx); ctx.weather ||= createWeather(ctx, M.seed); const clock = ctx.clock, weather = ctx.weather, story = M.story = createStory(ctx), crew = M.crew = createCrew(ctx, M), hands = M.offers = createHands(ctx, M), saves = M.saves = createSaves(ctx, M), dossier = M.dossier = ctx.dossier = createDossier(store);
  const layers = M.layers = createLayers(ctx, { spots: { gen: O.generator.use, mast: O.relay.use, server: O.server.use } }); layers.onPower = (on, again) => { if (site.power !== on) site.setPower(on); }; layers.send = f => crew.mend(f); layers.onHurt = (k, t) => { if (M.phase === 'play') hud.note(t, 4); };
  M.house = () => { const b = site.plan.buildings?.find(q => /house/.test(q.id || q.name || '')) || site.plan; return { x: b.x, z: b.z }; };
  let saveSoon = 0; events.on('layer', e => { if (M.phase !== 'play' || M.loading) return; if (!e.on && e.by !== 'battery') saveSoon = 3; const by = e.by === 'you' || e.by === P; const T = { line: ['The west line is dead', 'The line is back'], gen: [layers.power.line ? 'The generator is out' : 'The farm is dark. The mast lives on its battery, six minutes at most', 'The generator runs again'], fibre: ['The outside line is cut', 'The outside line is back'], mast: [e.by === 'battery' ? 'The mast ran out of battery' : e.by === 'server' ? 'The server went, and the mast with it' : 'The mast went quiet', 'The mast is back'], server: ['The server shut down', 'The server is up again'] }[e.id]; if (T && !(e.id === 'gen' && e.on && e.by === 'start')) { story.add('layer', T[e.on ? 1 : 0], layers.spots[{ line: 'pole', fibre: 'pole', gen: 'gen', mast: 'mast', server: 'server' }[e.id]], { big: !e.on }); if (e.id !== 'mast' || !e.on) hud.note(T[e.on ? 1 : 0], 4); } if (e.id === 'mast') e.on ? ctx.brain.relayUp?.() : ctx.brain.relayDown(); void by; });
  events.on('clock:hour', e => { if (M.phase === 'play' && e.hour % 6 === 0) crew.change(e.hour); });

  const jobs = M.jobs = createJobs(ctx, M), rest = M.rest = createRest(ctx, M), watch = createWatch(ctx, M), way = M.west = createRoad(ctx, M), spots = createSpots(ctx, M), answers = M.answers = createAnswers(ctx, M, { road: i => road(i) }), sheet = M.map = createMap(ctx, M), teach = M.teach = createTeach(ctx, M, store); M.pace = 1; let slowT = 0; events.on('alert', d => { if (d.level >= 2 && (d.was ?? 0) < 2 && ctx.settings?.slowSeen && M.phase === 'play' && !M.loading && M.time - (M.slowAt ?? -99) > 40) { slowT = 1.2 * .35; M.slowAt = M.time; } }); M.pack = () => ({ map: sheet.save(), answers: answers.save(), rest: rest.save(), road: way.save(), extra: M.extra || 0, field: M.field?.save(), held: M.arrest?.save(), home: homeward.save(), told: told.save(), /* JOINS */ wood: ctx.forest?.save?.(), stones: ctx.stones?.save?.() }); M.unpack = d => { /* JOINS: felled trees and loosened stones stay so when you go back to a moment after it */ if (d?.wood) ctx.forest?.load?.(d.wood); if (d?.stones) ctx.stones?.load?.(d.stones); M.field?.load(d?.field); M.arrest?.load(d?.held); homeward.load(d?.home); told.load(d?.told); rest.load(d?.rest); way.load(d?.road); answers.load(d?.answers); sheet.load(d?.map); M.extra = d?.extra || 0; }; M.checkpoint = () => { saveSoon = 3; }; M.spareTruck = () => trucks[1].root.visible ? null : trucks[1];

  // ---------------------------------------------------------------- the cast, made once
  const van = vehicles.make('van'), pickup = vehicles.make('pickup'), parked = site.parking.map(() => vehicles.make('suv')), trucks = [vehicles.make('suv'), vehicles.make('suv')]; M.van = van;
  audio.engine(van, 'v8'); audio.engine(pickup, 'v8'); for (const v of [...parked, ...trucks]) audio.engine(v, 'ev');
  const pool = [], start = road(0), aim0 = { x: start[14].x - start[2].x, z: start[14].z - start[2].z };
  const vanYaw = Math.atan2(-aim0.x, -aim0.z);
  for (let i = 0; i < 18; i++) { const p = people.make(i === 9 ? 'officer' : LOOKS[i % 3]); p.root.visible = false; scene.add(p.root); const g = guns.model('m4'); p.hold(g); p.rifle = g; pool.push(p); }
  const you = { plain: people.make('you'), ghillie: people.make('you_ghillie') }; for (const k in you) { you[k].root.visible = false; scene.add(you[k].root); }
  const shade = r => r.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) site.shade(m); }); M.shade = () => { for (const p of pool) shade(p.root); shade(you.plain.root); shade(you.ghillie.root); try { sheet.build(); for (const o of [...field.warm(), ...bodies.warm()]) gfx.warm?.(o); } catch (e) { console.warn('warm', e); } };
  // a road flare lights the ground around it; one lamp, always in the scene, so nothing recompiles
  // A truck nobody is using this evening: for the ammunition, across the gate, an old man's pickup.
  const homeward = M.homeward = createHomeward(ctx, M, { cars: () => parked, road: i => road(i) }), told = M.told = createTold(ctx, M);          /* WORLD: people who go home; orders to you */
  let old = null; M.spareTruck = kind => { if (kind !== 'pickup') return trucks.find(t => !t.root.visible) || null; if (!old) { old = vehicles.make('pickup'); shade(old.root); if (M.lodOn) lod.add(old.root, 55, { ratio: .07, err: .03 }); } return old; }; M.shadeOne = r => shade(r);
  ctx.targets.push(P.target); const things = [], bodies = M.bodies = createMen(ctx, M), ops = [];
  // Those who ride the machines: their own clothes, no rifle. Made when BRAIN brings the first.
  function rider(u) { let p = ops.find(q => !q.unit); if (!p) { try { p = people.make('operator', { seed: ops.length + (M.seed || 1) }); } catch (e) { console.warn('operator', e); return null; } p.root.visible = false; scene.add(p.root); ops.push(p); shade(p.root); } return p; }

  // far versions of whatever is heavy
  const lod = M.lod = createLod(camera); M.lighten = async () => { await lod.ready; M.lodOn = true; machines(); for (const v of vehicles.list) lod.add(v.root, 55, { ratio: .07, err: .03 }); for (const p of pool) lod.add(p.rifle, 7, { ratio: .16, err: .02 }); if (!site.farm) lod.add(site.root, 230, { ratio: .14, err: .006, skip: o => /line|mud|emit|glow/.test(o.name), centre: V(site.plan.x, terrain.height(site.plan.x, site.plan.z), site.plan.z) }); };

  const machines = () => { lod.drop(e => e.machine); ctx.drones.update(.001, null); for (const m of ctx.drones.list) lod.add(m.g, m.kind === 'uav' ? 110 : m.kind === 'sentry' ? 38 : 24, { ratio: .15, err: .02 }).machine = true; };

  M.person = u => person(u);          // matter/comers.js lets a wished guard come with it
  function person(u) {
    const p = u.kind === 'operator' && rider(u) || (u.kind === 'officer' ? pool[9] : pool.find((q, i) => !q.unit && i !== 9)); if (!p) return; u.person = p; p.unit = u; p.revive(); p.hold(p.rifle || null); p.root.visible = true; p.root.position.set(u.x, u.y, u.z); p.root.rotation.set(0, u.yaw, 0); p.flash = 0;
    p.tgt ||= { hit: (...q) => p.unit && p.root.visible && p.unit.alive ? p.hit(...q) : null, onHit(h) { const w = p.unit; if (!w?.alive) return; const k = { head: 3.6, body: 1, limb: .55 }[h.part] || 1, d = h.damage * k; p.flinch(h.dir); if (h.by === 'you') { ctx.brain.hit(w, { damage: d, dir: h.dir, part: h.part }); hud.hit({ kill: !w.alive }); } else ctx.brain.hit(w, { damage: d * .5, dir: h.dir, part: h.part, by: h.by }); /* WORLD: who is shot by one of his own says so, and remembers it */ } }; p.tgt.id = u; if (!ctx.targets.includes(p.tgt)) ctx.targets.push(p.tgt);
  }

  // ---------------------------------------------------------------- set the board
  M.setup = () => {
    if (!M.loading) saves.reset(); for (const r of guns.rounds || []) r.on = false; /* a round still in the air came down in the next evening and woke the farm */ M.time = 0; M.pin = 0; M.items = M.items || WAYS.quiet; M.drive = false; M.over = 0; M.flow = 0; M.engineT = 0; M.lootT = 0; M.drone = false; M.deck = false; M.charge = -99; M.hold = 0; M.tagT = 0; M.roadblock = false; M.coming.length = 0; things.length = 0; field.reset(); herd.start(M.seed); wheel.close();
    M.day = roll(M.seed, { ready: READY }); clock.reset(); weather.start(M.seed, clock.hour); gfx.setTime?.(clock.hour, clock.day); layers.reset(); crew.reset(); homeward.reset(); told.reset(); story.reset(); hands.stop(); rest.reset(); watch.reset(); way.reset(); spots.reset(); sheet.reset();
    // what was hurt and still hangs together is whole again too (the farm puts back only what lost a part: a mast shot dead without falling stayed dead the next evening)
    for (const t of Object.values(site.farm?.things || {})) for (const p of t?.parts || []) if (p.hp < p.hp0) { p.hp = p.hp0; p.dents = 0; }
    site.reset(); ctx.drones.reset(); bodies.reset(); ride?.reset(); held?.reset(); for (const p of [...pool, ...ops]) { p.unit = null; p.root.visible = false; }
    van.place(S0.x + 1.2, S0.z + 1.2, vanYaw); van.health = 1; van.dead = false; if (spot) pickup.place(spot.x, spot.z, spot.yaw); parked.forEach((v, i) => { const q = site.parking[i]; v.place(q.x, q.z, q.yaw); v.root.visible = true; }); trucks.forEach((v, i) => { v.place(-940, 300 + i * 12, 0); v.root.visible = false; }); if (old) { old.place(-960, 300, 0); old.root.visible = false; } for (const v of vehicles.list) { v.reset?.(); v.health = 1; v.dead = false; v.route = null; v.driver = null; for (const n of ['holes', 'cracks']) if (v[n]) { v[n].count = v[n].userData.n = 0; } v.lights(false); v.lightsOn = false; }
    // whoever joins MATTER without hit() or push() (the parts of a gun do) would stop the game at the first explosion near it (wiring/MATTER-asks.md 13:50)
    { const X = ctx.matter, f = X?.adapt; if (f && !f.whole) { const no = () => {}, full = a => { if (a) { a.hit ||= no; a.push ||= no; } return a; }; X.adapt = o => full(f(o)); X.adapt.whole = true; for (const a of X.actors?.actors || []) full(a); } }
    // a door that falls shut behind one of theirs is nobody's noise: they raised the alarm about their own doors (site.js walls(), wiring/FARM.md 13:35)
    { const F = site.farm, f = F?.door; if (f && !f.calm) { F.door = (id, k, by, quiet) => f(id, k, by, quiet || by === null); F.door.calm = true; } }
    ctx.signal = createSignal(); try { ctx.brain?.destroy?.(); } catch (e) { console.error('brain', e); } ctx.brain = createBrain(makeWorld(ctx), { events, plan: site.plan, difficulty: HARD[M.difficulty ?? 1], skill: SKILL[M.difficulty ?? 1] }); dossier.start(); ctx.brain.garrison(dossier.fx); men(); ctx.drones.deploy({ hunters: HUNTERS[M.difficulty] + dossier.fx.hunters, uav: true, sentry: true }); for (const u of ctx.brain.units) if (u.K.person) person(u);
    /* what was broken last evening stands again */ for (const k of ['forest', 'water', 'stones']) try { ctx[k]?.reset?.(); } catch (e) { console.error(k + ' reset', e); }
    if (!M.loading) try { ctx.matter?.reset?.(true); } catch (e) { console.error('matter reset', e); }
    /* that reset also takes the feet of the mast's guys and PLACES' last pole: hang the wires up again, or the mast falls in the first second */ if (!M.loading && site.farm?.on) try { site.farm.layer?.start?.(); } catch (e) { console.error('farm wires', e); }
    try { answers.start(dossier.fx, !M.loading); } catch (e) { console.error('answers', e); }
    try { jobs.start(M.day.jobs, { person, things: !M.loading }); } catch (e) { console.error('jobs', e); }
    settle(); if (M.lodOn) machines(); hud.clear(); audio.reset?.(); P.person = null; for (const k in you) you[k].root.visible = false; ctx.gfx.view.thermal = 0; gfx.view.hurt = 0; gfx.view.zoomMask = 0;
  };
  // Walls that were just put up are only found by a ray after one step of the engine, and it stands still while you are at the van: without this the cameras look for their wall, find none and fall down in every second evening.
  const settle = () => { /* the poles that carry cameras 3 and 4 may be new ones: a camera that hangs on the old one falls at once (site.js keeps it from the first day) */ for (const c of site.plan?.cameras || []) { const k = site.cameras?.find(q => q.id === c.id), t = c.post && site.farm?.things?.[c.post]; if (k && t) k.post = t; } try { ctx.matter?.phys?.world?.step?.(); } catch (e) { console.error('matter step', e); } };
  // Eight men on the easiest evening, ten, eleven on the hard ones: singles are taken away, one more walks round the house.
  function men() {
    const B = ctx.brain, U = B.units, night = new Set((B.pairsAtNight || B.B?.pairsAtNight || []).flat()), L = U.filter(u => u.K.person), n = MEN[M.difficulty ?? 1]; let over = L.length - n;
    for (const u of L.filter(u => u.kind === 'guard' && u.route && !u.post && !u.pair && !night.has(u)).reverse()) if (over > 0) { U.splice(U.indexOf(u), 1); over--; }
    const R = site.routes.find(q => q.id === 'house')?.pts; if (over < 0 && R) { const i = R.length > 4 ? 4 : R.length - 1; B.addUnit({ name: 'Two-Seven', kind: 'guard', x: R[i].x, z: R[i].z, yaw: R[i].yaw || 0, route: R, routeAt: i }); }
  }
  M.coming = []; M.pin = 0;
  // Another evening: a number of your own, the first evening for a first run, or a new one. M.first: the hill teaches as you go.
  M.newDay = seed => { M.first = !store.get('seen', 0) && !seed; M.seed = seed || (M.first ? 1 : fresh()); M.setup(); }; M.quit = () => { M.phase = 'title'; hud.show?.(false); hud.clear(); audio.reset?.(); audio.music('off'); if (P.person) P.person.root.visible = false; M.setup(); };

  // ---------------------------------------------------------------- from the van
  M.openVan = again => {
    M.phase = 'loadout'; input.enable(false); input.unlock(); hud.show?.(false); if (P.person) P.person.root.visible = false; gfx.view.zoomMask = 0; audio.music('off'); gfx.cut(); ctx.forest.instant = true;
    ctx.loadout.open({ van, way: M.way || 'quiet', items: again ? M.items : undefined, load: again ? M.load?.load : undefined, sheet: { rumours: jobs.rings(), weather: weather.says, dossier: dossier.sheet(), seed: M.seed }, onBack: again ? () => begin(M.load, true) : () => { van.openDoors(0); M.phase = 'title'; ctx.toTitle?.(); }, onDone: l => { M.items = l.items; M.load = l; M.way = l.way === 'loud' ? 'loud' : 'quiet'; begin(l, again); } });
  };
  function begin(l, again) {
    if (ctx.phone?.links) ctx.phone.links.rides = true; ctx.guns.need?.([l.primary, l.sidearm, l.heavy].filter(Boolean))?.catch?.(() => {});
    const S = ctx.signal, g = { weapons: [l.primary, l.sidearm, l.heavy].filter(Boolean), ghillie: l.items.includes('ghillie') }; if (!g.weapons.length) g.weapons.push('pistol');
    S.equip(l.items); S.set('suit', false); ctx.kit?.tune?.(S); ctx.phone?.carry?.({}); if (!again) M.counts = null; M.counts = { mud: 2, flare: 3, radio_scrap: 3 }; ctx.fade(.9, () => {
      van.openDoors(0); const d = again ? b.copy(van.doors[2].getWorldPosition(a)) : firstLook(ctx, van, site.plan), y = again ? van.yaw + Math.PI : d.yaw, body = g.ghillie ? you.ghillie : you.plain; body.root.visible = true; body.revive(); if (P.person && P.person !== body) P.person.root.visible = false; const hp = again ? P.health : 1, hurt = again && P.body?.save ? P.body.save() : null;
      P.spawn(d.x, d.z, y, body, g); if (!again) P.pitch = d.pitch ?? -.07; P.health = hp; if (hurt) P.body.load(hurt); M.phase = 'play'; input.enable(true); input.flush(); input.lock(); hud.show?.(true); gfx.cut(); ctx.forest.instant = true; M.settle = .8; saves.make('leaving the van', 'van'); if (!again) { hud.objective('Drive down to the farm and take WARDEN\'s mast'); setTimeout(() => hint(), 4200); teach.start(M.first); } });
  }
  const NAMES = { mud: 'mud', flare: 'flare', radio_scrap: 'noisemaker', drone: 'quad', deck: 'deck', jammer: 'jammer' }; const word = id => { const n = nameOf(id) || NAMES[id] || id; return n[0].toUpperCase() + n.slice(1); }, lab = a => input.label?.(a) || { aim: 'M', map: 'N', binos: 'B' }[a] || a;
  const hint = () => { if (M.phase !== 'play') return; const q = M.load.quick.slice(0, 6).map((id, i) => [input.label ? input.label('kit' + (i + 1)) : String(i + 4), word(id)]).filter(q => q[0]); if (M.items.includes('map')) q.push([lab('map'), 'Map']); if (M.items.includes('binos')) q.push([lab('binos'), 'Glasses']); hud.keys?.(q, 9); };

  // ---------------------------------------------------------------- what the world tells WARDEN, and you
  const tell = (x, y, z, kind, loud) => ctx.brain?.noise({ x, y, z, kind, loud });
  events.on('fired', e => { P.body?.provoke?.(); if (M.phase === 'play') { /* GUNS tells the brain itself, with cans and loads counted */ if (!ctx.guns.solve) tell(P.pos.x, P.pos.y + 1.4, P.pos.z, 'shot', SOUND[e.id] || 600); M.lastShot = M.time; } });
  events.on('impact', e => { if (e.by === 'you' && M.phase === 'play' && e.pos) tell(e.pos.x, e.pos.y, e.pos.z, 'impact', e.id === 'at20' ? 120 : 16); if (e.pos && e.id === 'at20') { const p = layers.spots.pole; if (Math.hypot(e.pos.x - p.x, e.pos.z - p.z) < .6) layers.cut('line', e.by, true); } });
  events.on('explosion', e => { if (e.power) layers.blast(e.x ?? e.pos?.x, e.z ?? e.pos?.z, e.power, e.by || 'blast'); });
  events.on('step', e => { if (e.by === 'you' && e.heard > 4) tell(P.pos.x, P.pos.y, P.pos.z, 'foot', e.heard); });
  events.on('crack', e => { P.suppressed = Math.min(1, P.suppressed + .22 * (1.4 - Math.min(1, e.miss / 5))); });
  events.on('unitDown', e => { const p = e.unit?.person; if (p) p.die(e.dir || { x: 0, y: 0, z: 0 }); if (e.unit?.K.machine) hud.hit({ machine: true, kill: true }); });
  events.on('machineHit', () => hud.hit({ machine: true }));
  // A dead car is a car that does not run. Only a tank that goes throws you out (the rounds and the blast reach you by themselves, PLAYER counts them).
  events.on('vehicleDead', e => { if (M.phase === 'play' && !M.loading && e.v === P.vehicle) hud.note(e.v.damage?.burnt >= 1 ? 'There is nothing left of it' : e.v.electric ? 'It has no power any more' : 'The engine is gone', 4); });
  events.on('vehicleBoom', e => { if (!ctx.matter?.on) ctx.enemyFx?.burst?.(e.pos.x, e.pos.y + .6, e.pos.z, 1.1); if (e.v === P.vehicle) P.exit(true); });
  // What MATTER's own language asks of you and shows you: caught in a net or a snare, marked for you, a blast that shakes, another body to sit in.
  events.on('matter:pinned', d => { if (M.phase !== 'play' || M.loading) return; M.pin = Math.min(25, Math.max(M.pin || 0, d?.seconds || 0)); if (M.pin > .5) hud.note(`You are caught. ${lab('jump')}, again and again, to pull free`, 4); });
  events.on('matter:shake', d => { const k = clamp(d?.k ?? .5) * (ctx.settings?.shake ?? 1); P.head?.kick?.({ y: -k * 1.1, pitch: k * 1.6, roll: (Math.random() - .5) * k * 2 }); });
  events.on('matter:mark', d => { const x = d?.thing, u = x?.ref?.K ? x.ref : null; if (M.phase !== 'play') return; if (u) { u.tagged = true; events.emit('tag', { unit: u, by: 'mark' }); } const p = u || x?.pos?.(); if (!p) return; hud.ping?.(Math.atan2(-(p.x - P.pos.x), -(p.z - P.pos.z)), 'radio', .7); if (!u) sheet.pencil(p.x, p.z, d.label || ''); if (d.label) hud.note(d.label, 3); });
  events.on('matter:ride', d => { if (M.phase !== 'play') return; const u = d?.who?.ref; if (!d?.who) ride.out(''); else if (u?.tele) ride.deck(u, d.range); });
  events.on('crash', e => { if (e.v === P.vehicle) { P.kick += Math.min(5, e.speed * .5); tell(e.pos.x, e.pos.y, e.pos.z, 'impact', 40 + e.speed * 14); if (e.speed > 9 && !P.hit) P.hurt((e.speed - 9) * .05, e.pos); } });
  events.on('reinforce', e => { if (!layers.trucks) { events.emit('radio', { who: 'Actual', text: 'Lost the outside line. Nobody is coming.', voice: true }); return; } M.coming.push({ t: e.eta || 70, n: e.n || 4 }); });
  events.on('roadblock', () => { if (M.roadblock) return; M.roadblock = true; const G = site.gate, v = parked.filter(q => q !== P.vehicle && q.health > 0 && !q.driver).sort((p, q) => Math.hypot(p.pos.x - G.x, p.pos.z - G.z) - Math.hypot(q.pos.x - G.x, q.pos.z - G.z))[0]; if (v) { const r = road(0), at = r.reduce((m, p, i) => Math.hypot(p.x - G.x, p.z - G.z) < m[1] ? [i, Math.hypot(p.x - G.x, p.z - G.z)] : m, [0, 1e9])[0]; v.follow(r.slice(at + 2, at + 14).reverse(), 5); } });
  // The piece of wall over a door is looked at on its very edge and called a hole each time the door has moved (wiring/FARM.md, 13:00). Nobody raises the alarm for that.
  const doorHeads = []; events.on('site:hole', e => { const b = site.plan?.all?.find(b => b.x === e.x && b.z === e.z); const t = site.farm?.things?.[e.of]; /* nothing of the building is missing: a wall of slats, looked at between them */ if (b && b.y1 - b.y0 < .8 || t && !t.gone && t.whole === t.parts.length) doorHeads.push(e); });
  events.on('objective', e => { if (M.loading) return; if (e.destroyed !== false) layers.cut({ relay: 'mast', generator: 'gen', server: 'server' }[e.id], e.by || 'you', true); if (e.id === 'relay') { audio.sting('done'); M.relayAt = M.time; hud.note('The mast is down. They cannot hear each other', 5); } if (e.id === 'server' && !M.drive) hud.note('The drive burned with it', 4); });
  events.on('down', d => { if (M.phase === 'play') { M.over = 3.2; M.end = { win: false, how: 'dead', text: d?.text }; audio.sting('lost'); audio.music('off'); } });

  // ---------------------------------------------------------------- your hands and pockets
  function useKit(id) {
    const S = ctx.signal; if (field.press(id) !== false) return;
    if (id === 'deck') { if (!M.deck && ctx.kit?.flat?.('deck')) return audio.play('ui_no'); /* JOINS: a word instead of nothing */ M.deck = !M.deck; S.set('deck', M.deck); audio.play(M.deck ? 'ui_on' : 'ui_off'); P.holding = M.deck ? 'deck' : null; if (M.deck) hud.note(`Look at a machine and hold ${lab('use')}`, 3); }
    else if (id === 'drone' && !P.vehicle) fly();
  }
  M.use = useKit; M.after = (s, f) => { let t = s; things.push(dt => (t -= dt) > 0 || (f(), false)); };
  function fly() {
    const R = ctx.drones.recon; if (M.drone) { M.drone = false; P.camOff = false; P.canAct = true; gfx.view.thermal = 0; R.recall(); gfx.cut(); return; } if (R.battery <= .05 || R.m?.state === 'down') return hud.note('The quad is gone');
    if (!R.active) { const y = P.yaw; if (!R.launch(P.pos.x - Math.sin(y) * 1.2, P.pos.y + 1.4, P.pos.z - Math.cos(y) * 1.2, y)) return; R.pitch = -.25; } R.back = false; M.drone = true; P.camOff = true; P.canAct = false; P.holding = null; P.aim = 0; gfx.view.zoomMask = 0; gfx.cut(); ctx.forest.instant = true; hud.note([[input.pad ? 'Left stick' : ['fwd', 'left', 'back', 'right'].map(lab).join(' '), 'fly'], [lab('jump'), 'up'], [lab('crouch'), 'down'], [input.label?.('thermal'), 'heat'], [lab('use'), 'bring it home']].filter(q => q[0]).map(q => q.join(' ')).join('   '), 5); }
  // Caught in a net or a snare: you can look, shoot and use your hands; your feet stay where they are.
  const FEET = new Set(['fwd', 'back', 'left', 'right', 'sprint', 'jump', 'crouch', 'prone']), still = { x: 0, y: 0 }, stuck = new Proxy(input, { get: (o, k) => k === 'move' ? still : ['is', 'hit', 'up', 'tapped'].includes(k) ? q => !FEET.has(q) && o[k](q) : o[k], set: (o, k, v) => { o[k] = v; return true; } });
  function caught(dt) { M.pin -= dt; if (input.hit('jump')) { M.pin -= .7; P.head?.kick?.({ y: -.3, roll: (Math.random() - .5) * .8 }); audio.play('cloth_m', { pos: P.pos }); tell(P.pos.x, P.pos.y, P.pos.z, 'lure', 9); } if (M.pin <= 0) { M.pin = 0; hud.note('Free', 1.4); } return stuck; }
  const idle = { move: { x: 0, y: 0 }, look: { x: 0, y: 0 }, fire: false, aim: false, throttle: 0, steer: 0, is: () => false, hit: () => false, up: () => false };

  // What the deck can reach from here
  function hacks() {
    const L = near; L.length = 0; const c = camera.position; camera.getWorldDirection(dir); const add = (id, label, x, y, z, reach, time, run) => { const d = Math.hypot(x - c.x, y - c.y, z - c.z); if (d > reach) return; const k = ((x - c.x) * dir.x + (y - c.y) * dir.y + (z - c.z) * dir.z) / d; if (k < .6) return; L.push({ id, label, pos: { x, y, z }, time, run, k: 0, near: false, key: lab('use'), dot: k }); };
    for (const u of ctx.brain.units) { if (!u.alive) continue; if (u.tele && u.tele.mode !== 'lost' && u.kind !== 'fibre' && u.kind !== 'hunter' && u.kind !== 'sentry') add(u.id, 'Sit in it', u.x, u.y + (u.tele.K.eye || 1) * .8, u.z, 60, 3, () => { ride.deck(u); }); else if (u.kind === 'camera' && !u.loop && u.on) add(u.id, 'Loop this camera', u.x, u.y, u.z, 130, 2, () => ctx.brain.cameraLoop(u, 45)); else if (u.kind === 'uav' && !u.blind) add(u.id, 'Blind the big drone', u.x, u.y, u.z, 420, 3, () => ctx.drones.blind(u.id, 30)); else if (u.kind === 'sentry' && !u.hacked && !u.blind) add(u.id, 'Turn the sentry', u.x, u.y + .8, u.z, 120, 4.5, () => ctx.drones.hijack(u.id, 35)); else if (u.kind === 'hunter' && !u.hacked) add(u.id, 'Drop it', u.x, u.y, u.z, 60, 2.5, () => ctx.drones.down(u.id, 'jam')); }
    const G = site.gate; if (!G.open) add('gate', 'Open the gate', G.x, terrain.height(G.x, G.z) + 1.2, G.z, 150, 1.6, () => site.openGate(true)); if (O.generator.alive) add('gen', 'Overload the generator', O.generator.x, O.generator.y + 1.2, O.generator.z, 95, 4.5, () => site.overload());
    let best = null; for (const h of L) if (h.dot > .965 && (!best || h.dot > best.dot)) best = h; if (best) { best.near = true; if (M.hackId !== best.id) { M.hackId = best.id; M.hackK = 0; } if (input.is('use')) { if (!M.hackK) audio.play('hack'); M.hackK += ctx.dt / (best.time * (ctx.kit?.now?.rf?.hack ?? 1)); /* JOINS: the power pack makes it faster */ ctx.signal.burst('deck', .6); if (M.hackK >= 1) { M.hackK = 0; M.hackId = ''; best.run(); audio.play('ui_ok'); hud.note(best.label.replace(/^\w+/, w => ({ Sit: 'Sitting', Loop: 'Looped', Blind: 'Blinded', Turn: 'Turned', Drop: 'Dropped', Open: 'Opened', Overload: 'Overloaded' }[w])), 2); } } else M.hackK = Math.max(0, (M.hackK || 0) - ctx.dt * 2); best.k = M.hackK; } else M.hackId = '';
    if (M.deck) { ctx.signal.set('deck', true); if (!ctx.signal.on.has('deck')) { M.deck = false; M.hackK = 0; if (P.holding === 'deck') P.holding = null; } /* JOINS: flat is flat; kit.drain has said so */ } return L;
  }

  // Things you can do where you stand. Each says when it is there; hands.js (or PLAYER) picks the best one.
  hands.add(() => M.phase === 'play' ? rest.offers() : null);
  const at = (q, r) => Math.hypot(q.x - P.pos.x, q.z - P.pos.z) < r, foot = f => hands.add(() => P.vehicle || M.drone || M.riding || M.held || M.phase !== 'play' ? null : f()), pole = layers.spots.pole;
  const ride = M.ride = createRide(ctx, M), held = M.arrest = createHeld(ctx, M), field = M.field = createField(ctx, M), wheel = createWheel(ctx, M); foot(() => ride.offers()); foot(() => held.offers()); foot(() => told.offers()); foot(() => field.offers()); const herd = M.herd = field.herd = createHerd(ctx, M);
  const doors = createDoors(ctx, M); foot(() => doors.offer()); foot(() => way.offers()); foot(() => spots.offers()); foot(() => jobs.offers());
  foot(() => O.relay.alive && !(M.time - M.charge < 7) && at(O.relay.use, 2.4) && { id: 'mast', name: 'Set the charge on the mast', at: O.relay.use, hold: 3.2, rank: 7, pose: 'work', run() { M.charge = M.time; hud.note('Six seconds. Move', 4); audio.play('charge', { pos: O.relay }); let n = 6; things.push(dt => { n -= dt; if (n > 0) return true; const r = O.relay; ctx.enemyFx?.burst?.(r.x, r.y + .6, r.z, .9); audio.play('explosion', { pos: r }); tell(r.x, r.y, r.z, 'explosion', 700); site.destroy('relay', { x: P.pos.x > r.x ? -1 : 1, y: 0, z: .4 }); const d = Math.hypot(P.pos.x - r.x, P.pos.z - r.z); if (d < 7) P.hurt((7 - d) * .2, r); return false; }); } });
  // The drive sits in a rack inside the steel box: through its door, or through what is left of its wall. {x, y, z: the rack; stand: where you stand for it; door: outside its door}. null as long as the farm has no real rooms.
  let rack = null, rackOf = null; M.rack = () => { const F = site.farm, t = F?.things?.server, r = t && F.roomList?.find(r => r.of === 'server'); if (!r) return null; if (rackOf === t) return rack; rackOf = t; const d = site.plan.doors?.find(d => d.id === 'serverdoor') || O.server.use, c = Math.cos(r.yaw), s = Math.sin(r.yaw); let best = 1e9; rack = null;
    for (const p of t.parts) { if (!p.body || p.gone || !p.tags?.has('vital') || p.mat.id !== 'electronics') continue; const b = p.body, q = b.q, v = p.lp, tx = 2 * (q.y * v.z - q.z * v.y), ty = 2 * (q.z * v.x - q.x * v.z), tz = 2 * (q.x * v.y - q.y * v.x), x = b.p.x + v.x + q.w * tx + q.y * tz - q.z * ty, y = b.p.y + v.y + q.w * ty + q.z * tx - q.x * tz, z = b.p.z + v.z + q.w * tz + q.x * ty - q.y * tx, h = y - r.y0; if (h < .7 || h > 1.6) continue; const e = Math.hypot(x - d.x, z - d.z) + Math.abs(h - 1.1); if (e < best) { best = e; rack = { x, y, z }; } }
    if (rack) { const lx = (rack.x - r.x) * c - (rack.z - r.z) * s, lz = (rack.x - r.x) * s + (rack.z - r.z) * c, sz = lz - Math.sign(lz || 1) * .95; rack.stand = { x: r.x + lx * c + sz * s, z: r.z - lx * s + sz * c }; rack.door = O.server.use; } return rack; };
  const clear = q => { const e = P.eye?.y > -1e4 ? P.eye : { x: P.pos.x, y: P.pos.y + 1.5, z: P.pos.z }, dx = q.x - e.x, dy = q.y - e.y, dz = q.z - e.z, l = Math.hypot(dx, dy, dz) || 1, t = P.cast ? P.cast(e, { x: dx / l, y: dy / l, z: dz / l }, l) : site.ray(e.x, e.y, e.z, dx / l, dy / l, dz / l, l)?.t ?? l; return l - t < .75; }, drive = () => { const r = M.rack(); return r ? at(r, 1.7) && clear(r) && r : at(O.server.use, 2.4) && O.server.use; };
  foot(() => { const q = O.server.alive && !M.drive && drive(); return q && { id: 'drive', name: 'Pull the drive', at: q, hold: 2.6, rank: 8, pose: 'work', run() { M.drive = true; layers.cut('server', 'you', true); story.add('drive', 'You pulled the drive', null, { big: true }); audio.play('zip'); hud.note('You have the drive', 4); } }; });
  foot(() => O.generator.alive && layers.power.gen !== 'dead' && at(O.generator.use, 2.4) && { id: 'gen', name: layers.power.gen === 'running' ? 'Shut the generator down' : 'Take the starter lead off the generator', at: O.generator.use, hold: 1.6, rank: 6, pose: 'work', run() { layers.cut('gen', 'you'); audio.play('ui_off'); if (!layers.power.line) tell(O.generator.x, O.generator.y, O.generator.z, 'lure', 90); } });
  foot(() => !spots.has('pole') && at(pole, 2.2) && [layers.power.line && { id: 'fuse', name: 'Pull the fuse', at: { x: pole.x + .3, z: pole.z }, hold: 3, rank: 6, pose: 'work', run() { layers.cut('line', 'you'); audio.play('ui_off'); hud.note(layers.power.gen === 'ready' ? 'The farm goes dark. For ten seconds, then the generator starts' : 'The farm goes dark, and stays dark', 5); } }, layers.fibre.on && { id: 'splice', name: 'Open the splice box and cut the fibre', at: { x: pole.x - .3, z: pole.z }, hold: 2.5, rank: 6, pose: 'work', run() { layers.cut('fibre', 'you'); audio.play('ui_off'); hud.note('No trucks, and nothing they learn tonight gets out', 5); } }]);
  // the van and other cars
  hands.add(() => P.vehicle && M.phase === 'play' ? Math.abs(P.vehicle.speed) < 3 && { id: 'out', name: 'Get out', hold: 0, rank: 3, run: () => P.exit() } : null);
  foot(() => { const p = P.pos, back = van.doors[2].getWorldPosition(a); if (Math.hypot(back.x - p.x, back.z - p.z) < 1.9 && van.health > 0 && ctx.brain.phase !== 'contact') return { id: 'gear', name: 'Go through your gear', at: { x: back.x, z: back.z }, hold: 0, rank: 6, run: () => M.openVan(true) }; const v = vehicles.near(p, 2.1); /* the same words as VEHICLES' own offer: said once, and always first */ return v && v.root.visible && !v.dead && !v.driver && v.K?.drive !== false && !v.K?.trailer ? { id: 'car', name: v.name ? 'Drive ' + v.name : 'Get in', at: v.pos, hold: 0, rank: 5.8, run() { P.enter(v); M.deck = false; ctx.signal.set('deck', false); } } : null; });

  // ---------------------------------------------------------------- once a frame, while you play
  let lit = -1; const DEAF = [], sees = [{ id: 'mast', x: O.relay.x, z: O.relay.z, live: true }, { id: 'uav', x: 0, z: 0, live: false }], state = { player: P, marks: [], units: [], drone: {}, view: {}, hacks: [] };
  M.update = dt => {
    const S = ctx.signal, B = ctx.brain; M.time += dt; if (doorHeads.length) { for (const e of doorHeads) { const i = B.signs?.findIndex(q => q.kind === 'broken' && Math.abs(q.x - e.x) < .1 && Math.abs(q.z - e.z) < .1) ?? -1; if (i >= 0) B.signs.splice(i, 1); } doorHeads.length = 0; } if (M.time < 8 && B.signs) B.signs.length = 0; /* what lies about from the last evening while the farm is put up again is no sign of you (door heads, swept walls) */ clock.update(dt); weather.update(dt, clock.hour); layers.update(dt); crew.update(dt); jobs.update(dt); rest.update(dt); watch.update(dt); way.update(dt); spots.update(dt); answers.update(dt); teach.update(dt); M.pace = slowT > 0 ? .35 : 1; if (slowT > 0) slowT -= dt; saves.update(dt); if (saveSoon > 0 && (saveSoon -= dt) <= 0 && B.phase !== 'contact') saves.make(M.where?.(P.pos) || '', 'layer'); if (Math.abs(clock.t - lit) > .004) { lit = clock.t; gfx.setTime?.(clock.hour, clock.day); } if (!P.alive && M.drone) fly(); ctx.dt = dt;
    if (M.over > 0 && (M.over -= dt) <= 0) return finish(M.end);
    // hands, keys, kit
    if (P.alive && !M.riding && !M.held) {
      if (M.drone) { if (input.hit('use')) { fly(); input.flush(); } if (input.hit('thermal')) gfx.view.thermal = gfx.view.thermal > .5 ? 0 : 1; }
      else { sheet.keys(dt); if (!P.vehicle) { if (input.hit('binos') && M.items.includes('binos')) P.holding = P.holding === 'binos' ? null : 'binos'; if (P.holding && P.holding !== 'deck' && !['dazzle', 'oven', 'lrf'].includes(P.holding) && (P.holding !== 'map' || !hud.held) && (input.aim || input.fire)) P.holding = null; } }
      wheel.step(dt); M.load.quick.forEach((id, i) => { if (input.hit('kit' + (i + 1))) useKit(id); }); field.step(dt);
      if (input.hit('dark')) { const any = WORN.some(id => S.on.has(id)) || S.on.size; if (any || field.on.size) { M.ran = WORN.filter(id => S.on.has(id)); S.dark(); field.on.clear(); M.deck = false; if (P.holding === 'deck') P.holding = null; if (M.drone) fly(); hud.note('Everything off'); } else { for (const id of M.ran?.length ? M.ran : ['smart', 'visor']) if (S.has(id)) S.set(id, true); if (S.rf) hud.note('Devices back on'); } }
      if (P.holding === 'map') { P.aim = 0; }
    }
    const pilot = M.drone || M.riding; vehicles.update(dt); if (M.drone) { const R = ctx.drones.recon, I = R.input; I.x = input.move.x; I.z = -input.move.y; I.y = (input.is('jump') ? 1 : 0) - (input.is('crouch') ? 1 : 0); I.yaw = I.pitch = 0; if (R.active) { R.yaw = wrap(R.yaw - input.look.x); R.pitch = clamp(R.pitch - input.look.y, -1.5, .3); } else fly(); }
    if (!pilot) hands.step(dt); else { hands.stop(); hud.prompt(''); input.nearUse = false; } if (M.phase !== 'play') return;
    P.mud = S.mud; P.update(dt, pilot ? idle : M.held ? held.input : M.pin > 0 ? caught(dt) : input); ride.steer(dt); held.update(dt); held.after(dt); told.update(dt); homeward.update(dt);
    // what gives you away
    const sig = S.signature({ speed: P.vehicle ? 0 : P.speed, stance: clamp(P.crouch * .5 + P.prone), biome: ctx.forest.biome?.(P.pos.x, P.pos.z)?.id }), shadow = ctx.forest.canopy?.(P.pos.x, P.pos.z) || 0, W = brainView; W.x = P.pos.x; W.y = P.pos.y; W.z = P.pos.z; W.eye = P.vehicle ? (P.vehicle.K?.seat?.y ?? .8) + .66 : P.eye.y - P.pos.y; W.stance = clamp(P.crouch * .5 + P.prone); W.speed = P.speed; { const l = gfx.skyLight?.(P.pos.x, P.pos.y + 1, P.pos.z)?.level; W.light = typeof l === 'number' ? l : (gfx.setTime ? clock.light() : .9) * (1 - shadow * .5) - (site.indoor(P.pos.x, P.pos.y + 1, P.pos.z) || 0) * .3; } W.heat = sig.heat; W.seen = sig.seen; W.truce = !!P.body?.truce || told.up; W.down = !!P.body?.down; W.alive = P.alive; if (P.vehicle) { car.x = P.pos.x; car.z = P.pos.z; car.speed = P.vehicle.speed; W.vehicle = car; } else W.vehicle = null;
    const bird = ctx.drones.get('uav'); sees[0].live = layers.mast.on; sees[1].live = !!bird?.u.alive && layers.mast.on && !bird.u.blind; if (bird) { sees[1].x = bird.pos.x; sees[1].z = bird.pos.z; } for (const q of S.update(dt, W, M.time < 90 && Math.hypot(P.pos.x - S0.x, P.pos.z - S0.z) < 30 ? DEAF : sees)) B.bearing(q); /* beside the van, first minute: the hill stands between, time to read the line and press X */
    if (P.vehicle && (M.engineT -= dt) < 0) { M.engineT = 1.6; if (P.vehicle.running && !P.vehicle.electric) tell(P.pos.x, P.pos.y, P.pos.z, 'engine', P.noise); else if (P.speed > 3) tell(P.pos.x, P.pos.y, P.pos.z, 'engine', 30); }
    B.update(dt, W); bodies.update(dt); ctx.drones.update(dt, P.pos); if (M.riding) ride.look(dt); else if (pilot && M.drone) { ctx.drones.recon.camera(camera); camera.fov = damp(camera.fov, 62, 12, dt); camera.updateProjectionMatrix(); camera.updateMatrixWorld(); }
    site.update(dt); gate(); ram(dt); field.update(dt); herd.update(dt); for (let i = things.length - 1; i >= 0; i--) if (!things[i](dt)) things.splice(i, 1); support(dt); tagging(dt);
    guns.update(dt); if (!pilot) sheet.update(dt); if (M.phase === 'play') { orders(); screen(dt); } sound(dt); };

  // PLAYER's body takes hits by itself; the old rule is for a player without one.
  if (!P.hit) P.target.onHit = h => { const k = { head: 2.2, body: 1, limb: .55 }[h.part] || 1; P.hurt(h.damage / 100 * k * HURT[M.difficulty ?? 1], { x: P.pos.x - h.dir.x * 30, y: P.pos.y, z: P.pos.z - h.dir.z * 30 }, h.dir); };

  // The barrier across the road stops a car, unless you hit it hard enough.
  const boom = site.solids, bar = []; { const [x0, z0, x1, z1] = site.gate.arm; for (let i = 0; i <= 14; i++) bar.push({ x: x0 + (x1 - x0) * i / 14, z: z0 + (z1 - z0) * i / 14, r: .24, top: terrain.height(x0, z0) + 1.15, kind: 'metal' }); }
  site.solids = (x, z, r, out = []) => { boom(x, z, r, out); if (site.gate.t < .45 && !site.gate.broken && Math.hypot(site.gate.x - x, site.gate.z - z) < r + 8) for (const s of bar) if (Math.hypot(s.x - x, s.z - z) < r + .3) out.push(s); return out; };
  function gate() { const G = site.gate; if (G.open || G.broken || !P.vehicle) return; const v = P.vehicle; if (v.lastHit > .2 && Math.hypot(v.pos.x - G.x, v.pos.z - G.z) < 11 && v.wasFast > answers.gateHolds) { G.broken = true; site.openGate(true); tell(G.x, v.pos.y, G.z, 'impact', 160); ctx.enemyFx?.sparks?.(G.x, v.pos.y + 1, G.z, 24, 0, .5, 0, 7); } v.wasFast = Math.max(Math.abs(v.speed), (v.wasFast || 0) - 12 * ctx.dt); }
  function ram(dt) { if (ctx.matter?.on) return; /* JOINS: VEHICLES strike people themselves (vehicles/matter.js folk), once, with the true weight; this is for a world without matter */ const v = P.vehicle; if (!v || Math.abs(v.speed) < 3.5) return; const s = Math.sin(v.yaw), c = Math.cos(v.yaw), K = v.K.box; for (const u of ctx.brain.units) { if (!u.alive || u.K.fly || u.K.fixed) continue; const dx = u.x - v.pos.x, dz = u.z - v.pos.z; if (dx * dx + dz * dz > 20) continue; const lx = dx * c - dz * s, lz = dx * s + dz * c; if (Math.abs(lx) > K.x + .3 || lz < K.z0 - .4 || lz > K.z1 + .3 || M.time - (u.ramT || -9) < .6) continue; u.ramT = M.time; dir.set(-s * Math.sign(v.speed), .25, -c * Math.sign(v.speed)); if (u.K.person) { ctx.brain.hit(u, { damage: Math.abs(v.speed) * 15, dir }); audio.play('hit_body', { pos: v.pos }); hud.hit({ kill: !u.alive }); } v.push(-dir.x * 700, 0, -dir.z * 700); } }

  // Four more men up the west road
  function support(dt) {
    for (let i = M.coming.length - 1; i >= 0; i--) { const q = M.coming[i]; q.t -= dt; const r = road(1).slice().reverse(); if (!q.v && q.t < 62) { const v = trucks.find(t => !t.root.visible) || null; if (!v) { M.coming.splice(i, 1); continue; } q.v = v; const p = r[1], n = r[6]; v.root.visible = true; v.place(p.x, p.z, Math.atan2(-(n.x - p.x), -(n.z - p.z))); v.lights(true); v.follow(r.slice(1), 13, { done: () => { q.in = true; } }); }
      if (q.v && !q.in && way.stops(q.v)) { q.in = true; q.v.stop?.(); events.emit('radio', { who: 'Four', text: 'The road is gone. We walk from here.', voice: true }); }
      if (q.v && (q.in || q.v.dead || q.t < -45)) { const v = q.v; M.coming.splice(i, 1); if (v.dead && !q.in) continue; for (let k = 0; k < q.n; k++) { const d = v.doors[k % v.doors.length].getWorldPosition(a), u = ctx.brain.addUnit({ kind: 'guard', name: 'Four-' + ['One', 'Two', 'Three', 'Four'][k % 4], x: d.x, z: d.z, yaw: v.yaw }); if (site.routes[k % site.routes.length]) { u.route = site.routes[k % site.routes.length].pts; } person(u); if (!u.person) { ctx.brain.units.splice(ctx.brain.units.indexOf(u), 1); break; } audio.play('car_door', { pos: d }); } } } }

  // With the visor on, whoever you look at for a moment gets a name.
  function tagging(dt) {
    const S = ctx.signal; if ((M.tagT -= dt) > 0) return; M.tagT = .15; const mark = input.is('tag'), on = S.on.has('visor'); if (!on && !(S.on.has('smart') && P.scoped)) return; if (M.drone) return; const c = camera.position; camera.getWorldDirection(dir); const w = makeSight(), reach = P.holding === 'binos' || P.scoped ? 700 : mark ? 420 : 150;
    for (const u of ctx.brain.units) { if (!u.alive || u.tagged) continue; const y = u.y + (u.K.person ? 1.3 : u.kind === 'sentry' ? .8 : 0), dx = u.x - c.x, dy = y - c.y, dz = u.z - c.z, d = Math.hypot(dx, dy, dz); if (d > reach || (dx * dir.x + dy * dir.y + dz * dir.z) / d < (P.scoped || P.holding === 'binos' ? .9985 : mark ? .992 : .94)) { u.lookK = 0; continue; } if (w.sight(c.x, c.y, c.z, u.x, y, u.z) > .6) continue; u.lookK = (u.lookK || 0) + (mark ? .5 : .16); if (u.lookK >= .45) { u.tagged = true; events.emit('tag', { unit: u, by: 'visor' }); audio.play('ui_tag', { gain: .4 }); } } }
  let world = null; const makeSight = () => world ||= makeWorld(ctx);

  // The smart scope: range by laser, drop from the round's own flight, lead from how they move.
  const sol = { range: 0, drop: 0, lead: 0, time: 0, wind: 0, name: '', ok: false }; let solT = 0; function solve(dt) {
    if ((solT -= dt) > 0 && sol.unit?.alive !== false) { if (sol.unit) track(sol.unit); return sol; } solT = .12; const c = camera.position; camera.getWorldDirection(dir); let best = null, k0 = Math.cos(camera.fov * .0087 * .55); for (const u of ctx.brain.units) { if (!u.alive || u.K.fixed) continue; const y = u.y + (u.K.person ? 1.25 : u.kind === 'sentry' ? .6 : 0), dx = u.x - c.x, dy = y - c.y, dz = u.z - c.z, d = Math.hypot(dx, dy, dz), k = (dx * dir.x + dy * dir.y + dz * dir.z) / d; if (k > k0 && makeSight().sight(c.x, c.y, c.z, u.x, y, u.z) < .9) { k0 = k; best = u; } }
    sol.unit = best; if (best) track(best); else { const d = P.cast(c, dir, 900); sol.name = ''; sol.ok = d < 895; sol.range = sol.ok ? d : 0; const s = guns.solve(P.weapon, Math.max(20, d)); sol.drop = sol.ok ? s.angle : 0; sol.time = s.time; sol.lead = 0; } return sol; }
  function track(u) { const c = camera.position, d = Math.hypot(u.x - c.x, u.y + 1 - c.y, u.z - c.z), s = guns.solve(P.weapon, Math.max(20, d)), fx = dir.x, fz = dir.z, l = Math.hypot(fx, fz) || 1, m = u.body?.vel, vx = m ? m.x : u.out.moveX, vz = m ? m.z : u.out.moveZ; sol.name = u.name; sol.ok = true; sol.range = d; sol.drop = s.angle; sol.time = s.time; sol.lead = Math.atan2((vx * -fz / l + vz * fx / l) * s.time, d); }

  let seeT = 0, seesMast = false; const hypot3 = (e, m, y) => Math.hypot(m.x - e.x, y - e.y, m.z - e.z) || 1, shells = () => (P.ammo?.at20 ?? 1) + (P.spare?.at20 ?? 0);
  function orders() {
    const far = Math.hypot(P.pos.x - site.plan.x, P.pos.z - site.plan.z), done = M.drive || !O.server.alive; let t; /* PLAYTEST: the line on the screen is true for where you stand: on foot nobody drives, and the 20 does nothing from behind a hill */ const big = M.items.includes('at20') && shells() > 0; if (big && layers.mast.on && (seeT -= ctx.dt || .016) < 0) { seeT = .7; const e = P.eye, m = O.relay, y = (m.y0 ?? m.y) + 8; seesMast = far < 620 && (ctx.forest.sight?.(e.x, e.y, e.z, m.x, y, m.z) || 0) < .6 && !(terrain.ray(e.x, e.y, e.z, (m.x - e.x) / hypot3(e, m, y), (y - e.y) / hypot3(e, m, y), (m.z - e.z) / hypot3(e, m, y), hypot3(e, m, y) - 6) > 0); }
    if (layers.mast.on) t = big && seesMast ? 'There is the mast. The 20 will do it from here' : far > 260 ? `${P.vehicle ? 'Drive' : 'Go'} down to the farm and take WARDEN\'s mast` : big ? 'Take the mast down. The 20 will do it from anywhere you can see it' : 'Get to the mast in the yard and set a charge'; else if (!done) t = 'Get into the steel box by the mast and pull the drive from the rack'; else t = P.vehicle ? 'Get clear of the farm. Any road' : 'Get clear of the farm. On foot, or in any car'; /* PLAYTEST: the slow way, said while it runs */ if (layers.mast.on && !layers.power.on) { const n = Math.ceil(layers.mast.battery / 60); t = `The farm is dark. The mast's battery is empty in ${n < 2 ? 'a minute' : n + ' minutes'}: keep the power out and wait, or set the charge`; } hud.objective(t);
    if (!layers.mast.on && done && far > 330 && !M.over && P.alive) { M.over = 1.4; M.end = { win: true, title: !P.vehicle ? 'You walked out' : P.vehicle === van ? 'You drove home' : `You drove off ${/quad|tractor/.test(P.vehicle.name) ? 'on' : 'in'} ${P.vehicle.name || 'a truck'}` }; audio.sting('done'); audio.music('off'); }
    const m = state.marks; m.length = 0; if (layers.mast.on) m.push({ pos: { x: O.relay.x, y: O.relay.y + 14, z: O.relay.z }, label: 'Mast' }); if (!done) m.push({ pos: O.server, label: 'Server' }); if (!P.vehicle && Math.hypot(van.pos.x - P.pos.x, van.pos.z - P.pos.z) > 25) m.push({ pos: van.pos, label: 'Van' });
  }
  function screen(dt) {
    const S = ctx.signal, B = ctx.brain, R = ctx.drones.recon, visor = S.on.has('visor'), Q = state; Q.meter = B.meter; Q.units = B.units; Q.fix = S.fix; Q.rf = S.rf; Q.relay = layers.mast.on; Q.vehicle = P.vehicle; const bird = ctx.drones.get('uav'); Q.uav = bird ? { alive: bird.u.alive, blind: !!bird.u.blind, x: bird.pos.x, z: bird.pos.z } : null; Q.hacks = M.deck && !M.drone && !P.vehicle ? hacks() : []; hud.receiver = visor || jobs.tap > 0 || undefined;
    Q.view = null; if (M.drone && R.m) { const p = R.m.pos, d = Math.hypot(p.x - P.pos.x, p.z - P.pos.z); Q.view = { x: p.x, y: p.y, z: p.z, yaw: R.yaw }; Object.assign(Q.drone, { battery: R.battery, link: clamp(1.25 - d / 520), alt: p.y - terrain.height(p.x, p.z), speed: R.m.vel.length(), tagged: R.tagged }); if (d > 640) { fly(); hud.note('Lost the link. It is coming back'); } }
    const smart = P.scoped && P.weapon === 'smart' && S.on.has('smart'); Q.solution = smart ? solve(dt) : null; mode.digital = visor || M.deck || M.drone; mode.scope = P.scoped ? smart ? 'smart' : 'glass' : null; mode.binos = P.holding === 'binos'; mode.drone = M.drone; mode.vehicle = !!P.vehicle; mode.map = P.holding === 'map'; let ch = false; for (const k in mode) if (mode[k] !== was[k]) { was[k] = mode[k]; ch = true; } if (ch) hud.setMode({ ...mode }); hud.setPad?.(input.pad); hud.update(dt, Q); }
  const mode = {}, was = {}; M.modeReset = () => { for (const k in was) delete was[k]; };
  const ear = { pos: camera.position }; let musicT = 0; function sound(dt) {
    const B = ctx.brain; ear.yaw = Math.atan2(camera.matrixWorld.elements[8], camera.matrixWorld.elements[10]); ear.inside = P.vehicle ? .75 : (site.indoor(P.pos.x, P.pos.y + 1, P.pos.z) || 0) * .6; ear.wind = .45; ear.effort = clamp((P.speed - 4) / 2) * (P.vehicle ? 0 : 1); ear.aim = P.aim; ear.steady = !!P.steady; ear.health = P.health; ear.alive = P.alive; ear.quiet = false; audio.update(dt, ear);
    if ((musicT -= dt) < 0) { musicT = 1; if (P.alive && !M.over) { const near = Math.hypot(P.pos.x - site.plan.x, P.pos.z - site.plan.z) < 300; audio.music(B.phase === 'contact' || B.alert >= 3 ? 'hunted' : B.alert > 0 || near ? 'watched' : 'calm'); } } }

  // ---------------------------------------------------------------- back to a checkpoint: the same evening, as it stood
  M.restore = c => {
    const d = c.d, kept = saves.list.slice(); M.loading = true; M.seed = d.seed; M.difficulty = Math.min(M.difficulty ?? d.difficulty, d.difficulty); M.way = d.way; M.items = d.items; M.load = d.load; M.setup(); saves.list.length = 0; saves.list.push(...kept); dossier.tonight = { ...d.tonight }; if (d.log) hud.loadLog?.(d.log); while (saves.list.length && saves.list[saves.list.length - 1].t > d.time + .01) saves.list.pop(); if (!saves.list.length) saves.list.push(c);
    try {
      clock.load(d.clock); weather.load?.(d.weather); layers.load(d.layers); story.load(d.story); M.time = d.time; M.counts = d.counts; M.drive = d.drive; ctx.signal.equip(M.items); ctx.kit?.restore?.(d.kit); if (d.mud) try { ctx.signal.mud = d.mud; } catch { ctx.signal.applyMud(); } for (const id of d.on || []) ctx.signal.set?.(id, true);
      if (site.restore) site.restore(d.objectives, d.gate); else { for (const k in d.objectives) if (!d.objectives[k]) site.destroy(k, { x: 1, y: 0, z: .4 }); if (d.gate.open) { site.openGate(true); site.gate.broken = d.gate.broken; } }
      layers.load(d.layers); if (!layers.mast.on) ctx.brain.relayDown(); if (d.cars.length > vehicles.list.length) M.spareTruck('pickup'); d.cars.forEach((q, i) => { const v = vehicles.list[i]; if (!v) return; if (v.restore) v.restore(q); else { v.place(q.x, q.z, q.yaw); v.health = q.health; v.dead = q.health <= 0; } v.root.visible = q.seen ?? v.root.visible; });
      const B = ctx.brain, U = B.units, has = new Map(U.map(u => [u.id, u])); for (const q of d.units) { let u = has.get(q.id); if (!u) { if (q.kind === 'camera') continue; u = B.addUnit({ id: q.id, name: q.name, kind: q.kind, x: q.x, z: q.z, yaw: q.yaw, post: q.post }); if (u.K.person) person(u); } has.delete(q.id); u.tagged = q.tagged; u.on = q.on; u.found = q.found; u.hp = q.hp; if (u.K.fixed) { if (!q.alive) u.alive = false; continue; } u.x = q.x; u.z = q.z; u.y = Math.max(terrain.height(q.x, q.z), site.floor?.(q.x, q.z) ?? -1e9) + (u.K.fly && q.alive ? u.K.fly : 0); u.yaw = q.yaw; if (q.post && !u.route) u.post = q.post;
        if (u.person) { u.person.root.position.set(u.x, u.y, u.z); u.person.root.rotation.set(0, u.yaw, 0); } if (q.gone) crew.retire(u); if (!q.alive || q.asleep) { u.alive = !!(q.alive && q.asleep && B.takedown); u.asleep = q.asleep; u.vitals = false; u.found = q.found; if (u.person) { u.person.die({ x: 0, y: 0, z: 0 }); for (let i = 0; i < 40; i++) u.person.update(.05); } else ctx.drones.down(u.id, 'jam'); } }
      for (const u of has.values()) { if (u.kind === 'camera') continue; const i = U.indexOf(u); if (i >= 0) U.splice(i, 1); if (u.person) { u.person.root.visible = false; u.person.unit = null; } }
      if (B.load) B.load(d.brain); else { Object.assign(B.mem, d.brain.mem, { spots: [], reinT: undefined, rf: undefined }); if (d.brain.alert) B.state.alert = d.brain.alert; } try { ctx.matter?.load?.(d.matter || undefined); } catch (e) { console.error('matter did not come back', e); } settle(); M.jobs?.load?.(d.jobs); M.unpack?.(d.more);
      for (let i = 0; i < 80; i++) site.update(.05);
      const q = d.player, body = M.load.items.includes('ghillie') ? you.ghillie : you.plain; for (const k in you) you[k].root.visible = false; body.root.visible = true; body.revive(); P.spawn(q.x ?? q.pos?.x, q.z ?? q.pos?.z, q.yaw, body, { weapons: q.slots || [M.load.primary, M.load.sidearm, M.load.heavy].filter(Boolean), ghillie: M.load.items.includes('ghillie') }); if (P.restore) P.restore(q); else { Object.assign(P.ammo, q.ammo); Object.assign(P.spare, q.spare); P.health = Math.max(.35, q.health); P.pitch = q.pitch; P.stance = q.stance; if (q.weapon) P.equip(q.weapon); } if (d.car >= 0 && vehicles.list[d.car]) { d.seat && P.ride ? P.ride(vehicles.list[d.car], d.seat) : P.enter(vehicles.list[d.car]); vehicles.list[d.car].cab?.skip?.(); /* JOINS: you sit there already */ }
    } finally { M.loading = false; }
    M.phase = 'play'; M.over = 0; input.enable(true); input.flush(); input.lock(); hud.show?.(true); audio.reset?.(); gfx.cut(); ctx.forest.instant = true; M.settle = .8; events.emit('restored', { label: c.label });
  };
  M.back = c => { M.closeBook = null; ctx.fade(.7, () => { try { M.restore(c); } catch (e) { console.error('that moment did not come back', e); M.loading = false; M.setup(); M.openVan(false); } }); };

  function finish(r) {
    const seen = story.why.length > 0 || hud.log.alert >= 2, o = { fibre: layers.remembers, seen, gain: GAIN[M.difficulty], plate: !!rest.van.ever }, back = r.win ? [] : saves.offers(), open = back.length > 0, wrote = M.phase === 'end' ? null : dossier.close(o, open); store.set('seen', 1);
    // Lost, and there is a way back: nothing is written down before you leave the evening for good.
    if (M.phase !== 'end') M.closeBook = open ? () => { M.closeBook = null; dossier.close(o); } : null; const leave = f => () => { M.closeBook?.(); f(); }; if (r.win) saves.forget(); M.first = false;
    M.phase = 'end'; input.enable(false); input.unlock(); P.holding = null; if (M.drone) fly(); M.modeReset(); gfx.view.zoomMask = 0; audio.reset?.(); hud.end({ ...r, pending: open, items: M.items, time: M.time, relay: !layers.mast.on, server: M.drive, story: story.best(11), why: story.why.slice(0, 5), seed: M.seed, wrote: wrote?.wrote, news: wrote ? wrote.news || [] : undefined, newsWhy: wrote?.why }, { onSame: leave(() => again(M.way)), onNew: leave(() => { M.newDay(); again(M.way); }), onTitle: ctx.toTitle && leave(() => ctx.fade(1, () => { M.quit(); ctx.toTitle(); })), saves: back, onBack: c => M.back(c) });
  }
  function again(way) { ctx.fade(.8, () => { M.setup(); M.way = way; if (P.vehicle) P.vehicle = null; M.openVan(false); }); }
  M.again = again; return M;
}
