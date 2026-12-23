// LENS: the picture chain, from the finished light of the scene (after the smoothing over frames) to the screen. gfx.js draws the scene and calls run(); everything about eye, lens, film and body camera is in here, the shaders in lens.glsl.js.
// Three looks (setting `look`): natural = your own eyes, film = a film camera, cam = the body camera. A strength from 0 to 100 (setting `lookK`): 50 = as meant, 0 = none of it. References and prices: wiring/LENS.md.
import * as THREE from 'three'; import * as K from './lens.glsl.js'; import { mood } from './mood.js';
const V3 = THREE.Vector3, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };

// ---- one table for everything: how strong at 50 of 100, in each look, and the most it may ever be ----
//            eyes   film   body camera   most
export const TABLE = {
  near:      [.045,  .050,  .070,  .12],     // share of all light that the lens spreads close by (up to 2.5 degrees)
  wide:      [.007,  .0085, .004,  .026],    // and for every further doubling of the distance, up to the whole picture. The real eye: .026
  sun:       [.035,  .040,  .030,  .12],     // sun and lamps in your face: part of what a real eye scatters (1 = all of it)
  even:      [0,     .00015, .0004, .001],    // of the same light, spread evenly over the picture: what a lens adds
  needles:   [.50,   .15,   .25,   1],       // fine rays round them: the lens of the eye, scratches of a cover
  local:     [1,     .75,   .60,   1.25],    // local exposure: shade lifted to .72, light pressed to .78 (1 = nothing) where the range is wide, by day
  hue:       [.55,   .55,   0,     .75],     // fire, evening sun and maple leaves keep their colour when they get bright
  mood:      [1,     1,     .6,    1.6],     // the colours of the hour (mood.js)
  soft:      [1,     1.7,   1,     2.2],     // how far out of focus things get when you aim, read, look through glass
  grain:     [.026,  .062,  0,     .12],     // your eyes: only at night. The body camera has its own noise
  red:       [0,     .055,  0,     .12],     // light that comes back through the film
  corner:    [0,     .35,   .25,   .8],      // softness of the edge, on top of the player's own setting
  falloff:   [0,     .06,   .05,   .15],     // darker corners, on top of the usual
  lines:     [0,     0,     .013,  .020],    // seconds the camera needs to read a picture: what stands leans while it turns
  glass:     [0,     0,     1,     1],       // water, mud and dust on the lens
  heat:      [1,     1,     1,     1.6],     // hot air
  shutter:   [1,     1.6,   1,     2.4],     // open time of the shutter, times EYES' own
  body:      [1,     .8,    .7,    1.5],     // out of breath, blast, being blinded
};
// The player's own switches (settings p.., title.js "Every part by itself"): 0 off, .5 little, 1 normal, 1.5 strong. Which row of the table belongs to which
export const PART = { near: 'glare', wide: 'glare', sun: 'glare', even: 'glare', needles: 'glare', local: 'shade', hue: 'colour', mood: 'colour', soft: 'soft', grain: 'grain', red: 'grain', corner: 'faults', falloff: 'faults', lines: 'faults', glass: 'glass', heat: 'heat', body: 'body' };
export const LOCAL = [.40, .30, .85];       // local exposure: how much of the way to middle grey shade and light go, and from how wide a picture on (stops of spread; full .8 later)
const LOOK = { natural: 0, film: 1, cam: 2 };
// What a level of the options pays for. local, focus at half size and glare cost the same everywhere; reflections see reflect.js
// soft: size of the picture that is out of focus, part of the output. .39: with the smaller glare it takes exactly what the glare alone took before
// lamps: how many lights in your face at most (sun among them). needles: 1 = drawn. hue: 1 = in the dark or when something burns, 2 = always
const RICHNESS = [{ local: 0, levels: 8, soft: .39, lamps: 2, hue: 0, needles: 0, wall: 0 }, { local: 1, levels: 9, soft: .39, lamps: 4, hue: 1, needles: 1, wall: 1 }, { local: 1, levels: 9, soft: .39, lamps: 6, hue: 1, needles: 1, wall: 1 }, { local: 1, levels: 9, soft: .5, lamps: 6, hue: 2, needles: 1, wall: 1 }];

