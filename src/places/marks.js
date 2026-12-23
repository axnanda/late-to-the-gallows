// The marks: places nobody built with boards. A cairn, a stone-lined spring, a heap of field stones, the bars in a wall, one old pine. They are made of the hill's own scanned stones
// (assets/models/land.bin) and its own trees, so they carry the same lichen, moss, leaves and light as everything round them. Plain numbers, runs in node.
//   piles(shapes)        three shapes joined from the boulders: 'cairn', 'heap', 'basin' (src/stones.js adds them to its own and draws them with the rest)
//   lay({ ... })         puts them on the ground (called at the end of layout() in src/stones.js)
//   MARKS                what lies there, where one can hide (src/places.js reads it; the coordinates are in src/places/plan.js)
import * as THREE from 'three'; import { hash } from '../land.js';
const { sin, cos, PI, max, min, round, sqrt, abs } = Math, TAU = PI * 2;

export const MARK_SHAPES = ['cairn', 'heap', 'basin'];
// loose: [name of the thing (src/places/items.js), [x, null = on the ground, z] in metres from the middle (z = south), yaw in degrees, { lay: on its side }]
export const MARKS = {
  cairn: { loose: [['matches', [.98, null, .55], 20], ['cord', [1.12, null, -.2], 70]], hides: [] },
  spring: { loose: [['water', [-1.75, null, .7], 10], ['mud', [-1.95, null, .15], 0]], hides: [] },
  lonepine: { loose: [['ammo', [.25, null, -1.15], 15], ['scope', [-.75, null, -1.45], 200]], hides: [] },
  barway: { loose: [['aidtin', [2.35, null, -.75], 30]], hides: [] },
  outlook: { loose: [['blanket', [-.7, null, 1.75], 60], ['tourniquet', [.5, null, 1.7], 20]], hides: [] },
};

// Join many placed copies of the boulders into one shape. L: [shape, matrix, tone, ao(x, y, z)] ; lod: which of the boulder's three levels of detail
function join(shapes, L, lod) {
  const G = L.map(l => shapes[l.shape].geos[min(lod + (l.fine ? 0 : 1), 2)]), nv = G.reduce((a, g) => a + g.attributes.position.count, 0), ni = G.reduce((a, g) => a + g.index.count, 0);
  const P = new Float32Array(nv * 3), N = new Int8Array(nv * 4), U = new Float32Array(nv * 2), S = new Uint8Array(nv * 4), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), v = new THREE.Vector3(), nm = new THREE.Matrix3(); let o = 0, q = 0;
  L.forEach((l, k) => { const g = G[k], p = g.attributes.position, n = g.attributes.normal, u = g.attributes.aU, s = g.attributes.aS, ix = g.index; nm.getNormalMatrix(l.m);
    for (let i = 0; i < p.count; i++) { const j = o + i; v.set(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(l.m); P[j * 3] = v.x; P[j * 3 + 1] = v.y; P[j * 3 + 2] = v.z; const dark = l.ao ? l.ao(v.x, v.y, v.z) : 1; v.set(n.getX(i), n.getY(i), n.getZ(i)).applyMatrix3(nm).normalize(); N[j * 4] = round(v.x * 127); N[j * 4 + 1] = round(v.y * 127); N[j * 4 + 2] = round(v.z * 127); U[j * 2] = u.getX(i); U[j * 2 + 1] = u.getY(i); S[j * 4] = s.getX(i); S[j * 4 + 1] = round(s.getY(i) * dark); S[j * 4 + 2] = min(255, round(s.getZ(i) * l.tone)); S[j * 4 + 3] = s.getW(i); }
    for (let i = 0; i < ix.count; i++) I[q + i] = ix.getX(i) + o; o += p.count; q += ix.count; });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(N, 4), 3, 0, true)); g.setAttribute('aU', new THREE.BufferAttribute(U, 2)); g.setAttribute('aS', new THREE.BufferAttribute(S, 4)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}
