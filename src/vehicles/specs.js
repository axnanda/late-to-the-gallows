// What every vehicle is made of, as numbers. Own frame: metres, front is -Z, +X right, ground at y 0 when it stands level.
// Figures follow real vehicles of the class (noted beside them); nothing here is a real make.
const P = (x, y, z) => ({ x, y, z });

// Tyres on ground. mu: peak grip. slide: what is left when locked or sideways (share of peak). ap: slip angle (tangent) and kp: slip ratio at the peak.
// rr: rolling resistance. soft: how far a spinning wheel digs itself in. rough: height of small bumps, m. drag: thrown water, mud and brush, N per (m/s)^2 a wheel.
export const SURF = {
  tarmac: { mu: .90, slide: .80, ap: .165, kp: .13, rr: .014, soft: 0, rough: .0012, drag: 0 },
  road:   { mu: .60, slide: .88, ap: .24, kp: .22, rr: .024, soft: .04, rough: .0055, drag: 0, wash: .0095 },       // packed dirt and gravel with washboard
  gravel: { mu: .58, slide: .92, ap: .27, kp: .26, rr: .035, soft: .12, rough: .008, drag: 0 },
  grass:  { mu: .52, slide: .82, ap: .22, kp: .19, rr: .065, soft: .16, rough: .016, drag: .1 },
  leaves: { mu: .44, slide: .80, ap: .21, kp: .18, rr: .080, soft: .22, rough: .020, drag: .1 },                       // leaf litter over forest soil
  mud:    { mu: .36, slide: .90, ap: .30, kp: .35, rr: .150, soft: 1.0, rough: .018, drag: 1.2 },
  rock:   { mu: .78, slide: .86, ap: .18, kp: .14, rr: .022, soft: 0, rough: .022, drag: 0 },
  wood:   { mu: .62, slide: .80, ap: .17, kp: .13, rr: .018, soft: 0, rough: .003, drag: 0 },
  metal:  { mu: .48, slide: .75, ap: .16, kp: .12, rr: .015, soft: 0, rough: .001, drag: 0 },
  water:  { mu: .34, slide: .85, ap: .26, kp: .30, rr: .120, soft: .5, rough: .020, drag: 5 },
  ice:    { mu: .13, slide: .70, ap: .10, kp: .08, rr: .012, soft: 0, rough: .001, drag: 0 },
  snow:   { mu: .28, slide: .90, ap: .25, kp: .30, rr: .070, soft: .4, rough: .010, drag: .3 },
};
SURF.floor = SURF.wood;
const WET = { tarmac: .74, road: .86, gravel: .9, grass: .62, leaves: .66, mud: .8, rock: .72, wood: .6, metal: .6 }, FROST = { tarmac: .55, road: .74, gravel: .8, grass: .66, leaves: .72, mud: 1.5, rock: .5, wood: .45, metal: .4, water: .5 };
export const surfMu = (s, wet, frost, mu) => mu * (1 - wet * (1 - (WET[s] ?? 1))) * (1 - frost * (1 - (FROST[s] ?? 1)));
// What a tread does to the table above: all-terrain, farm lug, road tread, quad knobblies.
export const TREAD = {
  at: { tarmac: .93, road: 1.03, gravel: 1.04, leaves: 1.05, mud: 1.12 }, road: { mud: .82, leaves: .92, grass: .93, gravel: .97 },
  ag: { tarmac: .72, road: .98, grass: 1.28, leaves: 1.3, mud: 1.9, snow: 1.4 }, quad: { tarmac: .82, road: 1.0, grass: 1.1, leaves: 1.12, mud: 1.45 }, trailer: { mud: .8 },
};
// Combined slip: grip as a function of how far past its peak the tyre is. f(0) = 0, f(1) = 1, f(inf) = slide.
export const curve = s => { const C = 2 - Math.asin(Math.min(.985, s)) * 2 / Math.PI; return { C, B: Math.tan(Math.PI / 2 / C) }; };

