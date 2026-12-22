// Far versions of heavy models, worked out in the browser at load. Each mesh keeps its vertices and gets a second,
// much shorter index list; which list is drawn depends on how big the thing looks through the current lens.
import * as THREE from 'three';
import { MeshoptSimplifier as S } from 'three/addons/libs/meshopt_simplifier.module.js';
const made = new WeakMap();                                          // geometry -> its far version, shared by copies
function far(g, ratio, err) {
  if (made.has(g)) return made.get(g); const P = g.attributes.position, I = g.index; let out = null;
  if (P && I && I.count > 200 && !g.morphAttributes.position && !g.isInstancedBufferGeometry) {
    const n = P.count, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { p[i * 3] = P.getX(i); p[i * 3 + 1] = P.getY(i); p[i * 3 + 2] = P.getZ(i); }
    const idx = I.array instanceof Uint32Array ? I.array.slice(0, I.count) : Uint32Array.from(I.array.subarray(0, I.count)), want = Math.max(36, Math.floor(I.count * ratio / 3) * 3); let r = S.simplify(idx, p, 3, want, err, ['Prune'])[0]; if (r.length > want * 2.2) r = S.simplifySloppy(idx, p, 3, null, Math.floor(want * 1.5 / 3) * 3, err * 1.6)[0];
    if (r.length && r.length < I.count * .7) { out = new THREE.BufferGeometry(); for (const k in g.attributes) out.setAttribute(k, g.attributes[k]); out.setIndex(new THREE.BufferAttribute(n < 65536 ? Uint16Array.from(r) : r, 1)); g.boundingSphere || g.computeBoundingSphere(); out.boundingSphere = g.boundingSphere; out.boundingBox = g.boundingBox; } }
  made.set(g, out); if (out) g.userData.far = out; return out;                  // the wide sun maps draw the far version too (gfx/shadows.js)
}
export const farOf = (g, ratio = .12, err = .02) => far(g, ratio, err) || g, simplifier = S.ready;                  // SPEED: the far version of one shape, for gfx.batch
// add(root, metres, {ratio, err, skip, centre}): beyond that distance (as seen through a normal lens) root is drawn coarse.
export function createLod(camera) {
  const list = [], v = new THREE.Vector3(); let tick = 0;
  return {
    ready: S.ready, list,
    add(root, at, { ratio = .12, err = .02, skip = null, centre = null } = {}) { const m = []; root.traverse(o => { if (!o.isMesh || o.isSkinnedMesh || skip?.(o)) return; const f = far(o.geometry, ratio, err); if (f) m.push([o, o.geometry, f]); }); if (centre) { root.updateMatrixWorld(true); let e = null; for (const q of m) { const g = q[0].geometry, b = (g.boundingSphere || (g.computeBoundingSphere(), g.boundingSphere)).clone().applyMatrix4(q[0].matrixWorld); e = { root, at: at * .5, m: [q], centre: b.center, r: b.radius * .8, lo: false }; list.push(e); } return e; }      // a standing place: every part switches by itself, measured from its near side
      const e = { root, at, m, r: 0, lo: false }; list.push(e); return e; },
    drop(test) { for (let i = list.length - 1; i >= 0; i--) if (test(list[i])) list.splice(i, 1); },
    update(force) { if (!force && tick++ % 6) return; const z = Math.tan(camera.fov * .008727) / .6; for (const e of list) { const d = Math.max(0, (e.centre || e.root.getWorldPosition(v)).distanceTo(camera.position) - e.r) * z, lo = d > e.at * (e.lo ? .92 : 1); if (lo !== e.lo) { e.lo = lo; for (const [o, a, b] of e.m) o.geometry = lo ? b : a; } } },
  };
}
