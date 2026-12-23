// Empty cases: small turned brass and red hulls that fly, ring, roll a little and stay where they fell (the oldest is taken when the box is full).
//   cases.throw(kind, pos, muzzleDir, ctx, side?)   kinds rifle short pistol hull big      cases.update(dt)      cases.near(pos, r) -> how many lie there
import * as THREE from 'three';
import { G } from './ballistics.js'; const V3 = THREE.Vector3, R = Math.random;
// profile: radius, height from the head; which part is what: colour (square root of linear), layer, rough, metal
const BR = [.79, .63, .38], CU = [.74, .48, .34], RED = [.63, .17, .15], KINDS = {
  rifle: { cap: 70, pts: [[0, 0], [.0021, 0], [.0021, .0003], [.0058, .0003], [.0060, .0010], [.0060, .0016], [.0052, .0020], [.0052, .0030], [.0060, .0040], [.0058, .049], [.0042, .0535], [.0042, .063], [.0037, .063], [.0037, .052]], hull: 0, wet: 1 },
  short: { cap: 110, pts: [[0, 0], [.0021, 0], [.0021, .0003], [.0046, .0003], [.0048, .0010], [.0048, .0014], [.0042, .0018], [.0042, .0026], [.0048, .0034], [.0046, .0365], [.0032, .0395], [.0032, .0447], [.0028, .0447], [.0028, .038]], hull: 0 },
  pistol: { cap: 40, pts: [[0, 0], [.0021, 0], [.0021, .0003], [.0048, .0003], [.0049, .0010], [.0043, .0014], [.0043, .0022], [.0049, .0030], [.0048, .0190], [.0044, .0190], [.0044, .006]], hull: 0 },
  hull: { cap: 40, pts: [[0, 0], [.0030, 0], [.0030, .0004], [.0108, .0004], [.0110, .0012], [.0110, .0020], [.0101, .0024], [.0101, .0140], [.0099, .0145], [.0099, .0670], [.0090, .0672], [.0088, .012]], hull: 9 },
  big: { cap: 12, pts: [[0, 0], [.0045, 0], [.0045, .0008], [.0140, .0008], [.0146, .0025], [.0146, .0045], [.0128, .0055], [.0128, .0080], [.0146, .0100], [.0142, .104], [.0106, .114], [.0106, .137], [.0098, .137], [.0098, .110]], hull: 0 },
};
// rounds that still have everything in them, for the hand that loads
const LIVE = {
  liverifle: { pts: [...KINDS.rifle.pts.slice(0, 12), [.0039, .0632], [.0039, .068], [.0030, .077], [.0016, .0835], [0, .0850]], tip: 12, hull: 0 }, liveshort: { pts: [...KINDS.short.pts.slice(0, 12), [.0028, .0449], [.0028, .048], [.0020, .0530], [.0010, .0565], [0, .0573]], tip: 12, hull: 0 },
  livepistol: { pts: [...KINDS.pistol.pts.slice(0, 9), [.0044, .0192], [.0043, .0230], [.0034, .0275], [.0018, .0295], [0, .0300]], tip: 9, hull: 0 }, live: { pts: [...KINDS.hull.pts.slice(0, 9), [.0101, .0560], [.0098, .0585], [.0070, .0590], [.0060, .0580], [0, .0580]], hull: 9 },
  stone: { pts: [[0, 0], [.0024, .0006], [.0042, .0024], [.0048, .0048], [.0042, .0072], [.0024, .0090], [0, .0096]], hull: 0, plain: [.62, .62, .60] },
};
export function createCases(ctx, mats) {
  const sets = {}, a = new V3(), b = new V3(), q = new THREE.Quaternion(), m4 = new THREE.Matrix4(), up = new V3(0, 1, 0), Z = new V3(0, 0, 1), one = new V3(1, 1, 1), zero = new V3(0, 0, 0);
  function shape(k) {
    const P = k.pts, H = P[P.length - 1][1] > .02 ? Math.max(...P.map(p => p[1])) / 2 : .01, g = new THREE.LatheGeometry(P.map(p => new THREE.Vector2(p[0], p[1] - H)), 14); g.rotateX(-Math.PI / 2); const n = g.attributes.position.count, C = new Uint8Array(n * 4), M = new Uint8Array(n * 4), row = P.length;
    for (let i = 0; i < n; i++) { const j = i % row, prim = k.plain || j < 3 || k.tip && j >= k.tip, hull = k.hull && j >= k.hull - 1, c = k.plain || (prim ? CU : hull ? RED : BR), inside = !k.tip && !k.plain && j > row - 2; C.set([c[0] * 255, c[1] * 255, c[2] * 255, inside ? 30 : 255], i * 4); M.set(hull ? [12 / 16 * 255, 110, 0, 40] : [0, 78, 255, 40], i * 4); }
    g.setAttribute('_c', new THREE.BufferAttribute(C, 4, true)); g.setAttribute('_m', new THREE.BufferAttribute(M, 4, true)); g.computeBoundingSphere(); return g;
  }
  const set = kind => { const have = sets[kind]; if (have) return have; const k = KINDS[kind]; if (!k || !mats.lite) return null; const mesh = new THREE.InstancedMesh(shape(k), mats.lite, k.cap); mesh.frustumCulled = false; mesh.count = 0; mesh.castShadow = false; mesh.receiveShadow = true; mesh.name = 'cases ' + kind; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); ctx.scene.add(mesh); return sets[kind] = { kind, k, mesh, i: -1, r: k.pts[3][0], half: Math.max(...k.pts.map(p => p[1])) / 2, list: [] }; };
  const ground = (x, z, y) => { const h = ctx.terrain?.height?.(x, z) ?? 0, r = ctx.matter?.ray?.(x, y + .3, z, 0, -1, 0, 2.5); return Math.max(h, r ? y + .3 - r.t : -1e9, ctx.site?.floor?.(x, z, y) ?? -1e9); };
  // (site.floor says -Infinity where there is no floor)
  const made = {};
  return {
    kinds: KINDS, sets, shape: k => made[k] ||= KINDS[k] || LIVE[k] ? shape(KINDS[k] || LIVE[k]) : null,
    throw(kind, pos, dir, _ctx, side) {
      const s = set(kind); if (!s) return; { const e = ctx.camera?.position; if (e && (pos.x - e.x) ** 2 + (pos.z - e.z) ** 2 > 2500) return; } /* SPEED: nobody sees or hears brass fall 50 m away */ s.i = (s.i + 1) % s.k.cap; const c = s.list[s.i] ||= { p: new V3(), v: new V3(), q: new THREE.Quaternion(), w: new V3() }; c.on = true; c.t = 0; c.hit = 0; c.gx = c.gz = 1e9; c.gy = -1e9; c.p.copy(pos); if (side) a.copy(side); else a.crossVectors(dir, up).normalize(); const f = kind === 'big' ? .7 : kind === 'hull' ? .85 : 1;
      c.v.copy(a).multiplyScalar((2.1 + R() * 1.2) * f).addScaledVector(up, (1.5 + R() * .9) * f).addScaledVector(dir, -.4 - R() * .7); const V = ctx.player?.vel; if (V && ctx.player?.person && Math.abs(pos.x - ctx.player.pos.x) < 2) { c.v.x += V.x; c.v.z += V.z; } c.q.setFromUnitVectors(b.set(0, 0, -1), dir); c.w.set((R() - .5) * 26, 8 + R() * 22, (R() - .5) * 20); s.mesh.count = Math.max(s.mesh.count, s.i + 1);
    },
    update(dt) {
      for (const k in sets) { const s = sets[k]; let lo = 1e9, hi = -1; for (let i = 0; i < s.list.length; i++) { const c = s.list[i]; if (!c.on) continue; c.t += dt; c.v.y -= G * dt; c.p.addScaledVector(c.v, dt); const w = c.w.length(); if (w > .01) { q.setFromAxisAngle(a.copy(c.w).multiplyScalar(1 / w), w * dt); c.q.premultiply(q); }
        /* SPEED: the floor is looked for again only half a metre further on, or close above it */ if (Math.abs(c.p.x - c.gx) + Math.abs(c.p.z - c.gz) > (c.p.y - c.gy < .3 ? .04 : .5)) { c.gx = c.p.x; c.gz = c.p.z; c.gy = ground(c.p.x, c.p.z, c.p.y); } const h = c.gy + s.r * .8; if (c.p.y < h) { c.p.y = h; const f = -c.v.y; if (f > .75 && c.hit < 5) { const soft = /leaves|grass|moss|needles/.test(ctx.terrain?.surface?.(c.p.x, c.p.z) || ''); c.v.y = f * (soft ? .12 : .34); c.v.x *= soft ? .3 : .6; c.v.z *= soft ? .3 : .6; c.w.multiplyScalar(soft ? .3 : .6); if (!c.hit++) ctx.events?.emit('casing', { pos: c.p, size: s.half / .0315, id: k, soft }); } else { c.on = false; a.set(0, 0, 1).applyQuaternion(c.q); a.y = 0; if (a.lengthSq() < 1e-4) a.set(1, 0, 0); a.normalize(); const n = ctx.terrain?.normal?.(c.p.x, c.p.z, b); if (n) a.addScaledVector(n, -a.dot(n)).normalize(); c.q.setFromUnitVectors(Z, a); } }
        else if (c.t > 9) c.on = false; s.mesh.setMatrixAt(i, m4.compose(c.p, c.q, one)); lo = Math.min(lo, i); hi = Math.max(hi, i); }
        if (hi >= 0) { const m = s.mesh.instanceMatrix; const r = m.updateRanges[0]; let i = lo * 16, e = (hi + 1) * 16; if (r) { i = Math.min(i, r.start); e = Math.max(e, r.start + r.count); m.clearUpdateRanges(); } m.addUpdateRange(i, e - i); m.needsUpdate = true; } }
    },
    ready() { set('rifle'); }, /* SPEED: there before the first shot, so that its shader is built while the game loads */
    near(p, r) { let n = 0; for (const k in sets) for (const c of sets[k].list) if (!c.on && (c.p.x - p.x) ** 2 + (c.p.z - p.z) ** 2 < r * r) n++; return n; }, clear() { for (const k in sets) { sets[k].mesh.count = 0; sets[k].list.length = 0; sets[k].i = -1; } void zero; }
  };
}
