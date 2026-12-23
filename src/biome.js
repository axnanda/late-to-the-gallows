// What kind of wood is this? Twelve kinds of New Hampshire ground, read from a map of the hill (research/woods.md), with
// the numbers everything else needs: how thick the trees stand, which ones, what lies on the floor, how loud a step is,
// how far you see and how well the crowns hide your warmth from above. No three.js in here: also runs in node.
import { rng } from './forest-trees.js';

// stems per hectare (trees of 10 cm and more), m: mean thickness above 10 cm, top: tallest hardwood, crown: where crowns begin (share of height), lean: how crooked,
// hear: loudness of steps, heat: how much warmth gets through to a drone, sight: metres at which half of a view is gone, dead: m3 of dead wood per ha, near: detail reaches this much of the usual distance
const B = (id, name, stems, m, top, crown, hear, heat, sight, dead, near, floor, litter, mix, young) => ({ id, name, stems, m, top, crown, hear, heat, sight, dead, near, floor, litter, mix, young });
// mix: share of each species among the trees; young: plants of the middle storey per hectare. litter: whose leaves lie there (0 maple, 1 oak and beech, 2 birch, 3 needles)
export const BIOMES = [
  B(0, 'water', 0, 5, 10, .3, 1.0, .05, 200, 5, 1, 'water', [0, 0, 0, 0], {}, {}),
  B(1, 'bog edge', 60, 5, 11, .3, .9, .8, 15, 30, .7, 'mud', [.2, 0, 0, .2], { redmaple: 25, tamarack: 40, snag: 25, spruce: 10 }, { alder: 520, winterberry: 160, larchlet: 60 }),
  B(2, 'hemlock ravine', 650, 16, 25, .42, .6, .15, 34, 90, .65, 'needles', [.1, .05, .15, 1], { hemlock: 78, yellowbirch: 12, spruce: 5, redmaple: 5 }, { hemlet: 190, hobble: 70, striped: 24, deadfir: 40, beechlet: 20 }),
  B(3, 'spruce and fir', 1500, 4, 19, .38, .5, .2, 15, 70, .65, 'moss', [0, 0, .12, 1], { spruce: 55, fir: 28, birch: 12, snag: 5 }, { firlet: 620, deadfir: 260, hobble: 60 }),
  B(4, 'ledge woodland', 450, 5, 11, .3, .8, .7, 40, 10, 1, 'granite', [.05, .35, .1, .6], { spruce: 40, oak: 25, pine: 25, birch: 10 }, { firlet: 90, laurel: 170, witch: 40, blueberry: 260 }),
  B(5, 'dry oak and pine', 480, 13, 22, .52, 1.35, .5, 55, 35, 1, 'leaves', [.25, 1, .1, .35], { oak: 45, redmaple: 20, pine: 18, beech: 10, birch: 7 }, { witch: 110, oaklet: 170, beechlet: 90, pinelet: 60, laurel: 80, whip: 90, pole: 60 }),
  B(6, 'northern hardwoods', 600, 12, 25, .56, 1.25, .5, 46, 45, 1, 'leaves', [.75, .75, .25, .08], { sugarmaple: 40, beech: 26, yellowbirch: 21, ash: 6, hemlock: 7 }, { striped: 95, hobble: 210, beechlet: 190, whip: 150, pole: 110, hemlet: 50, maplet: 60 }),
  B(7, 'sugar bush', 230, 24, 25, .5, 1.2, .45, 80, 8, 1, 'leaves', [1, .05, .05, 0], { sugarmaple: 92, ash: 5, yellowbirch: 3 }, { maplet: 40, whip: 20 }),
  B(8, 'old field pine', 550, 16, 23, .5, .6, .25, 30, 15, .65, 'needles', [.2, 0, .2, .9], { pine: 65, redmaple: 15, graybirch: 10, spruce: 6, apple: 4 }, { juniper: 90, pinelet: 110, graylet: 80, whip: 60, deadfir: 60 }),
  B(9, 'maple swamp', 900, 5, 18, .45, 1.1, .5, 25, 50, .65, 'mud', [.8, 0, .15, .3], { redmaple: 45, fir: 25, ash: 12, hemlock: 8, snag: 10 }, { winterberry: 230, firlet: 170, whip: 140, alder: 90, deadfir: 60 }),
  B(10, 'cut-over', 90, 14, 22, .55, 1.7, .9, 25, 60, 1, 'slash', [.35, .1, .35, .1], { redmaple: 30, oak: 20, birch: 25, pine: 15, snag: 10 }, { graylet: 420, whip: 380, maplet: 160, bramble: 700 }),
  B(11, 'open cut', 0, 5, 8, .3, 1.0, 1.0, 120, 2, 1, 'grass', [.05, .05, .2, .05], {}, { juniper: 46, graylet: 120, blueberry: 420, pinelet: 26, bramble: 60 }),
  B(12, 'field', 0, 5, 8, .3, .85, 1.0, 250, 0, 1, 'grass', [.05, 0, .05, 0], {}, { graylet: 34, whip: 40, firlet: 14, juniper: 12, maplet: 24 }),      // these only stand in the rim, where the ground is not open
  // the northern hardwoods come in three phases: the common one above, a white birch bench and a beech thicket
  B(6, 'birch bench', 750, 9, 23, .55, 1.2, .5, 42, 45, 1, 'leaves', [.35, .05, 1, .15], { birch: 60, redmaple: 20, aspen: 10, fir: 10 }, { striped: 70, hobble: 150, firlet: 130, whip: 170, pole: 130, beechlet: 60 }),
  B(6, 'beech thicket', 420, 13, 22, .5, 1.3, .45, 8, 60, .65, 'leaves', [.15, 1, .1, .03], { beech: 66, sugarmaple: 17, yellowbirch: 12, hemlock: 5 }, { beechlet: 4200, beechpole: 480, striped: 40, hobble: 60 }),
];
export const BENCH = 13, THICKET = 14;
const L = (...a) => a, box = p => p.reduce((b, [x, z]) => [Math.min(b[0], x), Math.min(b[1], z), Math.max(b[2], x), Math.max(b[3], z)], [1e9, 1e9, -1e9, -1e9]);
// Old skid trails and footpaths (kept open), with half their width in metres; game trails branch off by themselves.
export const TRAILS = [
  { name: 'tow', w: 1.5, p: L([6, -303], [-2, -289], [-5, -278], [-5, -233], [-33, -164], [-34, -124], [-32, -103], [-37, -85], [-42, -58], [-43, 0], [-46, 9], [-57, 23], [-61, 31], [-63, 101], [-84, 152], [-87, 201], [-100, 232], [-104, 256], [-112, 277], [-115, 311], [-118, 322]) },
  { name: 'gully', w: .8, p: L([34, -297], [27, -288], [26, -282], [54, -264], [104, -240], [144, -237], [153, -227], [186, -209], [193, -202], [208, -181], [229, -161], [233, -152], [232, -145], [228, -140], [214, -130], [190, -106], [174, -79], [160, -62], [122, -37], [89, -8], [84, 1], [78, 6], [77, 11], [82, 14], [86, 17], [86, 21], [80, 28], [71, 32], [69, 38], [76, 53], [90, 72], [90, 78], [85, 83], [63, 90], [54, 94], [50, 98], [65, 122], [66, 138], [63, 146], [37, 167], [18, 193], [-24, 212], [-36, 214], [-66, 214], [-75, 211], [-102, 199], [-111, 200], [-125, 225], [-139, 260], [-146, 316]) },
  { name: 'west', w: 1.2, p: L([6, -330], [-21, -342], [-67, -351], [-93, -361], [-117, -375], [-166, -413], [-178, -431], [-198, -467], [-204, -474], [-209, -476], [-225, -471], [-238, -470], [-308, -473], [-321, -470], [-339, -462], [-349, -453], [-358, -439], [-366, -408], [-376, -398], [-389, -380], [-405, -365], [-408, -359], [-408, -345], [-400, -323], [-396, -295], [-387, -265], [-386, -220], [-391, -193], [-398, -174], [-407, -159], [-418, -155], [-421, -148], [-422, -35], [-428, -2], [-424, 13], [-400, 65], [-398, 109], [-400, 136], [-396, 155], [-390, 169], [-374, 188], [-365, 205], [-355, 226], [-336, 284], [-325, 297], [-306, 308], [-276, 317], [-249, 328], [-226, 340], [-200, 358]) },
  { name: 'notch', w: 1.4, p: L([60, -322], [66, -332], [74, -340], [88, -347], [102, -350], [177, -349], [210, -344], [241, -333], [272, -341], [336, -343], [363, -351], [377, -348], [393, -334], [412, -302], [418, -298], [430, -293], [434, -288], [433, -260], [427, -230], [430, -197], [430, -121], [426, -108], [419, -92], [397, -61], [398, 26], [392, 66], [385, 78], [361, 103], [357, 110], [358, 116], [368, 133], [369, 142], [333, 179], [328, 191], [315, 197], [284, 200], [276, 206], [272, 216], [255, 220], [254, 223], [256, 238], [255, 246], [249, 253], [240, 259], [223, 260], [192, 248], [177, 247], [156, 252], [138, 264], [133, 271], [131, 283], [137, 317], [136, 336], [120, 366], [117, 398], [114, 409], [104, 428], [97, 436], [90, 438], [34, 430], [22, 425], [-14, 404]) },
  { name: 'postroad', w: 2.3, p: L([207, 238], [218, 247], [226, 257], [231, 270], [233, 281], [230, 296], [215, 334], [205, 392], [195, 418], [155, 495], [146, 506], [132, 512], [95, 516], [64, 527], [30, 522], [4, 523], [-22, 529], [-51, 531], [-84, 543], [-106, 546], [-147, 545], [-176, 536], [-201, 532], [-229, 524], [-253, 520], [-262, 516], [-272, 508], [-306, 474], [-320, 455], [-327, 442], [-338, 404], [-352, 372]) },
  { name: 'bank', w: .7, p: L([-50, 528], [-51, 509], [-65, 481], [-66, 460]) },
  { name: 'bog', w: 1.1, p: L([-352, 372], [-350, 391], [-354, 405], [-365, 414], [-386, 425], [-407, 430], [-442, 426], [-479, 427], [-534, 445], [-594, 446], [-625, 450], [-648, 450], [-702, 444], [-746, 425], [-752, 425], [-766, 432], [-775, 433], [-786, 431], [-800, 424]) },
  { name: 'tower', w: 1.2, p: L([436, -296], [462, -291], [469, -285], [483, -265], [490, -261], [503, -260], [508, -256], [525, -230], [542, -196]) },
  { name: 'ledge', w: .7, p: L([-30, -318], [-61, -306], [-106, -284], [-138, -254], [-151, -238], [-168, -234], [-176, -220], [-178, -209], [-173, -199], [-162, -188]) },
  { name: 'sugar', w: 2.0, p: L([-392, 172], [-398, 217], [-398, 258], [-418, 304], [-422, 319], [-421, 330], [-418, 339], [-412, 346], [-404, 352]) },
].map(t => ({ ...t, box: box(t.p) }));
const POLY = { shelf: [[-172, -188], [-152, -188], [-122, -132], [-196, -132]], sugar: [[-560, 20], [-430, 10], [-330, 30], [-318, 110], [-366, 160], [-430, 184], [-500, 170], [-560, 110]], cut: [[50, 238], [120, 236], [186, 238], [192, 268], [150, 286], [96, 304], [48, 306]] };
const inside = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
export const LINE = [[572, -1024], [440, -300], [330, 250], [286, 1024]];

