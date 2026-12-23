// Ken Lessard, 71, who boils sap in the sugarhouse and whose name is on the locker in the camp. Two of theirs have tied him to his own chair.
// Cut him loose: he marks what he has seen on your map, and ninety seconds later his old truck comes up the west road with a stone on the pedal and nobody in it.
const D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, NAME = 'Ken Lessard';
export function createLocal(ctx, M, J) {
  const L = { phase: '', x: 0, z: 0, yaw: 0, t: 0, truck: null }, ev = ctx.events, P = ctx.player; let man = null, path = null, said = new Set(), lift = 0, horn = 0, step = 0;
  const say = (id, text) => { if (said.has(id)) return; said.add(id); ev.emit('radio', { who: NAME, text, near: true }); }, ground = (x, z) => Math.max(ctx.site.floor?.(x, z) ?? -1e9, ctx.places?.floor?.(x, z) ?? -1e9, ctx.terrain.height(x, z));
  const road = () => { const R = ctx.terrain.roads?.[1] || [], q = R.map(p => Array.isArray(p) ? { x: p[0], z: p[p.length - 1] } : p), G = ctx.site.gate; return D(q[0], G) < D(q[q.length - 1], G) ? q.reverse() : q; };
  function body() { if (man) return man; try { man = ctx.people.make('you', { head: 'beanie', top: 'flannel', legs: 'canvas', feet: 'pac', hands: 'bare', vest: 'none', pack: 'none' }); man.root.visible = false; ctx.scene.add(man.root); M.shadeOne?.(man.root); } catch (e) { console.warn('local', e); } return man; }
  // The truck stands on the shoulder where the sugar road comes down to the west road.
  function park() { const v = M.spareTruck?.('pickup'), R = road(); if (!v || R.length < 8) return; let k = 0; R.forEach((p, i) => { if (D(p, { x: -404, z: 330 }) < D(R[k], { x: -404, z: 330 })) k = i; }); k = Math.min(k, R.length - 6); const p = R[k], q = R[k + 2], l = D(p, q) || 1, nx = -(q.z - p.z) / l, nz = (q.x - p.x) / l; L.k = k; v.place(p.x + nx * 2.6, p.z + nz * 2.6, Math.atan2(-(q.x - p.x), -(q.z - p.z))); v.root.visible = true; v.lights?.(false); L.truck = v; }
  L.start = j => { L.reset(); L.phase = 'tied'; L.x = j.x; L.z = j.z; L.y = j.y; L.yaw = (j.yaw || 0) + 2.6; park(); const p = body(); if (p) { p.revive?.(); p.root.visible = true; p.pose.sit = 1; p.pose.seat = .45; p.hands?.pose?.('empty', 1); } };
  L.free = () => {
    if (L.phase !== 'tied') return; L.phase = 'up'; L.t = 0; ctx.brain?.machines?.learn?.('ken'); const p = body(); if (p) p.pose.sit = 0; say('free', 'Fifty-one years I have boiled sap in here, and they tie me to my own chair.'); let n = 0; for (const q of J.list) if (!q.done && q.id !== 'local' && n < 2) { q.cx = q.x; q.cz = q.z; q.sure = true; n++; }
    setTimeout(() => L.phase && say('plan', n ? 'I have marked your map. And you want them looking at the gate? Give me a minute and a half.' : 'You want them looking at the gate? Give me a minute and a half.'), 4200); J.finish('local');
  };
  L.offers = () => { if (L.phase !== 'tied' || D(P.pos, L) > 1.9) return null; const near = ctx.brain.units.some(u => u.woods === 'local' && u.alive && !u.asleep && !u.tied); return { id: 'local', name: 'Cut him loose', at: { x: L.x, y: P.pos.y + .8, z: L.z }, hold: 3, rank: 8, pose: 'work', ok: !near, why: 'Not while they are watching him', run: L.free }; };
  // ---- walking home, through the trees
  function walk(dt, to, v) {
    if (!path) { const r = ctx.brain.nav?.path?.({ x: L.x, z: L.z }, to, { size: .35 }); path = r?.length ? r.slice() : [to]; } let q = path[0]; while (q && D(q, L) < .5 && path.length > 1) { path.shift(); q = path[0]; } const d = D(q, L); if (d < .6 && path.length <= 1) { path = null; return true; }
    const yaw = Math.atan2(-(q.x - L.x), -(q.z - L.z)); L.yaw += Math.atan2(Math.sin(yaw - L.yaw), Math.cos(yaw - L.yaw)) * Math.min(1, dt * 5); L.x += (q.x - L.x) / d * v * dt; L.z += (q.z - L.z) / d * v * dt; L.y = undefined; L.v = v; return false;
  }
  L.update = dt => {
    if (!L.phase || L.phase === 'gone') return; const far = D(P.pos, L), p = man; L.v = 0; L.t += dt;
    if (L.phase === 'tied') { if (far < 6 && !ctx.brain.units.some(u => u.woods === 'local' && u.alive && !u.asleep && !u.tied)) say('easy', 'Easy. You are not one of them. One of them would have wiped his boots.'); }
    else if (L.phase === 'up') { if (L.t > 5) { L.phase = 'walk'; path = null; } }
    else if (L.phase === 'walk') { const v = L.truck; if (!v || v.health <= 0) { if (L.t > 40) home(); } else { const there = walk(dt, { x: v.pos.x, z: v.pos.z }, 1.55); if (there || D(L, v.pos) < 2.6 || L.t > 88 && far > 25 || L.t > 200) drive(); } }
    else if (L.phase === 'drive') { const v = L.truck, G = ctx.site.gate; L.x = v.pos.x; L.z = v.pos.z; if (D(v.pos, G) < 95 || v.health <= 0 || v.dead) { const s = Math.sin(v.yaw), c = Math.cos(v.yaw); L.x = v.pos.x - c * 2.4; L.z = v.pos.z + s * 2.4; L.phase = 'off'; L.t = 0; path = null; L.go = { x: L.x - c * 60, z: L.z + s * 60 }; if (P.alive && D(P.pos, L) < 60) say('jump', 'She knows the way.'); } }
    else if (L.phase === 'off') { if (walk(dt, L.go, 2.2) || L.t > 30 && far > 40) home(); }
    if (L.truck && (L.phase === 'drive' || L.phase === 'off' || L.rolling)) roll(dt);
    if (p) { const show = !['drive', 'gone'].includes(L.phase); p.root.visible = show && far < 220; if (p.root.visible) { p.root.position.set(L.x, L.y ?? ground(L.x, L.z), L.z); p.root.rotation.y = L.yaw; const q = p.pose; q.moveX = 0; q.moveZ = -L.v; q.relax = 1; q.sit = L.phase === 'tied' ? 1 : Math.max(0, (q.sit || 0) - dt * 1.4); p.update(dt); } }
  };
  function drive() { best = 1e9; still = 0; const v = L.truck, G = ctx.site.gate, F = ctx.site.plan; L.phase = 'drive'; L.rolling = true; const R = road(), k = R.findIndex((q, i) => i >= (L.k || 0) && D(q, v.pos) > 6), end = R.length - 1; const to = R.slice(Math.max(0, k), end + 1), l = D(F, G) || 1; to.push({ x: G.x + (F.x - G.x) / l * 14, z: G.z + (F.z - G.z) / l * 14 }); v.lights?.(true); v.driver = v.driver || { name: NAME }; v.follow(to, 15, { done: () => hit() }); }
  // Nobody in it, a stone on the pedal, and the horn has stuck.
  // Hung on a stone or a trunk for nine seconds, with nobody near enough to see it: a little further up the road.
  let best = 1e9, still = 0; function unstick(dt) { const v = L.truck, d = D(v.pos, ctx.site.gate); if (d < best - 3) { best = d; still = 0; return; } if ((still += dt) < 9 || d < 30 || D(P.pos, v.pos) < 45) return; still = 0; best = 1e9; const Q = road(); let k = 0; Q.forEach((q, i) => { if (D(q, v.pos) < D(Q[k], v.pos)) k = i; }); const a = Q[Math.min(Q.length - 2, k + 2)], b = Q[Math.min(Q.length - 1, k + 3)]; L.stuck = `${v.pos.x.toFixed(0)}, ${v.pos.z.toFixed(0)}`; v.place(a.x, a.z, Math.atan2(-(b.x - a.x), -(b.z - a.z))); L.k = k; drive(); }
  function roll(dt) { const v = L.truck, G = ctx.site.gate; if (!L.crashed) unstick(dt); if (!L.crashed && (D(v.pos, G) < 8.5 || Math.hypot(v.pos.x - (G.arm?.[2] ?? G.x), v.pos.z - (G.arm?.[3] ?? G.z)) < 6)) hit(); if (horn > 0 && (step -= dt) <= 0) { step = 1.5; horn -= 1.5; ctx.brain.noise?.({ x: v.pos.x, y: v.pos.y + 1, z: v.pos.z, kind: 'lure', loud: 150, r: 150 }); if (horn <= 0) { if (v.input) v.input.horn = 0; v.driver = null; L.rolling = false; } } }
  function hit() {
    if (L.crashed) return; L.crashed = true; const v = L.truck, G = ctx.site.gate; if (D(v.pos, G) > 40) { L.rolling = false; return; } if (!G.open && !G.broken) { G.broken = true; ctx.site.openGate(true); ctx.enemyFx?.sparks?.(G.x, v.pos.y + 1, G.z, 24, 0, .5, 0, 7); } horn = 110; if (v.input) v.input.horn = 1; ctx.audio?.play?.('crash', { pos: v.pos }); ctx.brain.noise?.({ x: G.x, y: v.pos.y + 1, z: G.z, kind: 'impact', loud: 200, r: 200 }); ctx.brain.raise?.(2, { x: G.x, z: G.z });
    ev.emit('radio', { who: 'Two', text: 'Truck in the gate! There is nobody in it. There is NOBODY in it!', voice: true }); J.draw?.({ x: G.x, z: G.z }, 4, 90); M.story?.add?.('local', 'Lessard\'s truck went through the gate without him', G, { big: true });
  }
  function home() { L.phase = 'gone'; if (man) man.root.visible = false; }
  L.reset = () => { L.phase = ''; L.t = 0; L.truck = null; L.crashed = L.rolling = false; horn = 0; path = null; said = new Set(); if (man) { man.root.visible = false; man.pose.sit = 0; } };
  L.save = () => L.phase ? { phase: L.phase, t: L.t, x: L.x, y: L.y, z: L.z, yaw: L.yaw, k: L.k, crashed: L.crashed } : null;
  L.load = d => { if (!d) return; Object.assign(L, d); path = null; if (d.phase === 'drive' || d.phase === 'off') { if (d.crashed) L.phase = 'gone'; else { L.phase = 'walk'; L.t = 88; } } if (L.phase && L.phase !== 'gone') { const p = body(); if (p) { p.root.visible = true; p.pose.sit = L.phase === 'tied' ? 1 : 0; } } };
  return L;
}
