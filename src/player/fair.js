// No cheating by view (setting "fair"): from behind, the camera hangs beside your head and looks round corners you cannot see round. Whoever only the camera sees fades out within a quarter of a second,
// unless you know of him: your own eyes had him in the last seconds, he is marked, he is close or talking or walking loudly near you, or he has just fired. Alive people only; the dead and things stay.
// fade is dithered in the shader (people.js FADE); at the end he and what he carries leave the picture (layers), shadow too, but stay where they are for every shot and every sense.
const KEEP = 4, NEAR = 3.2, LOUD = 13, FAR = 95, clamp = x => x < 0 ? 0 : x > 1 ? 1 : x;
export function createFair(P, ctx) {
  const S = new Map(), F = { hidden: 0, cost: 0, why: u => S.get(u)?.why }; let turn = 0, was = false;
  const gone = (u, s, on) => { if (s.gone === on) return; s.gone = on; u.person.root.traverse(o => { if (on) { o.userData.lay ??= o.layers.mask; o.layers.mask = 0; } else if (o.userData.lay !== undefined) { o.layers.mask = o.userData.lay; delete o.userData.lay; } }); };
  const free = (u, s) => { if (u.person) { u.person.fade = 0; gone(u, s, false); } S.delete(u); };
  F.clear = () => { for (const [u, s] of S) free(u, s); F.hidden = 0; };
  // do your own eyes reach him? head, chest, and half a step to the side you lean
  const sees = (u, W, e) => { const y = u.y + (u.lying ? .3 : 1.62), low = u.y + (u.lying ? .2 : 1.05); return W.sight(e.x, e.y, e.z, u.x, y, u.z) < .9 || W.sight(e.x, e.y, e.z, u.x, low, u.z) < .9; };
  const know = (u, s, B, e, now) => {
    const d = Math.hypot(u.x - P.pos.x, u.z - P.pos.z); if (d < NEAR) return 'near'; if (d > FAR) return 'far'; if (u.tagged) return 'marked'; if (s.heard > now) return 'heard'; if (now - (u.talkT ?? -99) < 3 && d < 22) return 'heard';
    if ((u.speed || Math.hypot(u.out?.moveX || 0, u.out?.moveZ || 0)) > .5 && d < LOUD * (1 - .5 * clamp(ctx.state?.wind?.strength || 0))) return 'heard'; if (sees(u, B.world, e)) { s.seen = now; return 'seen'; } return now - s.seen < KEEP ? 'seen before' : '';
  };
  F.step = dt => {
    const on = P.seen === 'behind' && P.alive && ctx.settings?.fair !== false && !P.vehicle && !P.camOff, B = ctx.brain; if (!on || !B?.world?.sight) { if (was) F.clear(); was = false; return; } const t0 = performance.now(), L = B.units, e = ctx.eyes.position, now = B.B?.clock ?? ctx.time ?? 0;
    // three of them each frame; when the view has just changed, all at once
    const n = was ? Math.min(3, L.length) : L.length; for (let k = 0; k < n; k++) { const u = L[turn++ % L.length]; if (!u.person || !u.K?.person) continue; let s = S.get(u); if (!u.alive || u.asleep) { if (s) free(u, s); continue; } if (!s) S.set(u, s = { seen: -99, heard: -99, why: '', k: 0, gone: false }); const w = know(u, s, B, e, now); if (!was && !w) s.k = 1; s.why = w; }
    was = true; F.hidden = 0; for (const [u, s] of S) { if (!u.person || !u.alive) { free(u, s); continue; } const to = s.why ? 0 : 1; if (s.k !== to) s.k = to ? Math.min(1, s.k + dt / .3) : Math.max(0, s.k - dt / .16); u.person.fade = s.k; gone(u, s, s.k >= 1); if (s.gone) F.hidden++; } F.cost = F.cost * .95 + (performance.now() - t0) * .05;
  };
  ctx.events?.on?.('shot', d => { const p = d?.pos; if (!p) return; for (const [u, s] of S) if (Math.hypot(u.x - p.x, u.z - p.z) < 2.5) s.heard = (ctx.brain?.B?.clock ?? 0) + 3; });
  return F;
}
