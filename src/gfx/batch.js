// gfx.batch(geometry | [near, mid, far], material, cap, options): many copies of one thing in one draw.
// Every view (the picture and each sun map) gets its own list of the copies it can see, so nothing hidden is drawn.
import * as THREE from 'three';

const M4 = THREE.Matrix4, sph = new THREE.Sphere(), one = new THREE.Color(1, 1, 1), m = new M4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s3 = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), ZERO = new M4().makeScale(0, 0, 0);

export function createBatches(gfx, casters) {
  const list = new Set(), scene = gfx.scene;
  class Batch {
    // options: at [0, 12, 40] metres where each geometry starts, far = metres where it stops, cast = [1, 1, 0] sun maps it is in, castGeometry = simple shape for the sun maps, depth = depth material, name, order, colours = false when never tinted
    constructor(geometry, material, cap = 64, { at = null, far = 0, cast = [1, 1, 0], castGeometry = null, depth = null, name = 'batch', order = 0, receive = true, colours = true, parent = scene, least = .0028 } = {}) {
      this.least = least; this.all = null;                                                                         // SPEED: least = smallest radius drawn, as a share of the distance; all = ball round every copy
      this.geos = [].concat(geometry); this.at = at || this.geos.map((_, i) => i * 25); this.cap = cap; this.far = far; this.used = 0; this.free_ = []; this.n = 0; this.dirty = true; this.cast = cast; this.name = name; this.seen = new M4();
      this.M = new Float32Array(cap * 16); this.C = colours ? new Float32Array(cap * 3).fill(1) : null; this.B = new Float32Array(cap * 4); this.on = new Uint8Array(cap);
      const g0 = this.geos[0]; if (!g0.boundingSphere) g0.computeBoundingSphere(); this.bs = g0.boundingSphere;
      const make = (g, extra) => { const o = new THREE.InstancedMesh(g, material, cap); o.frustumCulled = false; o.matrixAutoUpdate = false; o.count = 0; o.visible = false; o.name = name; o.renderOrder = order; o.receiveShadow = receive; o.castShadow = false; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (this.C) { o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); o.instanceColor.setUsage(THREE.DynamicDrawUsage); } if (depth) o.customDepthMaterial = depth; return Object.assign(o, extra); };
      this.main = this.geos.map(g => { const o = make(g); parent.add(o); return o; });
      this.shade = [0, 1, 2].map(i => { if (!cast?.[i]) return null; const o = make(castGeometry || this.geos[Math.min(i, this.geos.length - 1)]); o.castShadow = true; o.instanceColor = null; casters(i, o); return o; });
      list.add(this);
    }
    get full() { return this.n >= this.cap; }
    // at: a Matrix4, or {x, y, z, yaw, rx, rz, s, quat}. Returns the slot number, or -1 when the batch is full.
    add(at, colour) { const i = this.free_.length ? this.free_.pop() : this.used < this.cap ? this.used++ : -1; if (i < 0) return -1; this.n++; this.on[i] = 1; this.set(i, at); if (this.C) this.tint(i, colour || one); return i; }
    set(i, at) {
      let a = at; if (!at.isMatrix4) { if (at.quat) q.copy(at.quat); else q.setFromEuler(e.set(at.rx || 0, at.yaw || 0, at.rz || 0, 'YXZ')); const k = at.s ?? 1; if (Array.isArray(k)) s3.fromArray(k); else s3.setScalar(k); a = m.compose(p.set(at.x, at.y, at.z), q, s3); }
      a.toArray(this.M, i * 16); sph.copy(this.bs).applyMatrix4(a); const o = i * 4; this.B[o] = sph.center.x; this.B[o + 1] = sph.center.y; this.B[o + 2] = sph.center.z; this.B[o + 3] = sph.radius; this.dirty = true; this.all = null; gfx.touch?.(sph);
    }
    tint(i, c) { if (!this.C) return; const k = c.isColor ? c : one; this.C[i * 3] = k.r; this.C[i * 3 + 1] = k.g; this.C[i * 3 + 2] = k.b; this.dirty = true; }
    free(i) { if (!this.on[i]) return; this.on[i] = 0; this.n--; this.free_.push(i); this.dirty = true; const o = i * 4; sph.center.set(this.B[o], this.B[o + 1], this.B[o + 2]); sph.radius = this.B[o + 3]; gfx.touch?.(sph); }
    clear() { this.on.fill(0); this.used = this.n = 0; this.free_.length = 0; this.dirty = true; }
    dispose() { list.delete(this); for (const o of [...this.main, ...this.shade]) if (o) { o.removeFromParent(); o.dispose(); } }
    put(o, i) { const k = o.count++; o.instanceMatrix.array.set(this.M.subarray(i * 16, i * 16 + 16), k * 16); if (o.instanceColor) o.instanceColor.array.set(this.C.subarray(i * 3, i * 3 + 3), k * 3); }
    done(o) { o.visible = o.count > 0; if (!o.count) return; const a = o.instanceMatrix; a.clearUpdateRanges(); a.addUpdateRange(0, o.count * 16); a.needsUpdate = true; const c = o.instanceColor; if (c) { c.clearUpdateRanges(); c.addUpdateRange(0, o.count * 3); c.needsUpdate = true; } }
    lay(cam, fr, zoom, key) { // the list for the picture
      if (!this.dirty && this.seen.equals(key)) return; this.seen.copy(key); this.dirty = false; const L = this.main.length, F = this.far;
      if (!this.all && this.used) { let x = 0, y = 0, z = 0, n = 0, r = 0; const b = this.B; for (let i = 0; i < this.used; i++) if (this.on[i]) { x += b[i * 4]; y += b[i * 4 + 1]; z += b[i * 4 + 2]; n++; } if (n) { x /= n; y /= n; z /= n; for (let i = 0; i < this.used; i++) if (this.on[i]) r = Math.max(r, Math.hypot(b[i * 4] - x, b[i * 4 + 1] - y, b[i * 4 + 2] - z) + b[i * 4 + 3]); } this.all = new THREE.Sphere(new THREE.Vector3(x, y, z), r); }
      if (this.all && (!fr.intersectsSphere(this.all) || F && (Math.hypot(this.all.center.x - cam.x, this.all.center.y - cam.y, this.all.center.z - cam.z) - this.all.radius) * zoom > F)) { for (const o of this.main) { o.count = 0; o.visible = false; } return; }
      for (const o of this.main) o.count = 0;
      for (let i = 0, b = this.B; i < this.used; i++) { if (!this.on[i]) continue; const o = i * 4; sph.center.set(b[o], b[o + 1], b[o + 2]); sph.radius = b[o + 3]; if (!fr.intersectsSphere(sph)) continue; const d = Math.hypot(b[o] - cam.x, b[o + 1] - cam.y, b[o + 2] - cam.z) * zoom; if (F && d > F) continue; if (d * this.least > sph.radius) continue; let l = 0; while (l < L - 1 && d >= this.at[l + 1]) l++; this.put(this.main[l], i); }
      for (const o of this.main) this.done(o);
    }
    layShade(i, box) { const o = this.shade[i]; if (!o) return; o.count = 0; const r = box.texel * 2.5; for (let k = 0, b = this.B; k < this.used; k++) { if (!this.on[k]) continue; const a = k * 4; if (b[a + 3] < r || !box.hits(b[a], b[a + 1], b[a + 2], b[a + 3])) continue; this.put(o, k); } this.done(o); }
  }
  const fr = new THREE.Frustum(), pm = new M4();
  return { list, batch: (g, mat, cap, o) => new Batch(g, mat, cap, typeof o === 'object' ? o : undefined),
    update(camera) { if (!list.size) return; pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(pm, camera.coordinateSystem, camera.reversedDepth); const z = Math.tan(camera.fov * .008727) / .577; for (const b of list) b.lay(camera.position, fr, z, pm); },
    cascade(i, box) { for (const b of list) b.layShade(i, box); } };
}
