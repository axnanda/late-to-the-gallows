// Where every tree stands and what it looks like: size curve, spacing, species by ground, colour and leaves left in late
// October, who leans; then, cell by cell when somebody comes near, the middle storey and the dead wood. No three.js: also runs in node.
import { BIOMES, BENCH, THICKET, hash, noise, segDist } from './biome.js';
import { VARIANTS, treeSpec, rng } from './forest-trees.js';
import { tint } from './forest-grow.js'; import { PLACES } from './places/plan.js';

export const HALF = 1024, CELL = 32, GN = 64, STRIDE = 12;            // trees: x y z scale | yaw girth tint lean dir... see F below
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, sm = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export const spec = VARIANTS.map((_, i) => treeSpec(i)), ID = Object.fromEntries(VARIANTS.map((v, i) => [v.name, i]));

// ---- colour and leaves of 20 October: [share of leaves left, colour a, colour b] in sRGB; the sheet's own mean colour is divided out
const lin = c => c.map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }), hex = h => lin([h >> 16, h >> 8 & 255, h & 255]);
const SHEET = { maple: 0xC48B45, birch: 0xB59447, oak: 0x774829, beech: 0xAF8459, striped: 0xB4A562, hobble: 0x784C32, berry: 0x7D4330, larch: 0xAF8643, green: 0x445335, pine: 0x546040, laurel: 0x4A5432, bare: 0x625850, witch: 0xB3974F };
const LOOK = {
  sugarmaple: [.20, 0xB97434, 0xC89A50, 'maple'], redmaple: [.07, 0x88503C, 0xA0643E, 'maple'], birch: [.16, 0xCBA850, 0xB8944A, 'birch'], graybirch: [.15, 0xD6B050, 0xBF9A4C, 'birch'], yellowbirch: [.20, 0xCFA83F, 0xC29A48, 'birch'], aspen: [.38, 0xDDB545, 0xCDB458, 'birch'],
  beech: [.32, 0xB9803F, 0xC08E50, 'beech'], youngbeech: [.95, 0xA8744C, 0xB88A5C, 'beech'], oak: [.84, 0x805036, 0x72503C, 'oak'], ash: [0, 0x8A6A4A, 0x8A6A4A, 'maple'], striped: [.55, 0xDDD07A, 0xCDBE74, 'striped'], hobble: [.45, 0x70443A, 0x9C7446, 'hobble'], witch: [.55, 0xC4AA50, 0xB4924E, 'witch'],
  larch: [.85, 0xD3A23A, 0xC08E3E, 'larch'], apple: [.25, 0xB89A4C, 0x9A8444, 'birch'], maplesap: [.20, 0xB07E42, 0x9A6444, 'maple'], alder: [.18, 0x8E7A44, 0x7E6E44, 'birch'], berry: [.8, 0x82402F, 0x73423A, 'berry'], winterberry: [1, 0x7C6A5C, 0x7C6A5C, 'bare'],
  hemlock: [1, 0x3C4E34, 0x465A3C, 'green'], spruce: [1, 0x3E5138, 0x4A5E42, 'green'], fir: [1, 0x3A5238, 0x46603F, 'green'], pine: [1, 0x4C6344, 0x5C7450, 'pine'], juniper: [1, 0x46563F, 0x545A40, 'green'], laurel: [1, 0x42582E, 0x566A38, 'laurel'], snag: [0, 0x6A5E56, 0x7A7068, 'bare'], whip: [0, 0x6A5E56, 0x8A7E74, 'bare'],
};
for (const k in LOOK) { const [, a, b, s] = LOOK[k], A = hex(a), B = hex(b), S = hex(SHEET[s]); LOOK[k].t = [A.map((v, i) => v / S[i]), B.map((v, i) => v / S[i])]; }
// share of leaves left per kind of model, for the far pictures
export const LEFT = { hemlock: 1, spruce: 1, pine: 1, snag: 1, birch: LOOK.birch[0], maple: .15, beech: LOOK.beech[0], oak: LOOK.oak[0], aspen: LOOK.aspen[0], ash: 0, yellowbirch: LOOK.yellowbirch[0], larch: LOOK.larch[0], apple: LOOK.apple[0] };
const HUE = { redmaple: .1, sugarmaple: .75, oak: .3, beech: .45, birch: .9, yellowbirch: .85, aspen: 1, larch: .8 };                 // 0 dull brown .. 1 fresh yellow, for the picture from far away
// look(species, h1, h2, h3): tint and leaves left for one tree; every tree is its own (hue +-6 degrees, light +-12 %)
const lk = { tint: 0, keep: 1 };
export function look(sp, h1, h2, h3, y = 300, lower = 0) {
  const L = LOOK[sp] || LOOK.snag, [a, b] = L.t, m = h1, l = .88 + h2 * .24, w = (h3 - .5) * .16; const keep = L[0] > .8 || L[0] === 0 ? Math.max(0, L[0] - (L[0] < 1 ? h2 * .25 : 0)) : clamp((L[0] - (y > 420 ? .12 : 0) + lower) * (.22 + 2.3 * h2 * h2), .02, 1);                    // most nearly bare, a few that still hold everything
  lk.tint = tint((a[0] + (b[0] - a[0]) * m) * l * (1 + w * .6), (a[1] + (b[1] - a[1]) * m) * l * (1 - w * .3), (a[2] + (b[2] - a[2]) * m) * l * (1 - w * .9)); lk.keep = keep; return lk;
}
const pickOf = (mix, h) => { let s = 0; for (const k in mix) s += mix[k]; h *= s; for (const k in mix) if ((h -= mix[k]) <= 0) return k; return Object.keys(mix)[0]; };
const CONIFER = new Set(['hemlock', 'spruce', 'fir', 'pine']);
// Which model: by species, thickness d (cm), height H (m), 0 inside the wood .. 1 at an edge, chance
function model(sp, d, H, edge, h, b) {
  switch (sp) {
    case 'hemlock': return H < 13 ? ID.hemlockC : edge > .4 || h < .42 ? ID.hemlockA : ID.hemlockB;
    case 'spruce': return edge > .4 || h < .2 ? ID.spruceA : H < 12 && h < .55 ? ID.firA : ID.spruceB;
    case 'fir': return edge > .5 && h < .6 ? ID.spruceA : ID.firA;
    case 'pine': return edge > .4 || (b === 8 && h < .45) || H < 15 ? ID.pineB : ID.pineA;
    case 'birch': return d < 13.5 ? ID.birchC : h < .2 ? ID.birchB : ID.birchA; case 'graybirch': return h < .5 ? ID.birchB : ID.birchC;
    case 'beech': return d < 13 ? (h < .7 ? ID.poleC : ID.beechB) : d > 25 ? ID.beechA : ID.beechB;
    case 'oak': return d < 13 ? ID.poleB : d > 24 ? ID.oakA : ID.oakB;
    case 'yellowbirch': return d < 13 ? ID.poleB : ID.ybirch; case 'aspen': return ID.aspen; case 'ash': return ID.ash; case 'tamarack': return ID.tamarack; case 'apple': return ID.apple;
    case 'snag': return b === 3 || b === 9 && h < .5 ? ID.snagB : h < .62 ? ID.snagA : h < .82 ? ID.snagB : ID.stub;
    default: return (b === 7 && d > 26) || (edge > .6 && d > 30) ? ID.mapleC : d < 13.5 ? (h < .5 ? ID.poleA : ID.poleB) : h < .5 ? ID.mapleA : ID.mapleB;
  }
}
const LOOKOF = { tamarack: 'larch' };

