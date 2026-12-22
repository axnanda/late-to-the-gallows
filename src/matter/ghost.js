// The picture of what is not there yet: a clear shape in your hands while you choose the place, and on a building site
// the real parts that already stand, with the rest still clear.
import * as THREE from 'three';
import { V, Q, qrot, qmul, setq, set } from './math.js';
import { SHAPES } from './shapes.js';
import { geometryOf } from './geometry.js';
import { prepare, Part, Body } from './things.js';
export function createGhost(M, R, root) {
  const kept = new WeakMap(), T1 = V(), T2 = V(), Q1 = Q(), material = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { col: { value: new THREE.Color() }, k: { value: -1 } },
    vertexShader: 'attribute float aN; varying vec3 vN, vR; varying float vA; void main() { vec4 w = modelMatrix * vec4( position, 1. ); vN = mat3( modelMatrix ) * normal; vR = cameraPosition - w.xyz; vA = aN; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: 'uniform vec3 col; uniform float k; varying vec3 vN, vR; varying float vA; void main() { if ( vA < k ) discard; float r = 1. - abs( dot( normalize( vN ), normalize( vR ) ) ); gl_FragColor = vec4( col * ( .55 + .8 * r ), .09 + .42 * r * r ); }' });
  function shapeOf(bp) {
    let g = kept.get(bp); if (g) return g; const P = prepare(bp).P, at = [], no = [], id = [], n = []; P.forEach((p, i) => { let f = SHAPES[p.shape].family; if (f === 'cloth') f = 'box'; const G = geometryOf(f, 1), a = G.attributes.position, b = G.attributes.normal, x = { axis: p.axis, size: p.size }; R.frame(x, f); const q = qmul(Q(), p.q, x.rq), s = x.rs, o = at.length / 3; for (let j = 0; j < a.count; j++) { set(T1, { x: a.getX(j) * s[0], y: a.getY(j) * s[1], z: a.getZ(j) * s[2] }); qrot(T1, q, T1); at.push(T1.x + p.at.x, T1.y + p.at.y, T1.z + p.at.z); set(T2, { x: b.getX(j) / s[0], y: b.getY(j) / s[1], z: b.getZ(j) / s[2] }); const l = Math.hypot(T2.x, T2.y, T2.z) || 1; T2.x /= l; T2.y /= l; T2.z /= l; qrot(T2, q, T2); no.push(T2.x, T2.y, T2.z); n.push((i + .5) / P.length); } for (let j = 0; j < G.index.count; j++) id.push(o + G.index.getX(j)); });
    g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(no, 3)); g.setAttribute('aN', new THREE.Float32BufferAttribute(n, 1)); g.setIndex(id); kept.set(bp, g); return g;
  }
  const make = () => { const m = new THREE.Mesh(new THREE.BufferGeometry(), material()); m.renderOrder = 15; m.frustumCulled = false; m.name = 'matter ghost'; m.userData.noAO = true; m.userData.cast = [0, 0, 0]; root.add(m); return m; }, pose = (m, p, q) => { m.position.set(p.x, p.y, p.z); m.quaternion.set(q.x, q.y, q.z, q.w); m.updateMatrix(); m.updateMatrixWorld(true); };
  let hand = null, was = null; const sites = new Map();
  function site(s, bp, q, k) {
    let v = sites.get(s); if (!v) { const pre = prepare(bp), b = new Body(true); set(b.p, s); setq(b.q, q); b.parts = pre.P.map(m => { const x = new Part(m); set(x.lp, m.at); setq(x.lq, m.q); x.body = b; x.thing = { bp, tags: new Set() }; return x; }); v = { b, m: make(), n: 0 }; v.m.geometry = shapeOf(bp); v.m.material.uniforms.col.value.setRGB(1.5, 1.4, 1.15); pose(v.m, s, q); sites.set(s, v); s.view = () => { sites.delete(s); v.b.parts.slice(0, v.n).forEach(p => { if (p.batch) p.batch.take(p); }); v.m.removeFromParent(); v.m.material.dispose(); s.view = null; }; }
    const n = Math.floor(k * v.b.parts.length); while (v.n < n) { const p = v.b.parts[v.n++]; if (SHAPES[p.shape].family !== 'cloth') { const door = R.painter; R.painter = null; R.gain(p); R.painter = door; } } v.m.material.uniforms.k.value = v.n / v.b.parts.length;
  }
  return (bp, p, q, ok, k) => {
    if (!bp) { if (hand) hand.visible = false; was = null; return; } if (k !== undefined) return site(p, bp, q, k); hand ||= make(); if (was !== bp) { was = bp; hand.geometry = shapeOf(bp); } hand.visible = true; hand.material.uniforms.col.value.setRGB(...(ok ? [1.5, 1.45, 1.25] : [2.2, .28, .16])); pose(hand, p, q);
  };
}
