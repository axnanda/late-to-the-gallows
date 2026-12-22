// Remembers what kind of evening it was: for the dossier (habits WARDEN will have an answer to) and for the story on the end card. Only listens.
const D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export function createWatch(ctx, M) {
  const ev = ctx.events, P = ctx.player, W = { shots: 0, last: null, fixes: 0, fixT: -99, first: null, line: false, gen: false }, use = (k, n) => M.dossier.use(k, n), play = () => M.phase === 'play' && !M.loading, S = () => M.story; let tick = 0, once = new Set();
  const one = (k, f) => { if (once.has(k)) return; once.add(k); f(); };
  W.reset = () => { once = new Set(); W.last = null; W.fixes = 0; W.fixT = -99; W.shots = 0; W.line = W.gen = false; };
  ev.on('fired', e => { if (!play()) return; W.shots++; W.last = { t: M.time, x: P.pos.x, z: P.pos.z, id: e.id }; });
  const name = u => u.who || u.name;
  ev.on('unitDown', e => { if (!play()) return; const u = e.unit, d = D(u, P.pos), mine = W.last && M.time - W.last.t < 1.2 && !u.asleep; if (u.K?.fixed) return; if (u.K?.person) { if (mine && d > 150) { use('long'); S().add('kill', `You shot ${name(u)} from ${Math.round(d / 10) * 10} metres`, P.pos, { big: d > 300 }); } else if (!mine && d < 3) { use('close'); S().add('down', `You put ${name(u)} to sleep`, u); } else if (mine) S().add('kill', `You shot ${name(u)}`, u); } else if (mine) S().add('machine', { hunter: 'You shot a hunter down', uav: 'You shot the big bird down', sentry: 'You stopped the sentry', dog: 'You stopped the four-legged one', humanoid: 'You stopped a walker' }[u.kind] || 'You broke a machine', u, { big: u.kind !== 'hunter' }); });
  ev.on('takedown', e => { if (play() && e.on && (e.k ?? 1) >= 1) { use('close'); S().add('down', `You put ${name(e.unit)} to sleep`, e.unit); } });
  ev.on('fix', f => { if (!play() || f.cause === 'eyes' || f.by === 'eyes') return; if (M.time - W.fixT > 20) { W.fixes++; W.fixT = M.time; use('radio'); } });
  ev.on('radioMode', () => 0); ev.on('warned', e => { if (!play()) return; use('orange'); S().add('warned', e.n > 1 ? 'He walked you off the land' : '"Posted land. Turn around."', P.pos, { big: e.n === 1 }); if (e.n === 1) ctx.hud?.note?.('He takes you for a hunter. Turn round and go.', 5); });
  // One of them wants to see your licence. Three quiet seconds and you are a hunter who took a wrong turn.
  ev.on('papers', e => { if (!play()) return; const H = ctx.hud; if (e.asked) { H?.note?.('Stand still. Gun down.', 5); H?.keys?.([[ctx.input?.label?.('holster') || 'H', 'put the gun away'], ['', 'stand still for three seconds']], 6); } else if (e.ok) { H?.note?.('He takes you for a hunter.', 4); S().add('papers', 'You showed your licence', P.pos); } else H?.note?.('You walked away from him.', 4); });
  ev.on('coverBlown', e => { if (play()) { S().add('cover', `They saw through the orange vest: ${e.why}`, P.pos, { big: true }); ctx.hud?.note?.('They know you are no hunter.', 4); } });
  ev.on('layer', e => { if (!play() || e.on || e.by !== 'you') return; if (e.id === 'line') W.line = true; if (e.id === 'gen') W.gen = true; if (W.line && W.gen) one('dark', () => use('dark')); });
  ev.on('bigShot', () => 0); ev.on('why', w => { if (!play()) return; one('why' + Math.floor(M.time / 10), () => S().add('why', w.text, P.pos)); });
  ev.on('alert', d => { if (!play()) return; if (d.level >= 3) one('hunt', () => S().add('alert', 'The whole farm came for you', P.pos, { big: true })); else if (d.level === 0 && once.has('hunt') && !once.has('lost')) one('lost', () => S().add('lost', 'They lost you', P.pos)); });
  ev.on('reinforce', () => { if (play() && M.layers.trucks) S().add('trucks', 'Trucks came up the west road', { x: -300, z: 380 }, { big: true }); });
  ev.on('explosion', e => { if (play() && e.power >= 1 && (e.by === 'you' || e.by === 'player' || e.by === P)) S().add('blast', 'You blew something up', e, { every: .02 }); });
  ev.on('body:wounded', e => { if (play()) S().add('hurt', e.say ? e.say.replace(/\.$/, '') : `You were hit${e.zone ? ' in the ' + ({ armL: 'left arm', armR: 'right arm', legL: 'left leg', legR: 'right leg' }[e.zone] || e.zone) : ''}`, P.pos, { every: .01 }); });
  // Until BRAIN says why in its own words ('why'), one honest line from the meter.
  let told = -99, theirs = false; ev.on('why', w => { if (!w.mine) theirs = true; }); ev.on('alert', d => { if (!play() || theirs || d.level < 2 || M.time - told < 10) return; told = M.time; const B = ctx.brain, m = B.meter || {}, who = m.who, r = who ? Math.max(1, Math.round(D(who, P.pos))) : 0, c = m.cause || m.why || 'eyes', far = r ? ` from ${r} m` : '', run = P.vehicle ? ' You came by car.' : (P.speed || 0) > 3 ? ' You were running.' : (P.stance || 0) < .3 ? ' You were standing.' : '';
    ev.emit('why', { mine: true, cause: c, text: { eyes: `Seen${far}.${run}`, camera: `A camera saw you${r ? `, ${r} m` : ''}.`, heat: `Seen warm${far}. No roof over you.`, thermal: `Seen warm${far}. No roof over you.`, sound: `Heard you${r ? `, ${r} m` : ''}.`, radio: 'Your radio gave them a bearing.', dark: 'Somebody stopped answering.', body: 'They found one of theirs.' }[c] || `They know somebody is here.` }); });
  W.update = dt => {
    if ((tick -= dt) > 0) return; tick = 1; const s = ctx.site.plan, d = D(P.pos, s), h = ctx.clock.hour, sg = ctx.signal; if (P.vehicle && d < 160 && Math.abs(P.vehicle.speed) > 3) one('wheels', () => { use('wheels'); S().add('wheels', 'You came on wheels', P.pos); });
    if (d < 130 && (h > 18.25 || h < 6)) one('night', () => use('night')); if (d < 260 && (ctx.kit?.now?.cold?.sheet || (sg?.mud || 0) > .2 || (ctx.kit?.S?.foil ?? null) !== null || sg?.on?.has('suit'))) one('heat', () => use('heat')); if (d < 75) one('in', () => S().add('in', 'You were inside the fence', P.pos, { big: true }));
    if (ctx.site.gate?.broken) one('gate', () => S().add('gate', 'You drove through the barrier', ctx.site.gate.x === undefined ? P.pos : ctx.site.gate, { big: true })); const b = ctx.places?.at?.(P.pos.x, P.pos.z); if (b?.name && d > 120) one('p' + b.id, () => S().add('place', `You came by the ${b.name.replace(/^the /i, '').toLowerCase()}`, P.pos));
  };
  return W;
}
