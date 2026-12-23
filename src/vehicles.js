// The vehicles: the van, the farm pickup, WARDEN's truck, a tractor, a quad and a trailer. Driving, breaking, doors, the driver's seat.
//   const vehicles = createVehicles(ctx); await vehicles.ready; const van = vehicles.make('van'); van.place(x, z, yaw); vehicles.update(dt) once a frame, after ctx.matter.update(dt).
// v.input: throttle -1..1 (negative brakes, then reverses), brake 0..1, steer -1..1 (positive = left), hand 0..1, analog true for a stick or mouse. See the files in src/vehicles/.
import * as THREE from 'three';
import { createFx } from './guns.js'; import { TYPES } from './vehicles/specs.js'; import { createWorld } from './vehicles/world.js'; import { createSim } from './vehicles/sim.js'; import { joinMatter } from './vehicles/matter.js';
import { PLACES, world } from './places/plan.js'; import { toWorld, YAW } from './farm/layout.js';
import { createVehicle } from './vehicles/vehicle.js'; import { createLooks } from './vehicles/look.js'; import { createDebris } from './vehicles/debris.js';
export { TYPES };
// What stands about in the valley without belonging to anybody's evening: the tractor in the barnyard with the trailer on its hook, nose to the road; the old man's quad beside his camp.
function standing() {
  const t = toWorld(17, 14.6 + 1.72), r = toWorld(17, 14.6 + 1.72 + 3.97), c = PLACES.find(p => p.id === 'camp'), out = [{ type: 'tractor', x: t[0], z: t[1], yaw: YAW.nw, clear: 2.6 }, { type: 'trailer', x: r[0], z: r[1], yaw: YAW.nw, clear: 2.6, to: 'tractor' }];
  if (c) { const q = world(c, -3.1, 7.6); out.push({ type: 'atv', x: q[0], z: q[1], yaw: (c.yaw + 195) * Math.PI / 180, clear: 2 }); } return out;
}
const V3 = THREE.Vector3, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, hyp = Math.hypot;

