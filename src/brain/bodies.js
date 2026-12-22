// The shapes of WARDEN's machines: takes what brain/machines.js decided and shows it with ROBOTS' models (src/robots.js), so that you can
// tell from forty metres, without any label, whether a loop, WARDEN or a person is in that body. Also: being shot, and what your hands may do to them.
import * as THREE from 'three'; import { MODE } from '../teleop.js'; import { lampGlow } from './lights.js';
const TYPE = { humanoid: 'biped', dog: 'hound', mule: 'mule', sentry: 'sentry', fibre: 'fibre' }, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const LAMP = { green: null, white: null, blue: null, amber: [1, .55, .05], red: [1, .05, .03], off: null }, HANDS = { wave: 'raise', grab: 'grab', peek: 'peek' }, PAWS = { wave: 'paw', peek: 'sniff', grab: null };

export function createBodies(ctx, fx, light) {
  const made = [], stills = [], targets = ctx.targets ||= [], M4 = new THREE.Matrix4(), o3 = new THREE.Vector3(), d3 = new THREE.Vector3(), up = new THREE.Vector3(); let robots = null, brainOf = null, t = 0, offered = false, wetness = 0, wetSet = 0;
  const H = (x, z) => ctx.terrain.height(x, z), B = () => ctx.brain;

  function make(u) {
    const b = u.tele, R = robots.make(TYPE[u.kind], { seed: u.num * 13 + 5, x: u.x, z: u.z, yaw: u.yaw, y: u.y, number: u.num, dress: u.kind === 'mule' ? ['cargo'] : undefined }); R.external = true; R.autoRise = false; R.unit = u; u.robot = R; made.push(R);
    // Shot clouds and nets look for a flyer with a machine behind it (GUNS machineKind): a thread is one of those.
    const T = { unit: u, robot: R, kind: u.kind === 'fibre' ? 'quad' : u.kind, get machine() { return u.kind === 'fibre' ? u.body || null : null; }, hit(ox, oy, oz, dx, dy, dz, max) { if (R.gone) return null; const h = R.hit(ox, oy, oz, dx, dy, dz, max); return h ? { t: h.t, part: h.part, kind: 'metal', nx: h.nx, ny: h.ny, nz: h.nz } : null; }, onHit(h) { hurt(u, R, h); } }; R.target = T; targets.push(T); return R;
  }
  // A round, a blast, a truck. The model knows what comes off; the brain hears whether it still works.
  function hurt(u, R, h) {
    const W = B(); if (!W) return; const big = h.id === 'at20' || h.damage > 250, res = R.damage(h.part || h.point && R.nearestPart?.(h.point) || 'body', big ? 900 : h.damage, { point: h.point, dir: h.dir, k: big ? 3 : 1 }); ctx.events?.emit('machineHit', { kind: u.kind, unit: u, part: res.part, off: res.off?.length, stopped: false });
    if (!u.alive) return; if (R.dead || res.down && R.missLeg === undefined) return W.kill(u, h.dir, { by: h.by }); if (R.blind && !u.blindSaid) { u.blindSaid = true; W.blind(u, 9999); } if (res.down) W.robotAct(u, 'push', {}); u.shake = 1; W.hit(u, { damage: 0, dir: h.dir, by: h.by, part: h.part });
  }

  function still(type, x, z, yaw, y, seed) { const R = robots.make(type, { x, z, yaw, y, seed, level: y !== undefined }); if (y !== undefined) R.pos.y = y; stills.push(R); return R; }
  // Racks, pads and chairs, unless the farm brought its own.
  function furnish(M) {
    const farm = ctx.site?.farm; if (!farm?.docks?.length) for (const [id, n] of [['barn', 2], ['shed', 6]]) { const N = M.tele.nodes.get(id); if (!N) continue; N.shown = []; for (let i = 0; i < n; i++) { const q = M.spotAt(N, i), back = .0; const x = q.x + Math.sin(q.yaw) * back, z = q.z + Math.cos(q.yaw) * back, f = ctx.site?.floor?.(x, z); N.shown.push(still('dock', x, z, q.yaw, f > H(x, z) ? f : undefined, 40 + i)); } }
    for (const u of M.crew) { if (u.chair.seat) continue; const c = u.chair,          // the farm's trailer has its desks; the van and the blind get theirs here
      f = ctx.site?.floor?.(c.x, c.z, H(c.x, c.z) + 1), R = still('rig', c.x, c.z, c.yaw, f > H(c.x, c.z) ? f : undefined, 60 + u.chairN); u.rig = R; R.occupied = true; }
  }

  function sync(u, dt) {
    const R = u.robot || make(u), b = u.tele, o = u.out, d = R.drive, mode = b.mode, person = mode === 'ridden' || mode === 'yours'; if (!u.alive) { if (!R.dead) R.damage('body', 1e4, { dir: u.lastDir }); if (u.kind === 'fibre') tumble(u, R, dt); return; } if (R.dead) return;
    R.external = true; R.pos.set(u.x, u.y, u.z); R.yaw = u.yaw; const v = Math.hypot(o.moveX, o.moveZ), still = o.act === 'off' || !u.on || b.bound;
    R.link = still || mode === 'lost' && v < .05 ? 'lost' : person ? 'ridden' : mode === 'warden' ? 'warden' : 'idle'; R.lampOff = (mode === 'lost' || still) ? 1 : 0; R.lamp = LAMP[o.lampColor] || null; R.lights = mode === 'warden' || (ctx.clock?.light?.() ?? 1) < .35; R.power = b.batt > .005 ? 1 : 0; d.style = person ? 1 : 0; d.speed = v; R.shaky = Math.max(R.shaky || 0, o.stutter ? .4 : 0);
    const s = u.sees ? u.seen : null; let yaw = u.scan || 0, pitch = person ? Math.sin(t * .9 + u.num) * .12 - .06 : 0; if (s) { yaw = clamp(wrap(Math.atan2(-(s.x - u.x), -(s.z - u.z)) - u.yaw), -1.2, 1.2); pitch = clamp(Math.atan2((s.y ?? u.y + 1) - (u.y + u.K.eye), Math.hypot(s.x - u.x, s.z - u.z)), -.8, .6); } if (mode === 'lost') pitch = -.5; d.look.yaw = yaw; d.look.pitch = pitch; d.aim = b.armed && o.aim > .3 ? o.aim : 0;
    d.stance = o.act === 'dock' ? 'dock' : 'stand'; const map = u.kind === 'humanoid' ? HANDS : u.kind === 'dog' ? PAWS : null; d.act = map?.[o.act] || null; if (o.hood && u.kind === 'humanoid' && !d.act) d.act = 'hood'; if (b.batt <= 0 && b.bound && !u.packed) { u.packed = true; R.takePack?.(); } if (o.act === 'grab') { const P = ctx.player?.pos; if (P) d.at = [P.x, P.y + 1.15, P.z]; }
    if (o.act === 'fallen') { if (!u.fell) { u.fell = true; R.fall(-Math.sin(u.yaw), -Math.cos(u.yaw), 1.6); } } else if (u.fell && R.state === 'down') { u.fell = false; R.rise(); } else if (u.fell && R.state === 'up') u.fell = false;
    if (o.act === 'dock' && u.docked?.shown && u.bay !== undefined) { const D = u.docked.shown[u.bay]; if (D && R.docked !== D && !D.guest) R.dock(D); } else if (R.docked) R.dock(null);
    if (u.kind === 'fibre') { d.fly = Math.max(.02, u.y - H(u.x, u.z)); if (b.line?.ok === false && !R.line?.cut) R.cutLine(); }
    if (o.fire) fire(u, R);
  }
  // A thread that is hit does not glide: it drops, turning, and stays where it falls. The thread still leads back to the chair.
  function tumble(u, R, dt) {
    const v = u.body?.vel, f = u.drop ||= { x: v?.x || 0, y: Math.min(0, v?.y || 0), z: v?.z || 0, w: 9 + (u.num % 5) }, g = H(R.pos.x, R.pos.z) + .06; if (f.done) return; f.y -= 9.8 * dt; R.pos.x += f.x * dt; R.pos.y += f.y * dt; R.pos.z += f.z * dt; R.yaw += f.w * dt; R.external = true;
    if (R.pos.y <= g) { R.pos.y = g; ctx.events?.emit('machineCrash', { kind: 'fibre', unit: u, x: R.pos.x, y: g, z: R.pos.z, pos: { x: R.pos.x, y: g, z: R.pos.z } }); fx?.sparks?.(R.pos.x, g + .1, R.pos.z, 10, 0, .5, 0, 3); f.done = true; } u.x = R.pos.x; u.y = R.pos.y; u.z = R.pos.z;
  }
  function glow(u, R, day) {
    if (!light || !u.alive || !R || R.lampOff || R.power <= 0 || u.kind === 'fibre') return; const col = u.out.lampColor, cam = ctx.camera?.position, d = cam ? Math.hypot(cam.x - R.pos.x, cam.z - R.pos.z) : 30; if (d < 260) lampGlow(light, R, u.kind, col === 'red' ? 'red' : col === 'amber' ? 'hand' : R.link, t, u.num || 0, day, d);
  }
  function fire(u, R) {
    if (R.socket(u.kind === 'humanoid' ? 'gun' : 'muzzle', M4)) o3.setFromMatrixPosition(M4); else o3.set(u.x, u.y + u.K.eye, u.z); const a = u.out.aimPoint; d3.set(a.x - o3.x, a.y - o3.y, a.z - o3.z).normalize(); R.kick(1); if (u.kind === 'humanoid') o3.addScaledVector(d3, .45);
    fx?.puff?.(o3.x, o3.y, o3.z, { r: .1, grow: 1, a: .16, life: .7, vx: d3.x * 3, vz: d3.z * 3, vy: .4, c: [.2, .19, .18] }); ctx.guns?.shoot?.({ id: 'm4', by: u, origin: o3.clone(), dir: d3.clone(), spread: 0 }); ctx.events?.emit('sentryFire', { u, unit: u, g: R.root });
  }

  // ---------------------------------------------------------------- what your hands can do (one prompt for everything: P.offers)
  const list = [];
  function offers(P) {
    const W = B(), M = W?.machines; list.length = 0; if (!M?.on || P.vehicle || P.drone) return list; const p = P.pos || P, T = M.tele;
    // Hands are for one machine: the near one that you look at, not everything that stands in the rack.
    let who = null, best = 9; for (const u of M.bodies) { if (!u.alive || u.K.fly || u.tele.bound || u.tele.st === 'broken') continue; const dx = u.x - p.x, dz = u.z - p.z, d = Math.hypot(dx, dz); if (d > 1.5 + (u.K.wide ? .7 : 0)) continue; const k = d + (P.yaw === undefined || d < .3 ? 0 : Math.abs(wrap(Math.atan2(-dx, -dz) - P.yaw)) * .9); if (k < best) { best = k; who = u; } }
    for (const u of who ? [who] : []) {
      const dx = p.x - u.x, dz = p.z - u.z, b = u.tele, off = Math.abs(wrap(Math.atan2(-dx, -dz) - u.yaw)), behind = off > 1.75, at = { x: u.x, y: u.y + (u.kind === 'dog' ? .6 : 1.2), z: u.z }, down = b.down > T.clock || b.hood > T.clock;
      if (b.bound || b.st === 'broken') continue; if (behind || down) { list.push({ id: 'stop' + u.id, name: 'Press its stop button', hold: .7, rank: 6, ok: true, at, noise: 4, run: () => said(u, W.robotAct(u, 'stop', { behind: true })) }, { id: 'pack' + u.id, name: 'Pull its battery out', hold: 2.5, rank: 5, ok: true, at, noise: 7, run: () => said(u, W.robotAct(u, 'battery', { behind: true })) }); }
      if (u.kind === 'humanoid') { ctx.terrain.normal?.(u.x, u.z, up); if (down) list.push({ id: 'tie' + u.id, name: 'Tie it up', hold: 3, rank: 7, ok: true, at, run: () => said(u, W.robotAct(u, 'bind')) }); else if (b.st !== 'dock' && b.st !== 'rack') list.push({ id: 'push' + u.id, name: 'Push it over', hold: .35, rank: 4, ok: true, at, noise: 18, run: () => said(u, W.robotAct(u, 'push', { slope: up.y < .96 })) }); }
      if (!behind && !b.op?.spoke && b.mode !== 'lost' && b.st !== 'dock' && b.st !== 'rack') list.push({ id: 'say' + u.id, name: 'Talk to it', hold: 0, rank: 2, ok: true, at, noise: 6, run: () => said(u, W.robotAct(u, 'speak')) });
    }
    for (const u of M.crew) { if (!u.alive || !u.seated) continue; const d = Math.hypot(p.x - u.x, p.z - u.z); if (d > 1.9) continue; const at = { x: u.x, y: u.y + 1.1, z: u.z }; list.push({ id: 'plug' + u.id, name: 'Pull his plug', hold: 1, rank: 5, ok: true, at, noise: 5, run: () => W.chair(u.op, 'unplug') }, { id: 'talk' + u.id, name: `Talk to ${u.name}`, hold: 4, rank: 4, ok: !(P.aim > .3), why: 'Not with a gun in his face', at, noise: 5, run: () => W.chair(u.op, 'talk') }); }
    for (const R of made) { const l = R.line; if (!l || l.cut) continue; for (let i = l.length - 1; i > 0; i -= 2) if (Math.abs(l[i].x - p.x) < 1.1 && Math.abs(l[i].z - p.z) < 1.1 && l[i].y - p.y < 1.8) { list.push({ id: 'thread' + R.unit.id, name: 'Cut the thread', hold: .5, rank: 6, ok: true, at: { x: l[i].x, y: l[i].y, z: l[i].z }, run: () => W.machines.cut(R.unit) }); break; } }
    return list;
  }
  const said = (u, r) => { ctx.events?.emit('robotAct', { unit: u, result: r }); return r; };

  return {
    made, stills, offers, hurt, get robots() { return robots; },
    async load() { try { if (!ctx.robots) { const { createRobots } = await import('../robots.js'); ctx.robots = createRobots(ctx); ctx.robots.byBrain = true; } robots = ctx.robots; await robots.ready; } catch (e) { console.warn('robots', e); robots = null; } },
    clear() { for (const R of [...made, ...stills]) { const i = targets.indexOf(R.target); if (i >= 0) targets.splice(i, 1); if (R.unit) R.unit.robot = null; R.dispose(); } made.length = stills.length = 0; brainOf = null; },
    // After brain.update and the bodies' steps, before the picture.
    update(dt) {
      const W = B(), M = W?.machines; if (!robots) return; t += dt; if (!offered) { const O = ctx.player?.offers || ctx.mission?.offers; if (O?.add) { O.add(offers); offered = true; } } if (M?.on) { if (brainOf !== W) { if (brainOf) this.clear(); brainOf = W; furnish(M); } const day = clamp(ctx.clock?.light?.() ?? 1); for (const u of M.bodies) if (u.kind !== 'hunter') { sync(u, dt); glow(u, u.robot, day); } for (const u of M.crew) if (u.rig) { u.rig.occupied = u.seated && u.alive; if (u.seated) { u.y = u.y0 = u.rig.pos.y; } } }
      const rain = ctx.weather?.now?.rain || 0; wetness += ((rain > .05 ? 1 : 0) - wetness) * Math.min(1, dt * (rain > .05 ? rain * .05 : .004)); if (Math.abs(wetness - wetSet) > .02) robots.setWet?.(wetSet = wetness);
      if (robots.byBrain) robots.update(dt);
    },
  };
}
