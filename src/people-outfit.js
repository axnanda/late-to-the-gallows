// What the player wears, piece by piece. Every piece is one file in assets/models/you (mesh, colour, normals), loaded when somebody
// puts it on, then copied with the others into one mesh and one atlas, so a dressed person is one draw call (two with ghillie strips).
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { open as openField, bind, binding, mix, wear, hard, stiffen } from './people-shape.js';

const at = f => new URL('../assets/models/you/' + f, import.meta.url).href, AW = 4096, AH = 2560;
export const OUTFIT = {
  head: ['none', 'beanie', 'boonie', 'headset', 'helmet', 'rig'],
  top: ['flannel', 'wool', 'canvas', 'shell', 'cold', 'ghillie'],
  legs: ['canvas', 'wool', 'softshell'],
  feet: ['pac', 'hiker', 'mocs'],
  hands: ['bare', 'wool', 'leather', 'tac', 'thin'],
  vest: ['none', 'belt', 'rig', 'plates'],
  pack: ['none', 'ruck', 'tech', 'frame'],
};
export const PRESETS = {
  you: { head: 'beanie', top: 'wool', legs: 'canvas', feet: 'pac', hands: 'wool', vest: 'belt', pack: 'ruck' },
  you_tech: { head: 'headset', top: 'shell', legs: 'softshell', feet: 'hiker', hands: 'tac', vest: 'rig', pack: 'tech' },
  you_ghillie: { head: 'beanie', top: 'ghillie', legs: 'canvas', feet: 'mocs', hands: 'wool', vest: 'none', pack: 'none' },
};
const OPERATORS = [
  { head: 'rig', top: 'flannel', legs: 'canvas', feet: 'mocs', hands: 'thin', vest: 'none', pack: 'none' },
  { head: 'rig', top: 'shell', legs: 'canvas', feet: 'mocs', hands: 'thin', vest: 'none', pack: 'none' },
  { head: 'rig', top: 'wool', legs: 'softshell', feet: 'hiker', hands: 'thin', vest: 'none', pack: 'none' },
];
export const operatorSlots = seed => ({ ...OPERATORS[Math.abs(Math.floor(seed)) % OPERATORS.length] });
// Where each kind of piece lives in the atlas: x, y, width, height. Hands and sleeves are seen from 30 cm and get the room; the rest is seen from 1 m and more.
const CELL = { top: [0, 0, 2048, 2048], hands: [2048, 0, 2048, 1024], legs: [2048, 1024, 1024, 1024], pack: [3072, 1024, 1024, 1024], vest: [0, 2048, 1024, 512], feet: [1024, 2048, 512, 512], head: [1536, 2048, 512, 512], face: [2048, 2048, 1024, 512], more: [3072, 2048, 512, 512] };
const ORDER = ['hands', 'top', 'legs', 'feet', 'vest', 'face', 'head', 'more', 'pack']; // the pack comes last, so a seated person can be drawn without it
// ---- room for what is worn on top ----
// How far the clothes stand out from the middle of the body, by direction (48) and height (4 cm a row up to the chest, then angles over the shoulder).
// Vests and packs were cut on the canvas jacket; over anything thicker or thinner they move by the difference.
const GA = 48, GR = 26, polar = { r: 0, a: 0, v: 0, x: 0, y: 0, z: 0 };
function girthAt(x, y, z) { const o = polar, cy = Math.min(y, 1.36), dy = y - cy, dz = z - .012, h = Math.hypot(x, dz); o.r = Math.hypot(h, dy) || 1e-6; o.a = (Math.atan2(x, -dz) / (Math.PI * 2) + .5) * GA; o.v = Math.min(GR - 1.01, Math.max(0, y <= 1.36 ? (y - .84) / .04 : 13 + Math.atan2(dy, h) / (Math.PI / 2) * 12)); o.x = x / o.r; o.y = dy / o.r; o.z = dz / o.r; return o; }
function girth(pos, si, sw, o, n) {
  const M = new Float32Array(GA * GR); for (let i = o; i < o + n; i++) { let arm = 0; for (let j = 0; j < 4; j++) { const b = si[i * 4 + j]; if (b > 6 && b < 14 && b !== 10 || b > 26) arm += sw[i * 4 + j]; } if (arm > 110) continue; const p = girthAt(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]), k = Math.floor(p.v) * GA + Math.floor(p.a) % GA; if (p.r > M[k]) M[k] = p.r; }
  for (let t = 0; t < 40; t++) { let holes = 0; const was = M.slice(); for (let r = 0; r < GR; r++) for (let a = 0; a < GA; a++) { if (was[r * GA + a]) continue; let s = 0, c = 0; for (const [dr, da] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const q = was[Math.min(GR - 1, Math.max(0, r + dr)) * GA + (a + da + GA) % GA]; if (q) { s += q; c++; } } if (c) M[r * GA + a] = s / c; else holes++; } if (!holes) break; }
  return M; }
