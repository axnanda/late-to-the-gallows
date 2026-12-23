// Dust, chips, leaves, smoke, sparks and burning gas for guns, vehicles and drones (ctx.gearFx). EFFECTS: the calls are the old ones; the pool, the light and the draws are in src/fx/engine.js.
import * as THREE from 'three';
const V3 = THREE.Vector3, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, R = Math.random; import { G } from './ballistics.js'; import { engine, SMOKE, STREAK, CHIP, GLOW, LEAF, GAS } from '../fx/engine.js'; import { recipes } from '../fx/recipes.js';
export const GREYS = [.62, .61, .60]; const KINDS = [SMOKE, CHIP, STREAK, GAS, LEAF], T = {};
export function createFx(ctx) {
  if (ctx.gearFx) return ctx.gearFx; const E = recipes(engine(ctx), ctx), gfx = ctx.scene?.userData?.gfx || ctx.gfx, sunDir = gfx?.sunDir || new V3(-.65, .22, .72); let litAt = 0, lit = 1, lx = 1e9, lz = 0;
  // Is this spot in the sun? Asked of the trees now and then, not for every puff. (The engine asks the sun's own shadow maps besides.)
  const inSun = (x, y, z) => { const t = ctx.state?.time ?? performance.now() / 1000; if (!ctx.forest?.sight) return 1; if (Math.abs(x - lx) + Math.abs(z - lz) > 4 || Math.abs(t - litAt) > 1) { const L = 55; litAt = t; lx = x; lz = z; lit = 1 - .9 * clamp(ctx.forest.sight(x, y + .8, z, x + sunDir.x * L, y + .8 + sunDir.y * L, z + sunDir.z * L)); } return lit; };
  const fx = ctx.gearFx = {
    mesh: E.matter, inSun, engine: E,
    // o: kind (0 smoke and dust, 1 chip or clod, 2 spark or tracer, 3 burning gas, 4 leaf), r, grow (m/s), life, a, c [r,g,b], v (random speed), vx vy vz, g (gravity share), drag, spin, st (streak seconds), lit
    add(x, y, z, o) {
      const k = o.kind || 0; for (const q in T) delete T[q]; Object.assign(T, o); T.kind = undefined; T.g = (o.g || 0) * G; T.drag = o.drag ?? 1.5; T.vary = o.vary ?? .25; T.jit = .5; T.spin = (o.spin ?? 1) * .5; T.wind = k ? .15 : .9; T.lit = 1;
      if (k === 0) { T.r = (o.r || .1) * 1.6; T.grow = (o.grow || 0) * 1.3; T.gd = 1.3; T.out = 1.4; T.in = .06; T.er = .4; T.a = Math.min(1, (o.a ?? 1) * 1.15); T.c = o.c || GREY; }
      else if (k === 1 || k === 4) { T.in = 0; T.len = .75; T.c = o.c || GREY; T.wind = k === 4 ? .7 : .15; }
      else if (k === 2) { const c = o.c || SPARK, m = Math.max(c[0], c[1], c[2], 1); T.c = [c[0] / m, c[1] / m, c[2] / m]; T.hot = m * .16; T.in = 0; if (o.r > .1) return E.put(GLOW, x, y, z, { ...T, r: o.r * 2.4, st: 0 }); T.r = Math.min(o.r || .002, .0035) * .5; T.st = Math.min(o.st ?? .009, .02); }
      else { const c = o.c || SPARK; if ((o.life || 1) > .2) return E.put(SMOKE, x, y, z, { ...T, r: (o.r || .1) * 1.9, grow: (o.grow || .4) * 1.4, c: [.05, .045, .04], hot: 1.25, cool: 2.4, a: .85, er: .8, in: .06, f0: R() * 5, f1: 40, wind: .9, life: (o.life || .5) * 1.5 }); const l = Math.max(.06, (o.r || .1) * 2.2); const v = Math.hypot(T.vx || 0, T.vy || 0, T.vz || 0) || 1; return E.put(GAS, x, y, z, { r: o.r || .1, a: o.a ?? 1, once: 1, life: .012, in: 0, hot: Math.max(...c) * .3, dx: (T.vx || 0) / v * l, dy: (T.vy || 1e-3) / v * l, dz: (T.vz || 0) / v * l }); }
      return E.put(KINDS[k], x, y, z, T);
    },
    update(dt) { E.tick('guns', dt); }, count: () => E.count(),
    // what bullets and wheels throw up. (nx,ny,nz) is the way out of the surface, k the size of the hit.
    impact(kind, x, y, z, nx, ny, nz, k = 1) { E.impact(STUFF[kind] || STUFF.dirt, x, y, z, nx, ny, nz, k); }, muzzle: E.muzzle,
    // dust off a tyre: rate-limited by the caller. Damp ground gives a third of it
    road(x, y, z, vx, vz, k, lit) { if (R() < .5) return; const w = 1 - .7 * clamp(gfx?.shared?.lWet?.value?.x ?? .2); E.put(SMOKE, x, y + .08, z, { r: .30 + .30 * k, grow: 1.9 + 2.1 * k, gd: 1.1, life: 1.9 + 2.6 * k, a: (.20 + .28 * k) * w, c: STUFF.dirt.dust, vx: vx * .28 + (R() - .5), vy: .35 + R() * .8 * k, vz: vz * .28 + (R() - .5), drag: 1.1, rise: .10, er: .6, out: 1.3, f0: 6 + R() * 10, in: .10, wind: .9 }); if (w < .6 && k > .4) E.fan(x, y, z, { row: 2, v: 3.4 * k, life: .4, a: .4, c: [.5, .5, .48], nx: -vx * .1, ny: 1, nz: -vz * .1 }); },
    leaf(x, y, z, vx, vz, k, lit) { E.leaf(x, y, z, vx, vz, k, lit); },
    grit(x, y, z, vx, vz, k, lit) { E.put(CHIP, x, y + .03, z, { r: .004 + R() * .010, len: .7, life: .9, c: STUFF.dirt.chip, vary: .3, vx: vx * .35 + (R() - .5) * 2, vy: 1 + R() * 2.4 * k, vz: vz * .35 + (R() - .5) * 2, g: G, drag: .3, spin: 10, in: 0, wind: .1 }); },
  };
  return fx;
}
const GREY = [.5, .5, .5], SPARK = [150, 70, 20];
export const STUFF = {
  dirt: { n: 12, puffs: 7, a: .55, dust: [.34, .25, .165], chip: [.13, .085, .05] }, leaves: { n: 9, puffs: 5, a: .42, dust: [.25, .175, .11], chip: [.34, .15, .045], size: 1.4, leafy: true, g: .4, drag: 1.6 }, grass: { n: 9, puffs: 5, a: .42, dust: [.30, .235, .15], chip: [.32, .25, .10], size: 1.1, g: .6, drag: 1.2 },
  wood: { n: 14, puffs: 4, a: .35, dust: [.36, .27, .18], chip: [.46, .30, .16], size: 1.3 }, rock: { n: 10, puffs: 6, a: .6, dust: [.38, .365, .34], chip: [.34, .33, .31], sparks: 1 }, metal: { n: 3, puffs: 2, a: .25, dust: [.30, .30, .31], chip: [.10, .10, .10] }, steel: { a: .25, dust: [.26, .26, .27], chip: [.10, .10, .10] },
  glass: { n: 26, puffs: 2, a: .22, dust: [.7, .73, .74], chip: [.62, .70, .70], size: .6 }, cloth: { n: 4, puffs: 4, a: .32, dust: [.36, .33, .28], chip: [.18, .17, .13], g: .5 }, rubber: { n: 6, puffs: 3, a: .3, dust: [.2, .2, .2], chip: [.03, .03, .03] },
};
Object.assign(STUFF, {
  water: { n: 26, puffs: 5, a: .42, dust: [.62, .66, .68], chip: [.55, .60, .62], size: .9, g: 1.1, drag: .25 }, snow: { n: 10, puffs: 7, a: .6, dust: [.80, .82, .86], chip: [.80, .82, .86], g: .7 }, hay: { n: 16, puffs: 6, a: .45, dust: [.46, .37, .20], chip: [.50, .38, .16], size: 1.7, leafy: true, g: .3, drag: 2.2 },
  brick: { n: 14, puffs: 7, a: .6, dust: [.44, .24, .17], chip: [.36, .15, .09], size: 1.2 }, plaster: { n: 12, puffs: 8, a: .6, dust: [.70, .69, .66], chip: [.70, .69, .66], size: 1.1 }, plastic: { n: 12, puffs: 2, a: .2, dust: [.30, .30, .30], chip: [.06, .065, .07], size: 1 }, paper: { n: 10, puffs: 3, a: .3, dust: [.55, .52, .46], chip: [.62, .58, .50], size: 1.5, g: .3, drag: 2 },
  sand: { n: 12, puffs: 8, a: .5, dust: [.48, .40, .29], chip: [.36, .28, .18] }, snowless: { n: 0, puffs: 0, a: 0, dust: GREY, chip: GREY },
}); delete STUFF.snowless;
// matter's names for things (src/matter/materials.js)
for (const [k, l] of Object.entries({ dirt: 'road soil clay mud gravel', rock: 'concrete stone granite ledge', cloth: 'body limb head flesh canvas burlap wool leather rope foam', wood: 'pine greenwood plywood bark board', metal: 'sheetmetal painted aluminium copper', steel: 'iron', glass: 'ice', rubber: 'tar oil', water: 'fuel', plastic: 'wire battery charge', sand: 'sandbag', leaves: 'leaf needles slash', grass: 'moss' })) for (const n of l.split(' ')) STUFF[n] ||= STUFF[k];
// EFFECTS: how a material answers a round (src/fx/recipes.js)
for (const [w, l] of Object.entries({ earth: 'dirt sand', litter: 'leaves hay', turf: 'grass', snow: 'snow', stone: 'rock brick plaster', wood: 'wood', sheet: 'metal', steel: 'steel', glass: 'glass', cloth: 'cloth', rubber: 'rubber', water: 'water', plastic: 'plastic', paper: 'paper' })) for (const n of l.split(' ')) for (const k in STUFF) if (STUFF[k] === STUFF[n]) STUFF[k].way = w;
