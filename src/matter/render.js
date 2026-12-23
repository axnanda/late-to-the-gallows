// Drawing: every part is one instance. One mesh per family of shapes for all that moves, and one per family and 32 m cell for what stands still,
// so a barn of three thousand boards is a handful of draw calls and costs the processor nothing until a board changes.
import * as THREE from 'three';
import { V, Q, qmul, qrot, add, set, setq, qlerp, clamp } from './math.js';
import { SHAPES, axisQ, along } from './shapes.js';
import { geometryOf, allShapes } from './geometry.js';
import { loadLook, tableRow, U, DEFS } from './look.js';
import { createPool, F } from './pool.js';
import { createGhost } from './ghost.js';
import { wpos, wquat } from './things.js';
const BOTTLE = [.035, .06, .04], CELL = 32, T1 = V(), T2 = V(), Q1 = Q(), QY = Q(0, Math.SQRT1_2, 0, Math.SQRT1_2), WIDE = new Set(['box', 'pane', 'sheet', 'shard', 'torn', 'wedge']);
export async function createRender(M) {
  const { ctx } = M, root = new THREE.Group(); root.name = 'matter'; root.matrixAutoUpdate = false; (ctx.scene || ctx.gfx.scene).add(root); const batches = new Map(), loose = new Set(), lod = ctx.quality?.level ?? 2, stats = M.stats;
  await loadLook(ctx.renderer || ctx.gfx?.renderer, lod, ctx.gfx); const pool = createPool({ renderer: ctx.renderer || ctx.gfx?.renderer, gfx: ctx.gfx, root, rows: tableRow(), shapes: allShapes(), eye: () => M.eye });
  const familyOf = p => { const f = SHAPES[p.shape].family; return f === 'box' && p.ends ? 'torn' : f === 'cloth' ? null : p.mat.id === 'glass' && f === 'box' ? 'pane' : f; };
  // The painter's own frame: grain along Y, the wide side along X.
  function frame(p, f) { const q = axisQ(p.axis), s = along(p.axis, p.size); if (f !== 'wedge' && WIDE.has(f) && s[2] > s[0] * 1.001) { p.rq = qmul(Q(), q, QY); p.rs = [s[2], s[1], s[0]]; } else { p.rq = f === 'wedge' || f === 'cone' ? Q() : q; p.rs = f === 'wedge' || f === 'cone' ? p.size : s; } }
  class Batch {                                                      // SPEED: a lot in the pool (pool.js): no draw of its own
    constructor(f, key, fixed) { this.f = f; this.key = key; this.fixed = fixed; this.n = 0; this.parts = []; this.lo = 1e9; this.hi = -1; this.away = key.endsWith(' away'); this.near = this.away ? 1 : 0; this.ball = fixed || this.away ? new THREE.Sphere(new THREE.Vector3(), 1e4) : null; pool.join(this, f, geometryOf(f, this.near), 32); }
    grow(cap) { pool.grow(this, cap); }
    shape(l) { this.near = l; pool.shape(this, geometryOf(this.f, l)); }
    put(p) { if (this.n >= this.cap) this.grow(this.cap * 2); p.batch = this; p.slot = this.n; this.parts[this.n++] = p; frame(p, this.f); write(p); if (this.fixed || this.away) this.bound = true; }
    take(p) { const i = p.slot, l = --this.n, q = this.parts[l]; if (i !== l) { this.parts[i] = q; q.slot = i; this.data.copyWithin(i * F, l * F, l * F + F); this.mark(i); } this.parts.length = l; p.batch = null; p.slot = -1; this.bound = this.fixed || this.away; if (!l && this.fixed) { pool.leave(this); batches.delete(this.key); } }
    mark(i) { if (i < this.lo) this.lo = i; if (i > this.hi) this.hi = i; }
    flush() { if (this.away && this.hi >= this.lo) this.bound = true; if (this.hi >= this.lo && this.n) pool.sent(this, this.lo, Math.min(this.hi, this.n - 1));
    this.lo = 1e9; this.hi = -1; if (this.bound && this.n) { this.bound = false; const s = this.ball, d = this.data; let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9, m = 0; for (let i = 0; i < this.n; i++) { const o = i * F, x = d[o], y = d[o + 1], z = d[o + 2]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); z0 = Math.min(z0, z); z1 = Math.max(z1, z); m = Math.max(m, d[o + 8] + d[o + 9] + d[o + 10]); } s.center.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); s.radius = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + m; pool.moved(this); } }
  }
  const batchOf = (f, b, p) => { let key; if (b.fixed) { qrot(T1, b.q, p.lp); key = `${f} ${Math.floor((b.p.x + T1.x) / CELL)} ${Math.floor((b.p.z + T1.z) / CELL)}`; } else key = b.away ? f + ' away' : f; let q = batches.get(key); if (!q) batches.set(key, q = new Batch(f, key, b.fixed)); return q; };
  // pose of a part from a body pose
  function pose(p, bp, bq) { const d = p.batch.data, o = p.slot * F; qrot(T1, bq, p.lp); qmul(Q1, bq, p.lq); qmul(Q1, Q1, p.rq); d[o] = bp.x + T1.x + (p.sag ? p.sag.x : 0); d[o + 1] = bp.y + T1.y + (p.sag ? p.sag.y : 0); d[o + 2] = bp.z + T1.z + (p.sag ? p.sag.z : 0); d[o + 4] = Q1.x; d[o + 5] = Q1.y; d[o + 6] = Q1.z; d[o + 7] = Q1.w; }
  function write(p) {
    const b = p.batch, d = b.data, o = p.slot * F, s = p.rs, c = p.color || (p.mat.id === 'glass' && b.f !== 'pane' && b.f !== 'shard' ? BOTTLE : null), thin = p.left < 1 && b.f !== 'pane' ? .35 + .65 * Math.sqrt(p.left) : 1; pose(p, p.body.p, p.body.q); d[o + 3] = p.glow || 0; d[o + 8] = s[0] * thin; d[o + 9] = s[1]; d[o + 10] = s[2] * thin; d[o + 11] = (p.ends || 0) + (p.tags?.has('ribbed') ? 4 : 0) + (c && p.mat.tags.has('wood') ? 8 : 0) + (p.tags ? (p.tags.has('face') ? 16 : 0) + (p.tags.has('dry') ? 32 : 0) : 0) + (p.weather && p.body.fixed ? p.weather : p.weather = 0);      // SURFACE: p.weather: height above the ground and eaves, only while it stands in its house (farm/paint.js)
   
    d[o + 12] = p.mat.i; d[o + 13] = p.seed; d[o + 14] = p.char; d[o + 15] = clamp(p.wet); d[o + 16] = c ? c[0] : 1; d[o + 17] = c ? c[1] : 1; d[o + 18] = c ? c[2] : 1; d[o + 19] = Math.round(clamp(p.rust) * 31) + 32 * Math.round(clamp(p.dirt) * 31) + 1024 * Math.round(clamp(p.blood) * 7);
    if (p.dent) { const r = p.rq, x = p.dent; T2.x = x.x; T2.y = x.y; T2.z = x.z; Q1.x = -r.x; Q1.y = -r.y; Q1.z = -r.z; Q1.w = r.w; qrot(T2, Q1, T2); d[o + 20] = T2.x; d[o + 21] = T2.y; d[o + 22] = T2.z; d[o + 23] = x.k; } else d[o + 23] = 0; b.mark(p.slot);
  }
  const gain = p => { const f = familyOf(p); if (f && !(p.skin && p.skin.ride(p)) && !(p.body.fixed && R.painter?.(p, f))) batchOf(f, p.body, p).put(p); if (!p.body.fixed) loose.add(p.body); }, lose = p => { if (p.batch) p.batch.take(p); if (p.skin) p.skin.strip(p); M.marks?.drop(p); };
  // How bright a glow looks to an eye that is used to the light here (LIGHT's own guess of what the eye is set to, without its limits: a glowing coal has one strength, the day has ten thousand).
  let eyeT = 0, tick = 0; const LQ = {}; function embers() {
    const L = M.ctx.gfx?.light_, e = M.eye; let l, near = 0;      // near: how much of the light here comes from fires and lamps. The picture is set darker for them afterwards, and coals beside flames must still glow
    if (L?.skyLight && L.up) { const q = L.skyLight(e.x, e.y, e.z, LQ), sky = Math.max(lum(L.up), 1e-4), lamp = (L.lampsAt?.(e.x, e.y, e.z) || 0) * .02, ground = .15 * (sky * q.open + q.sun * L.key / Math.PI * .35); near = lamp / (lamp + ground + 1e-4); l = Math.exp(Math.log(Math.max(ground, 1e-4)) * (1 - .5 * q.open * q.open) + Math.log(sky) * .5 * q.open * q.open) / Math.pow(Math.max(1, M.ctx.gfx.view?.exposure || 1), 1.6); }
    else { const h = M.time?.hour ?? 20, k = h > 12 ? clamp((h - 16.4) / 1.8) : clamp((7.8 - h) / 1.8); l = .35 * Math.pow(.012, k); } return clamp(.12 * Math.pow(l, -.72) * (1 + 2.5 * near * near), .08, 5);
  }
  const lum = c => c[0] * .2126 + c[1] * .7152 + c[2] * .0722;
  const R = {
    root, stats, gain, lose, painter: null, frame, write, place: pose, add(t) { for (const p of t.parts) gain(p); }, remove(t) { for (const p of t.parts) lose(p); }, changed(p) { if (p.batch) write(p); else if (p.skin) p.skin.look(p); }      /* SURFACE: p.skin = a scan worn by a loose thing, farm/skins.js */, moved(parts) { for (const p of parts) { if (p.batch) p.batch.take(p); gain(p); M.marks?.moved(p); } }, rest(b) { for (const p of b.parts) if (p.batch) { pose(p, b.p, b.q); p.batch.mark(p.slot); } M.marks?.body(b); }, pose(b) { R.rest(b); }, link(l) { M.soft?.link(l); }, unlink(l) { M.soft?.unlink(l); },
    update(dt, k) {
      U.uTime.value += dt; if ((eyeT -= dt) <= 0) { eyeT = .25; const e = embers(); if (!(U.uEmber.value > e * 40) && !(U.uEmber.value < e / 40)) U.uEmber.value *= Math.pow(e / U.uEmber.value, .35); else U.uEmber.value = e; } const P = V(), O = Q(); for (const b of loose) { if (b.gone || !b.parts.length) { loose.delete(b); continue; } if (!b.awake || b.parts[0].thing.held) continue; P.x = b.pp.x + (b.p.x - b.pp.x) * k; P.y = b.pp.y + (b.p.y - b.pp.y) * k; P.z = b.pp.z + (b.p.z - b.pp.z) * k; qlerp(O, b.pq, b.q, k); for (const p of b.parts) if (p.batch) { pose(p, P, O); p.batch.mark(p.slot); } if (b.marked) M.marks?.body(b, P, O); }
      // SPEED: loose things more than 60 m away stand in a batch of their own: plain shapes, and not drawn (nor their shadows) when that place is out of sight
      if ((tick = (tick + 1) % 20) === 0) { const e = M.eye; let left = 60; for (const b of loose) { if (b.gone || !b.parts.length) continue; const d = Math.hypot(b.p.x - e.x, b.p.z - e.z), a = d > (b.away ? 50 : 60); if (a === !!b.away) continue; b.away = a; for (const p of b.parts) if (p.batch instanceof Batch) { p.batch.take(p); batchOf(familyOf(p), b, p).put(p); } if (--left < 0) break; } }
      if (crowns.length) R.crownsStep(); const e = M.eye; for (const b of batches.values()) { b.flush(); if (b.fixed) { const s = b.ball, d = Math.hypot(s.center.x - e.x, s.center.y - e.y, s.center.z - e.z) - s.radius, w = d > (b.near ? 22 : 28) * (lod > 1 ? 1.4 : 1) ? 1 : 0; if (w !== b.near) { b.shape(w); } } } pool.update(e);
    },
    count() { let calls = 0, tris = 0, n = 0; for (const b of batches.values()) { calls++; n += b.n; tris += b.n * b.range.tris; } return { calls, tris, n }; }, batches, pool,
    dispose() { pool.dispose(); batches.clear(); root.removeFromParent(); },
  }; R.ghost = createGhost(M, R, root);
  // The crown of a felled tree (made by the forest): it rides on the topmost piece of the trunk, and stays lying where that piece ends up.
  const crowns = [], M4 = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), vv = new THREE.Vector3(), qq = new THREE.Quaternion(), mat4 = (o, p) => { const w = wpos(p, T1), q = wquat(p, Q1); return o.compose(vv.set(w.x, w.y, w.z), qq.set(q.x, q.y, q.z, q.w), one); };
  R.crown = (thing, obj) => { const top = thing.parts.filter(p => /^log/.test(p.id)).pop() || thing.parts[0]; if (!top || !obj) return; obj.updateMatrix(); obj.updateMatrixWorld?.(true); const rel = mat4(M4, top).clone().invert().multiply(obj.matrixWorld || obj.matrix); obj.matrixAutoUpdate = false; if (!obj.parent) (ctx.scene || ctx.gfx.scene).add(obj); crowns.push({ obj, top, rel, t: M.clock }); if (crowns.length > 5) fade(crowns.shift()); };
  const fade = c => { c.obj.removeFromParent(); c.obj.traverse?.(m => { m.geometry?.dispose?.(); }); };
  R.crownsStep = () => { U.uMove.value = 0; for (let i = crowns.length; i--;) { const c = crowns[i], b = c.top.body; if (b && !b.gone && !c.top.gone) { if (b.awake && M.clock - c.t < 12) U.uMove.value = 1; /* WOODS */ if (b.awake || !c.set) { c.set = true; c.obj.matrix.copy(mat4(M4, c.top)).multiply(c.rel); c.obj.updateMatrixWorld(true); } } const e = c.obj.matrix.elements; if (M.clock - c.t > 240 && Math.hypot(e[12] - M.eye.x, e[14] - M.eye.z) > 60) { fade(c); crowns.splice(i, 1); } } }; R.crownsReset = () => { U.uMove.value = 0; for (const c of crowns) fade(c); crowns.length = 0; };
  /* SPEED: one empty, unseen batch of every family before the shaders are built, so that the first torn board in play does not wait for its own */
  R.every = () => { for (const f in DEFS) pool.familyOf(f); };
  return R;
}
