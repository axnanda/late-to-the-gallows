// Camera, sky, sun, shadows, air and film: everything between the scene and the screen.
// Order of a frame: shadow cascades -> scene -> (after the opaque things, before the glass and smoke) depth copy,
// ambient occlusion, sunlit haze, all laid over the picture in one blend -> temporal antialiasing and upscaling -> lens and film.
import * as THREE from 'three'; import { sight } from './gfx/matrices.js';
import * as G from './gfx.glsl.js';
import { createSun } from './gfx/shadows.js';
import { createLamps } from './gfx/lamps.js';
import { createTextures } from './tex.js';
import { createPace } from './gfx/pace.js'; import { createWarm } from './gfx/warm.js'; import { createBatches } from './gfx/batch.js';
import { createLens } from './gfx/lens.js'; import { createLight, lightUniforms } from './light.js';                          // LIGHT: time of day, weather, sky, the light from all sides

const V3 = THREE.Vector3, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const LEVELS = [
  { scale: .62, min: .45, max: .8, pixels: 1.5e6, ao: 0, vol: 0 },
  { scale: .67, min: .5, max: .9, pixels: 2.6e6, ao: 4, vol: 7, con: 5 },
  { scale: .72, min: .5, max: 1, pixels: 3.8e6, ao: 5, vol: 8, con: 6 },
  /* CONSOLE: a big graphics unit in front of a television. inner = pixels drawn inside, whatever the screen: 2570 x 1446 put together to 4K; up = a page of 1920 x 1080 is still drawn at 2570 x 1446 */
  { scale: .667, min: .5, max: 1, pixels: 8.3e6, inner: 3.72e6, up: 1.339, ao: 6, vol: 14, con: 12, full: true, steps: [.62, .74, .87, 1] },      // steps of the pace keeper: 3.7, 2.8, 2.0, 1.4 million pixels inside, so that nothing big lies between here and Full
];

// ---- three.js shader pieces replaced for every built-in material ----
function patchChunks(rich) {
  const C = THREE.ShaderChunk; if (C.__sun) return; C.__sun = true; if (rich) C.common = '#define RICH\nuniform float rich;\n' + C.common;      // CONSOLE: see globals.rich
  C.shadowmap_pars_fragment += G.SUN_SHADOW;
  const a = C.lights_fragment_begin, i = a.indexOf('#if ( NUM_DIR_LIGHTS > 0 )'), j = a.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');
  let lamps = a.slice(0, i).replace(/RE_Direct\(([^;]*)\);/g, 'if ( directLight.visible ) { directLight.color *= ltAo; RE_Direct($1); }');      // lamps that are off, or out of reach, cost one comparison. FILM: most lamps throw no shadow, so what is tucked away gets less of them too: feet of a table, a stove on its floor
  { const n = 'vec3 geometryNormal = normal;'; if (!lamps.includes(n)) console.error('gfx: no place for ltAo'); lamps = lamps.replace(n, n + '\n{ float gs = .5 - .5 * inverseTransformDirection( normal, viewMatrix ).y; ltAo *= 1. - max( 1. - ltOpen - gs, 0. ) / max( 1. - gs, .15 ); }'); }      // FILM: ltOpen counts the ground near by as well; ltAo is what is shut beyond that: corners, creases, the foot of things. Mirrored light and lamps go by it
  const k = lamps.indexOf('#if ( NUM_POINT_LIGHTS > 0 )');                                                          // SPEED: no lamp burns: one question for all six, not six times distance, falloff and cone
  C.lights_fragment_begin = lamps.slice(0, k) + 'if ( lampsOff < .5 ) {\n' + lamps.slice(k) + '\n}\n#if NUM_DIR_LIGHT_SHADOWS == 4 && defined( RE_Direct )\n' + G.SUN_LIGHT + '\n#else\n' + a.slice(i, j) + '\n#endif\n' + a.slice(j);
  G.patchChunks?.(C);                                                                                              // LIGHT may change any piece in gfx.glsl.js

}

// Uniforms in here reach every built-in material in the game, whoever made it: put {value} objects in, declare them in a chunk.
/* CONSOLE: rich: what only level 3 may draw. In a shader: `#ifdef RICH` round the code, and in it `if ( rich > .5 )`. The word is there only when the game STARTS at level 3, so at 0 to 2 not a letter of any shader changes; the number goes to 0 when the trial
   at the end of loading, or play, chooses a lower level: then no shader has to be built again. Textures inside that `if` are read with textureGrad or textureLod. */
