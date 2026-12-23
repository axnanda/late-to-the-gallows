// Guns in and out of hands. A gun somebody carries is an actor of kind gun (the player's: src/guns/parts.js; everybody else's: here); one that nobody carries is a thing, gun_<id> (src/data/guns.js).
//   F.of(actor) -> the gun he has on him, or null     F.all() -> every gun somebody carries     F.loose(gun) -> the same gun as a thing, out of his hands, where it was
//   F.arm(thing) -> true: the player has it now       F.natives: what the hands offer            F.man: the mounted gun you stand behind     F.step(dt)
// So no word of the language needs to know about guns: whatever moves, fixes, pulls or drops one asks F.loose first and goes on with a thing.
import { V, Q, dist, dist2, qrot, qmul, qyaw, qeuler, add } from './math.js';
import { isThing, isActor } from './lang.js';
import { DEFS, HOLD } from '../guns/specs.js';
const NEAR = 14, REACH = 1.9;
export function createFirearms(M, opt = {}) {
  const { ctx } = M, F = M.firearms = { man: null, natives: [] }, T1 = V(), his = new Map(), down = new Map(), worn = new Map(), P = () => opt.trial ? null : ctx.player, U = a => a.ref;
  const gunId = x => isThing(x) ? x.state?.gun : x?.gunId || x?.ref?.id || String(x?.id || '').replace(/^gun:/, ''), known = id => HOLD[id] && DEFS[id] ? id : 'm4', name = id => (DEFS[id]?.name || 'gun').toLowerCase().replace(/^the /, '');
  F.inHand = x => { if (!isActor(x) || x.kind !== 'gun' || x.gone) return false; if (x.ref?.u) return armed(x.ref.u); const p = P(); return p ? p.weapon === gunId(x) && !M.hands?.main : x.side === 'mine'; };          /* the gun that is up, his or yours; the others hang on the back */
  F.isGun = x => isThing(x) ? !!x.state?.gun && !x.pocket : x?.kind === 'gun';
  // ---- what others carry
  const armed = u => !!u && !!u.K?.gun && !!u.K.person && !u.gunDown && !u.op && !u.gone;
  F.of = a => { const u = isActor(a) && a.kind !== 'player' ? U(a) : null; if (!armed(u)) return null; let g = his.get(u); if (!g || g.gone) his.set(u, g = M.actors.adapt({ kind: 'gun', id: 'gun:' + (u.id || 'his'), name: `${a.name}'s carbine`, gunId: known(u.gun), owner: a, ref: { u, gun: true }, tags: ['weapon', 'gun', known(u.gun)], mass: DEFS[known(u.gun)].kg || 3, radius: .1, height: .2, seen_: false, became: null, away: () => !armed(u) && !(g?.became && !g.became.gone), pos: v => { if (g?.became && !g.became.gone) return g.became.pos(v); a.pos(v); const y = a.yaw?.() || 0; v.x -= Math.sin(y) * .35; v.z -= Math.cos(y) * .35; v.y += u.asleep || u.out_ || u.alive === false ? .1 : 1.15; return v; }, live: { rounds: { get: () => u.mag || 0, set: n => { u.mag = Math.max(0, Math.round(n)); } } } })); return g; };
  F.all = () => { const out = F.mine(); if (opt.trial) { for (const a of [...M.actors.actors]) { const g = a.kind !== 'gun' && F.of(a); if (g) out.push(g); } return out; } for (const u of ctx.brain?.units || []) if (armed(u)) { const a = M.actors.of(u), g = a && F.of(a); if (g) out.push(g); } return out; };
  // the player's own: rounds in it and on you, for the rules
  F.mine = () => { const p = P(), G = ctx.guns; if (!p?.slots || !G?.ref) return []; return p.slots.map(id => { if (!id || !G.defs?.[id]) return null; const a = G.ref(id).actor; if (a && !a.live) a.live = { rounds: { get: () => p.ammo?.[id] || 0, set: n => { p.ammo[id] = Math.max(0, Math.min(Math.round(n), Math.max(p.ammo[id] || 0, M.value(a, 'mag', DEFS[id].mag || 1)))); } }, spare: { get: () => p.spare?.[id] || 0, set: n => { p.spare[id] = Math.max(0, Math.min(999, Math.round(n))); } } }; return a; }).filter(Boolean); };
  F.count = (x, k) => isThing(x) ? x.state?.[k] : (x.live || F.mine().length >= 0 && x.live)?.[k]?.get() ?? 0;
  // ---- out of the hands
  const lay = (id, p, o = {}) => { const t = M.things.spawn('gun_' + known(id), { x: p.x, z: p.z, up: Math.max(.05, p.y - M.height(p.x, p.z)), q: qmul(Q(), qyaw(Q(), o.yaw || 0), qeuler(Q(), [0, 0, 78])), by: o.by }); if (!t) return null; t.debris = false; Object.assign(t.state, { rounds: Math.round(o.rounds || 0), spare: Math.round(o.spare || 0) }); if (o.load) t.load_ = o.load; return t; };
  F.loose = x => {
    if (!isActor(x) || x.kind !== 'gun' || x.gone) return x; if (x.became && !x.became.gone) return x.became; const at = x.pos(V()), id = gunId(x), u = x.ref?.u;
    if (u) { if (!armed(u)) return null; const t = lay(id, at, { yaw: u.yaw, rounds: u.mag }); if (!t) return null; x.became = t; u.gunDown = true; u.mag = 0; u.person?.hold?.(null); down.set(u, { t, next: M.clock + 2.5 }); M.emit?.(t, 'off', x.owner, {}); return t; }
    const p = P(); if (!p?.arms?.save) { const t = lay(id, at.y > .05 ? at : M.eye, { rounds: 5, by: 'player' }); if (t) { x.became = t; M.actors.actors.delete(x); } return t; }      // (the yard: a stand-in lies there instead)
    if (!p.slots.includes(id)) return null; const j = p.arms.save(), y = p.yaw, now = p.weapon === id;
    const t = lay(id, { x: p.pos.x - Math.sin(y) * .7, y: p.pos.y + (now ? 1 : .6), z: p.pos.z - Math.cos(y) * .7 }, { yaw: y, by: 'player', rounds: j.ammo?.[id], spare: j.spare?.[id], load: { tube: j.tube?.[id], chamber: j.chamber?.[id], loads: j.loads?.[id] } }); if (!t) return null;
    p.arms.load({ ...j, slots: j.slots.filter(s => s !== id), weapon: now ? null : p.weapon }); if (now) { p.gun = null; p.weapon = null; p.person?.hold?.(null); p.aim = 0; p.holding = null; } x.became = t; if (F.man?.id === id) F.man = null; ctx.events?.emit?.('gun:laid', { id, thing: t }); return t;
  };
  // ---- into the hands
  F.full = id => { const p = P(); return !p?.slots || p.slots.includes(id) ? '' : p.slots.length >= 5 ? 'You carry enough. Put one down first.' : ''; };
  F.arm = (t, o = {}) => {
    const p = P(), id = gunId(t); if (!p?.arms?.save || !isThing(t) || t.gone || !HOLD[id]) return false; if (F.full(id)) { if (!o.quiet) M.tell(F.full(id)); return false; } const s = t.state, L = t.load_ || {}, j = p.arms.save();
    if (j.slots.includes(id)) { p.spare[id] = (p.spare[id] || 0) + (s.rounds || 0) + (s.spare || 0); s.rounds = s.spare = 0; return true; }      // one like yours: its rounds
    if (t.host) M.fit.off(t, true); j.slots = [...j.slots, id]; j.ammo = { ...j.ammo, [id]: s.rounds || 0 }; j.spare = { ...j.spare, [id]: s.spare || 0 }; for (const k of ['tube', 'chamber', 'loads']) if (L[k] !== undefined) j[k] = { ...j[k], [id]: L[k] }; if (o.now !== false) j.weapon = id; M.things.remove(t, true); p.arms.load(j); return true;
  };
  // given to somebody: a man who had put his down has it again, anybody else holds it
  F.give = (t, a) => { const u = isActor(a) ? U(a) : null; if (!isThing(t) || !t.state?.gun || !u?.K?.gun || !u.K.person || !u.gunDown) return false; u.mag = t.state.rounds; u.gunDown = false; u.person?.hold?.(u.person.rifle || null); down.delete(u); M.things.remove(t, true); return true; };
  const helpless = u => u && (u.alive === false || u.asleep || u.tied || u.surrendered || u.out_ === 'down'), mine = (id, n, o) => ({ id, name: n, hold: 0, reach: 2.5, ok: true, why: '', native: true, ...o });
  const place = (t, g) => { const S = t.bp.sockets || {}; return Object.keys(S).find(n => (S[n].holds || S[n].role === 'mount') && M.fit.takes(t, n, g) && M.fit.free(t, n)); };
  F.natives.push(
    // a gun that lies, hangs or sits somewhere
    t => { if (!isThing(t) || !t.state?.gun || t.held === 'player') return null; const id = gunId(t), have = P()?.slots?.includes(id), n = (t.state.rounds || 0) + (t.state.spare || 0), hot = t.parts.some(p => p.temp > 70); if (have && !n) return null; const why = hot ? 'Too hot to touch.' : F.full(id); return mine('take_gun', have ? `Take its ${n} rounds` : `Take the ${name(id)}`, { target: t, hold: .4, ok: !why, why, run() { F.arm(t); } }); },
    t => { if (!isThing(t) || !t.state?.gun || !t.host || P()?.slots?.includes(gunId(t))) return null; const p = P(), a = t.pos(T1), ok = !!p && Math.hypot(a.x - p.pos.x, a.z - p.pos.z) < REACH - .15; return mine('man_gun', `Get behind the ${name(gunId(t))}`, { target: t, hold: .3, ok, why: 'You have to stand right at it.', run() { F.stand(t); } }); },
    // what is in your hands goes where a gun belongs
    t => { const p = P(), id = p?.weapon; if (!id || M.hands.main || !isThing(t) || !t.bp.sockets) return null; const g = F.mine().find(a => gunId(a) === id), s = g && place(t, g); return s ? mine('set_gun', `Set the ${name(id)} in the ${s.replace(/_/g, ' ')}`, { target: t, hold: 1, noise: 5, run() { const x = F.loose(g); if (x) M.fit.fit(x, t, s); } }) : null; },
    // his, when he cannot say no
    t => { const a = isActor(t) && t.kind !== 'gun' ? t : null, g = a && helpless(U(a)) && F.of(a); if (!g) return null; const id = gunId(g), have = P()?.slots?.includes(id), why = F.full(id); return mine('his_gun', have ? 'Take his rounds' : `Take his ${name(id)}`, { target: t, hold: .8, noise: 3, ok: !why, why, run() { const x = F.loose(g); if (x) { if (have) x.state.spare += 60; F.arm(x); } } }); });
  // ---- behind a mounted gun: it is in your hands and rests on what carries it. Step away and it is back in its place.
  F.stand = t => { const id = gunId(t), h = t.host, s = t.socketed, at = t.pos(V()); if (!h || !F.arm(t, { quiet: true })) return false; F.man = { id, host: h, socket: s, spot: at, at: () => h.gone ? at : M.fit.point(h, s) || at }; return true; };
  F.back = () => { const m = F.man; F.man = null; const p = P(); if (!m || !p?.slots?.includes(m.id)) return; const g = F.mine().find(a => gunId(a) === m.id), t = g && F.loose(g); if (!t || m.host.gone) return; if (M.fit.names(m.host).includes(m.socket)) M.fit.fit(t, m.host, m.socket); else M.fit.stick(t, m.host, { at: m.spot }); };
  // ---- shots from a gun nobody holds: the round it really has in it
  F.on = x => { const t = M.lang.thingOf(x); if (!isThing(t)) return null; if (t.state?.gun && !t.pocket) return t; for (const f of t.fitted || []) if (f.state?.gun) return f; return null; };
  F.fire = (t, to, by) => {
    const id = gunId(t), G = ctx.guns, p = P(); if (!(t.state.rounds > 0)) { M.noise(t.main.c.x, t.main.c.y, t.main.c.z, 3, 'click', null); return false; } t.state.rounds--; const q = t.turn(Q()), z = -(DEFS[id].len || .8) * .7, m = add(V(), t.place(V(), V()), qrot(V(), q, V(0, .02, z))), d = to ? V(to.x - m.x, to.y - m.y, to.z - m.z) : qrot(V(), q, V(0, 0, -1)), l = Math.hypot(d.x, d.y, d.z) || 1; d.x /= l; d.y /= l; d.z /= l;
    t.main.rb?.applyImpulseAtPoint?.(V(-d.x * 2.2, .3, -d.z * 2.2), m, true); if (G?.shoot && p?.pos?.clone && !DEFS[id].beam) { G.shoot({ id, by: by?.kind === 'player' || !by ? 'you' : by.ref || by, origin: p.pos.clone().set(m.x, m.y, m.z), dir: p.pos.clone().set(d.x, d.y, d.z), spread: .004 }); return true; } M.shoot({ from: m, to: V(m.x + d.x * 100, m.y + d.y * 100, m.z + d.z * 100), speed: DEFS[id].speed || 800, by }); return true;
  };
  // ---- as things go on
  let slow = 0; F.step = dt => {
    const m = F.man, p = P(); if (m) { const a = m.at(); if (!p?.slots?.includes(m.id)) F.man = null; else if (p.weapon !== m.id || p.vehicle || m.host.gone || Math.hypot(a.x - p.pos.x, a.z - p.pos.z) > REACH) F.back(); }
    for (const [t, g] of worn) { if (t.gone || !t.main) { g.removeFromParent?.(); worn.delete(t); continue; } const v = t.place(V(), V()), q = t.turn(Q()); g.position.set(v.x, v.y, v.z); g.quaternion.set(q.x, q.y, q.z, q.w); g.visible = !t.held || !!t.host; }
    if ((slow -= dt) > 0) return; slow = .5; for (const t of M.things.things.values()) if (t.state?.gun && !worn.has(t) && !t.gone) dress(t); const B = ctx.brain; if (opt.trial || !B?.units) return;
    // he was told to drop it, or gave up: then it lies there. A free man goes and takes his gun up again.
    for (const u of B.units) if (u.gunDown && u.K?.person && u.alive !== false && !down.has(u)) { const a = M.actors.of(u), q = a?.pos(V()); if (q) { const near = [...M.things.things.values()].find(t => t.state?.gun === 'm4' && !t.host && !t.gone && dist(t.pos(T1), q) < NEAR && ![...down.values()].some(w => w.t === t)); /* (a loaded game: his is lying there already) */ const t = near || lay('m4', V(q.x + .4, q.y + .6, q.z), { yaw: u.yaw, rounds: 20 }); if (t) { u.person?.hold?.(null); down.set(u, { t, next: 0 }); } } }
    for (const [u, w] of down) { const t = w.t; if (!u.gunDown) { down.delete(u); continue; } if (u.alive === false || u.gone || t.gone || t.host || t.held) continue; if (u.asleep || u.tied || u.surrendered || u.out_ || u.job?.type === 'surrender' || u.trust >= .6) continue; const d = dist(t.pos(T1), { x: u.x, y: T1.y, z: u.z }); if (d > NEAR || M.clock < w.next && !w.off) continue; w.off = true; const v = t.main?.v; if (v && Math.hypot(v.x, v.z) > 1.5) continue; if (d < 1.3) { F.give(t, M.actors.of(u)); continue; } if (M.clock > w.next) { w.next = M.clock + 4; B.order?.(u, { order: 'go', at: { x: T1.x, z: T1.z }, for: 5, run: true }); } }
    for (const [u, g] of his) if (g.gone || u.left) his.delete(u);
  };
  // The real model of the gun instead of its few parts.
  function dress(t) { const G = ctx.guns, S = ctx.scene; if (!G?.model || !S?.add || !M.render?.moved || opt.trial) { worn.set(t, { position: { set() { } }, quaternion: { set() { } } }); return; } const g = G.model(gunId(t), { lod: 1 }); if (!g?.position) return; g.name = 'gun lying about'; S.add(g); worn.set(t, g); const skin = { ride: () => true, look() { }, strip() { } }; for (const p of t.parts) p.skin = skin; M.render.moved(t.parts); }
  F.reset = () => { F.man = null; for (const g of worn.values()) g.removeFromParent?.(); worn.clear(); down.clear(); for (const g of his.values()) M.actors.drop(g); his.clear(); }; void dist2; return F;
}
