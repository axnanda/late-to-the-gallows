// Who of the garrison stands out in the cold, and who sits in the warm house until there is a reason to go out: he eats at the long table, talks on the
// phone, sleeps upstairs. You see him through the window. At alarm 2 he comes, as fast as a man in his socks can. At a shift change they swap places.
import { dist, wrap } from './util.js'; import { HOUSES, place } from '../farm/layout.js';

// On foot at alarm 0, by level (measured in research/teleop.md: with more than this there is no gap to time). The rest have a chair or a cot.
export const FOOT = { easy: ['Gate', 'Two-Five'], normal: ['Gate', 'Two-Five', 'Three-Two'], hard: ['Gate', 'Two-Five', 'Three-Two', 'Two-One'], live: ['Gate', 'Two-Five', 'Three-Two', 'Two-One'] };
// Whose place a rider takes: those whose names the level does not need outside.
export const SPARE = ['Two-Three', 'Two-Six', 'Three-One', 'Two-Four', 'Two-Two'];
// Places in the farmhouse, in its own metres. secs: until he has his boots on. lift: how high the cot carries him. seat: height of the chair.
const PLACES = [
  { id: 'table', x: -3.25, z: -2.2, y: .55, yaw: -90, act: 'eat', secs: 9 }, { id: 'desk', x: 3.05, z: -1.75, y: .55, yaw: 8, act: 'phone', secs: 8 }, { id: 'cot', x: -1.8, z: -2.6, y: 3, yaw: 180, act: 'sleep', secs: 34, lift: .42 },
  { id: 'bench', x: -1.85, z: -2.2, y: .55, yaw: 90, act: 'eat', secs: 10 }, { id: 'cot2', x: -2.9, z: -2.6, y: 3, yaw: 180, act: 'sleep', secs: 30, lift: .42 }, { id: 'stove', x: -3.25, z: -1.4, y: .55, yaw: -96, act: 'coffee', secs: 7 }, { id: 'cot3', x: -3.9, z: 1.7, y: 3, yaw: 180, act: 'sleep', secs: 38, lift: .42 }, { id: 'end', x: -1.8, z: -1.35, y: .55, yaw: 84, act: 'coffee', secs: 9 },
];
const LINES = {
  phone: ['No. No, I am fine. It is quiet.', 'He lost the tooth? Which one?', 'Friday. If they pay on Friday.', 'I cannot say where. It is a farm. There are robots. That is all.', 'Tell her I will be there for the game.'],
  eat: ['Beans again.', 'Who ate the bread?', 'There is a word for this and it is not chili.'], coffee: ['Is there more of that?', 'My feet have been wet since Tuesday.', 'They walk better than I do. I do not like it.'], sleep: [],
};

