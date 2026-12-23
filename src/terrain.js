// The ground: real New Hampshire elevation, a ring mesh that is finest at the camera, and a material that lays
// photo-scanned leaves, grass, dirt, mud and granite where they belong. Beyond the map the same mesh carries the forested hills.
import * as THREE from 'three';
import { VERT, FRAG_PARS, FRAG_GROUND } from './terrain.glsl.js'; /* CONSOLE: */ import { bigSize } from './gfx/big.js';

const HALF = 1024, N = 2049, FAR_HALF = 14000, RN = 1025, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const at = p => new URL('../assets/' + p, import.meta.url).href, bin = p => fetch(at(p)).then(r => { if (!r.ok) throw new Error(p + ' ' + r.status); return r.arrayBuffer(); });
const RINGS = 10, TC = 16, reach = l => l < 4 ? 112 : 80;                          // ten rings of 14 x 14 tiles, 16 x 16 cells each; cell 0.5 m, doubling outward. SPEED: beyond 450 m 10 x 10 (heights out there are known every 4 to 55 m only)

export function createTerrain(ctx) {
  const { scene, renderer } = ctx, gfx = ctx.gfx || scene?.userData.gfx, fast = !!(gfx?.fast || ctx.quality?.fast);
  let H = new Float32Array(4), G = null, mask = null, J = null, F = null, FN = 0;       // 1 m heights, road field, mask, info, far heights
  const T = { ready: null, start: null, site: null, roads: null, half: HALF, heightTex: null, maskTex: null, roadTex: null, normalTex: null, mesh: new THREE.Group() };

  // ---- questions about the ground (all exact on the drawn surface near the camera) ----
  const farH = (x, z) => { const c = 2 * FAR_HALF / (FN - 1), u = clamp((x + FAR_HALF) / c, 0, FN - 1.001), v = clamp((z + FAR_HALF) / c, 0, FN - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * FN + i; return (F[k] * (1 - a) + F[k + 1] * a) * (1 - b) + (F[k + FN] * (1 - a) + F[k + FN + 1] * a) * b; };
  // bed: the drawn ground. height: what one stands on for the game's logic (the slab over a culvert, the bridge).
  const height = T.bed = (x, z) => {
    if (!G) return 0; const u = x + HALF, v = z + HALF, q = Math.max(Math.abs(x), Math.abs(z)); if (!(q < 1023)) return farH(x, z);
    if (q > 983) { const w = (1023 - q) / 40; return farH(x, z) * (1 - w) + nearH(u, v) * w; } return nearH(u, v);
  };
  T.height = (x, z) => T.land?.deck?.(x, z) ?? height(x, z);
  const nearH = (u, v) => {
    const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * N + i; return (H[k] * (1 - a) + H[k + 1] * a) * (1 - b) + (H[k + N] * (1 - a) + H[k + N + 1] * a) * b;
  };
  T.normal = (x, z, out = new THREE.Vector3()) => T.land?.deck?.(x, z) !== undefined ? out.set(0, 1, 0) : out.set(height(x - .6, z) - height(x + .6, z), 1.2, height(x, z - .6) - height(x, z + .6)).normalize();
  const grid = (x, z, ch) => { if (!mask) return ch ? 0 : 99; const u = clamp((x + HALF) / 2, 0, RN - 1.001), v = clamp((z + HALF) / 2, 0, RN - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = (j * RN + i) * 2 + ch, s = RN * 2; return (mask[k] * (1 - a) + mask[k + 2] * a) * (1 - b) + (mask[k + s] * (1 - a) + mask[k + s + 2] * a) * b; };
  // Signed distance to the middle of the road (left/right) and metres along it. Far from the road: 40.
  T.road = (x, z, out = [0, 0]) => { if (!G) return out[0] = 40, out; const u = clamp((x + HALF) / 2, 0, RN - 1.001), v = clamp((z + HALF) / 2, 0, RN - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = (j * RN + i) * 2; for (let c = 0; c < 2; c++) out[c] = (G[k + c] * (1 - a) + G[k + 2 + c] * a) * (1 - b) + (G[k + RN * 2 + c] * (1 - a) + G[k + RN * 2 + 2 + c] * a) * b; return out; };
  const tmp = [0, 0]; T.roadDist = (x, z) => { const d = Math.abs(T.road(x, z, tmp)[0]); return d < 11 ? d : grid(x, z, 0) / 8; };
  T.open = (x, z) => Math.max(Math.abs(x), Math.abs(z)) > HALF ? 0 : grid(x, z, 1) / 255;
  T.surface = (x, z) => T.land?.surface?.(x, z) || (T.roadDist(x, z) < 2.4 ? 'road' : T.normal(x, z, nv).y < .8 ? 'rock' : T.open(x, z) > .5 ? 'grass' : 'leaves'); const nv = new THREE.Vector3();
  T.ray = (ox, oy, oz, dx, dy, dz, max = 2000) => {                                      // distance along a unit ray to the ground, or -1
    let t = 0, prev = 0, g = oy - height(ox, oz); if (g < 0) return 0;
    while (t < max) {
      prev = t; t = Math.min(max, t + clamp(g * .45, .35, 24)); const y = oy + dy * t; if (dy >= 0 && y > J.max + 2 && Math.abs(ox + dx * t) < HALF) return -1; g = y - height(ox + dx * t, oz + dz * t);
      if (g < 0) { let a = prev, b = t; for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (oy + dy * m < height(ox + dx * m, oz + dz * m)) b = m; else a = m; } return b; }
    } return -1;
  };

  // ---- load and bake ----
  const rnd = (i, j, s) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(s, 144269) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296 - .5; };
  function bake(h16, info) {
    const n = info.n, sc = (info.max - info.min) / 65535, A = new Float32Array(N * n); H = new Float32Array(N * N);
    // Smooth (Catmull-Rom) step from the 2 m survey grid to 1 m.
    for (let j = 0; j < n; j++) for (let i = 0, o = j * N; i < n; i++) { const k = j * n + i, v = info.min + h16[k] * sc; A[o + i * 2] = v; if (i < n - 1) { const a = h16[i ? k - 1 : k], c = h16[k + 1], d = h16[i < n - 2 ? k + 2 : k + 1]; A[o + i * 2 + 1] = info.min + (9 * (h16[k] + c) - a - d) / 16 * sc; } }
    for (let j = 0; j < n; j++) { const o = j * 2 * N, p = j * N; for (let i = 0; i < N; i++) H[o + i] = A[p + i]; if (j < n - 1) { const a = (j ? j - 1 : j) * N, c = p + N, d = (j < n - 2 ? j + 2 : j + 1) * N, q = o + N; for (let i = 0; i < N; i++) H[q + i] = (9 * (A[p + i] + A[c + i]) - A[a + i] - A[d + i]) / 16; } }
    // Road field from the centre lines, on the 2 m grid.
    G = new Float32Array(RN * RN * 2); const best = new Float32Array(RN * RN).fill(1e9); for (let k = 0; k < RN * RN; k++) { G[k * 2] = 40; }
    const P = [...info.roads[0], ...info.roads[1]]; let run = 0;
    for (let s = 0; s < P.length - 1; s++) {
      const [ax, az] = P[s], [bx, bz] = P[s + 1], ex = bx - ax, ez = bz - az, L = Math.hypot(ex, ez); if (L < .01) continue; const M = 14;
      for (let j = Math.max(0, Math.floor((Math.min(az, bz) - M + HALF) / 2)), j1 = Math.min(RN - 1, Math.ceil((Math.max(az, bz) + M + HALF) / 2)); j <= j1; j++) for (let i = Math.max(0, Math.floor((Math.min(ax, bx) - M + HALF) / 2)), i1 = Math.min(RN - 1, Math.ceil((Math.max(ax, bx) + M + HALF) / 2)); i <= i1; i++) {
        const x = i * 2 - HALF - ax, z = j * 2 - HALF - az, t = clamp((x * ex + z * ez) / (L * L), 0, 1), d = Math.hypot(x - ex * t, z - ez * t), k = j * RN + i; if (d < best[k] && d < M) { best[k] = d; G[k * 2] = (x * ez - z * ex > 0 ? 1 : -1) * d; G[k * 2 + 1] = run + t * L; }
      } run += L;
    }
    // Small relief the survey cannot see: pits and mounds under the trees, a crowned road with soft verges.
    const lat = (f, s) => { const m = Math.ceil(N / f) + 2, g = new Float32Array(m * m); for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) g[j * m + i] = rnd(i, j, s); return (x, y) => { const u = x / f, v = y / f, i = u | 0, j = v | 0; let a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); const k = j * m + i; return (g[k] * (1 - a) + g[k + 1] * a) * (1 - b) + (g[k + m] * (1 - a) + g[k + m + 1] * a) * b; }; };
    const n1 = lat(5.3, 1), n2 = lat(2.3, 2);
    for (let j = 0; j < N; j++) { const J0 = j / 2 | 0, bz = (j & 1) / 2, J1 = Math.min(RN - 1, J0 + 1); for (let i = 0; i < N; i++) {
      const I0 = i / 2 | 0, bx = (i & 1) / 2, I1 = Math.min(RN - 1, I0 + 1), rd = ((mask[(J0 * RN + I0) * 2] * (1 - bx) + mask[(J0 * RN + I1) * 2] * bx) * (1 - bz) + (mask[(J1 * RN + I0) * 2] * (1 - bx) + mask[(J1 * RN + I1) * 2] * bx) * bz) / 8, op = mask[(J0 * RN + I0) * 2 + 1] / 255, k = j * N + i;
      const w = clamp((rd - 3.5) / 5, 0, 1); if (w > 0) H[k] += w * (1 - op * .62) * (n1(i, j) * .34 + n2(i, j) * .15);
      if (rd < 9) { const s = T.road(i - HALF, j - HALF, tmp)[0], d = Math.abs(s); if (d < 2.6) H[k] += .085 * (1 - d * d / 6.8); }
    } }
  }
  const tex = (data, w, h, format, type, linear) => { const t = new THREE.DataTexture(data, w, h, format, type); t.minFilter = t.magFilter = linear ? THREE.LinearFilter : THREE.NearestFilter; t.needsUpdate = true; return t; };
  const half = THREE.DataUtils.toHalfFloat;
  function normals(h, n, cell) { const d = new Uint16Array(n * n * 2); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i, a = h[i ? k - 1 : k], b = h[i < n - 1 ? k + 1 : k], c = h[j ? k - n : k], e = h[j < n - 1 ? k + n : k], x = (a - b) / (2 * cell), z = (c - e) / (2 * cell), l = 1 / Math.sqrt(x * x + z * z + 1); d[k * 2] = half(x * l); d[k * 2 + 1] = half(z * l); } const t = tex(d, n, n, THREE.RGFormat, THREE.HalfFloatType, true); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; return t; }

  // ---- changing the ground in play: craters, holes, heaps ----
  // edit(x, z, r, depth): a bowl of that radius and depth with a low rim (negative depth: a heap). Only the touched squares are sent again.
  const gl = renderer?.getContext?.();
  function push(t, x0, y0, w, h, format, type, data, mips) { // a small square of a texture that is already on the chip
    const id = renderer.properties.get(t).__webglTexture; if (!id) { t.needsUpdate = true; return; } const st = renderer.state; st.activeTexture(gl.TEXTURE0); st.bindTexture(gl.TEXTURE_2D, id); const ps = st.pixelStorei || ((a, b) => gl.pixelStorei(a, b));
    ps(gl.UNPACK_ALIGNMENT, 1); ps(gl.UNPACK_FLIP_Y_WEBGL, false); ps(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); ps(gl.UNPACK_ROW_LENGTH, 0); gl.texSubImage2D(gl.TEXTURE_2D, 0, x0, y0, w, h, format, type, data); if (mips) gl.generateMipmap(gl.TEXTURE_2D); }
  const clampI = (v, a, b) => Math.min(b, Math.max(a, v));
  T.edit = (x, z, r, depth, { rim = .22, mark = 'dug', strength = 1 } = {}) => {
    if (!pyr || !(r > 0) || Math.max(Math.abs(x), Math.abs(z)) > 960) return false; r = Math.max(.9, r); const R = r * 1.7, i0 = Math.ceil(x + HALF - R), i1 = Math.floor(x + HALF + R), j0 = Math.ceil(z + HALF - R), j1 = Math.floor(z + HALF + R);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const q = Math.hypot(i - HALF - x, j - HALF - z) / r * (1 + rnd(i, j, 77) * .16); if (q < 1) H[j * N + i] -= depth * (1 - q * q) * (1 - .35 * q * q); if (q > .7 && q < 1.65) H[j * N + i] += depth * rim * Math.sin((q - .7) / .95 * Math.PI) * (.8 + rnd(i, j, 78) * .5); }
    redraw(i0, j0, i1, j1); if (mark) T.mark(x, z, r * 1.35, mark, strength); ctx.events?.emit?.('terrain:edit', { x, z, r, depth }); return true;
  };
  function redraw(i0, j0, i1, j1) {
    i0 = clampI(i0 - 1, 0, N - 1); j0 = clampI(j0 - 1, 0, N - 1); i1 = clampI(i1 + 1, 0, N - 1); j1 = clampI(j1 + 1, 0, N - 1); const w = i1 - i0 + 1, h = j1 - j0 + 1, a = new Float32Array(w * h), b = new Uint16Array(w * h * 2), nd = T.normalTex.image.data;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const I = i0 + i, J = j0 + j, k = J * N + I, q = j * w + i; a[q] = H[k]; const dx = (H[I ? k - 1 : k] - H[I < N - 1 ? k + 1 : k]) / 2, dz = (H[J ? k - N : k] - H[J < N - 1 ? k + N : k]) / 2, l = 1 / Math.sqrt(dx * dx + dz * dz + 1); b[q * 2] = half(dx * l); b[q * 2 + 1] = half(dz * l); if (nd) { nd[k * 2] = b[q * 2]; nd[k * 2 + 1] = b[q * 2 + 1]; } }
    if (gl) { push(T.heightTex, i0, j0, w, h, gl.RED, gl.FLOAT, a); push(T.normalTex, i0, j0, w, h, gl.RG, gl.HALF_FLOAT, b, true); }
    blocks(Math.max(0, (i0 >> 3) - 1), Math.max(0, (j0 >> 3) - 1), Math.min(255, i1 >> 3), Math.min(255, j1 >> 3)); stale = true; gfx?.touch?.({ center: { x: i0 + w / 2 - HALF, y: a[(h >> 1) * w + (w >> 1)], z: j0 + h / 2 - HALF }, radius: w }); for (const f of T.onEdit) f(i0 - HALF, j0 - HALF, i1 - HALF, j1 - HALF);
  }
  T.touch = (x0, z0, x1, z1) => pyr && redraw(Math.floor(x0 + HALF), Math.floor(z0 + HALF), Math.ceil(x1 + HALF), Math.ceil(z1 + HALF));      // heights in T.H were changed by hand here
  T.onEdit = [];                                                                         // functions (x0, z0, x1, z1) told about every change of height
  // mark(x, z, r, 'dug' | 'burnt', 0..1): bare turned earth, or char. In maskTex: blue = dug, alpha = burnt.
  T.mark = (x, z, r, what = 'dug', k = 1) => {
    if (!marks) return; const c = what === 'burnt' ? 3 : 2, i0 = clampI(Math.floor((x + HALF - r) / 2), 0, RN - 1), i1 = clampI(Math.ceil((x + HALF + r) / 2), 0, RN - 1), j0 = clampI(Math.floor((z + HALF - r) / 2), 0, RN - 1), j1 = clampI(Math.ceil((z + HALF + r) / 2), 0, RN - 1), w = i1 - i0 + 1, h = j1 - j0 + 1, d = new Uint8Array(w * h * 4);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const q = ((j0 + j) * RN + i0 + i) * 4, e = Math.hypot((i0 + i) * 2 - HALF - x, (j0 + j) * 2 - HALF - z), v = sm(r + 1, r * .55 - .4, e) * 255 * k; if (v > marks[q + c]) marks[q + c] = v; for (let n = 0; n < 4; n++) d[(j * w + i) * 4 + n] = marks[q + n]; }
    if (gl && T.maskTex) push(T.maskTex, i0, j0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, d); };
  T.marked = (x, z, what = 'dug') => marks ? marks[(clampI(Math.round((z + HALF) / 2), 0, RN - 1) * RN + clampI(Math.round((x + HALF) / 2), 0, RN - 1)) * 4 + (what === 'burnt' ? 3 : 2)] / 255 : 0;
  let marks = null;

  // ---- material ----
  const S = gfx?.shared || {}, U = T.uniforms = { uHeight: { value: null }, uFarH: { value: null }, uFarN: { value: null }, uFarN2: { value: 1 }, uFarS: { value: null }, uNormal: { value: null }, uMask: { value: null }, uLand: { value: null }, uRoad: { value: null }, uNoise: { value: gfx?.noiseTex || null }, uCol: { value: null }, uNrm: { value: null }, uCam: { value: new THREE.Vector3() }, uCanopy: { value: new THREE.Vector2(5000, 5400) }, uWet: { value: .55 }, uSunCol: S.sunCol || { value: new THREE.Color(10, 8, 5) }, uSunDir: S.sunDir || { value: new THREE.Vector3(0, 1, 0) } };
  const vertex = s => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT).replace('#include <begin_vertex>', 'vec3 transformed = groundVertex();'); };
  const mat = T.material = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  mat.onBeforeCompile = s => {
    vertex(s); s.vertexShader = s.vertexShader.replace('#include <shadowmap_vertex>', THREE.ShaderChunk.shadowmap_vertex.replace('vec3 shadowWorldNormal = vec3( 0.0 )', 'vec3 shadowWorldNormal = vec3( 0., 1., 0. )'));
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_PARS).replace('#include <map_fragment>', FRAG_GROUND + '\ndiffuseColor.rgb = gC;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gR;')
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( mat3( viewMatrix ) * gN ); vec3 nonPerturbedNormal = normalize( mat3( viewMatrix ) * gBase );').replace('#include <normal_fragment_maps>', '')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= gA; reflectedLight.indirectSpecular *= gA * gA; reflectedLight.directDiffuse *= mix( 1., gA2, .5 ); reflectedLight.directDiffuse += gGlow; reflectedLight.directSpecular *= gSpec; reflectedLight.indirectSpecular *= gSpec;')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n#ifdef RICH\nif ( rich > .5 && gPool > .35 ) { gl_FragColor.a = .75; gMir = 0.; }\n#endif\nif ( gMir > .05 ) gl_FragColor.a = 1. - .2 * min( gMir, 1. );');      // FILM: Console: puddles mirror what stands round them
  };
  mat.defines = { ...(mat.defines || {}), LAYER_TWICE: fast ? 0 : 1, CANOPY_STEPS: fast ? 8 : 14 }; mat.customProgramCacheKey = () => 'ground' + (fast ? 'f' : '');
  const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); depthMat.onBeforeCompile = s => { vertex(s); s.vertexShader = s.vertexShader.replace('groundVertex();', 'groundVertex(); if ( iT.z > .6 ) transformed.y -= .03 + .05 * iT.z;'); };      // coarse cells lie a little lower, or the ground would shade itself
  depthMat.customProgramCacheKey = () => 'groundDepth'; depthMat.side = THREE.DoubleSide; mat.shadowSide = THREE.DoubleSide;

  // ---- tiles: one small patch drawn many times; only those that can be seen, and for each sun map only those that can shade it ----
  const side = TC + 1, pos = new Float32Array(side * side * 3), idx = []; for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) pos.set([i, 0, j], (j * side + i) * 3);
  for (let j = 0; j < TC; j++) for (let i = 0; i < TC; i++) { const a = j * side + i, b = a + 1, c = a + side, d = c + 1; if ((i + j) & 1) idx.push(a, c, b, b, c, d); else idx.push(a, c, d, a, d, b); }
  const pa = new THREE.BufferAttribute(pos, 3), ia = new THREE.BufferAttribute(new Uint16Array(idx), 1);
  class Tiles { // one instanced draw
    constructor(name, cap, cascade) { const g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', pa); g.setIndex(ia); this.d = new Float32Array(cap * 3); this.a = new THREE.InstancedBufferAttribute(this.d, 3); this.a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iT', this.a); g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); this.n = 0; this.cap = cap;
      const m = this.mesh = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; m.castShadow = false; m.customDepthMaterial = depthMat; m.matrixAutoUpdate = false; m.name = name; m.renderOrder = 18; m.visible = false; if (cascade === undefined) T.mesh.add(m); else if (gfx?.casters) gfx.casters(cascade, m); }
    put(x, z, c) { if (this.n >= this.cap) return; const k = this.n++ * 3; this.d[k] = x; this.d[k + 1] = z; this.d[k + 2] = c; }
    done() { this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) { this.a.clearUpdateRanges(); this.a.addUpdateRange(0, this.n * 3); this.a.needsUpdate = true; } }
  }
  const main = new Tiles('ground', 1700), cast = [0, 1, 2].map(i => new Tiles('groundCast' + i, 1200, i)); scene?.add(T.mesh); T.mesh.name = 'terrain';
  // Lowest and highest ground of every tile: from a pyramid of 8 m blocks inside the map, sampled once outside it.
  let pyr = null; const outer = new Map(), mm = [0, 0];
  function blocks(i0, j0, i1, j1) { const P = pyr[0], n = 256; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { let lo = 1e9, hi = -1e9; for (let b = 0; b <= 8; b++) for (let a = 0, k = (j * 8 + b) * N + i * 8; a <= 8; a++, k++) { const v = H[k]; if (v < lo) lo = v; if (v > hi) hi = v; } P[(j * n + i) * 2] = lo; P[(j * n + i) * 2 + 1] = hi; }
    for (let l = 1, m = n / 2; m >= 1; l++, m /= 2) { i0 >>= 1; j0 >>= 1; i1 >>= 1; j1 >>= 1; const A = pyr[l - 1], B = pyr[l]; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { let lo = 1e9, hi = -1e9; for (let q = 0; q < 4; q++) { const k = ((j * 2 + (q >> 1)) * m * 2 + i * 2 + (q & 1)) * 2; lo = Math.min(lo, A[k]); hi = Math.max(hi, A[k + 1]); } B[(j * m + i) * 2] = lo; B[(j * m + i) * 2 + 1] = hi; } } }
  function bounds(x, z, s) {
    if (x >= -HALF && z >= -HALF && x + s <= HALF && z + s <= HALF && Math.max(Math.abs(x), Math.abs(x + s), Math.abs(z), Math.abs(z + s)) <= 976) { const l = Math.round(Math.log2(s / 8)), n = 256 >> l, k = ((z + HALF) / s * n + (x + HALF) / s) * 2; mm[0] = pyr[l][k] - .3; mm[1] = pyr[l][k + 1] + .3; return mm; }
    const key = (x / 8 + 4096) * 16384 * 16 + (z / 8 + 4096) * 16 + Math.log2(s / 8); let e = outer.get(key); if (!e) { let lo = 1e9, hi = -1e9; const n = Math.min(24, Math.max(4, Math.ceil(s / 18))); for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const X = clamp(x + s * i / n, -FAR_HALF, FAR_HALF), Z = clamp(z + s * j / n, -FAR_HALF, FAR_HALF), v = Math.max(Math.abs(X), Math.abs(Z)) < 1023 ? height(X, Z) : farH(X, Z); lo = Math.min(lo, v); hi = Math.max(hi, v); } outer.set(key, e = [lo - 16, hi + 30]); } mm[0] = e[0]; mm[1] = e[1]; return mm; }
  // Every tile round (cx, cz) from ring `least` outward, near rings first; fn(x, z, size, cell).
  function rings(cx, cz, least, most, fn) {
    let hx = 0, hz = 0, hw = 0; for (let l = 0; l < most; l++) { const c = .5 * 2 ** l, s = TC * c, R = reach(l), T2 = 2 * R / TC, X = Math.floor(cx / (2 * s)) * 2 * s + s, Z = Math.floor(cz / (2 * s)) * 2 * s + s, x0 = X - R * c, z0 = Z - R * c;
      if (l >= least) for (let j = 0; j < T2; j++) for (let i = 0; i < T2; i++) { const x = x0 + i * s, z = z0 + j * s; if (l > least && x >= hx && z >= hz && x < hx + hw && z < hz + hw) continue; if (x >= FAR_HALF || z >= FAR_HALF || x + s <= -FAR_HALF || z + s <= -FAR_HALF) continue; fn(x, z, s, c); }
      hx = x0; hz = z0; hw = 2 * R * c; } }
  const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), seen = new THREE.Matrix4(), bx = new THREE.Box3(), see = (x, z, s, c) => { const b = bounds(x, z, s); bx.min.set(x, b[0], z); bx.max.set(x + s, b[1], z + s); if (fr.intersectsBox(bx)) main.put(x, z, c); };
  let planted = false, shown = false, stale = true;
  T.update = camPos => {
    if (!planted && G && gfx && ctx.forest?.canopyTex) { planted = true; gfx.setFarCasters(farCasters(ctx.forest.canopyTex.image.data)); }
    U.uCam.value.copy(camPos); if (!pyr) return; const cam = ctx.camera || gfx?.camera; if (cam) { cam.updateMatrixWorld(); pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); if (!stale && pm.equals(seen)) return; seen.copy(pm); fr.setFromProjectionMatrix(pm, cam.coordinateSystem, cam.reversedDepth); } stale = false;
    main.n = 0; rings(camPos.x, camPos.z, 0, RINGS, cam ? see : (x, z, s, c) => main.put(x, z, c)); main.done(); main.mesh.visible = shown && main.n > 0;
  };
  gfx?.onCascade?.((i, box) => { if (!pyr) return; const o = cast[i], p = (ctx.camera || gfx.camera).position; o.n = 0;                     // map 1 starts one ring coarser, map 2 two
    rings(p.x, p.z, i, i ? 7 : 6, (x, z, s, c) => { const b = bounds(x, z, s), h = s / 2, hy = (b[1] - b[0]) / 2; if (box.brick(x + h, b[0] + hy, z + h, h, hy, h)) o.put(x, z, c); }); o.done(); });

  // ---- photo textures into two stacks: colour + roughness, and normal + height ----
  async function stacks() {
    const LAY = 10, CS = fast ? 512 : ctx.quality?.level === 0 ? 1024 : /* CONSOLE: */ bigSize('tex/g0_c.jpg') || 1536, NS = fast ? 512 : bigSize('tex/g0_n.jpg') || 1024, RS = 512;
    const pic = async (n, s) => { const b = await (await fetch(at('tex/' + n))).blob(), im = await createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(s, s) : Object.assign(document.createElement('canvas'), { width: s, height: s }), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, s, s); im.close?.(); return g.getImageData(0, 0, s, s).data; };
    const rough = [0, 1, 2].map(k => pic(`rough_${k}.jpg`, RS)), layers = [...Array(LAY).keys()];
    const col = layers.map(k => async () => { const c = await pic(`g${k}_c.jpg`, CS), r = await rough[Math.min(2, k / 3 | 0)], q = k % 3; for (let j = 0; j < CS; j++) { const y = (j * RS / CS | 0) * RS; for (let i = 0; i < CS; i++) c[(j * CS + i) * 4 + 3] = k > 8 ? 235 : r[(y + (i * RS / CS | 0)) * 4 + q]; } return { width: CS, height: CS, data: c }; });
    if (gfx?.textureStack) { // packed on the chip: colour + roughness 1 byte a texel (41 dB and better), normals + height stay exact
      U.uCol.value = gfx.textureStack(col, { kind: 'colour', alpha: true, size: CS, hold: true, aniso: fast ? 2 : 8, name: 'ground colour' }); U.uNrm.value = gfx.textureStack(layers.map(k => at(`tex/g${k}_n.jpg`)), { kind: 'data', size: NS, aniso: fast ? 2 : 8, name: 'ground normal' }); await Promise.all([U.uCol.value.ready, U.uNrm.value.ready]); return; }
    const arr = async (list, s, cs) => { const d = new Uint8Array(s * s * 4 * LAY); for (let k = 0; k < LAY; k++) d.set(await list[k](), k * s * s * 4); const t = new THREE.DataArrayTexture(d, s, s, LAY); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = cs; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = fast ? 2 : 8; t.needsUpdate = true; t.onUpdate = () => { t.image.data = null; t.source.dataReady = false; t.onUpdate = null; }; return t; };
    U.uCol.value = await arr(col.map(f => async () => (await f()).data), CS, THREE.SRGBColorSpace); U.uNrm.value = await arr(layers.map(k => () => pic(`g${k}_n.jpg`, NS)), NS, THREE.NoColorSpace);
  }
  // ---- shadows of the far ground: hills plus the roof of the forest, drawn once into the whole-map sun map ----
  function farCasters(cover) {                                                             // cover: the forest's own crown map (512 x 512, 0..255) once it has been planted
    const n = 513, c = 4, g = new THREE.BufferGeometry(), p = new Float32Array(n * n * 3), idx = new Uint32Array((n - 1) * (n - 1) * 6);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = i * c - HALF, z = j * c - HALF, f = cover ? Math.min(1, cover[Math.min(511, j) * 512 + Math.min(511, i)] / 150) : sm(.55, .2, grid(x, z, 1) / 255) * sm(5, 9, grid(x, z, 0) / 8), k = (j * n + i) * 3; p[k] = x; p[k + 1] = height(x, z) - .4 + f * Math.max(2, 9.5 + rnd(i, j, 9) * 13 + rnd(i >> 2, j >> 2, 8) * 5); p[k + 2] = z; }
    let q = 0; for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i; idx[q++] = a; idx[q++] = a + n; idx[q++] = a + 1; idx[q++] = a + 1; idx[q++] = a + n; idx[q++] = a + n + 1; }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1)); const s = new THREE.Scene(), m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); m.material.shadowSide = THREE.DoubleSide; m.castShadow = true; m.frustumCulled = false; s.add(m); return s;
  }
  function mistMap() {                                                                  // low, sheltered, open ground holds mist
    const n = 128, c = 16, low = new Float32Array(n * n), d = new Float32Array(n * n * 4); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let m = 1e9; for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) m = Math.min(m, height(clamp((i + .5 + a) * c - HALF, -1023, 1023), clamp((j + .5 + b) * c - HALF, -1023, 1023)) + (a * a + b * b) * .25); low[j * n + i] = m; }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let s = 0, w = 0; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const J1 = clamp(j + b, 0, n - 1), I1 = clamp(i + a, 0, n - 1); s += low[J1 * n + I1]; w++; } s /= w; const x = (i + .5) * c - HALF, z = (j + .5) * c - HALF, k = (j * n + i) * 4; d[k] = s; d[k + 1] = sm(372, 300, s) * (.45 + .55 * T.open(x, z)); }
    const hf = new Uint16Array(d.length); for (let k = 0; k < d.length; k++) hf[k] = half(d[k]); return tex(hf, n, n, THREE.RGBAFormat, THREE.HalfFloatType, true);
  }

  T.ready = (async () => {
    const [info, h, m, f, sh] = await Promise.all([fetch(at('terrain/terrain.json')).then(r => r.json()), bin('terrain/height.bin'), bin('terrain/mask.bin'), bin('terrain/far.bin'), new THREE.TextureLoader().loadAsync(at('terrain/far.jpg'))]);
    T.files = [info, h, m]; /* SHIP: topo.js reads them once more, then lets go */ J = info; T.start = info.start; T.site = info.site; T.roads = info.roads; mask = new Uint8Array(m); marks = new Uint8Array(RN * RN * 4); bake(new Uint16Array(h), info);
    let use = null; try { const [land, farm] = await Promise.all([import('./land.js'), import('./farm/ground.js').catch(() => null), import('./farm/use.js').then(m => { use = m.farmUse; }).catch(e => console.warn('farm use:', e.message))]); T.H = H; T.use = use; T.land = ctx.land = land.landEdits?.(H, { N, half: HALF, info, mask, road: T.road, keep: ctx.keepClear, farm: farm?.farmGround && { box: farm.farmGround.box, at: farm.farmGround.at, use } }) || null; } catch (e) { console.warn('no brooks and ledges:', e.message); }      // LAND
    if (T.land?.map) { const n = T.land.mapN || RN; U.uLand.value = T.landTex = tex(T.land.map, n, T.land.mapH || n, THREE.RGBAFormat, THREE.UnsignedByteType); T.landTex.magFilter = T.landTex.minFilter = THREE.LinearFilter; }
    for (let k = 0; k < RN * RN; k++) { marks[k * 4] = mask[k * 2]; marks[k * 4 + 1] = mask[k * 2 + 1]; }
    FN = info.far.n; const f16 = new Uint16Array(f), k = (info.far.max - info.far.min) / 65535; F = Float32Array.from(f16, v => info.far.min + v * k); T.max = info.max; T.min = info.min;
    U.uHeight.value = T.heightTex = tex(H, N, N, THREE.RedFormat, THREE.FloatType); U.uMask.value = T.maskTex = tex(marks, RN, RN, THREE.RGBAFormat, THREE.UnsignedByteType, true); U.uRoad.value = T.roadTex = tex(G, RN, RN, THREE.RGFormat, THREE.FloatType);
    const lean = t => { t.onUpdate = () => { t.source.dataReady = false; t.image.data = null; t.onUpdate = null; }; return t; };                                                     // once on the chip nobody reads these again
    U.uNormal.value = T.normalTex = lean(normals(H, N, 1)); U.uFarH.value = tex(F, FN, FN, THREE.RedFormat, THREE.FloatType); U.uFarN.value = lean(normals(F, FN, 2 * FAR_HALF / (FN - 1))); U.uFarN2.value = FN; sh.flipY = false; sh.colorSpace = THREE.NoColorSpace; sh.needsUpdate = true; U.uFarS.value = sh;
    pyr = []; for (let n = 256; n >= 1; n /= 2) pyr.push(new Float32Array(n * n * 2)); blocks(0, 0, 255, 255);
    if (gfx) { gfx.setFarCasters(farCasters()); gfx.setMist(mistMap()); }
    await stacks(); shown = stale = true; T.update(ctx.camera ? ctx.camera.position : new THREE.Vector3()); return T;
  })();
  // For other modules' vertex shaders: groundHeight(vec2 xz) needs uniforms uHeight (terrain.heightTex).
  T.glsl = `uniform highp sampler2D uHeight; float groundHeight(vec2 p) { p = clamp(p + ${HALF}., 0., ${N - 2}.99); ivec2 i = ivec2(p); vec2 f = fract(p); return mix(mix(texelFetch(uHeight, i, 0).r, texelFetch(uHeight, i + ivec2(1, 0), 0).r, f.x), mix(texelFetch(uHeight, i + ivec2(0, 1), 0).r, texelFetch(uHeight, i + ivec2(1, 1), 0).r, f.x), f.y); }`;
  return T;
}
