// One surface for every gun and tool: colour and kind per face, relief from a shared stack of 14 tileable layers, wear, grease, dirt and rain on top, driven by a small baked map per gun
// (red: how much sky a place sees, green: hollows, blue: corners that rub).
//   const mats = createGunMaterial(ctx); await mats.ready;    mats.of(mapTexture, {hand}) -> material    mats.lite -> the cheap one (occlusion per corner, no map)
//   mats.hand.fov.value = ratio by which the picture of the weapon in your hands is spread (own field of view while the world zooms)      mats.wet / mats.mud {value 0..1}
import * as THREE from 'three';
const N = 14, S = 512;
// tile size in metres, depth of the relief, how far roughness follows the layer, how far colour follows the height            what shows when the finish is gone: colour, metal, roughness
const LAYERS = [
  ['steel', .060, .30, .28, .10, [.36, .355, .345], 1, .34], ['park', .040, .42, .16, .20, [.30, .295, .285], 1, .40], ['anod', .034, .34, .18, .16, [.44, .44, .435], .95, .42], ['poly', .026, .62, .20, .22, [.085, .083, .078], 0, .46],
  ['wood', .190, .55, .30, .85, [.30, .185, .100], 0, .60], ['rubber', .034, .60, .16, .24, [.05, .049, .046], 0, .72], ['web', .036, .95, .10, .60, [.12, .115, .10], 0, .95], ['tape', .050, .85, .14, .45, [.14, .13, .115], 0, .92],
  ['leather', .070, .85, .34, .55, [.24, .13, .070], 0, .62], ['check', .024, .95, .25, .55, [.16, .085, .045], 0, .50], ['stipple', .040, .85, .20, .35, [.075, .073, .07], 0, .55], ['cast', .060, .50, .22, .22, [.24, .235, .225], .9, .45],
  ['hull', .028, .90, .20, .25, [.5, .5, .48], 0, .5], ['plain', .060, .30, .30, .10, [.30, .295, .28], .3, .5]];
