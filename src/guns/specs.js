// How each gun is built and worked. Weights, times and loudness come from ../kit.js (ctx.kit.guns) when it is there; the numbers here are the same table for stands and tests.
// Gun space: -z to the muzzle, +y up, +x right, origin in the web of the firing hand.
// DEFS: speed m/s, drag 1/m, damage, loud (metres a guard hears it), m = kg of one projectile (energy follows from it), flash 0..3, zero m, brass = kind of case, push = how hard it shoves (1 = carbine)
import { GUNS as NUMBERS, SHELLS } from '../kit.js'; import { DEFS2, LOADS2, MOVES2, HOLD2 } from './heavy.js';   // ARSENAL: the big things have their own file
export const DEFS = {
  bolt: { name: 'Bolt rifle', speed: 850, drag: .00065, damage: 105, loud: 950, m: .0117, flash: .75, zero: 100, brass: 'rifle', heavy: 1.1, cal: .0078 },
  lever: { name: 'Lever gun', speed: 700, drag: .00115, damage: 88, loud: 590, m: .0110, flash: .6, zero: 75, brass: 'rifle', heavy: 1, cal: .0078 },
  hush: { name: 'Hush gun', speed: 310, drag: .00035, damage: 36, loud: 40, m: .0142, flash: .03, zero: 50, brass: 'short', heavy: .8, cal: .0078 },
  m4: { name: 'Carbine', speed: 880, drag: .00095, damage: 44, loud: 170, m: .0045, flash: .16, zero: 100, brass: 'short', heavy: .8, cal: .0057 },
  smart: { name: 'Smart carbine', speed: 880, drag: .00095, damage: 44, loud: 700, m: .0045, flash: .62, zero: 100, brass: 'short', heavy: .8, cal: .0057 },
  dmr: { name: 'Marksman rifle', speed: 783, drag: .00058, damage: 92, loud: 300, m: .0113, flash: .22, zero: 100, brass: 'rifle', heavy: 1.1, cal: .0078 },
  xbow: { name: 'Crossbow', speed: 122, drag: .0014, damage: 130, loud: 12, m: .026, flash: 0, zero: 30, brass: null, heavy: .5, stick: 'arrow', cal: .006 },
  pump: { name: 'Pump gun', speed: 395, drag: .0154, damage: 3, loud: 640, m: .00045, pellets: 90, sigma: .0088, flash: .8, zero: 0, brass: 'hull', heavy: .8, load: 'bb', cal: .0045 },
  dshot: { name: 'Drone gun', speed: 405, drag: .019, damage: .5, loud: 640, m: .00012, pellets: 350, sigma: .0077, flash: .75, zero: 0, brass: 'hull', heavy: .8, q: .35, v0: 70, v1: 130, cal: .0022 },
  at20: { name: 'The 20', speed: 820, drag: .0004, damage: 900, loud: 3200, m: .125, flash: 2.6, zero: 200, brass: 'big', heavy: 4, cal: .02 },
  gl: { name: 'Forty', speed: 76, drag: .003, damage: 170, loud: 120, m: .23, flash: .12, zero: 35, brass: null, heavy: 1.6, load: 'he', lob: 1, cal: .04 },
  pistol: { name: 'Quiet pistol', speed: 305, drag: .0011, damage: 30, loud: 26, m: .0095, flash: .04, zero: 25, brass: 'pistol', heavy: .6, cal: .009 },
  revolver: { name: 'Revolver', speed: 380, drag: .0014, damage: 72, loud: 590, m: .0102, flash: .7, zero: 25, brass: null, heavy: .8, cal: .009 },
  sling: { name: 'Slingshot', speed: 65, drag: .006, damage: 14, loud: 6, m: .0055, flash: 0, zero: 15, brass: null, heavy: .12, stone: 1, cal: .0095 },
  jamgun: { name: 'Jam gun', speed: 0, drag: 0, damage: 0, loud: 5, m: 0, flash: 0, zero: 0, brass: null, heavy: 0, beam: 1, cal: 0 },
  machine: { name: 'WARDEN sentry gun', speed: 860, drag: .00105, damage: 22, loud: 900, m: .0095, flash: .6, zero: 0, brass: 'rifle', heavy: .8, tracer: true, cal: .0078 },
};
// what goes into the pump gun and the Forty: q = chance per pellet that it stops a small drone, which it does fully at v0 + v1 m/s and not at all at v0 (the table of gear.md, section 2)
export const LOADS = {
  bb: { pellets: 90, damage: 3, drag: .0154, sigma: .0088, m: .00045, q: .5, cal: .0045 }, buck: { pellets: 9, damage: 34, drag: .0058, sigma: .0088, m: .0035, q: .95, cal: .0084 }, net: { pellets: 1, damage: 0, drag: .02, sigma: .004, m: .03, net: 1, cal: .02 },
  he: { lob: 1, blast: 1.6 }, smoke: { lob: 1, damage: 20, smoke: 40 }, star: { lob: 1, damage: 20, star: 40, speed: 90 },
};
Object.assign(DEFS, DEFS2); Object.assign(LOADS, LOADS2);
// one table of numbers: kit.js wins
export const SAME = ['speed', 'drag', 'damage', 'loud', 'pellets', 'sigma', 'spread', 'mag', 'rate', 'reload', 'each', 'auto', 'zoom', 'kg', 'len', 'E', 'pierce', 'lead', 'spare', 'back', 'heat', 'fuel', 'blow', 'drop', 'rides', 'stock'];
export const adopt = (to, from) => { if (from) for (const id in from) { const d = to[id]; if (d) for (const f of SAME) if (from[id][f] !== undefined) d[f] = from[id][f]; } }; adopt(DEFS, NUMBERS); adopt(LOADS, SHELLS);
// Parts that move: r = axis, a = angle at k 1, t = way in metres at k 1; t2 = the turn is done t2 times as fast, after = the way starts then, in = the part rides on that other part, fn = its own rule (models.js)
const AR = back => ({ carrier: { t: [0, 0, back] }, charge: { t: [0, 0, .064] }, mag: { t: [0, -.20, .01] }, trigger: { r: [1, 0, 0], a: -.20 }, safety: { r: [1, 0, 0], a: -1.4 } }), LEGS = { bipodL: { r: [1, 0, 0], a: 1.45 }, bipodR: { r: [1, 0, 0], a: 1.45 } };
export const MOVES = {
  lever: { lever: { r: [1, 0, 0], a: 1.02 }, hammer: { r: [1, 0, 0], a: .62 }, trigger: { r: [1, 0, 0], a: -.20 }, bolt: { t: [0, 0, .072] } },
  bolt: { bolt: { r: [0, 0, 1], a: 1.12, t2: 3.2, t: [0, 0, .088], after: .32 }, trigger: { r: [1, 0, 0], a: -.20 }, safety: { t: [0, 0, .006] } },
  m4: AR(.066), smart: AR(.066), hush: AR(.066), dmr: { ...AR(.082), ...LEGS },
  at20: { bolt: { r: [0, 0, 1], a: .95, t2: 3.4, t: [0, 0, .175], after: .30 }, mag: { t: [0, -.26, .02] }, trigger: { r: [1, 0, 0], a: -.20 }, ...LEGS },
  pump: { pump: { t: [0, 0, .088] }, carrier: { t: [0, 0, .074] }, trigger: { r: [1, 0, 0], a: -.20 } }, dshot: { carrier: { t: [0, 0, .074] }, trigger: { r: [1, 0, 0], a: -.20 } },
  xbow: { crank: { r: [1, 0, 0], a: 6.2832 }, string: { fn: 'string' }, trigger: { r: [1, 0, 0], a: -.25 } },
  gl: { breech: { r: [1, 0, 0], a: -.62 }, round: { in: 'breech', t: [0, 0, .10] }, latch: { t: [0, 0, .008] }, trigger: { r: [1, 0, 0], a: -.22 } },
  pistol: { slide: { t: [0, 0, .040] }, mag: { t: [0, -.150, .052] }, trigger: { r: [1, 0, 0], a: -.24 } },
  revolver: { crane: { r: [0, 0, 1], a: 1.55 }, cylinder: { in: 'crane', r: [0, 0, 1], a: 1.0472 }, hammer: { r: [1, 0, 0], a: .72 }, trigger: { r: [1, 0, 0], a: -.36 } },
  sling: { pull: { fn: 'pull' } }, jamgun: { trigger: { r: [1, 0, 0], a: -.16 } },
};
// How a gun is held and looked over. relief = metres from the eye to the rear sight; glass = a tube with its own picture; cycle / reload = the work your hands do (works.js); zoom0 = first step of aiming before you hold your breath
export const HOLD = {
  bolt: { stock: 1, relief: .335, zoom0: 44, cycle: 'bolt', reload: 'clip' }, lever: { stock: 1, relief: .28, zoom0: 44, cycle: 'lever', reload: 'gate' }, hush: { relief: .20, zoom0: 46, reload: 'mag' }, m4: { relief: .20, zoom0: 46, reload: 'mag' }, smart: { relief: .085, glass: 'smart', reload: 'mag', steps: [20, 14, 7] }, dmr: { relief: .085, glass: 'mil', reload: 'mag', steps: [15, 9, 5] },
  xbow: { gz: .0195, relief: .13, zoom0: 44, reload: 'crank' }, pump: { stock: 1, relief: .185, back: .034, zoom0: 48, cycle: 'pump', reload: 'tube' }, dshot: { gz: .013, relief: .23, zoom0: 48, reload: 'tube' }, at20: { gz: .022, gy: -.022, relief: .085, glass: 'big', cycle: 'big', reload: 'bigmag', steps: [14, 8, 4.5] }, gl: { gz: .0125, relief: .27, zoom0: 50, reload: 'break' },
  pistol: { gz: .010, relief: .50, zoom0: 48, hand: 1, reload: 'pistol' }, revolver: { gz: .021, relief: .50, zoom0: 48, hand: 1, reload: 'cylinder', hammer: 1 }, sling: { relief: .56, zoom0: 50, hand: 1, left: 1, reload: 'stone' }, jamgun: { gz: .0135, relief: .20, back: .05, zoom0: 50, hand: 1, both: 1 },
};
Object.assign(MOVES, MOVES2); Object.assign(HOLD, HOLD2);
