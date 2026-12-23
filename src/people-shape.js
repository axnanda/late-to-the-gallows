// The shape of a body: one small field of points that moves skin, hands and every garment, and the measures that come with it. Numbers only, no three.js, works in node.
// shape = { height: 1.52..2.03 metres, age: 18..80 years, female: 0..1, the others -1..1 }. Made by tools/people/shape from the MakeHuman body targets (CC0).
export const SHAPE = { // name: [least, middle, most, word]
  height: [1.52, 1.80, 2.03, 'Height'], weight: [-1, 0, 1, 'Weight'], muscle: [-1, 0, 1, 'Strength'], age: [18, 35, 80, 'Age'], female: [0, 0, 1, 'Build'], shoulders: [-1, 0, 1, 'Shoulders'], chest: [-1, 0, 1, 'Chest'], belly: [-1, 0, 1, 'Belly'], hips: [-1, 0, 1, 'Hips'],
  legs: [-1, 0, 1, 'Leg length'], arms: [-1, 0, 1, 'Arm length'], neck: [-1, 0, 1, 'Neck'], hands: [-1, 0, 1, 'Hands'], feet: [-1, 0, 1, 'Feet'],
};
export function tidy(s) { const o = {}; for (const k in SHAPE) { const [a, m, b] = SHAPE[k], v = +s?.[k]; o[k] = s && s[k] !== undefined && s[k] !== null && v === v ? v < a ? a : v > b ? b : v : m; } return o; }
export const plain = s => { for (const k in SHAPE) if (s && s[k] !== undefined && Math.abs(s[k] - SHAPE[k][1]) > 1e-3) return false; return true; };
// what the field understands: every slider -1..1
function slide(s) { s = tidy(s); const h = s.height - 1.8, a = s.age - 35; return { ...s, height: h > 0 ? h / .2 : h / .22, age: a > 0 ? Math.min(1.15, a / 37) : a / 17 }; }
// <measures: written by tools/people/shape/pack.py
const KEYS = 'height eye shoulder hip knee arm leg hand foot width chest waist hips neck thigh upperarm'.split(' '), MID = [1.8, 1.686, 1.4281, .8952, .497, .5567, .7957, .1932, .2681, .4207, .1301, .124, .138, .0604, .0941, .051], END = { // millimetres
  'height+': [200, 191.1, 178.8, 117.7, 48.5, 67.1, 101.4, 17.7, 29.9, 21.6, 8.9, 9.2, 11.2, 4.6, 6.5, 3.6],
  'height-': [-220, -211.2, -198.8, -141.6, -37.3, -73.3, -130.8, -12.1, -16.8, -18.6, -7.7, -9.3, -11.3, -4.1, -6.3, -3.4],
  'weight+': [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 22, 29.4, 15.4, .4, 5.5, 13],
  'weight-': [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -8.4, -16.4, -9.9, -2.5, -12.3, -9.6],
  'muscle+': [0, 0, -0, 0, 0, -0, 0, 0, 0, 0, -2.8, 4, -1.7, 3.9, 2.9, 8.9],
  'muscle-': [0, 0, .2, 0, 0, -0, 0, 0, 0, -9.5, -2.6, 0, 0, -3, -6, -5.2],
  'age+': [-.3, -3.5, 3.2, -5, 16, -29.8, -4.9, -14.8, -0, -7.3, 3.6, 6.5, 6.5, -2, -2.3, -4.5],
  'age-': [.2, 1.1, -1, 1.5, -4.8, 9.1, 1.6, 4.4, 0, 2.2, -1.1, -1.9, -1.9, .6, .7, 1.4],
  'female+': [0, -2.8, 9.1, -57.3, -40.8, -41, -50.4, -26.2, -28.5, -43.4, -25.1, -2, 4.1, -8.7, -6.1, -6.7],
  'female-': [.3, .9, -2.7, 17.2, 12.3, 12.9, 15.2, 8.1, 11.4, 13, 7.9, .7, -1.1, 2.6, 2, 2.1],
  'shoulders+': [0, 0, -1.5, 0, 0, 0, 0, -0, 0, 64.2, -.3, -.1, 0, 0, 0, -0],
  'shoulders-': [0, 0, 1, 0, 0, -.1, 0, -0, 0, -44.9, .3, .1, 0, -0, 0, 0],
  'chest+': [0, 0, -0, 0, 0, 0, 0, 0, 0, .1, 10.5, 2, -0, .1, 0, .6],
  'chest-': [0, -0, .1, 0, 0, 0, 0, 0, 0, -.1, -5.5, -3.1, 0, -1.3, 0, -.2],
  'belly+': [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 13.9, 34.6, 6.1, 0, 0, 0],
  'belly-': [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -7.5, -10.2, -1.8, 0, 0, 0],
  'hips+': [0, -0, -.1, -.4, .2, .3, -1, .1, .1, .1, 8.1, 19.4, 29.3, 0, 11.8, 0],
  'hips-': [0, 0, .1, .3, -.1, -.3, 1.7, -0, -.1, -.1, -7.8, -17.6, -25.2, -0, -10.5, -0],
  'legs+': [0, 5.5, 13.2, 48.7, 35.7, -45.5, 56.1, -7.5, -10.4, -11.6, -4.8, -5.8, -7, -2.5, -3.4, -2.1],
  'legs-': [0, -4.4, -10.4, -40.4, -18.8, 32.9, -47.9, 8.7, 14.7, 10.6, 4.4, 4.5, 5.5, 2.2, 3.4, 1.8],
  'arms+': [0, 0, 0, 0, 0, 87, 0, -0, 0, 0, 0, 0, 0, 0, 0, 0],
  'arms-': [0, 0, 0, 0, 0, -60.5, 0, -0, 0, 0, 0, 0, 0, 0, 0, -0],
  'hands+': [0, 0, 0, 0, 0, 2.4, 0, 32, 0, 0, 0, 0, 0, 0, 0, 0],
  'hands-': [0, 0, 0, 0, 0, -1.6, 0, -19.8, 0, 0, 0, 0, 0, 0, 0, 0],
  'neck+': [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 6.9, 0, 0],
  'neck-': [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -5, 0, 0],
  'feet+': [0, .6, 1.4, 5.1, 12, -4.8, -20, -.8, 43.5, -1.2, -.5, -.6, -.7, -.3, -.4, -.2],
  'feet-': [0, -.4, -.9, -3.3, -6.2, 2.7, 13.2, .7, -28.5, .9, .4, .4, .5, .2, .3, .1],
  'weight*muscle': [0, 0, 0, 0, 0, 0, 0, 0, .8, -0, 8.9, -8.9, -.5, 10.2, 18.1, 16],
  'weight*female': [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -5.1, -1.7, 4.5, -.2, 7.7, -.9],
  'muscle*female': [0, 0, 0, 0, 0, 0, 0, 0, 0, -0, -.6, -9.4, -3.9, -2.8, .7, -2.9],
};
// measures>
function each(s, f) { for (const k in s) { const x = +s[k] || 0; if (x) f(k + (x > 0 ? '+' : '-'), Math.abs(x)); } for (const k of ['weight*muscle', 'weight*female', 'muscle*female']) { const [a, b] = k.split('*'), x = Math.max(+s[a] || 0, 0) * Math.max(+s[b] || 0, 0); if (x) f(k, x); } }
// All lengths in metres, heights above the ground in socks; chest, waist, hips, neck, thigh, upperarm are mean radii. stride 1 = the middle man's; kg = a fair guess.
export function measure(shape) {
  const t = tidy(shape), s = slide(t), v = MID.slice(), o = {}; each(s, (k, x) => { const r = END[k]; if (r) for (let i = 0; i < v.length; i++) v[i] += r[i] * x / 1000; }); KEYS.forEach((k, i) => o[k] = v[i]);
  const mid = k => MID[KEYS.indexOf(k)]; o.height = t.height; o.reach = o.arm + o.hand * .47; o.stride = Math.pow(o.leg / mid('leg'), .9) * (1 - .10 * Math.max(0, t.age - 45) / 35); o.kg = Math.round(80 * Math.pow(t.height / 1.8, 2.1) * (1 + (t.weight > 0 ? .42 : .17) * t.weight + (t.muscle > 0 ? .17 : .11) * t.muscle + .05 * (t.belly + t.hips * .6 + t.chest * .5) + .03 * t.shoulders) * (1 - .15 * t.female)); o.scale = t.height / 1.8; return o;
}

