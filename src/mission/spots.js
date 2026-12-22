// What stands in the woods already, built by places.js: the fuse pole on the west road, the nest, the repeater, the box in the camp. This file gives them their verbs and
// notices when they go, by whatever means. Where places.js has nothing (yet), woods-jobs.js puts simpler ones of its own.
const D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export function createSpots(ctx, M) {
  const S = {}, ev = ctx.events, P = () => ctx.player.pos, L = M.layers, seen = new Map(); let tick = 0;
  const at = S.at = k => ctx.places?.spots?.[k]?.[0] || null, thing = (id, q) => { const p = ctx.places?.get?.(q.place); return p?.things?.find?.(t => t.id === id) || p?.loose?.find?.(t => (t.th || t).id === id)?.th || null; };
  S.has = id => ({ nest: () => !!at('nest'), repeater: () => !!at('repeater'), stash: () => !!at('stash'), pole: () => !!at('fuse') }[id]?.() || false);
  // Somebody else says that a wire is dead: the layers hear it, once.
  const wire = (k, name) => ev.on(name, e => { if (!e || e.on !== false || !L.is(k) || M.loading) return; if (M.phase === 'play') L.cut(k, e.by === 'you' || e.by === 'player' || e.by === ctx.player ? 'you' : e.by || 'break', !!e.hard); }); wire('line', 'power:line'); wire('fibre', 'net:fibre');
  // Their repair at the pole puts the real things back, too.
  ev.on('layer', e => { if (!e.on || !S.has('pole')) return; const F = ctx.places.life; if (e.id === 'line') F?.fuse?.(true, 'crew'); if (e.id === 'fibre') F?.splice?.(true, 'crew'); });
  const gone = (t, n) => !t || t.gone || t.parts.length < n * .5 || t.state?.powered === false;
  S.reset = () => seen.clear();
  S.update = dt => { if ((tick -= dt) > 0 || M.phase !== 'play') return; tick = .5; if (!M.jobs) return;
    for (const id of ['nest', 'repeater']) { const j = M.jobs.list.find(j => j.id === id), q = at(id); if (!j || j.done || !q || D(q, P()) > 220) continue; const t = thing(q.thing, q), f = q.feed ? thing(q.feed, q) : null, was = seen.get(id); if (!was) { if (t && t.parts.length) seen.set(id, { n: t.parts.length, f: f?.parts.length || 0 }); continue; } const p = ctx.places.get(q.place); if (p && p.loaded === false) continue; if (gone(t, was.n) || was.f && (gone(f, was.f) || f.state?.on === false)) M.jobs.finish(id); } };
  S.offers = () => {
    const f = at('fuse'), s = at('splice'), n = at('nest'), r = at('repeater'), b = at('stash'), out = [], life = ctx.places?.life;
    if (f && D(f, P()) < 2.2 && L.power.line) out.push({ id: 'fuse', name: 'Pull the fuse', at: f, hold: 3, rank: 6.5, pose: 'work', run() { life?.fuse?.(false, 'you'); if (L.is('line')) L.cut('line', 'you'); ctx.audio?.play?.('ui_off'); ctx.hud?.note?.(/* PLAYTEST: 'dead' is a word too, and he should hear what the dark is good for */ L.power.gen !== 'dead' ? 'The west line is dead. In ten seconds the generator in their shed takes over.' : 'The farm is dark. The mast lives six more minutes on its battery.', 5); } });
    if (s && D(s, P()) < 2.2 && L.fibre.on) out.push({ id: 'splice', name: 'Cut the fibre', at: s, hold: 3, rank: 6, pose: 'work', run() { life?.splice?.(false, 'you'); if (L.is('fibre')) L.cut('fibre', 'you'); ctx.audio?.play?.('zip'); ctx.hud?.note?.('Their outside line is cut. No help, and nothing of tonight gets out.', 5); } });
    for (const [id, q, name, say] of [['nest', n, 'Stop the generator', 4], ['repeater', r, 'Cut the feed', 3]]) { const j = q && M.jobs?.list.find(j => j.id === id); if (!j || j.done) continue; const t = q.feed && thing(q.feed, q), p = (t?.pos ? t.pos() : null) || q; if (Math.hypot(p.x - P().x, p.z - P().z) > 2.2 || Math.abs(p.y - ctx.player.pos.y - .8) > 1.8) continue; out.push({ id: 'job:' + id, name, at: p, hold: say, rank: 6, pose: 'work', noise: 6, run() { if (t?.state) t.state.on = false; ctx.matter?.nets?.stale?.(); M.jobs.finish(id); } }); }
    if (b && !life?.emptied && D(b, P()) < 1.9 && Math.abs(b.y - ctx.player.pos.y) < 1.6) out.push({ id: 'stash', name: 'Go through the old box', at: b, hold: 2, rank: 6, pose: 'pickup', run() { const l = ctx.places.search?.('you') || life?.search?.('you'); if (M.jobs?.list.some(j => j.id === 'stash')) M.jobs.finish('stash'); else if (l) ctx.hud?.note?.('Old things, dry and useful.', 4); } });
    return out.length ? out : null;
  };
  return S;
}
