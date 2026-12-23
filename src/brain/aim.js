// How each kind of enemy aims: what it shoots at, how it follows it, how the muzzle settles, and what it shows before it is dangerous.
// A game rule set, made to feel fair and readable; nothing here is about real weapons. Numbers and their sources: wiring/ENEMIES.md.
//
// Nothing in this file knows where the player really is. It works from u.seen (what this body's own senses wrote, sense.js), from
// u.know and W.target (what it was told), and asks sense.js which part of the body shows (S.parts). Whatever fools the eyes fools the aim.
//   follower  a glance now and then; between glances the picture runs on along a straight line. People lead by skill, machines exactly,
//             but from an old picture: stop, turn back or let a deer cross, and a machine fires at the place you would have been.
//   muzzle    70 % a slow sway that starts at one side of you and swings in, 30 % a small throw for each round, and a climb in each burst.
//   fairness  every kind shows a sign before its first round; the first rounds of an engagement land where you can see them;
//             only one, two or three may mean it at the same moment (easy, normal, hard); the others hit the world round you.
import { clamp, dist, lerp, wrap, yawTo, hash } from './util.js';

// sign: s between "ready" and the first round (his tell). glance: s between two looks at you. lead: share of the right lead he takes.
// base, open: spread in rad when settled and at the first moment; tau: s to settle. turn: rad/s; over: overshoot of a turn, rad.
// climb: rad each round lifts the muzzle; back: s until it is gone. burst: rounds [min, max]; gap: s between rounds; rest: s between bursts.
// hold: s he keeps expecting you where you would come out; coast: s a lost picture is run on. high: m too high while unsettled.
// kneel: spread when he kneels; walk: spread while he moves; gate: rad off the line at which he still pulls the trigger.
const PERSON = { person: true, sign: .7, glance: .25, lead: .6, base: .0075, open: .042, tau: 2, turn: 3.5, over: 0, climb: .0025, back: .3, burst: [2, 4], gap: .115, rest: 1, hold: 1.5, coast: 1.5, high: 0, kneel: .87, walk: 1.8, gate: .22 };
const MACHINE = { person: false, sign: 2, glance: .1, lead: 1, base: .005, open: .022, tau: 1.2, turn: 1.05, over: .14, climb: .0006, back: .15, burst: [7, 7], gap: .1, rest: 1.15, hold: 4, coast: 2, high: 0, kneel: 1, walk: 1.3, gate: .07 };
export const PROFILE = {
  guard: { ...PERSON, name: 'guard' },
  officer: { ...PERSON, name: 'officer', sign: .6, glance: .15, lead: .85, base: .0055, open: .030, tau: 1.5, climb: .0018, burst: [2, 3], rest: 1.3 },
  volunteer: { ...PERSON, name: 'volunteer', sign: 1.2, glance: .5, lead: .2, base: .013, open: .060, tau: 3, turn: 2.4, climb: .004, burst: [3, 5], rest: 1.1, hold: .8, coast: .8, high: .35 },
  sentry: { ...MACHINE, name: 'sentry' },
  walker: { ...MACHINE, name: 'walker', sign: .5, base: .010, open: .050, tau: 2.5, turn: 1.6, over: .12, climb: .0026, back: .35, burst: [2, 3], gap: .115, rest: 1.3, hold: 2, coast: 1.6, walk: 2.2, gate: .09 },
  drone: { ...MACHINE, name: 'drone', sign: 2.5, base: .018, open: .050, tau: 2, turn: 2.1, over: .1, climb: .004, back: .4, burst: [2, 3], gap: .12, rest: 1.6, hold: 0, coast: 1.5, walk: 3, gate: .1 },
};
export function profileOf(u) {
  if (u.K.person) return u.kind === 'officer' ? PROFILE.officer : u.kind === 'tech' || (u.nerve ?? .5) < .35 || (u.tired || 0) > .6 ? PROFILE.volunteer : PROFILE.guard;
  return u.kind === 'sentry' ? PROFILE.sentry : u.K.fly ? PROFILE.drone : PROFILE.walker;
}
// Difficulty (aim-real.md 7.3): hard = spread x.75 and times x.8, easy = x1.35 and x1.25. Never no sign, only a shorter one (aim-games.md, not to do 10).
export const wideBy = D => D < .5 ? lerp(1.35, 1, D * 2) : lerp(1, .75, D * 2 - 1), slowBy = D => D < .5 ? lerp(1.25, 1, D * 2) : lerp(1, .8, D * 2 - 1);
// Rule 3, after Call of Duty 4: the warning is a TIME that grows with distance. Easy 1.2 + .03 d, normal .8 + .015 d, hard .4 + .01 d.
export const warnFor = (D, d) => D < .5 ? lerp(1.2, .8, D * 2) + d * lerp(.03, .015, D * 2) : lerp(.8, .4, D * 2 - 1) + d * lerp(.015, .01, D * 2 - 1);
// Rule 5, after Crysis' quota and Half-Life 2: so many may mean it at the same moment.
export const mayHit = D => D < .35 ? 1 : D < .75 ? 2 : 3;

