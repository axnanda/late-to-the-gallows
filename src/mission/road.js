// Cutting them off. Help comes up the west road, over the covered bridge, through the Narrows and past the brook. Any of these can be made impassable:
//   the beaver dam goes (a blast, the 20, or a bar and patience): half a minute later the brook takes the road out at (-408,356), and roars for three minutes;
//   the bridge comes down; the Narrows are blocked. The trucks then stop where the road ends, and the men walk the rest.
//   layers.road = { x, z, how } once it is cut       R.breach(by)     R.offers() for the hands
const D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const ROADS = { flood: { x: -408, z: 356, walk: 330 }, narrows: { x: -505, z: 347, r: 6.5, power: 1.4, walk: 430, news: 'You shut the Narrows' }, bridge: { x: -808, z: 420, r: 9, power: 1.8, walk: 730, news: 'You dropped the covered bridge' } }, DAM = [[-350, 240], [-338, 268], [-327, 296]];
const PRY = 22;                                                           // seconds at each of three places (PLAYTEST: it was 40: two minutes of holding one key, in the open, under the big bird)
export function createRoad(ctx, M) {
  const R = { pry: [0, 0, 0], hits: 0, dam: true, flood: -1 }, ev = ctx.events, L = M.layers, play = () => M.phase === 'play' && !M.loading, mine = b => b === 'you' || b === 'player' || b === ctx.player;
  const line = () => { const m = ctx.land?.plan?.pond?.dam; return m?.length > 2 ? [m[Math.floor(m.length * .2)], m[m.length >> 1], m[Math.floor(m.length * .8)]] : DAM; }, spots = () => line().map(p => ({ x: p[0], z: p[1] }));
  const toDam = q => { const P = ctx.land?.plan?.pond?.dam || DAM; let m = 1e9; for (let i = 0; i < P.length - 1; i++) { const [ax, az] = P[i], [bx, bz] = P[i + 1], dx = bx - ax, dz = bz - az, t = Math.min(1, Math.max(0, ((q.x - ax) * dx + (q.z - az) * dz) / (dx * dx + dz * dz || 1))); m = Math.min(m, Math.hypot(ax + dx * t - q.x, az + dz * t - q.z)); } return m; };
  const deck = gone => { const s = ctx.land?.spans?.find?.(s => s.kind === 'bridge' && D(s, ROADS.bridge) < 60); if (s) s.gone = gone; };
  R.cut = (how, by) => { if (L.road && how !== 'flood') return; const q = ROADS[how]; if (L.road?.how === how) return; L.road = { x: q.x, z: q.z, how }; if (how === 'bridge') deck(true); ev.emit('road:cut', { ...q, how, by }); if (how !== 'flood') { M.story.add('road', q.news, q, { big: true }); ctx.hud?.note?.('No truck gets through there now. They will have to walk.', 5); ctx.brain?.noise?.({ x: q.x, y: ctx.terrain.height(q.x, q.z), z: q.z, kind: 'collapse', loud: 260 }); } else if (play()) ctx.hud?.note?.('The west road is gone. Nobody drives in or out.', 5); M.checkpoint?.(); };
  R.breach = (by = 'you') => { if (!R.dam) return false; R.dam = false; const q = spots()[1]; if (!ctx.water?.breach?.(by)) ev.emit('dam:broken', { by, x: q.x, z: q.z, plain: true }); return true; };
  ev.on('dam:broken', e => { if (R.flood >= 0) return; R.dam = false; R.flood = 34; if (!play()) return; M.story.add('dam', mine(e.by) ? 'You let the beaver pond go' : 'The beaver dam broke', e.x === undefined ? spots()[1] : e, { big: true }); ctx.hud?.note?.('The pond is going. For three minutes the brook covers every sound you make near it.', 6);
    const p = spots()[1], s = ctx.audio?.source?.('dam', 'dam', { x: p.x, y: ctx.terrain.height(p.x, p.z), z: p.z }, { r: 320, gain: 1 }); R.sound = s || null; });
  ev.on('road:washed', () => { R.flood = 0; R.cut('flood'); });
  ev.on('explosion', e => { if (!play()) return; const p = e.power || 0; if (R.dam && p >= 1 && toDam(e) < 4 + p) R.breach(e.by); for (const k of ['narrows', 'bridge']) if (p >= ROADS[k].power && D(e, ROADS[k]) < ROADS[k].r) R.cut(k, e.by); });
  ev.on('impact', e => { if (play() && R.dam && (e.id === 'at20' || e.id === 'fifty') && e.pos && toDam(e.pos) < 3.2 && (R.hits += e.id === 'at20' ? 1 : .6) >= 3) R.breach(e.by); });
  // A tree across the road at the Narrows does it too: the forest says where one came to lie.
  ev.on('tree:down', e => { const q = ROADS.narrows; if (play() && !L.road && (e.r || .1) > .11 && D(e, q) < 14) R.cut('narrows', e.by); });
  R.offers = () => { if (!R.dam || !play()) return null; const P = ctx.player.pos, S = spots(); for (const [i, q] of S.entries()) { if (R.pry[i] >= 1 || D(q, P) > 3.4) continue; const left = Math.ceil((1 - R.pry[i]) * PRY); return { id: 'pry' + i, name: R.pry[i] > 0 ? 'Pull more sticks out of the dam' : 'Pull the dam apart', hold: left, rank: 5, at: q, noise: 9, pose: 'pull', tick(k, dt) { R.pry[i] = Math.min(1, R.pry[i] + dt / PRY); }, run() { R.pry[i] = 1; const n = R.pry.filter(v => v >= 1).length; if (n >= 3) R.breach('you'); else ctx.hud?.note?.(`Water runs through. ${n === 1 ? 'Two more places' : 'One more place'} like this and it goes.`, 5); } }; } return null; };
  // A truck on its way: does the road end in front of it?
  R.stops = v => { const q = L.road; return !!q && D(v.pos, q) < 17 && v.pos.x < q.x + 6; };
  R.update = dt => { if (R.flood > 0 && (R.flood -= dt) <= 0) { R.flood = 0; R.cut('flood'); R.roar = 150; } if (R.roar > 0 && (R.roar -= dt) <= 0) { R.sound?.stop?.(); R.sound = null; } };
  R.reset = () => { R.pry = [0, 0, 0]; R.hits = 0; R.dam = true; R.flood = -1; R.roar = 0; R.sound?.stop?.(); R.sound = null; deck(false); }; R.save = () => ({ pry: [...R.pry], hits: R.hits, dam: R.dam, flood: R.flood }); R.load = d => { if (d) { Object.assign(R, { ...d, pry: [...d.pry] }); if (!R.dam) ctx.water?.breach?.('load'); } deck(L.road?.how === 'bridge'); };
  return R;
}
