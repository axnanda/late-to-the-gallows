// WARDEN thinks: twice a second a picture of the whole, and from it one job for each body. The picture is quick; the slow
// part (which tree to stand behind) is done one man at a time, so no single frame pays for everybody.
import { clamp, compass, dist, dirOf, lerp, say3, TAU, wrap, COUNT } from './util.js';
import { bearing } from '../signal.js';

export function createPlanner(B) {
  const { world, units, W, mem, belief, talk, rand, home } = B, now = () => B.clock, taken = [], todo = [], IDLE = ['patrol', 'post', 'hold', 'idle'], EYE = 1.2;
  let planT = 0, fightT = 0, coordT = -99, checkT = -99, robotT = 0, front = null, lineT = 0;
  const tgtY = t => world.height(t.x, t.z) + EYE, byDist = (p, a) => a.slice().sort((x, y) => dist(x, p) - dist(y, p)), able = u => u.alive && u.K.person && !u.op && !u.hacked && !u.out_ && !u.surrendered && !u.tied && !u.gone && !u.asleep && !u.rest;
  const men = () => units.filter(u => able(u) && !(u.spotter && !u.sees)), dark = () => world.light?.() ?? .8;
  const later = f => todo.push(f);

  function ground(x, z) { x = clamp(x, -1000, 1000); z = clamp(z, -1000, 1000); for (let i = 0; i < 12; i++) { const r = i * 1.6, a = i * 2.4, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r; if (!world.blocked(X, Z, .5) && (world.depth?.(X, Z) || 0) < .5) return { x: X, z: Z }; } return { x, z }; }
  // One job for one body. The same job again only refreshes it, so nobody dithers.
  // He stands before something nobody may hit: walk round him until the shot no longer ends in it.
  function round(u, T, b) {
    const a0 = bearing(T.x, T.z, u.x, u.z), away = bearing(T.x, T.z, b.x, b.z), R = clamp(dist(u, T), 8, 26), s0 = wrap(a0 - away - Math.PI) >= 0 ? 1 : -1;
    for (const s of [s0, -s0]) for (const k of [.6, .9, 1.25, 1.6]) { const a = away + Math.PI + s * k, g = ground(T.x + Math.sin(a) * R, T.z - Math.cos(a) * R); if (!g || Math.sin(k) * dist(T, b) < 2.4 && k < 1.5 || dist(g, T) < 5) continue; give(u, 'flank', g, { side: s, risk: true, t0: { x: T.x, z: T.z }, keep: 8, round: now() + 14 }); return true; } return false;
  }
  function give(u, type, goal, extra) {
    if (extra?.who?.deck && goal && !goal.deck && type !== 'robot') goal = B.storeys.place(extra.who.deck, goal.x, goal.z) || goal;          // the man he goes to lies upstairs
    if (u.job?.help > now() && !u.sees && ['investigate', 'search', 'look', 'patrol', 'post', 'hold'].includes(type)) { u.job.t = now(); return u.job; }          // a friend in a net comes first
    if (u.job?.round > now() && ['suppress', 'hold', 'guard', 'angle', 'overwatch'].includes(type)) { u.job.t = now(); return u.job; }
    if (u.job?.storm && u.job.storm === mem.storm && !extra?.storm && ['suppress', 'search', 'hold', 'flank', 'bound', 'overwatch', 'investigate', 'look', 'patrol', 'post', 'guard'].includes(type)) { u.job.t = now(); return u.job; }          // on the stairs nobody changes his mind
    if (u.job && u.job.type === type && goal && u.job.goal && dist(goal, u.job.goal) < (extra?.keep ?? 7)) { u.job.t = now(); Object.assign(u.job, extra); return u.job; }
    if (u.job?.done && u.job.type === 'errand') { const f = u.job.done; u.job.done = null; f(false); }
    u.job = { type, goal, start: now(), t: now(), shared: W.relay, ...extra }; u.path = null; u.way = null; u.goal = goal; u.arrived = false; u.wantPath = !!goal; u.stuckN = 0; u.jobT = 0; u.side = undefined; if (type === 'post') u.wait = 0; return u.job;
  }
  const idle = u => { if (!u.job || !['patrol', 'post'].includes(u.job.type)) give(u, u.route ? 'patrol' : 'post', u.post || (u.route ? null : { x: u.x, z: u.z })); };

  // Best place behind something solid: near him, at the wanted distance, between him and the threat, nobody else's.
  function pickCover(u, t, o) {
    const at = o.near || u, list = world.cover(at.x, at.z, o.r || 26); let best = null, bs = -1e9; B.work += 20 + list.length * .6;
    for (let i = 0; i < list.length; i++) {
      const c = list[i], dx = c.x - t.x, dz = c.z - t.z, d = Math.hypot(dx, dz) || 1; if (o.min && d < o.min || o.max && d > o.max) continue; const px = c.x + dx / d * (c.r + .5), pz = c.z + dz / d * (c.r + .5);
      let s = -Math.hypot(px - u.x, pz - u.z) * .5 - Math.hypot(px - at.x, pz - at.z) * .35 + (c.high ? 1.5 : 3) * (o.fight ? 1 : .3) - (o.want ? Math.abs(d - o.want) * .25 : 0); if (s < bs) continue;
      let ok = true; for (const q of taken) if ((q.x - px) ** 2 + (q.z - pz) ** 2 < 6) { ok = false; break; } if (!ok) continue; B.work++; if (world.blocked(px, pz, .4)) continue;
      for (const v of units) if (v !== u && v.K.person && (!v.alive || v.out_) && (v.x - px) ** 2 + (v.z - pz) ** 2 < 9) s -= 8;           // people died there
      if (o.blind && s > bs) { B.work += 4; if (world.sight(t.x, tgtY(t), t.z, px, world.height(px, pz) + 1.3, pz) < .9) continue; }
      if (s > bs) { bs = s; best = { x: px, z: pz, cx: c.x, cz: c.z, cr: c.r, high: c.high }; }
    }
    if (best) taken.push(best); return best;
  }
  const hideFrom = (u, T) => pickCover(u, T, { r: 30, blind: true }) || pickCover(u, T, { r: 30 }) || { x: u.x, z: u.z };
  // Danger of a spot on the way: can the last known position see it? Looked up once per 6 m of ground and kept while the target
  // stays put, so four men who go round him share the answer. Only a few new looks a frame; the rest is guessed until then.
  let danger = { x: 1e9, z: 0, y: 0, map: new Map() };
  function riskFrom(t) {
    if (Math.hypot(danger.x - t.x, danger.z - t.z) > 9) danger = { x: t.x, z: t.z, y: tgtY(t), map: new Map() }; const M = danger, { x: tx, z: tz, y } = M;
    const f = (x, z) => { const d = Math.hypot(x - tx, z - tz); if (d < 9) return 6; if (d > 130) return 0; const k = Math.floor((z + 1024) / 6) * 512 + Math.floor((x + 1024) / 6); let v = M.map.get(k); if (v !== undefined) return v; if (B.looks <= 0 || B.peeks <= 0) { f.missed = true; return world.open?.(x, z) > .5 ? 2.6 : 1.2; } B.looks--; B.peeks--; B.work += 3; M.map.set(k, v = (1 - world.sight(tx, y, tz, x, world.height(x, z) + 1.1, z)) * 3.4); return v; }; f.missed = false; return f;
  }

  // ---------------------------------------------------------------- what single men do because of what they noticed
  function alone(u, x, z) { if (!able(u) || u.kind === 'officer' && !u.route || u.sees) return; give(u, 'look', ground(x, z), { keep: 6, alone: true }); if (u.trail && u.pair) u.trailWas = true; }
  function track(u, n, how) { give(u, 'track', { x: u.x, z: u.z }, { n, how, keep: 0 }); u.arrived = true; }
  // The place where somebody was last heard of: two men go and look.
  function checkOn(b, by) { const L = byDist(b, men().filter(v => v !== b && !v.sees && (!v.job || IDLE.concat('look', 'search').includes(v.job.type)))).slice(0, 2); L.forEach((v, i) => give(v, 'check', ground(b.lastX ?? b.x + i * 2, b.lastZ ?? b.z), { who: b, buddy: L[1 - i], keep: 0 })); if (L[0] && by) talk.say(L[0].name, `Copy. Going to look for ${b.who || b.name}.`, 'copyfor', 6); return L.length; }
  const S_ = () => B.senses, cap = s => s[0].toUpperCase() + s.slice(1);

  // Something out of place. What it is decides who does what about it.
  function sign(u, s, d) {
    const at = talk.place(s.x, s.z).at, S = B.senses, first = !s.known; s.known = true; u.lookAt = { x: s.x, z: s.z }; u.lookT = 3.5; const idleNow = able(u) && (!u.job || IDLE.concat('look', 'search', 'check').includes(u.job.type)), mine = s.by === 'you' || s.by === B.player || s.by === undefined;
    switch (s.kind) {
      case 'fire': { if (s.told && now() - s.told < 25) return; s.told = now(); const close = Math.hypot(s.x - home.x, s.z - home.z) < 90; B.raise(close ? 2 : 1); if (mine) S.why('sign', null, { kind: 'fire' }); talk.urgent(u.name, `Fire! ${cap(at)}!`, 'fire'); belief.point(s.x, s.z, 40, .3); W.clueAt = now(); if (close && s.kw > 1500 && now() - (mem.bigFire ?? -999) > 400) { mem.bigFire = now(); B.later(2.5, () => talk.urgent('WARDEN', `${cap(at.replace(/^(at|in|on|by|under|behind|near) /, ''))} is going up. Four men and every bucket there is. The rest keep their eyes on the trees.`, 'bigfire')); } /* PLAYTEST: a big one takes more hands */ if (close) byDist(s, men().filter(v => !v.sees && v.job?.type !== 'douse')).slice(0, s.kw > 1500 ? 4 : 2).forEach((v, i) => { const a = i * 2.4, g = ground(s.x + Math.cos(a) * 3.2, s.z + Math.sin(a) * 3.2); give(v, 'douse', g, { sign: s, keep: 0 }); if (!i) talk.say(v.name, talk.pick(['Get water on it. Move.', 'On it. Somebody bring the other bucket.']), 'douse', 6); }); return; }
      // A figure that stands still. From far off it is a man; close up it is straw, and after the second one nobody runs any more.
      case 'figure': { if (mem.figureOff || d < s.beyond) { if (d < s.beyond && !s.off) { s.off = true; mem.figures = (mem.figures || 0) + 1; talk.say(u.name, talk.pick(['It is a coat on a stick.', 'Straw. A straw man. Very funny.']), 'straw', 6); if (mem.figures >= 2 && !mem.figureOff) { mem.figureOff = true; talk.adapt('figures', 'Second straw man. If it does not move, it is not him. Somebody has time to build things.'); } } return; } if (s.off) return; s.seen.delete(u.id); if (s.hot && now() - s.hot < 20) return; s.hot = now(); S.report(u, s.x, s.z, 8, .5); if (W.alert < 1) S.why('sign', null, { kind: 'figure' }); B.raise(1); talk.say(u.name, `There is somebody ${at}. Standing. Not moving.`, 'figure' + s.id, 12); if (idleNow) alone(u, s.x, s.z); return; }
      case 'smoke': if (first && idleNow) { talk.say(u.name, `Smoke ${at}.`, 'smoke', 12); alone(u, s.x, s.z); } return;
      case 'door': { if (!idleNow) return; mem.doors = (mem.doors || 0) + 1; u.itch = Math.max(u.itch || 0, 1); u.itchT = now(); talk.mutter(u, talk.pick(['Who left that open?', 'That was shut.', 'Were you born in a barn.']), 'door', 14); give(u, 'fix', ground(s.x, s.z), { sign: s, keep: 0 }); if (mem.doors === 3) { B.raise(1); talk.say(u.name, `Third open door tonight, ${at}. That is not the wind.`, 'door3', 10); if (mine) S.why('sign', null, { kind: 'door' }); } return; }
      case 'moved': if (idleNow) { talk.mutter(u, talk.pick(['Huh. That was over there.', 'Somebody move this?', 'I left that somewhere else.']), 'moved', 12); u.itch = (u.itch || 0) + .5; u.itchT = now(); alone(u, s.x, s.z); } return;
      case 'hole': case 'broken': B.raise(1); if (first) { if (mine) S.why('sign', null, { kind: 'broken', what: s.what }); S.report(u, s.x, s.z, 28 + Math.min(80, now() - s.t), .45); talk.say(u.name, s.kind === 'hole' ? `There is a hole in the wall ${at}. That was not there before.` : `${cap(s.what || 'something')} is broken, ${at}. Fresh.`, 'broken' + s.id, 4); if (idleNow) alone(u, s.x, s.z); } return;
      case 'wreck': B.raise(s.shot ? 2 : 1); if (first) { if (mine) S.why('sign', null, { kind: 'wreck', what: s.what }); S.report(u, s.x, s.z, 40 + Math.min(80, now() - s.t), .45); talk.say(u.name, `${cap(s.what || 'one of the machines')} is down ${at}.${s.shot ? ' Shot. That is a bullet hole.' : ''}`, 'wreck' + s.id, 4); if (idleNow) give(u, 'check', ground(s.x, s.z), { keep: 0 }); } return;
      case 'van': if (mem.van) return; mem.van = { x: s.x, z: s.z }; B.raise(2); S.why('van'); S.report(u, s.x, s.z, 60, .3); talk.urgent(u.name, `There is a van ${at}. Engine ${now() - (s.warm ?? 0) < 400 ? 'still warm' : 'cold'}. That is his way home.`, 'van'); B.later(3, () => talk.urgent('WARDEN', 'Two men stay with the van. Out of sight. He comes back to it.', 'van2')); byDist(s, men()).slice(0, 2).forEach((v, i) => { const c = pickCover(v, s, { near: s, r: 24, min: 10, max: 24 }) || ground(s.x + (i ? 14 : -14), s.z + 8); v.route = null; v.pair = null; v.trail = false; v.post = { ...c, yaw: Math.atan2(-(s.x - c.x), -(s.z - c.z)) }; give(v, 'ambush', v.post, { keep: 0, face: { x: s.x, z: s.z } }); }); return;
      case 'blood': if (first && idleNow) { S.report(u, s.x, s.z, 12, .4); if (W.alert < 2 && mine) S.why('sign', null, { kind: 'blood' }); B.raise(mine ? 2 : 1); talk.say(u.name, `Blood ${at}.`, 'blood', 8); alone(u, s.x, s.z); } return;
      case 'trap': if (first) { B.raise(1); talk.say(u.name, `Wire ${at}. Somebody rigged this. Watch your feet.`, 'trap', 6); mem.traps = (mem.traps || 0) + 1; } return;
    }
  }
  // The man who walks with a partner notices when nobody answers him any more.
  function partners() {
    for (const u of units) {
      if (!able(u) || !u.lost_) continue; const L = u.lost_, t = now() - L.t; if (L.who.found || L.who.alive && !L.who.out_ && !L.who.asleep && !L.who.tied) { u.lost_ = null; continue; } if (t < 3.5 || u.sees) continue;
      if (!L.asked) { L.asked = true; talk.mutter(u, talk.pick([`${L.who.who || L.who.name}?`, `${L.who.who || L.who.name}. You there?`, `Hey. ${L.who.who || L.who.name}. Quit messing around.`]), 'partner', 18); u.lookAt = { x: L.x, z: L.z }; u.lookT = 4; if (IDLE.includes(u.job?.type)) give(u, 'check', ground(L.x, L.z), { who: L.who, keep: 0, alone: true }); }
      else if (t > 16 && !L.told) { L.told = true; B.raise(1); B.senses.report(u, L.x, L.z, 35, .4); B.senses.why('silent', null, { name: L.who.name }); talk.say(u.name, `I lost ${L.who.who || L.who.name}. He was right behind me, ${talk.place(L.x, L.z).at}.`, 'lostman', 4); u.lost_ = null; }
    }
  }
  // Somebody goes and looks at a machine that stopped.
  function robots() {
    if (W.phase === 'contact' || now() - robotT < 6) return; robotT = now(); for (const m of units) {
      if (!m.K.machine || !m.K.ground || !m.alive || m.on && !m.lost && !(m.blind > 5)) { m.stillT = 0; continue; } m.stillT = (m.stillT || 0) + 6; if (m.stillT < 24 || m.tele?.tipped || m.checker?.alive && m.checker.job?.robot === m) continue;
      const u = byDist(m, men().filter(v => IDLE.includes(v.job?.type) && v.kind === 'guard'))[0]; if (!u || dist(u, m) > 140) continue; m.checker = u; give(u, 'robot', ground(m.x + 1.2, m.z + .4), { robot: m, keep: 0 }); if (W.relay) talk.say('WARDEN', `${m.name} stopped ${talk.place(m.x, m.z).at}. ${u.name}, go and look at it.`, 'robot' + m.id, 14); else talk.mutter(u, `The ${m.K.nose ? 'dog' : 'machine'} is just standing there.`, 'robot', 14); return;
    }
  }

  // ---------------------------------------------------------------- the picture, twice a second
  let assigned = new Set();
  const free = []; const drop = u => { const i = free.indexOf(u); if (i >= 0) free.splice(i, 1); };
  function head() {
    const quiet = now() - W.contactAt, clue = now() - W.clueAt; taken.length = 0; for (const u of units) if (u.alive && u.arrived && u.goal?.cx !== undefined) taken.push(u.goal);
    // forget lures and calm down slowly
    if (W.phase !== 'calm' && clue > lerp(35, 70, B.difficulty) + W.alert * 8) { W.phase = 'calm'; W.alert = Math.max(1, W.alert - 1); if (W.alert <= 1) belief.reset(); talk.say('WARDEN', W.alert > 1 ? 'Trail is cold. Two pairs stay out. The rest come in.' : 'Trail is cold. Back to patrol, in pairs. Stay awake.', 'calm', 30); W.plan = null; W.said = ''; for (const u of units) if (u.alive && !['surrender', 'down', 'errand', 'leave', 'order', 'ambush'].includes(u.job?.type)) u.job = null; W.clueAt = now(); pairUp(); }
    if (W.phase === 'calm' && W.alert === 1 && clue > 420) { const was = W.alert; W.alert = 0; W.calmed = true; B.emit('alert', { level: 0, was }); }
    if (B.pairsAtNight && dark() < .3) { for (const [a, b] of B.pairsAtNight) if (b.rest && !a.rest) B.duty.out(b, 'night'); for (const [a, b] of B.pairsAtNight) if (able(a) && able(b) && !a.pair && !b.pair) { a.pair = b; b.pair = a; b.trail = true; b.route = a.route; b.job = null; } B.pairsAtNight = null; }
    // Star shells: the officer hangs a light over the place where you were last. Not twice a minute, and only when the place is worth it.
    if (B.fx?.stars && W.alert >= 2 && dark() < .3 && now() - (B.starT ?? -99) > 55 && W.target.r < 60 && now() - (W.contactAt || 0) < 150) { const who = units.find(u => able(u) && u.kind === 'officer') || men()[0]; if (who) { B.starT = now(); const x = W.target.x, z = W.target.z; talk.say(who.name, `Star shell going up, ${talk.place(x, z).at}. Look under it.`, 'star', 20); B.later(2.2, () => { B.senses.star(x, z); B.emit('starshell', { x, z, y: world.height(x, z) + 85, secs: 34, by: who }); }); } }
    power(); spotters(); partners(); robots(); if (!W.relay) return alonePlans();
    if (belief.live) { W.target.x = belief.peak.x; W.target.z = belief.peak.z; W.target.r = belief.peak.r; }
    { const H = mem.rifle; if (H && now() - H.t < 90 && (mem.seenT ?? -99) < H.t) { W.target.x = H.x; W.target.z = H.z; W.target.r = 14; W.clueAt = Math.max(W.clueAt, now() - 5); if (now() - H.t > 9 && !H.said) { H.said = true; talk.say('WARDEN', 'That is where the shot came from. Put the dogs on it. He walked away from there and he left feet.', 'trail', 60); } } }
    const T = W.target, before = W.phase; if (clue < 200 && belief.live) W.phase = quiet < 7 ? 'contact' : W.alert >= 1 ? (W.alert >= 2 || W.sightings ? 'search' : 'suspicious') : W.phase;
    if (before === 'contact' && W.phase === 'search') { const w = units.find(u => able(u) && now() - u.seen.t < 20), at = talk.place(T.x, T.z).at; talk.say(w ? w.name : 'WARDEN', w && dist(w.seen, home) < 90 ? `He went to ground ${at}. Lost him.` : now() - (mem.seenT ?? -99) < 60 ? `Lost him. Last seen ${at}.` : now() - (mem.longT ?? -99) < 12 ? `He shoots from ${at.replace(/^(at|in|on|by|under) /, '')}. Nobody has seen him yet.` : `Somebody is ${at}. Nobody has seen him yet.`, 'lost', 8); W.plan = null; front = null; waiter(T); }
    if (before !== W.phase) { W.since = now(); B.emit('phase', { phase: W.phase, was: before }); }
    machines(T); const all = men(), far = dist(T, home); free.length = 0; assigned.clear();
    for (const u of all) {
      if (u.job?.type === 'ambush' && !(W.phase === 'contact' && dist(T, u) < 70) && (!u.job.wait || now() - u.job.start < u.job.wait)) { u.job.t = now(); continue; }
      if (['rescue', 'wake', 'errand', 'surrender', 'flee', 'leave', 'order', 'cower', 'douse'].includes(u.job?.type) && now() - u.job.start < 90) { u.job.t = now(); if (!(u.job.type === 'errand' && W.phase === 'contact' && dist(u, T) < 90) && u.job.type !== 'douse' || W.phase !== 'contact') continue; }
      if (u.hp < u.maxHp * .35 && W.phase !== 'calm') { fallBack(u, T); continue; } if (u.running) continue; if (u.job?.type === 'track' && W.phase !== 'contact') { u.job.t = now(); continue; }
      free.push(u);
    }
    if (W.phase === 'calm' || W.phase === 'suspicious') standDown(); if (W.phase === 'calm') { W.high = null; for (const u of free) if (!u.job || !u.job.ordered && !['patrol', 'post', 'look', 'check', 'fix', 'robot'].includes(u.job.type)) idle(u); extraChecks(); return; }
    if (W.phase === 'suspicious') return suspicious(T, before);
    // whatever happens, somebody stays with the things that matter
    const obj = B.site?.objectives?.server || B.site?.objectives?.relay?.use || home, keep = far < 200 ? 1 : 2; for (const u of byDist(obj, free.filter(q => q.post && q.kind !== 'officer' || q.kind === 'officer')).slice(0, keep)) { drop(u); later(() => { if (able(u) && u.job?.type !== 'guard') give(u, 'guard', pickCover(u, T, { near: obj, r: 16 }) || ground(obj.x + 2, obj.z + 2), { face: T, keep: 9 }); else if (u.job) { u.job.t = now(); u.job.face = T; } }); }
    upstairs(T); if (W.phase === 'contact') { if (!B.peace?.()) return contact(T, far); B.arrest.plan(T, free, u => { drop(u); give(u, 'take', { x: T.x, z: T.z }, { keep: 999 }); }); if ((fightT = Math.max(0, fightT) + .5) > 22) reinforce(); }          // RIDERS: before a shot has fallen they take you by the arm
    return search(T, far);
  }
  // He is on another floor: a loft, a bedroom, the cellar. Two go in by the stairs, one after the other; one stays at the foot of them. When
  // that goes wrong nobody else goes up: they wait for him to come out, and try once more with three. A search looks into every floor once.
  const FLOOR = { loft: ['the loft', 'Loft'], upstairs: ['upstairs', 'Upstairs'], cellar: ['the cellar', 'Cellar'] };
  function upstairs(T) {
    if (!B.storeys) return; const H = W.high; if (H && now() - H.t > 150) W.high = null; let Q = mem.storm;
    if (Q) {
      const up = Q.men.filter(u => able(u) && u.job?.storm === Q), lost = Q.men.filter(u => !u.alive || u.out_).length;
      if (Q.done || !up.length || now() - Q.t > 100) { Q.S.checked = now(); mem.storm = null; if (Q.guard?.job?.storm === Q) Q.guard.job = null; for (const u of up) u.job = null; if (Q.done && !u_(Q)) { talk.say(Q.done, `${FLOOR[Q.S.name][1]} is clear.`, 'floorclear', 6); if (W.high?.S === Q.S && now() - W.high.t > 5) W.high = null; } else if (lost) { mem.siege = { S: Q.S, t: now() }; if (lost === Q.men.length) talk.urgent('WARDEN', `Nobody else goes ${Q.S.up ? 'up' : 'down'} there. He has to come out. Watch the stairs and the windows.`, 'siege'); } }
      else { for (const u of up) { drop(u); u.job.t = now(); } const g = Q.guard; if (g && able(g) && g.job?.storm === Q) { drop(g); g.job.t = now(); } return; }
    }
    const sure = W.high && now() - W.high.t < 60, S = sure ? W.high.S : W.phase === 'search' && now() - W.contactAt > 9 && now() - (mem.stormT ?? -99) > 14 ? B.storeys.list.find(S => now() - (S.checked ?? -9999) > 240 && Math.hypot(S.x - T.x, S.z - T.z) < clamp((T.r || 0) + 16, 26, 60)) : null; if (!S) return;
    const G = mem.siege?.S === S && now() - mem.siege.t < (sure ? 70 : 200) ? mem.siege : null, k = S.links[0], near = byDist(k.foot, free.filter(u => u.kind !== 'officer' && !u.pair_ && !B.nerve.shaken(u) && dist(u, k.foot) < 95 && !u.deck)); if (G) { for (const u of near.slice(0, 3)) { drop(u); if (u.job?.siege === G) { u.job.t = now(); u.job.face = k.top; continue; } later(() => able(u) && give(u, 'hold', pickCover(u, k.foot, { near: k.foot, r: 13, min: 3.5, max: 15 }) || ground(k.foot.x + (rand() - .5) * 8, k.foot.z + (rand() - .5) * 8), { siege: G, face: k.top, keep: 20 })); } return; }
    const n = mem.siege?.S === S ? 3 : 2; if (near.length < n && sure && near.length < 1 || !near.length) return; if (sure && now() - W.high.t0 < 2.5) return; mem.stormT = now(); const men_ = near.slice(0, sure ? n : 1); Q = mem.storm = { S, t: now(), men: men_, guard: sure ? near[n] || null : null, sure, spots: B.storeys.spots(S, rand, 1) }; if (sure) { const p = B.storeys.place(S, W.high.x, W.high.z); if (p) Q.spots.unshift(p); }
    men_.forEach((u, i) => { drop(u); u.stack = 0; later(() => { const g = Q.spots.shift() || B.storeys.spots(S, rand, 1)[0]; if (g && able(u)) give(u, 'search', g, { storm: Q, keep: 0 }); }); }); if (Q.guard) { const u = Q.guard; drop(u); const l = dist(k.foot, k.top) || 1, dx = (k.foot.x - k.top.x) / l, dz = (k.foot.z - k.top.z) / l; later(() => able(u) && give(u, 'hold', ground(k.foot.x + dx * 2.2 - dz * .9, k.foot.z + dz * 2.2 + dx * .9), { storm: Q, face: k.top, keep: 0 })); }
    if (sure) talk.urgent('WARDEN', `${talk.list(men_)}, ${S.up ? 'go up' : 'go down'} and get him.${Q.guard ? ` ${Q.guard.name}, foot of the stairs.` : ''} The rest watch the ways out.`, 'storm'); else talk.say(men_[0].name, `Checking ${FLOOR[S.name][0]}.`, 'floorcheck', 8);
  }
  const standDown = () => { const Q = mem.storm; if (!Q) return; mem.storm = null; for (const u of Q.men.concat(Q.guard || [])) if (u.job?.storm === Q) u.job = null; };
  const u_ = Q => Q.men.some(u => u.alive && (u.sees || now() - u.seen.t < 6));
  // Hurt: back to where he cannot be seen, and somebody makes noise while he goes.
  function fallBack(u, T) {
    if (u.job?.type === 'retreat') { u.job.t = now(); return; } give(u, 'retreat', pickCover(u, T, { r: 40, min: dist(u, T) }) || { x: home.x, z: home.z }, { risk: true }); talk.say(u.name, 'Hurt bad. Falling back.', 'fallback' + u.id, 20);
    const c = byDist(u, men().filter(v => v !== u && v.job?.type !== 'retreat' && !v.running && now() - v.seen.t < 25))[0]; if (c && W.phase === 'contact') { c.coverT = now() + 5; c.coverAt = { x: T.x, z: T.z }; talk.say(c.name, talk.pick([`Go, ${u.who || u.name}, go!`, 'Move! I have him.']), 'coverhim', 9); }
  }

  // ENEMIES (aim-games rule 12, after Call of Duty 4: of five, four keep at it, one lies in wait): you went to ground. One who saw you go stays where he is, low, silent, his gun on the place
  // where you should come out (where you were going, a few metres on). He waits 40 to 60 s and does not fire at what he cannot see. Come out elsewhere and he is the one you can hunt.
  function waiter(T) {
    const L = men().filter(u => able(u) && u.kind !== 'officer' && !u.rest && now() - u.seen.t < 8 && dist(u, u.seen) > 12 && dist(u, u.seen) < 90 && !['retreat', 'rescue', 'surrender', 'cower', 'ambush'].includes(u.job?.type));
    if (L.length < 2) return; const u = byDist(T, L)[Math.min(1, L.length - 1)], s = u.seen, v = Math.hypot(s.vx || 0, s.vz || 0), m = Math.min(6, v * 2) / (v || 1), face = { x: s.x + (s.vx || 0) * m, z: s.z + (s.vz || 0) * m };
    drop(u); give(u, 'ambush', ground(u.x, u.z), { face, keep: 0, wait: 40 + rand() * 20, quiet: true }); later(() => talk.say('WARDEN', `${u.name}, stay on the place where he went in. Say nothing. The rest, search.`, 'waiter', 30));
  }
  // ---- something, somewhere: a pair looks, everyone else watches that way
  function suspicious(T, before) {
    const pair = byDist(T, free.filter(u => u.kind !== 'officer')).slice(0, 2); pair.forEach((u, i) => { drop(u); const side = i ? 1 : -1, a = bearing(T.x, T.z, u.x, u.z), off = Math.min(10, belief.peak.r * .4); give(u, 'investigate', ground(T.x + Math.cos(a) * side * off, T.z + Math.sin(a) * side * off), { buddy: pair[1 - i], keep: 12, r: belief.peak.r }); });
    if (pair.length && before === 'calm') { const at = talk.place(T.x, T.z); W.said = `look ${at.at}`; talk.say(pair[0].name, `Copy. ${pair[1] ? pair[1].name + ', on me. ' : ''}Checking ${at.name}.`, 'copy', 8); }
    for (const u of free) { if (!u.job || !IDLE.concat('look', 'check', 'fix', 'robot').includes(u.job.type)) idle(u); if (!u.lookT && rand() < .2) { u.lookAt = { x: T.x, z: T.z }; u.lookT = 2.5; } }
  }

  // ---- he is here. A plan with a name, said in plain words, kept until it fails.
  function choose(T, far, n) {
    const r = W.target.r, was = W.plan; if (was && now() - was.t < 24 && was.name !== 'wait') return was; let name = n <= 3 && mem.kills >= 4 ? 'withdraw' : r > 45 ? 'cordon' : n >= (was?.name === 'pincer' ? 4 : was?.name === 'fix' ? 6 : 5) ? 'pincer' : n >= 2 ? 'fix' : 'hold';          /* one man more or less is no new plan */ if (was?.name === name) { was.t = now(); return was; }
    W.plan = { name, t: now(), axis: null }; return W.plan;
  }
  let lastAt = { at: '', t: -99 };
  function speak(plan, a, b, c) {
    if (plan.told) return; plan.told = true; const at = talk.place(W.target.x, W.target.z).at, same = lastAt.at === at && now() - lastAt.t < 120, he = same ? talk.pick(['Again. ', 'Still the same place. ', 'Once more. ', 'He sits tight. ']) : `He is ${at}. `, L = us => talk.list(us), T = {
      pincer: () => a.length && b.length ? `${he}${L(a)}, go left. ${L(b)}, go right. ${c.length ? L(c.slice(0, 2)) + ', keep his head down.' : ''}` : `${he}${L(a.concat(b))}, go around him. ${c.length ? L(c.slice(0, 2)) + ', keep his head down.' : ''}`,
      fix: () => `${he}${L(c.slice(0, 1).concat(a, b).slice(0, 2))}, stay behind cover and keep him there.`, cordon: () => `Somewhere ${at}. Close the ways out first, then we squeeze.`, withdraw: () => 'We are too few. Fall back to the house. Two shoot, one moves.', hold: () => 'Stay where you are. Do not move. Shoot what comes.',
    }; W.said = { pincer: 'around you from both sides', fix: 'keep you where you are', cordon: 'close the ways out', withdraw: 'fall back to the house', hold: 'sit still' }[plan.name]; lastAt = { at, t: now() }; talk.urgent('WARDEN', T[plan.name](), 'plan' + plan.name); B.emit('plan', { name: plan.name, at: { ...W.target }, left: a, right: b, front: c });
  }
  function contact(T, far) {
    if (fightT < 0) fightT = 0; fightT += .5; if (mem.sniper && far > 150) return sniper(T); const n = free.length, plan = choose(T, far, n); if (plan.name === 'withdraw') return withdraw(T);
    const near = byDist(T, free), axis = (() => { let x = 0, z = 0; for (const u of near.slice(0, 5)) { const d = dist(u, T) || 1; x += (u.x - T.x) / d; z += (u.z - T.z) / d; } return Math.atan2(x, -z); })(), nf = plan.name === 'hold' ? 0 : n >= 6 ? 4 : n >= 3 ? 2 : n >= 2 ? 1 : 0, pool = near.slice(0, Math.min(n, 9)), ring = plan.name === 'cordon' ? 1.55 : 1;
    // flankers: those already furthest off the main axis, split left and right
    const off = u => wrap(bearing(T.x, T.z, u.x, u.z) - axis), flank = pool.filter(u => u.job?.type === 'flank').slice(0, nf); for (const u of pool.filter(u => !flank.includes(u)).sort((a, b) => (a.sees - b.sees) || (a.fear - b.fear > .3) || Math.abs(off(b)) - Math.abs(off(a)))) { if (flank.length >= nf) break; if (B.nerve.shaken(u) && n > 3) continue; flank.push(u); }
    const left = flank.filter(u => u.job?.type === 'flank' && u.job.side < 0), right = flank.filter(u => u.job?.type === 'flank' && u.job.side > 0);
    for (const [i, u] of flank.entries()) {
      drop(u); const has = u.job?.type === 'flank'; if (has && dist(u.job.t0, T) < 22) { u.job.t = now(); continue; } const side = has ? u.job.side : left.length > right.length ? 1 : right.length > left.length ? -1 : off(u) >= 0 ? 1 : -1; if (!has) (side > 0 ? right : left).push(u); const t0 = { x: T.x, z: T.z };
      later(() => { if (!able(u)) return; const a = axis + side * (1.35 + (i % 2) * .4), R = clamp((18 + belief.peak.r * .3) * ring, 18, 52), g = ground(T.x + Math.sin(a) * R, T.z - Math.cos(a) * R), c = pickCover(u, T, { near: g, r: 14, min: 9, max: 60, fight: true }) || g; give(u, 'flank', c, { side, risk: true, t0, keep: 10 }); });
    }
    // the rest: half fire while half move up, then they swap
    const line = byDist(T, free.filter(u => u.kind !== 'officer')).slice(0, 7), moving = line.filter(u => u.job?.type === 'bound' && !u.arrived).length; let go = Math.max(1, Math.floor(line.length / 2)) - moving; speak(plan, left, right, line); const bold = !['cordon', 'hold'].includes(plan.name);
    line.forEach((u, i) => {
      const J = u.job, d = dist(u, T), t = J ? now() - J.start : 99; if (J?.type === 'bound' && !u.arrived && t < 16) { J.t = now(); J.face = T; return; }
      if (bold && !B.nerve.shaken(u) && (go > 0 || d > 80) && d > 26 && (J?.type !== 'suppress' || u.arrived && t > 4 || d > 80)) { go--; const last = go === 0; later(() => { if (!able(u)) return; const f = Math.max(.35, (d - Math.min(20, d * .35)) / d), g = { x: T.x + (u.x - T.x) * f, z: T.z + (u.z - T.z) * f }; give(u, 'bound', pickCover(u, T, { near: g, r: 15, min: 14, max: d - 3, fight: true }) || ground(g.x, g.z), { face: T, keep: 0 }); if (last) talk.say(u.name, talk.pick(['Moving!', 'Pushing up.', 'Going to the next one.', 'Two steps up. Cover me.']), 'bound', 14); }); }
      else if (J?.type === 'bound') { J.type = 'suppress'; J.start = now(); }                                      // hold this cover and fire while the others move
      else if (J?.type !== 'suppress') later(() => { if (!able(u)) return; give(u, 'suppress', pickCover(u, T, { r: 18, min: 10, max: 90, want: Math.min(d, 40), fight: true }) || { x: u.x, z: u.z }, { face: T, keep: 5 }); if (i === 1) talk.say(u.name, talk.pick(['Covering.', 'I have the angle.', "Go, I've got him pinned."]), 'cover', 19); }); else J.t = now();
    });
    for (const u of free) if (!line.includes(u)) { if (u.job?.type === 'hold') { u.job.t = now(); u.job.face = T; } else later(() => able(u) && give(u, 'hold', pickCover(u, T, { near: u, r: 18 }) || { x: u.x, z: u.z }, { face: T })); }
    if (fightT > 22 || mem.kills >= 4) reinforce();
  }
  // Too few left: back to the house by turns, never all at once.
  function withdraw(T) {
    const door = B.site?.buildings?.find(b => b.id === 'house') || home, L = byDist(T, free); speak(W.plan, [], [], L); const moving = L.filter(u => u.job?.type === 'retreat' && !u.arrived).length;
    L.forEach((u, i) => { if (dist(u, door) < 13) { if (u.job?.type !== 'guard') later(() => able(u) && give(u, 'guard', pickCover(u, T, { near: door, r: 14 }) || ground(door.x, door.z), { face: T, keep: 9 })); else u.job.t = now(); return; } if (u.job?.type === 'retreat' && !u.arrived) { u.job.t = now(); return; } if (i === 0 && !moving && (u.job?.type !== 'suppress' || now() - u.job.start > 5)) { const f = Math.min(1, 22 / dist(u, door)); later(() => { if (!able(u)) return; const g = { x: u.x + (door.x - u.x) * f, z: u.z + (door.z - u.z) * f }; give(u, 'retreat', pickCover(u, T, { near: g, r: 12 }) || ground(g.x, g.z), { risk: true, keep: 0 }); talk.say(u.name, talk.pick(['Going back!', 'Moving. Shoot!']), 'back', 9); }); } else if (u.job?.type !== 'suppress') later(() => able(u) && give(u, 'suppress', pickCover(u, T, { r: 10, fight: true }) || { x: u.x, z: u.z }, { face: T, keep: 5 })); else u.job.t = now(); });
    reinforce();
  }
  // Someone far off with a rifle: get out of his view, let the drones look, send a team through the trees behind him.
  function sniper(T) {
    if (!W.plan || W.plan.name !== 'hunt') { W.plan = { name: 'hunt', t: now(), told: true }; W.said = 'stay behind walls and send a team round through the trees'; } const team = free.length >= 5 ? free.filter(u => u.job?.type === 'hunt').concat(byDist(T, free).filter(u => u.route && u.job?.type !== 'hunt' && !B.nerve.shaken(u))).slice(0, 3) : [];
    team.forEach((u, i) => { drop(u); if (u.job?.type === 'hunt' && dist(u.job.t0, T) < 60) { u.job.t = now(); return; } const a = bearing(T.x, T.z, u.x, u.z) + (i % 2 ? -1 : 1) * 1.1, g = ground(T.x + Math.sin(a) * 45, T.z - Math.cos(a) * 45); give(u, 'hunt', g, { risk: true, t0: { x: T.x, z: T.z }, keep: 25 }); if (!i) talk.say('WARDEN', `${talk.list(team)}: use the trees. Come at him ${talk.place(T.x, T.z).at} from the ${compass(a)}.`, 'hunt', 25); });
    for (const u of free) if (u.job?.type !== 'hide' || u.exposed) { u.exposed = false; later(() => able(u) && give(u, 'hide', hideFrom(u, T), { face: T, keep: 3 })); } if (now() - W.contactAt < 5 && fightT > 30) reinforce();
  }

  // ---- gone from sight: pairs on the likeliest ground, others on the ways out; when that finds nothing, a line of men walks it
  function search(T, far) {
    fightT = Math.max(0, fightT - .5); if (mem.sniper && far > 150) return sniper(T); const quiet = now() - W.contactAt;
    if (front || quiet > 30 && now() - (W.since ?? 0) > 30 && free.length >= 5 && belief.peak.r > 18 && belief.peak.r < 80 && far < 260 && now() - (mem.driveT ?? -999) > 75) return drive(T);
    const pairs = Math.max(1, Math.floor(free.length * .7 / 2)), avail = free.filter(u => u.kind !== 'officer');
    const spots = belief.spots(pairs, 26); B.work += pairs * 40;
    for (const s of spots) {
      const keepers = avail.filter(u => u.job?.type === 'search' && u.job.goal && dist(u.job.goal, s) < 24), team = keepers.concat(byDist(s, avail.filter(u => !keepers.includes(u)))).slice(0, 2); if (!team.length) break;
      team.forEach((u, i) => { avail.splice(avail.indexOf(u), 1); if (u.job?.type === 'search' && !u.arrived && now() - u.job.start < 25 && belief.at(u.job.goal.x, u.job.goal.z) > s.p * .25) { u.job.t = now(); return; } const a = rand() * TAU; give(u, 'search', ground(s.x + Math.cos(a) * 5 * i, s.z + Math.sin(a) * 5 * i), { buddy: team[1 - i], keep: 6 }); });
    }
    if (spots.length) { const a = talk.place(spots[0].x, spots[0].z), lead = units.find(u => u.job?.type === 'search' && u.job.goal && dist(u.job.goal, spots[0]) < 9), first = `${lead ? lead.name + ', search' : 'Search'} ${a.name}, ${talk.metres(dist(spots[0], home))} out.`; let more = ''; if (spots[1]) { const b = talk.place(spots[1].x, spots[1].z); if (b.name !== first && !first.includes(b.name)) more = ` Second pair, ${b.name}.`; } W.said = `search ${talk.place(spots[0].x, spots[0].z).name}`; talk.say('WARDEN', first + more, 'search', 18); }
    for (const u of avail.concat(free.filter(u => u.kind === 'officer'))) if (u.job?.type !== 'angle' || now() - u.job.start > 25) { const a = bearing(home.x, home.z, T.x, T.z) + (rand() - .5) * 2.4; later(() => { if (!able(u)) return; const g = ground(home.x + Math.sin(a) * 40, home.z - Math.cos(a) * 40); give(u, 'angle', pickCover(u, T, { near: g, r: 18 }) || g, { face: T }); }); } else u.job.t = now();
  }
  // A line of men, ten steps apart, walks through the wood he must be in. They wait for each other. It is the worst sound in the world.
  function drive(T) {
    if (!front) {
      mem.driveT = now(); const a = bearing(home.x, home.z, T.x, T.z), R = clamp(belief.peak.r * 1.3, 25, 70), L = free.filter(u => u.kind !== 'officer' && u.hp > u.maxHp * .5).slice(0, 6), d = dirOf(a), gap = clamp(R * 1.5 / Math.max(1, L.length - 1), 8, 15); front = { a, d, s: -R, R, gap, cx: T.x, cz: T.z, t: 0, list: L, step: 0 };
      const side = u => (u.x - T.x) * -d.z + (u.z - T.z) * d.x; L.sort((p, q) => side(p) - side(q)); W.plan = { name: 'drive', t: now(), told: true }; W.said = `walk ${talk.place(T.x, T.z).name} in a line`; talk.urgent('WARDEN', `Line up. ${COUNT[L.length] ? COUNT[L.length][0].toUpperCase() + COUNT[L.length].slice(1) : 'All'} men, ten steps apart, ${compass(a)} through ${talk.place(T.x, T.z).name}. Slowly. Look under everything.`, 'drive'); B.emit('plan', { name: 'drive', at: { x: T.x, z: T.z }, front: L });
    }
    const F = front; F.list = F.list.filter(u => free.includes(u)); for (const u of F.list) drop(u); for (const u of free.slice()) if (u.job?.type !== 'angle' || now() - u.job.start > 30) { const g = { x: F.cx + F.d.x * (F.R + 18), z: F.cz + F.d.z * (F.R + 18) }; later(() => able(u) && give(u, 'angle', pickCover(u, T, { near: g, r: 20 }) || ground(g.x, g.z), { face: { x: F.cx, z: F.cz }, keep: 20 })); }
    if (F.list.length < 3) { front = null; return; } F.t += .5; const ready = F.list.every(u => u.job?.type === 'line' && u.job.step === F.step && u.arrived); if (F.step && !ready && F.t < 17) { for (const u of F.list) if (u.job) u.job.t = now(); return; }
    F.t = 0; F.step++; if (F.step > 1) F.s += 11; if (F.s > F.R) { front = null; talk.say('WARDEN', `Nothing ${talk.place(F.cx, F.cz).at}. He got out before us.`, 'driveend', 5); return; }
    F.list.forEach((u, i) => { const w = (i - (F.list.length - 1) / 2) * F.gap, g = ground(F.cx + F.d.x * F.s - F.d.z * w, F.cz + F.d.z * F.s + F.d.x * w); give(u, 'line', g, { step: F.step, yaw: Math.atan2(-F.d.x, -F.d.z), keep: 0 }); });
  }

  // After a camera loop is found out, spare guards visit the cameras' blind ground.
  function extraChecks() { const P = B.site; if (!mem.loopKnown || !P?.cameras?.length || now() - coordT < 20) return; coordT = now(); const L = free.filter(u => IDLE.includes(u.job?.type)), u = L[Math.floor(rand() * L.length)], c = P.cameras[Math.floor(rand() * P.cameras.length)]; if (u) { give(u, 'check', ground(c.x - Math.sin(c.yaw) * 9, c.z - Math.cos(c.yaw) * 9)); talk.say(u.name, 'Walking the camera ground.', 'check', 40); } }
  // After a fright nobody walks alone.
  function pairUp() { const L = units.filter(u => able(u) && u.route && !u.pair && u.kind === 'guard'); while (L.length > 1) { const a = L.shift(); let k = 0; for (let i = 1; i < L.length; i++) if (dist(L[i], a) < dist(L[k], a)) k = i; const b = L.splice(k, 1)[0]; a.pair = b; b.pair = a; b.trail = true; b.trailBy = 'fear'; b.job = null; } }

  // ---------------------------------------------------------------- the flying and rolling part of the picture
  function machines(T) {
    let k = 0; const hunt = W.phase !== 'calm'; for (const u of units) {
      if (!u.alive || !u.K.machine || u.hacked || u.gone || u.tele) continue; if (u.job?.ordered && now() < u.job.until) { u.job.t = now(); continue; }
      if (u.kind === 'hunter' || u.kind === 'fibre') {
        if (hunt) { const spots = k ? belief.spots(k + 1, 45) : null, g = spots && spots[k] ? spots[k] : T, under = belief.conf > .6 && now() - W.contactAt > 4 && dist(u, g) < 30; B.work += k * 25; if (!u.job || u.job.type !== 'fly' || dist(u.job.goal, g) > 12) { if (u.job?.type !== 'fly' && now() - (mem.rf ?? -99) < 6) talk.say('WARDEN', 'Hunters, go down that bearing.', 'fly', 18); u.job = { type: 'fly', goal: { x: g.x, z: g.z }, t: now(), start: now(), shared: true }; } if (under !== !!u.job.under) { u.job.under = under; if (under) talk.say('WARDEN', `${u.name}, look under the trees.`, 'under', 25); } }
        else if (u.job?.type !== 'land' && u.home) u.job = { type: 'land', goal: u.home, t: now(), shared: true }; else if (!u.home) u.job = { type: 'fly', goal: { x: home.x + Math.cos(now() * .05 + k * 3) * 55, z: home.z + Math.sin(now() * .05 + k * 3) * 55 }, t: now(), shared: true }; k++;
      } else if (u.kind === 'uav') { const hot = belief.live && W.alert, tour = !hot && u.tour && now() < u.tour.until ? u.tour : null /* PLAYTEST: its first round of the evening goes up the road, see mission.js */, c = hot ? { x: lerp(home.x, T.x, .7), z: lerp(home.z, T.z, .7) } : tour || home; u.job = { type: 'survey', goal: { x: c.x, z: c.z }, r: hot ? clamp(belief.peak.r + 60, 90, 190) : tour ? tour.r : 190, t: now(), shared: true }; }
      else if (u.kind === 'sentry') { if (W.phase === 'contact' || W.phase === 'search') { const f = clamp(55 / Math.max(1, dist(home, T)), 0, .75), g = ground(home.x + (T.x - home.x) * f, home.z + (T.z - home.z) * f); give(u, 'overwatch', dist(T, home) < 40 ? ground(u.x, u.z) : g, { face: T, keep: 16 }); } else idle(u); }
      else if (u.K.ground) { if (u.job?.type === 'track') u.job.t = now(); else if (hunt) { const g = u.K.nose ? T : belief.spots(1, 20, units.filter(v => v !== u && v.job?.type === 'search' && v.goal).map(v => v.goal))[0] || T; if (!u.job || !['search', 'suppress'].includes(u.job.type) || u.arrived && now() - u.job.start > 8) give(u, u.K.gun && W.phase === 'contact' && u.sees ? 'suppress' : 'search', ground(g.x, g.z), { keep: 8, face: T }); } else idle(u); }
    }
    // a known vehicle: cut the road
    if (mem.vehicle && now() - mem.vehicle.t < 25 && !mem.blocked && W.relay) { mem.blocked = true; talk.say('WARDEN', 'Vehicle on the road. Block it at the gate.', 'block', 30); B.emit('roadblock', { x: mem.vehicle.x, z: mem.vehicle.z }); }
  }
  function reinforce() { if (!W.relay || mem.reinforced >= 2 || now() - (mem.reinT ?? -99) < 90) return; mem.reinT = now(); if (world.trucks?.() === false) { talk.urgent('WARDEN', 'Lost the outside line. Nobody is coming. We do this ourselves.', 'notruck'); mem.reinforced = 9; return; } const n = Math.min(4, 18 - units.filter(u => u.alive && u.K.person && !u.gone).length); if (n < 1) return; mem.reinforced++; talk.urgent('WARDEN', mem.reinforced > 1 ? `Second truck is on the west road. ${cap(COUNT[n])} more. Two minutes.` : `Bringing a truck up the west road. ${cap(COUNT[n])} men, two minutes.`, 'rein'); B.emit('reinforce', { road: 1, n, eta: 70 }); }

  // The lights go out: cameras die with them (unless he has learned to give them batteries), lamps come on, somebody swears. The second time a man stays at the generator.
  let lit = true, outAt = -99; function power() {
    const on = world.powered ? world.powered() !== false : true, cams = units.filter(u => u.kind === 'camera' && u.alive); if (on !== lit) {
      lit = on; W.dark = !on; if (!on) {
        outAt = now(); mem.outs = (mem.outs || 0) + 1; const g = B.site?.objectives?.generator, near = g && men().filter(u => u.kind === 'guard').sort((a, b) => dist(a, g) - dist(b, g))[0]; B.emit('dark', { on: true, n: mem.outs }); if (near) talk.mutter(near, talk.pick(['Lights. LIGHTS!', 'There go the lights.', 'Hey! Who turned that off?']), 'dark', 20); B.later(2.5, () => { if (!lit) talk.say('WARDEN', B.fx?.batteries ? 'Power is out. Cameras hold for a minute.' : 'Power is out. I have no cameras at the farm. Lamps on.', 'dark', 20); }); if (W.alert < 1) B.raise(1); W.clueAt = Math.max(W.clueAt, now());
        if (mem.outs >= 2 && near && !mem.genMan) { mem.genMan = near.id; const q = ground(g.x + 2.4, g.z + 1.5); near.route = null; near.post = { x: q.x, z: q.z, yaw: Math.atan2(-(home.x - q.x), -(home.z - q.z)) }; near.job = null; idle(near); talk.adapt('dark', `Twice is no accident. ${near.name}, you stay at the generator.`); }
      } else { B.emit('dark', { on: false }); talk.say('WARDEN', 'Power is back. Cameras come up.', 'light', 20); }
    }
    for (const u of cams) { if (!lit && u.on && now() - outAt >= (B.fx?.batteries || 0)) { u.on = false; u.sees = false; u.why = 'power'; } else if (lit && !u.on && u.why === 'power') { u.why = 'boot'; B.later(3, () => { if (u.alive && u.why === 'boot') { u.on = true; u.why = null; } }); } }
  }

  // Two men on a knoll with long glass. They report, they do not shoot, and every four minutes they move to another place with a view.
  let spotT = 0; function spotters() {
    const L = units.filter(u => u.spotter && able(u)); if (!L.length || now() < spotT) return; if (!spotT) { spotT = now() + 240; return; } spotT = now() + 240; if (L.some(u => u.sees)) return; let best = null, bs = -1; const y0 = world.height(home.x, home.z) + 3;
    for (let i = 0; i < 7; i++) { const a = rand() * TAU, r = 170 + rand() * 90, x = home.x + Math.sin(a) * r, z = home.z + Math.cos(a) * r, y = world.height(x, z), s = (1 - world.sight(x, y + 1.6, z, home.x, y0, home.z)) + clamp((y - y0) / 30) + rand() * .2; B.work += 6; if (s > bs) { bs = s; best = { x, z }; } }
    if (bs > .5) L.forEach((u, i) => { const g = ground(best.x + i * 2.2, best.z + i); u.post = { x: g.x, z: g.z, yaw: Math.atan2(-(home.x - g.x), -(home.z - g.z)) }; u.job = null; idle(u); });
  }

  // The net is down: every man for himself, with what he saw and what he can hear shouted.
  function alonePlans() {
    standDown(); W.phase = now() - W.contactAt < 7 ? 'contact' : W.alert ? 'search' : 'calm'; W.plan = null; front = null;
    for (const u of units) {
      if (!u.alive || u.hacked || u.gone || u.tele) continue; if (u.kind === 'hunter' || u.kind === 'uav') { if (u.on && !u.tele) { u.on = false; u.job = { type: 'drift', goal: { x: u.x, z: u.z }, t: now() }; } continue; } if (u.K.machine) { if (u.K.ground && !u.job?.ordered && u.job?.type !== 'post') give(u, 'post', { x: u.x, z: u.z }); continue; }
      if (!able(u) || u.running || ['rescue', 'wake', 'surrender', 'flee', 'leave', 'order'].includes(u.job?.type)) continue; const k = u.know, age = now() - k.t, T = { x: k.x, z: k.z }; if (age > 45) { if (!u.job || !['patrol', 'post', 'look', 'check', 'fix'].includes(u.job.type)) idle(u); continue; }
      later(() => { if (!able(u)) return; if (u.hp < u.maxHp * .35) return give(u, 'retreat', pickCover(u, T, { r: 30, min: dist(u, T) }) || { x: home.x, z: home.z }, { keep: 20 }); if (now() - u.seen.t < 6 && B.peace?.()) give(u, 'take', T, { keep: 999 }); else if (now() - u.seen.t < 6) { if (u.job?.type !== 'suppress') give(u, 'suppress', pickCover(u, T, { r: 14, fight: true }) || { x: u.x, z: u.z }, { face: T }); } else if (age > 5 && (!u.job || u.job.type !== 'search') && u.kind !== 'officer' && dist(u, T) < 26 + 34 * clamp((u.nerve - .4) * 2.5) && units.filter(v => v !== u && v.job?.type === 'search' && v.alive && v.K.person && dist(v, u) < 45).length < 2) give(u, 'search', ground(T.x, T.z), { keep: 12 }); else if (!u.job || IDLE.includes(u.job.type)) give(u, 'hold', { x: u.x, z: u.z }, { face: T }); });
    }
  }

  // ---------------------------------------------------------------- orders from elsewhere (the matter language, the mission)
  const free_ = u => { u.job = null; u.order = null; u.foe = undefined; }, about = q => { q = q?.isActor ? q.ref : q; return q?.K ? units.find(v => v === q) : typeof q === 'string' ? units.find(v => v.id === q || v.name === q || v.who === q) : null; };
  // WORLD: whom an order means, as something with x and z that move with him: a unit, you, a car, a thing.
  const YOU = { you: true, get x() { return B.player?.x ?? 1e6; }, get z() { return B.player?.z ?? 1e6; }, get y() { return B.player?.y ?? 0; } }, someone = q => { if (!q) return null; if (q === 'player' || q === 'you' || q === world.ctx?.player || q.kind === 'player' && q.isActor) return YOU; const v = about(q); if (v) return v; if (typeof q !== 'object') return null; if (q.isActor) q = q.ref && !q.pos ? q.ref : q; if (Number.isFinite(q.x)) return q; const p = { x: 0, y: 0, z: 0 }, at = () => { const r = typeof q.pos === 'function' ? q.pos(p) || p : q.pos; return r || p; }; return q.pos ? { of: q, get x() { return at().x; }, get y() { return at().y; }, get z() { return at().z; } } : null; };
  function order(u, o) {
    if (typeof u === 'string') u = units.find(q => q.id === u || q.name === u); if (!u?.alive) return false; const w = o.order, whom = someone(o.who), at = o.at ? { x: o.at.x, z: o.at.z } : whom && w !== 'follow' ? { x: whom.x, z: whom.z } : null, secs = o.for ?? o.secs ?? (w === 'stay' ? 3600 : 60), end = now() + secs; u.order = { ...o, end }; const go = (type, g, e) => give(u, type, g, { keep: 0, until: end, ordered: true, ...e });
    if (w === 'free' || w === 'ignore') { if (w === 'ignore') { u.ignore = end; } free_(u); } else if (w === 'go' || w === 'use') { if (at) { const S = Number.isFinite(o.at?.y) ? B.storeys.at(at.x, at.z, o.at.y + .3) : null; go('order', S && B.storeys.place(S, at.x, at.z) || ground(at.x, at.z), w === 'use' && o.who ? { use: o.who } : null); } } else if (w === 'stay' || w === 'sit') go('order', { x: u.x, z: u.z }, { pose: w === 'sit' ? 'sit' : null }); else if (w === 'look') { if (at) { u.lookAt = at; u.lookT = secs; go('order', { x: u.x, z: u.z }); } }
    else if (w === 'follow') go('order', null, { follow: whom || YOU, until: now() + (o.for || o.secs || 36000) }); else if (w === 'flee' || w === 'panic') { u.fear = 1.5; const f = whom, g = Number.isFinite(f?.x) ? f : Number.isFinite(u.know?.x) ? u.know : at || home; const a = Math.atan2(u.x - g.x, u.z - g.z) + (g.x === u.x && g.z === u.z ? rand() * 6 : 0); u.running = true; go('flee', ground(u.x + Math.sin(a) * 70, u.z + Math.cos(a) * 70)); } else if (w === 'leave') { u.gone = true; go('leave', world.wayOut?.() || { x: home.x - 330, z: home.z - 40 }); }
    else if (w === 'pinned') {          // a net, a snare: he sits in it, calls, and whoever is near comes and cuts him out
      const T_ = Math.max(2, o.for || 8); u.job = null; go('order', { x: u.x, z: u.z }, { pinned: true, until: now() + T_ }); u.arrived = true; if (u.K.person) { talk.say(u.name, talk.pick(o.why === 'pit' ? ['I fell in a hole! Somebody dug this!', 'There is a pit here! Get me out!', 'The ground went away under me. I am in a hole!'] : ['I am stuck! Something has my leg!', 'Net! I am in a net!', 'It has got me! Somebody cut this thing!']), 'pinned' + u.id, 6); if (B.net(u)) { S_().report(u, u.x, u.z, 30, .4); B.raise(1); } const v = byDist(u, men().filter(q => q !== u && !q.sees && dist(q, u) < 90 && (!q.job || IDLE.concat('look', 'search', 'check').includes(q.job.type))))[0]; if (v && T_ > 6) { give(v, 'check', ground(u.x + 1, u.z), { keep: 0, help: now() + T_ }); B.later(1.8, () => { if (able(v)) talk.say(v.name, `Coming, ${u.who || u.name}.`, 'pinnedhelp', 8); }); } }
    } else if (w === 'loose') { if (u.job?.pinned) { free_(u); if (u.K.person) { talk.say(u.name, talk.pick(['I am out. Somebody put that there.', 'Free. That was no accident.']), 'loose', 8); B.raise(1); } } }
    else if (w === 'believe' && u.tele) { const g = at || (Number.isFinite(o.about?.x) ? o.about : null), k = clamp(o.sure ?? .4); if (!g) return true; if (u.tele.mode === 'loop') B.tele.flag(u, g.x, g.z, 4, .3 + k * .6); else if (u.tele.mode === 'ridden') { u.tele.look = { x: g.x, z: g.z, r: 5, t: B.tele.tele.clock }; u.tele.spot = 0; } }          // a machine that is told something asks, a person in one goes and looks
    else if (w === 'believe') {          // a reason, not an order: he looks, and goes when he is sure enough
      const v = about(o.about), sure = clamp(o.sure ?? .4), you = o.about && (o.about === 'player' || o.about === 'you' || o.about === world.ctx?.player), bad = ['enemy', 'odd', 'danger', 'intruder'].includes(o.is || 'odd');          // WORLD: about one of their own, or about you
      if (v && v !== u) { if (bad) B.doubt.tell(u, v, { sure, from: o.from || o.words || 'a voice' }); else if (o.is === 'friend') B.doubt.ease(u, v, .2 + .4 * sure); else if (able(u) && v.K.person && sure > .3 && (!u.job || IDLE.concat('look').includes(u.job.type))) { talk.mutter(u, talk.pick([`${v.who || v.name}? What happened to him?`, `Where is ${v.who || v.name}?`]), 'believe', 10); give(u, 'check', ground(v.x + 1, v.z), { who: v, keep: 0 }); } return true; }
      if (you && !bad) { if (o.is === 'friend') { const n = (u.told_ ||= {}), f = o.from || 'a voice'; n[f] = (n[f] || 0) + 1; u.trust = clamp((u.trust || 0) + (.1 + .25 * sure) * (u.K.person ? 1.3 - .8 * u.nerve : 0) * .3 ** (n[f] - 1)); } else if (W.phase !== 'contact' && sure > .3) { u.know.r = 999; u.itch = 0; if (B.net(u)) { W.clueAt -= 60 * sure; talk.say(u.name, o.is === 'dead' ? 'I heard he is dead. Fine by me.' : o.is === 'prisoner' ? 'They say somebody has him already.' : 'I think he is long gone.', 'gonebelief', 40); } } return true; }
      const g = at || (Number.isFinite(o.about?.x) ? o.about : null), k = clamp(o.sure ?? .4); if (g) { u.lookAt = { x: g.x, z: g.z }; u.lookT = 3 + k * 4; const near = !u.job || IDLE.concat('look').includes(u.job.type); if (o.is === 'danger' || o.is === 'enemy' || o.is === 'intruder') { S_().report(u, g.x, g.z, 8, .3 + k * .5); if (k > .5) B.raise(k > .8 ? 2 : 1); } else if (k > .25) S_().know(u, g.x, g.z, 8); if (near && k > .25 && able(u)) { if (u.K.person) talk.mutter(u, o.words && o.words.length < 60 ? cap(String(o.words)) : talk.pick(['What is that?', 'Hold on. Something over there.', 'That is odd.']), 'believe', 6); give(u, 'look', ground(g.x, g.z), { keep: 3 }); } } else if (u.K.person) { u.itch = (u.itch || 0) + k; u.itchT = now(); talk.mutter(u, talk.pick(['Something is wrong here.', 'I do not like this.']), 'believe', 12); }
    }
    else if (w === 'sleep') B.brain.takedown(u, 'sleep'); else if (w === 'hands_up') B.nerve.surrender(u); else if (w === 'drop') { u.mag = 0; u.gunDown = true; } else if (w === 'attack') { const v = about(o.who); if (v && v !== u) { u.foe = v; const d = B.doubt.book.get(u) || B.doubt.book.set(u, new Map()).get(u); d.set(v, { k: 1.5, fact: 1.2, from: new Map(), t: now(), asked: now(), since: now(), calls: 0 }); u.goal = u.path = null; }          /* WORLD: one of their own */ else if (at) { B.senses.know(u, at.x, at.z, 4); go('suppress', pickCover(u, at, { r: 14, fight: true }) || { x: u.x, z: u.z }, { face: at }); } } else return false; return true;
  }

  return {
    give, round, idle, ground, alone, track, sign, checkOn, pickCover, riskFrom, order, able, men, pairUp, reinforce, dark, todo, get fightT() { return fightT; },
    think() { todo.length = 0; head(); },
    // Every frame: a new picture when it is time and the last one has been carried out, then as many single jobs as the frame can afford.
    step(dt) { planT -= dt * (world.slow?.() ? .25 : 1); if (planT <= 0 && !todo.length) { planT = .5; head(); if (B.work > B.limit) return; } let n = 0; while (todo.length && (n++ === 0 || B.work < B.limit)) todo.shift()(); },
    reset() { lit = true; todo.length = 0; danger.x = 1e9; spotT = 0; planT = fightT = 0; front = null; lastAt.t = -99; coordT = checkT = -99; robotT = 0; },
  };
}
