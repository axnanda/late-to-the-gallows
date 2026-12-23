// LENS: what the picture chain has to know about the world, once a frame, a few dozen lines of arithmetic, no draw: which big things rush past (streaks), what is hot enough to make the air behind it swim. Called by player/eyes.js.
//   chain.movers: { o: Object3D, box: { c, h } (its own metres), still: 1 for what carries you }     chain.hot: { x, y, z (foot), r (half width), h (height), k (1 = a camp fire), behind }
// Whoever has something hot of his own: const h = ctx.gfx.lens.warm({ x, y, z, r, h, k }); h.k = 0 when it is over, h.free() when it goes.
const hyp = Math.hypot;
export function createAround(ctx) {
  const G = ctx.gfx, C = G?.chain; if (!C) return { step() {} }; const own = new Set(), boxes = new Map(), spots = Array.from({ length: 12 }, () => ({ x: 0, y: 0, z: 0, r: 1, h: 1, k: 1, behind: 0, n: 0 })), P3 = new ctx.camera.position.constructor(), keep = new Map(); let used = 0;
  C.lens.warm = o => { const h = { behind: 0, ...o, free: () => own.delete(h) }; own.add(h); return h; };
  const spot = (x, y, z, r, h, k, d, behind = 0) => { if (used >= spots.length) return; const s = spots[used++]; s.x = x; s.y = y; s.z = z; s.r = r; s.h = h; s.k = k; s.behind = behind; s.n = k * r * h / Math.max(d * d, .1); C.hot.push(s); };
  const mover = (o, box, n, still = 0) => { let q = keep.get(o); if (!q) { if (keep.size > 40) keep.clear(); keep.set(o, q = { o, box, still, n: 0 }); } q.still = still; q.n = n; C.movers.push(q); };
  const boxOf = K => { let b = boxes.get(K); if (!b) { const q = K.box; boxes.set(K, b = { c: [0, q.top / 2, (q.z0 + q.z1) / 2], h: [q.x + .15, q.top / 2 + .1, (q.z1 - q.z0) / 2 + .15] }); } return b; }, FLY = { c: [0, .02, 0], h: [.34, .16, .34] };
  return { step(P) {
    const e = (ctx.eyes || ctx.camera).position, level = G.quality; C.lens.shiny = 0; C.movers.length = C.hot.length = 0; used = 0;
    if (level > 0 && C.lens.blur > 0 && !(G.view.ads > .01)) { // light level: no streaks of things
      for (const v of ctx.vehicles?.list || []) { if (!v.K?.box || !v.root.visible) continue; if (P.vehicle === v) { mover(v.root, boxOf(v.K), 1e9, 1); continue; } const s = Math.abs(v.speed); if (s < 2.5) continue; const d = hyp(v.pos.x - e.x, v.pos.z - e.z); if (d < 90) mover(v.root, boxOf(v.K), s * 4 / (d + 1)); }
      for (const m of ctx.drones?.list || []) { const s = m.vel ? hyp(m.vel.x, m.vel.y, m.vel.z) : 0; if (s < 3 || !m.g?.visible) continue; const d = hyp(m.pos.x - e.x, m.pos.y - e.y, m.pos.z - e.z); if (d < 45) mover(m.g, FLY, s / (d + 1)); }
      if (C.movers.length > 4) { C.movers.sort((a, b) => b.n - a.n); C.movers.length = 4; }
    }
    for (const h of own) if (h.k > .02) C.hot.push(Object.assign(h, { n: h.k * h.r * h.h / Math.max(1, (h.x - e.x) ** 2 + (h.z - e.z) ** 2) }));
    const B = ctx.matter?.fields?.blazes; if (B) for (let i = 0; i < B.length && i < 6; i++) { const b = B[i], d = hyp(b.x - e.x, b.z - e.z); if (d < 90) spot(b.x, b.y + .1, b.z, b.r + .25, 1 + b.height * 2.4, Math.min(3.2, .55 * b.kw ** .36), d, b.r + .3); }
    for (const v of ctx.vehicles?.list || []) { if (v.root.visible && hyp(v.pos.x - e.x, v.pos.z - e.z) < 70) C.lens.shiny = 1; if (!v.running || v.electric || v.K?.trailer || !v.root.visible) continue; const d = hyp(v.pos.x - e.x, v.pos.z - e.z); if (d > 40 || P.vehicle === v) continue; const q = v.K.exhaust, box = v.K.box; P3.set(q?.x ?? .62, q?.y ?? .3, q?.z ?? box.z1 - .1).applyMatrix4(v.root.matrixWorld); spot(P3.x, P3.y, P3.z, .16, .75, .8 + (v.load || 0) * 1.2, d); }
    // your own barrel after many rounds: thin air over it, in the line of sight
    const g = P.gun, u = g?.userData, m = u?.hot > .25 && u.sockets?.muzzle; if (m && P.seen !== 'behind') { m.getWorldPosition ? m.getWorldPosition(P3) : P3.set(0, 0, -.5).applyMatrix4(g.matrixWorld); spot(P3.x, P3.y, P3.z, .035, .17, (u.hot - .25) * .55, .7); }
    if (C.hot.length > 4) { C.hot.sort((a, b) => b.n - a.n); C.hot.length = 4; }
  } };
}
