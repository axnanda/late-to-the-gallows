// Your own body. One plain description (`load.you`, saved with every loadout) becomes one set of numbers (`kit.now.body`, the same object as ctx.player.shape),
// and everything that a body changes reads it there: the walk, the load, the gun, blood and cold, what a watcher sees and what the ground keeps of you.
// Every field that is a factor is 1 for the middle man, so that he plays exactly as before. No body is best: what makes one thing easier makes another dearer, by the same few laws:
//   force grows with the cross-section of muscle, weight with the volume, so small people carry less and lift themselves better; heat leaves through the skin, so big people keep it and show it;
//   who is heavy presses deeper, stands firmer and falls harder. Sex and origin carry no number anywhere; lengths, widths and kilos do.
// Pure numbers: no three.js, no DOM. The names are those of wiring/SHAPE.md.
import { lerp, clamp } from './move.js'; import { measure } from '../people-shape.js';

// ---- the sliders: [least, middle, most, word, unit, step]
export const SLIDERS = {
  height: [1.52, 1.8, 2.03, 'Height', 'm', .01], weight: [-1, 0, 1, 'Fat', '', .05], muscle: [-1, 0, 1, 'Muscle', '', .05], age: [18, 35, 80, 'Age', 'years', 1], female: [0, 0, 1, 'Build', '', .05],
  shoulders: [-1, 0, 1, 'Shoulders', '', .05], chest: [-1, 0, 1, 'Chest', '', .05], belly: [-1, 0, 1, 'Belly', '', .05], hips: [-1, 0, 1, 'Hips', '', .05], legs: [-1, 0, 1, 'Legs', '', .05], arms: [-1, 0, 1, 'Arms', '', .05], neck: [-1, 0, 1, 'Neck', '', .05], hands: [-1, 0, 1, 'Hands', '', .05], feet: [-1, 0, 1, 'Feet', '', .05],
};
export const TRAIN = { sprint: 'Sprint', endurance: 'Endurance', strength: 'Strength', steady: 'Steadiness', climb: 'Climbing', quiet: 'Quiet feet', cold: 'Cold', pain: 'Pain' }, MOST = 6;
// Hours in a life. More of them behind you at fifty than at twenty; what a year gives after that, it takes elsewhere.
export const budget = age => Math.round(18 + (clamp(age, 18, 60) - 18) * .35);
const num = (v, a, m, b) => Number.isFinite(+v) && v !== null && v !== '' ? clamp(+v, a, b) : m;
// Anything in, a clean description out. Too much training is taken off the highest first.
export function tidyYou(y = {}) {
  y = y && typeof y === 'object' ? y : {}; const s = y.shape || {}, shape = {}; for (const k in SLIDERS) { const [a, m, b] = SLIDERS[k], v = num(s[k], a, m, b); if (Math.abs(v - m) > 1e-6) shape[k] = Math.round(v * 1e3) / 1e3; }
  const train = {}; for (const k in TRAIN) train[k] = Math.round(num(y.train?.[k], 0, 3, MOST)); let over = Object.values(train).reduce((a, b) => a + b, 0) - budget(shape.age ?? 35); while (over-- > 0) { let top = null; for (const k in train) if (!top || train[k] > train[top]) top = k; train[top]--; }
  const looks = {}; for (const k in y.looks || {}) if (['string', 'number', 'boolean'].includes(typeof y.looks[k])) looks[k] = typeof y.looks[k] === 'string' ? y.looks[k].slice(0, 40) : y.looks[k];
  return { name: String(y.name || '').slice(0, 24), shape, looks, train, left: !!y.left, sight: num(y.sight, .2, 1, 1), hearing: num(y.hearing, .2, 1, 1) };
}

// ---- measures in metres: people-shape.js, the same field that moves the skin and the clothes (MakeHuman, CC0), so that what you see and what you feel are one body
const MID = measure({}); export function sizes(shape = {}) { const o = measure(shape); o.leg = o.hip; o.reach = o.arm + o.hand * .55; return o; }

