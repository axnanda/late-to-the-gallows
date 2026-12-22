// Everything you can do where you stand. Each system adds a function that says what it offers now; the best one is on E.
//   offer {id, name:'Pull the fuse', hold: seconds (0 = at once), rank 0..10, ok, why, run(), tick(k, dt), noise, pose, at:{x,y,z}, done:'word in the note'}
// PLAYER's P.offers takes the same functions; as long as it is not there, this file chooses and shows the prompt.
import { MINE } from '../woods-jobs.js';
export function createHands(ctx, M) {
  const { input, hud, camera } = ctx, P = ctx.player, list = [], H = { list, k: 0, cur: null, get theirs() { return !!P.offers?.add; }, near: [] };
  // PLAYER wants every field said; here most of them have a usual value.
  const full = r => { if (!r) return null; const l = (Array.isArray(r) ? r : [r]).filter(Boolean); for (const o of l) { o.ok = o.ok !== false; o.hold ||= 0; o.rank ??= 5; o.why ||= ''; } return l; };
  H.add = f => { if (P.offers?.add) P.offers.add(p => full(f(p))); else list.push(f); return f; };
  const low = s => s[0].toLowerCase() + s.slice(1), D = q => Math.hypot(q.x - P.pos.x, q.z - P.pos.z);
  // Offers are ordered by rank, then by what you look at, then by distance.
  // What the things themselves offer (verbs written as data): until PLAYER's hands ask MATTER directly, only those the mission put there.
  // PLAYER's hands ask the things themselves; then this only helps with thin things (a stake, a tripod) that the exact ray misses.
  const mine = o => o.verb && ((o.self || o.target)?.tags?.has?.('job') || MINE.has(o.verb.mod?.id || o.verb.mod));
  function things(all, help) { const X = ctx.matter?.verbs; if (!X?.look || P.vehicle || M.phase !== 'play') return; if (help && (X.now || X.list?.some(mine))) return; const old = X.list, A = help ? ctx.matter.lang.aim() : null, was = A && { ...A }; let L = help ? [] : X.look();
    if (!L.some(mine)) { let t = null, best = .8; const e = ctx.matter.eye, f = ctx.matter.fwd; for (const q of [...(M.jobs?.things || []), M.jobs?.pole]) { if (!q || q.gone || !q.parts?.length) continue; const p = q.pos(), d = Math.hypot(p.x - e.x, p.z - e.z); if (d > 2.6) continue; const k = d < .4 ? .9 : ((p.x - e.x) * f.x + (p.z - e.z) * f.z) / d / (Math.hypot(f.x, f.z) || 1); if (k > best) { best = k; t = q; } } if (t) { const a = ctx.matter.lang.aim(); a.thing = t; a.part = t.parts[0]; a.dist = 1; L = X.look(); } }
    for (const o of L) { const t = o.self || o.target; if (!t || !mine(o)) continue; const q = t.pos?.() || P.pos; all.push({ id: 'm:' + o.id + (t.uid || ''), name: o.name, hold: o.hold, ok: o.ok, why: o.why, rank: 7, at: { x: q.x, z: q.z }, noise: o.verb.noise, run() { X.do(o.id, t); } }); } if (help) { Object.assign(A, was); X.list = old; } }
  if (P.offers?.add) P.offers.add(() => { const all = []; things(all, true); return full(all); });
  function gather() { const all = H.near; all.length = 0; things(all); for (const f of list) { const r = f(P); if (r) for (const o of Array.isArray(r) ? r : [r]) if (o) all.push(o); } const yx = -Math.sin(P.yaw), yz = -Math.cos(P.yaw); for (const o of all) { const a = o.at, d = a ? D(a) : 0; o.score = (o.rank ?? 5) + (o.ok === false ? -4 : 0) + (a && d > .3 ? ((a.x - P.pos.x) * yx + (a.z - P.pos.z) * yz) / d * 1.4 : .6) - d * .15 + (H.cur && H.cur.id === o.id ? .8 : 0); } return all.sort((a, b) => b.score - a.score); }
  H.stop = () => { if (H.cur?.stop && H.k > 0) H.cur.stop(); H.cur = null; H.k = 0; };
  H.step = dt => {
    if (H.theirs) return; let text = ''; const o = P.alive && !M.deck ? gather()[0] : null; if (!o || o.id !== H.cur?.id) H.stop(); H.cur = o || null;
    if (o) { const why = o.ok === false ? o.why || 'Not now' : ''; if (why) { H.k = 0; text = `E|${o.name}: ${low(why)}`; }
      else if (!o.hold) { text = 'E|' + o.name; if (input.hit('use')) { H.cur = null; hud.prompt(''); input.nearUse = false; input.flush(); o.run(); return; } }
      else { if (input.is('use')) { H.k += dt / o.hold; o.tick?.(Math.min(1, H.k), dt); if (H.k >= 1) { H.k = 0; H.cur = null; o.run(); } } else H.k = Math.max(0, H.k - dt * 1.5); text = `E|Hold: ${low(o.name)}`; } }
    hud.prompt(text, H.k); input.nearUse = !!text;
  };
  return H;
}
