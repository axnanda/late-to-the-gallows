// Breath in cold air: a small cloud leaves the mouth, slows, spreads, drifts with the wind and is gone in two seconds. Lit by sky, sun and lamps like everything else.
// gfx.breath(x, y, z, dx, dy, dz, k = 1) makes one; people and the player breathe by themselves when it is cold.
import * as THREE from 'three';
import * as G from './gfx.glsl.js';

const N = 64, VS = `
attribute vec4 aP, aV, aC; varying vec2 vQ; varying vec4 vC; varying float vA, vS; uniform vec2 drift; uniform float now;
void main() { float t = now - aP.w, life = 1.5 + aV.w * .9, a = t / life; if (a < 0. || a >= 1. || aV.w <= 0.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float r = (.035 + .16 * (1. - exp(-t * 2.2)) + .07 * t) * (.7 + .5 * aV.w); vec3 p = aP.xyz + aV.xyz * (1. - exp(-t * 2.6)) / 2.6 + vec3(drift.x * t * t * .35, .10 * t, drift.y * t * t * .35);
  vec4 v = viewMatrix * vec4(p, 1.); float ang = aC.w * 6.28 + t * .5; vec2 q = position.xy * mat2(cos(ang), sin(ang), -sin(ang), cos(ang)); v.xy += q * r; vQ = position.xy; vA = smoothstep(0., .08, a) * pow(1. - a, 1.6) * aV.w * smoothstep(.12, .5, -v.z); vS = aC.w + t * .12; vC = vec4(aC.rgb, 1.); gl_Position = projectionMatrix * v; }`;
const FS = `
varying vec2 vQ; varying vec4 vC; varying float vA, vS; uniform sampler2D noiseTex;
void main() { float d = length(vQ); if (d > 1.) discard; float n = texture2D(noiseTex, vQ * .11 + vS * 7.3).r * .6 + texture2D(noiseTex, vQ * .31 + vS * 3.1).b * .4, a = smoothstep(1., .1, d + (n - .5) * .9) * vA * .27; gl_FragColor = vec4(vC.rgb * a, a); }`;

export function createBreath(shared, scene, camera) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const mk = () => { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); a.setUsage(THREE.DynamicDrawUsage); return a; }, P = mk(), V = mk(), C = mk(); g.setAttribute('aP', P); g.setAttribute('aV', V); g.setAttribute('aC', C); g.instanceCount = N;
  const u = { noiseTex: shared.noiseTex, drift: { value: new THREE.Vector2() }, now: { value: 0 } }, m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: FS, transparent: true, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, depthWrite: false, fog: false, toneMapped: false }));
  m.frustumCulled = false; m.renderOrder = 60; m.name = 'breath'; m.visible = false; scene.add(m); let t = 0, next = 0, last = -9; const v = new THREE.Vector3(), beat = new WeakMap();
  const B = {
    puff(x, y, z, dx, dy, dz, k, L) { if (B.E?.breath) { B.E.breath(x, y, z, dx, dy, dz, k); return; }          // EFFECTS: one pool for all smoke, lit by the lamps and the sun's shadows too (src/fx/recipes.js)
      const i = next = (next + 1) % N, s = L.shared, A = s.lAmb.value, f = L.look(x, y, z), F = 1 / Math.hypot(dx, dy, dz || 1e-3), sun = s.sunCol.value, sd = s.sunDir.value; v.set(x, y, z).sub(camera.position).normalize(); const c = v.dot(sd), ph = .22 + .9 * Math.max(c, 0) ** 6, l0 = L.lampsAt ? L.lampsAt(x, y, z) * .02 : 0, lamp = l0 * .12 / (l0 + .12);
      const col = [0, 1, 2].map(q => { let a = 0; for (let e = 0; e < 6; e++) a += A[e].getComponent(q) * (1 - f.cover) + A[e + 6].getComponent(q) * f.cover; return a / 6 * f.open * .95 + sun.toArray()[q] * f.sun * ph * .10 + lamp * [1.1, 1, .8][q]; });
      P.array.set([x, y, z, t], i * 4); V.array.set([dx * F * .85 * k, dy * F * .85 * k, dz * F * .85 * k, Math.min(1.2, k)], i * 4); C.array.set([...col, Math.random()], i * 4); P.needsUpdate = V.needsUpdate = C.needsUpdate = true; last = t; },
    update(dt, L, ctx, cold) {
      t += dt; u.now.value = t; B.E = ctx?.fxe; m.visible = t - last < 2.8; const w = ctx?.state?.wind; if (w) u.drift.value.set(w.x, w.z).multiplyScalar(w.strength * 1.1); if (cold < .05 || !(dt > 0) || !ctx) return;
      const cp = camera.position; for (const b of ctx.brain?.units || []) { if (!b.alive || !b.K?.person || !b.person?.headPos) continue; const d = Math.hypot(b.x - cp.x, b.z - cp.z); if (d > 38) continue; let q = beat.get(b); if (q === undefined) q = Math.random() * 3.5; q -= dt * (1 + Math.min(1.5, (b.speed || 0) * .35)); if (q <= 0) { q = 3.1 + Math.random(); b.person.headPos(v); const yaw = b.yaw ?? 0, dx = -Math.sin(yaw), dz = -Math.cos(yaw); B.puff(v.x + dx * .13, v.y - .08, v.z + dz * .13, dx, -.18, dz, cold * .9, L); } beat.set(b, q); }
      const p = ctx.player; if (p && !p.vehicle && ctx.mission?.phase === 'play' && (p.alive ?? true)) { let q = beat.get(p) ?? 2; const run = Math.hypot(p.vel?.x || 0, p.vel?.z || 0); q -= dt * (1 + Math.min(2, run * .32) + (p.tired || 0)); if (q <= 0) { q = 3.4; const you = ctx.eyes || camera, ep = you.position; you.getWorldDirection(v); const y = ep.y - .11; B.puff(ep.x + v.x * .16, y, ep.z + v.z * .16, v.x, v.y - .30, v.z, cold * .75, L); } beat.set(p, q); }
    } };
  return B;
}
