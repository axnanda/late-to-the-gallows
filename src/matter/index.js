// createMatter(ctx): everything that can be built, broken, burnt or wired. See dev/matter.html for a stand and docs() for the language.
import { V, Q, clamp, dist2 } from './math.js';
import { MATERIALS } from './materials.js';
import { loadRapier, createPhysics, STEP } from './physics.js';
import { createThings } from './things.js';
import { createStress } from './stress.js';
import { createActors } from './actors.js';
import { createBlast, shock } from './blast.js';
import { createFields } from './fields.js';
import { createNets } from './nets.js';
import { createWorld } from './world.js';
import { createLang } from './lang.js'; import { LIMITS } from './words.js';
import { createRules } from './rules.js';
import { createFacts } from './facts.js';
import { createFit } from './fit.js'; import { createFirearms } from './firearms.js';
import { createCraft } from './craft.js';
import { createVerbs } from './verbs.js';
import { createMods } from './mods.js';
import { createDocs } from './docs.js';
import { spawnDummy, IDS, GUNS } from './dummies.js';
import { createComers } from './comers.js';
import { createSound } from './sound.js';
import { createFeel } from './feel.js'; import { createPits } from './pits.js';
import { spare } from '../gfx/pace.js';

export function createMatter(ctx, opt = {}) {
  const M = { ctx, ready: null, on: false, clock: 0, alpha: 0, materials: MATERIALS, limits: { bodies: 420, awake: 170, loose: 260, fall: 90, steps: 3, time: LIMITS.time }, stats: { things: 0, bodies: 0, awake: 0, loose: 0, bonds: 0, broken: 0, fell: 0, ms: 0, worst: 0, split: 0, fresh: 0 }, STEP };
  M.height = (x, z) => ctx.terrain?.height ? ctx.terrain.height(x, z) : 0; const said = new Set(); M.warn = s => { if (said.has(s)) return; said.add(s); M.warnings.push(s); console.warn('matter:', s); }; M.warnings = [];
  const ears = new Map(); M.listen = (name, fn) => { let s = ears.get(name); if (!s) ears.set(name, s = new Set()); s.add(fn); return () => s.delete(fn); };
  // Every event of the matter world passes here: to the rules, to listeners, and to ctx.events as 'matter:<name>'.
  M.emit = (thing, name, other, data) => { M.rules?.event(thing, name, other, data); const s = ears.get(name); if (s) for (const f of s) f(thing, other, data); };
  // Something solid came or went: path finding and other caches may want to know. Sent at most once per place per step.
  const news = []; M.changed = (x, z, r) => { const l = news[news.length - 1]; if (l && (l.x - x) ** 2 + (l.z - z) ** 2 < 4) { l.r = Math.max(l.r, r + 1); return; } if (news.length < 40) news.push({ x, z, r }); };
  M.eye = V(); const fwd = M.fwd = V(0, 0, -1); M.hooks = {}; M.errors = []; const sees = (p, o, f) => { const x = p.x - o.x, y = p.y - o.y, z = p.z - o.z, d = Math.hypot(x, y, z); return d < 5 || d < 60 && (x * f.x + y * f.y + z * f.z) / d > .55; }, pf = V(); M.watched = p => { if (sees(p, M.eye, fwd)) return true; const c = ctx.camera; if (!c || c === ctx.eyes || !ctx.eyes) return false; const e = c.matrixWorld.elements; pf.x = -e[8]; pf.y = -e[9]; pf.z = -e[10]; return sees(p, c.position, pf); };
  M.now = opt.now || (() => performance.now());
  let acc = 0, tidyT = 0, tick = 0, busy = 0; const most = M.limits.awake = [70, 95, 120, 95 /* CONSOLE: one slow core does this */][ctx.quality?.level ?? 2] ?? 120; M.limits.bodies = [240, 330, 420, 330][ctx.quality?.level ?? 2] ?? 420;
  // The loads of a building are worked out in every step, but only in every other one while much moves or burns: it comes down a tenth of a second later, and the step is a quarter shorter.
  // On a slow machine less moves at once: when steps take more than 7 ms for a while, what is still up waits its turn to fall and small litter goes to rest sooner.
  const govern = d => { busy += (d - busy) * .08; const L = M.limits; if (busy > 5.5) { /* SPEED: was 7: one step has to fit beside everything else in a sixtieth of a second */ if (M.stats.awake > 40) L.awake = Math.max(45, L.awake * .97); L.stressMs = 1.2; } else if (busy < 3.5) { if (L.awake < most) L.awake = Math.min(most, L.awake + .4); L.stressMs = 2.5; } };
  function step() {
    const now = M.now, t = now(); if (M.skipping) { M.leap(); return; } M.clock += STEP; tick++; if (tick % 15 === 0) M.phys.world.gravity.y = -9.81 * (M.ctx.rules?.gravity ?? 1) * M.value(M.lang.WORLD, 'gravity', 1); M.verbs.look && M.hands.step(STEP); M.firearms.step(STEP); M.actors.move(); M.fit.step(STEP); M.blast.step(); M.soft?.step(STEP); M.things.before(); M.phys.world.step(M.phys.queue); const t1 = now(); M.things.afterStep(); const t2 = now(); if (!(M.limits.stressMs < 2 || M.stats.awake > 40 || M.fields.stats.burning > 300) || tick & 1) M.stress.update(spare(ctx.gfx, M.limits.stressMs ?? 2.5)); const t3 = now(); M.fields.step(STEP); M.nets.step(STEP); M.feel.step(); M.pits.step(); M.rules.step(STEP); M.factsStep(STEP); M.after?.(STEP); M.slowest?.(t1 - t, t2 - t1, t3 - t2, now() - t3);
    if (news.length) { for (const n of news) { ctx.events?.emit('matter:changed', n); ctx.gfx?.touch?.({ center: { x: n.x, y: M.height(n.x, n.z) + 2, z: n.z }, radius: n.r + 2 }); } news.length = 0; } if (--tidyT <= 0) { tidyT = 40; M.phys.syncSite(); M.actors.sync(); M.things.tidy(M.eye); M.phys.need(M.eye.x, M.eye.z, 10); M.phys.tidy(); }
    const d = now() - t; if (M.render) govern(d); M.stats.ms += (d - M.stats.ms) * .05; M.stats.last = d; if (d > M.stats.worst) M.stats.worst = d;
  }
  M.update = dt => {
    if (!M.on || !(dt > 0)) return; const c = ctx.eyes || ctx.camera /* THIRD: M.eye, M.fwd are YOU; the picture is ctx.camera, see M.watched */; if (c) { M.eye.x = c.position.x; M.eye.y = c.position.y; M.eye.z = c.position.z; const e = c.matrixWorld?.elements; if (e) { fwd.x = -e[8]; fwd.y = -e[9]; fwd.z = -e[10]; } }
    acc = Math.min(acc + dt, STEP * M.limits.steps); while (acc >= STEP) { M.toGo = Math.max(1, Math.floor(acc / STEP + 1e-6)); /* PLAYTEST: steps left in this picture */ acc -= STEP; if (opt.draw === false) step(); else try { step(); down = 0; } catch (e) { stumble(e); if (!M.on) return; } } M.alpha = acc / STEP; M.frame?.(dt); M.render?.update(dt, M.alpha); M.soft?.update(); M.fx?.update(dt); M.sound.update(dt);
  };
  // One mistake in here must not stop the whole game: it is written down (M.errors, once in the console) and the next step goes on. After 200 bad steps in a row matter stands still.
  let down = 0; const stumble = e => { const w = (e?.stack || String(e)).split('\n').slice(0, 4).join(' | '); if (!said.has(w)) { said.add(w); if (M.errors.length < 40) M.errors.push(w); console.error('matter: ' + w); } if (++down > 200) { M.on = false; ctx.events?.emit?.('matter:stopped', { why: w }); } };
  M.stepOnce = step;
  M.ready = (async () => {
    const R = await loadRapier(opt.wasm); M.phys = createPhysics(R, ctx); M.data = opt.data || (await import('../data/index.js')).createData(M); M.things = createThings(M); M.stress = createStress(M);
    if (opt.draw !== false && typeof document !== 'undefined') M.render = await (await import('./render.js')).createRender(M);
    M.actors = createActors(M); M.fields = createFields(M); M.blast = createBlast(M); M.nets = createNets(M); M.lang = createLang(M); createWorld(M); M.rules = createRules(M); createFacts(M, opt); M.fit = createFit(M); createFirearms(M, opt); /* MENDER: guns in and out of hands */ M.feel = createFeel(M); M.pits = createPits(M); M.craft = createCraft(M); M.verbs = createVerbs(M); M.mods = createMods(M, opt); M.docs = createDocs(M); M.sound = createSound(M); if (M.render) try { M.soft = (await import('./soft.js')).createSoft(M, M.render.root); M.fx = await (await import('./fx.js')).createFx(M); } catch (e) { M.warn('effects: ' + (e.message || 'a picture is missing')); } M.render?.every?.(); if (ctx.gfx?.warm) ctx.scene?.traverse(o => { if (o.isMesh && /^matter/.test(o.name)) ctx.gfx.warm(o); }); if (opt.trial) { M.actorIds = [...IDS, ...GUNS]; ctx.player ||= { pos: V(0, 0, 3), vel: V(), yaw: 0, alive: true, solid: false };   /* he looks on and is in nobody's way; solid = true: things can hit him */ M.spawnActor = (id, p, y) => IDS.includes(id) ? spawnDummy(M, id, p, y) : null; } else { M.comers = createComers(M); M.spawnActor = (id, p, y, o) => M.hooks.spawnActor?.(id, p, y, o) || M.comers.call(id, p, y, o); Object.defineProperty(M, 'actorIds', { get: () => M.hooks.actorIds?.() || [...M.comers.ids(), ...GUNS] }); } await opt.extra?.(M); M.findPlaces(); try { M.rules.addGlobal(M.rules.compile(M.data.rules, { mod: null }), null); } catch (e) { M.warn('rules: ' + e.message); }
    // the short way to the most used calls
    const T = M.things, F = M.fields, each = (x, f) => { if (!x) return; if (x.body) f(x); else if (x.isThing) x.parts.slice().forEach(f); };
    Object.assign(M, { spawn: T.spawn, remove: T.remove, get: id => T.things.get(id) || null, ray: T.ray, near: T.near, attachLink: T.makeLink, adapt: M.actors.adapt, drop: M.actors.drop, ram: M.actors.ram, query: M.actors.query, explode: M.blast.explode, shockAt: shock, net: M.nets.net, compileQuery: M.lang.query, climate: F.climate,
      hit: e => e.thing && !e.thing.isThing ? (e.thing.hit(e), { absorbed: e.energy, through: 0, broke: false }) : T.hit(e),
      ignite(x, temp = 650) { if (!x) return false; if (x.isActor) { x.heat?.(60); return true; } if (!x.parts && !x.body) { const g = M.height(x.x, x.z), y = x.y ?? g, near = []; T.near(V(x.x, y, x.z), .45, (p, d) => { if (p.mat.ignite && !p.fire) near.push([d, p]); }); near.sort((a, b) => a[0] - b[0]); const lit = near.slice(0, 3).filter(n => F.ignitePart(n[1], temp)).length > 0; return y - g < .5 && F.litter(x.x, x.z, 1) || lit; } let ok = false; each(x, p => { if (!ok && p.mat.burn && (p.mat.tags.has('tinder') || !x.parts || !x.parts.some(q => q.mat.tags.has('tinder')))) ok = F.ignitePart(p, temp); }); return ok; },
      heat(x, dT) { if (x?.isActor) return x.heat?.(dT); each(x, p => F.raise(p, dT)); },
      douse(x, litres = 1) { if (!x) return; if (x.isActor) return x.douse?.(litres); if (!x.parts && !x.body) { F.wetGround(x.x, x.z, Math.min(2, litres * .2), litres); T.near(V(x.x, x.y ?? M.height(x.x, x.z), x.z), .5 + litres * .08, p => F.wetPart(p, litres * .3)); return; } const n = x.parts?.length || 1; each(x, p => F.wetPart(p, litres / n)); if (x.parts) { const c = x.pos(); F.wetGround(c.x, c.z, 0, litres * .4); } },
      push(x, i, at) { if (!x) return; if (x.isActor) return x.push?.(i, at); const b = x.body || x.main; if (!b) return; if (b.rb && !b.fixed) b.rb.applyImpulseAtPoint(i, at || b.c, true); else if (at || x.parts) T.hit({ thing: x.isThing ? x : null, part: x.isThing ? null : x, point: at || b.c, dir: V(i.x, i.y, i.z), energy: Math.hypot(i.x, i.y, i.z) * 2, kind: 'blunt' }); },
      attach(a, b, o = {}) { const pa = a.isThing ? T.nearestPart(a, o.at || b.pos?.() || null) : a, pb = b.isThing ? T.nearestPart(b, o.at || a.pos?.() || null) : b; return T.join(pa, pb, o); }, detach(x) { if (!x) return; if (!x.isThing) return T.loosen(x); if (x.host) M.fit.off(x); for (const p of x.parts.slice()) for (const b of p.bonds.slice()) if (b.other(p).thing !== x) T.breakBond(b, false); T.part(x); } });
    // Empty the yard but keep what is installed; let go of the physics world for good.
    M.clear = () => { M.reset(true); M.actors.sync(); if (opt.trial) M.origin = V(); M.lang.forget(); }; M.free = () => { M.on = false; M.reset(); M.phys.free(); };
    // Something that fits a query, for the trial yard: an item of ours, or a stand-in.
    M.stand = (q, x = 1) => { const f = M.lang.query(q), p = V(x, 0, .3), has = M.query({ what: q, near: p, r: 30 })[0]; if (has) return has; for (const id of M.data.ids) { const bp = M.data.blueprint(id); if (bp && M.lang.fitsBlueprint(q, bp)) return T.spawn(id, { x: p.x, z: p.z, by: 'player' }); } for (const id of IDS) { const a = spawnDummy(M, id, p); if (f(a, null)) return a; M.actors.drop(a); } return null; };
    M.on = true; return M;
  })();
  return M;
}