const v4 = f => LAYERS.map(l => { const a = f(l); return `vec4(${a.map(x => (+x).toFixed(4)).join(',')})`; }).join(',\n');
const HEAD = /* glsl */`
uniform highp sampler2DArray gDetail; uniform sampler2D gUse; uniform vec4 gSky;   // x wet, y mud, z frost, w time
flat varying vec4 gM; varying vec4 gC; varying vec2 gU;
#ifndef GUN_BARE
uniform sampler2D gMap; varying vec2 gV;
#endif
const vec4 gA[14] = vec4[14](${v4(l => [1 / l[1], l[2], l[3], l[4]])});
const vec4 gB[14] = vec4[14](${v4(l => [...l[5], l[6]])});
const float gR[14] = float[14](${LAYERS.map(l => l[7].toFixed(3)).join(',')});
float gRough, gMetal, gAO, gWet, gSheen = 1.; vec3 gN; vec3 gCol;
void gunSurface() {
  int k = int(gM.x * 16. + .5); vec4 a = gA[k], b = gB[k]; float w8 = gM.w * 15.94, wear = floor(w8 + .02) / 15., dirt = fract(w8 + .02) / .94; vec2 uv = gU * 2.;
  vec4 d = texture(gDetail, vec3(uv * a.x, float(k)));
#ifdef GUN_LITE
  vec3 m = vec3(gC.a, .35 * (1. - gC.a), .25); vec3 use = vec3(0., .45, .5); float corner = 0.;
#elif defined(GUN_SELF)
  vec3 m = vec3(gC.a, .6 * (1. - gC.a), .22), use = texture(gUse, uv * 4.3 + gM.xy * 3.1).rgb, big = texture(gUse, uv.yx * 1.35 + .37).rgb; float corner = 0.; use.b = use.b * .55 + big.b * .45;
#else
  vec3 m = texture(gMap, gV).rgb, use = texture(gUse, uv * 4.3 + gM.xy * 3.1).rgb, big = texture(gUse, uv.yx * 1.35 + .37).rgb; float corner = smoothstep(.30, .85, gC.a); use.b = use.b * .55 + big.b * .45;
#endif
  vec3 c = gC.rgb * gC.rgb; float h = d.b - .5, r = gM.y + (d.a - .5) * a.z * 1.6, mt = gM.z; vec2 n = (d.rg * 2. - 1.) * a.y;
  if (k == 0 && mt > .9 && c.b > c.r * 1.06) { c = c.bgr * vec3(.98, .94, .88); r = max(r, .46); }   // blued steel is nearly black; the blue comes from the sky it mirrors, and that is plenty
  { float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b)); c *= 1. - .55 * smoothstep(.5, .9, (mx - mn) / max(mx, .001)) * smoothstep(.10, .35, mx) * (1. - mt); c = mix(c, vec3((mx + mn) * .5), .18 * (1. - mt)); }      // no toy colours: paint and dye fade
  float coat = (k >= 1 && k <= 3) || k == 10 || k == 11 ? 1. : 0.; c *= mix(1., .46, coat); c = mix(c, vec3(dot(c, vec3(.3, .59, .11))), coat * .22); n *= mix(1., .45, coat); r -= coat * .07; mt = max(mt, coat * .5);      // GUNSMITH: coated metal and plastic are nearly black and nearly smooth; what looks grey on them is the sky
  c *= 1. + h * a.w * 2.; if (k == 4) c = mix(c, c * vec3(1.25, .98, .72), clamp(h * 1.6 + .25, 0., 1.));
  // finish gone on corners first, then on the high spots of the relief; scratches cut through where the thing is handled
  float rub = corner * .62 + smoothstep(.30, .75, m.b) * .55; float wr = smoothstep(.50, .98, rub * (.50 + .75 * wear) * mix(1., .02 + 1.35 * use.b, coat) + (use.b - .5) * .40 * smoothstep(.05, .45, rub) + (d.a - .5) * .25 + h * .25 - (1. - wear) * .30) * step(.02, wear);   // worn at the corners, thinning out softly; the stains only fray its edge
  float sc = smoothstep(.45, .9, use.r) * smoothstep(.15, .7, wear) * smoothstep(.35, .75, m.r); wr = max(wr, sc * .55);
  vec3 bare = b.rgb; if (mt < .3 && b.a < .5) bare = mix(c * 1.9 + .02, b.rgb, .35); wr *= mix(1., .55, coat); c = mix(c, bare, wr * .85); mt = mix(mt, b.a, wr * step(.5, b.a)); r = mix(r, gR[k] + (d.a - .5) * .2, wr * .8);
  // hands leave a sheen, hollows keep the dirt
  r -= (use.g - .42) * .22 * smoothstep(.2, .6, m.r) * (1. - wr); r += sc * .10;
  float hol = smoothstep(.30, .85, m.g + (use.b - .5) * .22 - h * .3); float ds = clamp(hol * dirt * 1.15 + gSky.y * smoothstep(.35, .75, use.b * .7 + m.g * .5 + .15) * .95, 0., 1.) * .8;
  vec3 mud = mix(vec3(.060, .045, .032), vec3(.12, .092, .062), clamp(use.g + h, 0., 1.)); c = mix(c, mud, ds); r = mix(r, .92, ds); mt *= 1. - ds; n *= 1. - ds * .5;
  // rain: darker, smoother, relief filled
  gWet = gSky.x * smoothstep(.25, .7, m.r) * smoothstep(.25, .65, use.g * .6 + d.a * .5 + gSky.x * .3); c *= 1. - gWet * .30 * (1. - mt); r = mix(r, min(r, .20 + d.a * .12), gWet * .85); n *= 1. - gWet * .55;
  if (k >= 6 && k <= 8) gSheen = .35;      // cloth and leather hide their own shine
  gCol = max(c, vec3(.006)); gRough = clamp(r, .13, 1.); gMetal = mt; gAO = mix(.10, 1., m.r); gN = vec3(n, sqrt(max(1. - dot(n, n), .05)));
}
`;
const FRAME = /* glsl */`
{ vec3 q0 = dFdx(- vViewPosition), q1 = dFdy(- vViewPosition); vec2 s0 = dFdx(gU), s1 = dFdy(gU); vec3 q1p = cross(q1, normal), q0p = cross(normal, q0), T = q1p * s0.x + q0p * s1.x, B = q1p * s0.y + q0p * s1.y; float dt = max(dot(T, T), dot(B, B)), sc = dt == 0. ? 0. : inversesqrt(dt); normal = normalize(T * sc * gN.x * faceDirection + B * sc * gN.y * faceDirection + normal * gN.z);
  vec3 dx = dFdx(normal), dy = dFdy(normal); gRough = sqrt(min(1., gRough * gRough + min(.18, .5 * (dot(dx, dx) + dot(dy, dy))))); }    // corners smaller than a pixel must not sparkle
`;
// GUNSMITH: guns that bring their own pictures (tools/guns/found.py): colour, relief and a map of sky, roughness and metal. On top come the same grain, grease, mud and rain as on ours.
const FOUND = /* glsl */`
uniform highp sampler2DArray gDetail; uniform sampler2D gUse, gBase, gNor, gOrm; uniform vec4 gSky; uniform vec3 gUv; varying vec2 gU;   // gUv: metres one picture spans, how strong the grain, wet weather counts
float gRough, gMetal, gAO, gWet, gSheen = 1.; vec3 gN; vec3 gCol;
void gunSurface() {
  vec3 c = texture(gBase, gU).rgb, o = texture(gOrm, gU).rgb; vec2 n = (texture(gNor, gU).rg * 2. - 1.) * vec2(1., -1.), uv = gU * gUv.x; float r = o.g, mt = o.b, wood = smoothstep(1.7, 2.6, c.r / max(c.b, .002)) * smoothstep(.012, .03, c.r) * (1. - mt);
  vec4 d = mix(texture(gDetail, vec3(uv * 29.4, 3.)), texture(gDetail, vec3(uv * 19., 0.)), smoothstep(.35, .65, mt)); d = mix(d, vec4(.5), wood * .7); vec3 use = texture(gUse, uv * 4.3).rgb, big = texture(gUse, uv.yx * 1.35 + .37).rgb;
  float h = d.b - .5; n += (d.rg * 2. - 1.) * gUv.y * mix(.55, .30, mt); c *= 1. + h * .35 * gUv.y; r += ((d.a - .5) * .22 - (use.g - .42) * .20 * smoothstep(.3, .7, o.r) + (big.b - .5) * .10) * gUv.y;
  float sc = smoothstep(.55, .95, use.r) * smoothstep(.45, .8, o.r) * gUv.y; c *= 1. + sc * .35; r += sc * .06;                                                                    // hair scratches only seen when the light comes low
  float ds = clamp(smoothstep(.55, .98, 1. - o.r + (use.b - .5) * .3) * .35 * gUv.y + gSky.y * smoothstep(.35, .75, use.b * .7 + (1. - o.r) * .5 + .15) * .95, 0., 1.) * .8;
  vec3 mud = mix(vec3(.060, .045, .032), vec3(.12, .092, .062), clamp(use.g + h, 0., 1.)); c = mix(c, mud, ds); r = mix(r, .92, ds); mt *= 1. - ds; n *= 1. - ds * .5;
  gWet = gSky.x * smoothstep(.25, .7, o.r) * smoothstep(.25, .65, use.g * .6 + d.a * .5 + gSky.x * .3); c *= 1. - gWet * .30 * (1. - mt); r = mix(r, min(r, .20 + d.a * .12), gWet * .85); n *= 1. - gWet * .45;
  gCol = max(c, vec3(.004)); gRough = clamp(r, .12, 1.); gMetal = mt; gAO = mix(.08, 1., o.r); gN = vec3(n, sqrt(max(1. - dot(n, n), .05)));
}
`;
const SHADE = `reflectedLight.indirectDiffuse *= gAO; reflectedLight.indirectSpecular *= gSheen; reflectedLight.directSpecular *= gSheen; { float nv = saturate(dot(geometryNormal, geometryViewDir)); reflectedLight.indirectSpecular *= saturate(pow(nv + gAO, exp2(-16. * gRough - 1.)) - 1. + gAO); } reflectedLight.directSpecular *= smoothstep(.05, .45, gAO);`;
// The flash at its own muzzle: rear sight, receiver and rail stand between it and all that lies behind them, and lamps throw no shadow here. So the gun in your own hands
// (only that one: others lie on tables under real lamps) takes very little from a lamp nearer than its own length; without this the comb of the belt gun shone white in the eye with every round at dusk. fs: the fragment shader before its pieces are put in.
export const OWN_LAMP = fs => { const c = THREE.ShaderChunk.lights_fragment_begin, k = c.indexOf('#if ( NUM_POINT_LIGHTS > 0 )'), q = 'directLight.color *= ltAo;', i = k < 0 ? -1 : c.indexOf(q, k); return i < 0 ? fs : fs.replace('#include <lights_fragment_begin>', c.slice(0, i) + 'directLight.color *= ltAo * mix( .045 * smoothstep( .0, .6, dot( geometryNormal, directLight.direction ) ), 1., smoothstep( 1.5, 2.4, distance( pointLight.position, geometryPosition ) ) );' + c.slice(i + q.length)); };
export function createGunMaterial(ctx) {
  const sky = { value: new THREE.Vector4(0, 0, 0, 0) }, detail = { value: null }, use = { value: null }, one = { value: 1 }, handFov = { value: 1 }, white = { value: null }; const made = new WeakMap(); const url = f => new URL('../../assets/models/' + f, import.meta.url).href;
  function build(o) {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 1 }); m.name = o.lite ? 'gun-lite' : o.self ? (o.hand ? 'gun-self-hand' : 'gun-self') : o.hand ? 'gun-hand' : 'gun'; if (o.lite) m.defines = { ...m.defines, GUN_LITE: 1, GUN_BARE: 1 }; if (o.self) m.defines = { ...m.defines, GUN_SELF: 1, GUN_BARE: 1 }; const map = { value: o.map || white.value };
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { gDetail: detail, gUse: use, gSky: sky, gFov: o.hand ? handFov : one }); if (!o.lite && !o.self) s.uniforms.gMap = map;
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 _c; attribute vec4 _m; uniform float gFov; flat varying vec4 gM; varying vec4 gC; varying vec2 gU;\n#ifndef GUN_BARE\nattribute vec2 uv1; varying vec2 gV;\n#endif`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\ngM = _m; gC = _c; gU = uv;\n#ifndef GUN_BARE\ngV = uv1;\n#endif`).replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position.xy *= gFov;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + HEAD).replace('#include <map_fragment>', 'gunSurface(); diffuseColor.rgb *= gCol;')
        .replace('#include <normal_fragment_maps>', FRAME).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gMetal;')
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>').replace('#include <lights_physical_fragment>', 'roughnessFactor = gRough;\n#include <lights_physical_fragment>')
        .replace('#include <aomap_fragment>', SHADE); if (o.hand) s.fragmentShader = OWN_LAMP(s.fragmentShader);
    };
    m.customProgramCacheKey = () => (o.lite ? 'gunL' : o.self ? 'gunS' : 'gunF') + (o.hand ? 'h' : ''); m.userData.gun = true; m.userData.gMap = map; ctx?.gfx?.setupMaterial?.(m, {}); return m;
  }
  // pics: {map, normalMap, roughnessMap} as the loader hands them over; mpu = metres one picture spans
  function found(p, o) {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 1 }); m.name = o.hand ? 'gun-own-hand' : 'gun-own';
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { gDetail: detail, gUse: use, gSky: sky, gFov: o.hand ? handFov : one, gBase: { value: p.map }, gNor: { value: p.normalMap }, gOrm: { value: p.roughnessMap }, gUv: { value: new THREE.Vector3(p.mpu || 1, p.grain ?? 1, 0) } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float gFov; varying vec2 gU;').replace('#include <begin_vertex>', '#include <begin_vertex>\ngU = uv;').replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position.xy *= gFov;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FOUND).replace('#include <map_fragment>', 'gunSurface(); diffuseColor.rgb *= gCol;').replace('#include <normal_fragment_maps>', FRAME).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gMetal;')
        .replace('#include <lights_physical_fragment>', 'roughnessFactor = gRough;\n#include <lights_physical_fragment>').replace('#include <aomap_fragment>', SHADE); if (o.hand) s.fragmentShader = OWN_LAMP(s.fragmentShader);
    };
    m.customProgramCacheKey = () => o.hand ? 'gunOh' : 'gunO'; m.userData.gun = true; m.userData.pics = p; ctx?.gfx?.setupMaterial?.(m, {}); return m;
  }
  const api = {
    found(q, o = {}) { const k = o.hand ? 'h' : 'w'; let e = made.get(q); if (!e) { made.set(q, e = {}); e.p = { map: q.map, normalMap: q.normalMap, roughnessMap: q.roughnessMap, mpu: q.userData.mpu, grain: q.userData.grain }; } return e[k] ||= found(e.p, o); },
    self(o = {}) { return made[o.hand ? 'h' : 'w'] ||= build({ self: true, hand: !!o.hand }); },                              // pieces made by us on a found gun: no map, sky per corner
    sky, hand: { fov: handFov }, get wet() { return sky.value.x; }, set wet(v) { sky.value.x = v; }, get mud() { return sky.value.y; }, set mud(v) { sky.value.y = v; }, lite: null, layers: LAYERS,
    of(map, o = {}) { const k = o.hand ? 'h' : 'w'; let e = made.get(map || api); if (!e) made.set(map || api, e = {}); return e[k] ||= build({ map, hand: o.hand }); }
  };
  api.ready = (async () => {
    const px = new THREE.DataTexture(new Uint8Array([255, 0, 0, 255]), 1, 1); px.needsUpdate = true; white.value = px; api.lite = build({ lite: true });
    const pic = async f => createImageBitmap(await (await fetch(url(f))).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const data = new Uint8Array(S * S * 4 * N); const stack = new THREE.DataArrayTexture(data, S, S, N); Object.assign(stack, { format: THREE.RGBAFormat, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 8 }); detail.value = stack;
    const b = await pic('guns-detail.webp'), c = new OffscreenCanvas(S * 2, S), g = c.getContext('2d', { willReadFrequently: true }); let u8 = data;
    for (let i = 0; i < N; i++) { g.drawImage(b, 0, i * S, S * 2, S, 0, 0, S * 2, S); const p = g.getImageData(0, 0, S * 2, S).data; let o = i * S * S * 4; for (let y = 0; y < S; y++) for (let x = 0, q = y * S * 8; x < S; x++, q += 4, o += 4) { u8[o] = p[q]; u8[o + 1] = p[q + 1]; u8[o + 2] = p[q + 2]; u8[o + 3] = p[q + S * 4]; } }
    b.close?.();
    if (ctx?.gfx?.textureStack) { try { const maps = []; for (let i = 0; i < N; i++) maps.push(await createImageBitmap(new ImageData(new Uint8ClampedArray(data.buffer, i * S * S * 4, S * S * 4), S, S), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })); const t = ctx.gfx.textureStack(maps, { kind: 'mask', size: S, name: 'guns' }); await t.ready; detail.value = t; } catch (e) { console.warn('guns: plain texture stack', e.message); stack.needsUpdate = true; } } else stack.needsUpdate = true;
    const t = new THREE.Texture(await pic('guns-use.webp')); Object.assign(t, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4, flipY: false }); t.needsUpdate = true; use.value = t; return api;
  })();
  return api;
}
