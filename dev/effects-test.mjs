// node dev/effects-test.mjs : the effects engine without a picture. Its ceilings hold in the worst minute, nothing is NaN, the pool empties, sparks bounce, smoke stands in its own shadow, wind carries it, and what it costs the processor
import { registerHooks } from 'node:module'; const V = new URL('../vendor/three/', import.meta.url).href;
registerHooks({ resolve(s, c, n) { if (s === 'three') return { url: V + 'three.module.js', format: 'module', shortCircuit: true }; if (s.startsWith('three/addons/')) return { url: V + 'addons/' + s.slice(13), format: 'module', shortCircuit: true }; return n(s, c); } });
const THREE = await import('three'), { engine, SMOKE, STREAK, CHIP } = await import('../src/fx/engine.js'), { recipes } = await import('../src/fx/recipes.js');
let bad = 0; const ok = (n, v, lo, hi) => { const g = v >= lo && v <= hi; if (!g) bad++; console.log((g ? 'PASS  ' : 'FAIL  ') + n.padEnd(66) + (+(+v).toFixed(3)) + `   (${lo} .. ${hi})`); }, R = Math.random;
const FULL = [6, 8, 10, 20], MAX = [520, 900, 1300, 1800], LMAX = [220, 360, 520, 700];
for (const level of [0, 1, 2, 3]) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1.78, .1, 500); camera.position.set(0, 1.7, 0); camera.lookAt(0, 2, -14); camera.updateMatrixWorld();
  const ctx = { scene, camera, quality: { level }, state: { wind: { x: 1, z: 0, strength: .5 } }, terrain: { height: () => 0, surface: () => 'dirt' }, gfx: { scene, camera, sunDir: new THREE.Vector3(.8, .25, 0).normalize(), first: null } }; const E = engine(ctx); recipes(E, ctx);
  const tick = dt => { E.tick('test', dt); };
  // 1. the worst minute: a wall of smoke, three guns, a charge every three seconds
  let fill = 0, rows = 0, lights = 0, pool = 0, nan = 0; const ms = []; for (let i = 0; i < 1500; i++) {
    if (R() < .9) E.put(SMOKE, (R() - .5) * 14, .5 + R(), -12 + (R() - .5) * 8, { r: 1.1 + R(), grow: 1.2, life: 8, a: .72, c: [.8, .8, .8], vy: .5, v: .5, drag: .6, rise: .2 });
    if (i % 6 === 0) for (let g = 0; g < 3; g++) { E.muzzle({ x: -4 + g * 4, y: 1.4, z: -8 }, { x: 0, y: 0, z: -1 }, .6, { by: g }); E.sparks((R() - .5) * 8, 1, -12, 0, 0, 1, 8, 9, {}); } if (i % 180 === 60) E.blast({ x: (R() - .5) * 8, y: .4, z: -14 }, 3, 2, 30);
    const a = process.cpuUsage(); tick(1 / 60); const b = process.cpuUsage(a); ms.push((b.user + b.system) / 1000); fill = Math.max(fill, E.fill); rows = Math.max(rows, E.counts.matter); lights = Math.max(lights, E.counts.light); pool = Math.max(pool, E.pool); if (i % 50 === 0) { const D = E.matter.geometry.attributes.iA.data.array; for (let k = 0; k < E.counts.matter * 16; k++) if (!Number.isFinite(D[k])) nan++; } }
  ms.splice(0, 300); ms.sort((a, b) => a - b); ok(`level ${level}: smoke never more than this many screens`, fill, .5, FULL[level] * 1.35 + 1e-6); ok(`level ${level}: covering bits drawn at once`, rows, 20, MAX[level]); ok(`level ${level}: bits of light at once`, lights, 1, LMAX[level]); ok(`level ${level}: the pool keeps under its ceiling`, pool, 20, MAX[level] * .82 + LMAX[level]); ok(`level ${level}: numbers that are none`, nan, 0, 0); console.log(`      processor: middle ${ms[ms.length >> 1].toFixed(2)} ms, 95 % ${ms[ms.length * .95 | 0].toFixed(2)} ms, fill ${fill.toFixed(1)}, hidden ${E.hidden}`);
  for (let i = 0; i < 60 * 75; i++) tick(1 / 60); ok(`level ${level}: a minute later the air is clear`, E.pool, 0, 0);
  if (level === 2) {
    // 2. the wind carries smoke, a spark comes back from the ground, the far side of a cloud is darker than the side toward the sun
    const p = E.put(SMOKE, 0, 3, -10, { r: .5, life: 6, jit: 0, drag: 1.5 }); for (let i = 0; i < 180; i++) tick(1 / 60); ok('smoke drifts with the wind in 3 s (m)', p.x, .8, 5); E.reset();
    const s = E.put(STREAK, 0, 1, -6, { r: .002, life: 2, jit: 0, hot: 5, T: 2200, cool: 400, g: 9.8, drag: .1, fall: 1, vy: -1, st: .008 }); let up = 0; for (let i = 0; i < 90; i++) { tick(1 / 60); if (s.vy > .5) up = Math.max(up, s.vy); } ok('a spark bounces (m/s upward after the ground)', up, .5, 4); E.reset();
    const row = []; for (let i = 0; i < 9; i++) row.push(E.put(SMOKE, (i - 4) * .8, 2, -10, { r: 1, life: 20, jit: 0, a: .9, wind: 0, drag: 0, in: .01 })); for (let i = 0; i < 90; i++) tick(1 / 60); ok('sun on the lit end of a cloud', row[8].sun, .85, 1); ok('sun on its far end', row[0].sun, 0, .35); E.reset();
  }
  // 3. before the wall of smoke, standing still: what is chosen stays chosen (else it flickers), and few puffs hide as well as many
  if (level % 2 === 0) { camera.position.set(0, 1.7, -7); camera.updateMatrixWorld(); let prev = null, come = 0, n = 0, q = 7; const Z = () => (q = q * 16807 % 2147483647) / 2147483647, D = E.matter.geometry.attributes.iA.data.array; for (let i = 0; i < 700; i++) { if (Z() < .8) E.put(SMOKE, (Z() - .5) * 12, .5 + Z(), -14 + (Z() - .5) * 7, { r: 1 + Z(), grow: 1.1, life: 7, a: .7, vy: .5, v: .5, drag: .6, rise: .2 }); tick(1 / 60); if (i < 400) continue; const m = new Set(); for (let k = 0; k < E.counts.matter; k++) if (D[k * 16 + 7] > .1) m.add(D[k * 16 + 12]); if (prev) { n++; for (const s of m) if (!prev.has(s)) come++; } prev = m; } ok(`level ${level}: big puffs that jump into a picture`, come / n, 0, .3); ok(`level ${level}: screens saved against drawing all`, E.raw / E.fill, 5, 100); E.reset(); }
  E.dispose(); ok(`level ${level}: gone from the scene`, scene.children.length, 0, 0);
}
console.log(bad ? bad + ' FAIL' : 'all passed'); process.exit(bad ? 1 : 0);