export function createVehicles(ctx) {
  const list = [], W = createWorld(ctx), a = new V3(), dir = new V3(), sim = createSim(W, (n, e) => { const v = e.S?.view; if (n === 'ropeBreak') return host.say('ropeBreak', e); v?.on[n]?.(e); }), looks = createLooks(ctx), debris = createDebris(ctx);
  const host = { ctx, sim, W, list, fx: createFx(ctx), debris: debris.add, say: (n, d) => ctx.events?.emit(n, d),
    // who else is on the road, for a driver that follows a path
    others(v, out) { out.length = 0; for (const o of list) if (o !== v && o.root.visible) out.push({ x: o.pos.x, z: o.pos.z, speed: o.speed * Math.max(0, Math.cos(o.yaw - v.yaw)) });
      for (const u of ctx.brain?.units || []) if (u.alive && u.K?.person && Math.abs(u.x - v.pos.x) + Math.abs(u.z - v.pos.z) < 44) out.push({ x: u.x, z: u.z, soft: true }); return out; } };   // their own men; not you
  // A tree the car was too strong for: it comes down the way it was hit.
  W.fell = (S, s, F) => { dir.set(S.v.x, 0, S.v.z).normalize(); const M = ctx.matter, near = []; if (M?.on && M.actors?.treesNear) { M.actors.treesNear({ x: s.x, z: s.z }, .8, near); if (near[0]) { M.trees?.fell?.(near[0], { x: dir.x, y: 0, z: dir.z }, { by: S.view?.driver, energy: F }); return; } } ctx.forest?.fell?.({ x: s.x, z: s.z }, dir); };
  const ROW = standing(); for (const q of ROW) ctx.keepClear?.push({ x: q.x, z: q.z, r: q.clear });
  let joined = null; const join = () => { const M = ctx.matter; if (joined || !M?.on || !M.phys || M.noVehicles) return; joinMatter(sim, M, (n, e) => e.S?.view?.on[n]?.(e)); joined = M; };

  // One headlight beam pair for the whole game, lent to whichever lit vehicle is nearest the camera. It is always in the scene, so switching it on compiles nothing.
  const beam = new THREE.SpotLight(0xffe0b4, 0, 110, .34, .9, 1.35); beam.name = 'headlights'; ctx.scene.add(beam, beam.target);
  function headlights() {
    let best = null, d0 = 200; if (ctx.camera) for (const v of list) if (v.lightsOn && v.root.visible && v.damage.comp.battery > .1 && v.K.lamps.length) { const d = v.driver && v.driver === ctx.player ? 0 : ctx.camera.position.distanceTo(v.pos); if (d < d0) { d0 = d; best = v; } }
    if (!best) { beam.intensity = 0; return; } const K = best.K, P = best.damage.parts, l = P.lampL?.state !== 'broken' ? 1 : 0, r = P.lampR?.state !== 'broken' ? 1 : 0, p = K.lamps[0], x = (r - l) * Math.abs(p.x) * .9; beam.intensity = (best.electric ? 520 : K.type === 'tractor' || K.type === 'atv' ? 230 : 420) * (l + r) / 2 * (1 - best.damage.mud * .5) * (best.running || best.electric ? 1 : .8); beam.color.setHex(best.electric ? 0xe8f0ff : 0xffe0b4); beam.position.set(x, p.y, p.z - .15).applyMatrix4(best.root.matrixWorld); beam.target.position.set(x, p.y - 1.1, p.z - 24).applyMatrix4(best.root.matrixWorld);
  }
  // The dark under the four nearest cars, for the light of everything that stands or lies there (gfx.glsl.js, LIT_PARS)
  const four = [null, null, null, null], dist = [0, 0, 0, 0];
  function below() {
    const G = ctx.gfx?.globals; if (!G?.lCars || !ctx.camera) return; let n = 0; const c = ctx.camera.position, e = ctx.camera.matrixWorldInverse.elements, wide = 1 / ctx.camera.projectionMatrix.elements[0];
    for (const v of list) { if (!v.root.visible) continue; const p = v.pos, d = Math.hypot(p.x - c.x, p.z - c.z); if (d > 60) continue; const z = -(e[2] * p.x + e[6] * p.y + e[10] * p.z + e[14]); if (z < -6 || Math.abs(e[0] * p.x + e[4] * p.y + e[8] * p.z + e[12]) > Math.max(z, 0) * wide + 8) continue; /* only what is in the picture costs anything */ let i = Math.min(n, 3); if (n === 4 && d >= dist[3]) continue; while (i > 0 && dist[i - 1] > d) { four[i] = four[i - 1]; dist[i] = dist[i - 1]; i--; } four[i] = v; dist[i] = d; if (n < 4) n++; }
    for (let i = 0; i < n; i++) { const v = four[i], b = v.K.box, s = Math.sin(v.yaw), k = Math.cos(v.yaw), m = (b.z0 + b.z1) / 2; G.lCars.value[i * 2].set(v.pos.x + s * m, v.pos.y + (b.clear || .3) + .16, v.pos.z + k * m, v.type === 'trailer' || v.type === 'atv' || v.type === 'tractor' ? .8 : 1); G.lCars.value[i * 2 + 1].set(b.x * .95, (b.z1 - b.z0) / 2 * .97, k, s); }
    G.lCarN.value = n;
  }
  const pool = [], api = host.api = {
    list, TYPES, sim, W, ready: null,
    make(type) { const v = createVehicle(host, type); list.push(v); v.look = looks.make(v, host); v.ready ||= Promise.resolve(v); v.ready.then(() => v.cab?.bind(v.look)); return v; },
    // Sets out what stands about (above). The first update() after the mission is made does it; a restart sends each of them home again (v.home).
    standing: null, stand() { if (api.standing) return api.standing; const by = {}; api.standing = ROW.map(q => { const v = by[q.type] = api.make(q.type); v.home = { x: q.x, z: q.z, yaw: q.yaw, to: by[q.to] }; v.reset(); /* SPEED: sets it down at home */ return v; }); return api.standing; },
    // Boxes for people to walk around. They are reused every call; copy what you keep.
    solids(x, z, r, out = [], except) { let n = 0; for (const v of list) { if (v === except || !v.root.visible) continue; const B = v.K.box, mid = (B.z0 + B.z1) / 2, cx = v.pos.x + mid * Math.sin(v.yaw), cz = v.pos.z + mid * Math.cos(v.yaw); if ((cx - x) ** 2 + (cz - z) ** 2 > (r + 3) ** 2) continue; const o = pool[n] ||= {}; n++; o.x = cx; o.z = cz; o.hx = B.x; o.hz = (B.z1 - B.z0) / 2; o.yaw = v.yaw; o.r = B.x; o.top = v.pos.y + B.top; o.kind = 'metal'; o.vehicle = v; out.push(o); } return out; },
    // Nearest vehicle you could climb into from here, or null.
    near(p, max = 3) { let best = null, d0 = max; for (const v of list) { if (v.driver || v.health <= 0 || v.K.trailer || !v.root.visible) continue; const s = Math.sin(v.yaw), k = Math.cos(v.yaw), dx = p.x - v.pos.x, dz = p.z - v.pos.z, lx = dx * k - dz * s, lz = dx * s + dz * k, B = v.K.box, d = hyp(lx - clamp(lx, -B.x, B.x), lz - clamp(lz, B.z0, B.z1)); if (d < d0) { d0 = d; best = v; } } return best; },
    actions(p) { const A = []; for (const v of list) if (v.root.visible && a.copy(p).sub(v.pos).lengthSq() < 40) A.push(...v.actions(p)); return A.sort((x, y) => x.d - y.d); },
    hitch(car, trailer) { const ok = sim.hitch(car.S, trailer.S); if (ok) host.say('hitched', { v: car, trailer }); return ok; }, unhitch(t) { sim.unhitch(t.S); host.say('unhitched', { v: t }); },
    // A rope or chain between two ends: {v, at: 'hitch'|'hitchF'|point}, {x, y, z}, or {thing}. Returns {length, tension, reel -1..1, broken, cut()}.
    rope(A, B, o) { return sim.rope(end(A), end(B), o); },
    blast(e) { for (const v of list) if (v.root.visible && a.set(e.x, e.y, e.z).distanceTo(v.pos) < 4 + 7 * Math.cbrt(e.power || 1)) v.blast(e); },
    update(dt) {
      if (!api.standing && ctx.mission) api.stand();
      const M = ctx.matter, w = ctx.weather?.now || ctx.weather || M?.weather || ctx.state || {}; W.wet = +(w.wet ?? 0) || 0; W.frost = +(w.frost ?? 0) || 0; join(); for (const v of list) { v.damage.K = v.K; v.wet = W.wet; v.before(dt); }
      if (joined) for (const v of list) sim.show(v.S, v.S.asleep ? 1 : M.alpha ?? 1); else if (dt > 0) sim.advance(dt); for (const v of list) v.update(dt); headlights(); below(); debris.update(dt); looks.update?.(dt); },
  };
  const end = e => { if (e.v) { const p = typeof e.at === 'string' ? e.v.K.sockets[e.at]?.at : e.at || { x: 0, y: .5, z: 0 }; return { S: e.v.S, x: p.x, y: p.y, z: p.z }; } if (e.thing) { const t = e.thing, b = () => t.main, g = { x: 0, y: 0, z: 0 }; return { pos: () => { const p = t.pos?.() || b()?.p; g.x = p.x; g.y = p.y; g.z = p.z; return g; }, get im() { const m = b(); return !m || m.fixed ? 0 : 1 / Math.max(1, m.mass || 10); }, push(ix, iy, iz) { const m = b(); if (m?.rb && !m.fixed) m.rb.applyImpulseAtPoint({ x: ix, y: iy, z: iz }, g, true); } }; } return e; };
  api.ready = looks.ready.then(() => api); return api;
}
