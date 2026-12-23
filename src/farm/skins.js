// Scanned things of the yard (Poly Haven, CC0: assets/CREDITS-farm.md) worn by things of matter: a tyre, a drum, a dustbin stands there as the scan
// until something happens to it. The first dent, flame, push or missing piece takes the scan off and the parts underneath show, with everything that can be done to them.
// One picture for all of them, one draw per model in sight. tools/farm/scans.py and scans.mjs make scans.bin, scans_c.webp (roughness in alpha), scans_n.webp.
import * as THREE from 'three';
const T = (r, g, b) => new THREE.Color().setRGB(r, g, b), OLD = T(1, 1, 1), D = Math.PI / 180;
// blueprint -> groups: { k: tag of the parts it stands for (none = all of the thing), s: [[scan, x, y, z, turn x, y, z in degrees, scale, tint], ...] }, metres in the thing's own frame
export const SKINS = {
  tyre: [{ s: [['tyre', 0, .005, 0, 0, 0, 0, 1.1]] }],
  tyres: [{ s: [['tyre', .02, 0, -.01, 0, 40, 0, 1.13], ['tyre', -.02, .19, .02, 1, 170, 0, 1.13], ['tyre', .01, .38, .02, 0, 260, 2, 1.13], ['tyre', -.03, .57, -.01, -2, 80, 1, 1.13], ['tyre', .50, .33, -.06, 0, 8, 104, 1.1], ['rim', -.62, 0, -.34, 3, 30, 5, 1]] }],
  drum: [{ s: [['drum', 0, 0, 0, 0, 0, 0, .945, T(.16, .21, .155)]] }], drum2: [{ s: [['drum', 0, 0, 0, 0, 70, 0, .945, T(.36, .095, .05)]] }],
  jerry: [{ s: [['jerry', 0, 0, 0, 0, 0, 0, .92]] }],
  bins: [{ s: [['dustbin', -.32, 0, .05, 0, 25, 0, .79], ['dustlid', -.32, .70, .05, 3, 60, 2, .79], ['dustbin', .28, 0, -.02, 0, 200, 0, .79], ['dustlid', .72, -.02, .16, 64, -30, 0, .79], ['sack', .28, .46, -.02, 0, 130, 0, .74], ['sack', -.86, -.01, .06, 0, 20, 0, .9]] }],
  spades: [{ k: 'sk0', s: [['spade', -.60, .02, -.33, 13, 0, 3, 1.3]] }],
  chopblock: [{ k: 'sk0', s: [['axe', .072, .40, -.045, 0, 20, 31, 1.15]] }],
  smoke: [{ k: 'sk0', s: [['chair', -.95, 0, .3, 0, 204, 0, .97], ['chair', .35, 0, .62, 0, 166, 0, .97]] }],
  trough: [{ k: 'sk0', s: [['pail', 1.22, 0, -.12, 0, 35, 0, .86]] }],
  can: [{ s: [['can', 0, 0, 0, 0, 0, 0, 1.05]] }], boots: [{ s: [['boots', 0, 0, 0, 0, 180, 0, .92]] }], hose: [{ s: [['hose', 0, -.25, 0, 0, 180, 0, 1.05]] }],
  gas: [{ s: [['gas', 0, 0, 0, 0, 40, 0, .98, T(.62, .60, .53)]] }],
  case: [{ s: [['case', 0, 0, 0, 0, 0, 0, 1.08]] }],
  cement: [{ s: [['cement', -.27, .10, 0, 0, 4, 0, 1], ['cement', .24, .10, .01, 0, 176, 0, 1], ['cement', -.02, .27, 0, 0, 92, 0, 1]] }],
};
const A = new THREE.Matrix4(), hurt = p => p.dent || p.char > .02 || p.blood > .05 || p.left < .98;
// One scan (or several) on the parts of a thing. all: those parts (Home.wear). While the thing stands its Home hides them; when it has come loose as a whole and unhurt, ride() keeps the scan on its body.
class Worn {
  constructor(K, k, slots) { this.K = K; this.k = k; this.slots = slots; this.on = true; this.all = []; this.loose = false; this.body = null; this.last = [NaN, 0, 0, 0, 0, 0]; }
  off() { if (!this.on) return; this.on = false; this.K.worn--; this.K.riding.delete(this); for (const [b, i] of this.slots) if (i >= 0) b.free(i); for (const p of this.all) if (p.skin === this) p.skin = null; }
  // may this part go on without a picture of its own? (matter/render.js asks when it has got a new body)
  ride(p) { const b = p.body; if (!this.on) return false; if (this.body !== b) { if (!this.loose || !b || b.gone || this.all.some(q => q.body !== b || hurt(q))) { this.strip(p); return false; } A.compose(b.p, new THREE.Quaternion().copy(b.q), { x: 1, y: 1, z: 1 }).invert(); if (this.body) this.slots.forEach((s, n) => s[2].copy(this.at(n))); this.rel = this.slots.map(s => new THREE.Matrix4().multiplyMatrices(A, s[2])); this.body = b; this.last[0] = NaN; this.K.riding.add(this); } return true; }
  at(n) { const [o, i] = this.slots[n]; return i >= 0 ? new THREE.Matrix4().fromArray(o.M, i * 16) : this.slots[n][2]; }
  look(p) { if (hurt(p)) this.strip(null); }
  strip(but) { if (!this.on) return; const L = this.all; this.off(); for (const p of L) if (p !== but && !p.batch && !p.gone && p.body && !p.body.gone) this.K.again?.(p); for (const h of new Set(L.map(p => !p.gone && p.home && p.batch === p.home.hidden ? p.home : null))) h?.all_(); }
}
export function createSkins(ctx, { level = 2 } = {}) {
  const gfx = ctx.gfx, url = f => new URL('../../assets/farm/' + f, import.meta.url).href, geo = {}, sets = {}, root = new THREE.Group(); root.name = 'farm scans'; root.matrixAutoUpdate = false; if (!gfx?.batch || gfx.renderer?.isWebGLRenderer !== true) return null;
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: THREE.DoubleSide }), K = { ready: null, on: false, root, worn: 0, riding: new Set(), again: null }; mat.name = 'farm scans';
  mat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nfloat scanRough = diffuseColor.a; diffuseColor.a = 1.;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( scanRough * .9 + .06, .2, 1. );').replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace(/texture2D\( normalMap, vNormalMapUv \)\.xyz \* 2\.0 - 1\.0/, 'vec3( texture2D( normalMap, vNormalMapUv ).xy * 2. - 1., 0. ); mapN.z = sqrt( max( 0., 1. - dot( mapN.xy, mapN.xy ) ) )')); }; mat.customProgramCacheKey = () => 'farmscan1';
  K.ready = (async () => {
    const r = await fetch(url('scans.bin')); if (!r.ok) throw new Error('scans.bin ' + r.status); let b = await r.arrayBuffer(); if (new Uint8Array(b, 0, 2)[0] === 31) b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); const n = new DataView(b).getUint32(0, true), I = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), o0 = 4 + n;
    for (const k in I) { const { size, lod } = I[k]; geo[k] = lod.map(([at, m, ni]) => { let o = o0 + at; const pad = v => v + (4 - v % 4) % 4, p = new Uint16Array(b, o, m * 4), q = new Int8Array(b, o += m * 8, m * 4), u = new Uint16Array(b, o += m * 4, m * 2), ix = new Uint16Array(b, o += m * 4, ni), g = new THREE.BufferGeometry(), P = new Float32Array(m * 3); for (let i = 0; i < m; i++) for (let c = 0; c < 3; c++) P[i * 3 + c] = p[i * 4 + c] / 65535 * size[c] - (c === 1 ? 0 : size[c] / 2); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(q), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(u), 2, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(ix), 1)); return g; }); }
    const t = (f, kind, o) => gfx.texture(url(f), { kind, aniso: 8, flip: false, ...o }); mat.map = t('scans_c.webp', 'colour', { alpha: true }); mat.normalMap = t('scans_n.webp', 'normal'); await Promise.all([mat.map.ready, mat.normalMap.ready]); K.on = true;
  })().catch(e => { console.warn('farm scans: ' + e.message); });
  // One list of copies for a model; it grows when a yard has more of them than expected.
  const setOf = k => { let q = sets[k]; if (q && !q.full) return q; const cap = q ? q.cap * 2 : 16, n = gfx.batch(geo[k], mat, cap, { at: [0, [9, 13, 18, 28][level]], cast: [1, 0, 0], castGeometry: geo[k][1], name: 'farm-scan-' + k, parent: root, far: [50, 70, 90, 160][level], least: .003 }); return sets[k] = n; };
  const M = new THREE.Matrix4(), W = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
  // The groups of a thing that has just been set down at w ({x, y, z, yaw} or with q). Each: { k, on, off() }.
  K.of = (id, w) => { const L = SKINS[id]; if (!L || !K.on) return null; if (w.q) q.set(w.q.x, w.q.y, w.q.z, w.q.w); else q.setFromEuler(e.set(0, w.yaw || 0, 0)); W.compose(p.set(w.x, w.y, w.z), q, s.setScalar(1)); return L.map(g => { const slots = g.s.map(([m, x, y, z, rx, ry, rz, k, c]) => { const b = setOf(m); M.compose(p.set(x, y, z), q.setFromEuler(e.set(rx * D, ry * D, rz * D, 'YXZ')), s.setScalar(k)).premultiply(W); return [b, b.add(M, c || OLD), M.clone()]; }); K.worn++; return new Worn(K, g.k, slots); }); };
  // A tyre that rolls away takes its scan along: moves the copies of what has got up and is on its way.
  K.update = () => { for (const g of K.riding) { const b = g.body; if (!b || b.gone) { g.strip(null); continue; } const l = g.last, c = b.p, r = b.q; if (l[0] === c.x && l[1] === c.y && l[2] === c.z && l[3] === r.x && l[4] === r.y && l[5] === r.z) continue; l[0] = c.x; l[1] = c.y; l[2] = c.z; l[3] = r.x; l[4] = r.y; l[5] = r.z; W.compose(p.copy(c), q.copy(r), s.setScalar(1)); g.slots.forEach(([o, i], n) => { if (i >= 0) o.set(i, M.multiplyMatrices(W, g.rel[n])); }); } };
  return K;
}
