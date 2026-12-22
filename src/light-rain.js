// Falling rain, and what drips from the crowns afterwards. One draw: every drop finds its own place in a box that moves with the eye.
// Drops are clear: one sees them by the sky behind the shoulder, by a low sun in front, and most of all in the beam of a lamp.
import * as THREE from 'three';
import * as G from './gfx.glsl.js';

const N = 3200, VS = `
attribute vec4 aR; varying vec3 vC; varying vec2 vQ; varying float vA; uniform vec3 eye, wind, sunDir, sunCol; uniform float now, px, rain, snow; uniform vec3 lAmb[12]; uniform vec4 lWet;
uniform vec4 lLampP[6], lLampC[6], lLampD[6]; uniform float lLampN;
` + G.FIELD + `
void main() {
  bool drip = aR.w > .90; float big = fract(aR.w * 37.7), sp = drip ? 8.5 : mix(2.6, 6.8, big * (.45 + .55 * rain)); bool flake = !drip && fract(aR.w * 71.9) < snow; if (flake) sp = mix(.8, 1.7, big); vec3 v = vec3(wind.x * (drip ? .1 : .8), -sp, wind.z * (drip ? .1 : .8)), B = vec3(15., 11., 15.);
  vec3 p = mod(aR.xyz * B + v * now * (drip ? .8 : 1.) - eye, B) - B * .5; p.y += 1.5; if (flake) p.xz += .22 * vec2(sin(now * 1.3 + aR.x * 60.), cos(now * 1.1 + aR.z * 60.)); vec3 w = eye + p; vec4 f = fieldAt(w.xz); float under = f.r * (1. - smoothstep(10., 20., w.y - f.b)), k;
  if (drip) k = step(.35, f.r) * step(w.y - f.b, 15.) * smoothstep(.45, .9, lWet.x) * step(fract(aR.w * 91.3), .30 + .7 * rain); else k = step(fract(aR.w * 53.1), rain * mix(1., .40, under));
  if (w.y < f.b || k < .5) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec3 V = normalize(-p), ax = normalize(v), side = normalize(cross(ax, V)); float d = length(p), len = sp * .020, wd = flake ? mix(.0035, .0075, fract(aR.w * 17.3)) : drip ? .0022 : mix(.0005, .0011, big), pxw = d * px, wide = max(wd, pxw * .55); if (flake) len = wide * 2.; vec3 P = w + ax * position.y * len * .5 + side * position.x * wide;
  vA = clamp(wd / wide, 0., 1.) * smoothstep(.25, .8, d) * smoothstep(7.4, 5., max(abs(p.x), abs(p.z))) * .8; vQ = position.xy; vec2 cf = canopyField(f.rg, max(w.y - f.b, 0.)); vec3 up = mix(lAmb[2], lAmb[8], cf.y), low = mix(lAmb[3], lAmb[9], cf.y); vC = (up * .55 + low * .25) * cf.x * (flake ? 1.5 : 1.);
  float c = max(dot(-V, sunDir), 0.); vC += sunCol * f.a * (1. - under * .85) * (.02 + .5 * c * c * c * c * c * c);
  for (int i = 0; i < 6; i++) { if (float(i) >= lLampN) break; vec3 l = lLampP[i].xyz - w; float r2 = dot(l, l); l *= inversesqrt(r2); float cone = lLampC[i].w > -1.5 ? smoothstep(lLampC[i].w, lLampD[i].w, dot(-l, lLampD[i].xyz)) : 1., fw = max(dot(-V, l), 0.); vC += lLampC[i].rgb * cone / max(r2, .2) * (.05 + .22 * pow(fw, 6.) + .10 * pow(max(-dot(-V, l), 0.), 12.)) * smoothstep(lLampP[i].w, lLampP[i].w * .6, sqrt(r2)); }
  gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.); }`;
const FS = `varying vec3 vC; varying vec2 vQ; varying float vA; void main() { float a = (1. - vQ.x * vQ.x) * smoothstep(1., .55, abs(vQ.y)) * vA; gl_FragColor = vec4(vC * a, a * .35); }`;

export function createRain(shared, scene, camera, fast) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  let s = 5; const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; g.setAttribute('aR', new THREE.InstancedBufferAttribute(Float32Array.from({ length: N * 4 }, rnd), 4)); g.instanceCount = N;
  const u = { ...shared, eye: { value: camera.position }, wind: { value: new THREE.Vector3() }, now: { value: 0 }, px: { value: .001 }, rain: { value: 0 }, snow: { value: 0 } };
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: FS, transparent: true, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide, depthWrite: false, fog: false, toneMapped: false }));
  m.frustumCulled = false; m.renderOrder = 70; m.name = 'rain'; m.visible = false; scene.add(m);
  return { mesh: m, update(dt, L, ctx, height, inside) {
    const s = L.weather.snow || 0, r = Math.max(L.weather.rain, s), wet = L.uniforms.lWet.value.x; u.now.value = (u.now.value + dt) % 997; u.rain.value = r; u.snow.value = s > .02 ? s / (s + L.weather.rain + 1e-3) : 0; m.visible = (r > .02 || wet > .5) && inside > .35; if (!m.visible) return; g.instanceCount = r > .02 ? Math.min(N, 500 + 2700 * r | 0) : N; const w = ctx?.state?.wind; if (w) u.wind.value.set(w.x * w.strength * 2.2, 0, w.z * w.strength * 2.2); u.px.value = 2 * Math.tan(camera.fov * Math.PI / 360) / height; } };
}