export function createDuty(B) {
  const { world, units, W, talk, nav } = B, now = () => B.clock, D = { on: false, foot: [], spots: [] }; let sayT = 20;
  const spots = () => { const h = HOUSES.find(q => q.id === 'house'); if (!h || !B.site) return []; const w = place(h), c = Math.cos(w.yaw), s = Math.sin(w.yaw), y0 = h.y ?? w.y; return PLACES.map(p => ({ ...p, y: y0 + p.y, x: w.x + p.x * c + p.z * s, z: w.z - p.x * s + p.z * c, yaw: w.yaw + p.yaw * Math.PI / 180 })); };
  const soldier = u => u.alive && u.K.person && !u.op && !u.gone && !u.woods && !u.spotter && u.kind === 'guard', free = () => D.spots.filter(p => !units.some(u => u.alive && u.rest?.id === p.id));
  // Whoever the file put somewhere for good (the generator, the mast) stays there, and so does the other half of a pair whose first man is out.
  D.wanted = u => D.foot.includes(u.name) || !!u.placed || [u.pair, ...(B.pairsAtNight || []).filter(q => q[1] === u).map(q => q[0])].some(v => v && D.foot.includes(v.name) && B.fx?.pairs);
  D.spare = () => SPARE.map(n => units.find(u => u.name === n && soldier(u) && !u.rest && !D.wanted(u))).find(Boolean) || null;
  D.level = level => { D.foot = FOOT[level] || FOOT.normal; D.name = level; D.spots = spots(); D.on = D.spots.length > 0; };
  // The evening begins: everybody to his place, without walking.
  D.start = () => {
    if (!D.on) return; const g2 = B.site.posts.find(p => p.id === 'gate2'), west = units.find(u => u.name === 'Three-Two'); if (west && g2 && !west.placed && D.foot.includes(west.name)) { west.post = { ...g2 }; west.x = g2.x; west.z = g2.z; west.yaw = g2.yaw; west.y0 = undefined; west.y = world.ground?.(g2.x, g2.z) ?? world.height(g2.x, g2.z); }
    for (const u of units.filter(u => soldier(u) && !D.wanted(u))) { const p = free()[0]; if (!p) break; alone(u); sit(u, p); }
  };
  const alone = u => { const p = u.pair; if (p) { p.pair = u.pair = null; p.trail = u.trail = false; } };
  function sit(u, p) { u.rest = { ...p, home: u.rest?.home || { route: u.route, post: u.post }, in: true, wait: 0 }; u.inside = true; u.seated = !p.lift; u.job = u.goal = u.path = null; u.lift = null; nav.cancel(u); u.x = p.x; u.z = p.z; u.y = u.y0 = p.y; u.yaw = p.yaw; u.moved = false; u.stillN = 0; u.deck = B.storeys?.at(p.x, p.z, p.y + .1) || null; u.sight = .34; u.ears = p.act === 'sleep' ? .05 : .3; u.headset = p.act === 'sleep'; }
  function rise(u) { u.seated = false; u.sight = undefined; u.ears = undefined; u.headset = false; u.out.act = null; u.out.prone = 0; }
  // Out: he gets back what he walks or where he stands, and the planner may have him.
  D.out = (u, why) => { const r = u.rest; if (!r) return false; rise(u); u.rest = null; u.inside = false; u.route = r.home.route; u.post = r.home.post; u.job = null; u.arrived = false; u.upT = undefined; B.emit('turnout', { unit: u, why }); return true; };
  // In: he walks to a chair of his own and sits down there. home: what he will get back when he comes out.
  D.in = (u, p = free()[0]) => { if (!D.on || !p || !soldier(u) || u.rest) return false; alone(u); u.rest = { ...p, home: { route: u.route, post: u.post }, in: false, t: now() }; u.route = null; u.post = null; const S = B.storeys?.at(p.x, p.z, p.y + .1), g = S && B.storeys.place(S, p.x, p.z) || { x: p.x, z: p.z }; u.job = { type: 'post', goal: g, start: now(), t: now() }; u.post = g; u.goal = g; u.arrived = false; u.wantPath = true; u.path = null; return true; };
  D.resting = () => units.filter(u => u.alive && u.rest);
  D.outside = () => units.filter(u => soldier(u) && !u.rest);
  // One frame of a man who is off duty. True: he sits, nothing else moves him.
  D.act = (u, dt) => {
    const r = u.rest, o = u.out; if (u.sees || now() - (u.hurtT ?? -99) < 2) { const at = u.sees; D.out(u, at ? 'saw you' : 'hurt'); if (at) talk.mutter(u, 'What the... Hey! HEY! He is in the house!', 'inhouse', 60); return false; }
    if (W.alert >= 2) { if (u.upT === undefined) u.upT = r.in ? r.secs * (.75 + B.rand() * .5) : 0; if ((u.upT -= dt) <= 0) { if (now() - (D.allOut ?? -999) > 240) { D.allOut = now(); talk.say('WARDEN', 'Everybody out of the house. Now.', 'allout', 60); } if (r.act === 'sleep' && r.in) talk.say(u.name, talk.pick(['I am up. I am up. Where?', 'Boots. Where are my boots.']), 'up' + u.id, 60); D.out(u, 'alarm'); return false; } } else u.upT = undefined;
    if (!r.in) { const P = B.player, far = !P || Math.hypot(P.x - u.x, P.z - u.z) > 45; if (u.arrived && dist(u, r) < 2.4 || now() - r.t > 100 && far) sit(u, r); return false; }
    u.x = r.x; u.z = r.z; o.moveX = o.moveZ = 0; o.aim = 0; o.fire = false; o.crouch = 0; o.lamp = u.lamp = 0; o.scan = u.scan = 0; if (W.alert >= 2) { rise(u); return true; } u.yaw = o.yaw = r.yaw; o.prone = 0;
    if (r.act === 'eat' || r.act === 'coffee') { r.wait -= dt; if (r.wait < -3) r.wait = 5 + B.rand() * 8; o.act = r.wait < 0 ? 'smoke' : r.act === 'eat' ? 'eat' : null; } else o.act = r.act; if (u.lookT > 0 && u.lookAt && r.act !== 'sleep') { o.act = null; o.scan = u.scan = Math.max(-1, Math.min(1, wrap(Math.atan2(-(u.lookAt.x - u.x), -(u.lookAt.z - u.z)) - u.yaw))); } return true;
  };
  // Four minutes in which the posts are empty. Those who come in take the chairs of those who go out. n: how many went home for good.
  D.swap = came => { const inn = D.resting().filter(u => u.rest.in), L = came.filter(q => q.u.alive && soldier(q.u)); let n = 0; for (const q of L) { const v = inn.shift(); if (!v) { q.u.route = q.was.route; q.u.post = q.was.post; q.u.job = null; continue; } const chair = D.spots.find(p => p.id === v.rest.id); D.out(v, 'shift'); v.route = q.was.route; v.post = q.was.post; q.u.route = null; q.u.post = null; D.in(q.u, chair); n++; } return n; };
  // One voice now and then, through the glass: only when somebody is near enough to hear it.
  D.update = dt => { if (!D.on) return; for (const u of units) if (u.rest && (!u.alive || u.out_ || u.tied || u.held || u.asleep || u.surrendered || u.job?.ordered)) D.out(u, 'hands'); if ((sayT -= dt) > 0) return; sayT = 14 + B.rand() * 22; const P = B.player; if (!P || W.alert) return; const u = D.resting().find(u => u.rest.in && LINES[u.rest.act]?.length && Math.hypot(u.x - P.x, u.z - P.z) < 16); if (u) talk.mutter(u, talk.pick(LINES[u.rest.act]), 'rest' + u.id, 15); };
  // Who sits where, and whose round he walks by now (the shift may have changed it).
  D.save = u => { if (!D.on || !soldier(u)) return undefined; const h = u.rest?.home || u; return { id: u.rest?.id, r: B.site.routes.find(q => q.pts === h.route)?.id, p: h.post && !h.route ? { x: h.post.x, z: h.post.z, yaw: h.post.yaw } : undefined }; };
  D.load = (u, s) => { if (!D.on || !s || !soldier(u)) return; if (u.rest) D.out(u, 'load'); const R = B.site.routes.find(q => q.id === s.r); if (R) { u.route = R.pts; u.post = null; } else if (s.p) { u.route = null; u.post = s.p; } const p = s.id && D.spots.find(q => q.id === s.id); if (p) { alone(u); sit(u, p); } };
  return D;
}
