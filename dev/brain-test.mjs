// Proves the squad AI is fair and clever, without graphics: node dev/brain-test.mjs [-v]
import { createBrain } from '../src/brain.js'; import { createSignal, SOUND, bearing, wrap } from '../src/signal.js'; import { createEvents } from '../src/events.js'; import { fakeWorld, rng, height } from '../tools/enemy/fake-world.mjs'; import { whyLine } from '../src/brain/talk.js';
const VERBOSE = process.argv.includes('-v'), only = process.argv.find(a => a.startsWith('--')), DT = 1 / 30, at = (w, a, b) => ({ x: w.plan.x + a * .72 - b * .694, z: w.plan.z - a * .694 - b * .72 });
let bad = 0; const check = (ok, name, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? '   [' + info + ']' : ''}`); if (!ok) bad++; };

// One simulated mission. opts.player(t, P, sim) moves the player.
function sim(o = {}) {
  const w = fakeWorld(o.seed || 1), ev = createEvents(), brain = createBrain(w, { events: ev, plan: w.plan, difficulty: o.difficulty ?? .5, senseRand: rng(99 + (o.seed || 1)) }), sig = createSignal({ rand: rng(5 + (o.seed || 1)) }), log = [];
  if (o.garrison !== false) brain.garrison(); if (o.drones !== false) { brain.addUnit({ id: 'uav', name: 'the big bird', kind: 'uav', x: w.plan.x + 150, z: w.plan.z }); for (let i = 0; i < 2; i++) { const p = at(w, -30 + i * 3, 30); brain.addUnit({ name: 'Hunter ' + (i + 1), kind: 'hunter', x: p.x, z: p.z, y: height(p.x, p.z) }); } }
  const P = { x: 0, y: 0, z: 0, stance: 0, speed: 0, light: .7, heat: 1, seen: 1, alive: true, vehicle: null, hits: 0, ...o.start }, S = { w, brain, sig, P, ev, log, t: 0 };
  ev.on('radio', r => { log.push({ t: S.t, ...r }); if (VERBOSE) console.log(`    ${S.t.toFixed(1).padStart(6)}  ${r.who}: ${r.text}`); }); if (o.gear) sig.equip(o.gear); o.setup?.(S);
  S.run = (secs, each) => {
    const end = S.t + secs; while (S.t < end - 1e-6) {
      S.t += DT; const px = P.x, pz = P.z; o.player?.(S.t, P, S); const s = Math.hypot(P.x - px, P.z - pz) / DT; P.speed = s < 20 ? s : 0; P.y = height(P.x, P.z); const g = sig.signature(P); P.heat = g.heat; P.seen = g.seen;
      const uav = brain.units.find(u => u.kind === 'uav'); for (const b of sig.update(DT, P, [{ id: 'mast', x: w.plan.objectives.relay.x, z: w.plan.objectives.relay.z, live: brain.relay }, { id: 'uav', x: uav?.x || 0, z: uav?.z || 0, live: !!uav?.alive && brain.relay }])) brain.bearing(b);
      brain.update(DT, P); for (const u of brain.units) { brain.step(u, DT, w.plan.floor); if (u.out.fire && o.shots) o.shots(u, S); }
      if (each && each(S) === true) return S.t;
    } return S.t;
  }; return S;
}
const men = S => S.brain.units.filter(u => u.alive && u.K.person), run = (name, f) => { if (!only || only === '--' + name) { console.log(`\n${name}`); const t = performance.now(); f(); console.log(`      (${((performance.now() - t) / 1000).toFixed(1)} s)`); } };
const north = (w, a, b) => at(w, a, b);

run('fair', () => {
  // The same mission twice with the player hidden in two different places: every guard must do exactly the same.
  const trace = p => { const S = sim({ seed: 3, start: p }); const o = []; S.run(60, () => { if (Math.round(S.t * 30) % 30 === 0) for (const u of S.brain.units) o.push(u.x.toFixed(4) + ',' + u.z.toFixed(4) + ',' + u.yaw.toFixed(4)); }); return o; };
  const a = trace({ x: 500, z: -500, stance: 1 }), b = trace({ x: -700, z: 800, stance: 1 }); check(a.length > 100 && a.every((v, i) => v === b[i]), 'unseen, unheard player changes nothing they do', a.length + ' samples equal');
  // Shot fired, then he moves away unseen: the belief must stay near the shot, not follow him.
  const S = sim({ seed: 4, start: at(fakeWorld(), 2, 118) }), p0 = { x: S.P.x, z: S.P.z }; S.P.stance = 1; S.run(2); S.brain.noise({ ...S.P, kind: 'shot', loud: SOUND.bolt }); S.run(3); const e0 = Math.hypot(S.brain.belief.peak.x - p0.x, S.brain.belief.peak.z - p0.z);
  S.P.x = 600; S.P.z = -600; S.run(10); const pk = S.brain.belief.peak; check(e0 < 45, 'a loud shot is placed by crossing what several guards heard', `off by ${e0.toFixed(0)} m`); check(Math.hypot(pk.x - p0.x, pk.z - p0.z) < 90, 'after he slips away they still search the old place', `${Math.hypot(pk.x - p0.x, pk.z - p0.z).toFixed(0)} m from the shot, ${Math.hypot(pk.x - 600, pk.z + 600).toFixed(0)} m from him`);
});

run('flank', () => {
  // The player lies behind the north field, everyone starts on the farm side of him. How wide apart do they come at him?
  const N = 5, first = [], start = [], wide = []; for (let s = 1; s <= N; s++) {
    const w0 = fakeWorld(), S = sim({ seed: s, drones: false, start: { ...north(w0, 4, 100), stance: .4 } }), angles = f => { const an = men(S).filter(f).map(u => bearing(S.P.x, S.P.z, u.x, u.z)); let m = 0; for (const a of an) for (const b of an) m = Math.max(m, Math.abs(wrap(a - b))); return m * 57.3; };
    S.run(1); start.push(angles(() => true)); let f = 0, best = 0; S.run(90, () => { if (Math.round(S.t * 30) % 90 === 0) S.brain.noise({ ...S.P, y: S.P.y + 1, kind: 'shot', loud: SOUND.m4 }); if (Math.round(S.t * 30) % 15) return; const m = angles(u => Math.hypot(u.x - S.P.x, u.z - S.P.z) < 50); best = Math.max(best, m); if (m > 110 && !f) f = S.t; }); wide.push(best); first.push(f);
  }
  check(first.filter(Boolean).length >= 4, 'they work around to sides more than 110 degrees apart', `started within ${start.map(v => v.toFixed(0)).join(', ')} deg, ended ${wide.map(v => v.toFixed(0)).join(', ')} deg, after ${first.map(v => v.toFixed(0)).join(', ')} s`);
});

run('gear', () => {
  // Same careful walk through the woods 170 m out, once with digital kit and once with none.
  const walk = gear => { const r = []; for (let s = 1; s <= 4; s++) { const w0 = fakeWorld(), c = north(w0, 40, 150), S = sim({ seed: s, gear, start: { ...c, stance: .4 }, player: (t, P) => { P.x = c.x - Math.min(60, t * .9) * .72; P.z = c.z + Math.min(60, t * .9) * .69; } }); if (gear.includes('drone')) S.sig.on.add('drone'); if (gear.includes('mud')) S.sig.applyMud(); const t = S.run(150, () => S.brain.belief.live && S.brain.belief.conf > .3 && Math.hypot(S.brain.belief.peak.x - S.P.x, S.brain.belief.peak.z - S.P.z) < 35); r.push(t); } return r; };
  const d = walk(['smart', 'visor', 'drone', 'deck']), a = walk(['bolt', 'map', 'mud', 'binos']), avg = v => v.reduce((x, y) => x + y) / v.length; check(avg(d) < avg(a) * .6, 'digital player is located faster than analog', `digital ${d.map(v => v.toFixed(0))} s, analog ${a.map(v => v.toFixed(0))} s (150 = never)`);
  // Thermal survey drone overhead: lying still in open grass with and without mud, same place.
  const heat = (mud, h) => { let tot = 0, n = 0; for (let s = 1; s <= 4; s++) { const S = sim({ seed: s, garrison: false, gear: ['mud'], start: { ...north(fakeWorld(), 30, 62), stance: 1 }, player: (t, P, S) => { if (mud) S.sig.applyMud(); if (h !== undefined) S.sig.signature = () => ({ heat: h, seen: 1 }); } }); const t = S.run(90, () => S.brain.units.some(u => u.sees)); tot += t; n += t < 89.9; } return [tot / 4, n]; };
  const bare = heat(false), mud = heat(true), cold = heat(false, .1); check(bare[1] >= 3 && mud[0] > bare[0] * 1.6 && cold[1] === 0, 'mud buys time under the thermal cameras, the cold sheet beats them', `bare skin seen ${bare[1]}/4 (mean ${bare[0].toFixed(0)} s), mud ${mud[1]}/4 (${mud[0].toFixed(0)} s), sheet ${cold[1]}/4`);
});

run('tricks', () => {
  const S = sim({ seed: 2, drones: false, start: { x: 500, z: -500, stance: 1 } }), lure = (a, b) => { const p = at(S.w, a, b); let came = 0; for (let i = 0; i < 9; i++) { S.brain.noise({ ...p, y: height(p.x, p.z), kind: 'lure', loud: 90 }); S.run(5, () => { came = Math.max(came, men(S).filter(u => Math.hypot(u.x - p.x, u.z - p.z) < 12).length); }); } return came; };
  S.run(5); const c1 = lure(38, -30); S.run(100); const c2 = lure(-10, 58); S.run(100); const base = 0, c3 = lure(56, -32); check(c1 >= 1 && c2 >= 1, 'noisemakers draw guards', `came: ${c1} then ${c2}`); check(S.brain.mem.lureOff && c3 <= base, 'the third one is ignored', `came: ${c3}`); check(S.log.some(l => /noisemaker/i.test(l.text)), 'and they say so', S.log.find(l => /noisemaker/i.test(l.text))?.text);
  const F = sim({ seed: 2, garrison: false, start: { x: 500, z: -500 } }); F.run(2); for (let i = 0; i < 3; i++) { const p = at(F.w, 10 + i * 20, 80); F.brain.flare(p.x, p.z); F.run(22); } check(F.brain.mem.flareOff, 'flares fool the thermal cameras twice, then not', F.log.filter(l => /flare/i.test(l.text)).pop()?.text);
  const C = sim({ seed: 2, drones: false, start: { x: 500, z: -500 } }); for (let i = 0; i < 3; i++) { C.brain.cameraLoop('cam' + (i + 1)); C.run(20); } C.run(40); check(C.brain.mem.loopKnown && men(C).some(u => u.job?.type === 'check') || C.log.some(l => /camera ground/.test(l.text)), 'looped cameras are found out and walked instead', C.log.find(l => /repeat/i.test(l.text))?.text);
});

run('sniper', () => {
  const w0 = fakeWorld(), S = sim({ seed: 6, drones: false, start: { ...at(w0, 40, 260), stance: 1 } }); S.run(3); const open = () => men(S).filter(u => S.w.sight(S.P.x, S.P.y + 1.5, S.P.z, u.x, u.y + 1.2, u.z) < .9 || w0.plan.sight(S.P.x, S.P.y + 30, S.P.z, u.x, u.y + 1.2, u.z) < 1); const vis = () => men(S).filter(u => u.job?.type !== 'hunt' && w0.plan.sight(S.P.x, S.P.y + 2, S.P.z, u.x, u.y + 1.2, u.z) < 1).length;
  let before = 0; for (let i = 0; i < 10; i++) { S.run(2); before += vis(); } before /= 10; for (let i = 0; i < 3; i++) { S.brain.noise({ ...S.P, kind: 'shot', loud: SOUND.at20 }); S.run(4); } S.run(16); let after = 0; for (let i = 0; i < 10; i++) { S.run(1); if (i === 4) S.brain.noise({ ...S.P, kind: 'shot', loud: SOUND.at20 }); after += vis(); } after /= 10;
  check(S.brain.mem.sniper, 'they know it is a rifleman far away', S.log.find(l => /Rifleman/.test(l.text))?.text); check(after < before * .6, 'they get behind walls instead of standing in his view', `in view before ${before.toFixed(1)}, after ${after.toFixed(1)}`); check(men(S).filter(u => u.job?.type === 'hunt').length >= 2, 'and send a team around through the trees');
});

run('relay', () => {
  const go = cut => { let know = 0, wide = 0, n = 5; for (let s = 1; s <= n; s++) { const w0 = fakeWorld(), S = sim({ seed: s, drones: false, start: { ...north(w0, 8, 50.5), stance: .35 } }); S.run(1); if (cut) S.brain.relayDown(); S.brain.noise({ ...S.P, y: S.P.y + 1, kind: 'glass', loud: 45 }); let m = 0, best = 0; S.run(50, () => { if (Math.round(S.t * 30) % 30) return; const c = men(S), on = c.filter(u => ['flank', 'bound', 'suppress', 'search', 'investigate', 'hunt'].includes(u.job?.type) && Math.hypot(u.x - S.P.x, u.z - S.P.z) < 60); best = Math.max(best, on.length); const an = on.map(u => bearing(S.P.x, S.P.z, u.x, u.z)); for (const a of an) for (const b of an) m = Math.max(m, Math.abs(wrap(a - b))); }); know += best / n; wide += m * 57.3 / n; } return [know, wide]; };
  const a = go(false), b = go(true); check(b[0] < a[0] * .75, 'without the relay fewer guards come', `${a[0].toFixed(1)} with it, ${b[0].toFixed(1)} without`); console.log(`      spread of directions ${a[1].toFixed(0)} deg with, ${b[1].toFixed(0)} without`);
});

run('stuck', () => {
  let worst = 0, total = 0, time = 0, dist = 0, who = ''; for (let s = 1; s <= 3; s++) { const w0 = fakeWorld(), S = sim({ seed: s, start: { x: 500, z: -500 } }), st = new Map(); S.run(40); const pts = [[38, -30], [-20, 70], [70, 30], [-60, -30]]; for (const [a, b] of pts) { const p = at(w0, a, b); S.brain.noise({ ...p, y: height(p.x, p.z), kind: 'shot', loud: 800 }); S.run(35, () => { if (Math.round(S.t * 30) % 15) return; for (const u of men(S)) { const q = st.get(u) || { x: u.x, z: u.z, t: S.t }; const want = Math.hypot(u.out.moveX, u.out.moveZ) > .4; const d = Math.hypot(u.x - q.x, u.z - q.z); if (!want || d > .8) { dist += d; q.x = u.x; q.z = u.z; q.t = S.t; } else if (S.t - q.t > worst) { worst = S.t - q.t; who = `${u.name} ${u.job?.type} at ${(u.x - w0.plan.x).toFixed(0)},${(u.z - w0.plan.z).toFixed(0)}`; } if (S.t - q.t > 2) total += .5; time += .5; st.set(u, q); } }); } }
  check(worst < 8 && total / time < .01, 'nobody stays stuck', `worst ${worst.toFixed(1)} s (${who}), ${(total / time * 100).toFixed(2)}% of the time over 2 s`);
});

run('shots', () => {
  // Standing in the open 40 m from a guard: time to see, time to first round, and first rounds that would hit (0.3 m).
  const r = []; for (let s = 1; s <= 6; s++) { const p = at(fakeWorld(), 62, 0), S = sim({ seed: s, drones: false, start: p }); let seen = 0, first = 0, hits = 0, early = 0, n = 0, hitT = 0; S.run(14, () => { for (const u of S.brain.units) { if (u.sees && !seen && u.K.person) seen = S.t; if (u.out.fire) { n++; first ||= S.t; const a = u.out.aimPoint, dx = S.P.x - u.x, dz = S.P.z - u.z, d = Math.hypot(dx, dz), off = Math.abs((a.x - u.x) * dz - (a.z - u.z) * dx) / d, dy = a.y - S.P.y; if (off < .28 && dy > 0 && dy < 1.8) { hits++; hitT ||= S.t; if (u.warm <= 3) { early++; if (VERBOSE) console.log('early', u.name, u.warm, off, u.job?.type, u.sees, d, u.seen.vx, u.seen.x - S.P.x, u.seen.z - S.P.z); } } } } }); r.push({ seen, first, hits, n, early, hitT }); }
  const f = r.filter(q => q.first); check(f.length >= 5 && f.every(q => q.first - q.seen > .25), 'they need time to react', f.map(q => (q.first - q.seen).toFixed(2)).join(' ') + ' s'); check(r.every(q => q.early === 0), 'the first three rounds of every guard miss', `then hits ${r.map(q => q.hits + '/' + q.n).join(' ')}, first hit ${f.map(q => q.hitT ? (q.hitT - q.first).toFixed(1) : '-').join(' ')} s after the first round`);
});

// The one sentence that tells you why: it has to name what really happened.
run('why', () => {
  const want = [[['eyes', { d: 260, speed: 9, veh: { lamps: false, type: 'van' } }], /van/], [['eyes', { d: 140, speed: 9, veh: { lamps: true, type: 'suv' } }], /headlamps/], [['sound', { d: 1 }, { kind: 'bang' }], /the bang/], [['sound', { d: 9 }, { kind: 'work' }], /a noise/], [['sound', { d: 9 }, { kind: 'foot' }], /your steps/], [['sound', { d: 9 }, { kind: 'foot', floor: 'gravel' }], /on gravel/]], out = want.map(([a, re]) => [whyLine(...a), re]);
  check(out.every(([t, re]) => re.test(t)) && !out.slice(0, 2).some(([t]) => /Lower|running/.test(t)), 'the why line fits a car, a bang and a step', out.map(q => q[0]).join(' / '));
  const S = sim({ seed: 2, start: north(fakeWorld(), 8, 60) }); S.P.vehicle = { x: S.P.x, z: S.P.z, speed: 8, type: 'van', lightsOn: false }; S.P.speed = 8; let w = null; for (let i = 0; i < 40 && !w; i++) { S.run(1); w = S.B?.lastWhy || S.brain.B?.lastWhy; } check(w && !/Lower is smaller|You were running/.test(w.text), 'nobody tells a driver to crouch', w?.text);
});
// "Faint heat. Look again." has to leave time to get under a tree; who then lies under it is let go, who stays in the open is found.
run('bird', () => {
  const gaps = []; let word = 0; for (const seed of [1, 2, 3, 4, 5, 6]) { const S = sim({ seed, start: north(fakeWorld(seed), 0, 230) }), u = S.brain.units.find(u => u.kind === 'uav'); let first = null, sure = null; for (const v of S.brain.units) if (v !== u && !v.K.person) v.on = false; u.x = S.P.x + 60; u.z = S.P.z + 60; u.job = null; S.w.open = () => 1; for (let i = 0; i < 90 && sure === null; i++) S.run(1, () => { if (!u.job || u.job.type !== 'pass') { u.x += (S.P.x + Math.cos(S.t * .2) * 60 - u.x) * DT; u.z += (S.P.z + Math.sin(S.t * .2) * 60 - u.z) * DT; } if (first === null && S.log.some(l => /Faint heat/.test(l.text))) { first = S.t; word++; } if (sure === null && (u.sees || u.calls)) sure = S.t; }); if (sure !== null) gaps.push(first === null ? 0 : +(sure - first).toFixed(1)); }
  check(word >= 4 && gaps.length >= 3 && Math.min(...gaps) >= 4.5, 'the big bird looks twice', `first word in ${word} of 6, seconds until it is sure: ${gaps.join(' ')}`);
});
run('speed', () => { const S = sim({ seed: 1, gear: ['smart', 'visor', 'drone'], start: north(fakeWorld(), 8, 60) }); S.sig.on.add('drone'); S.run(5); const c0 = process.cpuUsage(); let n = 0; for (let i = 0; i < 1500; i++) { S.brain.update(DT, S.P); n++; for (const u of S.brain.units) S.brain.step(u, DT); } const c = process.cpuUsage(c0), t = (c.user + c.system) / 1000; check(t / n < 1.2, 'cheap enough per frame', `${(t / n).toFixed(2)} ms of processor a frame with ${S.brain.units.length} units; spikes: dev/brain-cost.mjs`); });
console.log(bad ? `\n${bad} FAILED` : '\nall passed'); process.exit(bad ? 1 : 0);