const soften = (M, k = 2) => { for (; k > 0; k--) { const w = M.slice(); for (let r = 0; r < GR; r++) for (let a = 0; a < GA; a++) { const A = r * GA, u = Math.max(0, r - 1) * GA, d = Math.min(GR - 1, r + 1) * GA; M[A + a] = w[A + a] * .4 + (w[A + (a + 1) % GA] + w[A + (a + GA - 1) % GA] + w[u + a] + w[d + a]) * .15; } } return M; };
const look = (M, p) => { const r = Math.floor(p.v), f = p.v - r, a = Math.floor(p.a), g = p.a - a, at = (i, j) => M[i * GA + j % GA]; return (at(r, a) * (1 - g) + at(r, a + 1) * g) * (1 - f) + (at(r + 1, a) * (1 - g) + at(r + 1, a + 1) * g) * f; };
// Trousers go under the hem of the jacket: above it nothing of them may stand out further than its inside
const MIDS = [[1 / 3, 1 / 3, 1 / 3], [.5, .5, 0], [0, .5, .5], [.5, 0, .5], [.6, .2, .2], [.2, .6, .2], [.2, .2, .6]];
function tuck(got, pos, si, sw) {
  const top = got.find(g => g.cell === 'top'), legs = got.find(g => g.cell === 'legs'); if (!top || !legs) return; let Y1 = 0; for (let i = legs.o; i < legs.o + legs.p.verts; i++) Y1 = Math.max(Y1, pos[i * 3 + 1]); /* the waistband sits closer: the back bends, the hips do not */ const N = 26, y0 = .66, dy = .02, M = new Float32Array(GA * N).fill(9), cell = (x, y, z) => { const p = girthAt(x, y, z), r = Math.floor((y - y0) / dy); return r < 0 || r >= N ? -1 : r * GA + Math.floor(p.a) % GA; };
  for (let i = top.o; i < top.o + top.p.verts; i++) { let arm = 0; for (let j = 0; j < 4; j++) { const b = si[i * 4 + j]; if (b > 6 && b < 14 && b !== 10 || b > 26) arm += sw[i * 4 + j]; } if (arm > 110) continue; const k = cell(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); if (k >= 0 && polar.r < M[k]) M[k] = polar.r; }
  // the flat middle of every triangle too: that is where trousers came through
  { const ix = top.p.lods[0], o = top.o * 3, free = i => { let arm = 0; for (let j = 0; j < 4; j++) { const b = si[(top.o + i) * 4 + j]; if (b > 6 && b < 14 && b !== 10 || b > 26) arm += sw[(top.o + i) * 4 + j]; } return arm <= 110; }; for (let t = 0; t < ix.length; t += 3) { const A = o + ix[t] * 3, B = o + ix[t + 1] * 3, C = o + ix[t + 2] * 3; if (pos[A + 1] > y0 + N * dy + .03 || !free(ix[t]) || !free(ix[t + 1]) || !free(ix[t + 2])) continue; for (let u = 0; u < 7; u++) { const [p, q, r] = MIDS[u], k = cell(pos[A] * p + pos[B] * q + pos[C] * r, pos[A + 1] * p + pos[B + 1] * q + pos[C + 1] * r, pos[A + 2] * p + pos[B + 2] * q + pos[C + 2] * r); if (k >= 0 && polar.r < M[k]) M[k] = polar.r; } } }
  for (let a = 0; a < GA; a++) { let low = N; for (let r = 0; r < N; r++) if (M[r * GA + a] < 9) { low = r; break; } for (let r = low + 1; r < N; r++) if (M[r * GA + a] > 8) M[r * GA + a] = M[(r - 1) * GA + a]; for (let r = low - 1; r >= 0; r--) M[r * GA + a] = M[(r + 1) * GA + a] + .009; }
  { const w = M.slice(); for (let r = 0; r < N; r++) for (let a = 0; a < GA; a++) M[r * GA + a] = Math.min(w[r * GA + a], w[r * GA + (a + 1) % GA] + .003, w[r * GA + (a + GA - 1) % GA] + .003, w[Math.min(N - 1, r + 1) * GA + a] + .006); }
  for (let i = legs.o; i < legs.o + legs.p.verts; i++) { const y = pos[i * 3 + 1]; if (y < y0) continue; const p = girthAt(pos[i * 3], y, pos[i * 3 + 2]), f = Math.min(N - 1.001, (y - y0) / dy), r = Math.floor(f), u = f - r, a = Math.floor(p.a), g = p.a - a, at = (j, k) => Math.min(M[j * GA + k % GA], 1), lim = (at(r, a) * (1 - g) + at(r, a + 1) * g) * (1 - u) + (at(r + 1, a) * (1 - g) + at(r + 1, a + 1) * g) * u - .006 - .024 * Math.min(1, Math.max(0, (y / Y1 - .915) / .06)), d = lim - p.r; if (d < 0) { pos[i * 3] += p.x * d; pos[i * 3 + 2] += p.z * d; } }
}
// The shirt under a closed jacket keeps well inside it: only the neck of it is seen.
function hide(got, s, pos) { const g = got.find(q => q.cell === 'face'); if (!g) return; const top = s.top === 'shell' || s.top === 'cold' ? 1.512 : 1.478; for (let i = g.o; i < g.o + g.p.verts; i++) { const y = pos[i * 3 + 1], k = Math.min(1, Math.max(0, (top - y) / .05)); if (!k) continue; const f = 1 - .38 * k; pos[i * 3] *= f; pos[i * 3 + 2] = .01 + (pos[i * 3 + 2] - .01) * f; pos[i * 3 + 1] = y - .02 * k; } }
// A sleeve or trouser leg somebody tore a bandage from: the lower half of the sleeve is gone and the undershirt shows, or a wide strip is missing above the knee.
export const TORN = ['armL', 'armR', 'legL', 'legR'];
function tear(got, s, pos, part, si, sw) {
  for (const z of TORN) { if (!s['torn' + z]) continue; const arm = z[0] === 'a', m = z[3] === 'L' ? -1 : 1, g = got.find(q => q.cell === (arm ? 'top' : 'legs')); if (!g) continue;
    const ax = m * (arm ? .390 : .114), ay = arm ? 1.212 : .72, az = arm ? -.014 : 0, dx = m * (arm ? .199 : 0), dy = arm ? -.164 : -.26, dz = arm ? -.075 : 0, L2 = dx * dx + dy * dy + dz * dz, a = arm ? .42 : .12, b = arm ? 2 : .8;
    for (let i = g.o; i < g.o + g.p.verts; i++) { const X = pos[i * 3], Y = pos[i * 3 + 1], Z = pos[i * 3 + 2]; if (X * m < .02 || !arm && Y > .75) continue; if (arm) { let w = 0; for (let j = 0; j < 4; j++) { const b = si[i * 4 + j]; if (b > 6 && b < 14 && b !== 10 || b > 26) w += sw[i * 4 + j]; } if (w < 128) continue; } const t = ((X - ax) * dx + (Y - ay) * dy + (Z - az) * dz) / L2, u = arm ? t : t + .1 * Math.sin(X * 60 + Z * 40); if (u < a || u > b || arm && t > 1.3) continue;
      const cx = ax + dx * t, cy = ay + dy * t, cz = az + dz * t, r = Math.hypot(X - cx, Y - cy, Z - cz) || 1e-6, want = arm ? .050 - .017 * Math.min(1, t) : r - .006, soft = Math.min(1, (u - a) / .06, (b - u) / .06), k = 1 + (Math.min(1, (want + Math.max(0, r - want) * .1) / r) - 1) * soft;
      pos[i * 3] = cx + (X - cx) * k; pos[i * 3 + 1] = cy + (Y - cy) * k; pos[i * 3 + 2] = cz + (Z - cz) * k; part[i * 4 + 1] = 60; }
  } }
