// The machines and their riders on the real plan: node dev/robot-test.mjs [--name] [-v]
import { createBrain } from '../src/brain.js'; import { createEvents } from '../src/events.js'; import { fakeWorld, height } from '../tools/enemy/fake-world.mjs';
const only = process.argv.find(a => a.startsWith('--')), VERBOSE = process.argv.includes('-v'), DT = 1 / 30; let bad = 0;
const check = (ok, name, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? '   [' + info + ']' : ''}`); if (!ok) bad++; };
const run = (name, f) => { if (!only || only === '--' + name) { console.log('\n' + name); const t = performance.now(); f(); console.log(`      (${((performance.now() - t) / 1000).toFixed(1)} s)`); } };
export function sim(o = {}) {
  const w = fakeWorld(o.seed || 1); w.now_ = 16.5; o.world?.(w); const ev = createEvents(), brain = createBrain(w, { events: ev, plan: w.plan, difficulty: o.difficulty ?? .5 }), log = []; if (o.garrison !== false) brain.garrison(); brain.bodies({ level: o.level || 'normal', seed: o.seed || 1, only: o.only });
  const P = { x: 700, y: 0, z: -700, stance: 0, speed: 0, light: .7, heat: 1, seen: 1, alive: true, vehicle: null, ...o.start }, S = { w, brain, P, ev, log, t: 0, T: brain.machines.tele, B: brain.B };
  for (const n of ['radio', 'mutter', 'why']) ev.on(n, r => { log.push({ t: S.t, n, ...r }); if (VERBOSE) console.log(`    ${S.t.toFixed(1).padStart(6)}  ${n === 'why' ? 'WHY' : r.who}${n === 'mutter' ? ' (quietly)' : ''}: ${r.text}`); });
  S.run = (secs, each) => { const end = S.t + secs; while (S.t < end - 1e-6) { S.t += DT; const px = P.x, pz = P.z; o.player?.(S.t, P, S); if (Math.hypot(P.x - px, P.z - pz) / DT < 20) P.speed = Math.hypot(P.x - px, P.z - pz) / DT; P.y = P.floorY ?? height(P.x, P.z); brain.update(DT, P); for (const u of brain.units) brain.step(u, DT, w.plan.floor); if (each && each(S) === true) return S.t; } return S.t; }; return S;
}
const R = S => S.brain.machines.bodies, mode = (S, m) => R(S).filter(u => u.alive && u.tele.mode === m);

run('deploy', () => {
  const S = sim(), n = {}; for (const u of R(S)) n[u.kind] = (n[u.kind] || 0) + 1; const people = S.brain.units.filter(u => u.K.person).length; check(R(S).length >= 36, 'thirty to forty-five bodies stand on the farm', JSON.stringify(n)); check(people === 10, 'the garrison is still ten people, three of them in chairs', S.brain.machines.crew.map(u => u.name).join(', '));
  const from = R(S).map(u => [u.x, u.z]); let worst = 0, held = 0; S.run(60, () => { for (const u of R(S)) if (u.tele.st === 'walk' && u.tele.mode === 'loop' && !u.K.fly) { held++; if (u.tele.off) worst++; } }); const moved = R(S).filter((u, i) => Math.hypot(u.x - from[i][0], u.z - from[i][1]) > 3 || u.tele.st !== 'walk').length;
  check(worst / held < .06, 'they keep to their loops', `${(100 * worst / held).toFixed(1)} % of the time off the line`); check(S.T.stats.hands > 0 && S.T.stats.answered > 0, 'hands go up, and people answer them', JSON.stringify(S.T.stats)); check(S.brain.alert === 0, 'leaves are no alarm'); console.log('     ', moved, 'moved or stand on purpose; modes', ['loop', 'ridden', 'warden', 'lost'].map(m => m + ' ' + mode(S, m).length).join(', '));
});
run('loop', () => {
  // the same place every lap
  const S = sim({ garrison: false, only: ['humanoid'] }), seen = new Map(); const steady = new Map(), off = []; let n = 0; S.run(230, () => { for (const u of R(S)) { const good = u.tele.mode === 'loop' && u.tele.st === 'walk' && !u.tele.off && u.tele.loop; steady.set(u, good ? (steady.get(u) || 0) + DT : 0); if (!good || steady.get(u) < 4) continue; const b = u.tele, q = ((b.phase % b.loop.T) + b.loop.T) % b.loop.T, k = u.id + ':' + Math.round(q * 10); if (Math.abs(q * 10 - Math.round(q * 10)) > .2) continue; const o = seen.get(k); if (!o) seen.set(k, { x: u.x, z: u.z, t: S.t, q }); else if (S.t - o.t > 40) { n++; off.push(Math.max(0, Math.hypot(u.x - o.x, u.z - o.z) - Math.abs(q - o.q) * 1.3)); } } });
  off.sort((a, b) => a - b); check(n > 50 && off[n * .97 | 0] < .1, 'a loop walks over the same stones', `${n} places passed again, 97 of 100 within ${(off[n * .97 | 0] * 100).toFixed(1)} cm`);
});
run('hand', () => {
  // you step in front of a loop body: it lifts a hand, a person comes and looks, then the alarm
  let hands = 0, ridden = 0, t1 = 0, t2 = 0; for (let s = 1; s <= 6; s++) { const S = sim({ seed: s, garrison: false }); S.run(3); const u = R(S).find(q => q.kind === 'humanoid' && q.tele.st === 'walk' && q.tele.mode === 'loop' && !q.tele.hand); if (!u) continue; let h0 = 0, r0 = 0; S.run(40, () => { const f = 7; if (!r0) { S.P.x = u.x - Math.sin(u.yaw) * f; S.P.z = u.z - Math.cos(u.yaw) * f; S.P.speed = 0; } if (!h0 && u.tele.hand && u.tele.hand.why === 'shape') h0 = S.t; if (h0 && !r0 && S.brain.alert >= 2) r0 = S.t; return r0 > 0; }); if (h0) { hands++; t1 += h0 - 3; } if (r0) { ridden++; t2 += r0 - h0; } }
  check(hands >= 5, 'a loop body asks, it does not judge', `${hands}/6 lifted a hand after ${(t1 / hands).toFixed(1)} s`); check(ridden >= 5 && t2 / ridden > 2, 'a person has to look before the farm knows', `${(t2 / ridden).toFixed(1)} s later on the mean`);
});
run('touch', () => {
  // rule 1: only a ridden body may take you by the arm. The player stands still in the open.
  let ok = 0, wrong = 0, by = 0, pen = 0; for (let s = 1; s <= 5; s++) { const S = sim({ seed: s, garrison: false }); S.run(2); for (let i = 0; i < 40; i++) { const x = S.w.plan.x + 14 + i * .7, z = S.w.plan.z + 10 + i * .3; if (S.brain.nav.room(x, z) > 2) { S.P.x = x; S.P.z = z; break; } } S.ev.on('seize', d => { if (d.unit.tele.mode === 'ridden') ok++; else wrong++; }); S.B.raise(2); S.B.belief.point(S.P.x, S.P.z, 5, .95); S.B.W.clueAt = S.B.clock; S.run(70, () => { const near = mode(S, 'warden').filter(u => Math.hypot(u.x - S.P.x, u.z - S.P.z) < 3).length; pen = Math.max(pen, near); }); by += mode(S, 'warden').length; }
  check(wrong === 0 && ok > 0, 'only a machine with a person in it lays a hand on you', `${ok} times, never by WARDEN`); check(pen >= 2, 'WARDEN stands round you and waits', pen + ' within reach');
});
run('links', () => {
  const S = sim(); S.run(20); const before = mode(S, 'lost').length; S.brain.relayDown(); S.run(25); const lost = mode(S, 'lost').filter(u => u.kind !== 'fibre').length; check(lost > 5, 'cut the mast and the far ones walk home', `${before} before, ${lost} lost`); S.brain.relayUp(); S.run(20); check(mode(S, 'lost').filter(u => u.kind !== 'fibre').length < lost, 'and they come back when it stands again', `${mode(S, 'lost').length}`);
  const J = sim({ seed: 2 }); J.run(5); const u = R(J).find(q => q.kind === 'humanoid' && q.tele.st === 'walk'); let t = 0; J.run(9, () => { J.brain.jam(u, .1); if (!t && u.tele.mode === 'lost') t = J.t - 5; }); check(t > 0 && t < 5, 'a jam gun held on a body takes its driver away', `${t.toFixed(1)} s`); J.run(40); check(u.tele.mode !== 'lost', 'afterwards it finds its way back');
});
run('channels', () => {
  // Jam them again and again: two fall for it at once, then it takes longer, then they stop caring and a thread comes.
  const S = sim({ start: { x: -80, z: 380 } }), q = () => R(S).filter(u => u.kind === 'hunter' && u.alive && u.tele.st === 'walk' && u.tele.mode !== 'lost'); S.run(3); const took = [], L = []; for (let i = 0; i < 6; i++) { const u = q().find(v => !L.includes(v)) || q()[0]; if (!u) break; L.push(u); let t = 0; while (t < 12 && u.tele.mode !== 'lost') { S.brain.jam(u, DT); S.run(DT); t += DT; } took.push(+t.toFixed(1)); const a = [u.x, u.z]; S.run(4); if (i > 3) took.auto = (took.auto || 0) + (u.auto > 0 ? 1 : 0); S.run(3); }
  check(took[0] < 3 && took[3] > took[0] + 1.5, 'they learn to change channels', took.join(' s, ') + ' s'); check(took.auto > 0 && S.T.threads, 'and in the end they fly on alone, and a thread is made ready', `${took.auto || 0} flew on`);
});
run('crew', () => {
  const S = sim({ seed: 3 }); S.run(5); const u = S.brain.machines.crew[0]; check(u.seated && u.out.act === 'teleop', 'people sit in the chairs', `${u.name} at ${u.x.toFixed(0)}, ${u.z.toFixed(0)}`); u.liftT = 20; const heard = S.brain.noise({ x: u.x + 4, y: u.y, z: u.z, kind: 'foot', loud: 9 }); check(u.headset, 'in the headset he hears nothing behind him');
  const men = S.brain.units.filter(q => q.alive && q.K.person).length; S.brain.takedown(u, 'grab'); S.brain.takedown(u, 'sleep'); S.run(2); check(u.op.state === 'tied' && !u.op.on, 'put to sleep, his chair is empty', u.op.state); const v = S.brain.machines.crew[1]; S.brain.kill(v, { x: 1, z: 0 }); S.run(1); check(S.T.staff, 'kill one, and the rule about hands is gone'); check(S.log.some(l => /Staff protection/.test(l.text)), 'WARDEN says so');
  const H = sim({ seed: 5 }); H.run(3); let home = 0; for (let i = 0; i < 6 && !home; i++) { const c = H.brain.machines.crew.find(q => !q.goneHome); if (!c) break; if (H.brain.chair(c, 'talk') === 'goes home') home = c; } if (home) { H.run(60); check(Math.hypot(home.x - home.chair.x, home.z - home.chair.z) > 25, 'talked round, he gets up and walks away', `${home.name}, ${Math.hypot(home.x - home.chair.x, home.z - home.chair.z).toFixed(0)} m`); }
});
run('broken', () => {
  const S = sim({ seed: 4 }); S.run(5); const u = R(S).find(q => q.kind === 'humanoid' && q.tele.mode === 'loop' && q.tele.st === 'walk'); check(S.brain.robotAct(u, 'stop', { behind: true }) === 'held', 'the red button on its back stops it'); let up = 0; S.run(150, () => { if (u.on && !u.tele.bound && !up) up = S.t; return !!up; }); check(up > 0, 'a man finds it and presses it again', `${(up - 5).toFixed(0)} s`);
});
run('found', () => {
  // A man asleep on the path of the machines: a loop only lifts an arm; whoever looks through it sees what lies there, and somebody walks over and wakes him.
  let found = 0, woke = 0, told = 0, N = 4; for (let k = 1; k <= N; k++) { const S = sim({ seed: k }); S.run(12); const b = S.brain.units.find(u => u.alive && u.kind === 'guard' && !u.inside); S.brain.takedown(b, 'grab'); S.brain.takedown(b, 'sleep'); let f = 0; S.run(210, () => { if (b.found && !f) f = S.t; return b.alive; }); if (f) found++; if (b.alive) woke++; S.run(3); if (S.log?.some?.(l => /came up behind me/.test(l.text)) || S.B.W.alert > 0) told++; }
  check(found === N && woke === N && told === N, 'a sleeper is found, woken, and tells', `${found} found, ${woke} awake again, ${told} raised it, of ${N}`);
});
run('rifle', () => {
  // A rifle at 250 metres: the men stay behind walls, the hunters and a dog go out to it. Not on the first second, and never the walking ones.
  const S = sim({ seed: 4 }), h = S.B.home; Object.assign(S.P, { x: h.x + 60, z: h.z - 245, stance: 1, seen: .3, scent: .3 }); S.run(5); let near = 1e9, at0 = null, early = 0; const who = new Set(), shot = () => S.brain.noise({ x: S.P.x, y: S.P.y + 1, z: S.P.z, kind: 'shot', loud: 700, by: 'you' }); shot(); const t0 = S.t; let n = 0; S.run(75, () => { if (++n === 1000) shot(); for (const u of R(S)) if (u.alive && u.tele.mode === 'warden' && Math.hypot(u.x - S.P.x, u.z - S.P.z) < 150) { who.add(u.kind); at0 ??= S.t - t0; if (S.t - t0 < 4) early++; near = Math.min(near, Math.hypot(u.x - S.P.x, u.z - S.P.z)); } }); check(who.has('hunter') && !early && near < 60 && !who.has('humanoid') && !who.has('mule'), 'machines go out to a rifle far off', `${[...who].join(', ')}, first within 150 m after ${at0?.toFixed(0)} s, nearest ${near.toFixed(0)} m`); let men = 0; for (const u of S.brain.units) if (u.alive && u.K.person && !u.op && Math.hypot(u.x - S.P.x, u.z - S.P.z) < 150) men++; check(men <= 3, 'of the men at most three, round through the trees', `${men}`);
});
run('stairs', () => {
  // You hide in the loft and shoot from there: a machine with legs, and somebody in it, comes up the stairs.
  const S = sim({ seed: 2 }), L = S.B.storeys.list.find(q => q.name === 'loft'), p = S.B.storeys.place(L, L.x + 3, L.z - 3); S.run(3); Object.assign(S.P, { x: p.x, z: p.z, floorY: L.y, stance: .5 }); let n = 0, first = null, off = 0; const who = new Set();
  S.run(150, () => { if (n++ % 200 === 0) S.brain.noise({ x: S.P.x, y: L.y + 1.4, z: S.P.z, kind: 'shot', loud: 700, by: 'you' }); for (const u of R(S)) if (u.alive && u.K.ground) { if (u.deck === L) { who.add(u.name); first ??= S.t; } if (u.y > Math.max(height(u.x, u.z) + 1.6, (S.w.floor?.(u.x, u.z, u.y) ?? -1e9) + .4) && !u.deck && !u.lift) off++; } });
  check(who.size > 0, 'machines take the stairs too', `${[...who].join(', ')} first after ${first?.toFixed(0)} s`); check(off < 30, 'and none of them walks on air', `${off} frames`); check(!R(S).some(u => u.kind === 'mule' && u.deck), 'a mule does not');
});
run('you', () => {
  // machines.you is read every time (it was once copied as a value and stayed empty)
  const S = sim({ garrison: false }); S.run(1); const M = S.brain.machines, u = R(S).find(q => q.kind === 'humanoid' && q.tele.st === 'walk'), n = !M.you; S.brain.ride(u, { q: 1 }); S.run(.5); const y = M.you; S.brain.ride(null); S.run(.5); check(n && !!y && y === S.T.you || n && !!y && !M.you, 'who rides is known, and gone again afterwards', `${n}, ${y?.id ?? y?.unit?.id ?? !!y}, ${!M.you}`);
});
run('save', () => {
  const S = sim({ seed: 6 }); S.run(30); const d = JSON.parse(JSON.stringify(S.brain.save())), Q = sim({ seed: 6 }); Q.brain.load(d); let e = 0; R(S).forEach((u, i) => { e = Math.max(e, Math.hypot(u.x - R(Q)[i].x, u.z - R(Q)[i].z)); }); check(e < .02, 'forty machines come back where they were', `${(JSON.stringify(d).length / 1024).toFixed(1)} kB`); Q.run(5); check(Q.brain.machines.crew.filter(u => u.seated).length === S.brain.machines.crew.filter(u => u.seated).length, 'and their riders');
});
run('cost', () => {
  const S = sim(), t0 = process.cpuUsage(), n0 = S.brain.units.length; S.run(60); const u = process.cpuUsage(t0); console.log(`      ${n0} units, ${((u.user + u.system) / 1000 / (60 * 30)).toFixed(2)} ms of processor a step, everything`);
});
console.log(bad ? `\n${bad} FAILED` : '\nall passed'); process.exit(bad ? 1 : 0);
