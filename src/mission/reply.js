// ARSENAL: what a loud evening does to the people who live in it, and what is left of the farm when you go.
//   Blasts: men near one lie down, then run apart and into cover; after the third they send for more trucks. Fire: nobody stands beside it, whoever is in a burning room comes out. Bombs from the sky: they go under a roof, or out from under yours.
//   reply.count() at the end of the evening: which walls are gone, how many cars, how much ground burned, and who was near. It goes into the story.
const D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), R = Math.random, SPREAD = ['Spread out! Not two in one place!', 'Get away from each other!', 'It comes in here. Move, move!'], HOT = ['Out of there, it burns!', 'Leave it. Let it burn!', 'Back! Get back from it!'], SKY = ['It comes from above! Get under something!', 'Mortar! Off the yard!'];
export function createReply(ctx, M) {
  const ev = ctx.events, P = ctx.player, B = () => ctx.brain?.B, yours = by => by === 'you' || by === 'player' || by === P, play = () => M.phase === 'play' && !M.loading, X = () => ctx.matter, S = () => M.story, W = {};
  let tick = 0, saidT = -99, cars0 = new Map(), had = new Set();
  const FREE = new Set(['surrender', 'rescue', 'flee', 'leave', 'cower', 'douse', 'dragged']), can = u => u.alive && u.K?.person && !u.out_ && !u.surrendered && !u.gone && !u.rest && !FREE.has(u.job?.type);
  const reset = () => { Object.assign(W, { bangs: 0, sum: 0, called: false, burnt: 0, near: {}, ash: 0, big: 0 }); cars0 = new Map(); had = new Set(); saidT = -99; };
  reset();
  // away from p, behind something if there is something
  function away(u, p, far, why) { const L = B()?.plan; if (!L || !can(u)) return false; const d = Math.max(.5, D(u, p)), ux = (u.x - p.x) / d, uz = (u.z - p.z) / d, a = (R() - .5) * 1.3, c = Math.cos(a), s = Math.sin(a), to = { x: u.x + (ux * c - uz * s) * far, z: u.z + (ux * s + uz * c) * far }, q = L.pickCover?.(u, p, { near: to, r: 14, min: d + far * .4 }) || L.ground?.(to.x, to.z) || to; if (!Number.isFinite(q.x) || !Number.isFinite(q.z)) return false; L.give(u, 'retreat', q, { risk: true, keep: 2, why }); u.running = true; return true; }
  const shout = (u, list, k = 9) => { const t = B()?.talk, n = M.time; if (!t || !u || n - saidT < k) return; saidT = n; t.urgent?.(u.who || u.name, list[Math.floor(R() * list.length)], 'reply'); };
  ev.on('explosion', e => {
    if (!play() || !yours(e.by) || !(e.power >= .4)) return; W.bangs++; W.sum += e.power; W.big = Math.max(W.big, e.power); const b = B(); if (!b) return; const r = 9 + e.power * 6; b.nerve?.shock?.(e.x, e.z, r, .16 + .07 * Math.min(5, e.power)); let first = null, n = 0;
    for (const u of b.units || ctx.brain.units) { if (!u.K?.person || u.gone) continue; const d = D(u, e); if (d < 4 + e.power * 1.6) W.near[u.id] = u.who || u.name || '?'; if (!can(u) || d > r) continue; first ||= u; const t = .5 + d * .03 + R() * .9; if (n++ < 9) M.after?.(t, () => play() && away(u, e, 9 + e.power * 2, 'blast')); }
    // the riders at their desks see the picture go white and hear it through the wall
    for (const u of ctx.brain.units) if (u.alive && u.tele && D(u, e) < r) u.tele.fear = Math.min(1.5, (u.tele.fear || 0) + .25);
    if (first) shout(first, SPREAD); if (!W.called && (W.sum > 6 || W.bangs > 5) && b.W?.relay !== false) { W.called = true; M.after?.(4 + R() * 3, () => { if (!play()) return; const l = b.plan?.reinforce; b.raise?.(2); l?.(); }); }
  });
  ev.on('mortar', e => { W.sky = M.time; const Y = ctx.site?.plan; if (Y && D(e, Y) < 1000) for (const u of ctx.brain?.units || []) if (can(u) && D(u, Y) < 90 && R() < .3) M.after?.(14 + R() * 4, () => { if (play() && can(u)) { shout(u, SKY, 25); } }); });
  // ---------------------------------------------------------------- every half second: who stands too near a fire
  function update(dt) {
    if ((tick -= dt) > 0) return; tick = .5; if (!play()) return; const F = X()?.fields; W.ash = Math.max(W.ash, F?.stats?.litter || 0); if (!cars0.size) for (const v of ctx.vehicles?.list || []) cars0.set(v, !!v.dead);
    const hot = (F?.blazes || []).filter(b => b.kw > 60); if (!hot.length) return; W.hot = Math.max(W.hot || 0, ...hot.map(b => b.kw));
    for (const u of ctx.brain?.units || []) { if (!can(u)) continue; let w = null, m = 9; for (const b of hot) { const l = D(u, b) - 1.6 - Math.sqrt(b.kw) * .14; if (l < m) { m = l; w = b; } } if (w && m < 0 && !(u.fireT > M.time)) { u.fireT = M.time + 3; away(u, w, 8, 'fire'); if (R() < .4) shout(u, HOT, 14); } }
  }
  // ---------------------------------------------------------------- what is left
  const walls = () => { const T = ctx.site?.farm?.things || {}, out = []; for (const id in T) { const t = T[id]; if (!t?.whole || !(t.farm?.walls || /silo|mast|crib/.test(id))) continue; const k = t.gone ? 1 : 1 - t.parts.filter(p => !p.gone).length / t.whole; let black = 0; for (const p of t.parts) if (!p.gone && (p.fire > 0 || p.char > .35)) black++; black /= t.whole; if (k > .02 || black > .12) out.push({ id, k, black, name: (t.farm.name || t.name || id).toLowerCase() }); } return out.sort((a, b) => b.k - a.k); };
  const few = n => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n] || String(n), list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1), cap = s => s[0].toUpperCase() + s.slice(1);
  function sum() {
    const all = walls(), fell = all.some(q => q.id === 'mast') && !M.layers?.mast?.on, w = fell ? all.filter(q => q.id !== 'mast') : all, down = w.filter(q => q.k > .45), burnt = w.filter(q => q.k <= .45 && q.black > .12), open = w.filter(q => q.k <= .45 && !(q.black > .12)), cars = [...cars0].filter(([v, dead]) => !dead && v.dead).length, U = ctx.brain?.units || [], near = Object.keys(W.near).map(id => U.find(u => String(u.id) === id)).filter(Boolean), hurt = near.filter(u => !u.alive || u.out_).length; const lines = []; if (fell) lines.push('The relay mast lies on the ground');
    if (down.length) lines.push(`${cap(list(down.map(q => 'the ' + q.name)))} ${down.length > 1 ? 'are' : 'is'} gone`); if (burnt.length) lines.push(`${cap(list(burnt.map(q => 'the ' + q.name)))} ${burnt.length > 1 ? 'are' : 'is'} black from fire`); if (open.length) lines.push(`${open.length > 3 ? cap(few(open.length)) + ' buildings have' : cap(list(open.map(q => 'the ' + q.name))) + (open.length > 1 ? ' have' : ' has')} holes that were not there`);
    if (cars) lines.push(`${cap(few(cars))} ${cars > 1 ? 'cars' : 'car'} will not drive again`); if (W.ash > 30) lines.push(`${W.ash > 300 ? 'A field' : 'A room'}'s worth of leaves burned`);
    if (W.bangs > 1) lines.push(near.length ? `${cap(few(near.length))} ${near.length > 1 ? 'men were' : 'man was'} beside your blasts. ${hurt ? cap(few(hurt)) + (hurt > 1 ? ' did' : ' did') + ' not get up' : 'All of them got up again'}` : 'Nobody stood beside your blasts'); return lines;
  }
  const count = () => { const l = sum(); if (l.length) S().add('count', l.join('. ') + '.', P.pos, { big: true }); return l; };
  return { update, reset, count, sum, save: () => ({ bangs: W.bangs, sum: W.sum, called: W.called, near: { ...W.near }, ash: W.ash, dead: [...cars0].filter(q => q[1]).map(q => q[0].type) }), load(d) { reset(); if (d) { W.bangs = d.bangs | 0; W.sum = +d.sum || 0; W.called = !!d.called; W.near = { ...d.near }; W.ash = +d.ash || 0; } }, W };
}
