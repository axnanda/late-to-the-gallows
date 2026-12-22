// Going home. At midnight some of them have had enough: they walk to a car, start it and drive out by the west road, and are gone for the night. What you did to that car, to its key,
// to the gate or to the road decides whether they get anywhere. Time that is skipped does the same thing in one stroke.
//   H.leave([units]) -> how many found a seat (the others go into the house)     H.trips   H.update(dt)   H.skip(secs)   H.save()  H.load(d)
const D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), PACE = 1.4, DRIVE = 11, AWAY = { x: -940, z: 330 };
export function createHomeward(ctx, M, o) {
  const P = ctx.player, ev = ctx.events, B = () => ctx.brain, H = { trips: [], gone: [] }, say = (u, text) => ev.emit('radio', { who: u.name, text, voice: true });
  const fit = v => v.root.visible && !v.dead && v.health > 0 && !v.driver && !v.route && v !== P.vehicle && !H.trips.some(t => t.v === v), runs = v => { const c = v.damage?.comp; return !v.keyOut && (!c || c.engine > .05 && c.battery > .12 && (v.damage.fuel ?? 1) > 0); };
  // Out of the yard, through the gate, along the west road to its end.
  function way(v) { const r = o.road(1), G = ctx.site.gate, F = ctx.site.plan; let k = 0; r.forEach((q, i) => { if (D(q, G) < D(r[k], G)) k = i; }); const out = D(r[0], G) < D(r[r.length - 1], G) ? r.slice(k) : r.slice(0, k + 1).reverse(), l = D(F, G) || 1, n = { x: (F.x - G.x) / l, z: (F.z - G.z) / l }; void v; return [{ x: G.x + n.x * 9, z: G.z + n.z * 9 }, { x: G.x, z: G.z }, ...out.filter(q => D(q, F) > D(G, F) + 4)]; }
  const lane = p => p.reduce((s, q, i) => i ? s + D(q, p[i - 1]) : 0, 0);
  const strip = u => { u.gone = true; u.route = null; u.trail = false; if (u.pair) { if (u.pair.pair === u) { u.pair.pair = null; u.pair.trail = false; } u.pair = null; } u.job = null; };
  H.leave = list => {
    const cars = o.cars().filter(fit).sort((a, b) => D(a.pos, ctx.site.plan) - D(b.pos, ctx.site.plan)); let n = 0; if (M.layers?.road || (B().alert || 0) >= 2) return 0;
    for (const v of cars) { const men = list.splice(0, 4); if (!men.length) break; n += men.length; const T = { v, men, st: 'walk', t: 0, far: Math.max(...men.map(u => D(u, v.pos))) }; for (const [i, u] of men.entries()) { strip(u); const s = Math.sin(v.yaw), c = Math.cos(v.yaw), a = i % 2 ? 1.7 : -1.7, b = i > 1 ? .9 : -.5; u.post = { x: v.pos.x + a * c + b * s, z: v.pos.z - a * s + b * c, yaw: v.yaw }; u.path = null; } H.trips.push(T); say(men[0], men.length > 1 ? 'That is us done. We are heading home.' : 'That is me done. I am heading home.'); } return n;
  };
  const inside = u => { const L = B().units, i = L.indexOf(u); if (i >= 0) L.splice(i, 1); if (u.person) u.person.root.visible = false; };
  function indoors(T, line) { if (line && T.men[0]) say(T.men[0], line); for (const u of T.men) { if (u.alive) M.crew.retire(u); } T.st = 'over'; }
  function start(T) {
    const v = T.v; T.men = T.men.filter(u => u.alive && !u.asleep && !u.tied); if (!T.men.length) { T.st = 'over'; return; } if (!fit2(v)) return indoors(T, 'My car is gone. My car is gone! Who drove my car?'), B().raise?.(1);
    if (!runs(v)) { ctx.audio?.play?.('engine_fail', { pos: v.pos }); if (v.keyOut) B().raise?.(1); return indoors(T, v.keyOut ? 'My key is not in it. Did one of you take my key?' : 'It does not start. I will sleep here.'); }
    for (const u of T.men) inside(u); ctx.audio?.play?.('car_door', { pos: v.pos }); v.driver = { name: T.men[0].name, mass: 84 }; v.keyOut = false; v.lights?.(true); v.start?.(true); const p = way(v); T.len = lane(p) + D(v.pos, p[0]); T.st = 'drive'; T.t = 0; T.best = 1e9; T.still = 0; const G = ctx.site.gate; if (!G.open && !G.broken) { T.gate = true; ctx.site.openGate?.(true); } v.follow(p, DRIVE, { done: () => { T.st = 'out'; } }); ev.emit('homeward', { car: v, men: T.men.length });
  }
  const fit2 = v => v.root.visible && v !== P.vehicle && !v.driver && !v.dead && v.health > 0;
  function out(T) { const v = T.v; v.stop?.(); v.driver = null; v.lights?.(false); v.stopEngine?.(); v.place(AWAY.x, AWAY.z + 9 * H.gone.length, 0); v.root.visible = false; H.gone.push(o.cars().indexOf(v)); T.st = 'over'; }
  // The road ends in front of them, or the car does not go on: they get out, and they are awake now.
  function stranded(T, line) { const v = T.v; v.stop?.(); v.driver = null; T.st = 'over'; T.men.forEach((u, i) => { const s = Math.sin(v.yaw), c = Math.cos(v.yaw), a = i % 2 ? 2.1 : -2.1; u.gone = false; u.x = v.pos.x + a * c + (i > 1 ? 1 : 0) * s; u.z = v.pos.z - a * s + (i > 1 ? 1 : 0) * c; u.y = u.y0 = undefined; u.y = ctx.terrain.height(u.x, u.z); u.path = null; u.job = null; u.moved = true; u.post = { x: u.x, z: u.z, yaw: v.yaw }; if (!B().units.includes(u)) B().units.push(u); if (u.person) { u.person.root.visible = true; u.person.unit = u; } }); if (v.dead || v.health <= 0) { for (const u of T.men) B().hit?.(u, { damage: 60, part: 'body' }); } if (T.men[0]?.alive) say(T.men[0], line); B().raise?.(1, { x: v.pos.x, z: v.pos.z }); }
  H.update = dt => {
    for (let i = H.trips.length - 1; i >= 0; i--) {
      const T = H.trips[i], v = T.v; T.t += dt; if (T.st === 'over') { H.trips.splice(i, 1); continue; }
      if (T.st === 'walk') { if ((B().alert || 0) >= 2) { for (const u of T.men) if (u.alive) { u.gone = false; u.job = null; } T.st = 'over'; continue; } const there = T.men.every(u => !u.alive || u.asleep || D(u, v.pos) < 3.6); if (there || T.t > 40 + T.far / .8) start(T); continue; }
      if (T.st === 'out') { out(T); continue; } if (v.dead || v.health <= 0) { stranded(T, 'We are hit! The car is finished!'); continue; } if (M.west?.stops?.(v)) { stranded(T, 'The road is gone. There is no road here any more.'); continue; }
      if (T.gate && D(v.pos, ctx.site.gate) > 26 && D(v.pos, ctx.site.plan) > D(ctx.site.gate, ctx.site.plan) + 12) { T.gate = false; if (!ctx.site.gate.broken) ctx.site.openGate?.(false); }
      const d = D(v.pos, ctx.site.gate), far = D(v.pos, P.pos); if (Math.abs(v.speed) > 1) T.still = 0; else if ((T.still += dt) > 14) { if (far > 90) out(T); else stranded(T, 'We are stuck. Come and pull us out, somebody.'); continue; } if (d > 420 && far > 260) out(T);
    }
  };
  H.skip = secs => { for (const T of H.trips) { if (T.st === 'over') continue; T.t += secs; if (T.st === 'walk' && T.t > T.far / PACE + 8) { start(T); if (T.st !== 'drive') continue; T.t = 0; } else if (T.st === 'drive' && T.t > T.len / DRIVE * .6) { if (M.layers?.road) { stranded(T, 'The road is gone. There is no road here any more.'); continue; } if (T.gate) { T.gate = false; if (!ctx.site.gate.broken) ctx.site.openGate?.(false); } out(T); } } };
  H.reset = () => { H.trips.length = 0; H.gone.length = 0; };
  H.save = () => ({ gone: [...H.gone, ...H.trips.filter(t => t.st === 'drive').map(t => o.cars().indexOf(t.v))] }); H.load = d => { H.reset(); for (const i of d?.gone || []) { const v = o.cars()[i]; if (v) out({ v }); } };
  return H;
}