const FORMS = ['boulder1', 'boulder4', 'boulder6', 'boulder2', 'boulder0', 'boulder9'];                    // the flatter ones: what a man picks out to build with
// One stone: middle x y z, its size [along, up, deep] in metres, turned by yaw, leaning by rx, rz.
function stone(shapes, seed, [x, y, z], [a, b, c], yaw, rx = 0, rz = 0, o = {}) {
  const shape = o.shape || FORMS[Math.floor(hash(seed, 1, 700) * FORMS.length)], B = shapes[shape], e = [0, 1, 2].map(i => B.hi[i] - B.lo[i]), swap = e[2] > e[0], s = swap ? [c / e[0], b / e[1], a / e[2]] : [a / e[0], b / e[1], c / e[2]];      // its long side along the course
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, yaw + (swap ? PI / 2 : 0), rz, 'YXZ')), new THREE.Vector3(...s)); m.multiply(new THREE.Matrix4().makeTranslation(-(B.hi[0] + B.lo[0]) / 2, -(B.hi[1] + B.lo[1]) / 2, -(B.hi[2] + B.lo[2]) / 2));
  return { shape, m, tone: o.tone ?? .74 + .5 * hash(seed, 2, 700), ao: o.ao, fine: o.fine };
}
export function piles(shapes) {
  // A cairn: courses of flat stones, each ring a little inside the one below, every stone lying across the joint under it, small ones wedged between, a long one stood on top.
  const H = 1.62, R = y => .24 + .72 * (1 - y / H) ** .82, dark = (x, y, z) => { const r = R(min(H, max(0, y))), d = sqrt(x * x + z * z); return d > r - .02 ? 1 : max(.16, 1 - (r - .02 - d) * 5.2); }, C = []; let y = -.10, k = 0, turn = 0;
  while (y < H - .12) { const f = max(0, y / H), h = .235 - .085 * f, r = R(max(0, y + h * .4)), n = max(3, round(TAU * r / (.40 - .10 * f))); turn += PI / n + (hash(k, 1, 701) - .5) * .3; let a0 = 0; const w = Array.from({ length: n }, (_, i) => .7 + .6 * hash(k * 40 + i, 2, 701)), sum = w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < n; i++) { const da = w[i] / sum * TAU, a = turn + a0 + da / 2, sd = k * 40 + i, len = da * r * 1.16, hh = h * (1.12 + .34 * hash(sd, 3, 701)), deep = .30 + .14 * hash(sd, 4, 701), rr = r - deep * .46 + (hash(sd, 5, 701) - .5) * .075; a0 += da; C.push(stone(shapes, sd, [sin(a) * rr, y + h / 2 + (hash(sd, 6, 701) - .5) * .05, cos(a) * rr], [len, hh, deep], a + (hash(sd, 7, 701) - .5) * .35, -.10 + (hash(sd, 8, 701) - .5) * .22, (hash(sd, 9, 701) - .5) * .20, { ao: dark })); }
    y += h * .90; k++; }
  const core = [[0, .22, 0, 1.25, .8, 1.2], [.02, .72, 0, .92, .7, .9], [0, 1.16, .02, .55, .62, .55]].map(([x, yy, z, a, b, c], i) => stone(shapes, 900 + i, [x, yy, z], [a, b, c], i * 2, 0, 0, { tone: .5, ao: () => .22, shape: 'boulder0' }));
  const cap = [stone(shapes, 921, [.02, H + .02, 0], [.40, .14, .32], .6, .05, -.06), stone(shapes, 922, [.01, H + .22, .02], [.19, .36, .15], 1.1, .07, .10, { shape: 'boulder5', tone: 1.25 })], foot = Array.from({ length: 9 }, (_, i) => { const a = i / 9 * TAU + hash(i, 1, 702) * .6, d = 1.02 + .42 * hash(i, 2, 702) ** 1.6, s = .15 + .20 * hash(i, 3, 702); return stone(shapes, 940 + i, [sin(a) * d, s * .16, cos(a) * d], [s * 1.35, s * .8, s], hash(i, 4, 702) * 6.28, (hash(i, 5, 702) - .5) * .4, (hash(i, 6, 702) - .5) * .4); });      // some have rolled off
  const all = [...core, ...C, ...cap, ...foot], few = [...core.map(c => ({ ...c, ao: () => .7, tone: .9 })), ...C.filter((_, i) => i % 3 === 0), ...cap];
  const out = { cairn: [join(shapes, all, 0), join(shapes, all, 1), join(shapes, few, 1)] };
  // A heap of field stones: what the plough turned up, tipped off a stone boat at the edge of the field for a hundred years. Long and low, big ones first, the small ones thrown on top.
  { const L = [], hx = 3.1, hz = 1.25, top = (x, z) => .78 * max(0, 1 - (x / hx) ** 2 * .75 - (z / hz) ** 2 * .8); const pit = (x, yy, z) => { const t = top(x, z) + .16; return yy > t - .12 ? 1 : max(.2, 1 - (t - .12 - yy) * 2.2); };
    for (let i = 0; i < 17; i++) { const a = i * 2.399, d = sqrt((i + .5) / 17), x = cos(a) * d * hx * .92, z = sin(a) * d * hz * .92, s = .62 + .62 * hash(i, 1, 703) * (1 - d * .45); L.push(stone(shapes, 1000 + i, [x, s * .10, z], [s * 1.2, s * .72, s * .95], hash(i, 2, 703) * 6.28, (hash(i, 3, 703) - .5) * .4, (hash(i, 4, 703) - .5) * .4, { ao: pit })); }
    for (let i = 0; i < 34; i++) { const a = i * 2.399 + .7, d = sqrt((i + .5) / 34) * .86, x = cos(a) * d * hx * .86, z = sin(a) * d * hz * .86, s = .26 + .32 * hash(i, 5, 703) ** 1.4; L.push(stone(shapes, 1040 + i, [x, top(x, z) + s * .05, z], [s * 1.25, s * .74, s], hash(i, 6, 703) * 6.28, (hash(i, 7, 703) - .5) * .7, (hash(i, 8, 703) - .5) * .7, { ao: pit })); }
    for (let i = 0; i < 12; i++) { const a = hash(i, 1, 704) * 6.28, d = 1.08 + .5 * hash(i, 2, 704), s = .16 + .24 * hash(i, 3, 704); L.push(stone(shapes, 1090 + i, [cos(a) * d * hx, s * .10, sin(a) * d * hz], [s * 1.3, s * .75, s], hash(i, 4, 704) * 6.28, (hash(i, 5, 704) - .5) * .5, (hash(i, 6, 704) - .5) * .5)); }
    out.heap = [join(shapes, L, 0), join(shapes, L, 1), join(shapes, L.filter((_, i) => i < 17 || i < 51 && i % 3 === 0), 1)]; }
  // A spring somebody lined: a ring of stones sunk to their shoulders, two flat ones to kneel on, open where the water runs out (+z).
  { const L = []; for (let i = 0; i < 13; i++) { const a = .52 + i / 12 * (TAU - 1.04), s = .40 + .26 * hash(i, 1, 705), r = 1.16 + (hash(i, 2, 705) - .5) * .16; L.push(stone(shapes, 1200 + i, [sin(a) * r, -.02 + (hash(i, 3, 705) - .5) * .07, cos(a) * r], [s * 1.05, .44 + .18 * hash(i, 4, 705), s * .85], a + (hash(i, 5, 705) - .5) * .5, (hash(i, 6, 705) - .5) * .24, (hash(i, 7, 705) - .5) * .24)); }
    for (let i = 0; i < 9; i++) { const a = .7 + i / 8 * (TAU - 1.4) + .2, s = .24 + .16 * hash(i, 1, 706); L.push(stone(shapes, 1230 + i, [sin(a) * .92, -.20, cos(a) * .92], [s * 1.2, .24, s], a, 0, 0, { tone: .6 })); }
    L.push(stone(shapes, 1250, [-1.55, .02, .62], [.95, .20, .66], 1.25, 0, .03, { shape: 'boulder4' }), stone(shapes, 1251, [.42, -.12, 1.52], [.80, .17, .52], .3, .05, 0, { shape: 'boulder1' }), stone(shapes, 1252, [1.72, .02, .35], [.55, .42, .5], .8, 0, .1), stone(shapes, 1253, [.1, .10, -1.78], [1.15, .72, .85], .4, 0, .08));
    out.basin = [join(shapes, L, 0), join(shapes, L, 1), join(shapes, L.filter((_, i) => i < 13 || i > 21), 1)]; }
  for (const n in out) { const b = out[n][0].boundingBox; out[n] = { lo: b.min.toArray(), hi: b.max.toArray(), geos: out[n] }; } return out;
}

