// Errands of the garrison: the man who walks out to mend a line, the change of shift, the quiet of the small hours.
// Works with today's brain by moving a man's post for a while; uses brain.errand / brain.shift when BRAIN has them.
const D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export function createCrew(ctx, M) {
  const C = { errands: [], shift: null, night: false }, ev = ctx.events, B = () => ctx.brain, men = () => B().units.filter(u => u.alive && u.K.person && !u.gone && !u.asleep), say = (who, text) => ev.emit('radio', { who, text, voice: who !== 'WARDEN' });
  C.reset = () => { C.errands.length = 0; C.shift = null; C.night = false; };
  const busy = u => C.errands.some(e => e.u === u), home = u => ({ route: u.route, post: u.post, pair: u.pair, trail: u.trail });
  function back(e) { const u = e.u; u.route = e.was.route; u.post = e.was.post; if (e.was.pair?.alive) { u.pair = e.was.pair; u.trail = e.was.trail; } u.job = null; }
  // Send somebody to a place to do something there. work(dt) -> true when it is done. done(ok)
  C.send = (u, to, work, done, o = {}) => {
    if (B().errand) { const e = { u, to, brains: true, t: 0, work }; C.errands.push(e); const end = ok => { const i = C.errands.indexOf(e); if (i >= 0) C.errands.splice(i, 1); done?.(ok); }; e.end = end; if (B().errand(u, { x: to.x, z: to.z, secs: o.secs || 240, work, name: o.name || 'mend' }, end) !== false) return u; const i = C.errands.indexOf(e); if (i >= 0) C.errands.splice(i, 1); return null; }
    const e = { u, to, work, done, was: home(u), t: 0, at: 0, side: o.side || 0 }; u.pair = null; u.trail = false; u.route = null; u.post = { x: to.x, z: to.z, yaw: Math.atan2(-(to.fx ?? 0), -(to.fz ?? 1)) }; u.job = null; C.errands.push(e); return u; };
  const pick = (to, n) => men().filter(u => !busy(u) && u.kind === 'guard' && !u.inside && !u.woods && u.hp > u.maxHp * .5 && !u.captor).sort((a, b) => D(a, to) - D(b, to)).slice(0, n);
  // The technician and one man. Returns false when nobody can go now.
  const WORD = { line: 'Power is out on the west line.', gen: 'The generator does not start.', fibre: 'Lost the outside line. Somebody look at the pole on the west road.', vents: 'Server is running hot. Check the box.', mast: 'Lost the mast, and nothing is broken. Somebody look at the switch.', server: 'The server is off. Somebody look at the box.' };
  C.mend = f => { const L = M.layers, S = L.spots, to = f.k === 'gen' ? S.gen : f.k === 'vents' || f.k === 'server' ? S.server : f.k === 'mast' ? S.mast : S.pole; if (!to || B().alert >= 3) return false; const two = pick(to, 2); if (!two.length) return false; say('WARDEN', `${WORD[f.k]} ${two[0].name}${two[1] ? ', take ' + two[1].name : ''}. Go and mend it.`); C.send(two[0], { x: to.x + .6, z: to.z + .5 }, dt => L.work(f.k, dt), ok => { if (ok) { say(two[0].name, f.k === 'mast' || f.k === 'server' ? 'It was switched off. By hand.' : f.k === 'line' ? 'Fuse is back in. Somebody pulled it.' : f.k === 'fibre' ? 'Splice is good again. That was cut by hand.' : 'Running again.'); ctx.brain.noise?.({ x: to.x, y: 0, z: to.z, kind: 'lure', loud: 5, friendly: true }); } else L.lost(f.k); }); if (two[1]) C.send(two[1], { x: to.x - 2.5, z: to.z + 2 }, () => !busy(two[0]), null); return true; };
  C.update = dt => {
    for (let i = C.errands.length - 1; i >= 0; i--) { const e = C.errands[i], u = e.u; e.t += dt; if (e.brains) { if (!u.alive || u.asleep || e.t > 900) { C.errands.splice(i, 1); } continue; } if (!u.alive || u.asleep || e.t > 900) { C.errands.splice(i, 1); if (u.alive) back(e); e.done?.(false); continue; } if (D(u, e.to) < 3.2 && u.speedNow < .8 && B().phase !== 'contact') { if (e.work(dt)) { C.errands.splice(i, 1); back(e); e.done?.(true); } } }
    if (C.shift && (C.shift.t -= dt) <= 0) endShift();
  };
  // ---- shift change: for four minutes the posts are empty and men walk to and fro in twos. Then other men stand there.
  C.change = hour => {
    ev.emit('shift', { hour }); if (B().shift) { B().shift(hour); return; } if (B().alert >= 2 || C.shift) return; const door = M.house?.() || ctx.site.plan; say('WARDEN', 'Shift change. Four minutes.'); C.shift = { t: 60, hour, list: [] };
    for (const [i, u] of men().filter(u => !busy(u) && u.kind === 'guard' && !u.inside && !u.woods).entries()) { const was = home(u); C.shift.list.push({ u, was }); u.route = null; u.post = { x: door.x + (i % 3) * 1.6 - 1.6, z: door.z + 2 + (i >> 1) * 1.2, yaw: 0 }; u.job = null; }
  };
  function endShift() {                                                // the same places, other men: everybody takes the next one's
    const S = C.shift; C.shift = null; const L = S.list.filter(q => q.u.alive); L.forEach((q, i) => { const w = L[(i + 1) % L.length].was; q.u.route = w.route; q.u.post = w.post; q.u.pair = w.pair?.alive && w.pair !== q.u ? w.pair : null; q.u.trail = !!q.u.pair && w.trail; q.u.job = null; q.u.vitals = undefined; });
    // midnight: three go in for good, the riders of the machines go home
    if (S.hour === 0 && !C.night) { C.night = true; const free = L.filter(q => !q.u.pair), off = (free.length ? free : L).slice(-Math.min(3, Math.ceil(L.length / 3))); /* WORLD: a third of them, never the whole watch; and they go home by car if there is one */ const go = off.map(q => q.u); M.homeward?.leave(go); for (const u of go) if (!M.homeward || !u.gone) C.retire(u); ev.emit('night', { on: true, off: off.length }); }
    if (S.hour === 6 && C.night) { C.night = false; ev.emit('night', { on: false }); }
  }
  // While time is skipped nobody walks step by step: who was under way arrives, the shift gets done, and everybody stands somewhere on his own round.
  C.skip = secs => {
    if (C.shift && (C.shift.t -= secs) <= 0) endShift(); for (const e of [...C.errands]) { if (e.brains) { e.t += secs; if (e.u.alive && e.t > D(e.u, e.to) / 1.4) for (let t = secs; t > 0; t -= 1) if (e.work(1)) { if (e.u.job?.type === 'errand') { e.u.job.done = null; e.u.job = null; } e.end(true); break; } continue; } if (!e.to) continue; e.t += secs; if (!e.at && e.t > D(e.u, e.to) / 1.5) { e.at = 1; e.u.x = e.to.x; e.u.z = e.to.z; e.u.path = null; e.u.speedNow = 0; } if (e.at && e.u.alive) for (let t = secs; t > 0; t -= 1) if (e.work(1)) { const i = C.errands.indexOf(e); if (i >= 0) C.errands.splice(i, 1); back(e); e.done?.(true); break; } } };
  C.spread = () => { if (B().skip) return; for (const u of men()) { const R = u.route; if (!R?.length || u.inside || busy(u)) continue; const k = Math.floor(Math.random() * R.length), p = R[k], x = Array.isArray(p) ? p[0] : p.x, z = Array.isArray(p) ? p[1] : p.z; if (D({ x, z }, ctx.player.pos) < 40) continue; u.x = x; u.z = z; u.path = null; u.job = null; if ('routeAt' in u) u.routeAt = k; } };
  ev.on('clock:leap', d => { if (M.phase === 'play') { C.skip((d.seconds || 30) / 4); M.homeward?.skip((d.seconds || 30) / 4); } }); ev.on('clock:skip', d => { if (!d.on && d.hours > .5 && M.phase === 'play') C.spread(); });
  C.retire = u => { u.gone = true; u.route = null; const door = M.house?.() || ctx.site.plan; u.post = { x: door.x, z: door.z, yaw: 0 }; C.errands.push({ u, to: u.post, was: home(u), t: 0, work: () => { const i = B().units.indexOf(u); if (i >= 0) B().units.splice(i, 1); if (u.person) { u.person.root.visible = false; u.person.unit = null; } return true; }, done: null }); };
  return C;
}
