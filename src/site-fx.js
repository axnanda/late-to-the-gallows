// Smoke, sparks and bursts for WARDEN's machines and buildings (ctx.enemyFx). EFFECTS: the calls are the old ones; the pool, the light and the draws are in src/fx/engine.js.
import { engine, SMOKE } from './fx/engine.js'; import { recipes } from './fx/recipes.js';
export function createFx(ctx) {
  const E = recipes(engine(ctx), ctx), R = Math.random;
  return {
    engine: E, puff(x, y, z, o = {}) { const c = o.c || [.08, .08, .08]; E.put(SMOKE, x, y, z, { vx: o.vx || 0, vy: o.vy ?? 1, vz: o.vz || 0, v: o.v || 0, r: (o.r || .3) * 1.15, grow: (o.grow ?? .7) * 1.1, a: Math.min(1, (o.a ?? .5) * 1.1), life: o.life || 2, c: o.hot ? [.05, .046, .042] : c, hot: o.hot ? 1.3 * o.hot : 0, cool: 3.5, drag: 1.6, rise: .55, wind: .8, er: .5, in: .08, f0: o.hot ? R() * 5 : 6 + R() * 10 }); },
    sparks(x, y, z, n = 12, dx = 0, dy = 1, dz = 0, speed = 6) { E.sparks(x, y, z, dx, dy, dz, Math.floor(n * .4 + R()), speed, { life: .5, wide: 1.3 }); },
    // a machine blowing up: the same blast as everywhere, small
    burst(x, y, z, size = 1) { E.blast({ x, y, z }, Math.max(.05, size ** 3 * .35), .9, 10 * size); },
    update(dt) { E.tick('site', dt); },
  };
}
// One effects pool per game, whoever asks first.
export const fxFor = ctx => ctx.enemyFx ||= createFx(ctx);