export const globals = { mipBias: { value: 0 }, lampsOff: { value: 0 }, rich: { value: 0 }, lCars: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, lCarN: { value: 0 } /* CARS: the four nearest cars, for the dark under them (vehicles.js fills it, LIT_PARS reads it) */ };                                                                     // mipBias: for colour and normal maps drawn below full size, not for cut-outs
function openMaterials() {
  const P = THREE.Material.prototype, KEY = Symbol('patch'), made = new Map(); if (P.__open) return; P.__open = true;
  const wrap = f => { let w = made.get(f); if (!w) { w = function (shader, renderer) { if (!this.isShaderMaterial) Object.assign(shader.uniforms, globals); f?.call(this, shader, renderer); }; w.inner = f; w.toString = () => String(f || ''); made.set(f, w); } return w; };
  Object.defineProperty(P, 'onBeforeCompile', { configurable: true, get() { return wrap(this[KEY]); }, set(f) { this[KEY] = f && 'inner' in f ? f.inner : f; } });
}

// SPEED: things smaller than half a pixel are left out of the picture (the bolts of a drone a kilometre away cost a draw each). What glows or is see-through is always drawn.
const speck = { k: 0, x: 0, y: 0, z: 0, n: 0 }, ball = new THREE.Sphere(); {
  const base = THREE.Frustum.prototype.intersectsObject; THREE.Frustum.prototype.intersectsObject = function (o) {
    if (!speck.k || o.isInstancedMesh || o.isSkinnedMesh) return base.call(this, o); const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); ball.copy(o.boundingSphere || g.boundingSphere).applyMatrix4(o.matrixWorld); if (!this.intersectsSphere(ball)) return false;
    const c = ball.center, r = ball.radius * speck.k, x = c.x - speck.x, y = c.y - speck.y, z = c.z - speck.z; if (r * r >= x * x + y * y + z * z) return true; const m = o.material; if (m.isMeshBasicMaterial || m.transparent || m.isShaderMaterial || Array.isArray(m)) return true; speck.n++; return false; };
}