// Everything one body keeps about its aim, in one shape for all (see kinds.js Unit).
export class Aim {
  constructor() {
    this.p = PROFILE.guard; this.ex = 0; this.ey = 0; this.ez = 0; this.vx = 0; this.vz = 0; this.et = -99; this.gT = -99; this.turned = 0;
    this.sx = 0; this.sy = 0; this.swT = -99; this.side = 1; this.sides = 0; this.climb = 0; this.shake = 0; this.shakeT = -99; this.dazzle = -99;
    this.missUntil = -99; this.last = -99; this.sign = -99; this.signT = -99; this.n = 0; this.token = false; this.engT = -99; this.meant = false;
    this.partY = 0; this.partN = 3; this.partHead = false; this.partT = -99; this.decoy = null; this.youT = -99; this.w = 0; this.lat = 0; this.ver = 0; this.freeT = -99; this.stepOn = -99; this.sdx = 0; this.sdz = 0;
  }
}
const SAY = {
  guard: ['There! Drop it!', 'Contact! I have him!', 'Right there! Hands!', 'Got you. Down! Get down!'],
  officer: ['On him. Fire.', 'Target, my front. Take him.', 'I have him. Engage.'],
  volunteer: ['There, there he is! I see him!', 'Hey! HEY! Stop!', 'Oh God, he is right there!'],
};