export const CORE = [-620, -420, 420, 660];
// ctx: terrain, land, keepClear; biomes from createBiomes. Returns columns, sorted by 32 m cell with the largest trees first in each.
export function plantTrees(ctx, bio) {
  const terrain = ctx.terrain, land = ctx.land || terrain.land, keep = [...(ctx.keepClear || []), { x: -397, z: 363, r: 4 }], S = 2.6, n = Math.floor(2 * HALF / S), [sx, sz] = terrain.start, [ox, oz] = terrain.site, eye = terrain.height(sx, sz) + 1.7, view = Math.atan2(ox - sx, oz - sz);
  const kx = new Map(); for (const k of keep) for (let i = Math.floor((k.x - k.r - 2) / 16); i <= Math.floor((k.x + k.r + 2) / 16); i++) for (let j = Math.floor((k.z - k.r - 2) / 16); j <= Math.floor((k.z + k.r + 2) / 16); j++) { const q = i * 4096 + j; (kx.get(q) || kx.set(q, []).get(q)).push(k); }
  const clear = (x, z, r) => { const L = kx.get(Math.floor(x / 16) * 4096 + Math.floor(z / 16)); if (L) for (const k of L) if (Math.hypot(x - k.x, z - k.z) < k.r + r) return false; return true; };
  const coarse = new Uint8Array(256 * 256); for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) coarse[j * 256 + i] = bio.at(-HALF + (i + .5) * 8, -HALF + (j + .5) * 8);
  const near = new Float32Array(256 * 256); for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) { const x = -HALF + (i + .5) * 8, z = -HALF + (j + .5) * 8, w = (noise(x, z, 60, 61) - .5) * 60, out = Math.max(CORE[0] - x, x - CORE[2], CORE[1] - z, z - CORE[3]) + w; near[j * 256 + i] = out < 0 ? 1 : Math.max(sm(60, 0, out), sm(31, 20, terrain.roadDist(x, z)), pathNear(bio, x, z)); }
  const size = (i, j, m) => 10 - m * Math.log(1 - hash(i, j, 21) * .9999), out = [], C = { bio: coarse };
  // one tree: everything about it is a function of its place, so it is the same in every game
  const grow = (x, z, sp, d, bi, edge, k, H) => {
    const h = s => hash(Math.round(x * 16), Math.round(z * 16), s), B = BIOMES[bi], y = terrain.height(x, z), top = CONIFER.has(sp) ? Math.max(B.top, sp === 'pine' ? B.top + 3 : 0) : B.top, b = B.id; H ??= (1.3 + top * (1 - Math.exp(-.055 * d))) * (.90 + h(31) * .2) * (edge > .5 ? .86 : 1);
    let v = model(sp, d, H, edge, h(32), b), s = H / spec[v].H; if (v === ID.stub) s = .5 + h(33) * .9; else if (v === ID.snagA) s = .5 + h(33) * .8; s = clamp(s, .45, 1.5); const g = clamp(d / 200 / (spec[v].r * s) / (spec[v].stems > 1 ? 1.25 : 1), .3, 2.2);
    const L = look(LOOKOF[sp] || sp, h(34), h(35), h(36), y), slope = terrain.height(x + 3, z) - terrain.height(x - 3, z), slz = terrain.height(x, z + 3) - terrain.height(x, z - 3), sl = Math.hypot(slope, slz) / 6;
    const soft = sp === 'birch' || sp === 'graybirch', hung = h(37) < (b === 9 || b === 3 ? .035 : .014), lean = hung ? .28 + h(38) * .6 : h(38) ** 3 * .16 + sl * h(39) * .12 + (soft ? h(39) ** 2 * .16 : 0) + (sp === 'apple' ? .2 * h(39) : 0), dir = hung || sl < .25 ? h(40) * 6.283 : Math.atan2(-slz, -slope) + (h(40) - .5) * 1.6, bow = soft && h(41) < .10 ? .25 + h(42) * .75 : d < 13 ? h(41) ** 4 * .5 : 0;
    out.push({ x, y: y - .05 - sl * d * .005, z, s, yaw: h(43) * 6.283, g, tint: L.tint, keep: L.keep, dir, lean, bow, v, r: d / 200, H: spec[v].H * s, R: spec[v].R * s, sp, d, k, con: CONIFER.has(sp) ? 1 : 0, hue: (HUE[sp] ?? .3) * (.8 + L.keep * .2), cov: CONIFER.has(sp) ? 1 : .35 + L.keep * .5 });
  };
  const nr = { y: 1 };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const r0 = hash(i, j, 5), x = -HALF + (i + .5 + (hash(i, j, 1) - .5) * .94) * S, z = -HALF + (j + .5 + (hash(i, j, 2) - .5) * .94) * S; if (Math.abs(x) > HALF - 3 || Math.abs(z) > HALF - 3) continue;
    const ci = clamp((x + (hash(i, j, 3) - .5) * 9 + HALF) / 8 | 0, 0, 255), cj = clamp((z + (hash(i, j, 4) - .5) * 9 + HALF) / 8 | 0, 0, 255), bi = coarse[cj * 256 + ci], B = BIOMES[bi]; if (!B.stems) continue;
    const full = near[cj * 256 + ci], dense = B.stems * full + Math.min(180, B.stems) * (1 - full), P = dense * S * S / 1e4; if (r0 > P * (.62 + noise(x, z, 21, 6) * .76)) continue;
    const op = terrain.open(x, z), rd = terrain.roadDist(x, z); if (op > .30 + hash(i, j, 7) * .12) continue; let d = Math.min(80, full > .5 ? size(i, j, B.m) : 16 + size(i, j, B.m) * .85); const rad = d / 200;
    if (rd < 3.7 + rad * 3 + hash(i, j, 8) * 1.5) continue; const tr = bio.trail(x, z); if (tr < .35 + rad) continue; if (!clear(x, z, .5 + rad)) continue; if (land?.free && !land.free(x, z, rad + .25)) continue;
    // two big trees never stand shoulder to shoulder
    if (d > 27) { let bigger = false; for (let b = -1; b <= 1 && !bigger; b++) for (let a = -1; a <= 1; a++) if ((a || b) && hash(i + a, j + b, 5) < P * .9 && size(i + a, j + b, B.m) > 27 && hash(i + a, j + b, 21) > hash(i, j, 21)) { bigger = true; break; } if (bigger) d = 10 + hash(i, j, 22) * 6; }
    if (bio.inPoly('shelf', x, z) && hash(i, j, 9) < .93) continue; { const ex = (x - 160) / 22, ez = (z - 250) / 15; if (ex * ex + ez * ez < 1) continue; } { const q = Math.hypot(x - 134, z - 360); if (q < 13) continue; }
    const blow = Math.hypot(x + 30, z - 250); let sp = pickOf(B.mix, hash(i, j, 10)), H; if (blow < 40 && hash(i, j, 11) < .78 * sm(42, 26, blow)) { if (hash(i, j, 12) < .4) continue; sp = 'snag'; }
    if (hash(i, j, 13) < .035 && sp !== 'snag') sp = 'snag'; const edge = Math.max(sm(.02, .2, op), sm(11, 5, rd), tr < 2 ? .5 : 0);
    if (Math.max(Math.abs(terrain.height(x + 1.5, z) - terrain.height(x - 1.5, z)), Math.abs(terrain.height(x, z + 1.5) - terrain.height(x, z - 1.5))) > 3.6) continue;                         // nothing grows on a cliff face
    const ds = Math.hypot(x - sx, z - sz); if (ds < 13 + hash(i, j, 14) * 4) continue;
    if (ds < 330) { let a = Math.abs(Math.atan2(x - sx, z - sz) - view); a = Math.min(a, 6.2832 - a); if (a < .62) { const room = eye - ds * Math.tan(a < .40 ? .150 : .150 - (a - .40) * .55) - terrain.height(x, z), est = 1.3 + (B.top + 3) * (1 - Math.exp(-.055 * d)) * 1.1; if (est > room) { if (room < 2.6) continue; H = room * .92; d = clamp(H * 1.1, 4, d); if (H < 7) sp = hash(i, j, 15) < .5 ? 'spruce' : 'graybirch'; } } }   // the lookout keeps its view
    grow(x, z, sp, d, bi, edge, 0, H);
  }
  // poles of the beech thicket and of the hardwoods: too thin to count, thick enough to bump into
  const S2 = 3.3, n2 = Math.floor(2 * HALF / S2); for (let j = 0; j < n2; j++) for (let i = 0; i < n2; i++) { const x = -HALF + (i + .5 + (hash(i, j, 51) - .5) * .96) * S2, z = -HALF + (j + .5 + (hash(i, j, 52) - .5) * .96) * S2, ci = clamp((x + HALF) / 8 | 0, 0, 255), cj = clamp((z + HALF) / 8 | 0, 0, 255), B = BIOMES[coarse[cj * 256 + ci]], q = (B.young.beechpole || 0) + (B.young.pole || 0); if (!q || near[cj * 256 + ci] < .5 || hash(i, j, 53) > q * S2 * S2 / 1e4 * (.4 + noise(x, z, 15, 54) * 1.2)) continue; if (terrain.open(x, z) > .25 || terrain.roadDist(x, z) < 4.2 || bio.trail(x, z) < .5 || !clear(x, z, .6) || (land?.free && !land.free(x, z, .3))) continue; const ds = Math.hypot(x - sx, z - sz); if (ds < 90) continue; const beech = hash(i, j, 55) * q < (B.young.beechpole || 0) || hash(i, j, 56) < .35, d = 6 + hash(i, j, 57) * 5; grow(x, z, beech ? 'beech' : 'redmaple', d, coarse[cj * 256 + ci], 0, 1, 5 + d * .75 + hash(i, j, 58) * 2); }
  // planted by people: two huge maples at the burying ground, an old orchard round the cellar hole
  const set = (x, z, sp, d, H, v) => { if (!clear(x, z, .5) || terrain.roadDist(x, z) < 3 || (land?.free && !land.free(x, z, .5))) return; const bi = coarse[clamp((z + HALF) / 8 | 0, 0, 255) * 256 + clamp((x + HALF) / 8 | 0, 0, 255)]; grow(x, z, sp, d, bi || 6, .8, 0, H); if (v !== undefined) { const t = out[out.length - 1]; t.v = v; t.s = H / spec[v].H; t.g = clamp(d / 200 / (spec[v].r * t.s), .3, 2.2); t.H = H; t.R = spec[v].R * t.s; t.lean *= .3; } };
  set(125.5, 352.6, 'sugarmaple', 96, 24, ID.mapleC); set(142.4, 367.6, 'sugarmaple', 84, 22.5, ID.mapleC);
  { const p = PLACES.find(q => q.id === 'lonepine'); if (p) set(p.x, p.z, 'pine', 104, 27.5, ID.pineB); }                    // MAP: the lone pine of the north field: it grew in the open and kept its limbs
  for (let a = 0; a < 7; a++) for (let b = 0; b < 6; b++) { const x = 44 + a * 9 * .97 + b * 2.1 + (hash(a, b, 61) - .5) * 1.2, z = 446 + b * 9 - a * 1.4 + (hash(a, b, 62) - .5) * 1.2; if (Math.hypot(x - 74, z - 464) < 9 || Math.hypot(x - 96, z - 452) < 3 || bio.trail(x, z) < 1 || hash(a, b, 63) < .16) continue; set(x, z, 'apple', 22 + hash(a, b, 64) * 16, 4 + hash(a, b, 65) * 2, ID.apple); }
  const cellOf = t => clamp((t.x + HALF) / CELL | 0, 0, GN - 1) + GN * clamp((t.z + HALF) / CELL | 0, 0, GN - 1); for (const t of out) t.c = cellOf(t); out.sort((a, b) => a.c - b.c || b.H * b.R - a.H * a.R);
  C.trees = out; C.near = near; C.clear = clear; return C;
}
function pathNear(bio, x, z) { let b = 0; for (const t of bio.trails) { if (x < t.box[0] - 60 || x > t.box[2] + 60 || z < t.box[1] - 60 || z > t.box[3] + 60) continue; b = Math.max(b, sm(62, 34, segDist(t.p, x, z))); } return b; }

