// The woods: wind by what it blows through, water, rain by what is over your head, and animals that know more than you do.
// Birds only sing where nobody has just walked. A silence has a direction, and that is information.
import { TAU, clamp, rnd, hyp, lin } from './mix.js';

// how likely one lives in a square of 34 m, how close you may come (walking, running, crawling), how far its alarm carries, when it is about
const LIFE = {
  jay: { p: .15, r: [18, 30, 6], call: 'jay', act: 'scold', hear: 60, long: 7, y: 7, night: 0 }, squirrel: { p: .2, r: [12, 20, 4], call: 'squirrel_rattle', act: 'scold', hear: 45, long: 9, y: 6, night: 0, more: 'squirrel_chuck' }, chickadee: { p: .17, r: [9, 16, 3], call: 'chickadee_alarm', act: 'scold', hear: 30, long: 5, y: 3, night: 0 },
  chipmunk: { p: .1, r: [7, 12, 3], call: 'chipmunk', act: 'flush', hear: 30, long: 0, y: .3, night: 0, then: 'scurry' }, grouse: { p: .035, r: [7, 11, 2.5], call: 'grouse', act: 'flush', hear: 90, long: 0, y: .3, night: 1 }, deer: { p: .03, r: [38, 70, 14], call: 'deer_snort', act: 'flush', hear: 120, long: 0, y: 1, night: 1, then: 'deer_run' }, crow: { p: .022, r: [45, 70, 20], call: 'crow', act: 'flush', hear: 300, long: 5, y: 17, night: 0 },
};
const KINDS = Object.keys(LIFE), SRC = { brook: 'brook_s', brook_big: 'brook_l', dam: 'dam', generator: 'generator', hum: 'hum', fan: 'fan', fire: 'fire_m', buzz: 'buzz', pump: 'pump', rain: 'rain_roof', radio: 'static' };