// got: the pieces already copied into the arrays (g.o = first vertex)
function fit(got, pos, si, sw, part) {
  const top = got.find(g => g.cell === 'top'), vest = got.find(g => g.cell === 'vest'), pack = got.find(g => g.cell === 'pack'), ref = (vest || pack)?.p.girth; if (!top || !ref) return; const G = Float32Array.from(ref, v => v / 1000), T = girth(pos, si, sw, top.o, top.p.verts), clampd = d => Math.min(.075, Math.max(-.014, d));
  const D = new Float32Array(GA * GR); for (let i = 0; i < D.length; i++) D[i] = clampd(T[i] - G[i]); soften(D, 3);
  if (vest) for (let i = vest.o; i < vest.o + vest.p.verts; i++) { const p = girthAt(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]), d = look(D, p); pos[i * 3] += p.x * d; pos[i * 3 + 1] += p.y * d; pos[i * 3 + 2] += p.z * d; }
  if (!pack) return press(); const Q = D.slice(), B = []; if (vest) { const V = girth(pos, si, sw, vest.o, vest.p.verts), W = new Float32Array(GA * GR); for (let i = vest.o; i < vest.o + vest.p.verts; i++) { const p = girthAt(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]), k = Math.floor(p.v) * GA + Math.floor(p.a) % GA; W[k] = V[k]; } for (let i = 0; i < Q.length; i++) if (W[i]) Q[i] = Math.max(Q[i], Math.min(W[i] - G[i], D[i] + .034)); }
  for (let r = 5; r < 15; r++) for (let a = -5; a < 5; a++) { const i = r * GA + (a + GA) % GA; let v = Math.max(D[i], 0); if (vest) { v = Math.max(v, Q[i]); } B.push(v); } B.sort((a, b) => a - b); const back = B[Math.floor(B.length * .85)] || 0; soften(Q, 3);
  // the bag is one stiff thing and moves straight back; its straps follow the shoulders and the chest
  for (let i = pack.o; i < pack.o + pack.p.verts; i++) { const p = girthAt(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]), away = Math.abs(p.a / GA - .5) * Math.PI * 2, t = Math.min(1, Math.max(0, (away - 1.45) / .6)), k = p.v > 17 ? t * Math.max(0, 1 - (p.v - 17) / 4) + (p.r > .36 ? 1 : 0) * (1 - Math.max(0, 1 - (p.v - 17) / 4)) : t, d = look(Q, p) * (1 - k); pos[i * 3] += p.x * d; pos[i * 3 + 1] += p.y * d; pos[i * 3 + 2] += p.z * d + back * k; }
  press();
  // Cloth gives way: under a strap, a plate or a bag the jacket is pressed in, and rises again beside it
  function press() {
    const I = new Float32Array(GA * GR).fill(9); for (const g of [vest, pack]) if (g) for (let i = g.o; i < g.o + g.p.verts; i++) { const p = girthAt(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]), k = Math.floor(p.v) * GA + Math.floor(p.a) % GA; if (p.r < I[k]) I[k] = p.r; }
    for (let t = 0; t < 6; t++) { const w = I.slice(); for (let r = 0; r < GR; r++) for (let a = 0; a < GA; a++) { const k = r * GA + a; I[k] = Math.min(w[k], Math.min(w[r * GA + (a + 1) % GA], w[r * GA + (a + GA - 1) % GA], w[Math.max(0, r - 1) * GA + a], w[Math.min(GR - 1, r + 1) * GA + a]) + .010); } }
    // The collar is not pressed: it lies over the straps, lifted by as much as they need
    const O = new Float32Array(GA * GR), C = new Float32Array(GA * GR).fill(9), tie = i => part[i * 4 + 1] === 100; for (const g of [vest, pack]) if (g) for (let i = g.o; i < g.o + g.p.verts; i++) { const p = girthAt(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); if (p.v < 14 || p.r > .3) continue; const k = Math.floor(p.v) * GA + Math.floor(p.a) % GA; O[k] = Math.max(O[k], p.r); }
    for (let i = top.o; i < top.o + top.p.verts; i++) if (tie(i)) { const p = girthAt(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]), k = Math.floor(p.v) * GA + Math.floor(p.a) % GA; C[k] = Math.min(C[k], p.r); }
    const L = O.map((o, k) => o && C[k] < 9 ? Math.min(.022, Math.max(0, o + .003 - C[k])) : 0); { const w = L.slice(); for (let r = 0; r < GR; r++) for (let a = 0; a < GA; a++) for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = Math.min(GR - 1, Math.max(0, r + y)) * GA + (a + x + GA) % GA; L[r * GA + a] = Math.max(L[r * GA + a], w[q] * .8); } } soften(L, 2);
    for (let i = top.o; i < top.o + top.p.verts; i++) { const p = girthAt(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); let d; if (tie(i)) d = look(L, p); else { let arm = 0; for (let j = 0; j < 4; j++) { const b = si[i * 4 + j]; if (b > 6 && b < 14 && b !== 10 || b > 26) arm += sw[i * 4 + j]; } if (arm > 150) continue; d = Math.max(p.v > 16 ? (pos[i * 3 + 1] > 1.465 ? -.003 : -.012) : -.06, look(I, p) - .003 - p.r) * (arm > 90 ? (150 - arm) / 60 : 1); if (d >= 0) continue; } pos[i * 3] += p.x * d; pos[i * 3 + 1] += p.y * d; pos[i * 3 + 2] += p.z * d; }
  }
}

