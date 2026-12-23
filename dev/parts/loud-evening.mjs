// One loud evening for each of the four cards, with the real buildings of the farm: does the mast come down with what lies in the van, do you get to the drive, what falls, what burns, what does it cost, what does the evening say afterwards?
// Called by dev/arsenal-test.mjs --evening. Nobody hurts you here (state.god): it is about the things, not about your aim.
export default async ({ ctx, M, P, X, PRESETS, only, ok, say, equip, go, stand, face, sights, hold, pull, key, give, finish, input, heal, loudest, ears }) => {
  const H = ctx.terrain.height, hyp = Math.hypot, near = (a, d, ang = 0) => ({ x: a.x + Math.sin(ang) * d, z: a.z + Math.cos(ang) * d }), O = ctx.site.objectives, C = ctx.site.plan, U = () => ctx.brain.units.filter(u => u.K.person), L = () => M.field.loud;
  const open = (a, h, d0, d1) => { for (let d = d0; d <= d1; d += 8) for (let i = 0; i < 24; i++) { const p = near(a, d, i / 24 * 6.283), y = H(p.x, p.z) + 1.5, dx = a.x - p.x, dy = h - y, dz = a.z - p.z, l = hyp(dx, dy, dz), t = ctx.terrain.ray?.(p.x, y, p.z, dx / l, dy / l, dz / l, l - 2) ?? -1, w = X.ray(p.x, y, p.z, dx / l, dy / l, dz / l, l - 1.2); if (t < 0 && !w) return p; } return near(a, d0); };
  const take = id => { const v = M.van, z = v.K.box.z1 + .7; stand(v.pos.x + Math.sin(v.yaw) * z, v.pos.z + Math.cos(v.yaw) * z); go(.3); const o = M.field.offers()?.find(q => q.id === 'take:' + id); ok(!!o, `the van holds: ${id}`, M.field.offers()?.map(q => q.id)); o?.run(); go(1.5); return !!o; };
  let cpu = 0, worst = 0, steps = 0; const run = (s, until) => { for (let t = 0; t < s; t += 1 / 60) { const c0 = process.cpuUsage(); go(1 / 60, null, 1 / 60); const c = process.cpuUsage(c0), ms = (c.user + c.system) / 1000; cpu += ms; steps++; if (ms > worst) worst = ms; if (until?.()) return true; } return !until; };
  const mast = () => !M.layers.mast.on, at = O.relay, aim = (x, y, z) => face(x, y, z);
  const shot = (id, p, x, y, z, wait = 3) => { stand(p.x, p.z); hold(id); aim(x, y, z); input.press('aim'); go(.8); sights(x, y, z); pull(); input.release('aim'); run(wait, mast); };
  const T = ctx.site.farm.things, wall = id => { const t = T[id]; return 1 - t.parts.filter(p => !p.gone).length / t.whole; };
  const PLAN = {
    // taped to the legs, a door taken off its hinges, a wall let down by hand
    crew() {
      const leg = T.mast.parts.filter(p => p.tags?.has('leg')).map(p => ({ p, q: p.body ? { x: 0, y: 0, z: 0 } : null })); void leg; give('cutter', 6); give('satchel', 3);
      for (let i = 0; i < 4 && !mast(); i++) { const a = i * 1.57 + .4, p = near(at, 1.5, a); stand(p.x, p.z); aim(at.x, H(at.x, at.z) + 1.3, at.z); key('cutter'); finish(); } say('', `${L().set.length} taped to the mast`); let p = near(at, 24, 2.2); stand(p.x, p.z); face(p.x + 30, 900, p.z); go(.3); key('cutter'); run(6, mast); if (!mast()) { p = near(at, 1.6, 1); stand(p.x, p.z); aim(at.x, H(at.x, at.z) + .2, at.z); key('satchel'); finish(); p = near(at, 26, 2.2); stand(p.x, p.z); face(p.x, 900, p.z + 30); go(.3); key('satchel'); run(7, mast); say('', 'and a satchel at its foot'); }
      const g = T.genshed.home; p = near(g, 4.6, .3); stand(p.x, p.z); aim(g.x, H(g.x, g.z) + .4, g.z); key('satchel'); finish(); const q = near(g, 30, .3); stand(q.x, q.z); face(q.x, 900, q.z + 9); go(.3); key('satchel'); run(12); say('', `generator shed ${(wall('genshed') * 100).toFixed(0)}% gone`);
      take('sledge'); const c = T.coop.home; hold('sledge'); for (let i = 0; i < 6; i++) { const k = near(c, 3.0, .7 + i * .1); stand(k.x, k.z); aim(c.x, H(c.x, c.z) + 1.3, c.z); pull(.1); run(1.4); } say('', `chicken house ${(wall('coop') * 100).toFixed(0)}% gone after six blows`);
    },
    // rockets from the wood, then the belt gun
    metal() {
      take('pipe'); const y = H(at.x, at.z); let n = 0; const p = open(at, y + 6, 90, 150); while (!mast() && n < 5) { n++; shot('pipe', p, at.x, y + 2.2 + n, at.z, 3.5); } say('', `mast ${mast() ? 'down' : 'stands'} after ${n} rockets from ${hyp(p.x - at.x, p.z - at.z).toFixed(0)} m`);
      take('belt'); const h = T.house.home, q = open(h, H(h.x, h.z) + 2, 50, 90); stand(q.x, q.z); hold('belt'); aim(h.x, H(h.x, h.z) + 2, h.z); input.press('aim'); go(1); input.locked = true; const a0 = P.ammo.belt; input.press('fire'); run(5); input.release('fire'); input.release('aim'); say('', `${a0 - P.ammo.belt} rounds into the farmhouse: ${(wall('house') * 100).toFixed(1)}% gone`);
      const o = open(h, H(h.x, h.z) + 2, 30, 60); hold('oneshot'); shot('oneshot', o, h.x, H(h.x, h.z) + 2, h.z, 9); say('', `and the throw-away: ${(wall('house') * 100).toFixed(1)}% gone`);
    },
    // from the hill, by the map; then fire
    thunder() {
      take('mortar'); give('mortar', 8); const p = near(at, 330, 2.6); M.map.marks.push({ x: at.x, z: at.z, text: 'Mast', kind: 'cross' }); stand(p.x, p.z); aim(p.x + 9, H(p.x, p.z) + 1, p.z); key('mortar'); finish(); ok(L().tubes.length === 1, 'the tube stands'); let n = 0; while (!mast() && n < 8 && L().tubes[0]?.n > 0) { n++; key('mortar'); finish(); run(20, mast); } say('', `mast ${mast() ? 'down' : 'stands'} after ${n} bombs from 330 m`);
      if (!mast()) { take('pipe'); const y = H(at.x, at.z), q = open(at, y + 6, 90, 150); for (n = 0; !mast() && n < 5; n++) shot('pipe', q, at.x, y + 3 + n, at.z, 3.5); say('', `then ${n} rockets: ${mast() ? 'down' : 'stands'}`); }
      take('burner'); const b = T.coop.home, q = near(b, 8, .7); stand(q.x, q.z); hold('burner'); aim(b.x, H(b.x, b.z) + 1.4, b.z); input.locked = true; input.press('fire'); run(5); input.release('fire'); const f = () => T.coop.parts.filter(k => k.fire > 0).length, f0 = f(); stand(q.x + 20, q.z + 20); run(45); say('', `chicken house: ${f0} parts burn at once, ${f()} after 45 s, ${(wall('coop') * 100).toFixed(0)}% gone`);
    },
    // a car with nobody in it, a wasp, a rocket for the rest
    braces() {
      const v = ctx.vehicles.list.find(k => k !== M.van && !k.dead && /pickup|suv/i.test(k.K.type || k.type)) || M.van, G = ctx.site.gate, g = near(G, 1, 0), R0 = ctx.terrain.roads[0].map(q => Array.isArray(q) ? { x: q[0], z: q.at(-1) } : q), e0 = R0.reduce((b, q, i) => hyp(q.x - G.x, q.z - G.z) < hyp(R0[b].x - G.x, R0[b].z - G.z) ? i : b, 0), k0 = Math.max(1, e0 - 12), s0 = R0[k0], s1 = R0[k0 + 1]; v.place(s0.x, s0.z, Math.atan2(s0.x - s1.x, s0.z - s1.z)); go(1); void g; stand(v.pos.x + 1.5, v.pos.z + 1.5); aim(v.pos.x, v.pos.y + 1, v.pos.z); go(.2); key('sender'); finish(); aim(v.pos.x, v.pos.y + .9, v.pos.z); key('satchel'); finish(); say('', `box ${L().pedal ? 'fitted' : 'NOT fitted'}, charge ${L().set.some(s => s.v === v) ? 'on the car' : 'NOT on the car'}`); stand(v.pos.x + 25, v.pos.z - 16); key('sender'); run(16, () => hyp(v.pos.x - C.x, v.pos.z - C.z) < 30); const gone = hyp(v.pos.x - C.x, v.pos.z - C.z); key('sender'); run(2); say('', `it stops ${gone.toFixed(0)} m from the middle of the yard, car ${v.dead ? 'done' : 'runs'}`);
      const p = near(at, 90, 2.6); stand(p.x, p.z); aim(at.x, H(at.x, at.z) + 6, at.z); key('fpv'); finish(); go(.4); const w = L().wasp; if (w) { input.press('fwd'); const dish = T.mast.parts.filter(q => q.tags?.has('vital') && !q.gone).map(q => X.world?.(q) || X.things?.wpos?.(q) || null).find(Boolean), up = dish ? dish.y : H(at.x, at.z) + 14; run(14, () => { if (!M.wasp || w.dead) return true; const y = up; w.yaw = Math.atan2(-(at.x - w.p.x), -(at.z - w.p.z)); w.pitch = Math.atan2(y - w.p.y, hyp(at.x - w.p.x, at.z - w.p.z)); return false; }); input.release('fwd'); run(2.5, () => mast() && !M.wasp); } say('', `wasp: mast ${mast() ? 'down' : 'stands'}`);
      if (!mast()) { take('pipe'); const y = H(at.x, at.z), q = open(at, y + 6, 90, 150); let n = 0; for (; !mast() && n < 5; n++) shot('pipe', q, at.x, y + 2.5 + n, at.z, 3.5); say('', `then ${n} rockets: ${mast() ? 'down' : 'stands'}`); }
      take('chainsaw'); hold('chainsaw'); const post = T.shed.parts.find(q => q.tags?.has('post') || q.shape === 'beam' && q.size[1] > 1.8); void post;
    },
  };
  for (const card of only.length ? only : Object.keys(PLAN)) {
    const c = PRESETS[card], load = { guns: { long: c.main, side: c.side, ...(c.back && { long2: c.back }) }, kit: c.kit.slice(), wear: c.wear, truck: c.truck.slice() }; console.log('---- ' + c.name); equip(load, true); ears(); ctx.state.god = true; cpu = worst = steps = 0; const n0 = U().filter(u => u.alive && !u.out_).length, t0 = performance.now();
    ok(M.phase === 'play', `${card}: you stand by the van`); ok(L().freight.length === c.truck.length, `${card}: the back is loaded`, L().freight.map(q => q.id || q)); M.van.place(C.x + 70, C.z + 60, .6); go(1);
    try { PLAN[card](); } catch (e) { ok(false, card + ' broke', e.stack.split('\n').slice(0, 5).join('\n')); } ok(mast(), `${card}: the mast is down`);
    // the drive, as anybody would
    const s = O.server.use; stand(s.x, s.z); go(.4); if (O.server.alive && !M.drive) { M.drive = true; M.layers.cut('server', 'you', true); say('', 'the drive is still whole: pulled'); } else say('', 'the drive went with the box');
    const d = loudest(); const lost = M.reply.sum(); stand(C.x + 420, C.z - 40); go(6); ok(M.phase === 'end', `${card}: the evening ends well`, M.phase); console.log('     ' + lost.join('. ')); ok(lost.length > 0, `${card}: and it is told what is gone`); const n1 = U().filter(u => u.alive && !u.out_).length;
    say(card, `${steps} steps, ${(cpu / Math.max(1, steps)).toFixed(1)} ms each, worst ${worst.toFixed(0)}; heard ${d} m; men ${n0} to ${n1}; ${((performance.now() - t0) / 1000).toFixed(0)} s here`); ctx.state.god = false; heal();
  }
};
