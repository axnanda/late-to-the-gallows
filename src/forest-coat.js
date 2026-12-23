// How high and how thick the dry grass stands at a place: one answer for the plants that are drawn (forest-floor.js) and for
// who is hidden in it (forest-ask.js), so that what one sees and what a guard sees are the same. No three.js: also runs in node.
//   h metres, thick 0..1, tall 0..1 share of standing hay (the rest is the short aftermath of the mowing), weed 0..1 stalks of goldenrod, dock and the like
import { noise } from './biome.js';
const cl = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, sm = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); };

export function createCoat(ctx, terrain, bio) {
  const O = { h: 0, thick: 0, tall: 0, weed: 0, edge: 0, room: 9 }, wounds = [], trod = new Map(), C = { wounds, trod };
  // metres to the nearest old wall or fence post, up to 3 m: the lines are stamped into squares of 4 m the first time somebody asks
  let near = null; const lines = () => { near = new Map(); const land = ctx.land || terrain.land, put = (x, z) => { const k = Math.floor(x / 4) * 4099 + Math.floor(z / 4); let a = near.get(k); if (!a) near.set(k, a = []); a.push(x, z); };
    for (const w of land?.walls || []) { const P = w.pts || w; for (let i = 0; i < P.length; i++) put(P[i][0], P[i][1]); } };
  C.wall = (x, z) => { if (!near) lines(); if (!near.size) return 9; let d = 9; const i = Math.floor(x / 4), j = Math.floor(z / 4); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const P = near.get((i + a) * 4099 + j + b); if (P) for (let q = 0; q < P.length; q += 2) { const e = (P[q] - x) ** 2 + (P[q + 1] - z) ** 2; if (e < d) d = e; } } return Math.sqrt(d); };
  C.forget = () => { near = null; };
  // what fire, a blast or a wheel has done to it: 1 untouched .. 0 gone
  const key = (x, z) => Math.floor(x) * 4099 + Math.floor(z);
  C.press = (x, z, r, k = .3) => { for (let i = Math.floor(x - r); i <= x + r; i++) for (let j = Math.floor(z - r); j <= z + r; j++) if (Math.hypot(i + .5 - x, j + .5 - z) < r + .3) { const q = key(i, j); trod.set(q, Math.min(trod.get(q) ?? 1, k)); } if (trod.size > 6000) for (const q of trod.keys()) { trod.delete(q); if (trod.size < 5000) break; } };
  C.left = (x, z) => { let k = trod.size ? trod.get(key(x, z)) ?? 1 : 1; for (const w of wounds) if (Math.abs(w.x - x) < w.r && Math.hypot(w.x - x, w.z - z) < w.r) return 0; return k; };
  // rd metres to the road, op how open the place is, u the yard's own picture (farm/use.js) if it lies in it
  C.at = (x, z, rd = terrain.roadDist(x, z), op = terrain.open(x, z), u = null, line = true) => {
    O.h = O.thick = O.tall = O.weed = O.edge = 0; O.room = 9; const bi = bio.at(x, z), cut = bi === 11; if (rd < 2.35 || op < .10 && !cut) return O;
    const n2 = noise(x, z, 2.7, 52), n9 = noise(x, z, 9, 51), field = cut ? 1 : sm(.18, .55, op); let bare = 0, thing = 0;
    // along the wheel tracks it stands in uneven tongues, 2.6 m from the middle of the road here and 4 m there
    const lip = 2.35 + 1.9 * noise(x, z, 3.7, 63) * noise(x, z, 13, 64), road = sm(lip, lip + .7, rd), verge = road * sm(lip + 4.6, lip + 1.4, rd);
    if (u && u.k > .05) { bare = u.bare; thing = sm(1.25, .15, u.edge) * (1 - sm(.35, .62, bare)); O.room = u.edge; if (u.inside) return O; }
    const wall = line && op > .12 ? sm(2.3, .7, C.wall(x, z)) : 0, rim = cut ? .75 : sm(.10, .30, op) * (1 - sm(.62, .97, op)), left = sm(.40, .62, noise(x, z, 34, 50) * .62 + n9 * .38), wet = (ctx.land || terrain.land)?.water?.(x, z) ?? 9, shore = wet < 1.8 && wet > .08 ? 1 - wet / 1.8 : 0;
    O.edge = Math.max(verge * .8, wall, thing, shore * .8); const yard = u && u.k > .05 ? 1 : 0, rag = .30 + n2 * 1.35, tall = O.tall = cl(Math.max(left * (yard ? .75 : 1), rim, O.edge) * rag * 1.18 - .10);
    const high = (.40 + .42 * noise(x, z, 17, 44)) * (.72 + .5 * n2) * (1 + .22 * Math.max(rim, wall)), low = .11 + .17 * noise(x, z, 5.5, 48); O.h = (low + (high - low) * tall) * (1 - .62 * sm(.05, .26, bare) * (1 - thing * .7));
    O.thick = field * road * (1 - sm(.24, .46, bare + (noise(x, z, .9, 54) - .5) * .22)) * (.62 + .38 * Math.max(tall, noise(x, z, 6, 55))); O.weed = cl((noise(x, z, 26, 46) * .7 + noise(x, z, 6, 47) * .3 - .50) * 4.2) * Math.max(rim, O.edge * .8, left * .22) * (rd > 3.2 ? 1 : 0); return O;
  };
  // for the eyes: height in cm and thickness in hundredths, kept for every square metre somebody has looked over (a table of 16 x 16 m at a time)
  const tiles = new Map(); let last = null, lastK = -1; const G = { h: 0, thick: 0 };
  C.quick = (x, z) => { const i = Math.floor(x), j = Math.floor(z), k = (i >> 4) * 4099 + (j >> 4); if (k !== lastK) { last = tiles.get(k); if (!last) { if (tiles.size > 400) tiles.clear(); tiles.set(k, last = new Uint8Array(512).fill(255)); } lastK = k; }
    const o = ((j & 15) * 16 + (i & 15)) * 2; if (last[o] === 255) { const a = i + .5, b = j + .5, op = terrain.open(a, b), g = op < .10 && bio.at(a, b) !== 11 ? null : C.at(a, b, undefined, op, (terrain.use || (ctx.land || terrain.land)?.use)?.at?.(a, b) || null, false); last[o] = g ? Math.min(254, g.h * 95) : 0; last[o + 1] = g ? Math.min(254, g.thick * 100) : 0; } G.h = last[o] / 100; G.thick = last[o + 1] / 100; return G; };
  // share of a view lost per metre by the grass alone, h metres over the ground: thick at the foot, single stalks at the top
  C.veil = (x, z, h) => { if (h > 1.05) return 0; const g = C.quick(x, z); if (g.thick < .02) return 0; const H = g.h * 1.08 * (trod.size || wounds.length ? C.left(x, z) : 1); return h >= H ? 0 : 1.35 * g.thick * Math.pow(1 - Math.max(0, h) / H, .8); };
  // what a line loses in it: metre by metre from the one who is looked at (b) while the line is lower than the grass, and from the eye (a) when that lies in it too
  C.hides = (ax, ay, az, bx, by, bz) => { const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz); if (L < .6) return 0; let sum = 0, used = 0;
    for (let s = .55; s < L - .3 && s < 26 && sum < 4.5; s++) { const t = 1 - s / L, x = ax + dx * t, z = az + dz * t, h = ay + (by - ay) * t - terrain.height(x, z); if (h > 1.05) break; used = s + .5; sum += C.veil(x, z, h); }
    for (let s = .55; s < L - used - .3 && s < 12 && sum < 4.5; s++) { const t = s / L, x = ax + dx * t, z = az + dz * t, h = ay + (by - ay) * t - terrain.height(x, z); if (h > 1.05) break; sum += C.veil(x, z, h); } return sum; };
  // how well it hides somebody lying there, 0..1 (he must lie in it, not beside it)
  C.bed = (x, z) => { let s = C.veil(x, z, .25) * 2; for (let i = 0; i < 4; i++) s += C.veil(x + [1.1, -1.1, 0, 0][i], z + [0, 0, 1.1, -1.1][i], .25); return 1 - Math.exp(-s / 6 * 3.2); };
  C.heal = () => { trod.clear(); };
  return C;
}
