// The night sky over New Hampshire: the bright stars where they really stand (Orion, the Dipper, Cassiopeia, the Pleiades ...), thousands of faint ones, thicker along the Milky Way.
import * as THREE from 'three';
import * as G from './gfx.glsl.js';
import { PLACE } from './light-sky.js';

// right ascension (hours), declination (degrees), magnitude, warmth 0 blue .. 1 orange
const S = [
  6.752,-16.72,-1.46,.1, 5.278,46.0,.08,.45, 5.242,-8.2,.13,.05, 7.655,5.22,.34,.35, 5.919,7.41,.45,1, 4.599,16.51,.86,.95, 7.755,28.03,1.14,.8, 7.577,31.89,1.58,.2, 5.418,6.35,1.64,.05, 5.603,-1.2,1.69,.05, 5.679,-1.94,1.74,.05, 5.533,-.3,2.23,.05, 5.796,-9.67,2.06,.05, 5.588,-5.9,2.77,.1, 5.585,9.93,3.4,.1, 5.59,-5.39,3.6,.3,
  5.438,28.61,1.65,.1, 5.995,44.95,1.9,.2, 5.995,37.21,2.65,.2, 4.95,33.17,2.69,.8, 3.791,24.11,2.87,.1, 3.747,24.11,3.7,.1, 3.763,24.37,3.87,.1, 3.773,23.95,4.17,.1, 3.819,24.05,3.62,.1, 3.75,24.47,4.29,.1, 4.33,15.63,3.65,.6, 4.476,15.87,3.4,.3, 4.382,17.54,3.77,.6, 4.477,19.18,3.53,.6,
  3.405,49.86,1.79,.35, 3.136,40.96,2.12,.1, 3.08,53.51,2.93,.5, 3.715,47.79,3.01,.1, 3.964,40.01,2.89,.1, 3.902,31.88,2.85,.1, 2.845,55.9,3.76,.7, .14,29.09,2.06,.1, 1.162,35.62,2.06,.9, 2.065,42.33,2.26,.7, .655,30.86,3.27,.7, .945,38.5,3.87,.2, 23.079,15.21,2.49,.1, 23.063,28.08,2.42,.9, .22,15.18,2.83,.1, 21.736,9.88,2.39,.7, 22.716,30.22,2.94,.5, 22.691,10.83,3.4,.1,
  .153,59.15,2.27,.35, .675,56.54,2.23,.7, .945,60.72,2.47,.05, 1.43,60.24,2.68,.2, 1.907,63.67,3.37,.1, 2.53,89.26,1.98,.4, 14.845,74.16,2.08,.8, 15.345,71.83,3.05,.2, 11.062,61.75,1.79,.6, 11.031,56.38,2.37,.15, 11.897,53.69,2.44,.15, 12.257,57.03,3.31,.15, 12.9,55.96,1.77,.1, 13.399,54.93,2.27,.1, 13.792,49.31,1.86,.05,
  20.69,45.28,1.25,.15, 20.37,40.26,2.2,.4, 19.75,45.13,2.87,.1, 20.77,33.97,2.48,.6, 19.512,27.96,3.08,.7, 18.616,38.78,.03,.1, 18.834,33.36,3.45,.1, 18.982,32.69,3.24,.1, 19.846,8.87,.77,.2, 19.771,10.61,2.72,.8, 19.922,6.41,3.71,.5, 17.943,51.49,2.23,.8, 17.507,52.3,2.79,.5, 21.31,62.59,2.51,.2, 23.656,77.63,3.21,.6,
  2.12,23.46,2.0,.7, 1.911,20.81,2.64,.2, 2.159,34.99,3.0,.2, .727,-17.99,2.02,.6, 3.038,4.09,2.53,.95, 22.961,-29.62,1.16,.2, 6.629,16.4,1.93,.1, 6.383,22.51,2.88,.9, 6.732,25.13,2.98,.5, 6.378,-17.96,1.98,.05, 7.14,-26.39,1.84,.3, 6.977,-28.97,1.5,.05, 7.402,-29.3,2.45,.05, 10.139,11.97,1.35,.05, 10.333,19.84,2.08,.6, 11.818,14.57,2.14,.1, 9.46,-8.66,1.98,.8, 14.261,19.18,-.05,.7, 15.578,26.71,2.23,.1, 20.63,14.6,3.77,.2, 20.66,15.91,3.77,.1, 20.777,16.12,3.9,.2, 20.727,15.07,4.4,.2];
