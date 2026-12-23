// What lies over a dug hole. As long as it holds, nobody sees that there is a hole: people and machines plan their way over it and stand on it (brain/world.js asks M.lidAt).
// It bears what beams of that stuff, that thickness and that length bear. Whoever is heavier breaks through, is hurt by the height, and sits in the hole until he has climbed out.
// Nothing here knows a recipe: sticks and leaves break under a man, a few planks carry him, a door carries him and not the van.
import { V, Q, clamp, qrot, qirot } from './math.js';
import { wpos, wquat, halfY } from './things.js';
const A = V(), B = V(), C = V(), E = V(), q_ = Q(), AX = [V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)], RING = [[0, 0], [.5, 0], [-.5, 0], [0, .5], [0, -.5]], DOWN = V(0, -1, 0);
export function createPits(M) {
  const lids = M.lids = [], K = {}; let tick = 0;
  const plane = (h, x, z) => h.y0 + (x - h.x) * h.gx + (z - h.z) * h.gz;
  // The ground as it was, to be asked before it is dug.
  K.was = (x, z, r) => { const e = r * 1.3, H = M.height; return { y0: (H(x + e, z) + H(x - e, z) + H(x, z + e) + H(x, z - e)) / 4, gx: (H(x + e, z) - H(x - e, z)) / 2 / e, gz: (H(x, z + e) - H(x, z - e)) / 2 / e }; };
  // The height somebody believes in and stands on: y is what the ground itself says there.
  M.lidAt = (x, z, y) => { for (let i = 0; i < lids.length; i++) { const h = lids[i], dx = x - h.x, dz = z - h.z; if (dx * dx + dz * dz < h.r * h.r * 1.5) return Math.max(y, plane(h, x, z)); } return y; };
  // The parts at rest near the level of the ground that lie over this point.
  function over(h, x, z, pad, out = []) {
    out.length = 0; const y = plane(h, x, z), go = b => { if (!b.fixed && b.awake || b.gone) return; for (const p of b.parts) {
      if (p.gone || !p.body || p.thing?.held) continue; wpos(p, A); if (Math.abs(A.y - y) > p.size[1] / 2 + .5) continue; wquat(p, q_); B.x = x - A.x; B.y = 0; B.z = z - A.z; qirot(C, q_, B); if (Math.abs(C.x) > p.size[0] / 2 + pad || Math.abs(C.y) > p.size[1] / 2 + pad || Math.abs(C.z) > p.size[2] / 2 + pad) continue; out.push(p);
    } };
    M.things.statics.about(x, z, .3, go); M.things.bodies.about(x, z, .3, go); return out;
  }
  // N that one beam holds in the middle of the hole: 4 W sigma / span, W = b h2 / 6 (six tenths of that when it is round), of what is left of it.
  function bears(p, h) {
    const i = p.axis ?? (p.size[0] >= p.size[1] && p.size[0] >= p.size[2] ? 0 : p.size[1] >= p.size[2] ? 1 : 2), a = (i + 1) % 3, b = (i + 2) % 3; wquat(p, q_); qrot(E, q_, AX[a]); const up = Math.abs(E.y) > .7, H = up ? p.size[a] : p.size[b], W = Math.min(.5, up ? p.size[b] : p.size[a]);
    return 4 * (p.mat.bend || 0) * 1e6 * W * H * H / 6 * (p.shape === 'pipe' ? .35 : ['cylinder', 'stick', 'log', 'capsule'].includes(p.shape) ? .59 : 1) / Math.max(.4, Math.min(p.size[i], h.r * 2)) * clamp((p.hp ?? 1) / (p.hp0 || 1));
  }
  const list = [], strength = (h, x, z) => { let n = 0; for (const p of over(h, x, z, .18, list)) n += bears(p, h); return n; };
  function through(h, a, x, z) {
    const L = over(h, x, z, .3).slice(), t = L[0]?.thing || null, y0 = plane(h, x, z), at = V(x, y0, z); for (const p of L) if (!p.gone && p.body) { M.things.hit({ thing: p.thing, part: p, point: at, dir: DOWN, energy: (p.hp0 || 50) * 1.5 + 60, kind: 'blunt', by: a }); if (!p.gone && p.body?.fixed) M.things.loosen(p); }
    const i = lids.indexOf(h); if (i >= 0) lids.splice(i, 1); h.open = true; M.changed(h.x, h.z, h.r + 1); M.noise?.(x, y0, z, 34, 'crack', a); if (t && !t.gone) M.emit(t, 'caught', a, {}); M.ctx.events?.emit?.('matter:pit', { who: a.ref || a, x, z });
    if (a.kind === 'player' || a.kind === 'vehicle') return;                  // his own legs, or its own wheels, do the falling
    const deep = y0 - M.height(x, z); if (deep < .6) return; if (a.ref) a.ref.falls = .5; const J = (a.mass || 80) * 9.81 * Math.max(0, deep - .9) * .18; /* the legs take most of a fall into soft earth */ M.rules.later({ clock: Math.sqrt(deep / 4.9) }, () => { if (a.gone || a.state?.alive === false) return; if (J > 1) a.hit?.({ kind: 'blunt', energy: J, zone: 'leg', part: 'leg', dir: DOWN, point: a.pos(V()) }); M.fit.pin(a, null, { why: 'pit', holds: deep > 1.1 ? 60 * (a.kind === 'person' || a.kind === 'guard' ? 24 : 80) : 180 }); }, null);
  }
  K.step = () => {
    tick++; const all = M.holes; if (!all?.length) { lids.length = 0; return; }
    if (tick % 30 === 0) for (let i = Math.max(0, all.length - 60); i < all.length; i++) { const h = all[i]; if (!(h.depth >= .8) || !(h.r >= .45) || h.y0 === undefined) continue; const k = lids.indexOf(h), shut = RING.every(([u, v]) => over(h, h.x + u * h.r, h.z + v * h.r, .22, list).length > 0) && plane(h, h.x, h.z) - M.height(h.x, h.z) > .6; if (shut && k < 0) lids.push(h); else if (!shut && k >= 0) lids.splice(k, 1); else continue; M.changed(h.x, h.z, h.r + 1); }
    for (let i = lids.length; i--;) if (!all.includes(lids[i])) lids.splice(i, 1);
    if (!lids.length || tick % 6) return;
    for (const h of lids.slice()) for (const a of M.actors.actors) { if (a.gone || a.state?.flying) continue; a.pos(E); const x = E.x, z = E.z, dx = x - h.x, dz = z - h.z; if (dx * dx + dz * dz > h.r * h.r * .6 || Math.abs(E.y - plane(h, x, z)) > .7) continue; if ((a.mass || 0) * 9.81 * 1.3 > strength(h, x, z)) { through(h, a, x, z); break; } }
  };
  return K;
}
