// WARDEN's services on the farm, as matter: who has power, who is linked, what happens when a post, a wire, a guy or a rack goes.
// It only reports: 'net:fibre' 'net:mast' 'power:gen' 'power:line' 'server' {on, by, hard}. What follows from that is the mission's business.
import { LINES, GUYS } from './layout.js';
import { V } from '../matter/math.js';
import { wpos } from '../matter/things.js';
const STATE = {
  line0: { source: 20000, on: true, link: true }, genset: { source: 12000, on: false, litres: 140, liquid: 'fuel', runsOn: 'fuel' }, fueltank: { litres: 650, liquid: 'fuel' }, server: { watts: 3000, on: true, link: false, needsLink: true }, trailer: { watts: 2400, on: true, needsLink: true }, mast: { watts: 600, on: true, antenna: 2600, mast: 18, needsLink: true },
  dockbarn: { watts: 1200, on: true }, dockshed: { watts: 1200, on: true }, booth: { watts: 300, on: true, needsLink: true }, barn: { watts: 200, on: true }, house: { watts: 300, on: true }, shed: { watts: 100, on: true },
};
const NEED = { genset: { engine: 1, alternator: 1, tank: .6, radiator: .5, panel: .5 }, server: null, mast: null };
export function createLayer(ctx, F) {
  const M = ctx.matter, T = F.things, L = { on: { fibre: true, mast: true, gen: true, line: true, server: true }, spans: [], guys: [], standing: true }, A = V(), B = V();
  const world = (t, p) => { const b = t.home, c = Math.cos(b.yaw), s = Math.sin(b.yaw); return { x: b.x + p[0] * c + p[2] * s, y: b.y + p[1], z: b.z - p[0] * s + p[2] * c }; };
  const by = t => t?.by && t.by !== 'world' ? (t.by === ctx.player || t.by === 'you' ? 'you' : t.by) : undefined, tell = (id, on, o = {}) => ctx.events?.emit(id, { on, ...o });
  // ---- wires
  // the last pole of PLACES' line along the west road; it is put up some seconds after us
  let pole = null; const poleEnd = () => { const S = ctx.places?.wires?.spans?.filter(s => s.A?.id === 'line0' && s.line === 'farm') || []; if (S.length < 2) return null; if (!pole || pole.gone) { pole = null; for (const t of M.things.things.values()) if (t.id === 'line_pole0' || t.bp?.id === 'line_pole0') { pole = t; break; } } return pole && { t: pole, at: k => { const s = S.find(q => (q.kind === 'fibre') === !!k) || S[0]; return { x: s.a.x ?? s.a[0], y: s.a.y ?? s.a[1], z: s.a.z ?? s.a[2] }; } }; };
  const end = e => { const [id, ...p] = Array.isArray(e) ? e : [e]; if (id === '@pole') return poleEnd() || {}; return { t: T[id], p: p.length ? p : null }; };
  function span(r) { const a = end(r.from), b = end(r.to); if (!a.t || !b.t || a.t.gone || b.t.gone) return; const side = k => k ? .45 : -.45, at = (e, k) => e.at ? e.at(k) : world(e.t, e.p ? [e.p[0] + (k ? .18 : 0), e.p[1], e.p[2]] : [side(k), 5.79, -.13]); r.links = r.links?.filter(l => !l.cut) || []; for (const [k, type] of [[0, 'power'], [1, 'data']]) { if (!r.has[k] || r.links.some(l => (l.data || 'power') === type)) continue; const p = at(a, k), q = at(b, k), d = Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z), l = M.rope({ of: a.t, at: p }, { of: b.t, at: q }, { type: 'wire', data: type, length: d * (d > 40 ? 1.004 : 1.012), holds: 1400, d: k ? .009 : .014, owner: a.t }); if (l) r.links.push(l); } }
  // ---- the mast
  const foot = []; let top = null, topY = 0, vital = {}, low = [];
  function rig() {
    const m = T.mast; if (!m) return; L.standing = true; L.guys.length = 0; const w = m.home; GUYS.forEach((g, i) => { const x = w.x + Math.cos(g) * 8, z = w.z + Math.sin(g) * 8, y = ctx.terrain.height(x, z); if (!foot[i] || foot[i].gone) { foot[i] = M.spawn(F.bp.guyfoot, { x, z, y, yaw: Math.PI / 2 - g, quiet: true, by: 'world' }); if (foot[i]) { foot[i].keep = true; foot[i].farm = { id: 'guyfoot' + i }; } } for (const h of [6.2, 12.2, 17.2]) { const p = { x: w.x + Math.cos(g) * .22, y: w.y + h, z: w.z + Math.sin(g) * .22 }, q = { x, y: y + .5, z }, l = foot[i] && M.rope({ of: m, at: p }, { of: foot[i], at: q }, { type: 'rope', mat: 'wire', d: .012, length: Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) * 1.003, holds: 9000, owner: foot[i] }); if (l) L.guys.push({ l, i }); } });
    top = m.parts.filter(p => p.tags?.has('antenna')).sort((a, b) => wpos(b, B).y - wpos(a, A).y)[0]; topY = top ? wpos(top, A).y : 0; low = m.parts.filter(p => p.tags?.has('leg') && wpos(p, A).y < w.y + 3.4);
  }
  // Let it go: everything above the block becomes one body that leans over towards (x, z).
  L.fell = (dx, dz, who, hard) => { const m = T.mast; if (!m || !L.standing) return; L.standing = false; if (who) m.by = who; const b = m.parts.find(p => p.tags?.has('leg'))?.body; if (!b) return; const n = Math.hypot(dx, dz) || 1;
    // the leads and the shape of the ground turn it aside from the server box: that one is taken by hand
    if (T.server && !T.server.gone && !hard) { const h = T.server.home, a0 = Math.atan2(h.z - m.home.z, h.x - m.home.x), a1 = Math.atan2(dz, dx), d = Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0)); if (Math.abs(d) < 1.05) { const a = a0 + (d < 0 ? -1.05 : 1.05); dx = Math.cos(a) * n; dz = Math.sin(a) * n; } }
    if (b.fixed) { const P = b.parts.filter(p => p.thing === m && !p.anchor && !p.tags?.has('base')), S = new Set(P); for (const p of P) for (const q of p.bonds.slice()) if (!S.has(q.other(p))) M.things.breakBond(q, false); if (P.length) M.things.detach(P, b, { keep: true }); } const r = m.parts.find(p => p.tags?.has('leg') && p.body && !p.body.fixed)?.body; if (r?.rb) { const k = r.mass * 1.1; r.rb.wakeUp(); wpos(top?.gone || top?.body !== r ? r.parts[0] : top, A); r.rb.applyImpulseAtPoint({ x: dx / n * k, y: 0, z: dz / n * k }, { x: A.x, y: A.y, z: A.z }, true); } M.noise?.(m.home.x, m.home.y + 6, m.home.z, 260, 'creak', m.by); };
  // ---- what a thing needs to work
  const count = id => { const t = T[id]; vital[id] = t ? t.parts.filter(p => p.tags?.has('vital')).map(p => ({ p, w: NEED[id] ? Object.entries(NEED[id]).find(([k]) => p.tags.has(k))?.[1] ?? .3 : 1 })) : []; vital[id].sum = NEED[id] ? 1 : vital[id].reduce((s, q) => s + q.w, 0) || 1; };
  const harm = id => { let s = 0; for (const { p, w } of vital[id] || []) s += w * (p.gone || !p.body || p.thing !== T[id] ? 1 : Math.max(0, Math.min(1, 1 - p.hp / p.hp0))) ; return s / (vital[id]?.sum || 1); };
  L.harm = harm;
  // Hurt machines die of less than their weight in iron: a round through the radiator, the panel, a server.
  const HP = { radiator: 260, panel: 160, tank: 900, engine: 5000, alternator: 2600 }, frail = id => { for (const { p } of vital[id]) { const h = id === 'genset' ? HP[Object.keys(HP).find(k => p.tags.has(k))] : id === 'server' ? 110 : 320; if (h && h < p.hp0) p.hp = p.hp0 = h; } if (id === 'server' && !T.server.firm) { T.server.firm = true; for (const p of T.server.parts) for (const b of p.bonds) if (!b.firm) { b.firm = true; b.hp *= 40; } } };        // the box holds together: what kills a server is what goes into it
  L.join = () => { const J = (type, a, b) => T[a] && T[b] && M.nets.join(type, T[a], T[b]); J('power', 'shed', 'dockshed'); J('power', 'barn', 'dockbarn'); J('power', 'house', 'ell'); };
  L.start = () => { for (const k in L.stood || {}) delete L.stood[k]; for (const id in STATE) { const t = T[id]; if (t) { Object.assign(t.state, STATE[id]); t.state.signal = id; } } L.spans = [...LINES.runs, ['line0', '@pole', 1, 1]].map(([from, to, p, f]) => ({ from, to, has: [p, f], links: [] })); L.feed = L.spans.at(-1); for (const r of L.spans) span(r); L.join(); rig(); for (const id in NEED) { count(id); if (T[id]) frail(id); } L.wired = true; L.on = { fibre: true, mast: true, gen: true, line: true, server: true }; t = 1; };
  // MATTER was reset around us: PLACES' pole goes and comes back, the span to it is hung up again without anybody noticing.
  L.again = () => { const f = L.feed; if (!f) return; for (const l of f.links || []) if (!l.cut) M.things.cutLink(l); f.links = []; f.off = null; pole = null; feedT = 1; };
  // Mended by their technician, or a new game: hang up again what fell.
  L.mend = id => { if (L.feed) L.feed.off = null; for (const r of L.spans) span(r); if (id === 'fibre') L.on.fibre = true; if (id === 'line' && T.line0 && !T.line0.gone) { T.line0.state.on = true; L.on.line = true; } };
  // Something stands before the two fans of the server box, or a blanket hangs there: MISSION lets it run hot. Whoever comes to clear it pushes the thing aside.
  let ventT = 2, stale = false; const vents = Y => {
    const h = T.server.home, c = Math.cos(h.yaw), s = Math.sin(h.yaw), at = (x, y, z) => ({ x: h.x + x * c + z * s, y: h.y + y, z: h.z - x * s + z * c }); let n = 0; const what = new Set(); for (const z of [-.42, .42]) for (const [u, v] of [[0, 0], [.2, .2], [-.2, .2], [.2, -.2], [-.2, -.2]]) { const q = at(-3.75, 1.5 + v, z + u), r = M.ray(q.x, q.y, q.z, -c, 0, s, .5); if (r && r.thing && r.thing !== T.server) { n++; what.add(r.thing); } }
    M.things.near(at(-3.85, 1.45, 0), .6, p => { if (p.shape === 'cloth' && p.thing !== T.server && !what.has(p.thing)) { n += 7; what.add(p.thing); } }); const on = n >= 7; if (!on) stale = false; if (Y.server.covered && !on || on && !stale && !Y.server.covered) Y.cover(on, on ? by([...what][0]) || 'you' : 'you'); L.before = what;
  };
  ctx.events?.on?.('server:vents', e => { if (e.on && e.by === 'them' && L.before) { stale = true; const h = T.server.home; for (const t of L.before) { const b = t.parts?.[0]?.body; if (b && !b.fixed && b.rb) { const k = b.mass * 2.2; b.rb.wakeUp(); b.rb.applyImpulse({ x: -Math.cos(h.yaw) * k, y: k * .3, z: Math.sin(h.yaw) * k }, true); } } } });
  let t = 1, feedT = 0; const net = type => M.net(type);
  // Whoever plays quietly must be able to finish: their own bullets and bombs mark the server box but never kill what stands in it. Only the player's do, and fire, and the crowbar.
  let calm = 0; const theirs = b => !!b && !['you', 'player', 'world', 'mod'].includes(b) && b.kind !== 'player' && (!ctx.player || b !== ctx.player && b.ref !== ctx.player);
  M.listen?.('hit', (t, o, d) => { const p = d?.part; if (t && t === T.server && p && !p.gone && theirs(d.by) && p.tags?.has('vital')) p.hp += d.energy * (1 + p.char); });
  M.listen?.('explosion', (x, o, d) => { const h = T.server?.home; if (h && d && L.on.server && theirs(d.by) && Math.hypot(d.x - h.x, d.z - h.z) < 14) calm = 4; });
  // WORLD: what has a switch has `on`, and a wish may throw it (power farm_mast off). The mission is told like of any other hand; what cannot be, goes back.
  const SW = { line0: ['line', 'power:line'], genset: ['gen', 'power:gen'], mast: ['mast', 'net:mast'], server: ['server', 'server'] }, stood = L.stood = {};
  const thrown = Y => { for (const id in SW) { const t = T[id], [k, sig] = SW[id], real = () => id === 'genset' ? Y.power.gen === 'running' : Y.is(k); if (!t || t.gone) continue; if (stood[id] !== undefined && !!t.state.on !== stood[id] && !!t.state.on !== real()) tell(sig, !!t.state.on, { by: by(t) || 'you' }); t.state.on = stood[id] = real(); } };
  L.update = dt => {
    if ((t -= dt) > 0) return; t = .4; const Y = ctx.mission?.layers, P = Y?.power; if (Y?.is) thrown(Y);
    if (T.line0 && P && L.on.line) T.line0.state.on = P.line !== false; if (T.genset) T.genset.state.on = P ? P.gen === 'running' : false;
    // the generator
    if (L.on.gen && T.genset && harm('genset') >= 1) { L.on.gen = false; T.genset.state.source = 0; tell('power:gen', false, { hard: true, by: by(T.genset) }); F.site?.lost?.('generator'); }
    if (calm && !--calm && vital.server?.some(q => !q.p.gone && q.p.thing === T.server)) count('server');       // what a bomb of theirs shook out of the racks is not missed
    if (L.on.server && !calm && T.server && harm('server') > .34) { L.on.server = false; tell('server', false, { hard: true, by: by(T.server) }); F.site?.lost?.('server'); }
    if (Y?.cover && L.on.server && T.server && !T.server.gone && (ventT -= .4) < 0) { ventT = 2; vents(Y); }
    // the span from the road comes down, or is cut: no line, no fibre
    const feed = L.feed; let glass = true; if (feed) { if (!feed.links?.length && !feed.off && (feedT -= .4) < 0) { feedT = 3; span(feed); } for (const l of feed.links || []) if (l.cut || l.a?.gone || l.b?.gone) { if (l.data === 'data') glass = false; else if (L.on.line && T.line0) { L.on.line = false; T.line0.state.on = false; tell('power:line', false, { by: by(T.line0) }); } } if (feed.off?.includes('d')) glass = false; }
    // the main switch or the head post
    if (L.on.line && T.line0 && (T.line0.gone || !T.line0.parts.some(p => p.tags?.has('mainswitch') && p.body?.fixed))) { L.on.line = false; if (!T.line0.gone) T.line0.state.on = false; tell('power:line', false, { by: by(T.line0) }); }
    // the fibre from the valley: splice box to server box
    if (T.server && T.line0) { const up = glass && !T.line0.gone && T.line0.parts.some(p => p.tags?.has('splice') && !p.gone && p.body?.fixed) && net('data').connected(T.line0, T.server); if (up !== L.on.fibre) { L.on.fibre = up; tell('net:fibre', up, { by: by(T.line0) }); } }
    // the mast: its guys, its feet, its aerials, its lead to the server
    const m = T.mast; if (m && !m.gone && L.standing) { const n = [0, 0, 0]; for (const g of L.guys) if (!g.l.cut && !g.l.a.gone && !g.l.b.gone) n[g.i]++; const legs = low.filter(p => !p.gone && p.body?.fixed).length; let i = n.findIndex(v => v === 0); if (i < 0 && n.filter(v => v < 2).length > 1) i = n.indexOf(Math.min(...n)); if (i >= 0) L.fell(-Math.cos(GUYS[i]), -Math.sin(GUYS[i]), m.by); else if (legs < 2) { const w = ctx.state?.wind || { x: 1, z: .3 }; L.fell(w.x || .4, w.z || .3, m.by); } }
    if (m && L.on.mast) { const high = top && !top.gone && top.body && wpos(top, A).y > topY - 2.5, wired = !T.server || T.server.gone || net('data').connected(m, T.server); if (!high && L.standing) { L.standing = false; } if (!high || harm('mast') > .45) { L.on.mast = false; tell('net:mast', false, { hard: true, by: by(m) }); F.site?.lost?.('relay'); } else if (wired !== (L.wired ?? true)) { L.wired = wired; tell('net:mast', wired, { by: by(m) }); } }
  };
  L.reset = () => { for (const r of L.spans) for (const l of r.links || []) if (!l.cut) M.things.cutLink?.(l); for (const g of L.guys) if (!g.l.cut) M.things.cutLink?.(g.l); };
  L.load = o => { for (const c of o.cut || []) { if (c[0] === 'g') { const g = L.guys[+c.slice(1)]; if (g) M.things.cutLink(g.l); continue; } const r = L.spans[parseInt(c)], k = c.endsWith('d') ? 'data' : 'power'; if (r && r === L.feed && !r.links?.length) { r.off = (r.off || '') + c.slice(-1); continue; } for (const l of r?.links || []) if ((l.data || 'power') === k && !l.cut) M.things.cutLink(l); } Object.assign(L.on, o.on); if (!L.on.mast) { L.standing = false; if (T.mast) { const P = T.mast.parts.filter(p => !p.anchor && p.body?.fixed); if (P.length && P.length < T.mast.whole * .6) F.keeper.pluck(P); } } if (!L.on.gen && T.genset) T.genset.state.source = 0; t = .4; };
  L.lit = id => { const t = T[id]; return !!t && !t.gone && (t.state.powered !== undefined ? !!t.state.powered : ctx.site?.power !== false); };
  ctx.events?.on?.('layer', e => { if (e.on) L.mend(e.id); });
  return L;
}