export const ZONES = ['head', 'chest', 'belly', 'back', 'armL', 'armR', 'sleeveL', 'sleeveR', 'handL', 'handR', 'thighL', 'thighR', 'shinL', 'shinR'];
export const ZONE_SETS = { face: ['head'], arms: ['armL', 'armR'], sleeves: ['sleeveL', 'sleeveR'], hands: ['handL', 'handR'], gloves: ['handL', 'handR'], thighs: ['thighL', 'thighR'], shins: ['shinL', 'shinR'], knees: ['thighL', 'thighR', 'shinL', 'shinR'], legs: ['thighL', 'thighR', 'shinL', 'shinR'], body: ['chest', 'belly', 'back'], front: ['chest', 'belly', 'thighL', 'thighR', 'shinL', 'shinR', 'sleeveL', 'sleeveR', 'handL', 'handR'], all: ZONES };
export const STAINS = { blood: 0, mud: 1, water: 2, wet: 2, soot: 3, ash: 3 };

// ---- files ----
const cache = new Map(), told = new Set(), STANDIN = { 'top-wool': 'top-canvas', 'top-shell': 'top-canvas', 'top-flannel': 'top-canvas', 'top-cold': 'top-wool', 'hands-thin': 'hands-tac' };
const missing = new Set();
async function read(id) {
  if (missing.has(id)) throw new Error(id + ' is not made yet');
  const r = await fetch(at(id + '.bin')); if (!r.ok) { missing.add(id); throw new Error(id + ' ' + r.status); } const buf = await r.arrayBuffer(); await MeshoptDecoder.ready; const n = new DataView(buf).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), base = 4 + n, u8 = ([o, l]) => new Uint8Array(buf, base + o, l);
  const st = {}; for (const [k, [o, l, s]] of Object.entries(H.streams)) { const t = new Uint8Array(H.verts * s); MeshoptDecoder.decodeVertexBuffer(t, H.verts, s, u8([o, l])); st[k] = t; } const p16 = new Int16Array(st.pos.buffer), pos = new Float32Array(H.verts * 3), k = H.scale / 32767; for (let i = 0; i < H.verts; i++) { pos[i * 3] = p16[i * 4] * k; pos[i * 3 + 1] = p16[i * 4 + 1] * k + 1; pos[i * 3 + 2] = p16[i * 4 + 2] * k; }
  const lods = H.lods.map(([o, l, c]) => { const t = new Uint8Array(c * 4); MeshoptDecoder.decodeIndexBuffer(t, c, 4, u8([o, l])); return new Uint32Array(t.buffer); });
  if (id === 'top-canvas' || id === 'top-flannel') apart(pos, new Int8Array(st.nor.buffer), st.part);
  return { id, verts: H.verts, pos, nor: new Int8Array(st.nor.buffer), uv: new Uint16Array(st.uv.buffer), si: st.si, sw: st.sw, part: st.part, lods, size: H.size, girth: H.girth || null, blobs: [H.color, H.normal].map(s => new Blob([u8(s)], { type: 'image/avif' })), pics: {} };
}
// The two sides of a turned-down collar lie so close that the inner one came through in dark patches: every point of it (part.y 100) goes 1.5 mm the way it looks, points of one place together.
function apart(pos, nor, part) {
  const M = new Map(), n = pos.length / 3, on = i => part[i * 4 + 1] === 100 && pos[i * 3 + 1] > 1.40 && Math.hypot(pos[i * 3], pos[i * 3 + 2] - .02) < .24, l = []; for (let i = 0; i < n; i++) if (on(i)) { const k = Math.round(pos[i * 3] * 1e4) + '_' + Math.round(pos[i * 3 + 1] * 1e4) + '_' + Math.round(pos[i * 3 + 2] * 1e4); let m = M.get(k); if (!m) M.set(k, m = [0, 0, 0]); for (let c = 0; c < 3; c++) m[c] += nor[i * 4 + c]; l.push([i, m]); }
  for (const [i, m] of l) { const d = .0015 * Math.min(1, (pos[i * 3 + 1] - 1.40) / .03) / (Math.hypot(...m) || 1); for (let c = 0; c < 3; c++) pos[i * 3 + c] += m[c] * d; }
}
export const piece = id => { let p = cache.get(id); if (!p) { cache.set(id, p = read(id)); p.catch(() => cache.delete(id)); } return p; };
const picture = async (b, w, h) => { const o = { resizeWidth: w, resizeHeight: h, resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }, im = await createImageBitmap(b, o); return im.width === w && im.height === h || im.width < 8 ? im : createImageBitmap(im, o); }; // the camera rig hands out smaller ones
const pictures = (p, w, h, nw, nh) => Promise.all([picture(p.blobs[0], w, h), picture(p.blobs[1], nw, nh)]);

// The wide collars of coat and shirt come closer to the neck. One smooth map of space, the same for all layers, so that none runs through another
function snug(got, pos, part) {
  const g = got.find(q => q.cell === 'top'); if (!g || g.id === 'top-shell') return; const cold = g.id === 'top-cold'; if (cold && !got.some(q => q.id === 'hood-up')) return; const o = g.o, e = o + g.p.verts, N = 32, at = (x, z) => ((Math.atan2(x, .02 - z) / 6.28318 + 1) * N) % N, R = new Float32Array(N).fill(.12); let far = 0, m = 0;
  for (let i = o; i < e; i++) { const y = pos[i * 3 + 1]; if (part[i * 4 + 1] !== 100 || y < 1.5) continue; const x = pos[i * 3], z = pos[i * 3 + 2], r = Math.hypot(x, z - .02), a = at(x, z) | 0; if (r < R[a]) R[a] = r; if (r > .09) { far += r; m++; } } if (!m) return; if (cold) R.fill(.082); // the coat closes round the neck of its hood
  for (let k = 0; k < 3; k++) { const S = R.slice(); for (let a = 0; a < N; a++) R[a] = Math.min(R[a], (S[(a + N - 1) % N] + S[a] * 2 + S[(a + 1) % N]) / 4); } const K = 1 - Math.min(1, Math.max(.30, (cold ? .014 : .035) / (far / m - (cold ? .082 : .055))));
  for (const c of got) if (c === g || c.cell === 'face' || cold && c.cell === 'more') for (let i = c.o; i < c.o + c.p.verts; i++) { const y = pos[i * 3 + 1], low = c !== g && c.cell === 'more' ? Math.min(1, Math.max(0, (1.575 - y) / .03)) : c === g ? 1 : Math.min(1, (1.505 + Math.min(.035, Math.max(0, pos[i * 3 + 2])) - y) / .03); if (y < 1.43 && c === g || low <= 0) continue; const x = pos[i * 3], z = pos[i * 3 + 2] - .02, r = Math.hypot(x, z); if (r > .24) continue; const a = at(x, z + .02), b = a | 0, r0 = R[b] + (R[(b + 1) % N] - R[b]) * (a - b); if (r <= r0) continue;
    let u = Math.min(1, (y - 1.43) / .07), v = Math.min(1, (.24 - r) / .09); u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); if (y < 1.43) u = 0; const q = (r0 + (r - r0) * (1 - K * u * v * low)) / r; pos[i * 3] = x * q; pos[i * 3 + 2] = z * q + .02; if (c.cell === 'face') pos[i * 3 + 1] -= .05 * low * Math.min(1, (r - r0) / .025); } // the bare shoulders under it go along, a little deeper
}