export const hash = (i, j, s) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(s, 1442695041) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); h = Math.imul(h ^ h >>> 15, 1911520717); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
export const noise = (x, z, f, s) => { const u = x / f + 500, v = z / f + 500, i = Math.floor(u), j = Math.floor(v); let a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); return (hash(i, j, s) * (1 - a) + hash(i + 1, j, s) * a) * (1 - b) + (hash(i, j + 1, s) * (1 - a) + hash(i + 1, j + 1, s) * a) * b; };

export function segDist(P, x, z) { let b = 1e9; for (let i = 0; i < P.length - 1; i++) { const ax = P[i][0], az = P[i][1], dx = P[i + 1][0] - ax, dz = P[i + 1][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), d = (x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2; if (d < b) b = d; } return Math.sqrt(b); }

// buf: assets/models/forest-biomes.bin (runs: biome << 12 | length - 1), 1025 x 1025 cells of 2 m
export function createBiomes(buf, terrain) {
  const N = 1025, map = new Uint8Array(N * N), W = new Uint16Array(buf); let o = 0; for (const w of W) { const n = (w & 4095) + 1; map.fill(w >> 12, o, o += n); }
  const raw = (x, z) => { const i = Math.max(0, Math.min(N - 1, Math.round((x + 1024) / 2))), j = Math.max(0, Math.min(N - 1, Math.round((z + 1024) / 2))); const v = map[j * N + i]; return v === 13 ? 6 : v; };
  // index into BIOMES; borders wander by up to 15 m, except where the ground is open or wet (there the map is exact)
  const at = (x, z) => {
    const e = raw(x, z); if (e === 0 || e === 12 || e === 10 || e === 7) return e; const open = terrain?.open?.(x, z) ?? 0;
    let b = raw(x + (noise(x, z, 40, 71) - .5) * 30 + (noise(x, z, 11, 73) - .5) * 9, z + (noise(x, z, 40, 72) - .5) * 30 + (noise(x, z, 11, 74) - .5) * 9); if (b === 0 || b === 12 || b === 7 || b === 10) b = e; if (e === 11 || b === 11) b = open > .3 || segDist(LINE, x, z) < 20 ? 11 : e === 11 ? 6 : e;
    const bench = x > 184 && x < 346 && z > -96 && z < 56 && noise(x, z, 30, 78) > .22; if (b === 5 && bench) return BENCH; if (b !== 6) return b; const dt = Math.hypot(x + 230, z - 20); if (dt < 52 + noise(x, z, 18, 75) * 16) return THICKET; if (bench) return BENCH;
    const p = noise(x, z, 140, 76) * .8 + noise(x, z, 45, 77) * .2; return p > .635 ? BENCH : p < .325 ? THICKET : 6;
  };
  const trail = (x, z) => { let b = 1e9; for (const t of TRAILS) { if (x < t.box[0] - 9 || x > t.box[2] + 9 || z < t.box[1] - 9 || z > t.box[3] + 9) continue; const d = segDist(t.p, x, z) - t.w; if (d < b) b = d; } return b; };   // metres to the edge of the nearest path (< 0 on it), large when none is near
  // metres to the middle of the nearest deer path: they run across the slope, seldom straight
  const deer = (x, z) => { const a = noise(x, z, 46, 81) + noise(x, z, 17, 82) * .22, g = Math.hypot(noise(x + 1, z, 46, 81) + noise(x + 1, z, 17, 82) * .22 - a, noise(x, z + 1, 46, 81) + noise(x, z + 1, 17, 82) * .22 - a) + 2e-3; return Math.abs(a - .6) / g; };
  return { map, N, raw, at, trail, deer, trails: TRAILS, inPoly: (k, x, z) => inside(POLY[k], x, z), biome: (x, z) => BIOMES[at(x, z)] };
}
export { rng };