const torque = (...a) => rpm => { if (rpm <= a[0]) return a[1] * Math.max(0, rpm / a[0]); for (let i = 2; i < a.length; i += 2) if (rpm <= a[i]) { const k = (rpm - a[i - 2]) / (a[i] - a[i - 2]); return a[i - 1] * (1 - k) + a[i + 1] * k; } return 0; };

// Damage volumes behind the sheet metal, own frame: [x0, y0, z0, x1, y1, z1]. The first solid thing a bullet meets stops it or not (stop: 0 passes .. 1 stops a rifle round).
const gasTruck = (z, b) => ({ radiator: { box: [-.36, .55, z - .10, .36, 1.0, z + .02], stop: .25 }, engine: { box: [-.30, .50, z + .10, .30, 1.02, z + .85], stop: .95 }, battery: { box: [.45, .72, z + .10, .72, .95, z + .38], stop: .4 }, tank: { box: b, stop: .15 } });

export const TYPES = {
  // A late-80s full-size American panel van, 5.7 V8, four-speed automatic, rear drive, loaded with gear. Class: 0-60 mph 11-13 s, 60-0 in 48-55 m, .65-.70 g.
  van: {
    name: 'the van', year: 1989,
    mass: 2480, com: P(0, .78, -.06), inertia: { x: 6400, y: 6900, z: 1720 }, axle: 1.60, track: .865, r: .375, tw: .25,
    box: { x: .99, z0: -2.50, z1: 2.76, top: 2.05, hood: -1.35, belt: 1.18, clear: .24 }, cg: .72, top: 42, grip: 1, awd: false,
    seat: P(-.46, 1.03, -.27), eye: P(-.46, 1.58, -.40), wheelAt: { x: 0, y: .140, z: -.635, r: .195, tilt: -.90 }, doors: [P(-1.75, 0, -.55), P(1.75, 0, -.55), P(0, 0, 3.6)], lamps: [P(-.64, .935, -2.39), P(.64, .935, -2.39)],
    susp: { f: { k: 47000, bump: 2900, reb: 5600, droop: .12, travel: .23, arb: 21000, mu: 52, rc: .10 }, r: { k: 54000, bump: 2900, reb: 5400, droop: .11, travel: .23, arb: 0, mu: 78, rc: .38 } },
    tyre: { k: 265000, c: 900, tread: 'at', Lx: .16, Ly: .46, wall: .10 }, Iw: 1.55,
    steer: { lock: .60, rate: 1.55, ratio: 17 }, aero: .5 * 1.2 * .50 * 3.45,
    brakes: { f: 3250, r: 1500, hand: 1750, abs: 0 },
    drive: { kind: 'auto', wheels: 'r', tq: torque(600, 255, 1000, 335, 1600, 392, 2400, 407, 3200, 388, 4000, 352, 4800, 262, 5100, 0), max: 5000, idle: 640, fric: [34, .021], Ie: .32, gears: [3.06, 1.63, 1.00, .70], rev: 2.29, final: 3.73, eff: .84, kf: .0088, tr: 1.95, lsd: [40, .08] },
    fuel: { l: 125, use: 1 }, cd: { x: 0 }, seats: ['seatL', 'seatR'],
    guts: { ...gasTruck(-2.18, [-.55, .30, .95, .35, .58, 1.75]), steering: { box: [-.62, .35, -1.75, -.30, .62, -1.35], stop: .8 } },
    sockets: { roof: { at: P(0, 2.06, .9), size: [1.5, .8, 3.0], kg: 220 }, hood: { at: P(0, 1.22, -1.85), size: [1.4, .5, .8], kg: 90 }, cargo: { at: P(0, .72, 1.3), size: [1.2, 1.1, 2.4], kg: 900 }, hitch: { at: P(0, .46, 2.84), kg: 1600 }, hitchF: { at: P(0, .44, -2.52), kg: 3000 }, bumper: { at: P(0, .52, -2.62), size: [1.8, .5, .3], kg: 160 }, bumperR: { at: P(0, .52, 2.86), size: [1.8, .5, .3], kg: 160 }, seatL: { at: P(-.46, 1.03, -.27), kg: 140 }, seatR: { at: P(.46, 1.03, -.27), size: [.5, .7, .5], kg: 140 }, under: { at: P(0, .34, .3), size: [.8, .16, 1.2], kg: 90 }, engine: { at: P(0, .8, -1.75), size: [.4, .3, .4], kg: 30 } },
    ring: { nose: .72, tail: .78, side: .985, y: .55 },
  },
  // A farm pickup of the same years: 5.0 V8, five-speed, part-time four-wheel drive with a low range. Class: 0-60 9.5-11.5 s, 60-0 47-55 m, .70-.74 g.
  pickup: { winch: { length: 28, pull: 40000, strength: 62000 },
    name: 'the pickup', year: 1991,
    mass: 2060, com: P(0, .70, -.30), inertia: { x: 5200, y: 5600, z: 1180 }, axle: 1.68, track: .855, r: .375, tw: .25,
    box: { x: .97, z0: -2.62, z1: 2.96, top: 1.76, hood: -1.18, belt: 1.08, bed: .66, clear: .25 }, cg: .64, top: 44, grip: 1.02, awd: false,
    seat: P(-.46, .875, -.035), eye: P(-.46, 1.40, -.17), wheelAt: { x: 0, y: .140, z: -.635, r: .195, tilt: -.90 }, doors: [P(-1.7, 0, -.35), P(1.7, 0, -.35)], lamps: [P(-.655, .895, -2.50), P(.655, .895, -2.50)],
    susp: { f: { k: 45000, bump: 2700, reb: 5300, droop: .12, travel: .23, arb: 24000, mu: 60, rc: .12 }, r: { k: 41000, bump: 2300, reb: 4300, droop: .10, travel: .24, arb: 0, mu: 82, rc: .40 } },
    tyre: { k: 255000, c: 850, tread: 'at', Lx: .16, Ly: .46, wall: .10 }, Iw: 1.6,
    steer: { lock: .60, rate: 1.7, ratio: 16 }, aero: .5 * 1.2 * .60 * 2.75,
    brakes: { f: 2900, r: 1050, hand: 1700, abs: 0 },
    drive: { kind: 'manual', wheels: 'r', part: true, low: 2.61, tq: torque(600, 235, 1000, 300, 1700, 352, 2500, 369, 3300, 350, 4000, 318, 4700, 240, 5100, 0), max: 4800, idle: 680, fric: [30, .019], Ie: .30, gears: [4.02, 2.32, 1.40, 1.00, .73], rev: 3.74, final: 3.55, eff: .88, shift: .42, clutch: 520, lsd: [60, .16] },
    fuel: { l: 98, use: .92 }, seats: ['seatL', 'seatR'],
    guts: { ...gasTruck(-2.30, [-.62, .34, .2, -.2, .60, 1.2]), steering: { box: [-.62, .35, -1.85, -.30, .62, -1.45], stop: .8 } },
    sockets: { bed: { at: P(0, .74, 1.85), size: [1.45, .9, 1.9], kg: 750 }, roof: { at: P(0, 1.77, .15), size: [1.2, .5, 1.0], kg: 90 }, hood: { at: P(0, 1.15, -1.75), size: [1.4, .5, .8], kg: 90 }, hitch: { at: P(0, .46, 3.02), kg: 2700 }, hitchF: { at: P(0, .44, -2.64), kg: 3500 }, bumper: { at: P(0, .52, -2.72), size: [1.8, .5, .3], kg: 160 }, bumperR: { at: P(0, .52, 3.02), size: [1.8, .5, .3], kg: 160 }, seatL: { at: P(-.46, .875, -.035), kg: 140 }, seatR: { at: P(.46, .875, -.035), size: [.5, .7, .5], kg: 140 }, under: { at: P(0, .34, .3), size: [.8, .16, 1.2], kg: 90 }, engine: { at: P(0, .78, -1.85), size: [.4, .3, .4], kg: 30 } },
    ring: { nose: .80, tail: .72, side: .965, y: .55 },
  },
  // WARDEN's electric utility vehicle, 2030: two motors, all-wheel drive, ABS, stability control. Class: 0-60 5-6 s, 60-0 38-42 m, .78-.85 g.
  suv: {
    name: 'their truck', year: 2030, electric: true,
    mass: 2610, com: P(0, .62, .02), inertia: { x: 5000, y: 5500, z: 1350 }, axle: 1.45, track: .855, r: .395, tw: .265,
    box: { x: 1.0, z0: -2.37, z1: 2.60, top: 1.86, hood: -1.10, belt: 1.12, clear: .24 }, cg: .66, top: 50, grip: 1.05, awd: true,
    seat: P(-.44, .98, -.20), eye: P(-.44, 1.42, -.30), wheelAt: { x: 0, y: .11, z: -.50, r: .19, tilt: -.7 }, doors: [P(-1.7, 0, -.45), P(1.7, 0, -.45), P(-1.7, 0, .5), P(1.7, 0, .5)], lamps: [P(-.62, .70, -2.33), P(.62, .70, -2.33)],
    susp: { f: { k: 52000, bump: 3600, reb: 6200, droop: .11, travel: .22, arb: 34000, mu: 48, rc: .10 }, r: { k: 54000, bump: 3600, reb: 6200, droop: .11, travel: .22, arb: 26000, mu: 50, rc: .14 } },
    tyre: { k: 290000, c: 950, tread: 'at', Lx: .14, Ly: .40, wall: .09 }, Iw: 1.7,
    steer: { lock: .62, rate: 1.9, ratio: 14 }, aero: .5 * 1.2 * .36 * 2.85,
    brakes: { f: 4300, r: 2700, hand: 2600, abs: 1, esc: 1 },
    drive: { kind: 'ev', wheels: 'a', kw: 255, nm: 680, split: .46, ratio: 9.4, max: 12800, regen: .16, eff: .93, tc: 1, lsd: [20, 0] },
    fuel: { kwh: 98, use: 1 }, seats: ['seatL', 'seatR', 'seatRL', 'seatRR'],
    guts: { engine: { box: [-.32, .38, -1.75, .32, .72, -1.20], stop: .9 }, radiator: { box: [-.40, .42, -2.22, .40, .80, -2.12], stop: .2 }, battery: { box: [.35, .75, -1.7, .6, .95, -1.4], stop: .4 }, tank: { box: [-.68, .26, -.85, .68, .42, 1.05], stop: .6, cells: true }, steering: { box: [-.4, .36, -1.75, .4, .48, -1.6], stop: .7 } },
    sockets: { roof: { at: P(0, 1.90, .5), size: [1.2, .6, 1.8], kg: 120 }, hood: { at: P(0, 1.12, -1.65), size: [1.4, .4, .8], kg: 80 }, cargo: { at: P(0, .82, 1.75), size: [1.1, .8, .9], kg: 400 }, hitch: { at: P(0, .46, 2.66), kg: 2300 }, hitchF: { at: P(0, .42, -2.38), kg: 3500 }, bumper: { at: P(0, .52, -2.46), size: [1.7, .4, .3], kg: 120 }, bumperR: { at: P(0, .52, 2.68), size: [1.7, .4, .3], kg: 120 }, seatL: { at: P(-.44, .98, -.20), kg: 140 }, seatR: { at: P(.44, .98, -.20), size: [.5, .7, .5], kg: 140 }, under: { at: P(0, .25, .1), size: [.8, .10, 1.2], kg: 60 }, engine: { at: P(0, .8, -1.7), size: [.6, .25, .5], kg: 60 } },
    ring: { nose: .74, tail: .80, side: .975, y: .55 },
  },
  // A 1970s utility tractor, 45 hp diesel, eight speeds, no springs but its tyres; the front axle swings on a pin. Class: 25-29 km/h flat out.
  tractor: {
    name: 'the tractor', year: 1974,
    mass: 2350, com: P(0, .80, .40), inertia: { x: 1750, y: 1900, z: 900 }, axle: 1.02, axleZ: [-1.08, .96], track: .74, tracks: [.70, .78], r: .70, radii: [.36, .70], tw: .38, tws: [.17, .38], pivotF: true,
    box: { x: .98, z0: -1.72, z1: 1.68, top: 1.55, hood: -.10, belt: 1.35, clear: .42 }, cg: .86, top: 8.2, grip: 1, awd: false,
    seat: P(0, 1.10, .84), eye: P(0, 1.78, .72), wheelAt: { x: 0, y: .22, z: -.44, r: .20, tilt: -.62 }, doors: [P(-1.45, 0, .55), P(1.45, 0, .55)], lamps: [P(-.46, 1.02, -1.60), P(.46, 1.02, -1.60)], open: true,
    susp: { f: { k: 300000, bump: 5000, reb: 5000, droop: .15, travel: .32, arb: -1, mu: 60, rc: 0 }, r: { k: 480000, bump: 12000, reb: 12000, droop: .03, travel: .09, arb: 0, mu: 210, rc: .60 } },
    tyre: { k: 190000, c: 3800, tread: 'ag', Lx: .22, Ly: .55, wall: .22, kr: 240000 }, Iw: 1.6, Iws: [1.6, 22],
    steer: { lock: .84, rate: .75, ratio: 20 }, aero: .5 * 1.2 * .95 * 2.1,
    brakes: { f: 0, r: 4300, hand: 4200, abs: 0, hold: 1 },
    drive: { kind: 'manual', diesel: true, wheels: 'r', tq: torque(600, 132, 900, 160, 1300, 172, 1700, 166, 2100, 148, 2350, 40, 2450, 0), max: 2250, idle: 650, fric: [16, .012], Ie: 1.1, gears: [4.62, 2.83, 1.79, 1.18], rev: 3.6, final: 18.4, eff: .86, shift: .42, clutch: 260, lsd: [30, .02], lock: true },
    fuel: { l: 55, use: .5 }, seats: ['seatL'],
    guts: { radiator: { box: [-.22, .75, -1.52, .22, 1.22, -1.40], stop: .3 }, engine: { box: [-.24, .55, -1.35, .24, 1.1, -.55], stop: 1 }, battery: { box: [-.18, 1.0, -.5, .18, 1.2, -.3], stop: .4 }, tank: { box: [-.22, 1.12, -.95, .22, 1.35, -.35], stop: .2 } },
    sockets: { hood: { at: P(0, 1.42, -.9), size: [.5, .3, .8], kg: 60 }, hitch: { at: P(0, .48, 1.72), kg: 3500 }, hitchF: { at: P(0, .55, -1.75), kg: 2500 }, bumper: { at: P(0, .62, -1.80), size: [.9, .5, .3], kg: 260 }, bed: { at: P(0, 1.35, 1.30), size: [.8, .4, .3], kg: 60 }, seatL: { at: P(0, 1.10, .84), kg: 140 }, engine: { at: P(0, 1.0, -.95), size: [.3, .25, .4], kg: 30 } },
    ring: { nose: .30, tail: .95, side: .95, y: .75 },
  },
  // A work quad: 700 cc single, belt drive, selectable 4x4. Class: 330 kg wet, 0-60 7-8 s, top 105-110 km/h, tips before it slides on good ground.
  atv: {
    name: 'the quad', year: 2024,
    mass: 330, com: P(0, .50, .04), inertia: { x: 68, y: 86, z: 32 }, axle: .64, track: .46, r: .315, tw: .24, rider: .55,
    box: { x: .58, z0: -.98, z1: 1.02, top: .95, hood: -.35, belt: .82, clear: .28 }, cg: .55, top: 30, grip: 1, awd: true,
    seat: P(0, .84, .22), eye: P(0, 1.58, .08), wheelAt: { x: 0, y: .20, z: -.44, r: .31, tilt: 0, bars: true }, doors: [P(-1.0, 0, .2), P(1.0, 0, .2)], lamps: [P(-.25, .785, -.88), P(.25, .785, -.88)], open: true,
    susp: { f: { k: 13500, bump: 620, reb: 1150, droop: .10, travel: .23, arb: 0, mu: 13, rc: .08 }, r: { k: 16500, bump: 720, reb: 1350, droop: .10, travel: .25, arb: 5500, mu: 15, rc: .10 } },
    tyre: { k: 62000, c: 260, tread: 'quad', Lx: .16, Ly: .30, wall: .13 }, Iw: .42,
    steer: { lock: .64, rate: 2.2, ratio: 1, calm: .6 }, aero: .5 * 1.2 * 1.10 * .95,
    brakes: { f: 330, r: 260, hand: 420, abs: 0 },
    drive: { kind: 'cvt', wheels: 'a', tq: torque(1200, 38, 2500, 52, 4000, 61, 5200, 62, 6300, 57, 7000, 44, 7600, 0), max: 7100, idle: 1250, fric: [4, .0012], Ie: .035, cvt: [3.05, .74], final: 9.6, rev: 3.3, eff: .80, shiftAt: [3400, 6300], bite: 1700, lsd: [12, .10] },
    fuel: { l: 20, use: .35 }, seats: ['seatL'],
    guts: { engine: { box: [-.16, .32, -.22, .16, .68, .30], stop: .9 }, radiator: { box: [-.18, .48, -.72, .18, .76, -.64], stop: .2 }, battery: { box: [-.1, .55, .3, .1, .72, .45], stop: .4 }, tank: { box: [-.2, .62, -.3, .2, .82, .05], stop: .1 } },
    sockets: { hood: { at: P(0, .97, -.62), size: [.8, .4, .5], kg: 45 }, bed: { at: P(0, .97, .74), size: [.9, .5, .6], kg: 90 }, hitch: { at: P(0, .42, 1.04), kg: 680 }, hitchF: { at: P(0, .45, -1.0), kg: 1100 }, bumper: { at: P(0, .55, -1.02), size: [.6, .3, .2], kg: 30 }, seatL: { at: P(0, .84, .22), kg: 140 }, engine: { at: P(0, .6, .1), size: [.2, .2, .2], kg: 10 } },
    ring: { nose: .42, tail: .48, side: .56, y: .55 },
  },
  // A single-axle farm trailer, 5 x 8 ft, board floor, angle-iron sides.
  trailer: {
    name: 'the trailer', year: 1996, trailer: true,
    mass: 330, com: P(0, .58, -.10), inertia: { x: 330, y: 400, z: 150 }, axle: 0, axleZ: [.08], track: .80, r: .33, tw: .19,
    box: { x: .95, z0: -1.20, z1: 1.30, top: .95, hood: -9, belt: .70, clear: .38 }, cg: .58, top: 40, grip: 1,
    seat: P(0, .6, 0), eye: P(0, 1.9, 0), doors: [P(0, 0, 1.9)], lamps: [], open: true,
    susp: { f: { k: 33000, bump: 700, reb: 700, droop: .05, travel: .12, arb: 0, mu: 28, rc: .33 }, r: { k: 33000, bump: 700, reb: 700, droop: .05, travel: .12, arb: 0, mu: 28, rc: .33 } },
    tyre: { k: 210000, c: 500, tread: 'trailer', Lx: .13, Ly: .38, wall: .10 }, Iw: .8, steer: { lock: 0, rate: 1 }, aero: .5 * 1.2 * .9 * 1.2, brakes: { f: 0, r: 0, hand: 0, abs: 0 }, drive: null, fuel: {}, seats: [], guts: {},
    sockets: { bed: { at: P(0, .62, .05), size: [1.5, 1.0, 2.35], kg: 900 }, tongue: { at: P(0, .46, -2.25), kg: 0 } }, tongue: P(0, .46, -2.25), jack: P(0, 0, -2.05),
    ring: { nose: .76, tail: .76, side: .92, y: .55 },
  },
};
for (const k in TYPES) { const K = TYPES[k]; K.type = k; K.axleZ ||= [-K.axle, K.axle]; K.radii ||= [K.r, K.r]; K.tracks ||= [K.track, K.track]; K.tws ||= [K.tw, K.tw]; K.Iws ||= [K.Iw, K.Iw]; }