// ---- from the description to what it does. Each line says why.
const T = (v, k) => 1 + k * (v - 3), curve = (v, ...p) => { for (let i = 1; i < p.length; i++) if (v <= p[i][0]) return lerp(p[i - 1][1], p[i][1], clamp((v - p[i - 1][0]) / (p[i][0] - p[i - 1][0]))); return p[p.length - 1][1]; };
export function bodyOf(you) {
  const y = tidyYou(you), s = k => y.shape[k] ?? SLIDERS[k][1], m = sizes(y.shape), t = y.train, H = m.height / 1.8, age = s('age'), frame = s('shoulders') * .5 + s('chest') * .25 + s('hips') * .25;
  // Kilos: what is not fat grows with the square of the height (20.25 kg to the square metre in the middle man), and fat comes on top.
  const fat = clamp(.18 + (s('weight') > 0 ? .22 : .1) * s('weight') + (s('belly') > 0 ? .03 : .014) * s('belly'), .07, .45), lean = (65.6 / 3.24 + 1.2 * frame + (s('muscle') > 0 ? 3.8 : 3) * s('muscle')) * m.height ** 2, kg = lean / (1 - fat), M = kg / 80;
  const old = curve(age, [18, .94], [25, 1], [38, 1], [60, .87], [80, .62]), air = curve(age, [18, 1.05], [35, 1], [60, .8], [80, .6]), bone = curve(age, [18, 1], [45, 1], [80, .72]);
  // Force goes with the cross-section of the muscle: kilos of lean body over height.
  const force = lean / 65.6 / H * old, legs = force * T(t.sprint, .035) * T(t.strength, .02), strong = force * T(t.strength, .075), vo = air * T(t.endurance, .11);
  const leg = m.leg / MID.hip, arm = m.arm / MID.arm, reach = (m.reach + m.shoulder) / (MID.arm + MID.hand * .55 + MID.shoulder), foot = m.foot / MID.foot, hand = m.hand / MID.hand, wide = m.width / MID.width, waist = m.waist / MID.waist, chest = m.chest / MID.chest, deep = Math.max(waist, chest);
  const skin = (kg / 80) ** .425 * H ** .725, pad = 1 + 1.1 * (fat - .18), base = 69 * M;          // skin: surface of a body (Du Bois); pad: what the fat keeps in
  const B = { you: y, name: y.name, side: y.left ? -1 : 1, left: y.left, age, fat, frame, height: m.height, kg, m, tall: H, leg, arm, foot, hand, wide, deep };
  Object.assign(B, {
    // the space you take: standing, on bent knees, flat; where the eyes are; the round you need between two walls
    stand: [1.78 * H, 1.2 * lerp(1, H, .9), clamp(.56 * lerp(1, deep, .8), .5, .8)], eye: [1.66 * m.eye / MID.eye, 1.06 * lerp(1, m.eye / MID.eye, .9), .3 * lerp(1, deep, .5)], girth: clamp(.28 * (.55 * wide + .45 * waist), .235, .34), lean: clamp(.32 * m.eye / MID.eye, .25, .38),
    // legs. Nobody runs faster for being big: longer steps, slower turnover (Hill). Strength against weight decides, and the load is weighed against the man.
    legs, strong, vo, step: leg, load: M ** .4 * strong ** .6, power: legs / M,
    jump: clamp((legs / M * H) ** .5, .55, 1.25), ledge: 2.15 + (reach - 1) * (MID.arm + MID.hand * .55 + MID.shoulder), chestHigh: 1.35 * m.shoulder / MID.shoulder, pull: 112 * strong * T(t.climb, .06) - 80 * M, climb: clamp((strong / M) ** .5 * T(t.climb, .07) * (1 + .55 * (hand / H - 1)), .5, 1.5), balance: T(t.climb, .05),
    // hands: arms hold what they are strong enough for; long ones hold it farther out
    hold: clamp(strong ** 1.1 * T(t.steady, .05) / arm ** .8, .4, 2), sway: clamp(T(t.steady, -.075) * strong ** -.35 * arm ** .4 * curve(age, [18, 1.02], [35, 1], [55, 1.04], [80, 1.32]), .6, 1.8), recoil: clamp(M ** -.4 * strong ** -.3 / (1 + .55 * (hand / H - 1)), .62, 1.6), tuck: clamp(arm ** .9 * strong ** -.4, .7, 1.5), work: clamp(1 - .5 * (hand > 1 ? hand - 1 : (hand / H - 1) * .8) - Math.max(0, age - 60) * .006, .75, 1.08),          // small fingers find the knot and the wire sooner, big ones hold on harder (grip)
    grip: clamp(1 + .55 * (hand / H - 1), .9, 1.12), nod: clamp((MID.neck / m.neck) ** 1.6 * H ** .3, .75, 1.3),          // nod: how far a blast or a crash throws the head on its neck
    // what others notice
    noise: clamp(M ** .4 * T(t.quiet, -.075) * (foot / H) ** .4, .5, 1.9), quiet: T(t.quiet, -.075), size: H * lerp(1, Math.max(wide, waist * .92), .8) * (m.neck / MID.neck) ** .2, heat: skin / pad, scent: clamp(skin * (1 + .8 * Math.max(0, fat - .18)), .7, 1.5), foot, press: M / foot ** 2, shoe: Math.round((m.foot + .012) * 150), tread: m.foot + .025,
    // what you can take. Blood after Nadler: .3669 h3 + .0322 kg + .604 litres
    blood: clamp((.3669 * m.height ** 3 + .03219 * kg + .6041) / 5.32, .55, 1.7), dose: clamp(M ** -.7, .6, 1.6), lose: clamp(skin / M / pad ** 1.3, .55, 1.5), coldTrain: T(t.cold, -.09), cold: clamp(skin / M / pad ** 1.3 * T(t.cold, -.09), .4, 1.9), shock: clamp(M ** -.6 * (1 - .1 * frame), .55, 1.6), fall: clamp((legs * leg / M) ** .5 * (1 + .06 * frame) * bone, .6, 1.25), pain: T(t.pain, -.085), food: M ** .75,
    // senses
    sight: y.sight, hearing: y.hearing * curve(age, [18, 1.05], [35, 1], [80, .8]), glasses: !!y.looks.glasses && y.looks.glasses !== 'none',
    // a guard's coat is cut for a middling man: -1 it hangs on you like a sack, 1 it will not close
    jacket: clamp(((H - 1) / .07 + (Math.max(wide, waist) - 1) / .14) / 2 + .2 * Math.max(0, m.neck / MID.neck - 1) / .11, -1.6, 1.6), budget: budget(age), spent: Object.values(t).reduce((a, b) => a + b, 0),
  });
  B.thin = Math.min(B.girth, .287);          // with your shoulders turned: any door, slowly
  for (const k in B) if (typeof B[k] === 'number') B[k] = Math.round(B[k] * 1e3) / 1e3; B.look = { height: Math.round(m.height * 20) / 20, build: M / H ** 2 > 1.22 ? 'heavy' : M / H ** 2 < .86 ? 'thin' : 'middling', shoe: B.shoe }; return B;
}
// How the legs answer to a load: the old sums of kit.js for the middle man, for everybody else with his own weight and strength in them. kg on the back, feet kg on the feet.
export function goes(B, kg, feet, bulk) {
  const M = B.kg / 80, L = kg + 1.5 * feet - 1.5, P = B.legs, all = kg - feet + 4 * feet, big = .82 / (1 - B.fat); return {
    run: 6.6 * clamp((B.leg ** .8 * P * 69 / (69 * M + L) * (69 + L) / 69) ** .85, .55, 1.22) / (1 + .0145 * L), walk: 3.5 * Math.sqrt(B.leg) * clamp((P * (182 + kg) / (182 * M + kg)) ** .35, .75, 1.12) / (1 + .0055 * kg), crouch: 1.85 * clamp((P / M) ** .4 * B.leg ** .3, .65, 1.15) / (1 + .0055 * kg) * (1 - .02 * bulk), crawl: clamp((B.strong / M) ** .35 / B.deep ** .6, .6, 1.2),
    wind: 30 * B.vo / (big + .045 * all / B.load), rest: (14 * big + .25 * kg / B.load) / B.vo, accel: clamp((P / M) ** .6, .6, 1.3), jog: 35 * B.load, limit: 45 * clamp(B.load, .7, 1.45), pull: B.pull };
}
export const MIDDLE = bodyOf({});
// All of a face by name, so that nothing of the last one stays when another body is put on.
export const looksOf = (ctx, l) => { const o = { face: undefined, hair: undefined, hairColour: undefined, beard: undefined, skin: undefined, eyes: undefined, scar: undefined, freckles: undefined, glasses: undefined, paint: undefined, ...(l || {}) }; o.face ||= ctx.people?.LOOKS?.face?.[0]; return o; };