const POLE = [12.857 * Math.PI / 12, 27.13 * Math.PI / 180];                                                      // north pole of the Milky Way

const VS = `
attribute vec4 star; varying vec3 vC; uniform mat3 turn; uniform float bright, px;
float hash(float n) { return fract(sin(n) * 43758.5453); }
void main() { vec3 d = turn * position; float k = star.x * smoothstep(.0, .22, d.y); if (d.y < .01 || k * bright < .004) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.; return; }
  { float p = cloudPass(d); k *= p * p * p; } k *= 1. + .30 * sin(time * (5. + 6. * hash(star.z)) + star.z * 40.) * (1. - d.y * .8) * step(.2, star.x);
  vec4 q = projectionMatrix * vec4(mat3(viewMatrix) * d, 0.); q.z = ZFAR; gl_Position = q; gl_PointSize = px * (1.7 + 1.1 * smoothstep(.2, 3., star.x));
  vC = mix(vec3(.72, .85, 1.25), vec3(1.25, .86, .55), star.y) * k * bright; }`;
const FS = `varying vec3 vC; void main() { vec2 p = gl_PointCoord * 2. - 1.; float a = exp(-dot(p, p) * 2.6); gl_FragColor = vec4(vC * a, 0.); }`;

export function createStars(shared, REV) {
  let s = 77; const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296, P = [], D = [], put = (ra, de, m, w) => { const c = Math.cos(de); P.push(c * Math.cos(ra), c * Math.sin(ra), Math.sin(de)); D.push(Math.min(3.6, Math.pow(10, -.4 * (m - 2.2)) * 1.0), w, rnd(), 0); };
  for (let i = 0; i < S.length; i += 4) put(S[i] * Math.PI / 12, S[i + 1] * Math.PI / 180, S[i + 2], S[i + 3]);
  const px = Math.cos(POLE[1]) * Math.cos(POLE[0]), py = Math.cos(POLE[1]) * Math.sin(POLE[0]), pz = Math.sin(POLE[1]);
  for (let n = 0; n < 3400;) { const z = rnd() * 2 - 1, a = rnd() * 6.2831853, c = Math.sqrt(1 - z * z), x = c * Math.cos(a), y = c * Math.sin(a), b = Math.abs(x * px + y * py + z * pz); if (rnd() > .22 + .78 * Math.exp(-b * b * 14)) continue; put(a, Math.asin(z), 5.6 - 2.5 * Math.pow(rnd(), 3.2), rnd() * .7); n++; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('star', new THREE.Float32BufferAttribute(D, 4));
  const u = { ...shared, turn: { value: new THREE.Matrix3() }, bright: { value: 0 }, px: { value: 1 } };
  const m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: '#define PI 3.14159265\n' + G.SKYLIB.replace('uniform vec4 lCloud', 'uniform float time; uniform vec4 lCloud') + VS.replace('ZFAR', REV ? '0.' : 'q.w'), fragmentShader: FS, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, depthWrite: false, fog: false, toneMapped: false });
  const points = new THREE.Points(g, m); points.frustumCulled = false; points.renderOrder = -1.1e6; points.name = 'stars'; points.visible = false;
  const la = PLACE.lat * Math.PI / 180, sl = Math.sin(la), cl = Math.cos(la);
  return { points,
    update(t, L, camera, height = 1080) { const k = L.night * L.night * (1 - shared.lCloud.value.z); points.visible = k > .01; if (shared.lGal) shared.lSky.value.w = k; if (!points.visible) return;
      const c = Math.cos(t), n = Math.sin(t); u.turn.value.set(-n, c, 0, cl * c, cl * n, sl, sl * c, sl * n, -cl); shared.lGal?.value.set(px, py, pz).applyMatrix3(u.turn.value); u.bright.value = .55 * k * (1 - .45 * L.moonK); u.px.value = Math.max(1, height / 1000); } };
}
