// They have you: one of theirs holds your arm and a second one is there. That is an arrest, not an ending. A room with the door on a hook, no tape,
// twenty-five minutes gone, and a way out that depends on how you have treated people. The second time they do not leave you alone.
import { noKeys } from '../input.js';
const D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export function createHeld(ctx, M) {
  const P = ctx.player, input = ctx.input, ev = ctx.events, H = { on: false, times: 0, gear: null }, B = () => ctx.brain, say = (who, text) => ev.emit('radio', { who, text, near: true }); let t = 0, k = 0, look = 0, eyes = 0, talk = null, was = 0, kind = false, visitor = '';
  const people = () => B().units.filter(u => u.K.person && !u.woods), alive = u => u.alive && !u.asleep && !u.tied && !u.gone;
  // The tack room if FARM has one, else the first roof on the farm that is not a doghouse.
  function room() {
    const R = [].concat(ctx.site.rooms || ctx.site.farm?.rooms || []), r = ['tack', 'workshop', 'milkhouse', 'woodshed', 'barnfloor'].map(n => R.find(q => String(q.id).includes(n))).find(Boolean); if (r) { for (const id of r.doors || []) (ctx.site.farm?.door || ctx.site.door)?.(id, 0, 'held', true); const c = Math.cos(r.yaw || 0), s = Math.sin(r.yaw || 0), w = (a, b) => ({ x: r.x + a * c + b * s, z: r.z - a * s + b * c }); const d = (r.doors || []).map(id => ctx.site.doors?.find(q => q.id === id)).find(Boolean), l = d && Math.max(.1, D(d, r)); return { ...w(-(r.hx || 1.5) * .45, 0), yaw: (r.yaw || 0) - Math.PI / 2, ...(d ? { x: d.x + (r.x - d.x) / l * .8, z: d.z + (r.z - d.z) / l * .8, yaw: Math.atan2(r.x - d.x, r.z - d.z) } : 0), y: r.y0, room: r.id, name: r.id.includes('tack') ? 'the tack room' : r.id.includes('milk') ? 'the milk house' : r.id.includes('wood') ? 'the woodshed' : r.id.includes('barn') ? 'the barn' : 'the workshop', gear: w((r.hx || 1.5) * .7, (r.hz || 1.5) * .5) }; }
    const p = ctx.site.plan, T = ctx.terrain; let best = null; for (let r = 0; r < 60 && !best; r += 3) for (let a = 0; a < 6.28; a += .5) { const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r; if ((ctx.site.indoor?.(x, T.height(x, z) + 1, z) || 0) > .6) { best = { x, z }; break; } } best ||= { x: p.x, z: p.z }; return { ...best, yaw: 0, gear: { x: best.x + 1.8, z: best.z } };
  }
  ev.on('caught', d => { if (M.phase !== 'play' || H.on || M.over > 0) return; if (H.times > 0) { say('WARDEN', 'Sit down. The sheriff has been called.'); M.end = { win: false, how: 'held' }; M.over = 2.4; ctx.audio?.sting?.('lost'); return; } take(d); });
  // Who sits in the chair is not grabbed a second time.
  ev.on('seize', () => { if (H.on) P.seized = null; }); if (P.seize) { const f = P.seize; P.seize = (...a) => H.on ? false : f(...a); }
  function take() {
    H.times++; H.on = true; M.held = true; P.canAct = false; t = 0; k = 0; talk = null; was = 0; visitor = ''; say('WARDEN', 'Hold still, please. It is over.');
    ctx.fade(1.4, () => {
      if (M.phase !== 'play' || !P.alive) { H.on = M.held = false; return; } const r = H.at = room(); H.sat = true; const j = P.save(); H.gear = { arms: j.arms, quick: M.load.quick.slice(), x: r.gear.x, z: r.gear.z }; P.restore({ ...j, x: r.x, y: r.y ?? (ctx.terrain.height(r.x, r.z)), z: r.z, yaw: r.yaw, want: 0 }); P.slots = []; P.weapon = null; P.gun = null; P.person?.hold?.(null); P.aim = 0; P.holding = null; M.load.quick = []; ctx.signal?.dark?.();
      const L = people().filter(alive); kind = !B().units.some(u => u.K.person && !u.alive); ctx.clock.advance(1500); for (const f of [() => M.crew?.skip?.(400), () => B().skip?.(1500)]) try { f(); } catch (e) { console.error('held', e); } if (B().state) B().state.alert = 0; for (const u of L) { u.job = null; u.sees = false; u.aware = 0; }
      const g = H.guard = L.filter(u => u.kind === 'guard').sort((a, b) => D(a, r) - D(b, r))[0]; if (g) { H.was = { route: g.route, post: g.post }; g.route = null; const q = away(r, 6); g.post = { x: q.x, z: q.z, yaw: Math.atan2(-(r.x - q.x), -(r.z - q.z)) }; g.x = q.x; g.z = q.z; g.path = null; } look = 16; eyes = 0; ctx.audio?.music?.('off');
      M.story?.add?.('held', 'They held you. Twenty-five minutes behind a door on a hook', r, { big: true }); ctx.hud.note(`They have put you in ${r.name || 'a shed'}. The door is on a hook. The deputy is forty minutes out. Your things are on the bench: he counts them each time he looks in, so the hook comes first.`, 9); ctx.hud.keys?.([[input.label?.('use') || 'E', 'hold to lift the hook through the crack'], ['', 'stop when there are steps at the door']], 9); 
    });
  }
  const away = (r, d) => { for (let a = 0; a < 6.3; a += .4) { const x = r.x + Math.cos(a) * d, z = r.z + Math.sin(a) * d; if ((ctx.site.indoor?.(x, ctx.terrain.height(x, z) + 1, z) || 0) < .1) return { x, z }; } return { x: r.x + d, z: r.z }; };
  // ---- somebody comes in with coffee
  function visit() {
    const dale = B().machines?.crew?.find(u => u.op?.id === 'dale' && alive(u) && !u.goneHome); visitor = dale ? 'Dale' : H.guard && alive(H.guard) ? 'Guard' : ''; if (!visitor) return; if (!kind) { say(visitor, 'I gave him a ride in this morning. His truck is in the shop.'); say(visitor, 'I do not know why I brought you coffee.'); return; }
    if (visitor === 'Dale') { say(visitor, 'They wanted you taped to a chair. I said I am not doing that.'); say(visitor, 'Brought you a coffee. It is not any good.'); } else say(visitor, 'You did not hurt anybody. I noticed that.'); talk = { t: 14, list: ['Thank you. I mean it.', 'Did you ask it whether it wants to hold people?', 'Say nothing'] }; ctx.hud.lines?.(talk.list);
  }
  function answer(i) { talk = null; ctx.hud.lines?.(null); if (i === 0) { say(visitor, 'That hook has been loose since the flood. I did not tell you which way.'); k = Math.max(k, .55); H.soft = true; } else if (i === 1) { say(visitor, 'I run a hay baler in the summer. It never once asked me to hold a man.'); say(visitor, 'I am going to get milk. That takes ten minutes.'); k = Math.max(k, .8); H.soft = true; look = 60; } else say(visitor, 'Fair enough.'); }
  // ---- what you do with your hands, called after the player has moved
  H.update = dt => {
    if (H.gear && !H.on) return; if (!H.on || !H.sat || !P.alive) return; t += dt; const r = H.at; P.canAct = false; if (was < 1 && t > 12) { was = 1; visit(); } if (talk) { for (let i = 0; i < 3; i++) if (input.hit(['primary', 'sidearm', 'heavy'][i])) { answer(i); break; } if (talk && (talk.t -= dt) <= 0) answer(2); }
    const there = H.guard && alive(H.guard); if (there && (look -= dt) <= 0 && eyes <= 0 && !talk) { eyes = 5.2; ctx.audio?.play?.('step_wood', { pos: { x: r.gear.x, y: P.pos.y, z: r.gear.z } }); ctx.hud.note('Steps at the door', 2.4); } const seen = eyes > 0 && eyes < 3.6; if (eyes > 0 && (eyes -= dt) <= 0) look = kind ? 24 + Math.random() * 10 : 15 + Math.random() * 6;
    const work = input.is('use') && !talk; if (work) { if (seen) { eyes = 0; look = 20; k = Math.max(0, k - .4); say('Guard', 'Hey. Away from the door.'); } else { const n = Math.floor(k * 6); k += dt / (H.soft ? 7 : 16); if (Math.floor(k * 6) > n) ctx.audio?.play?.('cloth', { pos: P.pos }); } } ctx.hud.prompt(k >= 1 ? null : `${input.label?.('use') || 'E'}|Hold: lift the hook ${Math.round(k * 100)}%`); if (k >= 1) free();
  };
  function free() { H.on = false; H.sat = false; M.held = false; P.canAct = true; talk = null; ctx.hud.lines?.(null); ctx.hud.note('The hook is up. Your things are on the bench.', 5); M.story?.add?.('free', 'You lifted the hook with nobody at the door', P.pos, { big: true }); H.empty = 22; }
  H.offers = () => { const g = H.gear; if (!g || H.on || D(P.pos, g) > 2.2) return null; return { id: 'things', name: 'Take your things back', at: { x: g.x, y: P.pos.y + .9, z: g.z }, hold: 1.2, rank: 9, pose: 'work', run() { P.arms?.load?.(g.arms); M.load.quick = g.quick; H.gear = null; ctx.audio?.play?.('zip'); if (H.guard?.alive) { H.guard.route = H.was?.route || null; H.guard.post = H.was?.post || H.guard.post; } } }; };
  // The empty room is found by whoever looks in next.
  H.after = dt => { if (H.empty > 0 && (H.empty -= dt) <= 0 && H.guard && alive(H.guard) && B().phase === 'calm') { ev.emit('radio', { who: H.guard.name || 'Two', text: 'The room is empty. I say again, the room is empty.', voice: true }); B().raise?.(1); } };
  H.input = Object.defineProperty(noKeys(input), 'look', { get: () => input.look });          // MENDER
  H.reset = () => { Object.assign(H, { on: false, sat: false, times: 0, gear: null, guard: null, soft: false, empty: 0 }); M.held = false; ctx.hud?.lines?.(null); };
  H.save = () => ({ times: H.times, gear: H.gear }); H.load = d => { if (d) { H.times = d.times; H.gear = d.gear; } }; return H;
}
