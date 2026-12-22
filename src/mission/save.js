// Checkpoints: the whole evening in one plain object, kept in memory (three of them) and the newest one in the browser.
// When: leaving the van, after each service or side job, and when it has been calm for 20 s with nobody within 60 m.
import { store } from './store.js';
import { clockText } from '../clock.js';
const r2 = v => Math.round(v * 100) / 100, // Only what can be written down: numbers, words, lists and plain objects. Men, meshes and whatever points in circles stay out.
  copy = (o, d = 0) => { if (o === null || typeof o === 'string' || typeof o === 'boolean') return o; if (typeof o === 'number') return Number.isFinite(o) ? o : null; if (typeof o !== 'object' || d > 14) return undefined; if (Array.isArray(o) || ArrayBuffer.isView(o)) return Array.from(o, x => copy(x, d + 1) ?? null); if (o.isObject3D || o.isMaterial || o.isTexture) return undefined; if (o.isVector3) return { x: o.x, y: o.y, z: o.z }; if (o.isQuaternion) return { x: o.x, y: o.y, z: o.z, w: o.w }; if (o instanceof Set) return copy([...o], d + 1); const p = Object.getPrototypeOf(o); if (p && p !== Object.prototype || o.K && 'alive' in o) return undefined; const r = {}; for (const k in o) { const v = copy(o[k], d + 1); if (v !== undefined) r[k] = v; } return r; }, D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export function createSaves(ctx, M) {
  const S = { list: [], calm: 0, auto: true }, P = ctx.player; let wait = 0;
  S.reset = () => { S.list.length = 0; S.calm = 0; wait = 0; S.later = null; };
  const allowed = kind => { const d = M.difficulty; return d < 2 || kind === 'van' || d === 2 && kind === 'layer'; };                   // hard: only after something was achieved. Live free: only the van
  S.pack = (label = '', kind = 'calm') => {
    const B = ctx.brain, W = B.state || {}, v = P.vehicle, V = ctx.vehicles.list;
    return copy({ v: 1, kind, label, seed: M.seed, difficulty: M.difficulty, way: M.way, items: M.items, load: M.load && { ...M.load }, time: M.time, clock: ctx.clock.save(), weather: ctx.weather.save?.(), log: ctx.hud?.log, tonight: M.dossier?.tonight, layers: M.layers.save(), story: M.story.save(), counts: M.counts, drive: M.drive, objectives: Object.fromEntries(Object.entries(ctx.site.objectives).map(([k, o]) => [k, !!o.alive])), gate: { open: !!ctx.site.gate.open, broken: !!ctx.site.gate.broken },
      player: P.save ? P.save() : { x: r2(P.pos.x), z: r2(P.pos.z), yaw: r2(P.yaw), pitch: r2(P.pitch), stance: P.stance, health: r2(P.health), weapon: P.weapon, slots: P.slots, ammo: P.ammo, spare: P.spare }, car: v ? V.indexOf(v) : -1, seat: P.seatAt || null, kit: ctx.kit?.save?.(), mud: ctx.signal?.mud, on: [...(ctx.signal?.on || [])],
      cars: V.map(q => q.save && q.restore ? q.save() : { x: r2(q.pos.x), z: r2(q.pos.z), yaw: r2(q.yaw), health: r2(q.health), seen: !!q.root.visible }), units: B.units.map(u => ({ id: u.id, name: u.name, kind: u.kind, alive: u.alive, asleep: !!u.asleep, hp: r2(u.hp), x: r2(u.x), z: r2(u.z), yaw: r2(u.yaw), on: u.on, tagged: !!u.tagged, gone: !!u.gone, found: !!u.found, post: u.post && !u.route ? { x: u.post.x, z: u.post.z, yaw: u.post.yaw } : null, body: u.K?.person && u.body ? { x: u.body.x, y: u.body.y, z: u.body.z, hidden: u.body.hidden, spot: typeof u.body.spot === 'object' ? null : u.body.spot } : null })),
      brain: B.save ? B.save() : { mem: { ...B.mem, spots: undefined }, alert: Math.min(1, W.alert || 0) }, matter: ctx.matter?.save?.(), jobs: M.jobs?.save?.(), more: M.pack?.() });
  };
  S.make = (label, kind = 'calm') => { if (!allowed(kind) || M.held || M.riding || !P.alive || M.phase !== 'play') return null; if (kind !== 'van' && ctx.body?.calm && !ctx.body.calm()) { if (kind !== 'calm') S.later = [label, kind]; return null; }      /* never keep a moment you are bleeding to death in; a thing you achieved is kept as soon as you are not */ let d; try { d = S.pack(label, kind); } catch (e) { console.error('save', e); return null; } const c = { t: M.time, hour: ctx.clock.hour, label, kind, d }; const L = S.list; if (kind === 'van') L.length = 0; L.push(c); while (L.length > 3) L.splice(L[0].kind === 'van' ? 1 : 0, 1); if (S.auto) S.keep(c); ctx.events.emit('saved', { label, kind }); return c; };
  // The browser keeps the newest one. If the woods are full of broken things and it does not fit, it is kept without them.
  S.keep = c => { const o = { at: Date.now(), hour: c.hour, label: c.label, d: c.d }; if (store.set('run', o) || !store.lasts) return true; if (o.d.matter) { store.del('run'); return store.set('run', { ...o, d: { ...o.d, matter: undefined } }); } return false; };
  S.kept = () => { const o = store.get('run'); return o?.d?.v === 1 ? o : null; }; S.forget = () => store.del('run');
  const ago = s => s < 50 ? `${Math.max(5, Math.round(s / 5) * 5)} seconds ago` : s < 100 ? 'A minute ago' : `${Math.round(s / 60)} minutes ago`, num = { 5: 'Five', 10: 'Ten', 15: 'Fifteen', 20: 'Twenty', 25: 'Twenty-five', 30: 'Thirty', 35: 'Thirty-five', 40: 'Forty', 45: 'Forty-five', 50: 'Fifty' };
  // What the death card offers, newest first: [{name, note, c}]
  S.offers = () => S.list.slice().reverse().map(c => ({ c, name: c.kind === 'van' ? 'The van' : ago(M.time - c.t).replace(/^\d+/, q => num[q] || q), note: `${clockText(c.hour)}${c.label ? ', ' + c.label : ''}` }));
  S.update = dt => {
    if ((wait -= dt) > 0) return; wait = .5; const B = ctx.brain, p = P.pos; let near = false; for (const u of B.units) if (u.alive && !u.asleep && (u.K.person || u.kind === 'sentry') && D(u, p) < 60) { near = true; break; }
    if (S.later && ctx.body?.calm?.()) { const l = S.later; S.later = null; S.make(...l); }
    S.calm = B.phase === 'calm' && !near && P.alive && !(P.vehicle && Math.abs(P.vehicle.speed) > 1) ? S.calm + .5 : 0; const last = S.list[S.list.length - 1]; if (S.calm >= 20 && (!last || M.time - last.t > 45) && (!last || D(p, last.at || { x: 1e9, z: 0 }) > 25 || M.time - last.t > 240)) { const c = S.make(M.where?.(p) || '', 'calm'); if (c) c.at = { x: p.x, z: p.z }; S.calm = 0; }
  };
  return S;
}