// ---- six ready ones to start from. None is the best; each opens some doors and shuts others.
export const READY = {
  plain: { name: 'The plain one', line: 'One metre eighty, eighty kilos. Fits every coat in the county.', shape: {}, train: {} },
  runner: { name: 'The runner', line: 'Ribs and lungs. Gone before they have turned round, cold as soon as he stops.', looks: { face: 'jun' }, shape: { height: 1.77, weight: -.8, muscle: -.15, legs: .5, age: 27, shoulders: -.3 }, train: { sprint: 5, endurance: 6, strength: 1, steady: 2, climb: 2, quiet: 3, cold: 1, pain: 1 } },
  logger: { name: 'The logger', line: 'Carries the 20 like a rake. The frost remembers every step.', looks: { face: 'cole', beard: 'full' }, shape: { height: 1.86, weight: .35, muscle: .85, shoulders: .8, chest: .6, hands: .7, feet: .5, age: 41 }, train: { sprint: 1, endurance: 4, strength: 6, steady: 3, climb: 1, quiet: 1, cold: 4, pain: 6 } },
  climber: { name: 'The climber', line: 'Sixty-six kilos and a grip. Walls are furniture; a machine gun is not.', looks: { face: 'reese' }, shape: { height: 1.66, weight: -.7, muscle: .3, arms: .6, age: 31, female: .8 }, train: { sprint: 2, endurance: 4, strength: 4, steady: 3, climb: 6, quiet: 2, cold: 1, pain: 1 } },
  hunter: { name: 'The old hunter', line: 'Sixty-eight, left-handed, one good ear. Knows where to put his feet.', looks: { face: 'dale' }, shape: { height: 1.74, weight: .15, muscle: -.2, belly: .35, age: 68 }, train: { sprint: 0, endurance: 3, strength: 2, steady: 6, climb: 1, quiet: 6, cold: 6, pain: 5 }, left: true, hearing: .7 },
  tall: { name: 'The tall one', line: 'Sees over the wall, and the wall is no use to him.', looks: { face: 'erik' }, shape: { height: 2.02, weight: -.1, muscle: .1, legs: .6, arms: .5, feet: .7, hands: .4, age: 33 }, train: { sprint: 4, endurance: 3, strength: 4, steady: 3, climb: 2, quiet: 2, cold: 3, pain: 2 } },
  small: { name: 'The small one', line: 'Goes where the cat goes. Every gun is a big gun.', looks: { face: 'joy' }, shape: { height: 1.53, weight: -.2, muscle: .1, shoulders: -.5, feet: -.1, hands: -.4, age: 29, female: 1 }, train: { sprint: 3, endurance: 4, strength: 3, steady: 3, climb: 4, quiet: 4, cold: 1, pain: 0 } },
};
for (const k in READY) READY[k] = { id: k, line: READY[k].line, ...tidyYou(READY[k]) };