// ---- the field ----
const T = { int16: Int16Array, uint8: Uint8Array }, K = 6, HEAD = new Set([5, 22, 23, 24, 25, 26]);
export function open(buf) {
  const n = new DataView(buf).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), F = { n: H.points, bones: Float32Array.from(H.bones), d: {}, near: new Map() }, o = 4 + n;
  for (const [k, [at, len, type, s]] of Object.entries(H.arrays)) { const a = new T[type](buf, o + at, len); F.d[k] = s === 1 ? a : Float32Array.from(a, x => x * s); }
  const C = F.cell = .06, g = F.grid = new Map(), p = F.d.p; for (let i = 0; i < F.n; i++) { const k = key(Math.floor(p[i * 3] / C), Math.floor(p[i * 3 + 1] / C), Math.floor(p[i * 3 + 2] / C)); let l = g.get(k); if (!l) g.set(k, l = []); l.push(i); }
  F.len = new Float32Array(F.n); const w = F.d.sw; for (let i = 0; i < F.n; i++) F.len[i] = Math.hypot(w[i * 4], w[i * 4 + 1], w[i * 4 + 2], w[i * 4 + 3]) / 255; return F;
}
const key = (x, y, z) => (x + 64) * 16384 + (y + 8) * 128 + z + 64;
// all points within r cells of a cell, looked up once for all vertices that lie in it
function around(F, x, y, z) { const k = key(x, y, z); let a = F.near.get(k); if (a) return a; const l = []; for (let r = 0; r < 6; r++) { for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let e = -r; e <= r; e++) { if (Math.max(Math.abs(i), Math.abs(j), Math.abs(e)) !== r) continue; const q = F.grid.get(key(x + i, y + j, z + e)); if (q) for (const v of q) l.push(v); } if (r && l.length > 20) break; } F.near.set(k, a = Uint16Array.from(l)); return a; }
// Which points carry each vertex: the near ones that hang on the same bones, so that a sleeve never follows the belly. Once a piece; vertices from a to b only, so that it can be done in slices.
export const binding = nv => ({ I: new Uint16Array(nv * K), A: new Float32Array(nv * K), h: new Uint8Array(nv), n: nv, at: 0 });
export function bind(F, pos, si, sw, B = binding(pos.length / 3), a = 0, b = B.n) {
  const p = F.d.p, fi = F.d.si, fw = F.d.sw, C = F.cell, c = new Float64Array(K + 1), ci = new Int32Array(K + 1), W = new Float32Array(57), { I, A } = B;
  for (let v = a; v < b; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2]; let l = 0, hd = 0; for (let k = 0; k < 4; k++) { const j = si[v * 4 + k], w = sw[v * 4 + k] / 255; W[j] += w; if (HEAD.has(j)) hd += sw[v * 4 + k]; } B.h[v] = Math.min(255, hd); for (let k = 0; k < 4; k++) { const q = W[si[v * 4 + k]]; l += q * sw[v * 4 + k] / 255; } l = Math.sqrt(l) || 1; let n = 0;
    const N = around(F, Math.floor(x / C), Math.floor(y / C), Math.floor(z / C)); for (let t = 0; t < N.length; t++) { const i = N[t], dx = p[i * 3] - x, dy = p[i * 3 + 1] - y, dz = p[i * 3 + 2] - z, d2 = dx * dx + dy * dy + dz * dz; if (n > K && d2 >= c[K]) continue; const o = i * 4, s = (W[fi[o]] * fw[o] + W[fi[o + 1]] * fw[o + 1] + W[fi[o + 2]] * fw[o + 2] + W[fi[o + 3]] * fw[o + 3]) / 255, cost = d2 + .02 * (1 - s / l / F.len[i]); let j; if (n <= K) j = n++; else if (cost < c[K]) j = K; else continue; while (j > 0 && c[j - 1] > cost) { c[j] = c[j - 1]; ci[j] = ci[j - 1]; j--; } c[j] = cost; ci[j] = i; }
    for (let k = 0; k < 4; k++) W[si[v * 4 + k]] = 0; const s2 = .6 * Math.max(c[2], 1e-4), z0 = Math.exp(-(c[K] - c[0]) / s2); let sum = 0; for (let k = 0; k < K; k++) { const a = Math.max(Math.exp(-(c[k] - c[0]) / s2) - z0, 1e-6); I[v * K + k] = ci[k]; A[v * K + k] = a; sum += a; } for (let k = 0; k < K; k++) A[v * K + k] /= sum;
  }
  B.at = b; return B;
}
// One body: how far every point of the field moves, and the 57 bone heads of the bind pose
export function mix(F, shape, out) {
  const d = out?.d || new Float32Array(F.n * 3), j = new Float32Array(171); d.fill(0); each(slide(shape), (k, x) => { const a = F.d[k], b = F.d[k + 'j']; if (!a) return; for (let i = 0; i < d.length; i++) d[i] += a[i] * x; for (let i = 0; i < 171; i++) j[i] += b[i] * x; });
  // the head stays a head: it only travels with its bone, and grows a little with a large man
  const h = [j[15], j[16], j[17]]; for (const b of [22, 23, 24, 25, 26]) for (let c = 0; c < 3; c++) j[b * 3 + c] = h[c]; const grow = Math.max(-.035, Math.min(.03, (tidy(shape).height - 1.8) * .12)) - .02 * (+shape?.female || 0) * 0; return { d, bones: F.bones.map((x, i) => x + j[i]), head: h, grow };
}
export function wear(b, pos, m, out = new Float32Array(pos.length), from = 0, to = b.n, o = 0) { // o: first vertex of this piece in pos and out
  const d = m.d, A = b.A, I = b.I, [hx, hy, hz] = m.head; for (let v = from; v < to; v++) { let x = 0, y = 0, z = 0; for (let k = v * K, e = k + K; k < e; k++) { const a = A[k], i = I[k] * 3; x += d[i] * a; y += d[i + 1] * a; z += d[i + 2] * a; } const h = b.h[v] / 255; if (h) { x += (hx - x) * h; y += (hy - y) * h; z += (hz - z) * h; } const q = (v + o) * 3; out[q] = pos[q] + x; out[q + 1] = pos[q + 1] + y; out[q + 2] = pos[q + 2] + z; } return out;
}
// ---- hard things do not bend. G = hard(id, pos, index) once a piece, then stiffen(pos, out, G) after wear(). Game axes: ahead is -z
const WHOLE = /^pack-frame$/;
export function hard(id, pos, index) {
  const n = pos.length / 3, g = new Uint8Array(n), near = new Uint8Array(n), k = new Float32Array(n); if (WHOLE.test(id)) return g.fill(1), { g, near, k, one: true }; if (!/^vest/.test(id)) return null;
  const at = new Map(), up = new Int32Array(n), f = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }; for (let i = 0; i < n; i++) { const q = `${Math.round(pos[i * 3] * 1e4)},${Math.round(pos[i * 3 + 1] * 1e4)},${Math.round(pos[i * 3 + 2] * 1e4)}`; up[i] = i; if (at.has(q)) up[i] = f(at.get(q)); else at.set(q, i); }
  for (let t = 0; t < index.length; t += 3) { const a = f(index[t]); up[f(index[t + 1])] = a; up[f(index[t + 2])] = a; }
  const box = new Map(); for (let i = 0; i < n; i++) { const r = f(i); let b = box.get(r); if (!b) box.set(r, b = [9, 9, 9, -9, -9, -9]); for (let c = 0; c < 3; c++) { b[c] = Math.min(b[c], pos[i * 3 + c]); b[c + 3] = Math.max(b[c + 3], pos[i * 3 + c]); } }
  const H = []; for (let i = 0; i < n; i++) { const b = box.get(f(i)), z = (b[2] + b[5]) / 2; if (b[5] - b[2] < .1 && Math.max(b[3] - b[0], b[4] - b[1]) < .42 && Math.abs(z) > .07) { g[i] = z < 0 ? 1 : 2; H.push(i); } }
  const every = Math.max(1, Math.floor(H.length / 500)), S = H.filter((x, i) => i % every === 0); for (let i = 0; i < n; i++) if (!g[i]) { let m = 9, w = 0; for (const h of S) { const d = (pos[i * 3] - pos[h * 3]) ** 2 + (pos[i * 3 + 1] - pos[h * 3 + 1]) ** 2 + (pos[i * 3 + 2] - pos[h * 3 + 2]) ** 2; if (d < m) { m = d; w = g[h]; } } const e = Math.max(0, 1 - Math.sqrt(m) / .07); near[i] = w; k[i] = e * e * (3 - 2 * e); }
  return { g, near, k, one: false };
}
export function stiffen(pos, out, G) {
  if (!G) return out; const n = pos.length / 3, soft = out.slice(), B = [];
  for (const s of G.one ? [1] : [1, 2]) {
    const a = [0, 0, 0], b = [0, 0, 0]; let c = 0; for (let i = 0; i < n; i++) if (G.g[i] === s) { c++; for (let j = 0; j < 3; j++) { a[j] += pos[i * 3 + j]; b[j] += soft[i * 3 + j]; } } if (!c) continue; for (let j = 0; j < 3; j++) { a[j] /= c; b[j] /= c; }
    // the small turn that fits best: (sum |x|^2 - x x') o = sum x cross y
    let xx = 0, yy = 0, zz = 0, xy = 0, xz = 0, yz = 0, r = [0, 0, 0]; for (let i = 0; i < n; i++) if (G.g[i] === s) { const x = pos[i * 3] - a[0], y = pos[i * 3 + 1] - a[1], z = pos[i * 3 + 2] - a[2], u = soft[i * 3] - b[0] - x, v = soft[i * 3 + 1] - b[1] - y, w = soft[i * 3 + 2] - b[2] - z; xx += y * y + z * z; yy += x * x + z * z; zz += x * x + y * y; xy -= x * y; xz -= x * z; yz -= y * z; r[0] += y * w - z * v; r[1] += z * u - x * w; r[2] += x * v - y * u; }
    const D = xx * (yy * zz - yz * yz) - xy * (xy * zz - yz * xz) + xz * (xy * yz - yy * xz), o = [(r[0] * (yy * zz - yz * yz) - xy * (r[1] * zz - yz * r[2]) + xz * (r[1] * yz - yy * r[2])) / D, (xx * (r[1] * zz - yz * r[2]) - r[0] * (xy * zz - yz * xz) + xz * (xy * r[2] - r[1] * xz)) / D, (xx * (yy * r[2] - r[1] * yz) - xy * (xy * r[2] - r[1] * xz) + r[0] * (xy * yz - yy * xz)) / D];
    const t = Math.hypot(...o) || 1e-9, S = Math.sin(t) / t, C = (1 - Math.cos(t)) / t / t, turn = (x, y, z) => { const ux = o[1] * z - o[2] * y, uy = o[2] * x - o[0] * z, uz = o[0] * y - o[1] * x; return [x + S * ux + C * (o[1] * uz - o[2] * uy) + b[0], y + S * uy + C * (o[2] * ux - o[0] * uz) + b[1], z + S * uz + C * (o[0] * uy - o[1] * ux) + b[2]]; };
    const to = i => turn(pos[i * 3] - a[0], pos[i * 3 + 1] - a[1], pos[i * 3 + 2] - a[2]); let push = 0; if (!G.one) { const e = [], q = s === 1 ? -1 : 1; for (let i = 0; i < n; i += 2) if (G.g[i] === s) e.push(q * (soft[i * 3 + 2] - to(i)[2])); e.sort((x, y) => x - y); push = q * Math.max(0, e[Math.floor(e.length * .85)] || 0); }
    B[s] = i => { const p = to(i); p[2] += push; return p; };
  }
  for (let i = 0; i < n; i++) { const s = G.g[i] || (G.k[i] > 0 ? G.near[i] : 0); if (!s || !B[s]) continue; const p = B[s](i), w = G.g[i] ? 1 : G.k[i]; for (let j = 0; j < 3; j++) out[i * 3 + j] = soft[i * 3 + j] + (p[j] - soft[i * 3 + j]) * w; } return out;
}