export function createAim(B) {
  const { units, W, world, mem, talk } = B, rand = B.rand, now = () => B.clock, D = () => B.skill ?? B.difficulty, mk = { x: 0, y: 0, z: 0 };
  let tokT = 0, pause = -99, chief = false; const holders = [];
  const gauss = () => { let a = 0; while (!a) a = rand(); return Math.sqrt(-2 * Math.log(a)) * Math.cos(6.283185307 * rand()); };
  const lag = u => u.K.person ? 0 : (u.tele ? (1 - clamp(u.tele.link ?? 1)) * .5 : 0) + (u.jammed > 0 ? .3 : 0);     // a machine sees through its link; a jammer makes it late
  function attach(u) { if (!u.aim) u.aim = new Aim(); u.aim.p = profileOf(u); return u.aim; }

  // ---- the sign (rule 1): before the first round of an engagement he shows it, each kind in its own way, and the time is kept
  function ready(u, d) {
    const A = u.aim || attach(u); A.engT = now();
    if (now() - A.last > 3 && now() - A.signT > 3 + A.p.sign) {          // a new engagement: nothing fired at you for three seconds
      A.p = profileOf(u); A.n = 0; A.signT = now(); let s = A.p.sign * slowBy(D());
      if (u.tele && now() - (u.warned ?? -99) < 40) s = Math.max(.3, s - (now() - u.warned));          // a ridden machine already gave its warning (machines.js, teleop warn)
      A.sign = now() + s; tell(u, A, s);
    }
    return now() >= A.sign;
  }
  function tell(u, A, s) {
    if (u.K.person) { u.out.aim = 1; if (u.sees) talk.mutter(u, talk.pick(SAY[A.p.name] || SAY.guard), 'sign', 45); B.emit('aimSign', { unit: u, kind: A.p.name, secs: s }); }
    else B.emit('aiming', { unit: u, secs: s, kind: A.p.name });          // lamp, motor and voice of the machine: ROBOTS, AUDIO
  }

  // ---- the follower (rules 8, 9): a glance at the mark now and then, a straight line in between
  function glance(u, A, t, d) {
    if (now() - A.gT < A.p.glance * slowBy(D()) + lag(u) && A.et > -50) return;
    A.gT = now(); if (t.t <= A.et && A.et > -50) return;
    const vx = t.vx || 0, vz = t.vz || 0, s0 = Math.hypot(A.vx, A.vz), s1 = Math.hypot(vx, vz);
    A.turned = s0 > 1.2 && s1 > 1.2 && (A.vx * vx + A.vz * vz) / (s0 * s1) < .5 ? 1 : A.turned * .6;          // he turned since the last glance: wrong for a moment (Quake III x.7)
    // One picture is a guess; he keeps a little of the last ones (a machine more: it filters, a person jumps to what he sees). Not across a turn, nor after a gap.
    const keep = now() - A.et < .6 && !(A.turned > .9) ? (A.p.person ? .25 : .55) : 0, age = (t.t ?? now()) - A.et;
    A.ex = lerp(t.x, A.ex + A.vx * age, keep); A.ez = lerp(t.z, A.ez + A.vz * age, keep); A.ey = t.y ?? 0; A.vx = lerp(vx, A.vx, keep * .6); A.vz = lerp(vz, A.vz, keep * .6); A.et = t.t ?? now();
    if (u.sees && d < 160 && now() - A.partT > .3) { const q = B.senses.parts?.(u); if (q) { A.partY = q.y; A.partN = q.n; A.partHead = q.head; A.partT = now(); } }          // rule 10
  }
  // Where he puts the middle of his aim: the picture run on, plus the lead his skill gives him for the flight of the round.
  function where(u, A, d, out) {
    const p = A.p, age = clamp(now() - A.et, 0, u.sees ? .8 : p.coast), lead = (age + d / 600 + .06) * p.lead;
    out.x = A.ex + A.vx * lead; out.z = A.ez + A.vz * lead; return out;
  }
  // Where his eyes and gun go while he fights: on you while he sees you; for a moment after, where you would come out (rule 12, aim-real 7.2.4).
  function look(u, out = mk) {
    const s = u.seen, A = u.aim, gone = now() - s.t; out.x = s.x; out.z = s.z; out.y = s.y;
    if (A?.decoy && !u.sees) { out.x = A.decoy.x; out.z = A.decoy.z; return out; }          // the machine looks at what it took for you
    if (!A || u.sees || gone > A.p.hold) return out;
    const a = Math.min(gone, A.p.hold), v = Math.hypot(s.vx || 0, s.vz || 0), m = Math.min(5, v * a) / (v || 1); out.x = s.x + (s.vx || 0) * m; out.z = s.z + (s.vz || 0) * m; return out;
  }

  // ---- how wide: spread in rad for the next round (rules 4, 11, 18, 19)
  function cone(u, A, d, t, mv) {
    const p = A.p, Dv = D(); let c = (p.base + p.open * Math.exp(-u.onTarget / (p.tau * slowBy(Dv)))) * wideBy(Dv);
    c *= 1 + Math.hypot(t.vx || 0, t.vz || 0) * (p.person ? .08 : .03);          // a runner: SAIN x.8 moving, x.66 sprinting
    if (mv > .3) c *= p.walk; else if (p.person && u.out.crouch > .5) c *= p.kneel;          // S.T.A.L.K.E.R. posture, OpenXcom kneeling
    if (p.person) { c *= 1 + .5 * (u.fear || 0) + .1 * (u.tired || 0); const L = world.light?.() ?? .8; if (L < .3 && !u.lamp && !u.tubes) c *= 1.4; if (!W.relay) c *= 1.15; if (!chief) c *= 1.3; }
    if ((u.seesOpen ?? 1) < .7) c *= 1.3;                                          // half hidden, smoke, leaves
    if (now() < A.dazzle) c *= 3;                                                  // a lamp in his eyes
    const kick = A.shake * clamp(1 - (now() - A.shakeT) / (p.person ? u.kind === 'officer' ? .5 : 1.2 : .4)); c *= 1 + 3 * kick;          // he was hit: Tarkov .3 to 1.8 s
    c *= 1 + .8 * A.turned; c += (u.suppressed || 0) * .02 + (u.style?.cone || 0);
    if (!u.K.person && u.tele?.op?.late) c *= 1.15;
    return c;
  }

  // ---- one round: writes o.aimPoint, o.pitch. t: the mark {x,y,z,vx,vz,t,face,veh}. blind: at a place, not at a person he sees.
  function point(u, t, d, mv, blind) {
    const A = u.aim || attach(u), p = A.p, o = u.out; glance(u, A, t, d); where(u, A, d, mk);
    const start = u.burst <= 0 || now() - A.last > p.rest * 1.6, dt = clamp(now() - A.swT, 0, 2); A.swT = now();
    const k = Math.exp(-dt / .6), q = Math.sqrt(1 - k * k); A.sx = A.sx * k + q * gauss(); A.sy = A.sy * k + q * gauss(); A.climb *= Math.exp(-dt / p.back);
    if (start) { const s = A.sides >= 2 ? -A.side : rand() < .5 ? -1 : 1; A.sides = s === A.side ? A.sides + 1 : 1; A.side = s; A.sx = s * (1.3 + rand() * .6); A.climb = 0; }          // Halo CE: every burst walks in from one side
    if (A.n === 0) A.missUntil = now() + warnFor(D(), d);                         // rule 3: the time of warning begins with the first round
    const c = cone(u, A, d, t, mv), body = !blind && A.partT > now() - 1.5 ? A.partY : (t.y ?? world.height(t.x, t.z) + 1.5) - .35;
    let lat = c * d * (.84 * A.sx + .55 * gauss()), ver = c * d * .7 * (.84 * A.sy + .55 * gauss()) + A.climb * d + p.high * Math.exp(-u.onTarget / p.tau);
    if (!p.person && A.partN > 1 && !blind) ver *= .8;                            // a machine: the middle of the shape
    if (blind) lat += (rand() - .5) * 1.6;
    const dx = mk.x - u.x, dz = mk.z - u.z, l = Math.hypot(dx, dz) || 1, rx = -dz / l, rz = dx / l, warn = now() < A.missUntil || A.n < 3;          // a time, and never fewer than three rounds
    let x = mk.x, z = mk.z, y = body; A.meant = !blind && !warn && A.token && now() > pause && (!A.partHead || now() - A.partT > .3);
    const veh = t.veh || 0, ring = veh > 2 ? lerp(.5, 3, clamp(veh / 15)) : 0;     // a car: the faster, the wider the ring (Half-Life 2 helicopter)
    if (warn) {                                                           // rule 2: the first rounds miss where you SEE them (Half-Life 2 Hunter)
      const i = Math.min(2, A.n), sp = Math.hypot(t.vx || 0, t.vz || 0), across = sp > 2 && Math.abs(((t.vx || 0) * dx + (t.vz || 0) * dz) / (sp * l)) < .7, faces = t.face !== undefined && Math.abs(wrap(yawTo(t, u) - t.face)) < .9;
      if (blind) { const f = [1.4, .9, .6][i] * A.side; x += rx * f; z += rz * f; y = body + 1.5 + i * .2; }          // at a place he cannot see: over it, a crack over your head (he does not know where you are, so beside it would be a guess)
      else if (across) { const f = 1.4 + i * .5; x = mk.x + (t.vx || 0) / sp * f; z = mk.z + (t.vz || 0) / sp * f; y = world.height(x, z) - .05; }          // over the path ahead of you
      else if (faces) { const f = [.7, .8, .9][i]; x = u.x + dx * f; z = u.z + dz * f; y = world.height(x, z) - .05; }          // into the ground in front of you
      else { const f = [2.7, 1.8, 1.3][i] * A.side; x += rx * f; z += rz * f; y = body - .2; }          // beside you, coming nearer (Hunter: 2.7, 1.8, .9 m; the last widened by what his picture of you is off)
      lat = ver = 0;
    } else if (!A.meant && !blind) {                                                // no place to hit: the world round you (Barriales; Crysis)
      const min = Math.max(.7 + rand() * .7, ring); if (Math.abs(lat) < min) lat = (lat ? Math.sign(lat) : A.side) * min; if (Math.abs(ver) > 1.2) ver = Math.sign(ver) * 1.2;
    } else if (ring && Math.abs(lat) < ring) lat = (lat ? Math.sign(lat) : A.side) * ring;
    x += rx * lat; z += rz * lat; y += ver; A.lat = lat; A.ver = ver;
    o.aimPoint.x = x; o.aimPoint.y = y; o.aimPoint.z = z; o.pitch = Math.atan2(y - (u.y + (u.K.person ? 1.45 : u.K.eye || 1.1)), d);
    return A;
  }
  // After the trigger: the climb, the count, and a pause for everybody after a round that was meant and was close in his own picture.
  function fired(u) {
    const A = u.aim; A.n++; A.last = now(); A.climb += A.p.climb * (.7 + rand() * .6); u.warm = A.n;
    if (A.meant && Math.abs(A.lat) < .3 && Math.abs(A.ver) < .6) pause = now() + .4;          // Call of Duty 4: .3 to .7 s
  }
  const burstOf = u => { const b = (u.aim || attach(u)).p.burst; return b[0] + Math.floor(rand() * (b[1] - b[0] + 1)); };

  // ---- who may mean it (rule 5): every second, the one you face first, then those nearest to him in direction; nearer than 7.5 m always
  function frame(dt) {
    if ((tokT -= dt) > 0) return; tokT = 1; holders.length = 0; let face, ft = -99, fx = 0, fz = 0, had = false; chief = false;
    for (const u of units) if (u.kind === 'officer') { had = true; if (u.alive && !u.out_ && !u.tied) chief = true; } if (!had) chief = true;          // the officer: without him the others choose worse
    for (const u of units) { const A = u.aim; if (!A) continue; A.token = false; if (!u.alive || !u.sees || now() - A.engT > 1.5) continue; holders.push(u); if (u.seen.t > ft && u.seen.face !== undefined) { ft = u.seen.t; face = u.seen.face; fx = u.seen.x; fz = u.seen.z; } }
    if (!holders.length) return; let n = mayHit(D()); const from = { x: fx, z: fz }, off = u => face === undefined ? 0 : Math.abs(wrap(yawTo(from, u) - face));
    for (const u of holders) if (dist(u, u.seen) < 7.5) { u.aim.token = true; n--; }
    if (n <= 0) return; const rest = holders.filter(u => !u.aim.token).sort((a, b) => off(a) - off(b)); if (!rest.length) return;
    const first = rest[0], a0 = yawTo(from, first); first.aim.token = true; n--;
    rest.slice(1).sort((a, b) => Math.abs(wrap(yawTo(from, a) - a0)) - Math.abs(wrap(yawTo(from, b) - a0))).slice(0, Math.max(0, n)).forEach(u => { u.aim.token = true; });
  }

  // ---- what he fires at (rule 16): you, or what his sensor takes for you. He keeps it at least 1.2 s.
  // A warm decoy or a deer fools a machine that has lost you; a person is not fooled into firing by a hot spot (sense.js handles straw men).
  function pick(u, mark) {
    const A = u.aim || attach(u);
    if (u.sees) { if (A.decoy) { if (A.youT < -50) A.youT = now(); if (now() - A.youT < 1.2) return decoyMark(A.decoy); A.decoy = null; } return mark; }          // loyal for 1.2 s, then he sees it was you
    A.youT = -99; if (A.decoy && now() - A.decoy.seenT > 8) A.decoy = null;          // it did not move, did not fire back: after 8 s even a machine gives it up
    if (u.K.person || !u.K.thermal || mem.flareOff) return A.decoy ? decoyMark(A.decoy) : null;
    if (!A.decoy && now() - u.seen.t < 6) { for (const h of B.senses.hot || []) { if (!h.shape || now() - h.t > (h.life || 60)) continue; const d = Math.hypot(h.x - u.x, h.z - u.z); if (d > u.K.thermal || Math.hypot(h.x - u.seen.x, h.z - u.seen.z) > 9) continue;
      if (h.shape === 'deer' && hash(u.id + ':' + Math.round(h.t)) % 10 >= 4) continue; if (world.sight(u.x, u.y + 1.2, u.z, h.x, world.height(h.x, h.z) + .8, h.z, true) > .5) continue; A.decoy = h; h.seenT = now(); break; } }
    return A.decoy ? decoyMark(A.decoy) : null;
  }
  const dm = { x: 0, y: 0, z: 0, vx: 0, vz: 0, t: 0, face: undefined, veh: 0 }, decoyMark = h => { dm.x = h.x; dm.z = h.z; dm.y = world.height(h.x, h.z) + .9; dm.t = now(); return dm; };

  // ---- a turret's turn: a top speed, and it runs past and comes back (rule 18). Only for machines that no person or WARDEN steers through teleop.
  function slew(u, want, dt) {
    const A = u.aim || attach(u), p = A.p, e = wrap(want - u.yaw); A.w += (e * 26 - A.w * 7.5) * dt; A.w = clamp(A.w, -p.turn, p.turn); return wrap(u.yaw + A.w * dt);
  }
  // He was hit, or a lamp is in his eyes (rule 19).
  function kick(u, k = 1) { const A = u.aim || attach(u); A.shake = Math.min(1, k); A.shakeT = now(); A.sign = Math.max(A.sign, now() + (u.K.person ? u.kind === 'officer' ? .3 : .6 : .2)); }
  function dazzle(u, secs = 1.5) { const A = u.aim || attach(u); A.dazzle = Math.max(A.dazzle, now() + secs); }
  return { attach, ready, point, fired, frame, pick, look, slew, kick, dazzle, burstOf, cone, PROFILE, get pause() { return pause; } };
}
