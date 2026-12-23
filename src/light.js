// Light and weather. One clock hour and one weather give: where sun and moon stand and how strong they are, the sky (air, clouds, stars),
// the light that comes from all sides in the open and in the wood, haze, mist, wetness, frost, the eye and the print.
// Everything is handed to the shaders as shared uniforms (gfx.globals + gfx.shared), so every material in the game gets the same light.
import * as THREE from 'three';
import * as G from './gfx.glsl.js'; import { textures } from './tex.js';
import { sunAt, moonAt, starTurn, beam, skyIn, skyLevel, PLACE } from './light-sky.js';
import { createStars } from './light-stars.js';
import { createBreath } from './light-breath.js';
import { createRain } from './light-rain.js';

const RAD = Math.PI / 180, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, sm = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); }, mix = (a, b, t) => a + (b - a) * t, lum = c => c[0] * .2126 + c[1] * .7152 + c[2] * .0722;
const at = p => new URL('../assets/' + p, import.meta.url).href, GW = 48, GH = 32, SUN = 19.1;                          // SUN: strength outside the air; at 12.9 degrees this gives (14.8, 10.6, 6.2)
const V3 = THREE.Vector3;

// Uniforms every built-in material reads. gfx.js puts them into gfx.globals.
export function lightUniforms() {
  const one = new THREE.DataTexture(new Uint16Array([0, 0, 0, 0x3c00]), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType); one.needsUpdate = true; const v4 = (...a) => ({ value: new THREE.Vector4(...a) });
  return { lField: { value: one }, lAmb: { value: Array.from({ length: 12 }, () => new V3(.6, .7, .9)) }, lWet: v4(0, 0, 0, 0), lAo: { value: one }, lAoVP: { value: new THREE.Matrix4() }, lAoCam: v4(0, 0, 0, 0), lAir: v4(4e-5, 7e-4, 0, 300), lFog: v4(0, 300, 0, 0), uFloor: { value: one }, uLand: { value: one }, uHave: { value: new THREE.Vector2() }, uTime: { value: 0 } };
}