// ---- where that body is, as capsules, for everything that can hit it. From stance, turn and lean alone, so it is the same in the tests and in the game.
// zone, r, then standing, crouched, flat: a (x right, y up, f ahead), b
const FORM = [
  ['head', .108, [[0, 1.6, .05], [0, 1.67, .05]], [[0, 1.02, .2], [0, 1.09, .2]], [[0, .26, .78], [0, .32, .8]]],
  ['chest', .165, [[0, 1.4, 0], [0, 1.2, 0]], [[0, .87, .12], [0, .68, .03]], [[0, .2, .55], [0, .19, .32]]],
  ['belly', .15, [[0, 1.12, 0], [0, .94, 0]], [[0, .6, -.02], [0, .44, -.08]], [[0, .17, .22], [0, .16, 0]]],
  ['armR', .056, [[.2, 1.4, .02], [.26, 1.14, .12]], [[.2, .87, .15], [.26, .62, .22]], [[.22, .2, .58], [.34, .08, .72]]], ['armR', .046, [[.26, 1.14, .12], [.1, 1.3, .34]], [[.26, .62, .22], [.1, .78, .46]], [[.34, .08, .72], [.12, .18, .95]]],
  ['armL', .056, [[-.2, 1.4, .02], [-.22, 1.16, .2]], [[-.2, .87, .15], [-.22, .62, .36]], [[-.22, .2, .58], [-.32, .08, .8]]], ['armL', .046, [[-.22, 1.16, .2], [-.03, 1.32, .5]], [[-.22, .62, .36], [-.03, .8, .62]], [[-.32, .08, .8], [-.05, .18, 1.1]]],
  ['legR', .088, [[.1, .9, 0], [.11, .48, .03]], [[.11, .42, -.06], [.15, .4, .34]], [[.11, .15, -.08], [.14, .1, -.48]]], ['legR', .062, [[.11, .48, .03], [.12, .08, -.02]], [[.15, .4, .34], [.15, .06, .2]], [[.14, .1, -.48], [.16, .08, -.88]]],
  ['legL', .088, [[-.1, .9, 0], [-.11, .48, .05]], [[-.11, .42, -.06], [-.14, .16, .1]], [[-.11, .15, -.08], [-.14, .1, -.48]]], ['legL', .062, [[-.11, .48, .05], [-.12, .08, 0]], [[-.14, .16, .1], [-.13, .07, -.3]], [[-.14, .1, -.48], [-.16, .08, -.88]]],
];
const C = FORM.map(f => ({ zone: f[0], r: f[1], a: [0, 0, 0], b: [0, 0, 0] })), out = { t: 0, zone: 'chest', part: 'body', edge: 0 };
// The same capsules for another body: heights run through its own knees, hips, shoulders and eyes, widths and depths through its own girths. Made once for each body.
const forms = new WeakMap(); function formOf(B) {
  if (!B || B === MIDDLE || !B.m) return FORM; let F = forms.get(B); if (F) return F; const m = B.m, M = B.kg / 80, from = [0, .08, .48, .9, 1.4, 1.6, 1.78], to = [0, .08, .48 * m.knee / MID.knee, .9 * m.hip / MID.hip, 1.4 * m.shoulder / MID.shoulder, 1.6 * m.eye / MID.eye, 1.78 * B.tall], up = y => { for (let i = 1; i < 7; i++) if (y <= from[i]) return lerp(to[i - 1], to[i], (y - from[i - 1]) / (from[i] - from[i - 1])); return y; };
  const limb = Math.sqrt(M / B.tall), low = lerp(1, m.eye / MID.eye, .9), thick = { head: 1, chest: (B.wide + m.chest / MID.chest) / 2, belly: m.waist / MID.waist, a: limb, l: limb }; F = FORM.map(([z, r, a, b, c]) => { const k = z[0] === 'a' ? 'a' : z[0] === 'l' ? 'l' : z, side = k === 'l' ? m.hips / MID.hips : B.wide, far = k === 'a' ? B.arm : B.tall, sink = z === 'chest' ? r * (thick[k] - 1) : 0; return [z, r * thick[k], a.map((p, i) => [p[0] * side, up(p[1]) - (i ? 0 : sink), p[2] * far]), b.map((p, i) => [p[0] * side, p[1] * low - (i ? 0 : sink), p[2] * far]), c.map(p => [p[0] * side, p[1] * (z === 'chest' || z === 'belly' ? lerp(1, B.deep, .8) : 1), p[2] * B.tall])]; }); forms.set(B, F); return F;
}
const mix = (o, p, q, r, c, f) => { for (let i = 0; i < 3; i++) o[i] = f > 0 ? lerp(q[i], r[i], f) : lerp(p[i], q[i], c); };
// s {x, y, z, yaw, crouch 0..1, prone 0..1, lean -1..1, shape: numbers of bodyOf()} -> the capsules in the world (shared objects)
export function capsules(s) { const c = Math.cos(s.yaw), n = Math.sin(s.yaw), cr = s.prone > 0 ? 1 : s.crouch, pr = s.prone, side = s.shape?.lean ?? .32; formOf(s.shape).forEach((f, i) => { const q = C[i]; q.r = f[1]; for (const [o, k] of [[q.a, 0], [q.b, 1]]) { mix(o, f[2][k], f[3][k], f[4][k], cr, pr); const x = o[0] + (s.lean || 0) * side * clamp(o[1] / 1.6) * (1 - pr * .4), fwd = o[2]; o[0] = s.x + x * c - fwd * n; o[2] = s.z - x * n - fwd * c; o[1] += s.y; } }); return C; }
// Nearest capsule a ray meets. edge: how far from the middle it passed, 0 the bone .. 1 the skin.
export function strike(s, ox, oy, oz, dx, dy, dz, max) {
  const px = s.x - ox, py = s.y + .8 - oy, pz = s.z - oz, t0 = clamp(px * dx + py * dy + pz * dz, 0, max); if ((px - dx * t0) ** 2 + (py - dy * t0) ** 2 + (pz - dz * t0) ** 2 > 2.4) return null; let best = null;
  for (const q of capsules(s)) { const ax = q.a[0] - ox, ay = q.a[1] - oy, az = q.a[2] - oz, ux = q.b[0] - q.a[0], uy = q.b[1] - q.a[1], uz = q.b[2] - q.a[2], uu = ux * ux + uy * uy + uz * uz, ud = ux * dx + uy * dy + uz * dz, ad = ax * dx + ay * dy + az * dz, au = ax * ux + ay * uy + az * uz, den = uu - ud * ud; let k = den > 1e-6 ? clamp((ud * ad - au) / den) : 0; const t = ad + ud * k; if (t < 0 || t > max + q.r) continue; const x = ax + ux * k - dx * t, y = ay + uy * k - dy * t, z = az + uz * k - dz * t, d = Math.sqrt(x * x + y * y + z * z); if (d >= q.r) continue; const tt = Math.max(0, t - Math.sqrt(q.r * q.r - d * d)); if (tt <= max && (!best || tt < best.t)) { best = out; out.t = tt; out.zone = q.zone; out.edge = d / q.r; } }
  if (best) best.part = best.zone === 'head' ? 'head' : best.zone[0] === 'a' || best.zone[0] === 'l' ? 'limb' : 'body'; return best;
}
// The zone next to a point, for blows, burns and splinters.
export function zoneAt(s, x, y, z) { let b = 'chest', d = 1e9; for (const q of capsules(s)) { const ux = q.b[0] - q.a[0], uy = q.b[1] - q.a[1], uz = q.b[2] - q.a[2], k = clamp(((x - q.a[0]) * ux + (y - q.a[1]) * uy + (z - q.a[2]) * uz) / (ux * ux + uy * uy + uz * uz || 1)), e = Math.hypot(x - q.a[0] - ux * k, y - q.a[1] - uy * k, z - q.a[2] - uz * k) - q.r; if (e < d) { d = e; b = q.zone; } } return b; }
