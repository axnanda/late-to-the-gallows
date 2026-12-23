// Arithmetic of bullets, pellets and arrows. No three.js, no game: runs in node (dev/guns-test.mjs).
export let G = 9.81; export const setGravity = k => { G = 9.81 * k; }; /* BODY: an evening may have another gravity (mission/evening.js) */ const cl = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
// Height of a level shot below its bore line at a range, and the time it takes. Quadratic drag, small angles.
export function flight(d, x) { const k = Math.max(1e-6, d.drag), e = Math.exp(k * x), t = (e - 1) / (k * d.speed), y = G / (4 * k * k * d.speed * d.speed) * (e * e - 1 - 2 * k * x); return { t, y }; }
export const zeroAngle = d => d.zero && d.speed ? flight(d, d.zero).y / d.zero : 0;
// wind across in m/s: what the bullet loses in time against a vacuum, times the wind
export const drift = (d, x, wind) => wind * (flight(d, x).t - x / d.speed);
export function solve(d, range, { wind = 0, up = 0 } = {}) { const f = flight(d, range), flat = Math.cos(up), drop = f.y * flat - zeroAngle(d) * range, side = drift(d, range, wind); return { drop, angle: Math.atan2(drop, range), side, sideAngle: Math.atan2(side, range), time: f.t, speed: d.speed * Math.exp(-d.drag * range), energy: energy(d.m, d.speed * Math.exp(-d.drag * range)) }; }
export const energy = (m, v) => .5 * m * v * v;
// Shot patterns: pellets that find a palm-sized drone (.03 m2) at a range, and the chance that one of them ends it. off = metres beside the middle of the pattern
export const inPattern = (d, R, off = 0, area = .03) => { const s = d.sigma * Math.max(R, .5); return Math.min(d.pellets, d.pellets * area / (2 * Math.PI * s * s) * Math.exp(-off * off / (2 * s * s))); };
export const killChance = (d, R, off = 0) => { const v = d.speed * Math.exp(-d.drag * R); return (1 - Math.exp(-inPattern(d, R, off) * (d.q ?? .5))) * cl((v - (d.v0 ?? 90)) / (d.v1 ?? 150)); };
// Going through things. Joules lost per metre for a .30 bullet; thinner ones lose less in all but have less to spend, soft ones flatten.
export const TOUGH = { wood: 5600, metal: 7e5, rock: 2.6e5, dirt: 16000, leaves: 16000, grass: 16000, road: 60000, glass: 9000, cloth: 2600, body: 3000, rubber: 9000, hay: 1500, water: 2600, brick: 9e4, concrete: 2e5, plastic: 9000, paper: 5000, plaster: 14000 };
// matter's own names, from its joules per centimetre
Object.assign(TOUGH, { pine: 5600, greenwood: 6800, plywood: 6200, steel: 8.5e5, sheetmetal: 6e5, iron: 7.5e5, painted: 7.5e5, aluminium: 3.4e5, copper: 5.5e5, stone: 2.6e5, soil: 16000, mud: 12000, sand: 24000, sandbag: 24000, clay: 19000, canvas: 2600, burlap: 1800, wool: 1600, leather: 5000, leaf: 900, needles: 14000, moss: 12000, slash: 7000, gravel: 40000, snow: 3000, ice: 12000, fuel: 2600, oil: 3000, flesh: 3000, foam: 500, wire: 24000, battery: 18000 });
export const cost = (mat, cal, metres) => (TOUGH[mat] ?? 9000) * Math.pow(cal / .0078, 1.35) * metres;
export const depth = (mat, cal, joules) => joules / cost(mat, cal, 1);
// Does it skip off? grazing = angle between path and surface (radians). Returns the share of speed it keeps, or 0.
const CRIT = { stone: .30, steel: .34, painted: .30, iron: .30, sheetmetal: .20, gravel: .16, ice: .16, rock: .30, concrete: .30, road: .22, metal: .34, water: .11, wood: .12, dirt: .09, grass: .07, leaves: .05, brick: .24 };
export const skips = (mat, grazing, rnd) => { const c = CRIT[mat] || 0; if (!c || grazing > c) return 0; const p = 1 - (grazing / c) ** 2 * .8; return rnd < p ? .42 + .35 * (1 - grazing / c) : 0; };
