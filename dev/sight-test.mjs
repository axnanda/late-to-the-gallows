// node dev/sight-test.mjs: src/gfx/matrices.js leaves out whole branches (men, drones, cars) that nobody can see. What IS seen must stand exactly where it would stand if everything were worked out.
import { registerHooks } from 'node:module'; import { pathToFileURL } from 'node:url'; import path from 'node:path';
const base = new URL('../', import.meta.url).href; registerHooks({ resolve(s, c, n) { if (s === 'three') return { url: base + 'vendor/three/three.module.js', shortCircuit: true }; if (s.startsWith('three/addons/')) return { url: base + 'vendor/three/addons/' + s.slice(13), shortCircuit: true }; return n(s, c); } }); void pathToFileURL; void path;
const THREE = await import('three'), { sight } = await import('../src/gfx/matrices.js'); let bad = 0, n = 0; const ok = (v, t, x = '') => { n++; if (!v) bad++; if (!v || process.argv.includes('-v')) console.log((v ? 'ok    ' : 'FAIL  ') + t + ' ' + x); };
let s = 7; const R = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(60, 1.6, .1, 500), roots = [], geo = new THREE.BoxGeometry(.3, .3, .3), mat = new THREE.MeshBasicMaterial();
const put = o => o.position.set((R() - .5) * 200, R() * 4, (R() - .5) * 200);
for (let i = 0; i < 120; i++) { const r = new THREE.Group(); put(r); let at = r; for (let k = 0; k < 6; k++) { const m = new THREE.Mesh(geo, mat); m.position.set((R() - .5) * .4, (R() - .5) * .4, (R() - .5) * .4); at.add(m); if (R() < .5) at = m; } if (i % 10) r.roomy = 3.6; scene.add(r); roots.push(r); }
const F = new THREE.Frustum(), M = new THREE.Matrix4(), ball = new THREE.Sphere(), box = { x: 0, z: 0, r: 0 }, inBox = b => box.r > 0 && Math.hypot(b.center.x - box.x, b.center.z - box.z) < box.r + b.radius, sees = (e, r) => { ball.center.set(e[12], e[13], e[14]); ball.radius = r; return F.intersectsSphere(ball) || inBox(ball); };
// how it would be: every matrix from scratch
const truth = o => { const L = new THREE.Matrix4().compose(o.position, o.quaternion, o.scale); return o.parent ? L.premultiply(truth(o.parent)) : L; };
let seen = 0, left = 0, ghosts = 0, off = 0, walked = 0;
for (let f = 0; f < 400; f++) {
  for (const r of roots) { const a = R(); if (a < .3) { r.position.x += (R() - .5) * 3; r.position.z += (R() - .5) * 3; } else if (a < .32) put(r); if (R() < .3) { const c = r.children[0]; if (c) c.rotation.y += R(); } if (R() < .01) r.visible = !r.visible; }
  if (f % 60 === 30) { const r = roots[f % 120], q = roots[(f + 7) % 120]; if (r !== q && !q.parent?.roomy) { const c = r.children[0]; if (c) q.add(c); } }        // hung over to somebody else
  cam.position.set(Math.sin(f * .02) * 60, 2, Math.cos(f * .013) * 60); cam.rotation.y = f * .07; cam.updateMatrixWorld(); F.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); box.r = f % 3 === 0 ? 25 : 0; box.x = cam.position.x; box.z = cam.position.z;
  const vis = roots.map(r => r.visible); sight.begin(sees); scene.updateMatrixWorld(); walked = sight.on;
  // what three.js would draw now, and what a sun map would
  const drawn = new Set(); (function go(o) { if (!o.visible) return; if (o.isMesh) { ball.copy(geo.boundingSphere || (geo.computeBoundingSphere(), geo.boundingSphere)).applyMatrix4(o.matrixWorld); if (F.intersectsSphere(ball) || inBox(ball)) drawn.add(o); } for (const c of o.children) go(c); })(scene);
  sight.end(); left += sight.left; roots.forEach((r, i) => { if (r.visible !== vis[i]) off++; });
  (function go(o) { if (!o.visible) return; if (o.isMesh) { const T = truth(o); ball.copy(geo.boundingSphere).applyMatrix4(T); const should = F.intersectsSphere(ball) || inBox(ball); if (should !== drawn.has(o)) ghosts++; else if (should) { seen++; for (let k = 0; k < 16; k++) if (Math.abs(T.elements[k] - o.matrixWorld.elements[k]) > 1e-5) { ghosts++; break; } } } for (const c of o.children) go(c); })(scene);
  if (f === 200) { const r = roots[5]; r.updateMatrixWorld(); let w = 0; r.traverse(o => { const T = truth(o); for (let k = 0; k < 16; k++) if (Math.abs(T.elements[k] - o.matrixWorld.elements[k]) > 1e-5) { w++; break; } }); ok(w === 0, 'asked by name, a man out of sight stands where he is', w); }
}
ok(ghosts === 0, 'what is seen is right, and nothing else is seen', ghosts + ' of ' + seen); ok(off === 0, 'nobody stays invisible afterwards', off); ok(!walked, 'after the walk everything is seen again (mirrors)'); ok(left > 400 * 20, 'and most of it was left out', (left / 400).toFixed(0) + ' of 120 a picture');
console.log(`${n - bad} of ${n}`); process.exit(bad ? 1 : 0);
