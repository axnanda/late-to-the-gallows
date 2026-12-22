// You. This file only joins the parts, in the right order once a frame: legs (player/move.js), body (body.js through player/hurt.js), hands and verbs (player/work.js, hands.js),
// weapon (player/weapon.js, GUNS), head (player/head.js), camera. What others may call is listed in wiring notes; everything they need is a field of P.
import * as THREE from 'three';
import { createMove, loadOf, clamp, lerp, wrap, GROUND } from './player/move.js'; import { createLiteWalker } from './player/walk-lite.js'; import { createHead } from './player/head.js'; import { createLamp } from './player/lamp.js'; import { createHurt } from './player/hurt.js'; import { createBands } from './player/band.js'; import { createWeapon, WEAPONS, RELIEF } from './player/weapon.js'; import { createWork } from './player/work.js'; import { createHands } from './player/hands.js'; import { createTraces } from './player/traces.js';
export { WEAPONS };
const V = () => new THREE.Vector3(), damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), FOV = 62;
const ONTO = { stone: 'rock', ground: 'ground', concrete: 'concrete', dirt: 'dirt', hay: 'hay', straw: 'hay' };
export function createPlayer(ctx) {
  const { camera, terrain, events } = ctx, pos = V(), vel = V(), eye = V(), dir = V(), tmp = V(), tmp2 = V(), head = V(), camPos = V(), seat = V(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), eu = new THREE.Euler(0, 0, 0, 'YXZ'), solids = [], idle = { x: 0, y: 0 };
  const P = { pos, vel, yaw: 0, pitch: 0, bodyYaw: 0, crouch: 0, prone: 0, stance: 'stand', first: true, side: 1, aim: 0, health: 1, alive: true, vehicle: null, person: null, weapon: null, slots: [], ammo: {}, spare: {}, cool: 0, reload: 0, kick: 0, sway: 0, breath: 1, speed: 0, noise: 0, step: 0, suppressed: 0, lastHurt: 99, ghillie: false, mud: 0, wet: 0, canAct: true, camDir: dir, eye,
    mode: 'walk', lean: 0, wind: 1, load: loadOf(14), water: 0, hands: 2, busy: false, headUnder: false, hidden: null, playingDead: false, dragging: null, carrying: 0, prompt: null, self: { on: 0, k: 0 }, treating: null, still: 0, holding: null, camOff: false,
    gunIn: { yawRate: 0, pitchRate: 0, vx: 0, vz: 0, speed: 0, run: false, stance: 0, lean: 0, bob: { x: 0, y: 0, phase: 0 }, land: 0, wind: 1, breath: 0, steady: false, hands: 2, fx: null, load: null, mode: 'walk', wet: 0 }, gunOut: { pitch: 0, yaw: 0, roll: 0, x: 0, y: 0, z: 0, fov: 0, slow: 1, kickYaw: 0, kickPitch: 0 } };
  const set = () => ctx.settings || idle, opt = (k, d) => { const v = set()[k]; return v === undefined || v === null ? d : v; };

  // ---- the ground, the walls and the water as the legs ask for them
  // under a road slab or a bridge the ground is the bed, on it the slab
  const soil = (x, z, y = pos.y) => { const d = terrain.height(x, z); if (!terrain.bed || y > d - .5) return d; const b = terrain.bed(x, z); return b < d - .5 && Math.hypot(x - pos.x, z - pos.z) < 6 ? b : d; };
  P.ground = (x, z) => { return Math.max(soil(x, z), ctx.site?.floor?.(x, z, pos.y + .6) ?? -Infinity, ctx.places?.floor?.(x, z, pos.y + .6) ?? -Infinity); };
  const boxPush = (at, r, y) => { let hit = !!ctx.site?.push?.(at, r, y); for (const v of ctx.vehicles?.list || []) { if (!v.root.visible || v === P.vehicle) continue; const c = Math.cos(v.yaw), n = Math.sin(v.yaw), dx = at.x - v.pos.x, dz = at.z - v.pos.z, B = v.K.box, mid = (B.z0 + B.z1) / 2, lx = dx * c - dz * n, lz = dx * n + dz * c - mid, px = B.x + r - Math.abs(lx), pz = (B.z1 - B.z0) / 2 + r - Math.abs(lz); if (px > 0 && pz > 0) { let ox = 0, oz = 0; if (px < pz) ox = Math.sign(lx) * px; else oz = Math.sign(lz) * pz; at.x += ox * c + oz * n; at.z += -ox * n + oz * c; hit = true; } } return hit; };
  const near = (x, z, r, out) => { ctx.forest?.solids?.(x, z, r, out); ctx.stones?.solids && !ctx.forest?.joined && ctx.stones.solids(x, z, r, out); ctx.matter?.on === false || ctx.matter?.solids?.(x, z, r)?.forEach?.(s => out.push(s)); return out; };
  const lite = createLiteWalker({ height: P.ground, solids: near, push: boxPush }); let wasFlat = false, padFlat = false, real = null, brushAt = -1, brushK = 0;
  const world = {
    get walker() { const M = ctx.matter; if (!real && M?.phys?.walker && M.on !== false) { try { real = wrapWalker(M.phys.walker({ r: .28, mass: 85, actor: M.actors?.player })); real.teleport(S.pos.x, S.pos.y, S.pos.z); } catch (e) { console.warn('walker', e); real = lite; } } return real || lite; },
    height: (x, z) => soil(x, z), wet: () => ctx.weather?.now?.wet ?? ctx.state?.wet ?? 0, level: (x, z) => ctx.water?.level?.(x, z), flow: (x, z, o) => ctx.water?.flow?.(x, z, o),
    surface(x, z) { const s = terrain.surface(x, z); if (s !== 'leaves') return s; const f = ctx.forest?.biome?.(x, z)?.floor; return GROUND[f] ? f : s; },
    brush(x, z) { const k = Math.floor(x * 2) * 4099 + Math.floor(z * 2); if (k === brushAt) return brushK; brushAt = k; solids.length = 0; ctx.forest?.solids?.(x, z, .5, solids); let n = 0; for (const s of solids) if (s.soft) n += clamp(1.3 - Math.hypot(s.x - x, s.z - z) / (s.r + .5)); return brushK = clamp(n); },
    roof: (x, y, z, max) => cast(tmp.set(x, y, z), tmp2.set(0, 1, 0), max), room: (x, y, z, dx, dz, max) => cast(tmp.set(x, y, z), tmp2.set(dx, 0, dz), max),
    drop(x, z, y) { const M = ctx.matter; if (real && real !== lite && M?.phys?.cast) { const h = M.phys.cast(x, y, z, 0, -1, 0, 3.5, M.phys.GROUPS?.walk, real.body), g = soil(x, z, y); return h ? Math.max(g, y - h.t) : y - g < 3.5 ? g : null; } return lite.stand(x, z, y); },
  };
  // MATTER's walker says what it stands on by material; the legs know kinds of ground.
  // A sill, a stair, a log: when something low stops you, the foot finds the top of it (the controller's own auto step misses many of them).
  function stepUp(w, v, dt, r, x0, z0) { const sp = Math.hypot(v.x, v.z); if (sp < .3 || !r.grounded || !r.wall) return; const dx = v.x / sp, dz = v.z / sp, got = (r.pos.x - x0) * dx + (r.pos.z - z0) * dz; if (got > sp * dt * .5) return; const M = ctx.matter, ox = r.pos.x + dx * .34, oz = r.pos.z + dz * .34, y = r.pos.y, h = M.phys.cast(ox, y + .52, oz, 0, -1, 0, .5, M.phys.GROUPS.walk, w.body); if (!h || h.n.y < .7) return; const top = y + .52 - h.t; if (top < y + .03 || top > y + .43 || h.o?.kind === 'actor') return; const free = M.phys.cast(r.pos.x, y + 1, r.pos.z, 0, 1, 0, Math.max(.2, w.height - 1 + top - y), M.phys.GROUPS.walk, w.body); if (free) return; w.teleport(r.pos.x + dx * .06, top + .004, r.pos.z + dz * .06); r.pos.x = w.pos.x; r.pos.y = w.pos.y; r.pos.z = w.pos.z; r.grounded = true; w.grounded = true; r.wall = null; }
  // People and robots stand in your way; you shoulder past them a little, they do not go through you.
  const bodies = []; function others(w, r) { bodies.length = 0; const B = ctx.brain; if (!B) return; B.solids?.(r.pos.x, r.pos.z, 1, bodies); for (const u of B.units || []) if (u.alive && u.person && u !== P.dragging && !u.grabbed && !u.K?.machine && Math.abs(u.x - r.pos.x) < 1 && Math.abs(u.z - r.pos.z) < 1) bodies.push({ x: u.x, z: u.z, y: u.y, r: .2 }); let px = 0, pz = 0; for (const o of bodies) { if (o.y !== undefined && Math.abs(o.y - r.pos.y) > 1.5) continue; const dx = r.pos.x - o.x, dz = r.pos.z - o.z, d = Math.hypot(dx, dz), m = o.r + .26; if (d < m && d > 1e-4) { const k = Math.min(.05, m - d) / d; px += dx * k; pz += dz * k; } } if (px || pz) { w.teleport(r.pos.x + px, r.pos.y, r.pos.z + pz); r.pos.x = w.pos.x; r.pos.z = w.pos.z; } }
  function wrapWalker(w) { const mv = w.move; w.move = (v, dt, o) => { const x0 = w.pos.x, z0 = w.pos.z, r = mv(v, dt, o); stepUp(w, v, dt, r, x0, z0); others(w, r); if (r.on !== 'ground' && !GROUND[r.on]) { const m = ctx.matter.materials?.[r.on] || ctx.matter.data?.materials?.get?.(r.on); r.on = ONTO[r.on] || (m?.tags?.has?.('metal') || /steel|iron|metal|tin|sheet/.test(r.on) ? 'metal' : m?.tags?.has?.('stone') ? 'rock' : 'wood'); } return r; }; return w; }
  const S = P.S = createMove(world, (n, d) => moved(n, d)), H = P.head = createHead();
  const cast = P.cast = (o, d, max, cars = true) => { let t = max; const g = terrain.ray(o.x, o.y, o.z, d.x, d.y, d.z, max); if (g > 0) t = Math.min(t, g); const s = ctx.site?.ray?.(o.x, o.y, o.z, d.x, d.y, d.z, t); if (s) t = Math.min(t, s.t); const f = ctx.forest?.ray?.(o.x, o.y, o.z, d.x, d.y, d.z, t); if (f) t = Math.min(t, f.t); const m = ctx.matter?.ray?.(o.x, o.y, o.z, d.x, d.y, d.z, t, { glass: false }); if (m && !m.thing?.held) t = Math.min(t, m.t); if (cars) for (const v of ctx.vehicles?.list || []) if (v !== P.vehicle && v.root.visible) { const h = v.hit(o.x, o.y, o.z, d.x, d.y, d.z, t); if (h) t = Math.min(t, h.t); } return t; };
  // What the middle of the screen is really on, people and machines included.
  P.aimAt = (o, d, max) => { let t = cast(o, d, max); for (const q of ctx.targets || []) if (q !== P.target) { const h = q.hit(o.x, o.y, o.z, d.x, d.y, d.z, t); if (h && h.t < t) t = h.t; } return t; };

  // ---- what the legs report
  const noise = P.makeNoise = (r, kind = 'foot', at = pos) => { if (r > .5) ctx.brain?.noise?.({ x: at.x, y: (at.y ?? pos.y) + .5, z: at.z, r, loud: r, kind, by: 'you' }); };
  function moved(n, d) {
    if (n === 'step') { events.emit('step', { ...d, pos, by: 'you' }); P.traces?.step(d); if (S.brush > .25) { ctx.forest?.brush?.(pos.x, pos.z, vel.x, vel.z); events.emit('brush', { pos, k: S.brush * clamp(S.speed / 4) }); } if (S.depth > .1) ctx.water?.splash?.(d.x, pos.y + S.depth, d.z, clamp(d.speed / 5)); }
    else if (n === 'land') { events.emit('land', { ...d, pos }); ctx.audio?.land?.(d.v); noise(clamp(d.v * 4, 4, 38), 'foot'); if (d.h > 2) { const r = P.fall(d.h, { roll: d.roll }); if (r !== 'fine') S.stand(1); } }
    else if (n === 'stumble') { H.trip(d.k, d.dir); noise(14, 'foot'); events.emit('stumble', { ...d, pos }); ctx.input?.rumble?.(.6, 160); hands.startle?.(d); }
    else if (n === 'slide') { events.emit('slide', { ...d, pos }); if (d.on) { noise(30, 'foot'); ctx.audio?.slide?.(); } }
    else if (n === 'vault') { events.emit('vault', { ...d, pos }); noise(d.up > 1.2 ? 14 : 11, 'foot'); P.body?.strain(d.up > 1.2 ? 4 : 1.5); if (P.body) P.body.S.wind = Math.max(0, P.body.S.wind - (d.up > 1.2 ? .12 : .05)); }
    else if (n === 'jump') { events.emit('jump', { pos }); ctx.audio?.jump?.(); if (P.body) P.body.S.wind = Math.max(0, P.body.S.wind - .05); }
    else if (n === 'stance') { events.emit('stance', { ...d, pos }); if (d.to === 2) ctx.audio?.prone?.(); }
    else if (n === 'splash') { ctx.water?.splash?.(pos.x, pos.y + S.depth, pos.z, d.k); events.emit('splash', { ...d, pos }); noise(6 + 14 * d.k, 'water'); }
    else if (n === 'rung') { ctx.audio?.move?.('climb', .6); noise(8, 'climb'); } else if (n === 'note') ctx.hud?.note?.(d.text, 2.6); else events.emit(n, { ...d, pos });
  }
  P.seize = (u, secs, others) => work.deeds.seize(u, secs, others);
  P.push = (x, z, y = 0) => S.push(x, z, y); P.goDown = () => { S.mode = 'down'; S.stand(2); P.aim = 0; weapon.equip(P.slots.find(s => s === 'pistol' || s === 'revolver')); }; P.getUp = () => { if (S.mode === 'down') S.mode = 'walk'; S.stand(1); };
  P.climb = c => S.climbOn(c, P.load);

  P.eyeAt = camPos; const hurt = P.hurtLink = createHurt(P, ctx), weapon = P.arms = createWeapon(P, ctx), work = P.work = createWork(P, ctx), hands = P.handwork = createHands(P, ctx); P.traces = createTraces(ctx); const bands = P.bands = createBands(P, ctx); const lamp = createLamp(P, ctx);
  P.offers = work.offers; P.pockets = work.pockets; P.equip = id => weapon.equip(id); P.startReload = () => weapon.reload(); P.fire = () => weapon.fire();

  P.spawn = (x, z, yaw, person, gear = { weapons: [] }) => {
    pos.set(x, terrain.height(x, z), z); vel.set(0, 0, 0); P.yaw = P.bodyYaw = yaw; P.pitch = -.06; P.person = person; P.alive = true; P.vehicle = null; P.mud = P.wet = 0; P.ghillie = !!gear.ghillie; P.first = true; P.holding = null; P.canAct = true; P.camOff = false; P.kick = P.suppressed = P.aim = P.speed = 0; P.lastHurt = 99; P.dragging = P.hidden = null; P.playingDead = false; P.dead = 0; P.leaving = false; P.hook = P.laid = null; lamp.reset(); P.traces.warm?.();
    S.place(x, pos.y, z); S.want = S.stance = 0; last.copy(pos); H.reset(); hurt.start(); P.health = 1; work.start(gear); hands.start?.(); bands.start(); P.traces.clear(); fresh = 0; weights(0); weapon.start(gear); ctx.matter?.phys?.need?.(x, z, 8);
  };
  // On a bed, a sled, a stretcher (MATTER's M.fit.lay): {thing, at(v), yaw()}. You lie on your back and go where it goes; any step and you are up. null: up.
  P.lay = l => { if (l) { work.stop('lie'); P.laid = { ...l, t: 0 }; S.want = 2; P.yaw = P.bodyYaw = l.yaw?.() ?? P.yaw; P.pitch = .7; } else if (P.laid) { const y = P.laid.yaw?.() ?? P.yaw; P.laid = null; pos.x += Math.cos(y) * .75; pos.z -= Math.sin(y) * .75; pos.y = P.ground(pos.x, pos.z); S.place(pos.x, pos.y, pos.z); last.copy(pos); S.want = 0; P.pitch = -.05; } events.emit('lie', { on: !!P.laid, thing: l?.thing }); };
  // Somebody else (a script, a door of the van, a hiding place) has put you somewhere: the legs start again from there.
  const moved_ = () => { if (pos.distanceToSquared(last) > 1e-6) { S.place(pos.x, pos.y, pos.z); last.copy(pos); H.reset(); } };
  const last = V(); let fresh = 0, told = false, lastVy = 0, lookX = 0, lookY = 0;
  // What you carry changes all the time: asked four times a second.
  function weights(dt) { if ((fresh -= dt) > 0) return; fresh = .25; const K = ctx.kit, n = K?.now; if (n && n.kg) { const L = P.load, m = ctx.matter?.hands; L.kg = n.kg + (m?.back?.mass || 0); L.bulk = n.bulk || 0; L.run = K.run; L.walk = K.walk; L.crouch = K.crouch; L.prone = n.crawl || .7; L.wind = K.wind; L.rest = K.restSecs; L.vault = n.climb?.vault || .72; L.climb = n.climb ? n.climb.ok !== false : L.kg < 32; L.noise = K.noise ? (v, st, g, b) => K.noise(v, st, g, b) : null; } else { const g = (P.ghillie ? 3 : 0) + (P.slots.includes('at20') ? 21 : 0) + P.slots.length * 1.6 + 10; Object.assign(P.load, loadOf(g + (ctx.matter?.hands?.back?.mass || 0))); } 
    bent();
  }
  // what mods, wishes and drugs of MATTER's language bend: boots, cloaks, pills
  function bent() {
    const M = ctx.matter, me = M?.actors?.player; if (!M?.value || !me) return; if (!told) { told = true; M.reads?.({ speed: 'you', breath: 'you', carry: 'you', noise: 'you', warmth: 'you', hurt: 'you' }); } const b = s => clamp(M.value(me, s, 1), .1, 10), L = P.load, n = b('noise'), f = L.noise, sp = b('speed'); L.run *= sp; L.walk *= sp; L.crouch *= sp; L.wind *= b('breath'); L.kg /= b('carry'); if (n !== 1 && f) L.noise = (...a) => f(...a) * n;
  }
  P.enter = v => { work.stop('enter'); v.stop?.(); v.route = null; P.vehicle = v; P.holding = null; P.aim = 0; v.driver = P; S.stand(0); P.crouch = P.prone = 0; P.yaw = v.yaw; P.pitch = -.08; P.person?.hold(null); weapon.back?.(); P.person?.wheel?.(v.wheelFit); if (v.cab?.enter) v.cab.enter('L').catch?.(() => {}); else ctx.gfx?.cut(); P.mode = 'seat'; events.emit('enter', { v }); };
  P.exit = (now = false) => {
    const v = P.vehicle; if (!v || P.leaving && !now) return; v.input.throttle = 0; v.input.steer = 0; v.input.hand = 1; const out = q => { P.leaving = false; if (P.vehicle !== v) return; v.driver = null; P.vehicle = null; if (q) pos.set(q.x, q.y, q.z); else { const d = v.doors?.[0]; if (d) { d.getWorldPosition ? d.getWorldPosition(tmp) : tmp.copy(d); pos.copy(tmp); } else pos.copy(v.pos).add(tmp.set(-Math.cos(v.yaw) * 1.7, 0, Math.sin(v.yaw) * 1.7)); boxPush(pos, .34, pos.y); pos.y = P.ground(pos.x, pos.z); } vel.set(0, 0, 0); S.place(pos.x, pos.y, pos.z); last.copy(pos); H.reset(); P.bodyYaw = P.yaw; P.mode = 'walk'; P.equip(P.weapon); if (!q) ctx.gfx?.cut(); events.emit('exit', { v }); };
    if (!now && v.cab?.leave && !v.cab.busy) { P.leaving = true; v.cab.leave('L').then(out, () => out()); } else out();
  };

  // ---- at the wheel
  function drive(dt, inp) {
    P.mode = P.body?.down ? 'down' : 'seat'; const v = P.vehicle, i = v.input, live = P.alive && !P.body?.down && !v.cab?.busy; i.analog = inp.pad; i.throttle = live ? clamp(inp.throttle, -1, 1) : 0; i.steer = live ? -inp.steer : 0; i.hand = inp.is('jump') || !live ? 1 : 0; i.brake = 0; if (inp.hit('lights')) { v.lightsOn = !v.lightsOn; v.lights(v.lightsOn); } if ('horn' in i) i.horn = inp.is('horn') ? 1 : 0;
    P.idleLook = inp.look.x || inp.look.y ? 0 : (P.idleLook || 0) + dt; P.yaw = wrap(P.yaw - inp.look.x); P.pitch = clamp(P.pitch - inp.look.y, -1.1, .7); let rel = clamp(wrap(P.yaw - v.yaw), -2.7, 2.7); if (P.vy !== undefined) rel = clamp(wrap(P.yaw - P.vy), -2.7, 2.7); P.vy = v.yaw; if (P.idleLook > 1.1 && Math.abs(v.speed) > 1.5) { rel += (clamp(i.steer * .12, -.15, .15) - rel) * (1 - Math.exp(-2.4 * dt)); P.pitch = damp(P.pitch, -.04, 2, dt); } P.yaw = wrap(v.yaw + rel); P.rel = rel;
    P.aim = damp(P.aim, 0, 11, dt); pos.copy(v.pos); if (camPos.distanceToSquared(v.pos) < 20) eye.copy(camPos); else eye.set(v.pos.x, v.pos.y + 1.3, v.pos.z); last.copy(pos); P.speed = Math.abs(v.speed); vel.set(0, 0, 0); S.speed = 0; S.run = false; S.depth = 0; S.under = false; S.mode = 'walk'; P.noise = 45 + 60 * Math.abs(v.load || 0); S.stance = S.want = 0; S.eye = 1.1; P.stance = 'stand'; P.lean = damp(P.lean, live ? (inp.is('leanR') ? 1 : 0) - (inp.is('leanL') ? 1 : 0) : 0, 9, dt);
    hurt.step(dt, S, P.load); work.step(dt, inp, false); const p = P.person; if (p) { v.seat(seat); p.root.position.copy(seat); v.root.updateMatrixWorld(); p.root.quaternion.copy(v.root.quaternion); p.root.updateMatrixWorld(true); Object.assign(p.pose, { sit: 1, wheel: clamp((v.steer || 0) * 6, -1, 1), moveX: 0, moveZ: 0, aim: 0, crouch: 0, prone: 0, lean: 0 }); p.firstPerson(true); hands.step(dt, inp); }
  }
  // ---- on foot
  const I = { x: 0, y: 0, yaw: 0, pitch: 0, run: false, jump: false, crouch: false, prone: false, leanL: false, leanR: false, aim: 0, slow: 1, still: false, carry: 0, drag: 0, held: { crouch: false, jump: false }, dark: 0 };
  function walk(dt, inp) {
    const B = P.body, fx = B?.fx || {}, down = !!B?.down, G = P.gunIn, y0 = P.yaw, p0 = P.pitch; weights(dt);
    // look: slower through glass, held near things you do with both hands
    const zoom = clamp(camera.fov / FOV, .06, 1.2), sens = lerp(1, zoom, P.aim) * (P.gunOut.slow || 1); inp.zoom = lerp(1, zoom, P.aim); P.yaw = wrap(P.yaw - inp.look.x * sens + P.gunOut.kickYaw); P.pitch = P.pitch - inp.look.y * sens + P.gunOut.kickPitch; P.gunOut.kickYaw = P.gunOut.kickPitch = 0;
    if (S.mode === 'climb' && S.climb) { const r = wrap(P.yaw - S.climb.yaw), m = 1.9; if (Math.abs(r) > m) P.yaw = wrap(S.climb.yaw + Math.sign(r) * m); } else if (S.prone > .5) { const r = wrap(P.yaw - P.bodyYaw), m = 1.25; if (Math.abs(r) > m) P.yaw = wrap(P.bodyYaw + Math.sign(r) * m); }
    P.pitch = clamp(P.pitch, S.prone > .5 && !P.laid ? -.7 : -1.42, S.prone > .5 && !P.laid ? .75 : 1.35); lookX = wrap(P.yaw - y0) / dt; lookY = (P.pitch - p0) / dt;
    moved_(); if (Math.abs(vel.x - S.vel.x) > 1e-5 || Math.abs(vel.z - S.vel.z) > 1e-5) { S.vel.x = vel.x; S.vel.z = vel.z; } if (vel.y - lastVy > 1) S.push(0, 0, vel.y - lastVy);
    const w = work.step(dt, inp, !down), hold = opt('holdCrouch', false); if (P.vehicle) return; moved_(); /* getting into the hay or out of it happens in there */ I.x = inp.move.x; I.y = inp.move.y; I.yaw = P.yaw; I.pitch = P.pitch; I.run = inp.is('sprint') && !(P.aim > .3); if (opt('holdSprint', true) === false) { if (inp.hit('sprint')) P.runOn = !P.runOn; if (I.y < .3) P.runOn = false; I.run = P.runOn && !(P.aim > .3); }
    I.jump = inp.hit('jump'); I.crouch = hold ? S.want === 0 && inp.hit('crouch') || S.want === 1 && inp.up('crouch') : inp.hit('crouch'); if (inp.hit('prone')) wasFlat = S.want === 2; I.prone = S.want === 2 ? wasFlat && !!inp.tapped?.('prone') : inp.hit('prone'); if (inp.pad && inp.is('crouch') && S.want !== 2 && inp.held('crouch') > .45 && !padFlat) { padFlat = true; I.prone = true; } else if (!inp.is('crouch')) padFlat = false; I.leanL = inp.is('leanL'); I.leanR = inp.is('leanR'); I.held.crouch = inp.is('crouch'); I.held.jump = inp.is('jump'); I.aim = P.aim; I.sole = ctx.kit?.now?.grip || 1; I.rough = !!ctx.kit?.now?.hands?.rough; I.slow = (weapon.def?.slow ?? 1) * (w.slow ?? 1) * (P.seized ? .2 : 1); if (w.step) { I.x = 0; I.y = w.step * .35; I.run = false; } I.still = !!w.still; I.carry = w.carry || 0; I.drag = w.drag || 0; if (P.playingDead || P.mode === 'hide' || w.lock) { I.x = I.y = 0; I.jump = I.crouch = I.prone = I.leanL = I.leanR = false; I.still = true; }
    if (P.laid) { P.laid.at(tmp); S.want = 2; S.place(tmp.x, tmp.y, tmp.z); if (!down && P.alive && P.laid.t > .8 && (inp.hit('jump') || inp.hit('crouch') || inp.hit('prone') || Math.hypot(I.x, I.y) > .5)) { const M = ctx.matter; if (!M?.fit?.rise?.(M.actors.player)) P.lay(null); } if (P.laid) { P.laid.t += dt; I.x = I.y = 0; I.jump = I.crouch = I.prone = false; I.still = true; } }
    S.spin = 0; S.step(dt, I, P.load, fx, P.wind); if (S.spin) { P.yaw = wrap(P.yaw + S.spin); P.bodyYaw = wrap(P.bodyYaw + S.spin); }      // a raft that turns takes you round with it
    if (P.aim > .6 && P.gun && B?.truce) B.provoke(); { const h = P.hidden; if (h?.in) S.place(h.x, h.y ?? P.ground(h.x, h.z), h.z); }      // boards and hay do not push you out of a hiding place
    pos.set(S.pos.x, S.pos.y, S.pos.z); vel.set(S.vel.x, S.vel.y, S.vel.z); lastVy = vel.y; last.copy(pos); if (Math.abs(pos.x) > 1010 || Math.abs(pos.z) > 1010) { pos.x = clamp(pos.x, -1010, 1010); pos.z = clamp(pos.z, -1010, 1010); }
    P.speed = S.speed; P.noise = S.noise; P.crouch = S.crouch; P.prone = S.prone; P.stance = S.stance > 1.4 ? 'prone' : S.stance > .5 ? 'crouch' : 'stand'; P.lean = S.lean; P.step = S.phase; P.water = S.depth; P.headUnder = S.under; P.mode = !P.alive ? 'dead' : down ? 'down' : P.hidden?.in ? 'hide' : P.laid ? 'lie' : !S.grounded && S.air > .25 && S.mode === 'walk' ? 'fall' : S.mode; P.still = S.speed < .15 ? P.still + dt : 0; P.busy = !!(w.busy || P.treating);
    // the body turns after the eyes: at once when moving or aiming, later when only the head looks round
    const r = wrap(P.yaw - P.bodyYaw), free = S.speed > .3 || P.aim > .2 || S.mode !== 'walk' ? 0 : .5, k = S.prone > .5 ? 3.2 : 14; if (S.mode === 'climb') P.bodyYaw = S.climb.yaw; else if (Math.abs(r) > free) P.bodyYaw = wrap(P.bodyYaw + (r - Math.sign(r) * free) * (1 - Math.exp(-k * dt)));
    hurt.step(dt, S, P.load); P.suppressed = Math.max(0, P.suppressed - dt * .5);
    // the weapon
    const swim = S.mode === 'swim' || S.mode === 'climb' && S.climb?.kind !== 'tree' || S.mode === 'mantle'; P.hands = swim ? S.mode === 'climb' ? 1 : 0 : Math.max(0, Math.min(w.hands ?? 2, fx.oneHand ? 1 : 2)); P.canUse = P.canAct && P.alive && P.hands > 0 && !P.busy && !P.playingDead && !(P.hidden?.in && !P.hidden.shoot) && !w.menu;
    const steady = (inp.is('breath') || inp.is('sprint')) && P.aim > .6 && S.speed < .6 && P.wind > .06 && fx.steady !== 0 && !P.outOfBreath; if (steady && B) { B.S.wind = Math.max(0, B.S.wind - dt * (1 / 4.5) / clamp(fx.steady ?? 1, .3)); if (B.S.wind < .07) P.outOfBreath = 1; } if (P.outOfBreath && P.wind > .4) P.outOfBreath = 0; if (steady !== P.steady) ctx.audio?.hold?.(steady); P.steady = steady;
    const c = Math.cos(P.yaw), s = Math.sin(P.yaw); Object.assign(G, { yawRate: lookX, pitchRate: lookY, vx: vel.x * c - vel.z * s, vz: vel.x * s + vel.z * c, speed: S.speed, run: S.run || S.mode === 'slide' && S.speed > 5, stance: S.stance, lean: S.lean, land: S.land, wind: P.wind, breath: H.lung, steady, hands: P.hands, fx, load: P.load, mode: P.mode, wet: P.wet }); G.bob.x = H.bobX; G.bob.y = H.bobY; G.bob.phase = S.phase; G.bob.foot = S.foot; G.cadence = S.cadence;
    const may = { canAct: P.canUse, run: !S.run, hands: P.hands }; weapon.step(dt, inp, may);
    // the head
    H.step(dt, S, { wind: P.wind, aim: P.aim, motion: opt('motion', 1), fx, yaw: P.yaw, held: steady, cold: fx.shake || 0, leanRoll: opt('leanRoll', 1) });
    const p = P.person; if (p) {
      p.root.position.copy(pos); p.root.position.y += (H.out.y < -.02 && S.mode === 'slide' ? -.1 : 0) + LOC.up; p.root.rotation.set(0, P.bodyYaw, 0); const bc = Math.cos(P.bodyYaw), bs = Math.sin(P.bodyYaw), o = p.pose, still = S.mode === 'climb' || S.mode === 'mantle'; o.moveX = still ? 0 : vel.x * bc - vel.z * bs; o.moveZ = still ? 0 : vel.x * bs + vel.z * bc; o.crouch = P.crouch; o.prone = P.prone; o.lean = S.lean; o.pitch = P.pitch; o.yaw = wrap(P.yaw - P.bodyYaw); o.hang = still || !S.grounded && S.air > .12 ? 1 : 0; o.sit = 0; o.wheel = 0; o.relax = 0; o.hurt = fx.limp || 0; if ('floor' in o) { o.floor = down ? 1 : 0; o.recline = 1.2; } p.mud = P.mud; p.firstPerson(true);
      hands.step(dt, inp);
    }
    P.traces.trail(pos.x, pos.z, dt, S);
  }

  // ---- the camera: your eyes on your shoulders, with everything the head does added
  const LOC = { up: 0, vote: 1, f: .1, u: .05, ready: false }, cam = { q: qa, fov: FOV }; P.cam = cam;
  function cameraUpdate(dt) {
    P.kick = damp(P.kick, 0, 9, dt); const v = P.vehicle, o = H.out, G = P.gunOut, shake = opt('shake', 1), t = ctx.time || 0, scopeT = P.holding === 'binos'; let fov = opt('fov', FOV);
    if (v) {
      const rough = Math.min(1, P.speed / 14) * .006; if (v.cab?.update) { v.cab.update(dt, { lookYaw: P.rel || 0, lookPitch: P.pitch, lean: P.lean, aim: P.aim }); camPos.copy(v.cab.eye); qa.copy(v.cab.quat).multiply(qb.setFromEuler(eu.set(P.pitch, P.rel || 0, 0))); } else { v.eye(camPos); qa.setFromEuler(eu.set(P.pitch, P.yaw, 0)); camPos.y += Math.sin(t * 41) * rough * .5 + Math.sin(t * 23) * rough; } fov = Math.max(fov, 68);
    } else {
      const dead = P.alive ? 0 : Math.min(1, P.dead = (P.dead || 0) + dt * 1.4), fall = dead * dead * (3 - 2 * dead), look = P.self.k, yaw = P.yaw + o.yaw + G.yaw + (P.self.yaw || 0) * look, pitch = clamp(lerp(P.pitch, P.self.pitch ?? -1.05, look) + o.pitch + G.pitch + P.kick * .004 * shake, -1.5, 1.5) * (1 - fall * .7), roll = o.roll + G.roll + (P.playRoll || 0) - fall * 1.15 + Math.sin(t * 37) * (P.kick * .0016 + P.suppressed * .002) * shake;
      // height and sideways come from the legs; how far the head stands before the hips comes from the drawn body, smoothed
      const p = P.person, eyeY = lerp(S.eye, .24, fall); if (p && P.alive) { p.headPos(head); const bs = Math.sin(P.bodyYaw), bc = Math.cos(P.bodyYaw), dx = head.x - pos.x, dz = head.z - pos.z, f = clamp(-dx * bs - dz * bc, -.15, .95), u = clamp(head.y + .03 - pos.y - S.eye, -.16, .16); if (!LOC.ready) { LOC.f = f; LOC.u = u; LOC.ready = true; } 
        // the rig stands its feet on the soil, also when you are on a floor, a tower or a ladder above it: then the whole body is lifted until the head is where it belongs (does nothing once the rig knows floors)
        const over = pos.y - (ctx.terrain?.height?.(pos.x, pos.z) ?? pos.y), off = head.y + .03 - pos.y - S.eye - .24 * clamp(S.stance), high = over > .04 && S.stance < 1.5 && S.mode !== 'swim' && !P.vehicle;
        // it drops its feet at most .5 m: half a metre up is therefore exact on a floor and changes nothing on the soil. Votes tell whether this rig still needs it
        LOC.vote = clamp(LOC.vote + (high && LOC.up > .4 && off > .25 ? -4 : high && LOC.up < .1 && over > .2 && off < -.2 ? 4 : 0) * dt, -1, 1); LOC.up = damp(LOC.up, high && LOC.vote > 0 ? .5 : 0, 30, dt); if (LOC.up < .002) LOC.up = 0;
        LOC.f = damp(LOC.f, f, 7, dt); LOC.u = damp(LOC.u, S.mode === 'walk' ? u : 0, 5, dt); }
      eye.set(pos.x - Math.sin(P.bodyYaw) * LOC.f, pos.y + eyeY + LOC.u + o.y, pos.z - Math.cos(P.bodyYaw) * LOC.f); const c = Math.cos(P.yaw), s = Math.sin(P.yaw), bend = LOC.bend = damp(LOC.bend || 0, P.self.k > .3 && P.self.zone?.[0] === 'l' && P.S.mode === 'walk' && P.prone < .5 ? P.treating ? 0 : 1 : 0, 5, dt), fwd = .08 + .22 * bend - (P.person ? 0 : o.z), sx = o.x + G.x; eye.x += c * sx - s * fwd; eye.z += -s * sx - c * fwd; eye.y += G.y - .12 * bend; keepOut(); camPos.copy(eye); qa.setFromEuler(eu.set(pitch, yaw, roll));
      if (!weapon.ownsSight && P.aim > .02 && P.gun?.userData?.sockets?.sight && P.alive) { dir.set(0, 0, -1).applyQuaternion(qa); P.gun.userData.sockets.sight.getWorldPosition(tmp); tmp.addScaledVector(dir, -(RELIEF[P.weapon] || 0)); if (tmp.distanceTo(camPos) < 1.2) camPos.lerp(tmp, P.aim); } if (P.scoped && !weapon.ownsSight) { dir.set(0, 0, -1).applyQuaternion(qa); camPos.addScaledVector(dir, .25); }
      fov = fov + G.fov + o.fov * (1 - P.aim);
    }
    if (scopeT) fov = 9; dir.set(0, 0, -1).applyQuaternion(qa); P.person?.eyeAt?.(v ? null : camPos); camera.position.copy(camPos); camera.quaternion.copy(qa); camera.fov = damp(camera.fov, fov, P.scoped || scopeT ? 22 : 13, dt); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    const glass = !v && (P.scoped || scopeT); if (P.person) P.person.root.visible = !glass || !P.alive; const W = ctx.gfx?.view; if (W && !weapon.ownsSight) { W.ads = glass ? .5 : P.aim * .8; W.zoomMask = !v && P.scoped ? 1 : 0; } else if (W) W.ads = scopeT ? .5 : W.ads;
  }
  // The head never goes through a wall: a short feeler from the chest to the eyes.
  function keepOut() { tmp.set(pos.x, eye.y, pos.z); tmp2.copy(eye).sub(tmp); const l = Math.hypot(tmp2.x, tmp2.z); if (l < .02) return; tmp2.y = 0; tmp2.multiplyScalar(1 / l); const f = cast(tmp, tmp2, l + .16); if (f < l + .15) { const k = Math.max(0, f - .15) / l; eye.x = pos.x + (eye.x - pos.x) * k; eye.z = pos.z + (eye.z - pos.z) * k; } }
  P.cameraUpdate = cameraUpdate;

  // ---- one frame. The new gun is laid out from the camera, the old one from the body: the order of the last steps differs.
  P.update = (dt, inp) => {
    if (!(dt > 0)) return; if (P.alive) { if (P.vehicle) drive(dt, inp); else walk(dt, inp); } else { P.scoped = false; P.holding = null; P.aim = 0; P.speed = 0; P.treating = null; H.step(dt, S, { motion: 0 }); }
    const p = P.person; if (weapon.ownsSight) { if (!P.camOff) cameraUpdate(dt); if (P.alive && !P.vehicle) weapon.view(dt, P.gunOut); hands.late(); bands.step(); p?.update(dt); } else { if (P.alive && !P.vehicle) weapon.view(dt, P.gunOut); hands.late(); bands.step(); p?.update(dt); if (!P.camOff) cameraUpdate(dt); }
    P.traces.update(dt); lamp.step(dt, !!inp.hit?.('lamp')); aimHelp(inp);
  };
  // Gamepad: the view turns slower over somebody you could shoot. Nothing is ever turned for you.
  let helpT = 0; function aimHelp(inp) { if (!inp.pad) { inp.assist = 0; return; } if ((helpT = (helpT + 1) % 4)) return; let k = 0; const c = camera.position; for (const u of ctx.brain?.units || []) { if (!u.alive) continue; const dx = u.x - c.x, dy = u.y + (u.K?.person ? 1.2 : .2) - c.y, dz = u.z - c.z, d = Math.hypot(dx, dy, dz); if (d > 160 || d < 2) continue; const dot = (dx * dir.x + dy * dir.y + dz * dir.z) / d, off = Math.acos(clamp(dot, -1, 1)) * d; if (dot > .9 && off < 1.4) k = Math.max(k, 1 - off / 1.4); } inp.assist = damp(inp.assist, k, 30, .066); }

  // Everything a watcher needs to know about you, once a frame.
  P.presence = (o = {}) => { const st = S.stance, v = P.vehicle, h = P.hidden, sky = ctx.gfx?.skyLight?.(pos.x, pos.y + S.eye, pos.z); o.x = pos.x; o.y = pos.y; o.z = pos.z; o.eye = v ? clamp(eye.y - v.pos.y, .7, 2.4) : eye.y - pos.y; o.stance = clamp(st / 2); o.lean = S.lean * .32; o.lx = pos.x + Math.cos(P.yaw) * o.lean; o.lz = pos.z - Math.sin(P.yaw) * o.lean; o.size = lerp(1, .28, o.stance); o.speed = v ? Math.abs(v.speed) : S.speed; o.noise = P.noise; o.still = P.still; o.water = S.depth; o.heat = (ctx.kit?.heat?.(S.speed) ?? 1) * (S.mode === 'swim' ? .25 : S.depth > .4 && st > 1 ? .4 : 1) * (h?.heat ?? 1); o.light = ctx.signal?.light ?? clamp(sky?.level ?? (sky?.lux ?? 400) / 4000); o.seen = h ? 1 - h.k : 1; o.hidden = h; o.dead = P.playingDead || !P.alive; o.alive = P.alive; o.vehicle = v; return o; };
  P.save = () => ({ ...S.save(), yaw: P.yaw, body: hurt.save(), arms: weapon.save?.(), pockets: work.save() }); P.restore = j => { P.leaving = false; S.load(j); pos.set(j.x, j.y, j.z); last.copy(pos); P.yaw = P.bodyYaw = j.yaw; hurt.load(j.body); weapon.load?.(j.arms); work.load(j.pockets); H.reset(); };
  return P;
}