export function createLight(o) {
  const { renderer, scene, camera, tri, sunDir, sunCol, noise } = o, U = o.uniforms, REV = renderer.capabilities.reversedDepthBuffer, HF = THREE.HalfFloatType;
  const v4 = (...a) => ({ value: new THREE.Vector4(...a) }), v3 = (...a) => ({ value: new V3(...a) }), half = THREE.DataUtils.toHalfFloat;
  const black = new THREE.DataTexture(new Uint8Array([0, 128, 0, 255]), 1, 1); black.needsUpdate = true;
  const skyData = new Uint16Array(GW * GH * 4), skyTex = new THREE.DataTexture(skyData, GW, GH, THREE.RGBAFormat, HF); skyTex.minFilter = skyTex.magFilter = THREE.LinearFilter;
  const hz = new Uint16Array(64 * 4), horizon = new THREE.DataTexture(hz, 64, 1, THREE.RGBAFormat, HF); horizon.wrapS = THREE.RepeatWrapping; horizon.minFilter = horizon.magFilter = THREE.LinearFilter;
  // S: for full-screen passes, sky, smoke shaders. skyTex.. as in gfx.glsl.js
  const S = Object.assign({}, U, { sunDir: { value: sunDir }, sunCol: { value: sunCol }, horizonTex: { value: horizon }, noiseTex: { value: noise }, time: { value: 0 }, skyTex: { value: skyTex }, cloudTex: { value: black }, lSunUp: v3(0, 1, 0), lMoon: v3(0, -1, 0), lCloudSun: v3(), lCloudSky: v3(1, 1, 1), lCloud: v4(0, 0, 0, 0), lHigh: v4(0, 0, 0, 0), lSky: v4(0, 0, 1, 0),
    lFogC: v3(1, 1, 1), lAmbG: v3(.2, .15, .1), lEye: v4(.5, .7, 3, 0), lPrint: v4(1.12, 1.04, 1.1, .3), lLift: v3(1, 1, 1), lGain: v3(1, 1, 1), lGal: v3(0, 1, 0),
    lLampP: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) }, lLampC: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) }, lLampD: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) }, lLampN: { value: 0 } });
  const L = { mist: 1 /* the ground mist of Console: 0 takes it away */, shared: S, uniforms: U, hour: 16.33, day: 0, key: 1, shadows: 2, sun: {}, moon: {}, weather: { cloud: .22, rain: 0, fog: 0, wind: .4, wet: .1, frost: 0, snow: 0, snowcover: 0 }, onSun: null, onEnv: null, night: 0 };
  const W = L.weather, to = { ...W }, from = { ...W }; let blend = 1, over = 0, dirty = 3, ctx = null, envAge = 1e9, envWant = true, sunWas = new V3(), keyWas = '', turn = 0, soak = W.wet, told = false;                      // told: whoever makes the weather also says how wet things are

  // ---- the sky you see ----
  const mesh = (vs, fs, uniforms, extra) => { const m = new THREE.Mesh(tri, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vs, fragmentShader: G.HEAD + fs, uniforms, depthWrite: false, fog: false, toneMapped: false, ...extra })); m.frustumCulled = false; return m; };
  const dome = mesh(G.SKY_V.replace('ZFAR', REV ? '0.' : 'gl_Position.w'), G.SKY_F, { ...S, disc: { value: 1 } }); dome.renderOrder = 1e6; dome.name = 'sky'; scene.add(dome);
  const stars = createStars(S, REV); scene.add(stars.points); const breath = createBreath(S, scene, camera), rain = createRain(S, scene, camera, o.fast), vd = new V3();
  new THREE.TextureLoader().load(at('sky/evening.jpg'), t => { t.flipY = false; /* FILM: the shader and cloudAt count from the top */ t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true; S.cloudTex.value = t; clouds(t.image); /* SPEED: packed, 34 MB -> 8 (44 dB) */ t.userData.size = 4096; textures()?.pack?.(t, 'mask'); envWant = true; dirty |= 2; ready(L); }, undefined, () => ready(L));
  let ready; L.ready = new Promise(r => { ready = r; });
  let cloudMap = null; const CW = 256, CH = 64; const clouds = im => { const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(CW, CH * 2) : Object.assign(document.createElement('canvas'), { width: CW, height: CH * 2 }), g = c.getContext('2d'); g.drawImage(im, 0, 0, CW, CH * 2); cloudMap = g.getImageData(0, 0, CW, CH * 2).data; };
  // The photographs' sun stands where ours does; the wind carries the clouds to and fro across it, eighteen degrees each way in a quarter of an hour or more. L.drift: where that swing begins
  L.drift = 0; const turnNow = () => .5 - L.sun.az / 360 + .05 * Math.sin(L.drift + turn);
  const heap = (a, k) => k < .004 ? 0 : sm(.86 - .86 * k, 1.20 - .86 * k, a), high = (a, k) => k < .004 ? 0 : sm(.5 - .5 * k, 1.05 - .5 * k, a);
  const deckAt = (a, z) => sm(1.02 - 1.70 * z, 1.70 - 1.70 * z, a);                                    // the same as deck() in gfx.glsl.js
  const cloudAt = (x, y, z) => { const c = S.lCloud.value; if (!cloudMap) return 0; const u = ((Math.atan2(x, -z) / 6.2831853 + c.w) % 1 + 1) % 1, v = 1 - Math.asin(clamp(y)) / (Math.PI / 2), k = ((clamp(v * CH | 0, 0, CH - 1)) * CW + (u * CW | 0)) * 4; return Math.max(heap(cloudMap[k] / 255, c.x), high(cloudMap[k + 2] / 255, c.y) * .72, cloudMap[k + CW * CH * 4 + 2] / 255 * S.lHigh.value.x * .30, deckAt(cloudMap[k + CW * CH * 4 + 1] / 255, c.z)); };

  // ---- the sky in numbers -> sky table, horizon colours, light from six sides ----
  // The table is worked out a little at a time while the clock runs (a generator), at once after a jump in time.
  let grid = new Float32Array(GW * GH * 3), grid2 = new Float32Array(GW * GH * 3), refAz = 0, job = null, tabled = { el: 1e9, az: 0, m: 0 }; const c3 = [0, 0, 0], T3 = [0, 0, 0];
  function* skyTable(s, m) {
    const sy = Math.max(Math.sin(s.el * RAD), -.35), cy = Math.sqrt(1 - sy * sy), lvl = skyLevel(s.el), nite = sm(-6, -13, s.el), pale = mix(.22, .13, sm(4, -3, s.el)), dusk = sm(1, -5, s.el), tint = [mix(1.10, .56, dusk), mix(1, 1.20, dusk), mix(.90, 1.04, dusk)], g2 = grid2;
    const E = [0, 0, 0]; for (let i = 0; i < 6; i++) { for (let j = 0; j < 8; j++) { const y = (i + .5) / 6, a = (j + .5) / 8 * Math.PI, h = Math.sqrt(1 - y * y); skyIn(y, y * sy + h * cy * Math.cos(a), sy, c3, 10); for (let k = 0; k < 3; k++) E[k] += c3[k] * y * 2 / 48; } yield; }
    const K = lvl * .74 / Math.max(lum(E), 1e-9) * (1 - nite), knee = 4.6 * Math.pow(lvl, .72), mo = sm(-1, 12, m.el) * m.lit * nite;
    for (let j = 0; j < GH; j++) { const v = j / (GH - 1), e = v * v * Math.PI / 2, y = Math.sin(e), h = Math.cos(e); for (let i = 0; i < GW; i++) { const da = i / (GW - 1) * Math.PI, c = y * sy + h * cy * Math.cos(da), q = (j * GW + i) * 3;
      if (K > 1e-9) skyIn(y, c, sy, c3, 14); else c3[0] = c3[1] = c3[2] = 0; const l0 = Math.max(lum(c3) * K, 1e-6), n = 1 / (1 + l0 / knee), g = 1 + .7 * Math.exp(-y * 7);                 // the physical horizon is ten times the zenith; paper cannot hold that
      for (let k = 0; k < 3; k++) g2[q + k] = mix(c3[k] * K * tint[k], l0, pale) * n + nite * (.0125 * g * [.50, .74, 1.30][k] + mo * .015 * g * [.62, .82, 1.15][k]) + .0004; } yield; }
    grid2 = grid; grid = g2; refAz = s.az * RAD; for (let i = 0; i < GW * GH; i++) { for (let k = 0; k < 3; k++) skyData[i * 4 + k] = half(grid[i * 3 + k]); skyData[i * 4 + 3] = 0x3c00; } skyTex.needsUpdate = true; S.lSky.value.x = refAz;
  }
  const finish = n => { while (job && n-- > 0) if (job.next().done) { job = null; ambient(); dirty |= 2; } };
  // horizon colours for haze: averaged over 60 degrees, low in the sky; under a closed sky all the same
  function horizonRow(grey, oc) {
    const low = mix(1, .26, sm(5, -2, L.sun.el));                                    // once the sun is down the air near the ground lies in the shadow of the earth: hills stand dark against the glow
    for (let i = 0; i < 64; i++) { const az = (i + .5) / 64 * 6.2831853; T3[0] = T3[1] = T3[2] = 0; let w = 0; for (let a = -3; a <= 3; a++) { const d = Math.abs(((az + a * .17 - refAz) % 6.2831853 + 9.42477796) % 6.2831853 - Math.PI), f = d / Math.PI * (GW - 1), i0 = Math.min(f | 0, GW - 2), t = f - i0, ww = 1 - Math.abs(a) * .2; for (const [j, wj] of [[3, .4], [6, .6]]) for (let k = 0; k < 3; k++) T3[k] += (grid[(j * GW + i0) * 3 + k] * (1 - t) + grid[(j * GW + i0 + 1) * 3 + k] * t) * ww * wj; w += ww; }
      for (let k = 0; k < 3; k++) hz[i * 4 + k] = half(mix(T3[k] / w * [.97, 1, 1.03][k] * low, grey[k] * .8, oc)); hz[i * 4 + 3] = 0x3c00; } horizon.needsUpdate = true;
  }
  const skyGrey = () => { const l = skyLevel(L.sun.el) * mix(.62, .86, W.cloud), n = sm(-4, -12, L.sun.el), r = W.rain * .12; return [l * mix(.985, .72, n) * (1 - r), l * mix(1, .86, n) * (1 - r), l * mix(1.05, 1.24, n) * (1 - r)]; };
  const dirs = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], open = dirs.map(() => [0, 0, 0]), up = [0, 0, 0], leafSun = [.083, .086, .096], needleSun = [.044, .048, .052];
  function ambient() {
    const c = S.lCloud.value, oc = c.z, grey = skyGrey(), sun = [sunCol.r / Math.PI, sunCol.g / Math.PI, sunCol.b / Math.PI].map(v => v * L.pass), sinE = Math.max(sunDir.y, 0); for (const e of open) e[0] = e[1] = e[2] = 0; horizonRow(grey, oc);
    const cs = S.lCloudSun.value, ck = S.lCloudSky.value, cover = clamp(c.x * .20 + c.y * .34) * (1 - oc);
    for (let j = 0; j < 8; j++) { const y0 = j / 8, y1 = (j + 1) / 8, y = (y0 + y1) / 2, h = Math.sqrt(1 - y * y), v = Math.sqrt(Math.asin(y) / (Math.PI / 2)) * (GH - 1), jj = Math.min(Math.round(v), GH - 1); for (let i = 0; i < 16; i++) { const a = (i + .5) / 16 * 6.2831853, x = Math.sin(a) * h, z = -Math.cos(a) * h, d = Math.abs(((a - refAz) % 6.2831853 + 9.42477796) % 6.2831853 - Math.PI), q = (jj * GW + Math.round(d / Math.PI * (GW - 1))) * 3, dw = 6.2831853 / 128 / Math.PI, near = Math.max(x * sunDir.x + y * sunDir.y + z * sunDir.z, 0);
      for (let k = 0; k < 3; k++) { const r = mix(mix(grid[q + k], ck.getComponent(k) * .85 + cs.getComponent(k) * (.35 + .3 * near), cover), grey[k] * (.9 + .25 * y), oc); if (x > 0) open[0][k] += r * x * dw; else open[1][k] -= r * x * dw; open[2][k] += r * y * dw; if (z > 0) open[4][k] += r * z * dw; else open[5][k] -= r * z * dw; } } }
    const want = skyLevel(L.sun.el) * mix(mix(.92, 1.06, clamp(cover * 2)), .84 * (1 - .15 * W.rain), oc) + sm(-6, -12, L.sun.el) * L.moonK * .030, s = want / Math.max(lum(open[2]), 1e-6), alb = [.17, .135, .085]; const warm = [1.10, 1, .90].map(v => mix(v, 1, Math.max(oc, sm(9, -1, L.sun.el)))); for (let k = 0; k < 3; k++) up[k] = open[2][k] *= s * warm[k];
    const gr = [0, 1, 2].map(k => alb[k] * mix(.62, 1, oc) * mix(1, 1.5, S.lWet.value.z * .5) * (up[k] + sun[k] * sinE)), hazeUp = .12;
    // woods and hills hide the bright edge of the sky, least toward the sun
    for (const e of [0, 1, 4, 5]) { const toSun = (dirs[e][0] * sunDir.x + dirs[e][2] * sunDir.z) / (Math.hypot(sunDir.x, sunDir.z) || 1), stand = mix(mix(.62, 1.12, sm(-.6, .9, toSun)), 1, oc); for (let k = 0; k < 3; k++) open[e][k] = open[e][k] * s * stand * warm[k] + gr[k] * .5 + up[k] * hazeUp * .3; } for (let k = 0; k < 3; k++) open[3][k] = gr[k];
    // the wood: sky above, then what crowns and trunks send back; toward the sun they shine, away from it they are dim
    const dark = sm(-4, -11, L.sun.el), con = L.conifer, A = U.lAmb.value, hx = Math.hypot(sunDir.x, sunDir.z) || 1; for (let i = 0; i < 6; i++) { const d = dirs[i], f = i === 2 || i === 3 ? 0 : Math.max((d[0] * sunDir.x + d[2] * sunDir.z) / hx, 0) ** 1.2; for (let k = 0; k < 3; k++) {
      let l, n; if (i === 2) { l = up[k] * [.97, .99, .92][k] + sun[k] * .012; n = up[k] * [.88, 1, 1.02][k]; } else if (i === 3) { const u = up[k] + sun[k] * .10; l = u * [.150, .096, .040][k]; n = u * [.075, .058, .036][k]; }
      else { l = up[k] * [.40, .355, .285][k] + sun[k] * leafSun[k] * f; n = up[k] * [.225, .245, .265][k] + sun[k] * needleSun[k] * f; } A[i].setComponent(k, open[i][k] * (i === 2 ? 1 : mix(1, 1.4, dark))); A[i + 6].setComponent(k, mix(l, n, con) * mix(1, i === 2 ? 1.3 : 2.6, dark)); } }
    S.lAmbG.value.set(...open[3]).multiplyScalar(1.6); const fk = mix(.62, .82, oc); const fl = lum(up), fd = .55 * sm(16, 2, L.sun.el) * (1 - oc); S.lFogC.value.set(...[0, 1, 2].map(k => mix(up[k], fl, fd) * fk * [.97, 1, 1.02][k])); /* mist takes light from the whole sky: paler than the red edge at dawn */ scene.fog?.color.setRGB(...[0, 1, 2].map(k => mix(up[k] * .85, grey[k] * .8, oc)));
  }

  // FILM: eyes and cameras take part of the colour out of the light they stand in: a white wall in the evening sun is pale gold, not orange. Six tenths by day, less in the dusk (the blue hour stays blue), nothing at night.
  function whiteBalance(n, du) { const k = Math.max(sunDir.y, .30) / Math.PI * L.pass, w = [up[0] + sunCol.r * k, up[1] + sunCol.g * k, up[2] + sunCol.b * k], l = lum(w), p = .6 * (1 - n) * (1 - .55 * du); L.white = w.map(v => Math.pow(l / Math.max(v, 1e-6), p)); const g = 1 / lum(L.white); for (const v of [S.lLift.value, S.lGain.value]) v.set(v.x * L.white[0] * g, v.y * L.white[1] * g, v.z * L.white[2] * g); }
  // ---- hour and weather -> everything ----
  L.pass = 1; L.moonK = 0; L.conifer = .3; let coniferWant = .3;
  function compute() {
    sunAt(L.hour, L.day, L.sun); moonAt(L.hour, L.day, L.moon); const s = L.sun, m = L.moon, c = W.cloud, C = S.lCloud.value; L.night = sm(-3, -11, s.el); S.lSunUp.value.set(s.x, s.y, s.z); S.lMoon.value.set(m.x, m.y, m.z);
    C.x = sm(.02, .27, c); C.y = sm(.27, .60, c); C.z = sm(.42, .96, c); S.lHigh.value.x = sm(0, .10, c);
    // the key light: the sun until it is under the hills, then nothing, then the moon if there is one
    const shut = L.shut = sm(.55, 1, C.z), day = sm(-1.4, .9, s.el), b = beam(Math.max(s.el, -1), T3), ov = 1 - .985 * shut, vis = L.moonK = sm(-.5, 9, m.el) * m.lit * sm(-4.5, -9, s.el), mk = .40 * vis, isSun = s.el > -2.4;
    if (isSun) { sunDir.set(s.x, Math.max(s.y, .012), s.z).normalize(); sunCol.setRGB(b[0] * SUN * day * ov, b[1] * SUN * day * ov, b[2] * SUN * day * ov); } else { sunDir.set(m.x, Math.max(m.y, .05), m.z).normalize(); sunCol.setRGB(.70 * mk * ov, .86 * mk * ov, 1.12 * mk * ov); }
    L.isSun = isSun; L.key = sunCol.g; L.shadows = L.key < .004 ? 0 : 2; S.lSky.value.set(refAz, sm(-1, 1, m.el) * mix(.16, .62, L.night) * (1 - .97 * shut), isSun ? 1 - shut : 0, 0);
    const glow = .20 * (1 + 1.6 * sm(7, 0, s.el)), cs = isSun ? beam(s.el + 1.8, c3).map((v, k) => v * SUN * (.93 * sm(-3.2, -.6, s.el) + .07 * sm(-6.2, -2.4, s.el)) * glow * [.9, 1, 1.15][k]) : [.70, .86, 1.12].map(v => v * mk * .16); S.lCloudSun.value.set(...cs.map(v => v * (1 - shut)));       // clouds stand higher: they keep the sun a little longer
    const k = skyLevel(s.el), n = L.night, dn = Math.max(n, sm(0, -4.5, s.el)); S.lCloudSky.value.set(k * mix(.80, .60, dn), k * mix(.90, .82, dn), k * mix(1.06, 1.22, dn)).multiplyScalar(mix(.80, .17 + .15 * vis, n));
    if (C.z > 0) S.lCloudSky.value.lerp(new V3(...skyGrey()), sm(.3, 1, C.z));
    { const d = Math.abs(s.el - tabled.el); if (d > .05 || Math.abs(m.el - tabled.m) > .6) { tabled = { el: s.el, m: m.el }; job = skyTable({ ...s }, { ...m }); if (d > 2) finish(1e9); } }
    // air
    const hollow = Math.max(sm(-2, -14, s.el) * sm(24, 26, L.hour + (L.hour < 12 ? 24 : 0)) * .0, 0), dawn = sm(3.2, 5.8, L.hour) * sm(10.2, 7.6, L.hour), eve = L.hour > 12 ? sm(18.2, 23, L.hour) : sm(5, 0, L.hour) * .9 + .1 * 0, still = 1 - sm(.45, .9, W.wind), lie = Math.max(dawn * 1.0, eve * .42) * still * (1 - .6 * C.z);                 // mist lies on the low ground in still clear nights and at dawn
    U.lAir.value.set(mix(4e-5, 1.5e-4, C.z) * (1 + W.rain * 6), mix(7e-4, 2.2e-3, Math.max(lie, W.fog, W.rain * .7)), Math.max(1.5e-2 * W.fog, 6.5e-3 * lie), mix(296, 322, Math.max(W.fog, lie * .7)));
    const f = W.fog; U.lFog.value.set(2.4e-3 * f * f + 1.1e-3 * W.rain, mix(260, 900, sm(.4, 1, f)), .030 * L.mist * Math.max(dawn, .34 * sm(15.6, 18.0, L.hour), L.hour < 3.2 ? .34 : 0, .5 * W.rain) * still * (1 - .5 * C.z) + .02 * f, 0);      // z: ground mist, a number first: 60 m of it at eye height take 2 % of the light at half past four, 9 % at six, 25 % at dawn
    { const T = L.temp ?? 9 - 8 * sm(8, -12, s.el) - 3 * W.frost + 3 * W.cloud * sm(0, -12, s.el); L.cold = sm(9.5, 2.5, T); }                                                       // breath shows from about 8 degrees down
    // wet, frost
    const lies = clamp(W.snowcover || 0); U.lWet.value.set(clamp(soak) * (1 - lies * .7), W.rain, lies > .02 ? 1 + lies : clamp(W.frost) * (1 - sm(.1, .4, soak)), clamp(sm(.35, 1, soak)) * (1 - lies));          /* WORLD: z: 0..1 frost, 1..2 snow that lies */
    // the eye: a lower key as the light goes, so that dusk looks like dusk; the print: softer under cloud, little colour at night
    const du = sm(3, -5, s.el), key = mix(mix(mix(.56, .51, C.z), .36, du), .12 + .02 * L.moonK, n), cap = mix(mix(mix(3.6, 3.0, C.z), 3.4, du), 4.6, n); S.lEye.value.set(key, .7, cap, n);
    S.lPrint.value.set(mix(mix(1.62, 1.54, C.z), 1.28, n), mix(1.15, 1.10, n), mix(mix(.99, .95, C.z), .60, n), .30); S.lLift.value.set(mix(.995, .97, Math.max(n, du * .5)), 1, mix(1.01, 1.05, Math.max(n, du * .5))); S.lGain.value.set(mix(1.02, 1, C.z), 1, mix(.98, 1, C.z));
    ambient(); whiteBalance(n, du); L.bright = lum(up) + lum([sunCol.r, sunCol.g, sunCol.b]) * Math.max(sunDir.y, 0) / Math.PI * L.pass; L.dusk = L.bright < (L.dusk ? .75 : .62);      // FILM: dusk: the eye on the yard lamps: on a little before the sun is down, off again when it is up
    const moved = sunWas.dot(sunDir) < Math.cos(.2 * RAD) || keyWas !== isSun + ':' + L.shadows; if (moved) { const big = keyWas !== isSun + ':' + L.shadows; sunWas.copy(sunDir); keyWas = isSun + ':' + L.shadows; farSunDirty = true; L.onSun?.(big); }
    dirty |= 2;
    // JOINS: the clock moves the sun every 3.6 s; what shiny things mirror is made anew only when that would be seen: a degree of sun, or other weather, and not twice in 15 s (unless somebody is in a hurry)
    const sig = [sunDir.x * 57.3, sunDir.y * 57.3, sunDir.z * 57.3, C.x * 25, C.y * 25, C.z * 25, W.fog * 20, W.rain * 20, (L.moonK || 0) * 10, Math.log2(Math.max(k, 1e-6)) * 4]; if (!envSig || L.hurry || sig.some((v, i) => Math.abs(v - envSig[i]) > 1)) { const far = !envSig || sig.some((v, i) => Math.abs(v - envSig[i]) > 6); envSig = sig; envWant = true; if (far) envSoon = true; }
  }
  let envSig = null, envSoon = true;

  // ---- lField: crowns, ground, clouds, far sun, in one texture ----
  const fs = new THREE.Scene(), fsCam = new THREE.OrthographicCamera(), quad = new THREE.Mesh(tri, null); quad.frustumCulled = false; fs.add(quad); fs.matrixWorldAutoUpdate = false;
  const full = (f, u) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: G.FULL, fragmentShader: G.HEAD + f, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false, fog: false });
  const draw = (m, rt) => { quad.material = m; const a = renderer.shadowMap.autoUpdate, n = renderer.shadowMap.needsUpdate, was = renderer.getRenderTarget(), ac = renderer.autoClear; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = false; renderer.autoClear = false; renderer.setRenderTarget(rt); renderer.render(fs, fsCam); renderer.setRenderTarget(was); renderer.autoClear = ac; renderer.shadowMap.autoUpdate = a; renderer.shadowMap.needsUpdate = n; };
  const RT = (w, h, t) => new THREE.WebGLRenderTarget(w, h, { type: t, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }), fieldRT = RT(1024, 512, HF), farRT = RT(512, 512, THREE.UnsignedByteType);
  const bare = new THREE.DataTexture(new Uint8Array(4), 1, 1); bare.needsUpdate = true; const flat = new THREE.DataTexture(new Float32Array([300]), 1, 1, THREE.RedFormat, THREE.FloatType); flat.needsUpdate = true;
  const fu = { ...S, canopyT: { value: bare }, heightT: { value: flat }, farT: { value: flat }, farSunT: { value: farRT.texture }, farN: { value: 2 }, farY: { value: 0 } }, mField = full(G.FIELD_F, fu), mFar = full(G.FARSUN_F, { farT: fu.farT, farS: { value: bare }, farN: fu.farN, sunDir: S.sunDir });
  let farSunDirty = true, cSeen = null, cVer = -1, tSeen = null, tVer = -1, cloudT = 0, canopyRG = null;
  function ground() {                                                                                             // look whether the forest or the terrain have something new
    const T = ctx?.terrain, F = ctx?.forest; if (T?.heightTex && T.uniforms?.uFarH?.value && (tSeen !== T.heightTex || tVer !== T.heightTex.version)) { tSeen = T.heightTex; tVer = tSeen.version; fu.heightT.value = tSeen; fu.farT.value = T.uniforms.uFarH.value; fu.farN.value = T.uniforms.uFarN2.value; mFar.uniforms.farS.value = T.uniforms.uFarS.value || bare; farSunDirty = true; dirty |= 1; }
    if (F?.floorTex && U.uFloor.value !== F.floorTex) { U.uFloor.value = F.floorTex; U.uHave.value.x = 1; } if (T?.landTex && U.uLand.value !== T.landTex) { U.uLand.value = T.landTex; U.uHave.value.y = 1; }
    const c = F?.crownTex || F?.canopyTex; if (c && (cSeen !== c || cVer !== c.version)) { cSeen = c; cVer = c.version; const d = c.image.data; if (d.length === 512 * 512) { if (!canopyRG) { canopyRG = new THREE.DataTexture(new Uint8Array(512 * 512 * 4), 512, 512); canopyRG.minFilter = canopyRG.magFilter = THREE.LinearFilter; } const q = canopyRG.image.data; for (let i = 0; i < d.length; i++) { q[i * 4] = d[i]; q[i * 4 + 1] = d[i] * .3; } canopyRG.needsUpdate = true; fu.canopyT.value = canopyRG; } else fu.canopyT.value = c; fu.canopyT.value.minFilter = fu.canopyT.value.magFilter = THREE.LinearFilter; dirty |= 1; }
  }
  const mean = (x, z) => { const d = fu.canopyT.value.image?.data; if (!d || d.length < 1e6) return null; const i = clamp((x + 1024) / 4 | 0, 0, 511), j = clamp((z + 1024) / 4 | 0, 0, 511), k = (j * 512 + i) * 4; return [d[k] / 255, d[k + 1] / Math.max(d[k], 1)]; };
  let conT = 0;
  function around(dt) { conT -= dt; if (conT > 0) return; conT = .5; let s = 0, w = 0; const p = camera.position; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const m = mean(p.x + a * 12, p.z + b * 12); if (m) { s += m[1] * m[0]; w += m[0]; } } if (w > .2) coniferWant = clamp(s / w); }

  // The lamps that are really lit, for haze, rain and smoke: place + reach, colour x candela + cosine of the outer edge (-2: shines all round), direction + cosine of the inner edge.
  function lampsIn() {
    const K = L.lamps; if (!K) return; let n = 0; for (const list of [K.spots, K.points]) for (const { l } of list) { if (!(l.intensity > .01) || n > 5) continue; const p = S.lLampP.value[n], c = S.lLampC.value[n], d = S.lLampD.value[n]; p.set(l.position.x, l.position.y, l.position.z, l.distance || 60); c.set(l.color.r * l.intensity, l.color.g * l.intensity, l.color.b * l.intensity, l.isSpotLight ? Math.cos(l.angle) : -2);
      if (l.isSpotLight) { vd.copy(l.target.position).sub(l.position).normalize(); d.set(vd.x, vd.y, vd.z, Math.cos(l.angle * (1 - l.penumbra))); } n++; } S.lLampN.value = n;
  }

  // ---- surroundings for shiny things ----
  let pm = null, envScene = null, envRT = null;
  L.makeEnv = () => {
    envWant = envSoon = false; envAge = 0; if (!pm) { pm = new THREE.PMREMGenerator(renderer); envScene = new THREE.Scene(); envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 20), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.BackSide, vertexShader: 'out vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: G.HEAD + '#define ENV\nuniform vec3 lAmbG;\n' + G.SKY_F, uniforms: { ...S, disc: { value: 0 } }, depthWrite: false, depthTest: false, fog: false, toneMapped: false }))); }
    const ac = renderer.autoClear, sh = renderer.shadowMap.enabled, was = renderer.getRenderTarget(); renderer.shadowMap.enabled = false; const rt = pm.fromScene(envScene, 0, .1, 100); renderer.shadowMap.enabled = sh; renderer.autoClear = ac; renderer.setRenderTarget(was); scene.environment = rt.texture; envRT?.dispose(); envRT = rt; L.onEnv?.(rt.texture);
  };

  // ---- every frame, before the shadow maps ----
  L.update = dt => {
    S.time.value += dt; { const q = ctx?.forest?.uniforms?.uFrame; if (q) q.value = grain = (grain + 1) % 64; } U.uTime.value = S.time.value % 1000; ground(); around(dt); L.conifer += (coniferWant - L.conifer) * Math.min(1, dt * 1.5);
    if (blend < 1) { blend = over > 0 ? Math.min(1, blend + dt / over) : 1; const k = blend * blend * (3 - 2 * blend); for (const q in W) W[q] = mix(from[q], to[q], k); if ((cloudT += dt) > .25 || blend >= 1) { cloudT = 0; want = true; } }
    const wetTo = told ? W.wet : Math.max(W.wet, W.rain > .02 ? 1 : 0), was = soak; soak += (wetTo - soak) * Math.min(1, dt * (wetTo > soak ? .02 + W.rain * .12 : .006)); if (Math.abs(soak - was) > 1e-5) { U.lWet.value.x = clamp(soak); U.lWet.value.w = sm(.35, 1, soak); }          // it takes a while to get wet, and far longer to dry
    if (want) { want = false; compute(); } if (job) finish(L.hurry ? 1e9 : 2);
    const c = S.lCloud.value, moving = c.x + c.y > .02 && dt > 0; if (moving) turn += dt * (.0012 + .0044 * W.wind); c.w = turnNow(); if (moving && (cloudT2 += dt) > .1) { cloudT2 = 0; dirty |= 2; }
    if (dirty) { if (farSunDirty && fu.farN.value > 2) { farSunDirty = false; draw(mFar, farRT); } dirty = 0; draw(mField, fieldRT); U.lField.value = fieldRT.texture; const p = cloudAt(sunDir.x, sunDir.y, sunDir.z); L.pass = 1 - .5 * (c.x * .20 + c.y * .34); L.sunCloud = 1 - .94 * p; }
    envAge += dt; if (envWant && envAge > (L.hurry ? .15 : envSoon ? 1.2 : 15) && S.cloudTex.value !== black) L.makeEnv();
    stars.update(starTurn(L.hour, L.day), L, camera, o.height?.() || 1080); breath.update(dt, L, ctx, L.cold); rain.update(dt, L, ctx, o.height?.() || 1080, 1); lampsIn(); lampsOut(); if (o.fast) L.eye = eyeGuess();
  };
  // The quick mode has no measuring eye: guess what it would set from the light where the camera stands.
  L.eye = 1; const eyeGuess = () => { const p = camera.position, q = L.skyLight(p.x, p.y, p.z, guess), e = S.lEye.value, sky = Math.max(lum(up), 1e-4), ground = .15 * (sky * q.open + q.sun * L.key / Math.PI * .35) + (L.lampsAt?.(p.x, p.y, p.z) || 0) * .02, lm = Math.exp(mix(Math.log(Math.max(ground, 1e-4)), Math.log(sky), .5 * q.open * q.open)); return clamp(Math.pow(e.x / lm, .64), e.y, e.z); };
  const guess = {};
  // The last lamp of all to go out would stay lit for ever (gfx/lamps.js returns early when its list is empty): put it out here.
  const lampsOut = () => { const K = L.lamps; if (!K?.all || K.all.size) return; for (const s of [...(K.points || []), ...(K.spots || [])]) if (s.h) { s.h.real = null; s.h = null; s.l.intensity = 0; } };
  let want = true, cloudT2 = 0, grain = 0;                                                                                        // grain: the fades of leaves change their dots with every picture drawn, also when the world stands still
  L.world = c => { ctx = c; };
  L.setTime = (h, day) => { if (day !== undefined) L.day = day; h = ((h % 24) + 24) % 24; if (Math.abs(h - lastH) < .004 && day === undefined) { L.hour = h; return; } lastH = L.hour = h; want = true; }; let lastH = -1;
  // setWeather({cloud, rain, fog, wind, wet, frost}, over = 0 seconds): only what is named changes
  L.temp = null; L.setWeather = (w = {}, sec) => { if (w.temp !== undefined) L.temp = w.temp; over = sec ?? w.over ?? 0; Object.assign(from, W); for (const k in to) if (w[k] !== undefined) to[k] = clamp(w[k]); blend = 0; if (!(over > 0)) { Object.assign(W, to); blend = 1; if (w.wet !== undefined) { soak = to.wet; told = true; } want = true; } };
  // For eyes that must know how well something is lit. h = metres above the ground (or y).  open: share of the sky, conifer 0..1, sun: share of the sun that arrives here (crowns, clouds; not every trunk), level 0..1: how light it looks there, on the scale of clock.light():
  // sun .95, open shade .8, shade in the wood .6, sunset .55, end of dusk .25, moon .2, black wood .06; lamps count. lux = level x 4000 (a game number, not physics).
  const out = { open: 1, conifer: 0, sun: 1, level: 1, lux: 4000 }, LEV = [[.004, .03], [.01, .06], [.03, .12], [.09, .20], [.15, .28], [.35, .58], [.92, .80], [2.8, .95], [6, 1]];
  const eyeLevel = r => { if (r <= LEV[0][0]) return LEV[0][1]; for (let i = 1; i < LEV.length; i++) if (r <= LEV[i][0]) { const [a, x] = LEV[i - 1], [b, y] = LEV[i]; return mix(x, y, Math.log(r / a) / Math.log(b / a)); } return 1; };
  /* JOINS: roofs. How much of the sky comes in here: the farm's rooms (site.openAt, by its light volume) and the cabins of the woods (places.sky). Under a roof there is that little of the sky and of the sun */ const roofAt = (x, y, z) => { const a = ctx?.site?.openAt?.(x, y, z) ?? 1, b = ctx?.places?.sky?.(x, y, z) ?? 1; return clamp(Math.min(a, b)); };
  L.skyLight = (x, y, z, q = out) => {
    const T = ctx?.terrain, g = T?.height ? T.height(x, z) : y, h = Math.max(0, y - g), m = mean(x, z) || [0, 0], u = sm(4, 20, h); q.conifer = m[1]; q.open = mix(1, mix(mix(.62, .36, m[1]), .95, u), m[0]);
    let sun = L.key > .003 ? 1 : 0; if (sun) { const l = Math.hypot(sunDir.x, sunDir.z) || 1, k = sunDir.y / l; let t = 1; for (let d = 5; d < 110 && t > .02; d += 9) { const X = x + sunDir.x / l * d, Z = z + sunDir.z / l * d, gy = T?.height ? T.height(X, Z) : g, r = y + k * d - gy; if (r < 0) t = 0; else if (r < 19) { const n = mean(X, Z); if (n) t *= 1 - n[0] * (r > 5 ? .42 : .14); } else break; } sun = t * (L.sunCloud ?? 1); }
    const roof = roofAt(x, y, z); q.roof = 1 - roof; if (roof < 1) { q.open *= roof; sun *= roof; } q.sun = sun; const lamps = L.lampsAt?.(x, y, z) || 0; q.level = eyeLevel(lum(up) * q.open + sun * L.key / Math.PI * .55 + lamps / Math.PI); q.lux = q.level * 4000; return q; };
  // FILM: how light it is at a place by sun and sky alone, not evened out: 2.9 at ten in the morning, .5 at sunset, .03 at night; roofs count, single trees do not. For lamps (gfx/lamps.js) and for the switch that puts the yard lamps out by day
  L.bright = 1; L.around = (x, y, z) => { const m = mean(x, z); return L.bright * (m ? 1 - .5 * m[0] : 1) * roofAt(x, y, z); };
  const seen = { cover: 0, open: 1, sun: 1 }; L.look = (x, y, z) => { const q = L.skyLight(x, y, z), m = mean(x, z); seen.cover = m ? m[0] : 0; seen.open = q.open; seen.sun = q.sun; return seen; };
  L.breath = (x, y, z, dx = 0, dy = 0, dz = 1, k = 1) => breath.puff(x, y, z, dx, dy, dz, k, L);
  L.debug = { fieldRT, farRT, grid: () => grid, hz, fu }; L.up = up; L.refresh = () => { want = true; dirty = 3; };
  compute(); want = false; return L;
}
