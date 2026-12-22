// Waiting it out: in the van, under a roof, on a bed of boughs. Time runs, the shift changes, night falls. It is never free: the van may be found, and whoever comes near wakes you.
//   R.offers(P) for the hands   R.update(dt)   R.van {hot, found, men}   R.places what counts as a place to wait here
import { clockText, lasting } from '../clock.js';
import { rng, hash } from './seed.js';
const D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export function createRest(ctx, M) {
  const P = ctx.player, K = ctx.clock, ev = ctx.events, R = { van: { hot: 0, found: false, men: [] }, still: 0, here: null }; let tick = 0, rand = Math.random, share = 0, asked = null;
  const B = () => ctx.brain, close = r => B().units.find(u => u.alive && !u.asleep && !u.gone && !u.K.fixed && !u.K.fly && D(u, P.pos) < r);
  K.checks.push(() => { if (M.phase !== 'play') return { why: 'no', text: 'Not now.' }; if (B().phase !== 'calm' || B().alert >= 2) return { why: 'seen', text: 'Not while they are looking for you.' }; if (close(25)) return { why: 'near', text: 'Somebody is too close.' }; const b = ctx.body; if (b?.bleeding > .05 || b?.leaking) return { why: 'hurt', text: 'Not while you are bleeding.' }; return null; });
  R.reset = () => { R.van = { hot: 600, found: false, men: [] }; R.still = 0; R.here = null; share = 0; rand = rng(hash(M.seed + ':van')); };
  // On the road everybody who drives by sees it. Under trees hardly anybody does.
  const seen = v => { /* once they know its plates they look for it */ return ((ctx.terrain.roadDist?.(v.pos.x, v.pos.z) ?? 9) < 5 ? .12 : .03) * (M.dossier?.data.plate ? 1.7 : 1); };
  // Where you can wait: the van, a bed, a roof that is not theirs.
  function place() {
    if (ctx.brain?.phase === 'contact' || (ctx.brain?.alert || 0) > 2) return null;                       // nobody sits it out while they shoot at him
    if (P.vehicle) return P.vehicle === M.van && Math.abs(P.vehicle.speed) < .3 ? { id: 'van', name: 'Wait in the van', in: true, rank: 2 } : null; const v = M.van, d = D(v.pos, P.pos); if (d < 3.6 && v.health > 0 && (P.speed || 0) < .4) return { id: 'van', name: 'Wait in the van', at: { x: v.pos.x, z: v.pos.z }, rank: 2.5 }; if (D(ctx.site.plan, P.pos) < 90) return null;
    const T = ctx.matter; if (T?.query) { try { const b = T.query({ what: '#bed', near: P.pos, r: 2.2, limit: 1 })[0]; if (b) { const q = b.pos?.() || P.pos; return { id: 'bed', name: 'Lie down and wait', at: { x: q.x, z: q.z }, rank: 4, warm: true }; } } catch { /* no beds here */ } }
    if (R.still > 1.5 && (P.crouch > .4 || P.stance > .4 || P.prone > .4)) { const c = T?.climate?.({ x: P.pos.x, y: P.pos.y + .9, z: P.pos.z }); if ((c?.roof || 0) > .6 || (c?.shelter || 0) > .55 || ctx.places?.at?.(P.pos.x, P.pos.z)?.roof) return { id: 'roof', name: 'Wait here', rank: 3 }; } return null;
  }
  const next = h => [18, 0, 6].reduce((m, q) => ((q - h) % 24 + 24) % 24 < ((m - h) % 24 + 24) % 24 && ((q - h) % 24 + 24) % 24 > .02 ? q : m, h < 5.98 ? 6 : h < 17.98 ? 18 : 0);
  function list() {
    const h = K.hour, L = [], add = (name, to, extra = '') => { const s = ((to - h) % 24 + 24) % 24; if (s > .05) L.push({ name, note: `${clockText(to)}, ${lasting(s)}${extra}`, run: () => go({ to }) }); }; if (h > 9 && h < 18.1) add('Until it is dark', 18.4); const n = next(h); add('Until their shift changes', (n + .02) % 24); L.push({ name: 'One hour', note: clockText((h + 1) % 24), run: () => go({ hours: 1 }) }); if (h > 17 || h < .1) add('Until after midnight', .15, ', fewer men'); if (h > 19 || h < 6) add('Until first light', 6.4); return L.slice(0, 5);
  }
  function go(q) { asked = { from: K.t ?? 0, men: B().units.filter(u => u.alive && u.K.person).length, where: R.here?.id }; if (K.skip({ ...q, why: R.here?.id || 'wait' }) === false) { ctx.hud?.note?.(K.refused || 'Not now.', 3); asked = null; } }
  const offer = o => ({ id: 'rest:' + o.id, name: o.name, at: o.at, hold: 0, rank: o.rank ?? 3, run() { R.here = o; const no = K.checks.map(f => f()).find(Boolean); if (no) { ctx.hud?.note?.(no.text, 3); return; } ctx.hud.choose(o.id === 'van' ? 'Wait in the van' : 'Wait here', list(), { text: `It is ${clockText(K.hour)}. ${o.id === 'van' ? 'Whoever walks by finds you in it.' : R.van.found ? '' : 'The van stands where you left it.'}` }); } });
  R.offers = () => { if (M.drone || K.skipping) return null; const p = place(); return p ? offer(p) : null; };
  // The van has blankets and a heater, a bed has covers. Out in the open the body does what it does: two hours at five degrees and the cold wakes you.
  const snug = () => { const b = ctx.body, c = b?.temp; if ((asked ? R.here?.id === 'van' || R.here?.warm : P.vehicle && !P.vehicle.K?.open || P.laid /* WORLD: a wish that lets time pass is as warm as the place where you sit */) && c < 36.8) b.warm?.(Math.min(.3, 36.8 - c)); };
  ev.on('clock:leap', d => { if (M.phase !== 'play') return; snug(); const s = d.seconds || 30; R.van.hot = Math.max(0, R.van.hot - s / 4); const v = M.van; if (R.van.found || !v?.root.visible || v.health <= 0) return; share += seen(v) * s / 3600; if (rand() < seen(v) * s / 3600) find(); });
  ev.on('clock:skip', d => { if (d.on || !asked || M.phase !== 'play') return; const a = asked; asked = null; if (d.hours > .3) { const n = B().units.filter(u => u.alive && u.K.person).length; M.story?.add?.('wait', `You waited until ${clockText(K.hour)}`, P.pos); if (d.woke === 'max' && n < a.men) ctx.hud?.note?.(`${['', 'One', 'Two', 'Three', 'Four', 'Five'][a.men - n] || 'Some'} of them ${a.men - n > 1 ? 'have' : 'has'} gone in for the night.`, 4); } });
  // They find the van: a light on in it, and two men in the dark beside it.
  function find() {
    const v = M.van, V = R.van; V.found = V.ever = true; const you = P.vehicle === v || D(P.pos, v.pos) < 6; ev.emit('radio', { who: 'WARDEN', text: 'Vehicle that does not belong here. Two of you, stay with it. No lamps.' }); M.story?.add?.('why', 'They found the van.', v.pos, { big: true }); v.dome?.(true);
    const L = B().units.filter(u => u.alive && !u.asleep && !u.gone && u.kind === 'guard' && !u.inside && !u.woods).sort((a, b) => D(a, v.pos) - D(b, v.pos)).slice(0, 2); for (const [i, u] of L.entries()) { const s = Math.sin(v.yaw), c = Math.cos(v.yaw), x = v.pos.x + (i ? 5.5 : -4.5) * c + 3 * s, z = v.pos.z - (i ? 5.5 : -4.5) * s + 3 * c; if (u.pair) { u.pair.pair = null; u.pair.trail = false; u.pair = null; u.trail = false; } u.route = null; u.post = { x, z, yaw: Math.atan2(-(v.pos.x - x), -(v.pos.z - z)) }; u.job = null; if (K.skipping || ctx.matter?.skipping) { const k = you ? 34 : 0; u.x = x + k * c; u.z = z - k * s; u.path = null; } u.atVan = true; u.lamp = 0; V.men.push(u.id); }
  }
  R.find = find;
  R.update = dt => { const s = P.speed || 0; R.still = s < .15 && !P.vehicle ? R.still + dt : 0; if (P.vehicle === M.van) { R.van.hot = 600; if (R.van.found && M.time > 5) { R.van.found = false; M.van.dome?.(false); } } else R.van.hot = Math.max(0, R.van.hot - dt); if ((tick -= dt) > 0) return; tick = 5; const v = M.van, near = B().units.find(u => u.alive && !u.asleep && u.K.person && !u.woods && !u.atVan && D(u, v.pos) < 26); if (near && !R.van.found && D(P.pos, v.pos) > 12 && v.root.visible && v.health > 0 && rand() < (seen(v) > .1 ? .5 : .1)) find(); };
  R.save = () => ({ hot: Math.round(R.van.hot), found: R.van.found, ever: !!R.van.ever, men: R.van.men }); R.load = d => { if (d) R.van = { hot: d.hot, found: d.found, ever: d.ever, men: d.men || [] }; };
  return R;
}