// ---- another body under the same clothes ----
let field = null, F = null; export const shapes = () => field ||= fetch(new URL('../assets/models/people-shape.bin', import.meta.url).href).then(r => { if (!r.ok) throw new Error('people-shape.bin ' + r.status); return r.arrayBuffer(); }).then(b => F = openField(b)); shapes.now = () => F;
// points of a piece that lie in one place (seams of the picture)
function weld(p) { if (p.weld) return p.weld; const n = p.verts, P = p.pos, R = p.weld = new Uint32Array(n), size = 1 << Math.ceil(Math.log2(n * 2)), T = new Int32Array(size).fill(-1); for (let i = 0; i < n; i++) { const x = Math.round(P[i * 3] * 1e4), y = Math.round(P[i * 3 + 1] * 1e4), z = Math.round(P[i * 3 + 2] * 1e4); let h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & size - 1; for (;;) { const j = T[h]; if (j < 0) { T[h] = R[i] = i; break; } if (Math.round(P[j * 3] * 1e4) === x && Math.round(P[j * 3 + 1] * 1e4) === y && Math.round(P[j * 3 + 2] * 1e4) === z) { R[i] = j; break; } h = h + 1 & size - 1; } } return R; }
const breath = () => new Promise(r => setTimeout(r));
// Finds out once a piece which points of the field carry it (about 1 microsecond a vertex), a few milliseconds at a time. Things on the head and frames are one hard block.
export async function carry(p, slice = 6) { if (p.B?.at >= p.verts) return p; return p.binds ||= (async () => { await shapes(); const B = p.B ||= binding(p.verts); let t = performance.now(); while (B.at < p.verts) { bind(F, p.pos, p.si, p.sw, B, B.at, Math.min(p.verts, B.at + 1500)); if (performance.now() - t > slice) { await breath(); t = performance.now(); } } if (p.hard === undefined) p.hard = /^(vest|pack-frame)/.test(p.id || '') ? hard(p.id, p.pos, p.lods[0]) : null; await breath(); weld(p); return p; })(); }
export const carried = p => p.B?.at >= p.verts;
// base = { pos, nor (Int8, 4 a vertex), nv, lods: [index arrays], got: [{ p, o }], shade: geometry with userData.of } -> the same people-shaped thing for another body m = mix(F, shape). old: an earlier result that may be written over.
export function refit(base, m, old, normals = true) {
  const S = old?.base === base ? old : { base, pos: new Float32Array(base.pos.length), nor: base.nor.slice() }, { pos } = S; for (const g of base.got) { const a = g.o * 3, b = a + g.p.verts * 3; wear(g.p.B, base.pos, m, pos, 0, g.p.verts, g.o); if (g.p.hard) { const q = base.pos.subarray(a, b), w = pos.subarray(a, b); stiffen(q, w, g.p.hard); } }
  if (normals) renormal(base, S); return S;
}
// Normals follow: the stored ones, turned by as much as the faces round each point have turned
function renormal(base, S) {
  const I = base.lods[0], nv = base.nv, P0 = base.pos, P = S.pos, faces = (P, out) => { out.fill(0); for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], u = P[c] - P[a], v = P[c + 1] - P[a + 1], w = P[c + 2] - P[a + 2], nx = y * w - z * v, ny = z * u - x * w, nz = x * v - y * u; for (const k of [a, b, c]) { const r = R[k / 3] * 3; out[r] += nx; out[r + 1] += ny; out[r + 2] += nz; } } return out; };
  let R = base.weld; if (!R) { R = base.weld = new Uint32Array(nv); for (const { p, o } of base.got) { const q = weld(p); for (let i = 0; i < q.length; i++) R[o + i] = q[i] + o; } base.m0 = faces(P0, new Float32Array(nv * 3)); }
  const m0 = base.m0, m1 = faces(P, base.m1 ||= new Float32Array(nv * 3)), N0 = base.nor, N = S.nor; for (let i = 0; i < nv; i++) { const r = R[i] * 3, a = Math.hypot(m0[r], m0[r + 1], m0[r + 2]) || 1, b = Math.hypot(m1[r], m1[r + 1], m1[r + 2]) || 1, x = N0[i * 4] / 127 + m1[r] / b - m0[r] / a, y = N0[i * 4 + 1] / 127 + m1[r + 1] / b - m0[r + 1] / a, z = N0[i * 4 + 2] / 127 + m1[r + 2] / b - m0[r + 2] / a, l = 127 / (Math.hypot(x, y, z) || 1); N[i * 4] = x * l; N[i * 4 + 1] = y * l; N[i * 4 + 2] = z * l; }
}
// The drawn shapes of one body: own places and normals, everything else shared with the closet the clothes came from
export function suit(from, m, old, normals = true) {
  const base = from.base, S = refit(base, m, old?.S, normals); if (old?.S === S) { S.at.needsUpdate = true; if (normals) S.an.needsUpdate = true; } else { S.at = new THREE.BufferAttribute(S.pos, 3); S.an = new THREE.BufferAttribute(S.nor, 4, true); }
  const o = old?.S === S ? old : { S, seat: from.seat, lods: from.lods.map(g => { const b = new THREE.BufferGeometry(); for (const k in g.attributes) b.setAttribute(k, k === 'position' ? S.at : k === 'normal' ? S.an : g.attributes[k]); b.setIndex(g.index); b.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .95, 0), 1.5); return b; }), dispose() { for (const g of o.lods) { g.deleteAttribute('position'); g.dispose(); } o.shade?.dispose(); } };
  const s0 = from.shade; if (s0) { const of = s0.userData.of, P0 = s0.attributes.position.array, q = o.shade ? o.shade.attributes.position.array : new Float32Array(P0.length); for (let j = 0; j < of.length; j++) { const i = of[j] * 3; for (let c = 0; c < 3; c++) q[j * 3 + c] = P0[j * 3 + c] + S.pos[i + c] - base.pos[i + c]; } if (o.shade) o.shade.attributes.position.needsUpdate = true; else { const b = o.shade = new THREE.BufferGeometry(); for (const k in s0.attributes) b.setAttribute(k, k === 'position' ? new THREE.BufferAttribute(q, 3) : s0.attributes[k]); b.setIndex(s0.index); b.boundingSphere = o.lods[0].boundingSphere; } for (const g of o.lods) g.userData.shade = o.shade; }
  return o;
}
export { mix };