export function createGfx(canvas, quality = {}, opts = {}) {
  if (typeof quality === 'number') quality = { level: quality };
  const fast = !!(opts.fast || quality.fast); quality.level = clamp(quality.level ?? 2, 0, 3); const rich = quality.level === 3 && !fast; globals.rich.value = rich ? 1 : 0;
  patchChunks(rich); openMaterials(); Object.assign(globals, lightUniforms());
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', reversedDepthBuffer: true });
  renderer.autoClear = false; renderer.toneMapping = THREE.NoToneMapping; renderer.info.autoReset = false; renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const gl = renderer.getContext(), REV = renderer.capabilities.reversedDepthBuffer;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 16 / 9, .05, 30000);
  scene.fog = new THREE.FogExp2(0xa6b4c4, 1);
  const sunDir = new V3(-.65, .22, .72).normalize(), sunCol = new THREE.Color().setRGB(14.5, 10.6, 6.7), view = { ads: 0, thermal: 0, night: 0, hurt: 0, wet: 0, zoomMask: 0, focus: 0, exposure: 1, shut: 1 };   // LIGHT moves the sun

  // ---- sun: one light, four shadow maps (src/gfx/shadows.js) ----
  let Q = LEVELS[quality.level], frame = 0; const shade = createSun({ renderer, scene, camera, sunDir, sunCol, REV, fast }), { suns, sun } = shade;

  // ---- sky and the light that comes from it ----
  const noise = makeNoise(); noise.needsUpdate = true;
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const L = createLight({ renderer, scene, camera, tri, sunDir, sunCol, noise, uniforms: globals, fast, height: () => H }), S = L.shared, ready = L.ready;      // LIGHT: S = every light and weather uniform, for full-screen passes and own shaders
  const view4 = { value: new THREE.Vector4() }, viewM = { value: new THREE.Matrix3() }, camPos = { value: new V3() }, zp = { value: new THREE.Vector2() };   // projection terms, camera axes, eye, depth terms
  const mat = (fragmentShader, uniforms, extra = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: G.FULL, fragmentShader: G.HEAD + (REV ? '#define REV\n' : '') + (rich ? '#define RICH\nuniform float rich;\n' : '') + fragmentShader, uniforms: { view4, viewM, camPos, zp, rich: globals.rich, ...S, ...uniforms }, depthTest: false, depthWrite: false, toneMapped: false, fog: false, ...extra });
  globals.sunRect = { value: shade.rects };
  L.onSun = () => { sun.color.copy(sunCol); shade.turned(); }; L.onSun();                                 // FILM (found by CONSOLE): and once now. The light has set the real sun already; without this the near sun maps lie beside the viewer until it has turned .2 degrees

  // ---- render targets ----
  const HF = THREE.HalfFloatType, RT = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: HF, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, ...o });
  const depthTex = (w, h) => { const d = new THREE.DepthTexture(w, h, THREE.FloatType); d.minFilter = d.magFilter = THREE.NearestFilter; return d; };
  let W = 0, H = 0, w = 0, h = 0, scale = fast ? 1 : Q.scale, main, copy, aoRT, aoOld, nearRT, nearOld, aoKeep, aoAge = 9, volRT, hist = [], cut = 4;
  // Targets at the inner (scaled) resolution. Each size used keeps its own set, so that a step of the pace keeper costs nothing.
  // FILM: near: what small things close by take from sky and sun, read by the light of the next picture. Half size, from the AO pass, full size at Console
  const kept = new Map(), NN = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }; const targets = (hw, hh) => ({
    main: RT(w, h, { depthBuffer: true, depthTexture: depthTex(w, h) }), copy: RT(w, h, { type: THREE.UnsignedByteType, format: THREE.RedFormat /* FILM: only warmth is written into it: a number. Pays for the colour of thrown light below */, depthBuffer: true, depthTexture: depthTex(w, h) }),
    aoRT: RT(hw, hh, NN), aoOld: Q.full ? RT(1, 1, NN) : RT(hw, hh, NN), volRT: RT(hw, hh) /* LENS: read in between as well: after the air it holds what is out of focus */,
  });
  function inner() {
    w = Math.max(16, Math.round(W * scale)); h = Math.max(16, Math.round(H * scale)); const k = w + 'x' + h; let s = kept.get(k);
    if (!s) { s = targets(Math.ceil(w / 2), Math.ceil(h / 2)); renderer.initRenderTarget(s.main); renderer.initRenderTarget(s.copy); kept.set(k, s); } /* CONSOLE: the trial asks before a picture has gone by */ st.scale = scale; st.width = w; st.height = h;
    aoKeep = !nearRT && aoRT && aoRT !== s.aoRT && aoRT !== s.aoOld ? aoRT : null; ({ main, copy, aoRT, aoOld, volRT } = s);                     // LIGHT: after a change of size the shadows of the last frame are read once more
  }
  function outer() {                                                                                               // targets at the output resolution
    aoRT = null; for (const r of [...hist, ...(nearRT ? [nearRT, nearOld] : [])]) r.dispose(); nearRT = nearOld = null; if (Q.full && !fast) { const a = Math.round(W * Q.scale), b = Math.round(H * Q.scale); nearRT = RT(a, b, NN); nearOld = RT(a, b, NN); }      /* one pair for all inner sizes: smaller ones use a corner of it */ hist = fast ? [] : [RT(W, H), RT(W, H)]; chain.outer(W, H, quality.level);
    cut = 4;
  }
  /* CONSOLE: everything an eighth of the side, for the trial (gfx/measure.js, chipTime): what is left does not depend on points */ let small = 0; const tiny = on => { if (!on === !small) return; small = on ? .125 : 0; W = 0; resize(); };
  function resize(force) {
    const el = canvas, cw = el.clientWidth || el.width || 960, ch = el.clientHeight || el.height || 540, dpr = opts.pixelRatio || Math.min(globalThis.devicePixelRatio || 1, 2), k = Math.min(/* CONSOLE: */ Q.up || 1, Math.sqrt(Q.pixels / (cw * ch * dpr * dpr))) * (small || 1), a = Math.max(16, Math.round(cw * dpr * k)), b = Math.max(16, Math.round(ch * dpr * k));
    camera.aspect = cw / ch; camera.updateProjectionMatrix(); if (a === W && b === H && force !== true) return;
    /* CONSOLE: */ if (Q.inner && !fast) { Q.scale = Math.min(1, Math.sqrt(Q.inner / (a * b))); Q.min = Q.scale * Q.steps[0]; scale = Q.scale; }
    W = a; H = b; for (const s of kept.values()) for (const k in s) { s[k].depthTexture?.dispose(); s[k].dispose(); } kept.clear(); renderer.setSize(W, H, false); outer(); inner();
  }

  // ---- full-screen passes ----
  const fs = new THREE.Scene(), fsCam = new THREE.OrthographicCamera(), quad = new THREE.Mesh(tri, null); quad.frustumCulled = false; fs.add(quad); fs.matrixWorldAutoUpdate = false;
  let dry = false; const draw = (m, rt) => { quad.material = m; renderer.setRenderTarget(rt); if (dry && !inMain) renderer.compile(fs, fsCam); else renderer.render(fs, fsCam); };      // LOADING: dry = only order the shaders (gfx/warm.js); not in the middle of the main picture: three forgets the lamps there
  const T = () => ({ value: null }), N1 = v => ({ value: v }), V2 = () => ({ value: new THREE.Vector2() });
  const shM = { value: suns.map(l => l.shadow.matrix) }, sh = [0, 1, 2, 3].map(T), shU = { sunRect: { value: shade.rects }, shM, sh0: sh[0], sh1: sh[1], sh2: sh[2], sh3: sh[3] }, frameU = N1(0), depth = T();
  const defs = () => ({ AO_STEPS: Math.max(Q.ao, 1), VOL_STEPS: Math.max(Q.vol, 1), CON_STEPS: Q.con && !Q.full ? Q.con : 0, ...(Q.full ? { FULLNEAR: 1 } : {}) });
  const stepU = N1(1); const mAO = mat(G.AO, { depth, frame: frameU, past: T(), prevVP: { value: new THREE.Matrix4() }, camMove: { value: new V3() }, bounce: N1(1), step60: stepU }, { defines: defs() });
  const mCon = mat(G.CON, { depth, aoTex: T(), cur: T(), mirror: N1(1), frame: frameU, step60: stepU }, { defines: { CON_STEPS: 12 } });
  const mVol = mat(G.VOL, { depth, frame: frameU, ...shU }, { defines: defs() });
  const airU = { depth, aoTex: T(), volTex: T(), half1: N1(0) };
  const mAir = mat(G.AIR, airU, { transparent: true, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  const taaU = { cur: T(), hist: T(), depth, size: V2(), out_: V2(), jitter: V2(), prevVP: { value: new THREE.Matrix4() }, camMove: { value: new V3() }, reset: N1(1), step60: stepU, /* EFFECTS: 1 in the picture of a muzzle flash or blast and in the next */ flash: N1(0) }, mTAA = mat(G.TAA, taaU);
  // LENS: from here to the screen: gfx/lens.js
  const chain = createLens({ renderer, camera, S, view, mat, draw, N1, T, V2, depth, viewM, view4, fast, halfRT: () => volRT, light: () => L, frame: () => frame, skyAt: () => L.skyLight(camera.position.x, camera.position.y, camera.position.z) }), { lens, bent, straight } = chain;

  const skip = { ao: false, vol: false, bounce: false, mirror: false }, timer = createPace(gl, { off: fast });                                      // skip: for the speed test; bounce, mirror: thrown light and puddles of Console, each can be switched off
  // The air layer is an ordinary see-through mesh that sorts first, so it lands after everything solid and before glass, smoke and flashes.
  const air = new THREE.Mesh(tri, mAir); air.frustumCulled = false; air.renderOrder = -1e6; air.name = 'air'; scene.add(air); let inMain = false;
  air.onBeforeRender = () => {
    if (!inMain) return; shade.bakeFar();
    renderer.copyTextureToTexture(main.depthTexture, copy.depthTexture);
    const auto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; depth.value = copy.depthTexture;
    const half = !fast && Q.ao > 0 && !skip.ao; airU.half1.value = half ? 1 : 0;
    if (half) { suns.forEach((l, i) => { sh[i].value = l.shadow.map ? l.shadow.map.depthTexture : null; }); { const u = mAO.uniforms; u.past.value = hist[1 - (frame & 1)].texture; u.prevVP.value.copy(taaU.prevVP.value); u.camMove.value.subVectors(camera.position, prevPos); u.bounce.value = skip.bounce || cut > 0 || first ? 0 : 1; }
      draw(mAO, aoRT); if (nearRT) { const u = mCon.uniforms; u.aoTex.value = aoRT.texture; u.cur.value = main.texture; u.mirror.value = skip.mirror ? 0 : 1; nearRT.viewport.set(0, 0, w, h); draw(mCon, nearRT); } aoAge = 0; if (sh[3].value && !skip.vol) draw(mVol, volRT); airU.aoTex.value = aoRT.texture; airU.volTex.value = volRT.texture; }
    renderer.shadowMap.autoUpdate = auto; renderer.setRenderTarget(main);
  };

  // EFFECTS: smoke that covers more than a screen is drawn at a quarter of the points, into the half-size picture of the air (LENS: the air has been laid by then and it is written anew in every picture; the glare's own pictures have no alpha), so no new memory, against the half-size depths of the AO pass. Only inside onBeforeRender of the mesh that lays it over the picture
  const lowU = { depth, src: T(), aoTex: T() }, mLow = mat(G.SMOKE, lowU, { transparent: true, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  function halfDraw(what) { const q = volRT, auto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; q.viewport.set(0, 0, Math.ceil(w / 2), Math.ceil(h / 2)); renderer.setRenderTarget(q); renderer.setClearColor(0, 0); renderer.clear(true, false, false); renderer.render(what, camera); renderer.setClearColor(0, 1); q.viewport.set(0, 0, q.width, q.height); lowU.src.value = q.texture; lowU.aoTex.value = aoRT.texture; renderer.shadowMap.autoUpdate = auto; renderer.setRenderTarget(main); }

  // What has been drawn so far (solid things with their haze), for water and glass that bend it. Only inside onBeforeRender of a
  // see-through mesh. One copy a frame, made when somebody asks.
  let glassRT = null, glassAt = -1; const glassOut = { colour: null, depth: null, w: 0, h: 0 };
  function sceneCopy() {
    if (!inMain) return glassOut.colour ? glassOut : null; if (glassRT && (glassRT.width !== w || glassRT.height !== h)) { glassRT.dispose(); glassRT = null; } glassRT ||= RT(w, h); if (glassAt !== frame) { glassAt = frame; const auto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.initRenderTarget(glassRT); renderer.copyTextureToTexture(main.texture, glassRT.texture); renderer.setRenderTarget(main); renderer.shadowMap.autoUpdate = auto; }
    glassOut.colour = glassRT.texture; glassOut.depth = copy.depthTexture; glassOut.w = w; glassOut.h = h; return glassOut;
  }

  // ---- heat for the thermal camera ----
  const heatMats = [], hot = []; let hotAge = 1e9;
  for (let i = 0; i <= 10; i++) { const m = new THREE.MeshMatcapMaterial({ matcap: heatCap(), color: new THREE.Color().setScalar(i / 10), fog: false, depthWrite: false }); m.toneMapped = false; heatMats.push(m); }
  function findHot() {
    hot.length = 0; scene.traverse(o => { if (!o.isMesh && !o.isSkinnedMesh) return; let q = o.userData.heat, p = o.parent; const mt = Array.isArray(o.material) ? o.material[0] : o.material; q ??= mt?.userData?.heat; while (q === undefined && p) { q = p.userData.heat; p = p.parent; } if (q !== undefined || (o.userData.heatOf)) hot.push(o); });
  }
  const heatOf = o => { let q = o.userData.heat ?? (Array.isArray(o.material) ? o.material[0] : o.material)?.userData?.heat, p = o.parent; while (q === undefined && p) { q = p.userData.heat; p = p.parent; } return q || 0; };
  const saved = [];
  function drawHeat() {
    if (++hotAge > 45) { hotAge = 0; findHot(); }
    renderer.setRenderTarget(copy); renderer.setClearColor(0, 0); renderer.clear(true, false, false); saved.length = 0;
    for (const o of hot) { const q = heatOf(o); if (q < .05) continue; saved.push(o, o.material, o.layers.mask); o.material = heatMats[Math.round(clamp(q, 0, 1) * 10)]; o.layers.enable(30); }
    if (!saved.length) return; const mask = camera.layers.mask, bg = scene.fog, auto = renderer.shadowMap.autoUpdate; camera.layers.set(30); scene.fog = null; renderer.shadowMap.autoUpdate = false; renderer.render(scene, camera);
    renderer.shadowMap.autoUpdate = auto; scene.fog = bg; camera.layers.mask = mask; for (let i = 0; i < saved.length; i += 3) { saved[i].material = saved[i + 1]; saved[i].layers.mask = saved[i + 2]; }
  }

  // ---- keep other modules' materials friendly to this pipeline ----
  const seen = new WeakSet(), onMat = [], tex = createTextures(renderer, { level: quality.level }), lamps = createLamps(scene, camera);
  function setupMaterial(m, o) {
    if (o) m.userData.gfx = { ...(m.userData.gfx || {}), ...o };
    if (!m || seen.has(m)) return m; seen.add(m); for (const f of onMat) f(m, m.userData.gfx || {}); if (m.alphaToCoverage) { m.alphaToCoverage = false; m.needsUpdate = true; }
    if (m.transmission > 0) { m.transmission = 0; m.transparent = true; m.opacity = Math.min(m.opacity, .35); m.needsUpdate = true; }                       // real transmission redraws the whole scene
    tex.adopt(m);                                                                                                  // its pictures are packed here, once, before they are first drawn
    for (const k of ['map', 'normalMap', 'roughnessMap']) if (m[k] && !m[k].isExternalTexture && m[k].anisotropy < 4 && !m[k].version) m[k].anisotropy = 4;
    return m;
  }
  let sweep = [];
  // Every material in the scene comes by here, a few hundred objects a frame, in case somebody forgot to register one.
  function look(n) { while (n-- > 0) { if (!sweep.length) { sweep.push(scene); return; } const o = sweep.pop(); if (o.material) Array.isArray(o.material) ? o.material.forEach(m => setupMaterial(m)) : setupMaterial(o.material); for (const c of o.children) sweep.push(c); } }
  const scan = () => scene.traverse(o => { if (o.material) Array.isArray(o.material) ? o.material.forEach(setupMaterial) : setupMaterial(o.material); });

  // ---- one frame ----
  const jit = Array.from({ length: 48 }, (_, i) => [halton(i + 1, 2) - .5, halton(i + 1, 3) - .5]), VP = new THREE.Matrix4(), rotV = new THREE.Matrix4(); let since = 0, jx = 0, jy = 0; const prevPos = new V3(), st = { fps: 60, ms: 16.7, scale, calls: 0, triangles: 0, width: 0, height: 0 }; let first = true;
  let envTried = false;
  // SPEED: what neither the camera nor a sun map that is due can see is not even walked through (gfx/matrices.js)
  const eyeVP = new THREE.Matrix4(), eyeF = new THREE.Frustum(), ball = new THREE.Sphere(), sees = (e, r) => { ball.center.set(e[12], e[13], e[14]); ball.radius = r; return eyeF.intersectsSphere(ball) || shade.wants(ball); };
  const drawScene = () => { eyeF.setFromProjectionMatrix(eyeVP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth); sight.begin(sees); try { renderer.render(scene, camera); } finally { sight.end(); } };
  function render(dt = 1 / 60) {
    if (gfx.lost) return; /* SPEED: gfx/lost.js */ if (!W) resize(); const began = performance.now(); frame++; frameU.value = frame % 64; renderer.info.reset(); timer.begin(); if (frame === 2) scan(); else look(150);
    globals.mipBias.value = fast ? 0 : Math.log2(scale) - .3; camera.updateMatrixWorld(); L.update(dt); /* EFFECTS: smoke, sparks: their step and their rows, once a picture */ for (const f of gfx.first) f(dt); /* never a draw without surroundings: every shader would be built twice */ if (!scene.environment && !envTried) { envTried = true; try { L.makeEnv(); } catch (e) { console.warn('no surroundings yet:', e.message); } } sun.color.copy(sunCol); lamps.update(dt, S.time.value); globals.lampsOff.value = lamps.lit ? 0 : 1; batches.update(camera); shade.update(frame);
    const P = camera.projectionMatrix, e = P.elements, j = fast ? [0, 0] : jit[frame % Math.min(48, Math.ceil(8 / (scale * scale)))], p8 = e[8], p9 = e[9];
    VP.multiplyMatrices(P, rotV.copy(camera.matrixWorldInverse).setPosition(0, 0, 0));                              // no jitter, camera at the origin
    e[8] += j[0] * 2 / w; e[9] += j[1] * 2 / h; camera.projectionMatrixInverse.copy(P).invert();
    // three rebuilds the projection the first time it meets a reversed depth buffer, so read the depth terms after that
    if (REV && !camera.reversedDepth) { camera._reversedDepth = true; camera.updateProjectionMatrix(); return render(0); }
    view4.value.set(1 / e[0], 1 / e[5], e[8], e[9]); zp.value.set(e[10], e[14]); viewM.value.setFromMatrix4(camera.matrixWorld); camPos.value.copy(camera.position);
    { let last = aoKeep; aoKeep = null; if (!last) { if (nearRT) { last = nearRT; nearRT = nearOld; nearOld = last; } else { last = aoRT; aoRT = aoOld; aoOld = last; } } S.lAo.value = last.texture; S.lAoVP.value.copy(taaU.prevVP.value); { const m = S.lAoVP.value.elements; for (let i = 0; i < 16; i += 4) { m[i] -= jx * m[i + 3]; m[i + 1] -= jy * m[i + 3]; } } /* that picture stood a part of a point aside, for the smoothing */ jx = j[0] * 2 / w; jy = j[1] * 2 / h; if (nearRT) { const a = last.viewport.z / last.width, b = last.viewport.w / last.height; if (a < 1 || b < 1) { const m = S.lAoVP.value.elements; for (let i = 0; i < 16; i += 4) { m[i] = m[i] * a + (a - 1) * m[i + 3]; m[i + 1] = m[i + 1] * b + (b - 1) * m[i + 3]; } } } S.lAoCam.value.set(prevPos.x, prevPos.y, prevPos.z, !fast && Q.ao > 0 && aoAge++ < 1 && cut <= 0 ? 1 : 0); }     // LIGHT: last frame's contact shadows, for the light from all sides only
    renderer.setRenderTarget(main); renderer.setClearColor(0, 1); renderer.clear(true, true, false); inMain = true; speck.k = view.thermal > .01 ? 0 : e[5] * h / (small || 1); speck.x = camera.position.x; speck.y = camera.position.y; speck.z = camera.position.z; speck.n = 0; if (shade.every) renderer.render(scene, camera); else drawScene(); inMain = false; speck.k = 0; st.calls = renderer.info.render.calls; st.lamps = lamps.lit; st.triangles = renderer.info.render.triangles;
    if (view.thermal > .01) drawHeat();
    e[8] = p8; e[9] = p9; camera.projectionMatrixInverse.copy(P).invert();
    /* LENS: wet road, car paint, panes */ chain.mirror(main); let img = main.texture;
    if (!fast) {
      const a = hist[frame & 1], b = hist[1 - (frame & 1)]; if (!first && prevPos.distanceTo(camera.position) > 25) cut = 2;
      taaU.cur.value = img; taaU.hist.value = b.texture; taaU.size.value.set(w, h); taaU.out_.value.set(W, H); taaU.jitter.value.set(j[0], j[1]); taaU.camMove.value.subVectors(camera.position, prevPos); taaU.reset.value = cut > 0 || first ? 1 : 1 / (++since + 1); taaU.step60.value = dt > 0 ? clamp(dt * 60, .25, 4) : 1; /* FILM: the smoothing goes by time, not by pictures: how many sixtieths of a second this one stands for */ if (cut > 0 || first) since = 0; if (cut > 0) cut--; /* EFFECTS: */ taaU.flash.value = gfx.flash > 0 ? 1 : 0; if (gfx.flash > 0 && dt > 0) gfx.flash--;
      draw(mTAA, a); img = a.texture; taaU.prevVP.value.copy(VP);
    }
    chain.run({ img, w, h, dt, frame, scale, cut: cut > 0 || first, heatTex: copy.texture, eye: L.eye }); prevPos.copy(camera.position); first = false; timer.end(); timer.drew(began); warm.watch(); if (dt > 0) pace(dt);
  }
  // Hold 60 frames a second by changing the internal resolution in steps (src/gfx/pace.js decides).
  function pace(dt) {
    st.ms += (dt * 1000 - st.ms) * .05; st.fps = 1000 / st.ms; st.scale = scale; st.width = w; st.height = h; timer.note(dt * 1000, scale); if (fast || opts.fixed) return;
    if (frozen) return; const d = timer.judge(/* SPEED: the true gap, dt is cut off at 50 ms */ timer.ms / 1000, Math.max(1 / 60, timer.every / timer.hz), timer.cpu / 1000), l = LADDER(), i = l.reduce((a, v, k) => Math.abs(v - scale) < Math.abs(l[a] - scale) ? k : a, 0), n = clamp(i + d, 0, l.length - 1);
    if (n !== i) setScale(l[n]);
  }
  // Three fixed inner resolutions per quality, chosen by the pace keeper.
  let frozen = false; const top = () => Q.scale, least = () => Q.min, LADDER = () => Q.steps ? Q.steps.map(k => k * Q.scale) : [Q.min, (Q.min + Q.scale) / 2, Q.scale]; function setScale(v) { const old = scale; if (v !== scale) { scale = v; inner(); cut = Math.max(cut, 1); } return old; }
  function setQuality(l) { quality.level = clamp(l | 0, 0, 3); globals.rich.value = rich && quality.level === 3 ? 1 : 0; Q = LEVELS[quality.level]; if (!fast) scale = Q.scale; for (const m of [mAO, mVol]) { m.defines = defs(); m.needsUpdate = true; } shade.setMaps(quality.level); tex.level = quality.level; W = 0; resize(); }

  shade.setMaps(quality.level); L.lampsAt = lamps.at; L.lamps = lamps; lamps.around = L.around;
  const gfx = {
    renderer, scene, camera, sun, sunDir, sunCol, view, lens, chain, movers: chain.movers, heat: chain.hot, toScreen: straight, fromScreen: bent, ready, render, resize, setScale, tiny, skip, pace: Object.assign(timer, { freeze(on) { frozen = timer.frozen = on; } }), setQuality, top, least, setupMaterial, stats: () => st, fast,
    get quality() { return quality.level; }, shared: S, noiseTex: noise, horizonTex: S.horizonTex.value, light_: L,
    setMist() {}, targets: () => ({ main, copy, ao: aoRT, near: nearRT, vol: volRT, exp: chain.exp(), out: hist[frame & 1], bloom: chain.bloom }),
    setFarCasters: shade.setFar, addFarCaster: shade.addFar, rebakeFar: shade.rebakeFar,
    cut() { cut = 3; shade.refresh(); },                                                                                            // call after a camera jump
    // Stills that do not need preserveDrawingBuffer: draws a few frames, returns a PNG or JPEG data URL.
    async snapshot(frames = fast ? 1 : 12, type = 'image/png') { await ready; for (let i = 0; i < frames; i++) { gfx.render(i ? 1 / 60 : 0); if (i % 2) gl.finish(); } return canvas.toDataURL(type, .92); },
  };
  // ---- everything built before play ----
  const warm = createWarm({ renderer, scene, camera, setup: m => setupMaterial(m), passes: {
    target(f) { if (!W) resize(); if (!scene.environment && !envTried) { envTried = true; try { L.makeEnv(); } catch (e) { console.warn('no surroundings yet:', e.message); } } /* SPEED: first of all, or everything is built twice */ renderer.setRenderTarget(main); f(); renderer.setRenderTarget(null); },
    draw() { if (!W) resize(); shade.refresh(); shade.quiet = true; shade.update(++frame); shade.quiet = false; main.viewport.set(0, 0, 32, 32); shade.every = true; try { renderer.setRenderTarget(main); renderer.render(scene, camera); } finally { shade.every = false; main.viewport.set(0, 0, w, h); } },
    heat() { findHot(); const k = [], mask = camera.layers.mask, bg = scene.fog; camera.layers.set(30); scene.fog = null; /* as drawHeat draws them: without lights and haze */ for (const o of hot) { k.push(o, o.material); o.material = heatMats[5]; /* LOADING: itself alone: what hangs on it was built with its own surface and no light here, and such a shader is not valid */ renderer.compile({ traverse: f => f(o), traverseVisible() {} }, camera, scene); } for (let i = 0; i < k.length; i += 2) k[i].material = k[i + 1]; /* SPEED: and for warm things that are not there yet: plain, many of one, many in colours */ const g = new THREE.BoxGeometry(), a = new THREE.InstancedMesh(g, heatMats[5], 1), b = new THREE.InstancedMesh(g, heatMats[5], 1); b.setColorAt(0, new THREE.Color()); for (const o of [new THREE.Mesh(g, heatMats[5]), a, b]) renderer.compile(o, camera, scene); g.dispose(); camera.layers.mask = mask; scene.fog = bg; },
    /* LOADING: the picture as it is now; then every other look, one job each (the thermal glass, down the sights, every film, every size): nothing is left standing for the picture that follows */
    dry(f) { dry = true; try { f(); } finally { dry = false; } }, look() { render(0); }, again() { shade.refresh(); cut = Math.max(cut, 4); timer.hold(20); /* these pictures say nothing about the machine */ }, clean() { shade.refresh(); cut = 4; tex.forget(scene); tex.tidy(); },
    looks() { const as = (t, a, f) => () => { const T = view.thermal, A = view.ads; view.thermal = t; view.ads = a; try { f(); } finally { view.thermal = T; view.ads = A; } }, L = [() => this.heat(), as(1, 1, () => render(0)), as(0, 0, () => render(0)), as(0, 0, () => chain.warm(() => render(0)))]; if (!fast && !opts.fixed) for (const l of LADDER()) L.push(() => { const v = scale; if (l === v) return; setScale(l); render(0); setScale(v); }); return L; }, forget: o => tex.forget(o),
  } });
  // ---- meeting points for everybody (PLAN3) ----
  const batches = createBatches(gfx, shade.casters); shade.onCascade((i, box) => batches.cascade(i, box));
  Object.assign(gfx, {
    globals,                                                                                                       // uniforms for every built-in material: gfx.globals.canopyTex = { value: tex }
    texture: tex.texture, cutout: tex.cutout, textureStack: tex.stack, textures: tex,
    light: lamps.light, lamps, casters: shade.casters, onCascade: shade.onCascade, touch: shade.touch, batch: batches.batch, shadows: shade,
    onMaterial(f) { onMat.push(f); return f; },
    halfSmoke: { material: mLow, geometry: tri, draw: halfDraw, get on() { return inMain; }, get can() { return !fast && Q.ao > 0 && !skip.ao && !!volRT; }, get depth() { return aoRT.texture; } }, first: [], flash: 0, depthTerms: zp, depthBehind: () => copy?.depthTexture || null, sunMaps: () => ({ shM, sunRect: shU.sunRect, maps: () => suns.map(l => l.shadow.map ? l.shadow.map.depthTexture : null) }),      // EFFECTS: functions to run before each picture; the depth of all solid things, for see-through things to melt into (only inside their onBeforeRender)
    sceneCopy, warm: warm.add, warmUp: warm.all, warmMore: warm.more, warmRest: warm.rest, prepare: warm.prepare, later: warm.later, goOn: warm.goOn, warmth: warm.state,                                 // warmUp(tell) behind the loading screen; prepare(object) -> promise, before something new appears in play
makeEnv: L.makeEnv,
    world: L.world, setTime: L.setTime, setWeather: L.setWeather, skyLight: L.skyLight, breath: L.breath, air: L.weather, clockSun: () => L.sun,          // LIGHT
  });
  scene.userData.gfx = gfx; resize(); return gfx;
}

const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
function heatCap() {                                                                                               // bright facing the camera, cooler at the rim
  const n = 32, d = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const r = Math.min(1, Math.hypot(x - 15.5, y - 15.5) / 15.5), v = 255 * (1 - .5 * r * r * r); d.set([v, v, v, 255], (y * n + x) * 4); }
  const t = new THREE.DataTexture(d, n, n); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
// Tileable noise: R, G smooth clouds at two seeds, B finer, A white noise.
function makeNoise(n = 256) {
  const d = new Uint8Array(n * n * 4); let s = 9301; const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296, sm = t => t * t * (3 - 2 * t);
  const layer = f => { const g = Float32Array.from({ length: f * f }, rnd); return (x, y) => { const u = x / n * f, v = y / n * f, i = u | 0, j = v | 0, a = sm(u - i), b = sm(v - j), I = (i + 1) % f, J = (j + 1) % f; return (g[j * f + i] * (1 - a) + g[j * f + I] * a) * (1 - b) + (g[J * f + i] * (1 - a) + g[J * f + I] * a) * b; }; };
  const fbm = f => { const o = [layer(f), layer(f * 2), layer(f * 4), layer(f * 8), layer(f * 16)]; return (x, y) => { let v = 0, a = .5; for (const l of o) { v += l(x, y) * a; a *= .55; } return v / 1.055; }; };
  const c = [fbm(4), fbm(5), fbm(12)]; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const k = (y * n + x) * 4; for (let q = 0; q < 3; q++) d[k + q] = clamp((c[q](x, y) - .5) * 1.7 + .5, 0, 1) * 255; d[k + 3] = rnd() * 255; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; return t;
}
