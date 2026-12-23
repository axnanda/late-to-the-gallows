// All parts of all things lie in one picture of numbers, 24 to a part, and each family of shapes is one draw for the eye and one for each sun map (gfx/many.js, WEBGL_multi_draw).
// It was one draw for every shape in every 32 m of land and in every building: 280 of the 520 draws of a picture in the farm yard.
//   const pool = createPool({ renderer, gfx, root, rows, families });
//   a lot (a building's boxes, the boards standing in one square) is any object:  pool.join(lot, family, geometry, cap)   gives it lot.data, a view of lot.cap * 24 numbers; ball, visible, n, far are read from it
//   pool.grow(lot, cap), pool.shape(lot, geometry), pool.leave(lot), pool.sent(lot, from, to) = these parts have changed, pool.moved(lot) = its ball has: the coarse sun map must know
// The picture of numbers, 768 wide: row 0 the table of materials (look.js), rows 1 to 3 where each lot begins, then 128 parts to a row.
import * as THREE from 'three';
import { Shapes, teach, next } from '../gfx/many.js';
import { U, materialsOf } from './look.js';
export const F = 24, WIDE = 768, HEAD = 4; const PER = WIDE * 4 / F, ROW = WIDE * 4;

export function createPool({ renderer = null, gfx = null, root, rows, shapes: G, eye, start = 16384 }) {
  teach(renderer); let high = 0, tex = null, data = null, whole = true, top = 0, tables = ROW, tick = 0; const lots = new Set(), spare = new Map(), families = new Map(), fr = new THREE.Frustum(), pm = new THREE.Matrix4(), bySun = !!gfx?.onCascade;
  function room(parts) { // a bigger picture: what was there is copied, every lot gets its view anew
    const old = data; high = HEAD + Math.ceil(parts / PER); data = new Float32Array(ROW * high); if (old) data.set(old); else data.set(rows); tex?.dispose(); tex = U.uTable.value = new THREE.DataTexture(data, WIDE, high, THREE.RGBAFormat, THREE.FloatType); tex.minFilter = tex.magFilter = THREE.NearestFilter; whole = true; tex.onUpdate = () => { whole = false; }; tex.needsUpdate = true; for (const l of lots) view(l);
  }
  const view = l => { l.data = data.subarray(HEAD * ROW + l.from * F, HEAD * ROW + (l.from + l.cap) * F); };
  function send(a, n) { // numbers a to a + n go to the chip, row by row. Nobody draws for a while (a test, a menu)? Then all of it, once.
    if (!whole) for (const e = a + n; a < e;) { const b = Math.min(e, (Math.floor(a / ROW) + 1) * ROW); tex.addUpdateRange(a, b - a); a = b; } if (tex.updateRanges.length > 500) { tex.clearUpdateRanges(); whole = true; } tex.needsUpdate = true;
  }
  const take = cap => { const s = spare.get(cap); if (s?.length) return s.pop(); if (HEAD * PER + top + cap > high * PER) room(Math.max(top + cap, Math.ceil((high - HEAD) * PER * 1.5))); const a = top; top += cap; return a; }, give = l => { let s = spare.get(l.cap); if (!s) spare.set(l.cap, s = []); s.push(l.from); };
  const size = n => { let c = 32; while (c < n) c *= 2; return c; };

  const S = new Shapes(['position', 'normal', 'aB', 'aU', 'aE']), ranges = new Map(); for (const g of G) { const A = g.attributes, c = {}; for (const k of S.columns) c[k] = [A[k].array, A[k].itemSize, A[k].normalized]; ranges.set(g, S.index(S.add(c), g.index.array)); } S.done();
  const rangeOf = g => { const r = ranges.get(g); if (!r) throw new Error('matter: a shape the pool does not know'); return r; };

  class Family {
    constructor(f) {
      const [m, d] = materialsOf(f); this.f = f; this.lots = []; this.from = m.userData.from; this.cap = 0; this.lists = [0, 1, 2, 3].map(() => ({ counts: null, offsets: null, copies: null, n: 0, tris: 0 })); this.table(64); this.late = false; this.turn = m.transparent ? -1 : 1;
      const g = this.g = new THREE.InstancedBufferGeometry(); for (const k in S.attributes) g.setAttribute(k, S.attributes[k]); g.setIndex(S.elements); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); g.instanceCount = 1; g.setDrawRange(0, 3);      // three.js believes it draws one triangle; many.js puts the real draw in its place
      const mesh = (name, L, look) => { const q = new THREE.Mesh(g, m), go = (r, s, camera, sun) => { if (look && this.late) this.write(); if (look) this.see(L, sun?.isCamera ? sun : camera); g.instanceCount = L.tris ? 1 : 0; next(L.tris ? L : null); }, did = r => { next(null); if (L.tris) r.info.render.triangles += L.tris - 1; }; q.name = name; q.frustumCulled = false; q.matrixAutoUpdate = false; q.castShadow = false; q.receiveShadow = true; if (d) q.customDepthMaterial = d; q.onBeforeRender = q.onBeforeShadow = go; q.onAfterRender = q.onAfterShadow = did; q.visible = false; return q; };
      this.mesh = mesh('matter ' + f, this.lists[0], true); this.mesh.renderOrder = 4; root.add(this.mesh); this.shades = !d ? [] : bySun ? [1, 2, 3].map(i => gfx.casters(i - 1, mesh('matter ' + f, this.lists[i], false))) : []; if (d && !bySun) this.mesh.castShadow = true;
    }
    table(cap) { if (cap <= this.cap) return; this.cap = cap; if (tables + cap > ROW * HEAD) throw new Error('matter: no room for another table'); this.at = tables; tables += cap; this.from.value = this.at; for (const L of this.lists) { L.counts = new Int32Array(cap); L.offsets = new Int32Array(cap); L.copies = new Int32Array(cap); } }
    // where each lot begins
    write() { const n = this.lots.length; this.late = false; if (n > this.cap) this.table(Math.max(n, this.cap * 2)); this.lots.forEach((l, i) => { data[this.at + i] = l.from; }); if (n) send(this.at, n); this.mesh.visible = n > 0; }
    put(L, sees) { const Q = this.lots, n = Q.length; let t = 0; for (let i = 0; i < n; i++) { const l = Q[i], k = l.n && l.visible && sees(l) ? l.n : 0; L.copies[i] = k; if (!k) continue; L.counts[i] = l.range.n; L.offsets[i] = l.range.at * 4; t += l.range.tris * k; } L.n = n; L.tris = t; }
    see(L, camera) { fr.setFromProjectionMatrix(pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth); this.put(L, inSight); }
    shade(i, box) { const L = this.lists[i + 1], least = box.texel * 2.5; this.put(L, l => !l.ball || l.ball.radius >= least && box.hits(l.ball.center.x, l.ball.center.y, l.ball.center.z, l.ball.radius)); this.shades[i].visible = L.tris > 0; }
    // the nearest first: the chip leaves out what stands behind (glass: the farthest first, so that it lies over one another rightly)
    order(e) { const Q = this.lots; let bad = false; for (const l of Q) l.away_ = this.turn * (l.ball ? l.ball.radius > 1e4 ? 1e5 : Math.hypot(l.ball.center.x - e.x, l.ball.center.y - e.y, l.ball.center.z - e.z) - l.ball.radius : -1e3); for (let i = 1; i < Q.length; i++) if (Q[i].away_ < Q[i - 1].away_ - 4) { bad = true; break; } if (bad) { Q.sort((a, b) => a.away_ - b.away_); this.late = true; } }
  }
  const inSight = l => !l.ball || fr.intersectsSphere(l.ball);
  const familyOf = f => { let q = families.get(f); if (!q) families.set(f, q = new Family(f)); return q; };
  room(start); if (bySun) gfx.onCascade((i, box) => { for (const q of families.values()) if (q.shades.length) { if (q.late) q.write(); q.shade(i, box); } });

  return {
    familyOf, families, rangeOf,
    join(l, f, g, cap) { l.cap = size(cap); l.from = take(l.cap); l.range = rangeOf(g); l.visible = true; lots.add(l); view(l); const q = l.family = familyOf(f); q.lots.push(l); q.late = true; return l; },
    grow(l, cap) { const was = { from: l.from, cap: l.cap }; cap = size(cap); if (cap <= l.cap) return; const from = take(cap), old = l.data; l.from = from; l.cap = cap; view(l); l.data.set(old); give(was); l.family.late = true; if (l.n) this.sent(l, 0, l.n - 1); },
    shape(l, g) { l.range = rangeOf(g); },
    leave(l) { if (!lots.delete(l)) return; give(l); const Q = l.family.lots; Q.splice(Q.indexOf(l), 1); l.family.late = true; },
    sent(l, a, b) { send(HEAD * ROW + (l.from + a) * F, (b - a + 1) * F); },
    // a lot whose ball has moved: map 2 keeps its picture until it is told, at most twice a second
    moved(l) { const c = l.ball.center, w = l.was_; if (w) { const d = Math.abs(w[0] - c.x) + Math.abs(w[1] - c.y) + Math.abs(w[2] - c.z), e = eye(), far = Math.hypot(c.x - e.x, c.z - e.z); if (d < .25 || far < 25 || d < far * .004 || tick - w[3] < 24) return; } l.was_ = [c.x, c.y, c.z, tick]; gfx?.touch?.(l.ball); },
    // before the picture is drawn
    update(e) { const all = ++tick % 20 === 0; for (const q of families.values()) { if (all) q.order(e); if (q.late) q.write(); } },
    tidy() { for (const q of families.values()) if (q.late) q.write(); },
    count() { let parts = 0; for (const l of lots) parts += l.n; return { parts, lots: lots.size, room: (high - HEAD) * PER, used: top, tables: tables - ROW, bytes: data.byteLength }; },
    get draws() { return [...families.values()].filter(q => q.mesh.visible).length; },
    dispose() { for (const q of families.values()) { q.mesh.removeFromParent(); for (const s of q.shades) s.removeFromParent(); q.g.dispose(); } families.clear(); lots.clear(); tex?.dispose(); },
  };
}