// ---- one dressed person ----
export function createWardrobe(ctx, tools) {
  let detail = null; const ONE = { value: null }, box = (w, h) => new THREE.Box2(new THREE.Vector2(0, 0), new THREE.Vector2(w, h)), V2 = new THREE.Vector2();
  const start = (async () => {
    const r = await fetch(at('weave.avif')); if (!r.ok) throw new Error('weave ' + r.status); const bm = await createImageBitmap(new Blob([await r.arrayBuffer()], { type: 'image/avif' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), s = bm.width, n = bm.height / s, c = new OffscreenCanvas(s, bm.height), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bm, 0, 0); const d = new Uint8Array(g.getImageData(0, 0, s, bm.height).data.buffer);
    detail = new THREE.DataArrayTexture(d, s, s, n); detail.wrapS = detail.wrapT = THREE.RepeatWrapping; detail.minFilter = THREE.LinearMipmapLinearFilter; detail.magFilter = THREE.LinearFilter; detail.generateMipmaps = true; detail.anisotropy = 8; detail.needsUpdate = true; ONE.value = detail; bm.close();
  })();

  const need = s => { const o = [['hands', 'hands-' + s.hands], ['top', 'top-' + (s.top === 'ghillie' ? 'canvas' : s.top)], ['legs', 'legs-' + s.legs], ['feet', 'feet-' + s.feet], ['face', 'under']]; if (s.vest !== 'none' && s.top !== 'cold') o.push(['vest', 'vest-' + s.vest]); if (s.top === 'cold') o.push(['more', s.head === 'none' || s.head === 'beanie' ? 'hood-up' : 'hood-down']); if (s.pack !== 'none') o.push(['pack', 'pack-' + s.pack]); if (s.head !== 'none') o.push(['head', 'head-' + s.head]); return o.sort((a, b) => ORDER.indexOf(a[0]) - ORDER.indexOf(b[0])); };

  // res: size of the colour atlas against the full 4096 x 2560, nres: of the normal atlas
  function person(res = 1, nres = 1) {
    // Packed on the chip where it can (colour BC7, normals BC5, roughness BC4: 30 MB for the player at best); plain where nothing is packed
    const X = ctx.gfx?.textures, A = X?.atlas?.(AW * res, AH * res, { kind: 'colour', grid: 512 * res, name: 'clothes-colour' }), packed = !!A; if (!packed && X?.chip && res + nres > 1) res = nres = .5;
    const mk = (k, srgb) => { const t = new THREE.WebGLRenderTarget(AW * k, AH * k, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 8, colorSpace: srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace }); t.texture.flipY = false; return t; };
    const plain = packed ? [] : [mk(res, true), mk(nres, false)], N = packed && X.atlas(AW * nres, AH * nres, { kind: 'normal', grid: 512 * nres, name: 'clothes-normal' }), Q = packed && X.atlas(AW * nres, AH * nres, { kind: 'grey', from: 'b', grid: 512 * nres, name: 'clothes-rough' });
    const D = { slots: null, lods: null, seat: null, ghillie: null, material: null, packed }, inCell = {}; let turn = 0, wish = {};
    const m = new THREE.MeshStandardMaterial({ map: packed ? A : plain[0].texture, normalMap: packed ? N : plain[1].texture, roughnessMap: packed ? Q : null, roughness: 1, metalness: 0, side: THREE.DoubleSide }); m.name = 'people-hero'; D.material = tools.hero(m, ONE);
    D.dress = async slots => {
      const my = ++turn, s = wish = { ...PRESETS.you, ...wish, ...slots }; for (const k in OUTFIT) if (!OUTFIT[k].includes(s[k])) s[k] = PRESETS.you[k]; for (const z of TORN) if (!(('torn' + z) in slots) && slots[z[0] === 'a' ? 'top' : 'legs']) delete s['torn' + z]; // fresh clothes are whole again
      const list = need(s); await start;
      const got = (await Promise.all(list.map(async ([cell, id]) => { try { const p = await piece(id).catch(e => STANDIN[id] ? piece(STANDIN[id]) : Promise.reject(e)), c = CELL[cell], pics = inCell[cell] === id ? null : await pictures(p, c[2] * res, c[3] * res, c[2] * nres, c[3] * nres); return { cell, id, p, pics }; } catch (e) { if (!told.has(id)) { told.add(id); console.warn('outfit: ' + e.message); } return null; } }))).filter(Boolean);
      if (D.shapely) await Promise.all(got.map(g => carry(g.p))).catch(() => 0); if (my !== turn) { free(got); return false; } const t0 = performance.now(), cut = tailor(got, s); D.ms = [performance.now() - t0, 0]; await new Promise(r => setTimeout(r)); if (my !== turn) { free(got); return false; } const t1 = performance.now(); put(got, s, cut); D.ms[1] = performance.now() - t1; return true; // two steps, so that no single picture waits for all of it
    };
    const free = got => { for (const g of got) if (g.pics) { for (const b of g.pics) b.close?.(); g.pics = null; } }; // the opened pictures are large
    // The simple shape, only its own points, a little thinner than the clothes: otherwise its big flat triangles stick out and throw dark flecks on them
    function slim(got, at0, nv) {
      const map = new Int32Array(nv).fill(-1), P = at0.position.array, N = at0.normal.array, SI = at0.skinIndex.array, SW = at0.skinWeight.array, parts = got.map(g => [g.o, g.p.lods[g.cell === 'legs' ? 1 : 2], g.cell]).sort((a, b) => (a[2] === 'pack') - (b[2] === 'pack')), src = new Uint32Array(parts.reduce((a, [, x]) => a + x.length, 0)), ix = new Uint16Array(src.length), of = []; let at = 0; for (const [o, x, c] of parts) { if (c === 'pack') D.seat[4] = at; for (let k = 0; k < x.length; k++) src[at++] = x[k] + o; } D.seat[4] ??= at; for (let k = 0; k < src.length; k++) { let j = map[src[k]]; if (j < 0) { j = map[src[k]] = of.length; of.push(src[k]); } ix[k] = j; }
      const n = of.length, pos = new Float32Array(n * 3), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4), thin = i => { for (const g of got) if (i < g.o + g.p.verts) return g.cell === 'hands' ? .0025 : g.cell === 'legs' ? .016 : g.cell === 'top' ? .011 : .005; return .005; };
      // linings look inwards, so ask which way is out: away from the arm, the leg or the middle of the body
      const out = i => { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], m = x < 0 ? -1 : 1; let arm = 0; for (let c = 0; c < 4; c++) { const b = SI[i * 4 + c]; if (b > 6 && b < 14 && b !== 10 || b > 26) arm += SW[i * 4 + c]; } let ax = 0, ay = Math.min(y, 1.36), az = .012;
        if (arm > 128) { let bx = m * .199, by = -.164, bz = -.075, t = ((x - m * .39) * bx + (y - 1.212) * by + (z + .014) * bz) / .0721; if (t < 0) { bx = m * -.2; by = .19; bz = .014; t = ((x - m * .39) * bx + (y - 1.212) * by + (z + .014) * bz) / .0763; } ax = m * .39 + bx * t; ay = 1.212 + by * t; az = -.014 + bz * t; } else if (y < .8) { ax = m * .114; ay = y; az = 0; }
        return (x - ax) * N[i * 4] + (y - ay) * N[i * 4 + 1] + (z - az) * N[i * 4 + 2] < 0 ? -1 : 1; };
      // points that share a place move together, or light would fall through the seams
      const same = new Map(), sum = of.map(i => { const k = Math.round(P[i * 3] * 2e3) * 4194304 + Math.round(P[i * 3 + 1] * 2e3) * 2048 + Math.round(P[i * 3 + 2] * 2e3), h = thin(i), g = h > .01 ? out(i) : 1; let m = same.get(k); if (!m) same.set(k, m = [0, 0, 0, h]); for (let c = 0; c < 3; c++) m[c] += N[i * 4 + c] * g; m[3] = Math.min(m[3], h); return m; });
      for (let j = 0; j < n; j++) { const i = of[j], m = sum[j], d = m[3] / Math.max(1, Math.hypot(m[0], m[1], m[2])); for (let c = 0; c < 3; c++) pos[j * 3 + c] = P[i * 3 + c] - m[c] * d; for (let c = 0; c < 4; c++) { si[j * 4 + c] = SI[i * 4 + c]; sw[j * 4 + c] = SW[i * 4 + c]; } }
      const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.BufferAttribute(pos, 3)); b.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); b.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true)); b.setIndex(new THREE.BufferAttribute(n > 65535 ? Uint32Array.from(ix) : ix, 1)); b.boundingSphere = D.lods[0].boundingSphere; b.userData.of = Uint32Array.from(of); return b;
    }
    function put(got, s, { at0, nv, pos }) {
      const todo = got.filter(g => g.pics && inCell[g.cell] !== g.id), R = ctx.renderer, at = (g, k) => [CELL[g.cell][0] * k, CELL[g.cell][1] * k];
      if (packed) { if (todo.length) { A.put(todo.map(g => [g.pics[0], ...at(g, res)])); const n = todo.map(g => [g.pics[1], ...at(g, nres)]); N.put(n); Q.put(n); } }
      else plain.forEach((T, i) => { const k = i ? nres : res; R.initRenderTarget(T); todo.forEach((g, j) => { const c = CELL[g.cell], src = new THREE.Texture(g.pics[i]); T.texture.generateMipmaps = j === todo.length - 1; R.copyTextureToTexture(src, T.texture, box(c[2] * k, c[3] * k), V2.set(...at(g, k))); src.dispose(); }); T.texture.generateMipmaps = true; });
      for (const g of todo) inCell[g.cell] = g.id; free(got); const old = D.lods, oldShade = D.shade;
      D.seat = []; D.lods = [0, 1, 2].map(l => { const parts = got.map(g => { return [g, g.p.lods[l]]; }), n = parts.reduce((a, [, i]) => a + i.length, 0), ix = new (nv > 65535 ? Uint32Array : Uint16Array)(n); let k = 0; D.seat[l] = 0; for (const [g, i] of parts) { const o = g.o; for (let q = 0; q < i.length; q++) ix[k++] = i[q] + o; if (g.cell !== 'pack') D.seat[l] = k; }
        const b = new THREE.BufferGeometry(); for (const q in at0) b.setAttribute(q, at0[q]); b.setIndex(new THREE.BufferAttribute(ix, 1)); b.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .9, 0), 1.35); return b; });
      // 3: what he sees of himself (no head, collar or pack), drawn instead of level 0 in first person. shade: the simple shape that throws his shadow
      { const see = got.filter(g => !['face', 'head', 'more', 'pack'].includes(g.cell)).map(g => [g.o, g.p.lods[g.cell === 'legs' || g.cell === 'feet' || g.cell === 'vest' ? 1 : 0], g.cell === 'top' || g.cell === 'vest']), ix = new (nv > 65535 ? Uint32Array : Uint16Array)(see.reduce((a, [, x]) => a + x.length, 0)), tag = at0.part.array, gone = i => tag[i * 4 + 1] === 100 || pos[i * 3 + 1] > 1.485 && Math.abs(pos[i * 3]) < .135, back = i => pos[i * 3 + 2] > .055 && Math.abs(pos[i * 3]) < .19; let k = 0; // nobody sees his own back
        for (const [o, x, body] of see) for (let i = 0; i < x.length; i += 3) { const a = x[i] + o, b = x[i + 1] + o, c = x[i + 2] + o; if (gone(a) || gone(b) || gone(c) || body && back(a) && back(b) && back(c)) continue; ix[k++] = a; ix[k++] = b; ix[k++] = c; }
        const b = new THREE.BufferGeometry(); for (const q in at0) b.setAttribute(q, at0[q]); b.setIndex(new THREE.BufferAttribute(ix.slice(0, k), 1)); b.boundingSphere = D.lods[0].boundingSphere; D.lods[3] = b; D.seat[3] = k; }
      D.shade = slim(got, at0, nv); for (const b of D.lods) b.userData.shade = D.shade;
      if (old) { for (const b of old) b.dispose(); oldShade?.dispose(); } D.base = { pos, nor: at0.normal.array, nv, lods: D.lods.map(b => b.index.array), got: got.map(g => ({ p: g.p, o: g.o, cell: g.cell, id: g.id })) }; D.slots = s; D.count = D.lods.map(b => b.index.count / 3); D.changed?.(D);
    }
    function tailor(got, s) {
      let nv = 0; for (const g of got) { g.o = nv; nv += g.p.verts; } const pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 4), uv = new Uint16Array(nv * 2), si = new Uint8Array(nv * 4), sw = new Uint8Array(nv * 4), part = new Uint8Array(nv * 4);
      for (const g of got) { const p = g.p, c = CELL[g.cell], o = g.o; pos.set(p.pos, o * 3); nor.set(p.nor, o * 4); si.set(p.si, o * 4); sw.set(p.sw, o * 4); part.set(p.part, o * 4); const kx = c[2] / AW, ky = c[3] / AH, ox = c[0] / AW * 65535, oy = c[1] / AH * 65535; for (let i = 0, j = o * 2; i < p.verts * 2; i += 2, j += 2) { uv[j] = ox + p.uv[i] * kx; uv[j + 1] = oy + p.uv[i + 1] * ky; }
        if (g.cell === 'face' || g.cell === 'head' || g.cell === 'more') for (let i = o * 4 + 1; i < (o + p.verts) * 4; i += 4) if (part[i] < 200) part[i] = 100; } snug(got, pos, part); hide(got, s, pos); fit(got, pos, si, sw, part); tuck(got, pos, si, sw); tear(got, s, pos, part, si, sw);
      const at0 = { position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(nor, 4, true), uv: new THREE.BufferAttribute(uv, 2, true), skinIndex: new THREE.BufferAttribute(si, 4), skinWeight: new THREE.BufferAttribute(sw, 4, true), part: new THREE.BufferAttribute(part, 4, true) }; return { at0, nv, pos };
    }
    // from now on this closet also dresses other bodies
    D.measureUp = () => { D.shapely = true; return Promise.all([shapes(), ...(D.base?.got || []).map(g => carry(g.p))]); }; D.fits = () => !!F && !!D.base && D.base.got.every(g => carried(g.p));
    D.dispose = () => { if (packed) for (const t of [A, N, Q]) t.dispose(); else for (const t of plain) t.dispose(); m.dispose(); if (D.lods) for (const b of [...D.lods, D.shade]) b.dispose(); };
    return D;
  }
  // One piece on its own, laid on a table: a plain mesh in the middle of its group, standing on its lowest point
  async function lone(id) {
    const p = await piece(id), w = p.size[0] / 2, h = p.size[1] / 2, pic = await pictures(p, w, h, w, h), pk = (i, kind, from) => { const t = ctx.gfx?.textures?.atlas?.(w, h, { kind, from, grid: Math.min(w, h), name: 'clothes-' + id }); t?.put([[pic[i], 0, 0]]); return t; }, C = pk(0, 'colour'), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(p.nor, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(p.uv, 2, true)); g.setIndex(new THREE.BufferAttribute(p.lods[0], 1)); g.computeBoundingBox();
    const tex = (b, srgb) => { const t = new THREE.Texture(b); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.userData.keep = true; t.needsUpdate = true; return t; }, m = new THREE.MeshStandardMaterial({ map: C || tex(pic[0], true), normalMap: C ? pk(1, 'normal') : tex(pic[1]), roughnessMap: C ? pk(1, 'grey', 'b') : null, metalness: 0, roughness: 1 }); m.name = 'people-piece'; if (C) for (const b of pic) b.close?.();
    m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'vec4 pnt = texture2D( normalMap, vNormalMapUv );\n#ifdef USE_ROUGHNESSMAP\n\tpnt.b = texture2D( roughnessMap, vRoughnessMapUv ).r;\n#endif\n\tfloat roughnessFactor = pnt.b;').replace('#include <normal_fragment_maps>', 'vec3 mapN = vec3( pnt.xy * 2. - 1., 0. ); mapN.z = sqrt( max( .04, 1. - dot( mapN.xy, mapN.xy ) ) ); normal = normalize( tbn * mapN );'); }; m.customProgramCacheKey = () => 'people-piece';
    const mesh = new THREE.Mesh(g, m), c = g.boundingBox.getCenter(new THREE.Vector3()), out = new THREE.Group(); mesh.position.set(-c.x, -g.boundingBox.min.y, -c.z); mesh.castShadow = mesh.receiveShadow = true; out.add(mesh); out.name = id; return out;
  }
  return { person, ready: start, piece, lone, weave: ONE, get detail() { return detail; } };
}
