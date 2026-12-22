// Dust, chips, leaves, smoke, sparks and burning gas in one pool of particles (ctx.gearFx). Guns, vehicles and drones share it.
import * as THREE from 'three';
const V3 = THREE.Vector3, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, G = 9.81, R = Math.random;
export const GREYS = [.62, .61, .60];
export function createFx(ctx) {
  if (ctx.gearFx) return ctx.gearFx;
  const N = ctx.quality?.level === 0 ? 700 : 1300, F = 11, scene = ctx.scene, gfx = scene.userData.gfx || ctx.gfx, sunDir = gfx?.sunDir || new V3(-.65, .22, .72);
  // Two soft noise pictures in one texture: r = billows, g = fine shreds.
  const noise = (() => {
    const n = 128, d = new Uint8Array(n * n * 4), h = (x, y, s) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
    const val = (x, y, p, s) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), q = (i, j) => h(((i % p) + p) % p, ((j % p) + p) % p, s); return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b; };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let v = 0, w = 0, a = .5, b = .5; for (let o = 0; o < 5; o++) { const p = 4 << o; v += a * val(i / n * p, j / n * p, p, o); a *= .55; w += b * Math.abs(val(i / n * p * 2, j / n * p * 2, p * 2, o + 9) * 2 - 1); b *= .5; } const k = (j * n + i) * 4; d[k] = v / 1.08 * 255; d[k + 1] = Math.min(255, w * 330); d[k + 2] = d[k + 3] = 255; }
    const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
  })();
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const at = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * k), k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }, A = at('aPos', 4), B = at('aCol', 4), C = at('aMisc', 4), D = at('aVel', 3), E = at('aGnd', 3);
  // aMisc: spin, seed, kind (0 smoke and dust, 1 chip or clod, 2 spark or tracer, 3 muzzle flame, 4 leaf), share of direct sun
  // aGnd: the ground under a puff as a plane (height over it, slope x, slope z), so it melts into the ground instead of being sliced by it
  const mat = new THREE.ShaderMaterial({
    name: 'gear particles', transparent: true, depthWrite: false, fog: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { tex: { value: null }, sun: { value: new V3() }, sunCol: { value: new THREE.Color(7, 5, 3.2) }, sky: { value: new THREE.Color(1.1, 1.35, 1.8) } }]),
    vertexShader: `attribute vec4 aPos, aCol, aMisc; attribute vec3 aVel, aGnd; varying vec2 vU; varying float vG; varying vec4 vC; varying vec4 vM; varying vec3 vR, vUp, vF; varying float vNear;
#include <fog_pars_vertex>
void main() {
  vU = position.xy; vC = aCol; vM = aMisc; float c = cos(aMisc.x), s = sin(aMisc.x); vec2 q = mat2(c, s, -s, c) * position.xy * aPos.w;
  if (aMisc.z > 3.5) q = mat2(c, s, -s, c) * (position.xy * vec2(1., .25 + .75 * abs(cos(aMisc.x * 2.7 + aMisc.y * 9.)))) * aPos.w;   // a leaf turns over as it falls
  vec4 mv = viewMatrix * vec4(aPos.xyz, 1.); vec3 ve = mat3(viewMatrix) * aVel; float len = length(aVel);
  if (len > 1e-4) { vec2 d = length(ve.xy) > 1e-4 ? normalize(ve.xy) : vec2(1., 0.); float along = length(ve.xy); q = d * position.x * (aPos.w + along) + vec2(-d.y, d.x) * position.y * aPos.w; }   // streaks lie along their motion
  mat3 inv = transpose(mat3(viewMatrix)); vR = inv * vec3(mat2(c, s, -s, c) * vec2(1., 0.), 0.); vUp = inv * vec3(mat2(c, s, -s, c) * vec2(0., 1.), 0.); vF = inv * normalize(-mv.xyz);
  vNear = smoothstep(.15, .15 + aPos.w * .9 + .1, -mv.z); vec4 mvPosition = mv + vec4(q, 0., 0.); gl_Position = projectionMatrix * mvPosition;
  vec3 off = inv * vec3(q, 0.); vG = aGnd.x + off.y - off.x * aGnd.y - off.z * aGnd.z;
  #include <fog_vertex>
}`,
    fragmentShader: `uniform sampler2D tex; uniform vec3 sun, sunCol, sky; varying vec2 vU; varying vec4 vC; varying vec4 vM; varying vec3 vR, vUp, vF; varying float vNear, vG;
#include <fog_pars_fragment>
void main() {
  float r = length(vU), seed = vM.y; if (r > 1.) discard; vec3 col; float a;
  if (vM.z < .5) {                                                       // dust and smoke: a lumpy ball lit from one side, glowing when the sun is behind it
    vec2 uv = vU * .21 + vec2(seed, seed * 1.7); float n = texture2D(tex, uv).r, m = texture2D(tex, uv * 2.3 + .37).r, n2 = texture2D(tex, uv + (vec2(dot(vR, sun), dot(vUp, sun))) * .05).r;
    float body = 1. - r * r; a = vC.a * smoothstep(.02, .75, body * (.35 + n * 1.25) - (1. - m) * .32); a *= vNear * smoothstep(0., .32, vG); if (a < .003) discard;
    vec3 N = normalize(vR * vU.x + vUp * vU.y + vF * sqrt(max(body, .02))); float wrap = clamp(dot(N, sun) * .5 + .5 + (n - n2) * 1.8, 0., 1.), fwd = pow(clamp(dot(-vF, sun), 0., 1.), 6.), thin = 1. - a * .7;
    col = vC.rgb * .318 * (sunCol * vM.w * (wrap * wrap * 1.15 + fwd * 2.2 * thin) + sky * (1.6 + .9 * N.y));
  } else if (vM.z < 1.5) {                                               // chips and clods: a lump with a few flat broken sides
    float e = texture2D(tex, vU * .11 + seed).r, k = r; for (int i = 0; i < 4; i++) { float t = seed * 40. + float(i) * 1.7 + sin(seed * 90. + float(i)) * .5; k = max(k, dot(vU, vec2(cos(t), sin(t))) * (1.25 + .5 * fract(seed * (17. + float(i) * 7.)))); }
    a = smoothstep(.86, .78, k) * vC.a; if (a < .02) discard;
    vec3 N = normalize(vR * (vU.x + e - .5) + vUp * vU.y + vF * .6); col = vC.rgb * (.55 + .9 * e) * .318 * (sunCol * vM.w * max(dot(N, sun), 0.) * 1.1 + sky * (1.7 + N.y));
  } else if (vM.z > 3.5) {                                               // leaves: lobed or plain oval, thin enough for the sun to come through
    float t = atan(vU.y, vU.x), lobe = seed < .55 ? .50 + .34 * pow(abs(cos(t * 2.5)), .7) + .10 * cos(t) : .92 / sqrt(1. + 5. * sin(t) * sin(t)) * (1. - .25 * step(2.9, abs(t))), n = texture2D(tex, vU * .3 + seed).g; a = smoothstep(lobe, lobe - .07, r + n * .05) * vC.a; if (a < .05) discard; float vein = smoothstep(.05, .0, abs(vU.y)) * .25;
    vec3 N = normalize(vF * .7 + vUp * (vU.y * .6 + seed - .5) + vR * (.5 - fract(seed * 7.))); float nl = dot(N, sun); col = vC.rgb * (.7 + .5 * n + vein) * .318 * (sunCol * vM.w * (max(nl, 0.) + .7 * max(-nl, 0.)) + sky * (1.7 + N.y));
  } else if (vM.z < 2.5) {                                               // sparks and tracers: they emit, so they add and cover nothing
    gl_FragColor = vec4(vC.rgb * exp(-r * r * 6.) * smoothstep(1., .6, r) * vC.a, 0.); return;
  } else {                                                               // burning gas: narrow at the muzzle, torn at the far end, white only at the heart
    float x = vU.x * .5 + .5, w = abs(vU.y) / mix(.16, .85, pow(x, .8)); float n = texture2D(tex, vec2(vU.x * .16 - seed, vU.y * .42 + seed * 3.)).r, m = texture2D(tex, vU * vec2(.35, .9) + seed).g;
    float f = smoothstep(1., .15, w + (n - .45) * 1.9 * x + m * .5) * smoothstep(1., .45, x + (m - .3) * .5) * smoothstep(0., .06, x), heart = pow(f, 3.) * smoothstep(.85, .1, x); gl_FragColor = vec4((vec3(1., .30, .055) * f * .42 + vec3(1., .72, .38) * heart) * vC.rgb * vC.a * vNear, 0.); return;
  }
  gl_FragColor = vec4(col, 1.);
  #include <fog_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a);
}` });
  mat.uniforms.tex.value = noise; mat.uniforms.sun.value = sunDir; const mesh = new THREE.Mesh(g, mat); mesh.name = 'gear particles'; mesh.frustumCulled = false; mesh.renderOrder = 11; mesh.visible = false; scene.add(mesh);
  // Particle state: one flat array per field keeps the update tight.
  const P = Array.from({ length: N }, () => ({ life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: .1, grow: 0, a: 1, cr: 1, cg: 1, cb: 1, rot: 0, spin: 0, seed: 0, kind: 0, lit: 1, g: 0, drag: 1, st: 0, d: 0, rise: 0, gh: 0, gx: 0, gz: 0 })), order = P.slice(); let pi = 0, litAt = 0, lit = 1, lx = 1e9, lz = 0;
  const H = (x, z) => ctx.terrain?.height ? ctx.terrain.height(x, z) : 0;
  const take = () => { for (let i = 0; i < 24; i++) { pi = (pi + 1) % N; if (P[pi].life <= 0) return P[pi]; } return P[pi]; };
  // Is this spot in the sun? Asked of the trees now and then, not for every puff.
  const inSun = (x, y, z) => { const t = ctx.state?.time ?? performance.now() / 1000; if (!ctx.forest?.sight) return 1; if (Math.abs(x - lx) + Math.abs(z - lz) > 4 || Math.abs(t - litAt) > 1) { const L = 55; litAt = t; lx = x; lz = z; lit = 1 - .9 * clamp(ctx.forest.sight(x, y + .8, z, x + sunDir.x * L, y + .8 + sunDir.y * L, z + sunDir.z * L)); } return lit; };
  const fx = ctx.gearFx = {
    mesh, inSun,
    // o: kind, r, grow (m/s), life, a, c [r,g,b], v (random speed), vx vy vz, g (gravity share), drag, spin, st (streak seconds), lit
    add(x, y, z, o) {
      const p = take(), v = o.v || 0; p.x = x; p.y = y; p.z = z; p.vx = (o.vx || 0) + (R() - .5) * v; p.vy = (o.vy || 0) + (R() - .5) * v; p.vz = (o.vz || 0) + (R() - .5) * v; p.r = o.r || .1; p.grow = o.grow || 0; p.life = p.max = (o.life || 1) * (.75 + R() * .5); p.a = o.a ?? 1;
      const c = o.c || GREY, j = 1 + (R() - .5) * (o.vary ?? .25); p.cr = c[0] * j; p.cg = c[1] * j; p.cb = c[2] * j; p.rot = R() * 6.28; p.spin = (R() - .5) * (o.spin ?? 1); p.seed = R(); p.kind = o.kind || 0; p.lit = o.lit ?? 1; p.g = o.g || 0; p.drag = o.drag ?? 1.5; p.st = o.st || 0; p.rise = o.rise || 0; if (p.kind === 0) { const e = .7; p.gh = H(x, z); p.gx = (H(x + e, z) - p.gh) / e; p.gz = (H(x, z + e) - p.gh) / e; p.ox = x; p.oz = z; } return p;
    },
    update(dt) {
      const cam = ctx.camera.position, w = ctx.wind, wx = (w?.x ?? .7) * .9, wz = (w?.z ?? .35) * .9; let n = 0; for (const p of P) {
        if (p.life <= 0) continue; p.life -= dt; if (p.life <= 0) continue; const k = Math.exp(-dt * p.drag), air = p.kind ? .15 : 1; p.vx = p.vx * k + wx * air * (1 - k); p.vz = p.vz * k + wz * air * (1 - k); p.vy = p.vy * k + p.rise * (1 - k) - p.g * G * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.r += p.grow * dt; p.grow *= Math.exp(-dt * 1.3); p.rot += p.spin * dt; n++;
        if (p.kind && p.g > 0 && p.vy < 0) { const h = H(p.x, p.z) + p.r * .4; if (p.y < h) { p.y = h; if (p.kind === 2 || p.kind === 3) p.life = 0; else { p.vy *= -.22; p.vx *= .4; p.vz *= .4; p.spin *= .3; if (Math.abs(p.vy) < .5) { p.vy = 0; p.g = 0; p.vx = p.vz = p.spin = 0; p.drag = 99; } } } }
        p.d = (p.x - cam.x) ** 2 + (p.y - cam.y) ** 2 + (p.z - cam.z) ** 2;
      }
      mesh.visible = n > 0; if (!n) return; if (ctx.sun?.color) { const k = ctx.sun.intensity ?? 1; mat.uniforms.sunCol.value.copy(ctx.sun.color).multiplyScalar(k > .01 ? k : 1); }
      order.sort((a, b) => (b.life > 0 ? b.d : -1) - (a.life > 0 ? a.d : -1)); let i = 0;
      for (const p of order) {
        if (p.life <= 0) break; const t = 1 - p.life / p.max, a = p.kind === 0 ? p.a * Math.min(1, t * 14 + .25) * (1 - t) ** 1.4 : p.kind === 1 || p.kind === 4 ? p.a * Math.min(1, (1 - t) * 6) : p.a * (1 - t);
        const j = i * 4; A.array[j] = p.x; A.array[j + 1] = p.y; A.array[j + 2] = p.z; A.array[j + 3] = p.r; B.array[j] = p.cr; B.array[j + 1] = p.cg; B.array[j + 2] = p.cb; B.array[j + 3] = a; C.array[j] = p.rot; C.array[j + 1] = p.seed; C.array[j + 2] = p.kind; C.array[j + 3] = p.lit; const q = i * 3; D.array[q] = p.vx * p.st; D.array[q + 1] = p.vy * p.st; D.array[q + 2] = p.vz * p.st; E.array[q] = p.kind ? 9 : p.y - p.gh - (p.x - p.ox) * p.gx - (p.z - p.oz) * p.gz; E.array[q + 1] = p.gx; E.array[q + 2] = p.gz; i++;
      }
      g.instanceCount = i; for (const a of [A, B, C, D, E]) { a.clearUpdateRanges(); a.addUpdateRange(0, i * a.itemSize); a.needsUpdate = true; }
    },
    count: () => g.instanceCount,
    // ---- what bullets and wheels throw up. (nx,ny,nz) is the way out of the surface, k the size of the hit.
    impact(kind, x, y, z, nx, ny, nz, k = 1) {
      const lit = inSun(x, y, z), c = STUFF[kind] || STUFF.dirt, n = Math.round(c.n * Math.min(4, k)), s = Math.sqrt(k);
      // a ragged fan: a few fast thin jets, then a low slow skirt that drifts off
      for (let i = 0; i < c.puffs * 2.2 * Math.min(3, k); i++) { const jet = i % 3 !== 0, f = jet ? (1.5 + R() * R() * 8) * s : .5 + R(), w = jet ? .30 * f : 2.2 * s; fx.add(x + nx * .04, y + ny * .04, z + nz * .04, { r: (jet ? .018 + R() * .03 : .05 + R() * .06) * s, grow: (jet ? .16 + R() * .35 : .5 + R() * .6) * s, life: (jet ? .35 + R() * .6 : .9 + R() * 1.5) * (.7 + .4 * s), a: c.a * (jet ? .45 + R() * .5 : .38), c: c.dust, vx: nx * f + (R() - .5) * w * 2, vy: ny * f * 1.1 + (R() - .5) * w, vz: nz * f + (R() - .5) * w * 2, drag: jet ? 5.5 : 3.2, st: jet ? .035 : 0, g: jet ? .35 : 0, spin: .6, lit }); }
      for (let i = 0; i < n; i++) { const f = (2 + R() * 5) * s; fx.add(x, y, z, { kind: c.leafy && R() < .6 ? 4 : 1, r: (c.leafy ? .010 : .004) + R() * R() * .017 * (c.size || 1) * s, life: 1.2 + R() * 1.6, c: c.chip, vx: nx * f, vy: ny * f, vz: nz * f, v: 3.6 * s, g: c.g ?? 1, drag: c.drag ?? .5, spin: 30, lit, vary: .6 }); }
      if (c.sparks) for (let i = 0; i < c.sparks * k; i++) { const f = 4 + R() * 9; fx.add(x, y, z, { kind: 2, r: .0035, life: .16 + R() * .35, a: 1, c: SPARK, vx: nx * f, vy: ny * f, vz: nz * f, v: 9, g: 1, drag: .8, st: .014 }); }
    },
    // dust off a tyre: rate-limited by the caller
    road(x, y, z, vx, vz, k, lit) { fx.add(x, y + .08, z, { r: .16 + .16 * k, grow: 1.1 + 1.3 * k, life: 1.7 + 2.2 * k, a: .10 + .17 * k, c: STUFF.dirt.dust, vx: vx * .28, vy: .35 + R() * .8 * k, vz: vz * .28, v: 1.1, drag: 1.1, rise: .12, lit, spin: .8 }); },
    leaf(x, y, z, vx, vz, k, lit) { fx.add(x, y + .05, z, { kind: 4, r: .020 + R() * .020, life: 1.6 + R() * 1.4, c: LEAF[R() * LEAF.length | 0], vx: vx * (.25 + R() * .3), vy: .8 + R() * 2.2 * k, vz: vz * (.25 + R() * .3), v: 2.2, g: .26, drag: 1.7, spin: 14, lit, vary: .4 }); },
    grit(x, y, z, vx, vz, k, lit) { fx.add(x, y + .03, z, { kind: 1, r: .004 + R() * .010, life: .9, c: STUFF.dirt.chip, vx: vx * .35, vy: 1 + R() * 2.4 * k, vz: vz * .35, v: 2, g: 1, drag: .3, spin: 20, lit }); },
  };
  return fx;
}
const GREY = [.5, .5, .5], SPARK = [150, 70, 20], LEAF = [[.42, .15, .03], [.52, .27, .04], [.30, .12, .04], [.50, .36, .08], [.22, .10, .05]];
export const STUFF = {
  dirt: { n: 12, puffs: 7, a: .55, dust: [.34, .25, .165], chip: [.13, .085, .05] }, leaves: { n: 9, puffs: 5, a: .42, dust: [.25, .175, .11], chip: [.34, .15, .045], size: 1.4, leafy: true, g: .4, drag: 1.6 }, grass: { n: 9, puffs: 5, a: .42, dust: [.30, .235, .15], chip: [.32, .25, .10], size: 1.1, g: .6, drag: 1.2 },
  wood: { n: 14, puffs: 4, a: .35, dust: [.36, .27, .18], chip: [.46, .30, .16], size: 1.3 }, rock: { n: 10, puffs: 6, a: .6, dust: [.38, .365, .34], chip: [.34, .33, .31], sparks: 3 }, metal: { n: 3, puffs: 2, a: .25, dust: [.30, .30, .31], chip: [.10, .10, .10], sparks: 13 },
  glass: { n: 26, puffs: 2, a: .22, dust: [.7, .73, .74], chip: [.62, .70, .70], size: .6 }, cloth: { n: 4, puffs: 4, a: .32, dust: [.36, .33, .28], chip: [.18, .17, .13], g: .5 }, rubber: { n: 6, puffs: 3, a: .3, dust: [.2, .2, .2], chip: [.03, .03, .03] },
};
Object.assign(STUFF, {
  water: { n: 26, puffs: 5, a: .42, dust: [.62, .66, .68], chip: [.55, .60, .62], size: .9, g: 1.1, drag: .25 }, snow: { n: 10, puffs: 7, a: .6, dust: [.80, .82, .86], chip: [.80, .82, .86], g: .7 }, hay: { n: 16, puffs: 6, a: .45, dust: [.46, .37, .20], chip: [.50, .38, .16], size: 1.7, leafy: true, g: .3, drag: 2.2 },
  brick: { n: 14, puffs: 7, a: .6, dust: [.44, .24, .17], chip: [.36, .15, .09], size: 1.2 }, plaster: { n: 12, puffs: 8, a: .6, dust: [.70, .69, .66], chip: [.70, .69, .66], size: 1.1 }, plastic: { n: 12, puffs: 2, a: .2, dust: [.30, .30, .30], chip: [.06, .065, .07], size: 1 }, paper: { n: 10, puffs: 3, a: .3, dust: [.55, .52, .46], chip: [.62, .58, .50], size: 1.5, g: .3, drag: 2 },
  sand: { n: 12, puffs: 8, a: .5, dust: [.48, .40, .29], chip: [.36, .28, .18] }, snowless: { n: 0, puffs: 0, a: 0, dust: GREY, chip: GREY },
}); delete STUFF.snowless;
// matter's names for things (src/matter/materials.js)
for (const [k, l] of Object.entries({ dirt: 'road soil clay mud gravel', rock: 'concrete stone granite ledge', cloth: 'body limb head flesh canvas burlap wool leather rope foam', wood: 'pine greenwood plywood bark board', metal: 'steel sheetmetal iron painted aluminium copper', glass: 'ice', rubber: 'tar oil', water: 'fuel', plastic: 'wire battery charge', sand: 'sandbag', leaves: 'leaf needles slash', grass: 'moss' })) for (const n of l.split(' ')) STUFF[n] ||= STUFF[k];