// Put them down. at: height of the ground; settle(x, z, span, yaw, k): the ground's own tilt
export function lay({ add, id, at, land, solids, settle, turn, places }) {
  const P = n => places.find(p => p.id === n), c = P('cairn'), h = P('outlook'), s = P('spring'), low = (x, z, r) => { let m = 1e9; for (let i = 0; i < 12; i++) m = min(m, at(x + cos(i / 12 * TAU) * r, z + sin(i / 12 * TAU) * r)); return min(m, at(x, z)); };
  if (c) { const y = max(low(c.x, c.z, .8), at(c.x, c.z) - .2), k = add(id('cairn'), c.x, y, c.z, turn(.4), 1, 1, 1, 1.3, .16, .56, 0, y + 1.9); solids.push([c.x, c.z, .84, y + 1.3, y, k], [c.x, c.z, .40, y + 1.75, y, k]); /* one tall step: nobody climbs a cairn by walking at it */ land.take(c.x, c.z, 1.7); }
  if (h) { const yaw = h.yaw * PI / 180, y = at(h.x, h.z) - .05, k = add(id('heap'), h.x, y, h.z, settle(h.x, h.z, 1.4, yaw, 1), 1, 1, 1, 2.6, .20, .52, 0, y + 1); for (const [o, r, t] of [[-2.35, .85, .62], [-1.2, 1.12, .84], [0, 1.2, .95], [1.2, 1.12, .84], [2.35, .85, .62]]) { const x = h.x + cos(yaw) * o, z = h.z - sin(yaw) * o; solids.push([x, z, r, at(x, z) + t, y, k]); } land.take(h.x, h.z, 3.8); }
  if (s) { const yaw = s.yaw * PI / 180, pool = land.wetSpots.find(w => w.name === 'spring'), lv = pool?.level || at(s.x, s.z), k = add(id('basin'), s.x, lv + .10, s.z, turn(yaw), 1, 1, 1, 1.5, .62, .46, 0, lv + .5); for (let i = 0; i < 13; i++) { const a = .52 + i / 12 * (TAU - 1.04) + yaw; solids.push([s.x + sin(a) * 1.16, s.z + cos(a) * 1.16, .26, lv + .36, lv - .3, k]); } solids.push([s.x + sin(yaw + PI) * 1.78, s.z + cos(yaw + PI) * 1.78, .5, lv + .5, lv - .3, k]); land.take(s.x, s.z, 2.6); }
}
void abs;
