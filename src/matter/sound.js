// Sounds that go on for a while: what slides, what rolls, a tree on its way down. Knocks, breaking, fire and blasts are heard by src/audio by itself.
import { SHAPES } from './shapes.js';
import { clamp, dist2 } from './math.js';
export function createSound(M) {
  const { ctx } = M, near = [], trees = []; let t = 0;
  M.listen('fell', thing => { const h = thing.parts.reduce((m, p) => m + (/log/.test(p.id || '') ? Math.max(...p.size) : 0), 0) * 1.35; trees.push({ thing, h, t: 0, stage: 0 }); const p = thing.pos(); ctx.audio?.tree?.('crack', { x: p.x, y: p.y, z: p.z }, h); });
  return {
    update(dt) {
      const A = ctx.audio; if (!A) return; for (let i = trees.length; i--;) {
        const q = trees[i], b = q.thing.main; q.t += dt; if (q.thing.gone || !b || q.t > 12) { trees.splice(i, 1); continue; } const w = Math.hypot(b.w.x, b.w.z), at = b.c;
        if (q.stage === 0 && (w > .35 || q.t > 1.6)) { q.stage = 1; A.tree?.('fall', at, q.h); } else if (q.stage === 1) { q.top = Math.max(q.top || 0, w); if (q.top > .3 && w < q.top * .55 && at.y - M.height(at.x, at.z) < q.h * .3) { q.stage = 2; A.tree?.('land', at, q.h); M.noise(at.x, at.y, at.z, 200, 'tree', q.thing.by); trees.splice(i, 1); } }
      }
      if (!A.scrape || (t = (t + 1) % 3)) return; near.length = 0; const E = M.eye; for (const b of M.things.bodies) {
        if (!b.awake || b.mass < 2.5) continue; const v = b.v, h = Math.hypot(v.x, v.z); if (h < .3 || h > 16 || Math.abs(v.y) > .5 + h * .7) continue; const d = dist2(b.c, E); if (d > 900) continue; if (b.c.y - M.height(b.c.x, b.c.z) > b.rad * .8 + .06) continue; near.push([d / (b.mass + 5), b, h]);
      }
      near.sort((a, b) => a[0] - b[0]); for (let i = 0; i < near.length && i < 3; i++) {
        const [, b, h] = near[i], p = b.parts[0], th = p?.thing; if (!th) continue; const r = b.parts.length < 4 && SHAPES[p.shape]?.round ? Math.min(...p.size) / 2 : 0, spin = Math.hypot(b.w.x, b.w.y, b.w.z), o = { id: th.uid, load: clamp(b.mass / 120, .1, 1), mat2: ctx.terrain?.surface?.(b.c.x, b.c.z) || 'dirt' }; if (r && spin * r > h * .5) A.roll?.(p.mat.id, h, b.c, o); else A.scrape(p.mat.id, h, b.c, o);
      }
    }, reset() { trees.length = 0; },
  };
}