// ---- the middle storey of one 32 m cell: saplings, brush, whips, dead firs. The same every time. ----
const LOW = {                                                            // plant: [models, look, lowest and highest scale, how clumped (0 even .. 1 patches), sits: 1 also right at paths]
  striped: [['striped'], 'striped', .55, 1.3, .4], hobble: [['hobble'], 'hobble', .7, 1.35, .9, 1], beechlet: [['beechSapA', 'beechSapB', 'beechSapA'], 'youngbeech', .6, 1.35, .7], whip: [['whip'], 'whip', .6, 1.45, .3], hemlet: [['hemSap'], 'hemlock', .35, 1.5, .6], maplet: [['mapleSap'], 'maplesap', .45, 1.3, .5],
  firlet: [['firSap'], 'fir', .35, 1.7, .75], deadfir: [['deadfir'], 'snag', .55, 1.5, .5], laurel: [['laurel'], 'laurel', .7, 1.4, .9], witch: [['witch'], 'witch', .7, 1.3, .5], oaklet: [['oakSap'], 'oak', .5, 1.4, .5], pinelet: [['pineSap'], 'pine', .4, 1.6, .7], graylet: [['whipB'], 'graybirch', .5, 1.2, .6], alder: [['alder'], 'alder', .7, 1.3, .6], winterberry: [['winterberry'], 'winterberry', .7, 1.3, .7],
  juniper: [['juniper'], 'juniper', .6, 1.5, .5, 1], larchlet: [['tamarack'], 'larch', .2, .4, .3],
};
export const brushAt = (x, z) => .35 + 1.3 * sm(.3, .75, noise(x, z, 17, 91) * .65 + noise(x, z, 6, 92) * .35);                    // how thick the middle storey stands just here, about 1 on average: placing and seeing use the same
// A generator: it stops for breath now and then, so that a frame never waits for a thicket.
export function* growLow(ctx, bio, P, c, cap = 1024, gone = []) {
  const terrain = ctx.terrain, land = ctx.land || terrain.land, x0 = -HALF + (c % GN) * CELL, z0 = -HALF + (c / GN | 0) * CELL, R = rng(c * 7919 + 101), out = [], [sx, sz] = terrain.start, seen = new Map(); let tries = 0;
  for (let q = 0; q < 16; q++) { const bi = P.bio[Math.min(255, (z0 + (q >> 2) * 8 + HALF) / 8 + 0 | 0) * 256 + Math.min(255, (x0 + (q & 3) * 8 + HALF) / 8 | 0)]; seen.set(bi, (seen.get(bi) || 0) + 1 / 16); }
  for (const [bi, share] of seen) { const Y = BIOMES[bi].young; for (const k in Y) { const L = LOW[k]; if (!L) continue; const N = Y[k] * CELL * CELL / 1e4 * share / ((1 - L[4]) * .74 + L[4] * .43) / .52; for (let i = 0, m = Math.floor(N + R()); i < m && out.length < cap * STRIDE; i++) {
    let x = x0 + R() * CELL, z = z0 + R() * CELL; const h1 = R(), h2 = R(), h3 = R(), h4 = R(), h5 = R(), h6 = R(); if ((++tries & 31) === 0) yield; if (P.bio[clamp((z + HALF) / 8 | 0, 0, 255) * 256 + clamp((x + HALF) / 8 | 0, 0, 255)] !== bi) continue;
    if (h1 > (1 - L[4]) * .74 + L[4] * sm(.42, .72, noise(x, z, 11 + k.length, 100 + k.charCodeAt(0) + k.length)) * 1.3) continue; if (h2 * 1.6 > brushAt(x, z)) continue;
    const op = terrain.open(x, z), rd = terrain.roadDist(x, z), tr = bio.trail(x, z); if (rd < (L[5] ? 3.6 : 4.4) || (op > .55 && k !== 'juniper') || tr < (L[5] ? .25 : .6) || !P.clear(x, z, .8) || (land?.free && !land.free(x, z, .3))) continue; if (bi !== THICKET && tr > 3 && bio.deer(x, z) < .8) continue; if (bi === THICKET && bio.deer(x, z) < .55) continue; if (Math.hypot(x - sx, z - sz) < 11 || gone.some(g => Math.hypot(x - g.x, z - g.z) < g.r)) continue;
    const v = ID[L[0][Math.floor(h3 * L[0].length)]], y = terrain.height(x, z); let s = L[2] + (L[3] - L[2]) * h4 ** 1.4; const room = lookout(terrain, x, z, y); if (spec[v].H * s > room) { if (room < .8) continue; s = room / spec[v].H; if (s < .22) continue; } const l = look(L[1], h4, h5, h6, y, k === 'beechlet' ? .05 : 0);
    out.push(x, y - .03, z, s, h1 * 6.283 * 7 % 6.283, .8 + h5 * .5, l.tint, l.keep, h6 * 6.283, h5 ** 3 * .35, 0, v); } } }
  return Float32Array.from(out);
}
function lookout(terrain, x, z, y) { const [sx, sz] = terrain.start, [ox, oz] = terrain.site, ds = Math.hypot(x - sx, z - sz); if (ds > 330) return 1e3; let a = Math.abs(Math.atan2(x - sx, z - sz) - Math.atan2(ox - sx, oz - sz)); a = Math.min(a, 6.2832 - a); if (a > .62) return 1e3; return terrain.height(sx, sz) + 1.7 - ds * Math.tan(a < .40 ? .150 : .150 - (a - .40) * .55) - y; }

