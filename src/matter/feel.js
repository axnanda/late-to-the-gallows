// Bodies against things. What falls, rolls, swings or flies hurts whoever it meets; what stands still feels whoever walks into it.
// One call for every blow that a thing gives to somebody (things.js makes it for each contact, others may make it too):
//   M.feel.strike(a, {energy (J), speed (m/s), mass (kg of what struck), dir (unit, the way the blow goes), point, thing, by})
// It adds {kind: 'blunt', zone: 'head'|'chest'|'belly'|'armL'|'armR'|'legL'|'legR' (persons only), by: who threw, built or let go of it} and hands it to
//   a.struck(e)   if this body has an answer of its own (machines, cars), else to
//   a.hit(e)      like any other blow.
// What somebody carries, wears, drags or stands on never strikes him, and what lies still does not either, however hard he runs into it.
import { V, Q, clamp, qirot, sub } from './math.js';
import { wpos, wquat } from './things.js';
import { isThing } from './lang.js';
const PERSON = new Set(['guard', 'officer', 'operator', 'local', 'person', 'player']);
export function createFeel(M) {
  const T1 = V(), T2 = V(), T3 = V(), Q1 = Q(), last = new Map(), soft = new Map(), feelers = new Set(), pace = new Map(), touching = new Map(); let tick = 0;
  // Which part of a person a point lies on, by its height above his feet and its side.
  const zone = (a, p) => { if (!PERSON.has(a.kind) || !p) return undefined; a.pos(T1); const k = clamp((p.y - T1.y) / (a.height || 1.75)), y = a.yaw?.() || 0, side = (p.x - T1.x) * Math.cos(y) - (p.z - T1.z) * Math.sin(y); return k > .85 ? 'head' : k < .46 ? side > 0 ? 'legR' : 'legL' : Math.abs(side) > .19 && k < .8 ? side > 0 ? 'armR' : 'armL' : k > .62 ? 'chest' : 'belly'; };
  function strike(a, e) {
    if (!a || a.gone || !(e.energy > 8) || !(e.speed > 1.2)) return false; const t = e.thing, me = a.kind === 'player';
    if (t && (t.host === a || t.held === a || me && (t.held === 'player' || M.hands?.drag === t))) return false;
    if (e.point && e.dir?.y > .7 && a.kind !== 'vehicle') { a.pos(T1); if (e.point.y < T1.y + .3) return false; }           // it is under his feet
    const l = last.get(a); if (l && M.clock >= l.t && M.clock - l.t < .3 && e.energy < l.e * 1.4) return false; last.set(a, { t: M.clock, e: e.energy });
    const b = { kind: 'blunt', ...e, dir: { ...e.dir }, point: e.point ? { ...e.point } : null, zone: e.zone || zone(a, e.point), by: e.by !== undefined ? e.by : t?.by ?? null, what: t?.name || e.what };
    if (a.struck && (b.kind === 'blunt' || !PERSON.has(a.kind))) a.struck(b); else a.hit?.(b); if (a.kind !== 'vehicle' && b.dir && e.mass) { const m = a.mass || 80, k = Math.min(6 * m, e.mass * m / (e.mass + m) * e.speed) * .7; a.push?.(V(b.dir.x * k, Math.max(0, b.dir.y * k), b.dir.z * k), b.point); } return true;
  }
  // A log does not stop at a man: what is heavy goes on with what speed is left, and for half a second his body does not hold it up.
  function plough(a, b, v, w) { const m = a.mass || 80; if (!b?.rb || b.fixed || b.mass < m * .4) return; const k = b.mass / (b.mass + m * .8), h = M.actors.bodyFor.get(a) || (a.kind === 'player' ? M.phys.youBody : null); b.rb.setLinvel(V(v.x * k, v.y * k, v.z * k), true); b.rb.setAngvel(V(w.x * k, w.y * k, w.z * k), true); if (h?.isValid?.() && h.numColliders()) { const c = h.collider(0); if (!soft.has(c.handle)) soft.set(c.handle, { c, g: c.collisionGroups(), until: M.clock + .5 }); else soft.get(c.handle).until = M.clock + .5; c.setCollisionGroups(0); } }

  // A prop that is pulled out is out: for a moment it stops nothing, so that what lay on it can fall.
  function ghost(b, secs = .45) { if (!b.rb) return; for (let i = 0; i < b.rb.numColliders(); i++) { const c = b.rb.collider(i); if (!soft.has(c.handle)) soft.set(c.handle, { c, g: c.collisionGroups(), until: M.clock + secs }); c.setCollisionGroups(M.phys.GROUPS.slip); } }

  // ---- what stands still. (The engine makes no contact between what is fixed and a body that is moved by hand.)
  // Who has to feel: a thing with a rule on touch, whatever such a thing is fitted to, and what a rule of a mod names.
  const wants = () => M.rules?.wants('touch'), hears = t => !!t?.rules?.on.touch;
  function gather() {
    feelers.clear(); if (!wants()) return; const G = M.rules.globals.filter(r => r.on === 'touch' && r.q), named = x => G.some(r => { try { return r.q(x, null); } catch { return false; } });
    for (const t of M.things.things.values()) { if (t.gone) continue; const own = hears(t) || (t.fitted || []).some(f => f.rules?.on.touch?.some(r => r.host)); if (!own && !(G.length && named(t))) continue; if (!t.touchy) M.things.listen(t); feelers.add(t); }
    for (const a of M.actors.actors) if ((a.fitted || []).some(f => f.rules?.on.touch?.some(r => r.host)) || G.length && named(a)) feelers.add(a);
  }
  const gap = (p, x, y, z) => { T2.x = x; T2.y = y; T2.z = z; sub(T3, T2, wpos(p, T1)); qirot(T3, wquat(p, Q1), T3); return Math.hypot(Math.max(0, Math.abs(T3.x) - p.size[0] / 2), Math.max(0, Math.abs(T3.y) - p.size[1] / 2), Math.max(0, Math.abs(T3.z) - p.size[2] / 2)); };
  const A = V(), B = V(); function meets(a, t) {                                        // does this body touch a part of that thing? -> the part
    const r = (a.kind === 'player' ? .28 : Math.min(a.radius, 1)) + .08, h = a.height || 1.7; a.pos(A); for (const b of new Set(t.parts.map(p => p.body))) { if (!b?.fixed || Math.hypot(b.c.x - A.x, b.c.z - A.z) > b.rad + r || A.y > b.c.y + b.rad || A.y + h < b.c.y - b.rad) continue; for (const p of t.parts) if (p.body === b) for (let y = Math.min(r, h / 2); y < h; y += .3) if (gap(p, A.x, A.y + y, A.z) < r) return p; } return null;
  }
  const close = (a, b) => { a.pos(A); b.pos(B); return Math.hypot(A.x - B.x, A.z - B.z) < Math.min(a.radius, 1) + Math.min(b.radius, 1) + .1 && A.y < B.y + b.height && B.y < A.y + a.height; };
  function felt(x, a, part, was) { const k = was?.get(a), v = Math.max(pace.get(a)?.v || 0, x.isActor ? pace.get(x)?.v || 0 : 0); if (!k || M.clock - k > .5) { M.emit(x, 'touch', a, { speed: Math.max(.1, Math.min(v, 30)), part }); return M.clock; } return k; }
  function standing() {
    for (const a of M.actors.actors) { if (a.gone) { pace.delete(a); continue; } a.pos(A); const q = pace.get(a), dt = q ? M.clock - q.t : 0; if (!q || dt > .4 || dt <= 0) { pace.set(a, { x: A.x, z: A.z, t: M.clock, v: q?.v || 0 }); continue; } const v = Math.hypot(A.x - q.x, A.z - q.z) / dt; q.v = v > q.v ? v : q.v * .8 + v * .2; q.x = A.x; q.z = A.z; q.t = M.clock; }
    for (const x of feelers) { if (x.gone) { feelers.delete(x); touching.delete(x); continue; } if (isThing(x) && !x.parts.some(p => p.body?.fixed)) continue; const was = touching.get(x), now = new Map(); for (const a of M.actors.actors) { if (a === x || a.gone || a.kind === 'vehicle' || a.kind === 'gun' || a.kind === 'drone' || a.state?.alive === false) continue; const p = isThing(x) ? meets(a, x) : close(x, a) ? a : null; if (p) now.set(a, felt(x, a, isThing(x) ? p : null, was)); } if (now.size) touching.set(x, now); else if (was) touching.delete(x); }
  }
  function step() {
    tick++; if (soft.size) for (const [h, s] of soft) if (M.clock > s.until || M.clock < s.until - 5) { if (s.c.isValid()) s.c.setCollisionGroups(s.g); soft.delete(h); }
    if (tick % 30 === 1) { gather(); if (last.size > 60) last.clear(); } if (feelers.size && tick % 3 === 0) standing();
  }
  return { strike, plough, ghost, zone, step, feelers, gather, reset() { last.clear(); soft.clear(); feelers.clear(); pace.clear(); touching.clear(); } };
}
