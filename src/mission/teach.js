// The hill teaches. In the first evening a few things happen on the way down that show how this place works; a line of words comes only when you have not done the thing
// within six seconds, never twice, and never again on another evening. What the body wants to say the first time (bleeding, cold) goes through the same door.
const D = (a, x, z) => Math.hypot(a.x - x, a.z - z);
export const SHED = { x: -22, z: -322 }, TOP = { x: -20, z: -290 }, POLE3 = { x: -20, z: -198 };
export function createTeach(ctx, M, store) {
  const T = { on: false, t: 0, busy: null }, ev = ctx.events, P = ctx.player, told = new Set(store.get('told', []) || []), key = a => { const s = ctx.input?.label?.(a); return s && s !== '?' ? s : { sprint: 'Shift', crouch: 'C', prone: 'Z', binos: 'B', map: 'N', fire: 'J', aim: 'M', lamp: 'F', self: 'V' }[a] || a; }; let done = new Set(), from = null, moved = 0, jay = 0, wheel = null, tick = 0;
  // Say it, once in a life. Returns false when he has heard it before or does not want hints.
  T.say = (id, text, secs = 6) => { if (told.has(id) || ctx.settings?.hints === false) return false; told.add(id); store.set('told', [...told]); ctx.hud?.note?.(text, secs); ev.emit('taught', { id }); return true; };
  T.forget = () => { told.clear(); store.set('told', []); };
  const near = (q, r) => D(P.pos, q.x, q.z) < r, did = id => done.add(id), ground = (x, z) => ctx.terrain.height(x, z);
  // when(): it is time. did(): he found out by himself. after: seconds to wait before the words. text(): the words. act(): what happens, once, words or not.
  const STEPS = [
    { id: 'walk', when: () => T.t > 1, after: 6, did: () => moved > 2.5, text: () => `${ctx.input?.pad ? 'Left stick' : ['fwd', 'left', 'back', 'right'].map(key).join(' ')} to walk. The van will wait for you here.` },
    { id: 'sends', when: () => (ctx.signal?.rf || 0) > .5 && T.t > 2, after: .5, did: () => !((ctx.signal?.rf || 0) > .1), text: () => `What you carry sends, and their mast listens. ${key('dark')} turns all of it off.` },
    { id: 'wheel', when: () => near(SHED, 34) && T.t > 6, after: 6, did: () => done.has('shot') || !near(SHED, 60), text: () => `One shot at the old tow wheel. ${key('aim')} aims, ${key('fire')} fires. Nobody counts this one.` },
    { id: 'jay', when: () => near(TOP, 24) || P.pos.z > -286 && P.pos.z < -240, act: () => { const fast = P.speed > 2.6 || P.stance < .5 && P.speed > 1.9; jay = fast ? 1 : 2; const a = { x: P.pos.x + 9, z: P.pos.z + 16 }; ctx.audio?.animal?.('jay', fast ? 'scold' : 'back', a); if (fast) ctx.brain?.noise?.({ x: a.x, y: ground(a.x, a.z), z: a.z, kind: 'bird', loud: 30 }); }, after: 1.4, did: () => jay === 2, text: () => 'A jay. It scolds whatever moves fast. Walk slower and the next one stays quiet.' },
    { id: 'open', when: () => near(POLE3, 26) || P.pos.z > -205 && Math.abs(P.pos.x + 20) < 70, act: () => { const u = ctx.brain?.units.filter(u => u.trail_ || u.kind === 'trailcam').sort((a, b) => D(a, P.pos.x, P.pos.z) - D(b, P.pos.x, P.pos.z))[0]; if (u && D(u, P.pos.x, P.pos.z) < 140) { ctx.audio?.animal?.('deer', 'flush', { x: u.x, z: u.z }); ev.emit('camClick', { unit: u, x: u.x, y: u.y, z: u.z, deer: true }); } }, after: 6, did: () => P.holding === 'binos', text: () => `There is the farm, and the mast with the red light. Glasses: ${key('binos')}.` },
    { id: 'camera', when: () => (ctx.brain?.units || []).some(u => (u.trail_ || u.kind === 'trailcam') && u.alive && D(u, P.pos.x, P.pos.z) < 30), after: .5, did: () => false, text: () => 'A trail camera on a stake. It takes a picture of whatever crosses in front. Go round it, or take its batteries out.' },
    { id: 'low', when: () => (ctx.brain?.units || []).some(u => u.alive && u.K?.person && !u.asleep && D(u, P.pos.x, P.pos.z) < 62) && (ctx.brain.alert || 0) < 2, after: 3, did: () => (P.crouch || P.prone || 0) > .5, text: () => `Somebody ahead. ${key('crouch')} to go low, ${key('prone')} to lie down. He hears steps before he sees you.` },
    { id: 'behind', when: () => (ctx.brain?.units || []).some(u => u.alive && u.K?.person && !u.asleep && D(u, P.pos.x, P.pos.z) < 7 && !u.sees), after: 1.2, did: () => !!P.dragging, text: () => 'Come up behind him slowly. Hold the key until he sleeps.' },
    { id: 'map', when: () => T.t > 110, after: 6, did: () => P.holding === 'map', text: () => `Your map: hold ${key('map')}. The pencil marks are things people told you about.` },
  ];
  T.start = first => { T.on = !!first; T.t = 0; done = new Set(); from = { x: P.pos.x, z: P.pos.z }; moved = 0; jay = 0; for (const s of STEPS) s.t = undefined; if (T.on) hush(); };
  // The practice shot: for as long as he stands by the shed at the start, his first round is nobody's business.
  function hush() { const B = ctx.brain, was = B.noise; let free = 1; B.noise = o => { if (T.on && free > 0 && near(SHED, 62) && (o.by === 'you' || o.by === 'player' || o.kind === 'shot' || o.kind === 'crack')) { if (o.kind === 'shot' || o.kind === 'gun') { free = 0; setTimeout(() => free = -1, 400); } return; } return was.call(B, o); }; }
  ev.on('shot', e => { if (!T.on || e.by !== 'you' || !near(SHED, 62) || done.has('shot')) return; did('shot'); const far = Math.round(Math.hypot(ctx.site.plan.x - P.pos.x, ctx.site.plan.z - P.pos.z) / 10) * 10, r = Math.round((e.loud || 0) / 10) * 10; if (r) setTimeout(() => T.say('carry', r > far ? `That carried ${r} metres. The farm is ${far} away: next time somebody listens.` : `That carried ${r} metres. The farm is ${far} away.`, 6), 1500); });
  ev.on('impact', e => { if (T.on && e.pos && near(SHED, 62) && wheel && Math.hypot(e.pos.x - wheel.x, e.pos.z - wheel.z) < 1.3) ctx.audio?.play?.('bell', { pos: e.pos, gain: .9 }); });
  ev.on('body:teach', e => { if (e?.text && M.phase === 'play') T.say('body:' + (e.id || e.text.slice(0, 18)), e.key ? `${key(e.key) === e.key ? e.key : key(e.key)}: ${e.text[0].toLowerCase()}${e.text.slice(1)}` : e.text, 6); });
  // Once in a player's life, at the moment it matters.
  ev.on('call', () => T.say('call', 'He is calling it in. Stop him before the outer ring is full, or be somewhere else.', 6)); ev.on('seize', () => T.say('seize', `It has your sleeve. ${key('use')}, fast, to pull free. Two of them hold you for good.`, 5)); ev.on('layer', e => { if (e.id === 'line' && !e.on) T.say('dark', 'Cameras and lamps live on that line. The mast has a battery: six minutes.', 7); });
  T.update = dt => {
    if (M.phase !== 'play' || M.loading) return; T.t += dt; if (from) moved = Math.max(moved, Math.hypot(P.pos.x - from.x, P.pos.z - from.z)); if ((tick -= dt) > 0) return; tick = .2; if (!wheel) { const w = ctx.places?.spots?.wheel?.[0]; wheel = w || { x: SHED.x, z: SHED.z }; }
    // later evenings: only the things that hold everywhere, and only if he never learned them
    for (const s of STEPS) { if (done.has(s.id) || !T.on && !['camera', 'low', 'map', 'sends'].includes(s.id)) continue; if (s.t === undefined) { let w = false; try { w = s.when(); } catch { } if (!w) continue; s.t = T.t; if (s.act) { if (T.on) s.act(); } } if (s.did()) { did(s.id); if (s.id !== 'jay') { told.add(s.id); } continue; } if (T.t - s.t >= s.after) { did(s.id); T.say(s.id, s.text()); } }
  };
  return T;
}
