// What stands about in the yard, as matter: supply crates, barriers, drums, bales, pallets, cabinets, floodlights, the barrier on the road and
// the chain-link fence round the mast. yardlist.js says what stands where. Loose things stand fixed (they cost nothing) until something heavy comes near.
import * as THREE from 'three';
import { V } from '../matter/math.js';
// The mesh of the fence: strips with the wire texture. It keeps the same numbers as MATTER's own batches, so MATTER moves the strips that fly.
export class Net {
  constructor(root, cap = 400) { this.f = 'net'; this.key = 'net'; this.fixed = false; this.root = root; this.cap = cap; this.n = 0; this.parts = []; this.data = new Float32Array(cap * 24); this.lo = 1e9; this.hi = -1; this.mesh = null; this.near = 0; }
  // m: the material, tile: metres one repeat of the picture covers
  dress(m, tile, off = [0, 0]) { const g = new THREE.PlaneGeometry(1, 1), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, off[0] + u.getX(i) * .6 / tile[0], off[1] + u.getY(i) * 2.12 / tile[1]); const q = this.mesh = new THREE.InstancedMesh(g, m, this.cap); q.count = this.n; q.castShadow = false; q.receiveShadow = true; q.frustumCulled = false; q.matrixAutoUpdate = false; q.renderOrder = 41; q.name = 'fence mesh'; this.root.add(q); this.lo = 0; this.hi = this.n; }
  put(p) { if (this.n >= this.cap) return; p.batch = this; p.slot = this.n; this.parts[this.n++] = p; this.R.write(p); if (this.mesh) this.mesh.count = this.n; }
  take(p) { this.pull(p); p.home?.lost(p); }
  pull(p) { const i = p.slot, l = --this.n, q = this.parts[l]; if (i !== l) { this.parts[i] = q; q.slot = i; this.data.copyWithin(i * 24, l * 24, l * 24 + 24); this.mark(i); } this.parts.length = l; p.batch = null; p.slot = -1; if (this.mesh) this.mesh.count = this.n; }
  mark(i) { if (i < this.lo) this.lo = i; if (i > this.hi) this.hi = i; }
  flush() { if (!this.mesh || this.hi < this.lo) return; const d = this.data, a = this.mesh.instanceMatrix, m = a.array; for (let i = this.lo; i <= Math.min(this.hi, this.n - 1); i++) { const o = i * 24, x = d[o + 4], y = d[o + 5], z = d[o + 6], w = d[o + 7], X = d[o + 8], Y = d[o + 9], k = i * 16; m[k] = (1 - 2 * (y * y + z * z)) * X; m[k + 1] = 2 * (x * y + z * w) * X; m[k + 2] = 2 * (x * z - y * w) * X; m[k + 4] = 2 * (x * y - z * w) * Y; m[k + 5] = (1 - 2 * (x * x + z * z)) * Y; m[k + 6] = 2 * (y * z + x * w) * Y; m[k + 8] = 2 * (x * z + y * w); m[k + 9] = 2 * (y * z - x * w); m[k + 10] = 1 - 2 * (x * x + y * y); m[k + 12] = d[o]; m[k + 13] = d[o + 1]; m[k + 14] = d[o + 2]; m[k + 15] = 1; } a.needsUpdate = true; this.lo = 1e9; this.hi = -1; }
}
// Watches the loose things: wakes them when a car or a blast comes, puts them to sleep when they lie still, tells the plan when cover has gone.
export function createYard(ctx, F) {
  const M = ctx.matter, T = M.things, Y = { free: new Set() }, A = V(), items = () => F.list.filter(e => e.h.loose);
  const wake = e => { const t = F.things[e.h.id]; if (!t || t.gone || !t.anchored || t.held) return; T.free(t); Y.free.add(e); e.quiet = 0; for (const o of items()) if (o.h.under === e.h.id) wake(o); };
  const near = (x, y, z, r, v) => { for (const e of items()) { const t = F.things[e.h.id]; if (t && !t.gone && t.anchored && Math.hypot(t.home.x - x, t.home.y - y, t.home.z - z) < r) wake(e); } };
  const ex = M.explode; M.explode = o => { if (o && F.on) near(o.x, o.y ?? M.height(o.x, o.z), o.z, 4.5 * Math.cbrt(Math.min(12, o.power || 1))); return ex(o); };
  // Mesh does not hide anybody: the wood behind it does.
  const ray = T.ray; T.ray = (ox, oy, oz, dx, dy, dz, max, opt) => { let h = ray(ox, oy, oz, dx, dy, dz, max, opt); if (!opt || opt.glass !== false) return h; let s = 0; for (let k = 0; h && h.part.tags?.has('mesh') && k < 6; k++) { s += h.t + .02; if (s >= max) return null; h = ray(ox + dx * s, oy + dy * s, oz + dz * s, dx, dy, dz, max - s, opt); } if (h && s) h.t += s; return h; };
  Y.stop = () => { M.explode = ex; T.ray = ray; };
  let tick = 0; Y.update = dt => {
    tick++; if (tick % 4 === 0) for (const v of ctx.vehicles?.list || []) { const p = v.pos || v.root?.position, s = Math.abs(v.speed || 0); if (p && s > .4) near(p.x, p.y, p.z, 3.1 + Math.min(4, s * .25)); }
    if (tick % 20) return; for (const e of items()) { const t = F.things[e.h.id], b = e.h.box; if (!t) continue; if (b) { if (t.gone || t.parts.length < t.whole * .5) b.dead = b.gone = true; else { t.pos(A); if (Math.abs(A.y - (e.midY ??= A.y)) > .5 || Math.hypot(A.x - b.x, A.z - b.z) > .7 && t.parts.length > 2) b.dead = b.gone = true; } } if (!e.h.under) continue; const u = F.things[e.h.under]; if (t.anchored && (!u || u.gone || !u.anchored || u.parts.length < u.whole * .7)) wake(e); }
    for (const e of Y.free) { const t = F.things[e.h.id], m = t?.main; if (!t || t.gone || t.anchored) { Y.free.delete(e); continue; } if (t.held || !m || m.awake) { e.quiet = 0; continue; } if (++e.quiet > 24) { T.anchor(t); Y.free.delete(e); } }
  };
  Y.reset = () => { Y.free.clear(); for (const e of items()) { e.midY = undefined; if (e.h.box) e.h.box.dead = e.h.box.gone = false; } }; Y.wake = near; return Y;
}