export function createLens(o) {
  const { renderer, camera, S, view, mat, draw, N1, T, V2, depth, viewM, view4, fast, halfRT, noise } = o, HF = THREE.HalfFloatType;
  const RT = (w, h, x = {}) => new THREE.WebGLRenderTarget(Math.max(1, Math.ceil(w)), Math.max(1, Math.ceil(h)), { type: HF, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, ...x }), NEAR = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
  // Glare needs no alpha and no fine steps: 11 + 11 + 10 bits, half the memory it took before. What that gives back pays for the picture that is out of focus.
  const small = renderer.extensions.has('EXT_color_buffer_float'), GLOW = small ? { format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type } : {}, RG = { format: THREE.RGFormat };

  // EYES: what lies between the picture and the person. src/player/eyes.js fills it. bend: see bent(); soft, near: pixels of 1080; look: metres; blur: open time, seconds; lids 0..1; smudge: x, y, strength, size
  // LENS: look 'natural' | 'film' | 'cam', k 0..2 (1 = as meant); close: { at: metres, k: 0..1 } what you hold before your eyes (phone, notebook, glasses); shock 0..1: a blast's pressure; spent 0..1: out of breath; rain 0..1 water on the glass, dust; way: metres of your own way this frame that things slide by (driving)
  const lens = { cam: 0, bend: 0, soft: 0, near: 0, look: 40, blur: 0, lids: 0, white: 0, dark: 0, smudge: new THREE.Vector4(0, 0, 0, .1), noise: 0, fringe: 0, dirt: 0, style: 'natural', k: 1, close: { at: .4, k: 0 }, shock: 0, spent: 0, rain: 0, shiny: 0, mud: [], only: null, table: TABLE };
  lens.parts = { glare: 1, shade: 1, colour: 1, soft: 1, grain: 1, faults: 1, glass: 1, heat: 1, body: 1 }; const part = n => lens.parts[PART[n]] ?? 1;
  lens.plain = () => { lens.cam = lens.bend = lens.soft = lens.near = lens.blur = lens.lids = lens.white = lens.dark = lens.noise = lens.fringe = lens.dirt = lens.shock = lens.spent = lens.rain = lens.close.k = 0; lens.mud.length = 0; lens.smudge.z = 0; };
  // How strong an effect is now. only: for the strips and for tests: { local: 0 } switches one off
  lens.of = n => { const q = TABLE[n], i = lens.cam ? 2 : LOOK[lens.style] ?? 0; return lens.only && n in lens.only ? lens.only[n] * q[i === 2 && !q[2] ? 1 : i] : Math.min(q[i] * lens.k * part(n), q[3]); };
  const roll = { x: 0, y: 0 };
  // Whoever draws words over a thing in the world asks where the bent picture shows it: ndc in, ndc out, x and y changed in place.
  const bent = (p, k = lens.bend, a = camera.aspect) => { const f = (1 + k * (p.x * p.x * a * a + p.y * p.y) / (a * a + 1)) / (1 + k); p.x *= f; p.y *= f; p.x += roll.x * p.y; p.y *= 1 + roll.y; return p; };
  const straight = (p, k = lens.bend, a = camera.aspect) => { p.y /= 1 + roll.y; p.x -= roll.x * p.y; if (!k) return p; const X = p.x, Y = p.y, d = a * a + 1; let f = 1 + k; for (let i = 0; i < 5; i++) f = (1 + k) / (1 + k * f * f * (X * X * a * a + Y * Y) / d); p.x = X * f; p.y = Y * f; return p; };
  camera.userData.bent = p => straight(p);

  // ---- targets ----
  const one = { ...NEAR, type: small ? THREE.FloatType : HF }, expRT = [RT(8, 1, one), RT(8, 1, one)], focRT = [RT(1, 1, NEAR), RT(1, 1, NEAR)], gridRT = [RT(256, 144, RG), RT(256, 144)], wideRT = RT(32, 18, RG); let bloom = [], alphas = [], soft = null, W = 0, H = 0, level = 1, rich = RICHNESS[1];
  function outer(w, h, l) { W = w; H = h; level = l; rich = RICHNESS[l]; for (const r of bloom) r.dispose(); bloom = []; if (soft) { soft.dispose(); soft = null; } if (fast) return; for (let i = 0, a = W / 2, b = H / 2; i < rich.levels && b > 2.2; i++, a /= 2, b /= 2) bloom.push(RT(a, b, GLOW)); }

  // ---- passes ----
  const M4 = () => new THREE.Matrix4(), V4 = () => new THREE.Vector4(), four = (n, f) => ({ value: Array.from({ length: n }, f) });
  const downU = { src: T(), px: V2(), first: N1(0) }, mDown = mat(K.DOWN, downU), upU = { src: T(), px: V2(), few: N1(0) }, mUp = mat(K.UP, upU, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ConstantAlphaFactor, blendDst: THREE.OneMinusConstantAlphaFactor, blendAlpha: .5 });
  const gridU = { src: T() }, mGrid = mat(K.GRID, gridU), grid2U = { src: T(), dir: V2(), wideTex: { value: wideRT.texture } }, mGrid2 = mat(K.GRID2, grid2U), mWide = mat(K.WIDE, gridU);
  const glS = four(6, V4), glP = four(6, V4), glC = four(6, V4), expU = { src: T(), prev: T(), dt: N1(-1), shut: N1(1), cam: N1(0), asp: N1(1), depth, glP: glS }, mExp = mat(K.EXPOSE, expU), focT = T(), focU = { depth, prev: T(), k: N1(1), focus: N1(0) }, mFoc = mat(K.FOCUS, focU);
  const soA = { value: V4() }, soB = { value: V4() }, softAU = { src: T(), px: V2(), depth, focTex: focT, soA, soB }, mSoftA = mat(K.SOFT_A, softAU), softBU = { src: T(), asp: N1(1), depth, focTex: focT, soA, soB }, mSoftB = mat(K.SOFT_B, softBU);
  const outU = { src: T(), bloomTex: T(), expTex: T(), focTex: focT, soA, soB, softTex: T(), heatTex: T(), gridTex: { value: gridRT[1].texture }, grainTex: { value: makeGrain() }, depth, size: V2(), ads: N1(0), thermal: N1(0), night: N1(0), body: { value: V4() }, body2: V2(), hurt: N1(0), wet: N1(0), zoomMask: N1(0), time: N1(0), exposure: N1(1), sharp: N1(.5), aspect: N1(1),
    eyeA: { value: V4() }, eyeB: { value: V4() }, eyeC: { value: lens.smudge }, eyeD: { value: V4() }, turn: { value: new THREE.Matrix3() }, print_: { value: V4() }, glow: { value: V4() }, loc: { value: V4() }, moodA: { value: new V3(1, 1, 1) }, moodB: { value: new V3(1, 1, 1) }, roll: { value: V4() }, glP, glC, glK: { value: V4() }, glN: { value: 0 }, htA: four(4, V4), htB: four(4, V4), htN: { value: 0 }, drops: { value: V4() }, mud: four(5, V4),
    way: { value: V4() }, mvA: four(4, M4), mvB: four(4, M4), mvR: four(4, V4), mvV: four(4, V4), mvN: { value: 0 } };
  const film = (...d) => mat(K.FILM, outU, { defines: Object.fromEntries((fast ? ['FAST', ...d] : d).map(k => [k, 1])) }), mOut = film(), mPlain = film('PLAIN'), mTurn = film('PLAIN', 'TURN'), mCam = film('CAM'), oldM = new THREE.Matrix3(), oldPos = new V3(); let shutS = 1, first = true, white = 0;

  // ---- sun and lamps in your face ----
  const v = new V3(), w = new V3(), p2 = { x: 0, y: 0 }, src = []; let sunOut = 0;
  function sources(dt, avg) {
    const u = view4.value, m = viewM.value.elements, e = lens.of('sun'), L = o.light(); let n = 0; src.length = 0; outU.glN.value = 0; if (fast || e < .0005 && lens.of('even') < .00005 || view.thermal > .01 || view.night > .01) return;
    const put = (x, y, z, r, zmax /* 0: far away, else metres of leave */, R, G, B, out) => { const cx = m[0] * x + m[1] * y + m[2] * z, cy = m[3] * x + m[4] * y + m[5] * z, cz = m[6] * x + m[7] * y + m[8] * z; if (cz > -.12 * Math.hypot(x, y, z)) return; const nx = cx / -cz / u.x - u.z, ny = cy / -cz / u.y - u.w; src.push({ nx, ny, r, zmax: zmax ? -cz - zmax : 0, R, G, B, out, l: R * .2 + G * .7 + B * .1 }); };
    const s = S.sunDir.value, c = S.sunCol.value, k = L.sunCloud ?? 1; if (c.r + c.g > .02) { sunOut += ((o.skyAt?.()?.sun ?? 1) - sunOut) * Math.min(1, dt * 4 || 1); const l = c.r * .2126 + c.g * .7152 + c.b * .0722; put(s.x, s.y, s.z, .0056 / u.y / 2 * 1.25, 0, (c.r * .7 + l * .3) * k, (c.g * .7 + l * .3) * k, (c.b * .7 + l * .3) * k, sunOut); }
    const wide = lens.cam ? 1 : 1 + 1.5 * clamp(S.lEye.value.w); /* in the dark the pupil is 6 to 7 mm wide, by day 2 to 3: its rim scatters most */ const lamps = L.lamps; if (lamps && avg < 1.5) for (const list of [lamps.points, lamps.spots]) for (const { l } of list) { if (!(l.intensity > .5)) continue; v.copy(l.position).sub(camera.position); const d = v.length(); if (d < 1.6 || d > 160) continue; let E = l.intensity / (d * d); if (l.isSpotLight) { w.copy(l.target.position).sub(l.position).normalize(); const q = -w.dot(v) / d; E *= ss(Math.cos(Math.min(1.5, l.angle * 1.25)), Math.cos(l.angle * (1 - l.penumbra)), q); } if (E < avg * .4) continue; /* by day a yard lamp adds nothing one could see */ E = E / (1 + E / 5) * wide; put(v.x, v.y, v.z, clamp((l.isSpotLight ? .30 : .10) / d / u.y / 2, .0025, .05), .5 + d * .01 /* the lamp's own case does not hide it */, l.color.r * E, l.color.g * E, l.color.b * E, 0); }
    if (src.length > rich.lamps) { src.sort((a, b) => b.l - a.l); src.length = rich.lamps; }
    for (const q of src) { const off = Math.max(Math.abs(q.nx), Math.abs(q.ny)), i = n++; glS.value[i].set(q.nx * .5 + .5, q.ny * .5 + .5, off < 1.02 ? q.r : -1 - q.out * ss(2.6, 1.02, off) * .7, q.zmax); p2.x = q.nx; p2.y = q.ny; if (off < 3) straight(p2); glP.value[i].set(p2.x * .5 + .5, p2.y * .5 + .5, 0, 0); glC.value[i].set(q.R, q.G, q.B, 0); }
    outU.glN.value = n; outU.glK.value.set(e * 10, 1.1 + .5 * (lens.cam ? 1 : 0), lens.of('even') * 10, lens.of('needles') * rich.needles);
  }

  // ---- things that move, hot air: from the world (around.js fills both lists, any time before the picture) ----
  const movers = [], hot = []; let movingNow = 0;
  const A = M4(), B = M4(), C = M4(), now4 = M4(), old4 = M4(), oldWorld = M4();
  function moving(dt, plain) { // each: { o: the thing, box: { c: [x, y, z], h: [x, y, z] } in its own metres, still: 1 for what carries you }. Where it was a picture ago is kept here
    outU.mvN.value = 0; movingNow = 0; const f = o.frame(); if (!movers.length || plain || lens.blur <= 0 || !(dt > 0) || lens.of('shutter') <= 0) { for (const q of movers) { (q.was ||= M4()).copy(q.o.matrixWorld); q.at = f; } return; } const u = view4.value, open = Math.min(1, lens.blur * lens.of('shutter') / Math.max(dt, .004)); let n = 0; now4.copy(camera.matrixWorldInverse); old4.copy(oldWorld).invert();
    for (const q of movers) { const now = q.o.matrixWorld, ok = q.at === f - 1; if (!q.was) q.was = M4(); if (n > 3 || !ok) { q.was.copy(now); q.at = f; continue; } B.copy(now).invert(); A.multiplyMatrices(q.was, B); q.was.copy(now); q.at = f; C.multiplyMatrices(old4, A).multiply(camera.matrixWorld); /* seen from the eye: here now, there a picture ago */
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9, vx = 0, vy = 0, k = 0, zn = 1e9; for (let i = 0; i < 9; i++) { v.set(q.box.c[0] + (i > 7 ? 0 : (i & 1 ? 1 : -1) * q.box.h[0]), q.box.c[1] + (i > 7 ? 0 : (i & 2 ? 1 : -1) * q.box.h[1]), q.box.c[2] + (i > 7 ? 0 : (i & 4 ? 1 : -1) * q.box.h[2])).applyMatrix4(now).applyMatrix4(now4); if (v.z > -.3) { k = -1; break; } const x = v.x / -v.z / u.x - u.z, y = v.y / -v.z / u.y - u.w; w.copy(v).applyMatrix4(C); if (w.z > -.1) { k = -1; break; } const dx = x - (w.x / -w.z / u.x - u.z), dy = y - (w.y / -w.z / u.y - u.w); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); zn = Math.min(zn, -v.z); if (i === 8) { vx = dx; vy = dy; } k = Math.max(k, Math.hypot(dx * camera.aspect, dy) * .5 * open * 1080); }
      if (q.still) { if (k < 0) k = 1; } else if (k < 1.6 || x1 < -1 || x0 > 1 || y1 < -1 || y0 > 1) continue;
      outU.mvA.value[n].copy(C); A.makeScale(1 / q.box.h[0], 1 / q.box.h[1], 1 / q.box.h[2]).multiply(B.premultiply(D.makeTranslation(-q.box.c[0], -q.box.c[1], -q.box.c[2]))).multiply(camera.matrixWorld); outU.mvB.value[n].copy(A); const ex = Math.abs(vx) * open * .5, ey = Math.abs(vy) * open * .5; if (q.still) outU.mvR.value[n].set(9, 9, -9, -9); else outU.mvR.value[n].set((x0 - ex) * .5 + .5, (y0 - ey) * .5 + .5, (x1 + ex) * .5 + .5, (y1 + ey) * .5 + .5); outU.mvV.value[n].set(vx * .5, vy * .5, zn, 0); n++; if (!q.still) movingNow++; }
    outU.mvN.value = n;
  }
  const D = M4();
  function heat() { // each: { x, y, z: foot; r: half width, h: height (metres); k: strength, 1 = a camp fire }
    outU.htN.value = 0; const k = lens.of('heat'); if (fast || !hot.length || k < .01) return; const u = view4.value; let n = 0; for (const q of hot) { if (n > 3) break; v.set(q.x, q.y, q.z).applyMatrix4(camera.matrixWorldInverse); const z = -v.z; if (z < .25 || z > 140) continue; const x = v.x / z / u.x - u.z, y = v.y / z / u.y - u.w, r = q.r / z / u.y * .5, h = q.h / z / u.y * .5; if (h < .012 || Math.abs(x) > 1.3 || y > 1.2 || y + h * 2 < -1) continue;
      outU.htA.value[n].set(x * .5 + .5, y * .5 + .5, r, h); outU.htB.value[n].set(clamp(.034 * q.k * k / z / u.y * .5, 0, .011), z - .15 + (q.behind || 0), clamp(1.6 / Math.sqrt(q.h), .8, 4), clamp(q.r / z / u.y * .5, .004, .4)); n++; } outU.htN.value = n;
  }

  // ---- what is out of focus ----
  let focT0 = false; function focus(dt, i) {
    const g = lens.of('soft'), z = view.ads > .01 ? 1 : 0, c = lens.close, sh = lens.shock * lens.of('body'), dim = view.dim || 0, a = soA.value, b = soB.value, filmic = lens.style === 'film' && !lens.cam && lens.near > .01; let on = false; b.set(0, 0, .25, 0);
    if (g < .02 && !(dim > .3) || view.thermal > .01 || view.night > .01 && !z) return false; const wall = rich.wall && !lens.cam && lens.near > .01 ? ss(1.7, .6, lens.look) : 0;
    if (z && g > .02) { const far = view.zoomMask > .01 ? 60 : 20 * view.ads / .75; a.set(-1, view.zoomMask > .01 ? 60 : 11 * view.ads / .75 * g, far * g, view.zoomMask > .01 ? 6 : 6.5 * view.ads / .75 * g); b.x = view.zoomMask > .01 ? 14 : 9; on = true; }                       // a glass, or a thing you hold up to look at it
    else if (c.k > .02 && g > .02) { a.set(1 / c.at, 2.0 * c.k * g, 2.0 * c.k * g, 5.5 * c.k * g); b.x = 6; on = true; }                                                                     // you read: the world behind goes soft
    else if (sh > .05) { a.set(1 / Math.max(lens.look, .5) + sh * 1.4, 2.4, 2.4, 6 * sh); b.x = 5; on = true; }                                                             // the pressure takes the eye's focus for a moment
    else if (dim > .3) { a.set(dim, 2.3 * (1 - view.zoomMask), 0, 7); b.x = 0; on = a.y > .1; }                                                                                           // BODY: poor eyes without glasses: near things stay sharp, a telescope is turned to your eye
    else if (filmic) { a.set(1 / Math.max(lens.look, .6), 1.5 * g, Math.max(1.5 * g, lens.near), 4.2); b.x = 7; on = true; }                                               // film: super 35, 18 mm, about T2, pulled to what you look at. (3.6 a dioptre made a toy of the farm: the grass at your feet was as soft as before a model railway)
    else if (wall > .03) { a.set(1 / Math.max(lens.look, .4), 2.1 * wall * g, lens.near, 4.5); b.x = 6; on = true; }                                                       // you stand before a wall, a door, a trunk: the eye goes to it, and what lies beyond goes soft (a pupil of 4 mm: 4 thousandths of a radian for a dioptre)
    if (!on) return false; if (lens.style === 'film' && !lens.cam) { b.y = 8; b.z = .45; b.w = .3; }
    if (a.x < 0) { focU.prev.value = focRT[1 - (i & 1)].texture; focU.k.value = first || !focT0 ? 1 : 1 - Math.exp(-dt * 9); focU.focus.value = view.focus; draw(mFoc, focRT[i & 1]); focT.value = focRT[i & 1].texture; focT0 = true; } else focT0 = false; return true;
  }

  // ---- mirrors (level 2 and Console): gfx.js calls this after the scene is drawn, before the smoothing ----
  const mirU = { cur: T(), depth, frame: N1(0) }, mMir = mat(K.MIRROR, mirU), mir2U = { halfT: T(), depth }, mMir2 = mat(K.MIRROR2, mir2U, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  function mirror(main) { const w = S.lWet?.value, on = !fast && level > 1 && !(lens.only && lens.only.mirror === 0) && !(view.thermal > .01 || view.night > .01) && (w && (w.x > .25 || w.w > .02) || lens.shiny > 0); st.mirror = on ? 1 : 0; if (!on) return; mirU.cur.value = main.texture; mirU.frame.value = o.frame() % 64; const h = halfRT(); draw(mMir, h); mir2U.halfT.value = h.texture; draw(mMir2, main); }

  // ---- one picture ----
  let glass = 0, wash = 0; const st = { local: 0, glow: 0, soft: 0, sources: 0, movers: 0, heat: 0, variant: '' };
  // x: { img, w, h: inner size, dt, frame, scale, cut, heatTex, eye: the guess of the quick mode }
  function run(x) {
    const { img, w: iw, h: ih, dt, frame } = x, cam = lens.cam ? 1 : 0, plain = view.thermal > .01 || view.zoomMask > .01 || view.night > .01, day = 1 - clamp(S.lEye.value.w * 1.6), avg = .02 + 1.2 * day;
    let s = img, sw = W, sh = H, focusOn = false; const li = lensIn(dt, plain, x.cut);
    if (!fast) {
      bloom.forEach((r, i) => { downU.src.value = s; downU.px.value.set(1 / sw, 1 / sh); downU.first.value = i ? 0 : 1; draw(mDown, r); s = r.texture; sw = r.width; sh = r.height; });
      const last = bloom.length - 1, lo = plain ? 0 : rich.local * lens.of('local') * day;
      if (lo > .01) { gridU.src.value = bloom[Math.min(3, last)].texture; draw(mWide, wideRT); gridU.src.value = bloom[Math.min(2, last)].texture; draw(mGrid, gridRT[1]); grid2U.src.value = gridRT[1].texture; grid2U.dir.value.set(1, 0); draw(mGrid2, gridRT[0]); grid2U.src.value = gridRT[0].texture; grid2U.dir.value.set(0, 1); draw(mGrid2, gridRT[1]); }
      outU.loc.value.set(LOCAL[0] * lo * (1 + .4 * clamp(((view.shut || 1) - 1) / 2.2)) /* in a closed room the eye goes on getting used to it */, LOCAL[1] * lo, LOCAL[2], cam || plain ? 0 : lens.of('hue') * (rich.hue > 1 || rich.hue && (S.lEye.value.w > .15 || hot.length) ? 1 : 0)) /* by day with nothing burning the eye cannot tell: 0.6 of 255 */; st.local = lo;
      expU.src.value = bloom[Math.min(5, last)].texture; expU.prev.value = expRT[1 - (frame & 1)].texture; expU.dt.value = x.cut || first || cam !== expU.cam.value ? -1 : Math.min(dt, .1); expU.cam.value = cam; expU.shut.value = view.shut || 1; expU.asp.value = W / H; sources(dt, avg); draw(mExp, expRT[frame & 1]);
      // the way up: every width of glare gets its share, and the shares always add up to one
      const C = o.light().weather || {}, mist = clamp((C.fog || 0) + (C.rain || 0) * .5), tears = cam || plain ? 0 : clamp(view.body?.cold || 0) * lens.of('body') * (.65 + .35 * Math.sin(S.time.value * .9)) /* cold wind: the eye waters, and what waters scatters */, n1 = lens.of('near') * (1 + 1.5 * tears), n2 = lens.of('wide') * (1 + 1.4 * mist) * (plain ? 0 : 1); let sum = 0, tot = 0; alphas.length = 0; for (let i = 0; i <= last; i++) { const q = Math.log2(2 ** (i + 1) / H * 1446); alphas.push(q < 6.6 ? n1 * .24 * .85 ** (q - 1) : 0); alphas[i] += n2 * ss(5.2, 6.8, q); tot += alphas[i]; } if (tot < 1e-6) { alphas.fill(.2); }
      sum = alphas[last]; for (let i = last; i > 0; i--) { const r = bloom[i]; upU.src.value = r.texture; upU.px.value.set(1 / r.width, 1 / r.height); upU.few.value = i < 3 && level < 3 ? 1 : 0; const a = sum / Math.max(sum + alphas[i - 1], 1e-6); mUp.blendAlpha = a; sum += alphas[i - 1]; draw(mUp, bloom[i - 1]); } st.glow = tot; outU.glow.value.x = tot; outU.bloomTex.value = bloom[0]?.texture;
      focusOn = focus(dt, frame); if (focusOn) { const q = halfRT(); if (!soft) soft = RT(W * rich.soft, H * rich.soft); softAU.src.value = img; softAU.px.value.set(1 / q.width, 1 / q.height); draw(mSoftA, q); softBU.src.value = q.texture; softBU.asp.value = W / H; draw(mSoftB, soft); outU.softTex.value = soft.texture; }
      moving(dt, plain || view.ads > .01); heat();
    }
    outU.expTex.value = expRT[frame & 1].texture; st.soft = focusOn ? 1 : 0; st.sources = outU.glN.value; st.movers = movingNow; st.heat = outU.htN.value;
    const g = outU.glow.value, bk = Math.min(1.5, lens.parts.body * Math.min(1, lens.k * 1.7)); g.z = focusOn ? 1 : 0; g.w = plain ? 0 : lens.of('grain') * (lens.style === 'film' && !cam ? 1 + .9 * S.lEye.value.w : S.lEye.value.w) /* an eye has no grain, but in the dark it sees its own noise */; g.y = plain ? 0 : lens.of('red');
    // the colours of the hour, and the print
    const m = mood(o.light(), S), q = plain ? 0 : lens.of('mood'), pr = S.lPrint.value; outU.moodA.value.set(...m.shade.map(v => 1 + (v - 1) * q)); outU.moodB.value.set(...m.light.map(v => 1 + (v - 1) * q)); { const c = 1 + (m.contrast - 1) * q; outU.print_.value.set(pr.x * c, pr.y * m.pivot ** (pr.x * (1 - c)), pr.z * (1 + (m.colour - 1) * q), pr.w + lens.of('falloff')); } st.ev = m.ev * q;
    outU.src.value = img; outU.heatTex.value = x.heatTex; outU.size.value.set(W, H); outU.ads.value = view.ads; outU.thermal.value = view.thermal; outU.night.value = view.night || 0; { const b = view.body || {}; outU.body.value.set((b.pale || 0) * bk, (b.faint || 0) * Math.max(.6, bk) /* that you are about to fall is never hidden */, (b.daze || 0) * bk, (b.pain || 0) * bk); outU.body2.value.set((b.cold || 0) * bk, b.pulse || 0); } outU.hurt.value = view.hurt * bk; outU.wet.value = view.wet; outU.zoomMask.value = view.zoomMask; outU.time.value = S.time.value % 100; if (fast) shutS += ((view.shut || 1) - shutS) * Math.min(1, dt * 2); outU.exposure.value = view.exposure * 2 ** st.ev * (fast ? x.eye * shutS : 1); outU.aspect.value = W / H; outU.sharp.value = fast ? .15 : .40 + .5 * (1 - x.scale);
    // glass of the body camera: rain sits and runs, mud dries and falls off, dust lies until it is wiped
    { const k = cam && !plain ? lens.of('glass') : 0; glass += ((k ? lens.rain : 0) - glass) * Math.min(1, dt * (lens.rain > glass ? .5 : .12)); if (!k) glass = 0; wash += dt * (.05 + .14 * lens.rain); outU.drops.value.set(glass > .01 ? glass : !cam && !plain && view.wet > .01 ? Math.min(1, view.wet) * .55 * Math.min(1, lens.parts.glass) : 0, wash % 1000, k * lens.dirt, 0); const M = lens.mud; for (let i = 0; i < 5; i++) { const d = M[i]; if (d) d.k -= dt / 26 * (1 + 4 * lens.rain); outU.mud.value[i].set(d ? d.x : 0, d ? d.y : 0, d ? d.r : 1, k && d ? clamp(d.k * 3) : 0); } if (M.length && M[0].k <= 0) M.shift(); }
    outU.roll.value.set(roll.x, roll.y, plain ? 0 : lens.spent * Math.min(1.4, lens.of('body')), plain ? 0 : lens.shock * Math.min(1.4, lens.of('body')));
    const b = outU.body.value, e = .003, odd = view.ads > e || view.thermal > e || view.night > e || view.hurt > e || view.wet > e || view.zoomMask > e || b.x > e || b.y > e || b.z > e || b.w > e || outU.body2.value.x > .01 || outU.roll.value.z > .01;
    const f = odd ? cam && !(view.thermal > e || view.night > e || view.ads > e) ? mCam : mOut : cam ? mCam : li || movingNow ? mTurn : mPlain; st.variant = f === mOut ? 'full' : f === mCam ? 'cam' : f === mTurn ? 'turn' : 'plain'; draw(f, null); oldPos.copy(camera.position); oldWorld.copy(camera.matrixWorld); first = false;
  }
  // EYES: the numbers of the lens for this frame; says whether the picture turns so fast that it streaks
  function lensIn(dt, plain, cut) {
    const l = lens; outU.eyeA.value.set(plain ? 0 : l.bend, l.soft + (plain ? 0 : l.of('corner') + (l.cam ? 0 : clamp(view.body?.cold || 0) * .4 * l.of('body'))), plain || view.ads > .01 ? 0 : l.near, 1 / Math.max(l.look, .3)); outU.eyeD.value.set(l.noise, (o.frame() >> 1) * .137 % 1, l.fringe, l.dirt);
    outU.turn.value.copy(oldM).transpose(); const e = outU.turn.value.elements; v.subVectors(camera.position, oldPos); const far = v.length() / Math.max(dt, 1e-3); if (far > 90) v.set(0, 0, 0); outU.way.value.set(e[0] * v.x + e[3] * v.y + e[6] * v.z, e[1] * v.x + e[4] * v.y + e[7] * v.z, e[2] * v.x + e[5] * v.y + e[8] * v.z, 0); outU.turn.value.multiply(viewM.value);
    const m = outU.turn.value.elements, w0 = Math.acos(clamp((m[0] + m[4] + m[8] - 1) / 2, -1, 1)) / Math.max(dt, 1e-3), bad = plain || !(dt > 0) || cut || first || w0 > 40, k = bad ? 0 : Math.max(l.cam ? Math.min(1, w0 / .5) : clamp((w0 - 1.05) / 1.05, 0, 1), far > 90 ? 0 : ss(6.5, 13, far) * .8), open = l.blur * l.of('shutter') * k / Math.max(dt, .004), T0 = Math.max(dt, .004);
    // a small camera reads its picture line by line: how far it has turned between the first and the last
    { const t = bad ? 0 : l.of('lines') * Math.min(1, 20 / Math.max(w0, 1e-3)), u = view4.value; const x = m[6] / m[8] / T0 * t / u.x, y = m[7] / m[8] / T0 * t / u.y; roll.x += (clamp(x * .5, -.06, .06) * 1 - roll.x) * Math.min(1, dt * 30 || 1); roll.y += (clamp(y * .5, -.05, .05) - roll.y) * Math.min(1, dt * 30 || 1); if (!t) roll.x = roll.y = 0; }
    outU.way.value.w = Math.min(1, l.blur * l.of('shutter') / T0); outU.eyeB.value.set(l.lids, Math.min(open, 1), l.white, l.dark); oldM.copy(viewM.value); return open > .002;
  }
  // everything is built while the game loads: all four films, the half-size picture
  function warm(render) { const c = lens.cam, a = view.ads; lens.cam = 1; render(); lens.cam = c; view.ads = .5; render(); view.ads = a; if (fast) return; draw(mTurn, null); for (const m of [mGrid, mGrid2, mWide]) draw(m, gridRT[0]); if (level > 1) { draw(mMir, halfRT()); draw(mMir2, soft || gridRT[0]); } }
  const mb = () => { let n = 0; for (const r of [...bloom, soft, ...gridRT, wideRT]) if (r) n += r.width * r.height * (r.texture.type === THREE.UnsignedInt101111Type ? 4 : r.texture.format === THREE.RGFormat ? 4 : 8); return n / 1048576; };
  return { lens, bent, straight, outer, run, mirror, warm, st, mb, movers, hot, outU, exp: () => expRT[o.frame() & 1], get bloom() { return bloom; } };
}
// Grain has a size: a fine blur minus a wide one (as silver does it), made once. 256 x 256 points of one byte.
function makeGrain(n = 256) {
  let s = 77123; const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296, a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(6.2831853 * rnd());
  const blur = (q, g) => { const r = Math.ceil(g * 2.6), k = [], o = new Float32Array(n * n), p = new Float32Array(n * n); let t = 0; for (let i = -r; i <= r; i++) { k.push(Math.exp(-i * i / (2 * g * g))); t += k[k.length - 1]; } for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let v = 0; for (let i = -r; i <= r; i++) v += q[y * n + ((x + i + n) & (n - 1))] * k[i + r]; p[y * n + x] = v / t; } for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let v = 0; for (let i = -r; i <= r; i++) v += p[((y + i + n) & (n - 1)) * n + x] * k[i + r]; o[y * n + x] = v / t; } return o; };
  const f = blur(a, .55), w = blur(a, 4.6), d = new Uint8Array(n * n); let m = 0, q = 0; for (let i = 0; i < a.length; i++) { f[i] -= w[i]; m += f[i]; q += f[i] * f[i]; } m /= a.length; const sd = Math.sqrt(q / a.length - m * m); for (let i = 0; i < a.length; i++) d[i] = clamp(Math.round(127.5 + (f[i] - m) / sd * 32), 0, 255);          // one deviation = 32 steps; the shader takes it back
  const t = new THREE.DataTexture(d, n, n, THREE.RedFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
