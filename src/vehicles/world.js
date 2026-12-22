// What a vehicle can ask of the world. createWorld(ctx) answers from the terrain, the forest and the farm; when ctx.matter is there it adds everything loose
// (planks, logs, wrecks, barrels) and puts the vehicle's body into the shared physics world. Tests pass their own small ctx.
import { SURF } from './specs.js';
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, hyp = Math.hypot, sin = Math.sin;
const STEPS = [-1, -.74, -.48, -.23, 0, .23, .48, .74, 1], ys = new Float64Array(9), on = Array(9).fill(null);
// Small bumps that no map holds: the same everywhere on every run, so tests repeat.
const bumps = (x, z) => sin(x * 2.9 + z * 1.7) * sin(z * 3.7 - x * .8) * .55 + sin(x * 7.1 + 1) * sin(z * 6.3) * .30 + sin(x * 15.7 + z * 5.1) * sin(z * 13.9 - x * 3.3) * .15;

export function createWorld(ctx) {
  const T = () => ctx.terrain, lows = [], tmp = [0, 0];
  const W = {
    wet: 0, frost: 0, things: null, fell: null, gone: new Set(),
    // Height of whatever you would stand on.
    ground(x, z) { let h = T()?.height ? T().height(x, z) : 0; const f = ctx.site?.floor?.(x, z); if (f !== undefined && f !== null && f > h) h = f; return h; },
    surface(x, z, y) { const f = ctx.site?.floor?.(x, z), t = T(); if (f !== undefined && f !== null && f > -1e8 && t?.height && f > t.height(x, z) + .02) return 'wood'; if (ctx.water?.depth?.(x, z) > .06) return 'water'; const s = t?.surface?.(x, z) || 'road'; return SURF[s] ? s : 'leaves'; },
    // Solid round things near a vehicle, split into those a wheel can climb and those that stop it.
    near(S, r) {
      const L = S.lowList ||= [], D = S.solidList ||= []; L.length = D.length = 0; lows.length = 0; const x = S.p.x, z = S.p.z; ctx.forest?.solids?.(x, z, r, lows); ctx.site?.solids?.(x, z, r, lows);
      for (const s of lows) { const id = s.x.toFixed(2) + ',' + s.z.toFixed(2); if (W.gone.has(id)) continue; const g = s.base ?? W.ground(s.x, s.z), top = s.top ?? g + 9, o = { x: s.x, z: s.z, r: s.r, hx: s.hx, hz: s.hz, yaw: s.yaw, g, top, kind: s.kind || 'wood', soft: !!s.soft, id }; if (!o.soft && o.hx === undefined && top - g < .54) { o.h = top - g; if (o.h > .03) L.push(o); } else D.push(o); }
    },
    // Ground including low stones, for one vehicle.
    over(S, x, z, slack = 0) { let h = W.ground(x, z); const L = S.lowList; if (L) for (let i = 0; i < L.length; i++) { const s = L[i], dx = x - s.x, dz = z - s.z, R = s.r + slack, d = dx * dx + dz * dz; if (d < R * R) h = Math.max(h, s.g + s.h * Math.sqrt(1 - d / (R * R))); } return h; },
    // Where one wheel meets the ground: the nearest point of the ground's profile to the hub, so a tyre bridges ruts and climbs stones.
    probe(k, H, fx, fz, r, S) {
      const Q = SURF[k.s] || SURF.road, slack = k.tw * .35, dig = k.dig; let best = 1e9, bs = 0, by = 0; const V = Math.abs(k.Vx); if ((k.ask = (k.ask || 0) - 1) <= 0) { k.ask = 5 + k.i; k.s = W.surface(H.x, H.z, H.y); }
      let j = 0; if (Q.wash && T()?.road) { const o = T().road(H.x, H.z, tmp); if (Math.abs(o[0]) < 3) { const a = clamp((V - 1.5) / 4); if (a > 0) j = sin(o[1] * 10.1 + k.side * .5) * Q.wash * a * clamp(sin(o[1] * .093) * 1.6 + sin(o[1] * .031 + 1) * .8 + .1); } }
      for (let i = 0; i < 9; i++) { const s = STEPS[i] * r, x = H.x + fx * s, z = H.z + fz * s; ys[i] = W.over(S, x, z, slack) - dig; on[i] = null; } let who = null, some = false, seg = 4, part = 0; if (W.things && S.close) for (let i = 0; i < 9; i++) { const s = STEPS[i] * r, t = W.things(S, H.x + fx * s, H.z + fz * s, H.y + .04, k); if (t && t.h > ys[i]) { ys[i] = t.h; on[i] = t.o; some = true; } }
      const b = bumps(H.x, H.z) * Q.rough + j; if (ys[4] > H.y - .02) { best = Math.max(.02, H.y - ys[4]); bs = 0; by = ys[4]; } else for (let i = 0; i < 8; i++) { const s0 = STEPS[i] * r, ds = STEPS[i + 1] * r - s0, dy = ys[i + 1] - ys[i], t = clamp(-(s0 * ds + (ys[i] - H.y) * dy) / (ds * ds + dy * dy)), s = s0 + ds * t, y = ys[i] + dy * t, d = hyp(s, H.y - y); if (d < best) { best = d; bs = s; by = y; seg = i; part = t; } }
      if (some) { const a = on[seg], b = on[seg + 1] || (seg === 7 ? on[8] : null); who = ys[4] > H.y - .02 ? on[4] : part < .5 ? a || (part > .1 ? b : null) : b || (part < .9 ? a : null); }   // JOINS: the thing under the point where the tyre really touches, not any thing in front of it
      const deep = ys[4] > H.y - .02; let ns = deep ? 0 : -bs / best, ny = deep ? 1 : (H.y - by) / best; const rx = -fz, rz = fx, a = k.tw * .55, px = H.x + fx * bs, pz = H.z + fz * bs, gl = clamp((W.over(S, px + rx * a, pz + rz * a, 0) - W.over(S, px - rx * a, pz - rz * a, 0)) / (2 * a), -1.2, 1.2), q = 1 / Math.sqrt(1 + gl * gl * ny * ny);
      k.d = r - (deep ? H.y - ys[4] : best * q) + b; k.n.x = (fx * ns - rx * gl * ny) * q; k.n.y = ny * q; k.n.z = (fz * ns - rz * gl * ny) * q; k.P.x = px; k.P.y = by; k.P.z = pz; k.gv = null; k.who = null;
      if (who && k.d > -.02) { k.who = who; const p = who.kind === 'part' ? who : who.parts?.[0], b = p?.body; k.s = p?.mat?.style === 'dent' ? 'metal' : SURF[p?.mat?.id] ? p.mat.id : 'wood'; k.ask = 1; if (b?.rb && !b.fixed) { const v = b.rb.velocityAtPoint?.(k.P) || b.rb.linvel(); k.gv = v; } }
    },
  };
  return W;
}
