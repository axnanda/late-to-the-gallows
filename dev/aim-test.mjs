// How each kind of enemy aims, as tests of the 20 rules (research/aim-games.md) and a table of many encounters: node dev/aim-test.mjs [--name] [--table] [-v]
// A flat field far from the farm, nothing in it but what the case puts there (a low wall, smoke, a friend, a decoy). Rounds are judged as lines from the muzzle
// through the aim point against the player's real body (a column .48 m wide), so a round into the ground in front of him is a miss. Nothing here is about real weapons.
import { createBrain } from '../src/brain.js'; import { createEvents } from '../src/events.js'; import { fakeWorld, rng } from '../tools/enemy/fake-world.mjs';
import { PROFILE, warnFor, mayHit } from '../src/brain/aim.js'; import { readFileSync } from 'node:fs'; import { threadMs } from '../tools/enemy/clock.mjs';
const args = process.argv.slice(2), only = args.filter(a => a.startsWith('--') && a !== '--table').map(a => a.slice(2)), TABLE = args.includes('--table'), V = args.includes('-v'), DT = 1 / 30, G = 200;
let bad = 0; const check = (ok, name, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? '   [' + info + ']' : ''}`); if (!ok) bad++; };
const run = (name, f) => { if (only.length && !only.includes(name)) return; console.log(`\n${name}`); const t = performance.now(); f(); console.log(`      (${((performance.now() - t) / 1000).toFixed(1)} s)`); };
const WALL = 1.05, KINDS = { guard: 'guard', officer: 'officer', volunteer: 'tech', sentry: 'sentry', walker: 'humanoid' }, mean = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : NaN, med = a => { if (!a.length) return NaN; const b = [...a].sort((x, y) => x - y); return b[b.length >> 1]; };

// One encounter. o: kind(s), d metres, n shooters, move 'stand|across|zig|toward|stop', stance, wall (a 1 m wall 1.5 m in front of you), smoke, dark, faces (you look at them), secs, D, friend, decoy, hideAt
function duel(o = {}) {
  const seed = o.seed || 1, w = fakeWorld(seed), ev = createEvents(), X0 = o.at?.x ?? -650, Z0 = o.at?.z ?? -650, d = o.d ?? 30, n = o.n ?? 1, kinds = [].concat(o.kind || 'guard');
  w.height = () => G; w.ground = () => G; w.light = () => o.dark ? .07 : .8; w.trees = (x, z, r, out) => out; w.solids = (x, z, r, out) => out; w.cover = () => [];
  const P = { x: X0, y: G, z: Z0, eye: 1.6, yaw: 0, stance: o.stance ?? 0, speed: 0, light: o.dark ? .08 : .7, heat: .9, seen: 1, alive: true, vehicle: null, civ: 0, scent: 1, aim: 0 };
  let hide = false; const wallAt = o.wall ? { x: P.x + 0, z: P.z - 1.5 } : null;
  // what stands between: the wall hides you below 1 m within 2.5 m in front of you; smoke takes away half of what is seen through 6 m round its middle; hidden = behind a trunk
  w.sight = (ax, ay, az, bx, by, bz, heat) => { let s = 0; const segNear = (cx, cz, r) => { const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((cx - ax) * dx + (cz - az) * dz) / l2)), px = ax + dx * t, pz = az + dz * t; return [Math.hypot(px - cx, pz - cz), t]; };
    if (hide && Math.hypot(bx - P.x, bz - P.z) < 1.5) return 1;
    if (wallAt) { const [e, t] = segNear(wallAt.x, wallAt.z, 0); const y = ay + (by - ay) * t; if (e < 2.5 && y < G + WALL && Math.hypot(bx - P.x, bz - P.z) < 3) return 1; }
    if (o.smoke && !heat) { const [e] = segNear(o.smoke.x, o.smoke.z, 0); if (e < 6) s += .55; }
    return Math.min(1, s); };
  const brain = createBrain(w, { events: ev, plan: w.plan, difficulty: o.D ?? .5, senseRand: rng(99 + seed) }), B = brain.B; if (!o.plan) B.plan.step = () => {};          // no plans: they stand and shoot
  const us = []; for (let i = 0; i < n; i++) { const a = (o.spread ?? .5) * (i - (n - 1) / 2) + (o.bearing ?? 0), x = P.x + Math.sin(a) * d, z = P.z - Math.cos(a) * d, k = kinds[i % kinds.length]; const u = brain.addUnit({ name: 'U' + i, kind: KINDS[k] || k, x, z, y: G, yaw: Math.atan2(-(P.x - x), -(P.z - z)) }); u.y = G; us.push(u); }
  if (o.friend) { const f = brain.addUnit({ name: 'Friend', kind: 'guard', x: P.x + (us[0].x - P.x) * .5 + .3, z: P.z + (us[0].z - P.z) * .5, y: G }); f.y = G; f.on = true; f.trust = 0; f.out_ = null; o.friendU = f; }
  B.raise(3); W(B).phase = 'contact'; W(B).contactAt = 0;
  if (o.decoy) brain.flare(o.decoy.x, o.decoy.z, { shape: 'person', life: 1800 });
  P.yaw = o.faces === false ? Math.atan2(-(us[0].x - P.x), -(us[0].z - P.z)) + Math.PI : Math.atan2(-(us[0].x - P.x), -(us[0].z - P.z));
  const R = { first: null, seen: null, hits: 0, rounds: 0, firstHit: null, shots: [], meant: [], us, P, B, brain }; o.hook?.(B); P.wallAt = wallAt;
  let t = 0, vx = 0, vz = 0; const secs = o.secs ?? 12, ax = -(us[0].z - P.z) / d, az = (us[0].x - P.x) / d; R.ax = ax; R.az = az;          // across: square to the line to the first shooter
  while (t < secs) {
    t += DT; const px = P.x, pz = P.z;
    if (o.move === 'across' || o.move === 'zig' || o.move === 'stop') { const s = o.move === 'zig' ? (Math.floor(t / .6) % 2 ? -1 : 1) : 1, v = o.move === 'stop' && t > (o.stopAt ?? 4) ? 0 : 4.5; P.x += ax * s * v * DT; P.z += az * s * v * DT; }
    if (o.move === 'toward') { P.x += -az * 0 + (us[0].x - P.x) / d * 4.5 * DT; P.z += (us[0].z - P.z) / d * 4.5 * DT; }
    if (o.hideAt !== undefined && t > o.hideAt) { hide = true; if (o.slip) { P.x += ax * 1.4 * DT; P.z += az * 1.4 * DT; } }
    vx = (P.x - px) / DT; vz = (P.z - pz) / DT; P.speed = Math.hypot(vx, vz); o.each?.(t, P, R);
    brain.update(DT, P);
    for (const u of brain.units) { brain.step(u, DT, null); u.y = G; }
    for (const u of us) { if (u.sees && R.seen === null) R.seen = t; if (!u.out.fire) continue; R.rounds++; R.first ??= t; const h = judge(u, P); R.shots.push({ t, u, hit: h.hit, lat: h.lat, along: (u.out.aimPoint.x - P.x) * ax + (u.out.aimPoint.z - P.z) * az, short: h.short, y: u.out.aimPoint.y - G, meant: u.aim.meant, n: u.aim.n, x: u.out.aimPoint.x, z: u.out.aimPoint.z, px: P.x, pz: P.z, seesNow: u.sees });
      if (u.aim.meant) R.meant.push({ t, u }); if (h.hit) { R.hits++; R.firstHit ??= t; } }
  }
  return R;
}
const W = B => B.W;
// A round: from the muzzle through the aim point. Hit = it passes the body column (r .24 m, feet to the top of what stands) before the ground, and no wall takes it.
function judge(u, P) {
  const a = u.out.aimPoint, mx = u.x, my = u.y + (u.K.person ? 1.45 : u.K.eye || 1.1) - (u.out.crouch || 0) * .4, mz = u.z, dx = a.x - mx, dy = a.y - my, dz = a.z - mz, l = Math.hypot(dx, dz) || 1;
  const t = ((P.x - mx) * dx + (P.z - mz) * dz) / (l * l), cx = mx + dx * t, cy = my + dy * t, cz = mz + dz * t, lat = ((P.x - mx) * -dz + (P.z - mz) * dx) / l * -1, top = P.y + 1.75 + (.45 - 1.75) * Math.min(1, P.stance || 0);
  const short = t > 0 && a.y < cy - .01 && Math.hypot(a.x - mx, a.z - mz) < Math.hypot(P.x - mx, P.z - mz) - .3, under = cy < P.y, off = Math.hypot(cx - P.x, cz - P.z);
  let walled = false; if (P.wallAt) { const tw = ((P.wallAt.x - mx) * dx + (P.wallAt.z - mz) * dz) / (l * l); if (tw > 0 && tw < t && my + dy * tw < P.y + WALL) walled = true; }
  return { hit: !short && !under && !walled && off < .24 && cy < top, lat: off * Math.sign(lat || 1), short };
}

// ---------------------------------------------------------------- the rules
run('sign', () => {
  // Rule 1: nobody fires before his sign is over. Each kind has its own; the hard level shortens it, never removes it.
  const rows = []; for (const k of Object.keys(KINDS)) for (const D of [.5, .95]) { let worst = 99, shown = 0, n = 0; for (let s = 1; s <= 4; s++) { const ev = []; const R = duel({ kind: k, d: 25, D, seed: s, secs: 8, hook: B => { const e = B.emit; B.emit = (nm, x) => { if (nm === 'aimSign' || nm === 'aiming') ev.push({ t: B.clock, secs: x.secs }); e(nm, x); }; } });
    const sg = ev[0]; if (R.first !== null) { n++; if (sg) { shown++; worst = Math.min(worst, R.first - sg.t - sg.secs); } } } rows.push(`${k}${D > .9 ? ' hard' : ''} ${shown}/${n} ${worst < 90 ? worst.toFixed(2) : '-'}`); if (n && (shown < n || worst < -DT * 1.5)) check(false, `${k} at ${D} fires before its sign`, rows.at(-1)); }
  check(!rows.some(r => / 0\/\d/.test(r) && !/ 0\/0/.test(r)), 'every kind shows its sign, then waits it out', rows.join(', '));
  const a = PROFILE.guard.sign, b = PROFILE.sentry.sign; check(b > a && PROFILE.volunteer.sign > a && PROFILE.officer.sign < a, 'each kind its own: officer < guard < volunteer < sentry', `${PROFILE.officer.sign} ${a} ${PROFILE.volunteer.sign} ${b} s`);
});

run('first', () => {
  // Rule 2 and 3: the first rounds miss, and where you can see them; the warning is a time that grows with distance.
  let early = 0, inView = 0, warnN = 0; const gap = { 10: [], 60: [] };
  for (const d of [10, 30, 60]) for (let s = 1; s <= 6; s++) { const R = duel({ d, seed: s, secs: 9 }), P = R.P; const t0 = R.first; if (t0 === null) continue;
    for (const q of R.shots) { if (q.t - t0 > warnFor(.5, d) - .02) break; warnN++; if (q.hit) early++; const a = Math.atan2(-(q.x - P.x), -(q.z - P.z)), off = Math.abs(((a - P.yaw + 9 * Math.PI) % (2 * Math.PI)) - Math.PI); if (off < .9 || Math.hypot(q.x - P.x, q.z - P.z) < 3) inView++; }
    const m = R.shots.find(q => q.meant); if (m && gap[d]) gap[d].push(m.t - t0); }
  check(early === 0, 'no round in the time of warning hits', `${early} of ${warnN}`); check(inView / warnN >= .8, 'you face him: at least 8 of 10 of those rounds land where you look', `${(inView / warnN * 100).toFixed(0)} %`);
  check(med(gap[60]) > med(gap[10]) + .5, 'the warning lasts longer far off', `first round that may hit after ${med(gap[10]).toFixed(2)} s at 10 m, ${med(gap[60]).toFixed(2)} s at 60 m (rule: ${warnFor(.5, 10).toFixed(2)}, ${warnFor(.5, 60).toFixed(2)})`);
});

run('settle', () => {
  // Rule 4 and aim-real 7.3: the longer he has you, the better, but never perfect. Share of hits of the rounds 5 to 10 s after the first, standing in the open.
  const want = { guard: { 10: 96, 50: 31, 100: 11 }, officer: { 10: 100, 50: 52, 100: 25 }, volunteer: { 10: 66, 50: 9, 100: 3 }, sentry: { 10: 100, 50: 61, 100: 32 }, walker: { 10: 83, 50: 17, 100: 5 } }, out = [];
  let ok = true; for (const k of Object.keys(want)) { const cells = []; for (const d of [10, 50, 100]) { let h = 0, n = 0; for (let s = 1; s <= 5; s++) { const R = duel({ kind: k, d, seed: s, secs: 19, n: 1 }); for (const q of R.shots) if (R.first !== null && q.t > R.first + 4 && q.meant) { n++; if (q.hit) h++; } } const got = n ? h / n * 100 : NaN, ref = want[k][d]; cells.push(`${d}m ${got.toFixed(0)}/${ref}`); if (!(Math.abs(got - ref) <= Math.max(15, ref * .45)) && n > 8) ok = false; } out.push(`${k}: ${cells.join(' ')}`); }
  check(ok, 'settled hit share of rounds that may hit lies near aim-real.md 7.3 (got/reference %)', out.join('; '));
});

run('walk', () => {
  // Rule 7: the aim walks, it is not diced. Neighbouring rounds of one burst are alike, and a burst begins at one side and comes in.
  const R = duel({ d: 40, secs: 14, seed: 3 }), L = R.shots.filter(q => !q.short && Math.abs(q.lat) < 6), pairs = []; for (let i = 1; i < L.length; i++) if (L[i].t - L[i - 1].t < .2) pairs.push([L[i - 1].lat, L[i].lat]);
  const ma = mean(pairs.map(p => p[0])), mb = mean(pairs.map(p => p[1])), cov = mean(pairs.map(p => (p[0] - ma) * (p[1] - mb))), sa = Math.sqrt(mean(pairs.map(p => (p[0] - ma) ** 2))), sb = Math.sqrt(mean(pairs.map(p => (p[1] - mb) ** 2))), r = cov / (sa * sb);
  check(pairs.length > 8 && r > .4, 'one round is like the round before it', `correlation ${r.toFixed(2)} over ${pairs.length} pairs (dice: 0)`);
});

run('many', () => {
  // Rule 5 and 6: one may mean it on easy, two on normal, three on hard, wherever they stand; who stands nearer than 7.5 m always.
  for (const [D, want] of [[.2, 1], [.5, 2], [.95, 3]]) { let worst = 0; for (let s = 1; s <= 3; s++) { const R = duel({ n: 6, d: 35, D, seed: s, secs: 12, spread: .35 }); for (const q of R.meant) { const who = new Set(R.meant.filter(m => m.t > q.t - 1 && m.t <= q.t).map(m => m.u)); worst = Math.max(worst, who.size); } }
    check(worst <= want, `${D < .35 ? 'easy' : D < .75 ? 'normal' : 'hard'}: six guards, at most ${want} mean it within any second`, `most ${worst}`); }
  const one = [], six = []; for (let s = 1; s <= 6; s++) { const a = duel({ n: 1, d: 30, seed: s, secs: 10 }), b = duel({ n: 6, d: 30, seed: s, secs: 10, spread: .3 }); one.push(a.hits); six.push(b.hits); }
  check(mean(six) < mean(one) * 4, 'six guards are not six times as deadly as one', `hits in 10 s: one ${mean(one).toFixed(1)}, six ${mean(six).toFixed(1)}`);
});

run('runner', () => {
  // Rules 8, 9 and aim-real 7.7.3: running across is safer than running straight at him; zigzag with a turn every .6 s costs a guard a third of his hits at 50 m.
  const share = (move, win = 99) => { let h = 0, n = 0; for (let s = 1; s <= 12; s++) { const R = duel({ d: 50, move, seed: s, secs: 12 }); for (const q of R.shots) if (q.meant && q.t < R.first + win) { n++; if (q.hit) h++; } } return n ? h / n : NaN; };
  const across = share('across'), zig = share('zig'), stand = share('stand'), toward = share('toward', 4), stand4 = share('stand', 4);          // running at him: the first 4 s of fire, while he is still 30 m off
  check(across < stand * .8 && toward > stand4 * .8, 'across is safer than standing; straight at him saves nothing', `hit share of rounds that may hit: across ${(across * 100).toFixed(0)} %, standing ${(stand * 100).toFixed(0)} %; first 4 s: toward ${(toward * 100).toFixed(0)} %, standing ${(stand4 * 100).toFixed(0)} %`);
  check(zig <= stand * .67, 'a turn every .6 s costs him at least a third of his hits', `zigzag ${(zig * 100).toFixed(0)} % against ${(stand * 100).toFixed(0)} % standing`);
  // A machine leads you exactly from its last picture: stop dead and its rounds go on ahead of you; a man's do not.
  const ahead = kind => { const a = []; for (let s = 1; s <= 6; s++) { const R = duel({ kind, d: 30, move: 'stop', stopAt: 5, seed: s, secs: 6.2 }); for (const q of R.shots) if (q.t > 5.05 && q.t < 5.6 && q.seesNow) a.push(q.along); } return mean(a); };
  const m = ahead('sentry'), g = ahead('guard'); check(m > g, 'stop dead: the machine fires where you would have been', `mean miss in the half second after the stop: sentry ${m.toFixed(2)} m, guard ${g.toFixed(2)} m`);
});

run('part', () => {
  // Rule 10: he aims at what shows. Crouched behind a 1 m wall only your head shows: the aim goes there, and nothing goes into the wall on purpose.
  const ys = []; let into = 0, n = 0; for (let s = 1; s <= 5; s++) { const R = duel({ d: 30, stance: .3, wall: true, seed: s, secs: 12 }); for (const q of R.shots) if (q.meant) { n++; ys.push(q.y); if (q.y < WALL) into++; } }
  check(n > 5 && med(ys) > WALL && into <= n * .25, 'behind a low wall he aims at the head that shows', `middle of meant rounds ${med(ys).toFixed(2)} m over the ground, ${into} of ${n} below the top of the wall`);
});

run('vanish', () => {
  // Rule 12: you vanish behind a trunk. Fire ends within 5 s; whoever keeps watching looks where you were, not where you are.
  let worst = 0, peeked = 0, n = 0; for (let s = 1; s <= 20; s++) { let lastT = 0, lookErr = 0; const R = duel({ d: 35, seed: s, secs: 13, hideAt: 5, slip: true, each: (t, P, Rr) => { if (t > 6.5 && t < 6.6) { const u = Rr.us[0], a = Rr.B.aim.look(u, { x: 0, z: 0 }); lookErr = Math.hypot(a.x - P.x, a.z - P.z); } } });
    for (const q of R.shots) if (q.t > 5) lastT = q.t; worst = Math.max(worst, lastT ? lastT - 5 : 0); n++; if (lookErr > 1) peeked++; }
  check(worst <= 5.1, 'after you vanish nobody fires longer than 5 s', `last round ${worst.toFixed(1)} s after`); check(peeked >= n * .8, 'he looks at the place you went, not where you crept to', `${peeked} of ${n} more than a metre off you`);
});

run('waiter', () => {
  // Rule 12 with the planner on: four guards, you go to ground and crawl away. One stays, silent, his gun on where you went in; he does not follow you with it.
  let got = 0, onPlace = 0, quiet = 0, n = 0; for (let s = 1; s <= 6; s++) { let w = null, e = 0, fired = 0; const R = duel({ n: 4, d: 40, seed: s, secs: 24, spread: .6, hideAt: 6, slip: true, plan: true, each: (t, P, Rr) => { const u = Rr.us.find(q => q.job?.type === 'ambush'); if (u && !w) { w = u; e = Math.hypot(u.job.face.x - P.x, u.job.face.z - P.z); } if (w && w.out.fire && !w.sees) fired++; } });
    n++; if (w) { got++; if (e > 1.5) onPlace++; if (!fired) quiet++; } }
  check(got >= n * .6, 'one of them waits at the place', `${got} of ${n} evenings`); check(onPlace === got && quiet === got, 'his gun is on where you went in, not on you, and he does not fire blind', `${onPlace} off you, ${quiet} silent, of ${got}`);
});

run('friend', () => {
  // Rule 15: never through a friend. A friend half way, a little to the side: no round passes within .6 m of him.
  let close = 0, n = 0; for (let s = 1; s <= 5; s++) { const o = { d: 30, friend: true, seed: s, secs: 8 }; const R = duel(o), f = o.friendU, u = R.us[0]; for (const q of R.shots) { n++; const dx = q.x - u.x, dz = q.z - u.z, l = Math.hypot(dx, dz), t = ((f.x - u.x) * dx + (f.z - u.z) * dz) / l; if (t > 0 && t < l && Math.abs((f.x - u.x) * dz - (f.z - u.z) * dx) / l < .6) close++; } }
  check(close === 0, 'no round passes a friend in the line', `${close} of ${n}`);
});

run('decoy', () => {
  // Rule 16: a machine that has lost you takes the warm decoy beside your hiding place for you, and keeps to it; a man does not fire at it.
  const shotsAt = (kind) => { let at = 0, all = 0; for (let s = 1; s <= 4; s++) { const R = duel({ kind, d: 30, seed: s, secs: 11, hideAt: 4, decoy: { x: -650 + 4, z: -650 } }); for (const q of R.shots) if (q.t > 5) { all++; if (Math.hypot(q.x - (-646), q.z - (-650)) < 3.5) at++; } } return [at, all]; };
  const m = shotsAt('sentry'), g = shotsAt('guard'); check(m[0] > 0 && m[0] >= m[1] * .5, 'the sentry fires at the warm decoy', `${m[0]} of ${m[1]} rounds after you hid`); check(g[0] <= g[1] * .2, 'a guard does not', `${g[0]} of ${g[1]}`);
});

run('spoil', () => {
  // Rule 19 and 11: dark, smoke and a lamp in his eyes spoil it; a hit throws him off. Hits in 10 s, standing at 30 m.
  const hits = o => { let h = 0; for (let s = 1; s <= 6; s++) h += duel({ d: 30, seed: s, secs: 10, ...o }).hits; return h / 6; };
  const base = hits({ d: 50 }), dark = hits({ d: 50, dark: true }), smoke = hits({ smoke: { x: -650, z: -650 - 15 } });
  let kicked = 0; for (let s = 1; s <= 6; s++) { const R = duel({ d: 30, seed: s, secs: 10, each: (t, P, Rr) => { if (Math.abs(t % 1.5) < DT && t > 2) Rr.brain.hit(Rr.us[0], { damage: 8 }); } }); kicked += R.hits; } kicked /= 6;
  check(dark < base * .75, 'the dark, beyond the reach of his lamp (50 m)', `${base.toFixed(1)} hits by day, ${dark.toFixed(1)} at night`); check(smoke < base * .75, 'smoke between you', `${smoke.toFixed(1)}`); check(kicked < base * .75, 'hit every 1.5 s, he shoots worse', `${kicked.toFixed(1)}`);
});

run('truth', () => {
  // Rule 20 and BRAIN's rule: only sense.js reads the true player. In the aim and the firing there is no word of B.player.
  const f = p => readFileSync(new URL('../src/brain/' + p, import.meta.url), 'utf8'), sq = f('squad.js'), a = sq.indexOf('function shoot('), b = sq.indexOf('const lk =', a);
  const leaks = ['aim.js'].filter(p => /B\.player|\.player\b/.test(f(p))).concat(/B\.player/.test(sq.slice(a, b)) ? ['squad.js shoot()'] : []), arrest = /P\.yaw|P\.aim/.test(f('arrest.js').split('A.sees')[1].split('\n')[0]);
  check(!leaks.length && !arrest, 'aiming, firing and the "he points a gun at me" check read only what the body saw', leaks.join(' ') + (arrest ? ' arrest.sees' : ''));
});

run('cost', () => {
  // Cheap: 40 bodies in a fight, the aim's share of a picture.
  // Processor time of this thread (tools/enemy/clock.mjs), so a busy machine does not count; the clock's own cost is taken off.
  const R = duel({ n: 40, d: 40, secs: 6, spread: .12, kind: ['guard', 'officer', 'volunteer', 'sentry', 'walker'] }), A = R.B.aim; let t = 0, calls = 0, frames = 0; const keep = {}; for (const k of ['point', 'ready', 'frame', 'pick', 'look', 'fired']) { keep[k] = A[k]; A[k] = (...q) => { const s = threadMs(); const r = keep[k](...q); t += threadMs() - s; calls++; return r; }; }
  let e = threadMs(); for (let i = 0; i < 2000; i++) { const s = threadMs(); threadMs(); } const self = (threadMs() - e) / 4000;
  const P = R.P; let firing = 0; for (let i = 0; i < 300; i++) { R.brain.update(DT, P); for (const u of R.brain.units) { R.brain.step(u, DT, null); if (u.out.fire) firing++; } frames++; }
  const per = (t - calls * self) / frames; check(per < .15, '40 bodies in a fight: aim under .15 ms a picture', `${per.toFixed(3)} ms of processor (${(calls / frames).toFixed(0)} calls and ${(firing / frames).toFixed(1)} rounds a picture)`);
});

// ---------------------------------------------------------------- the table of encounters (--table)
if (TABLE) {
  console.log('\nTABLE: seconds to the first round (from the moment you stand in view), share of rounds that hit, seconds to the first hit. Median of 8 encounters, 14 s each, normal.');
  const ref = { guard: '7.3: after 5 s 96/60/31/11 % at 10/25/50/100 m; games: 1 guard 30 m first hit 2.7 s', officer: '7.3: 100/84/52/25 %', volunteer: '7.3: 66/27/9/3 %', sentry: '7.3: 100/92/61/32 %; sign 5 s with a rider', walker: '7.3: 83/41/17/5 %' };
  const cases = [['open, standing', {}], ['running across', { move: 'across' }], ['zigzag', { move: 'zig' }], ['head over a low wall', { stance: .3, wall: true }], ['crouched behind it', { stance: .5, wall: true }], ['smoke between', { smokeK: true }], ['night, no lamp', { dark: true }]];
  for (const k of Object.keys(KINDS)) { console.log(`\n${k}   (reference: ${ref[k]})`); console.log('  case                     ' + [10, 30, 60, 100].map(d => `${d} m: first  hits  1st hit`.padEnd(26)).join('')); for (const [name, o] of cases) { let line = '  ' + name.padEnd(25); for (const d of [10, 30, 60, 100]) { const f = [], h = [], fh = []; let hr = 0, rr = 0; for (let s = 1; s <= 8; s++) { const R = duel({ kind: k, d, seed: s, secs: 14, ...o, smoke: o.smokeK ? { x: -650, z: -650 - d * .5 } : undefined }); if (R.first !== null) f.push(R.first); if (R.firstHit !== null) fh.push(R.firstHit); hr += R.hits; rr += R.rounds; } line += `${med(f).toFixed(1).padStart(5)}  ${rr ? (hr / rr * 100).toFixed(0).padStart(3) : '  -'} % ${fh.length ? med(fh).toFixed(1).padStart(5) + (fh.length < 8 ? `(${fh.length})` : '   ') : '    -   '}`.padEnd(26); } console.log(line); } }
  console.log('\n  (n) = only n of 8 encounters had a hit at all in 14 s; the median is of those.');
}
console.log(bad ? `\n${bad} FAILED` : '\nall passed'); process.exit(bad ? 1 : 0);