// ---- dead wood of one 32 m cell: logs in every stage of decay, stumps, slash. Rows: kind, x, z, length share, yaw, sink, tint light, moss 0..1
export const DEAD = { log: 0, stump: 1, slash: 2 };
export function growDead(ctx, bio, P, c) {
  const terrain = ctx.terrain, land = ctx.land || terrain.land, x0 = -HALF + (c % GN) * CELL, z0 = -HALF + (c / GN | 0) * CELL, R = rng(c * 104729 + 7), out = [], at = (x, z) => P.bio[clamp((z + HALF) / 8 | 0, 0, 255) * 256 + clamp((x + HALF) / 8 | 0, 0, 255)];
  const bi = at(x0 + 16, z0 + 16), B = BIOMES[bi]; if (P.near[clamp((z0 + 16 + HALF) / 8 | 0, 0, 255) * 256 + clamp((x0 + 16 + HALF) / 8 | 0, 0, 255)] < .5) return out;
  const free = (x, z, r, road) => terrain.open(x, z) < .3 && terrain.roadDist(x, z) > road && bio.trail(x, z) > r * .5 && P.clear(x, z, r) && !(land?.free && !land.free(x, z, r * .5));
  const wet = B.id === 2 || B.id === 3 || B.id === 9 || B.id === 1 ? .75 : B.id === 5 || B.id === 4 ? .12 : .4;
  for (let i = 0, n = Math.floor(B.dead * .30 + R() * 1.6); i < n; i++) { const x = x0 + R() * CELL, z = z0 + R() * CELL, age = R(), len = .55 + R() * .8, yaw = R() < .5 ? -.78 + (R() - .5) * 1.1 : R() * 6.283, h = R(), m = R(); let ok = true; for (let k = -2; k <= 2 && ok; k++) if (!free(x + Math.cos(yaw) * k * 1.9 * len, z - Math.sin(yaw) * k * 1.9 * len, 1.2, 4.6)) ok = false; if (ok) out.push({ t: DEAD.log, x, z, s: len, yaw, age, h, moss: clamp(age * 1.1 * wet + (m - .5) * .3), b: B.id }); }
  for (let i = 0, n = Math.floor((B.id === 10 ? 26 : B.id === 7 ? 2 : 2.6) + R()); i < n; i++) { const x = x0 + R() * CELL, z = z0 + R() * CELL, s = .55 + R() * .6, age = B.id === 10 ? R() * .2 : R(), h = R(), yaw = R() * 6.283; if (free(x, z, .7, 4)) out.push({ t: DEAD.stump, x, z, s, yaw, age, h, moss: clamp(age * wet + .1), b: B.id }); }
  for (let i = 0, n = Math.floor((B.id === 10 ? 5 : B.id === 7 ? .5 : .32) + R()); i < n; i++) { const x = x0 + R() * CELL, z = z0 + R() * CELL, s = .7 + R() * .7, yaw = R() * 6.283, h = R(); if (free(x, z, 1.6, 4.5)) out.push({ t: DEAD.slash, x, z, s, yaw, age: R(), h, moss: 0, b: B.id }); }
  // the blowdown: one storm, everything lying the same way across everything else
  for (let k = 0; k < 40; k++) { const a = k * 2.39996, q = 34 * Math.sqrt((k + .5) / 40), x = -30 + Math.cos(a) * q, z = 250 + Math.sin(a) * q; if (Math.floor((x + HALF) / CELL) + GN * Math.floor((z + HALF) / CELL) !== c) continue; const h = R(), yaw = -.62 + (R() - .5) * .7 + (R() < .12 ? 1.4 : 0), s = .72 + R() * .55; if (free(x, z, 1, 6)) out.push({ t: DEAD.log, thrown: 1, up: R() < .45 ? R() * .8 : 0, x, z, s, yaw, age: .1 + R() * .4, h, moss: R() * .4, b: B.id }); }
  for (const m of land?.mounds || []) if (Math.floor((m.x + HALF) / CELL) + GN * Math.floor((m.z + HALF) / CELL) === c) out.push({ t: DEAD.log, thrown: 1, x: m.x + Math.sin(m.yaw) * 5.2, z: m.z + Math.cos(m.yaw) * 5.2, s: 1, yaw: m.yaw - Math.PI / 2, age: .1 + R() * .25, h: R(), moss: R() * .25, b: B.id });
  return out;
}