export function createWorld(M) {
  const { ctx, L, mix } = M, beds = {}, W = M.weather, sources = new Map(); let gustK = 0, leafK = 0, open = 0, hem = 0, slowT = 0;
  const bed = (n, g, cut) => { (beds[n] ||= M.loop(n, { gain: 0, tc: .35, wet: 0 })).set({ gain: g, cut }); }, hour = () => ctx.clock?.hour ?? ctx.gfx?.hour ?? 16.4, night = () => { const h = hour(); return h > 18.3 || h < 6.2 ? 1 : h > 17.6 ? (h - 17.6) / .7 : h < 7 ? (7 - h) / .8 : 0; };
  const hash = (x, z, s) => { let h = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263) + Math.imul(s, 982451653) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };

  function readWeather() { const g = ctx.weather?.now || ctx.gfx?.weather || {}, F = ctx.matter?.fields?.W || {}; for (const k of ['cloud', 'rain', 'fog', 'wet', 'frost', 'snow']) { const v = M.said[k] ?? g[k] ?? (k === 'rain' ? F.rain : undefined); if (typeof v === 'number') W[k] += (v - W[k]) * .3; } W.temp = M.said.temp ?? g.temp ?? ctx.clock?.temp ?? (6 - night() * 6 - W.frost * 4); }

  // ---- wind: one number for the whole game, ctx.state.wind.strength. A gust is heard in the crowns first and in the leaves at your feet a second and a half later.
  function wind(dt) {
    const s = ctx.state?.wind, calm = clamp(((typeof s === 'number' ? s : s?.strength) ?? L.wind ?? .5) / .8 - .375), gust = s?.gust, base = gust === undefined ? calm : clamp(calm * .55 + gust * .65), ahead = Math.max(base, (s?.coming || 0) * .72); gustK += (ahead - gustK) * Math.min(1, dt * (ahead > gustK ? 2.4 : .8)); leafK += (base - leafK) * Math.min(1, dt * (gust === undefined ? .75 : 2));
    const T = ctx.terrain, p = L.pos, ta = Math.min(1, dt * .8); if ((slowT -= dt) < 0) { slowT = .4; const o = T?.open?.(p.x, p.z) ?? .2, b = String(L.biome || ''); wind.o = o; wind.h = /hemlock|gully|spruce|fir|conifer|pine/i.test(b) ? 1 : ctx.forest?.canopy ? 0 : .25; readWeather(); } open += ((wind.o || 0) - open) * ta; hem += ((wind.h || 0) - hem) * ta;
    const in1 = 1 - (L.closed || 0) * .74, cut = L.closed ? 20000 * Math.pow(.045, L.closed) : undefined, w = gustK, wood = 1 - open, rainy = 1 - W.rain * .4, quietish = 1 - (M.focus || 0) * .4, k = in1 * rainy * quietish;
    bed('wind_open', open * (.22 + w * .95) * k, cut); bed('wind_hard', wood * (1 - hem) * (.16 + w * .95) * k, cut); bed('wind_hem', wood * hem * (.24 + w * 1) * k, cut); bed('wind_gust', Math.pow(clamp((w - .5) / .5), 1.4) * .95 * k * (1 - hem * .3), cut); bed('leaves', (wood * .75 + .15) * (.06 + leafK * leafK * 1.35) * in1 * (1 - W.wet * .75) * (1 - W.frost * .4) * quietish, cut); bed('quiet', (1 - w * .7) * in1 * .9);
    // rain is what it falls on
    const r = clamp(W.rain), hood = !L.closed && /shell|cold/.test(M.you.fit.top) || M.you.fit.head === 'helmet' ? 1 : 0, roof = L.closed; if (r > .01 || beds.rain_open) { const g = Math.pow(r, .6); bed('rain_leaves', g * wood * (1 - roof) * .95); bed('rain_open', g * (.35 + open * .65) * (1 - roof) * (1 - hood * .3)); bed('rain_roof', g * roof * 1.15); bed('rain_hood', g * hood * (1 - roof) * .75); }
    M.gust = w;
  }

  // ---- water: every brook point and every source has a place
  const spot = { x: 0, y: 0, z: 0 }; let brook = null, brookT = 0, brookG = 0, near2 = null;
  function water(dt) {
    if ((brookT -= dt) < 0) { brookT = .35; const c = ctx.terrain?.creek || ctx.terrain?.brook || ctx.water?.line; let b = 1e9; if (Array.isArray(c)) { for (const q of c) { const x = q.x ?? q[0], z = q.z ?? q[1], d = (x - L.pos.x) ** 2 + (z - L.pos.z) ** 2; if (d < b) { b = d; spot.x = x; spot.z = z; } } } else if (ctx.water?.noise) { b = nearest(); }
      brookG = b < 1e9 ? 1 : 0; if (ctx.water?.noise) { const n = ctx.water.noise(L.pos.x, L.pos.z); if (n > 0 && b >= 1e9) { spot.x = L.pos.x; spot.z = L.pos.z; brookG = n; } } spot.y = ctx.terrain?.height?.(spot.x, spot.z) ?? L.pos.y - 1; }
    if (brookG > 0) { const surge = ctx.water?.state?.surge || 0; brook ||= M.loop('brook_s', { pos: { ...spot }, gain: 0, tc: .3 }); brook.set({ pos: { ...spot }, gain: brookG * (1 + surge) }); if (surge > .2 || near2) (near2 ||= M.loop('brook_l', { pos: { ...spot }, gain: 0, tc: .4 })).set({ pos: { ...spot }, gain: surge }); } else brook?.set({ gain: 0 });
    for (const s of sources.values()) s.h.set({ pos: s.pos, gain: s.gain });
  }
  // no line given: feel for the nearest wet place around you, a few directions at a time
  let na = 0; const best = { d: 1e9, x: 0, z: 0 }; function nearest() { const f = ctx.water.flow, dp = ctx.water.depth; if (!dp) return 1e9; best.d = best.d < 1e9 ? (best.x - L.pos.x) ** 2 + (best.z - L.pos.z) ** 2 : 1e9; const o = { x: 0, z: 0 }; for (let i = 0; i < 6; i++) { na = (na + 1) % 24; const a = na / 24 * TAU; for (const r of [2, 5, 9, 15, 24, 38]) { const x = L.pos.x + Math.cos(a) * r, z = L.pos.z + Math.sin(a) * r; if (r * r >= best.d) break; if (dp(x, z) > .04) { const v = f ? f(x, z, o) || o : null; if (!v || hyp(v.x || 0, v.z || 0) > .12) { best.d = r * r; best.x = x; best.z = z; } break; } } } spot.x = best.x; spot.z = best.z; return best.d > 90 * 90 ? 1e9 : best.d; }
  function source(id, kind, pos, o = {}) { const n = SRC[kind] || (M.bank.has(kind) ? kind : 'hum'); let s = sources.get(id); if (s && s.n !== n) { s.h.stop(.5); s = null; } const db = o.r ? mix.kind(n).db + 20 * Math.log10(Math.max(1, o.r) / mix.kind(n).near) * .8 : undefined; if (!s) sources.set(id, s = { n, pos: { ...pos }, gain: o.gain ?? 1, h: M.loop(n, { pos: { ...pos }, gain: o.gain ?? 1, db: db === undefined ? undefined : Math.min(db, mix.kind(n).db + 9), tc: .25 }) }); else { s.pos = { ...pos }; s.gain = o.gain ?? s.gain; } return { set(v = {}) { if (typeof v === 'number') s.gain = v; else { if (v.pos) s.pos = { ...v.pos }; if (v.gain !== undefined) s.gain = v.gain; if (v.pitch) s.h.set({ pitch: v.pitch }); } }, stop(sec) { s.h.stop(sec ?? .8); sources.delete(id); } }; }

  // ---- where somebody has moved in the last twenty seconds. Nothing sings there.
  const trail = []; const last = new Map(); let moverT = 0;
  function moved(id, x, z, sp) { let q = last.get(id); if (!q) last.set(id, q = { x, z, t: -9 }); if (sp < .4 && M.clock - q.t < 9e9 && hyp(x - q.x, z - q.z) < 2.5) return; if (hyp(x - q.x, z - q.z) < 5 && M.clock - q.t < 4) return; q.x = x; q.z = z; q.t = M.clock; trail.push({ x, z, t: M.clock, me: id === 'you' }); if (trail.length > 90) trail.shift(); }
  const troubled = (x, z, r = 45, mine = 22) => { for (const q of trail) if (M.clock - q.t < 20 && hyp(q.x - x, q.z - z) < (q.me ? mine : r)) return true; return false; };
  let hush = 0;                                                                                                                     // after a shot the whole hill holds its breath

  // ---- alarm: who sits near this, and does it mind
  const calls = [], rest = new Map(); let runT = 0, alarmT = 0;
  function at(kind, cx, cz) { return { x: (cx + .15 + hash(cx, cz, 3) * .7) * 34, z: (cz + .15 + hash(cx, cz, 5) * .7) * 34 }; }
  function wild(o = {}) {
    const p = o.pos; if (!p || api.auto === false) return; const loud = o.loud ?? 1; if (o.kind === 'shot') { hush = Math.max(hush, clamp(loud)); if (loud < .5) return; } const nt = night(), G = 34, reach = o.kind === 'shot' ? 110 : o.kind === 'fall' ? 25 + 50 * loud : o.kind === 'drone' ? 34 : 72, sp = o.speed ?? (o.kind === 'run' ? 5 : 1.6), prone = o.stance === 'prone' || sp < .7; let n = 0;
    for (let cx = Math.floor((p.x - reach) / G); cx <= (p.x + reach) / G; cx++) for (let cz = Math.floor((p.z - reach) / G); cz <= (p.z + reach) / G; cz++) {
      let r = hash(cx, cz, 11), k = null; for (const q of KINDS) { r -= LIFE[q].p; if (r < 0) { k = q; break; } } if (!k) continue; const B = LIFE[k]; if (nt > .5 && !B.night) continue; const key = cx * 4096 + cz, t0 = rest.get(key); if (t0 !== undefined && M.clock < t0) continue; const a = at(k, cx, cz), d = hyp(a.x - p.x, a.z - p.z), lim = o.kind === 'shot' ? (B.act === 'flush' ? 60 : 0) : o.kind === 'fall' ? 15 + 20 * loud : o.kind === 'drone' ? 14 : B.r[prone ? 2 : sp > 3 ? 1 : 0] * (o.kind === 'dog' ? 1.5 : 1); if (d > lim) continue;
      if (ctx.terrain?.open?.(a.x, a.z) > .6 && k !== 'crow') continue; rest.set(key, M.clock + (B.act === 'flush' ? 420 : 95)); if (rest.size > 300) rest.clear(); a.y = (ctx.terrain?.height?.(a.x, a.z) ?? L.pos.y) + B.y; animal(k, B.act, a, o.by); if (++n > (o.kind === 'shot' ? 2 : 1)) return;
    }
  }
  function animal(k, act, pos, by) {
    const B = LIFE[k]; if (!B) { M.play(k, { pos }); return; } const y = pos.y ?? (ctx.terrain?.height?.(pos.x, pos.z) ?? L.pos.y) + B.y, p = { x: pos.x, y, z: pos.z }; if (act === 'back') { M.play(k === 'jay' ? 'jay_bell' : k === 'squirrel' ? 'squirrel_chuck' : k === 'chipmunk' ? 'scurry' : k === 'grouse' || k === 'deer' ? 'leaf_fall' : k, { pos: p, gain: .7 }); }
    else if (act !== 'hush') { M.play(B.call, { pos: p, pri: 6, late: .6 }); if (B.long) calls.push({ n: k === 'squirrel' ? B.more : B.call, pos: p, end: M.clock + B.long * rnd(.7, 1.3), t: M.clock + rnd(.9, 1.7), g: rnd(.8, 1) }); if (B.then) M.play(B.then, { pos: p, delay: .25, late: .6 }); if (act === 'flush' && k === 'jay') M.play('flush_small', { pos: p, delay: .2, late: .5 }); }
    trail.push({ x: p.x, z: p.z, t: M.clock, me: false }); ctx.events?.emit?.('wild', { animal: k, act, pos: p, r: B.hear, by });
  }
  function alarms(dt) {                                                                                                                // you, and then everybody else, a few times a second
    for (let i = calls.length; i--;) { const c = calls[i]; if (M.clock > c.end) calls.splice(i, 1); else if (M.clock > c.t) { c.t = M.clock + rnd(.8, 2); M.play(c.n, { pos: c.pos, gain: c.g, vary: .05 }); } }
    if ((moverT -= dt) > 0) return; moverT = .25; const P = ctx.player, sp = P?.vehicle ? Math.abs(P.vehicle.speed || 0) : P?.speed ?? 0, p = L.pos; if (L.alive && !L.quiet) { moved('you', p.x, p.z, sp); runT = sp > 1 ? runT + .25 : Math.max(0, runT - .5); if (runT > 1.5 && !P?.vehicle) wild({ kind: sp > 3.4 ? 'run' : 'move', pos: p, by: 'you', speed: sp, stance: P?.prone ? 'prone' : '' }); }
    const us = ctx.brain?.units; if (us) for (let i = 0; i < us.length; i++) { const u = us[i]; if (u.alive === false) continue; const d = hyp(u.x - p.x, u.z - p.z); if (d > 160) continue; const q = last.get(u.id ?? u), v = q ? hyp(u.x - q.x, u.z - q.z) > .5 ? 1.4 : 0 : 0; if (u.kind === 'uav') continue; moved(u.id ?? u, u.x, u.z, v || 1); if ((M.clock * 4 | 0) % 6 === i % 6 && v) wild({ kind: u.kind === 'hunter' ? 'drone' : 'move', pos: u, by: u, speed: u.speed ?? 1.4 }); }
  }

  // ---- small talk of the woods, by hour and weather
  let birdT = 3, leafT = 2, trunkT = 6, dropT = 3, nightT = 40, farT = 60, thunderT = 30;
  const ring = (d0, d1, y0, y1) => { const a = rnd(0, TAU), d = rnd(d0, d1), x = L.pos.x + Math.cos(a) * d, z = L.pos.z + Math.sin(a) * d; return { x, y: (ctx.terrain?.height?.(x, z) ?? L.pos.y) + rnd(y0, y1), z }; };
  function talk(dt) {
    const nt = night(), storm = clamp(W.rain * 1.4 + gustK * .25), wood = 1 - open; hush = Math.max(0, hush - dt / 40); if (L.quiet) return;
    if ((birdT -= dt) < 0) { const dawn = hour() > 6 && hour() < 9 ? .6 : 1; birdT = rnd(5, 17) * dawn * (1 + storm * 3); if (nt < .5 && hush < .3) { const r = Math.random(), n = r < .27 ? 'chickadee' : r < .45 ? 'crow' : r < .57 ? 'nuthatch' : r < .67 ? 'woodpecker' : r < .74 ? 'jay' : r < .8 ? 'jay_bell' : r < .87 ? 'squirrel_chuck' : r < .92 ? 'raven' : r < .96 ? 'pileated' : 'scurry', far = /crow|raven/.test(n), p = far ? ring(110, 480, 14, 30) : n === 'scurry' ? ring(8, 26, 0, .3) : ring(18, 75, 4, 13); if (far || (!troubled(p.x, p.z) && (ctx.terrain?.open?.(p.x, p.z) ?? 0) < .7)) { M.play(n, { pos: p, gain: rnd(.6, 1) * (1 - hush), late: 1 }); if (n === 'crow' && Math.random() < .5) birdT = rnd(1.2, 2.6); } else birdT *= .5; } }
    if ((leafT -= dt) < 0) { leafT = rnd(.6, 5) / (.5 + gustK * 2); if (wood > .4 && W.rain < .4) { const p = ring(2, 14, 0, .2); M.play(Math.random() < .12 ? 'acorn' : 'leaf_fall', { pos: p, gain: rnd(.4, 1), late: .5 }); } }
    if ((trunkT -= dt) < 0) { trunkT = rnd(7, 26) / (.35 + gustK * 1.9); if (wood > .4) { const f = W.temp < -1 && gustK < .5; M.play(f ? 'frost_pop' : Math.random() < .75 ? 'trunk_creak' : 'trunk_knock', { pos: ring(12, 70, 4, 11), gain: rnd(.5, 1), late: 1 }); } }
    if (W.wet > .35 && !L.closed && wood > .4 && (dropT -= dt) < 0) { dropT = rnd(.15, 1.8) / (.3 + W.wet); M.play('drip', { pos: ring(1, 9, 0, .1), gain: rnd(.5, 1.2) }); }
    if ((nightT -= dt) < 0) { nightT = rnd(70, 210); if (nt > .4 && storm < .7) { const r = Math.random(); M.play(r < .55 ? 'owl' : r < .75 ? 'coyotes' : r < .9 ? 'thud_far' : 'raven', { pos: r < .55 ? ring(130, 420, 9, 14) : ring(600, 1500, 5, 20), gain: 1, late: 2 }); } else if (nt < .4 && Math.random() < .22) M.play('geese', { pos: ring(300, 700, 160, 260), gain: 1, late: 2 }); }
    if ((farT -= dt) < 0) { farT = rnd(90, 260); const s = ctx.terrain?.site; if (s && Math.random() < .7) M.play('dog', { pos: { x: (s.x ?? s[0]) - 420, y: L.pos.y, z: (s.z ?? s[1]) + 260 }, late: 2 }); }
    if (W.cloud > .85 && W.rain > .6 && (thunderT -= dt) < 0) { thunderT = rnd(40, 160); M.play('thunder', { gain: rnd(.4, 1), bus: mix.B.air, late: 3 }); }
  }

  // ---- the generator at the farm hums through the woods until somebody stops it
  let gen = null, genOn = true; function plant() { const g = ctx.site?.objectives?.generator || ctx.site?.plan?.objectives?.generator; if (!g) return; const dead = g.dead || g.destroyed || g.alive === false || g.hp <= 0 || (ctx.mission?.layers?.power?.gen ? ctx.mission.layers.power.gen !== 'running' : !genOn || ctx.site?.power === false), q = g.pos || g; gen ||= M.loop('generator', { pos: { x: q.x, y: q.y ?? L.pos.y, z: q.z }, gain: 1, tc: .5 }); if (dead !== plant.dead && plant.dead !== undefined) M.play(dead ? 'gen_stop' : 'gen_start', { pos: q, late: 1 }); plant.dead = dead; gen.set({ gain: dead ? 0 : 1 }); }

  let pt = 0; function update(dt) { wind(dt); water(dt); if ((pt -= dt) < 0) { pt = .3; plant(); } if (api.auto !== false) alarms(dt); talk(dt); }
  const api = { auto: true, wild, animal, source, update, moved, troubled, night, power(on) { genOn = on !== false; }, get gust() { return gustK; }, get hush() { return hush; }, LIFE, reset() { hush = 0; trail.length = 0; last.clear(); rest.clear(); calls.length = 0; plant.dead = undefined; for (const [id, s] of sources) { s.h.stop(.2); sources.delete(id); } } }; return api;
}
