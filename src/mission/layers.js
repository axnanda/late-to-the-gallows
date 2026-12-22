// What WARDEN stands on: power, fibre, mast, server. Plain state machines, no scene, so node can test them.
// Whoever breaks (or mends) one of them says so on ctx.events and nothing else is needed. on: works or not. by: 'you', 'tree', 'blast', a name, or a thing.
//   'power:line'  {on, by}   the wire down the west road          'power:gen'  {on, by}   the generator runs / does not
//   'net:fibre'   {on, by}   the splice box on the fuse pole      'net:mast'   {on, by}   the shared picture
//   'server'      {on, by}   the box by the mast                  add hard:true when nobody can mend it tonight
// Read:  L.power {line, gen:'ready|running|dead', on, start}  L.fibre.on  L.mast {on, standing, battery s}  L.server {on, slow, heat 0..1, covered}
//        L.blind (nobody shares what he sees)   L.remembers (what you do tonight reaches the dossier)   L.trucks (help can be called)   L.road (where the west road ends, or null)
// Do:    L.cut(what, by, hard)  L.mend(what, by)  L.cover(on, by)   what: line gen fibre mast server
export const SPOTS = { pole: { x: -397, z: 363 } };                       // fuse and splice box hang on the same pole
export const GEN_START = 10, BATTERY = 360, HEAT_SLOW = 240, HEAT_STOP = 480, NOTICE = 40, REPAIR = { line: 45, fibre: 30, gen: 40, vents: 15, mast: 12, server: 12 };
const SIGNAL = { line: 'power:line', gen: 'power:gen', fibre: 'net:fibre', mast: 'net:mast', server: 'server' };
export function createLayers(ctx = {}, o = {}) {
  const ev = ctx.events, L = { faults: [], spots: { ...SPOTS, ...o.spots }, log: [] }, clamp = v => v < 0 ? 0 : v > 1 ? 1 : v; let t = 0;
  L.reset = () => { L.power = { line: true, gen: 'ready', on: true, start: 0, hard: false }; L.fibre = { on: true, hard: false }; L.mast = { on: true, standing: true, battery: BATTERY, full: BATTERY }; L.server = { on: true, slow: false, heat: 0, covered: false, drive: true }; L.faults.length = 0; L.log.length = 0; L.road = null; t = 0; drive(); return L; };
  Object.defineProperties(L, { blind: { get: () => !L.mast.on || !L.server.on }, remembers: { get: () => L.fibre.on }, trucks: { get: () => L.fibre.on }, broken: { get: () => ['line', 'gen', 'fibre', 'mast', 'server'].filter(k => !L.is(k)) } });
  L.is = k => k === 'line' ? L.power.line : k === 'gen' ? L.power.gen !== 'dead' : k === 'fibre' ? L.fibre.on : k === 'mast' ? L.mast.on : L.server.on;
  const emit = (n, d) => ev?.emit?.(n, d), fault = (k, hard) => { if (!L.faults.some(f => f.k === k)) L.faults.push({ k, at: t, hard: !!hard, work: 0, sent: false }); }, clear = k => { const i = L.faults.findIndex(f => f.k === k); if (i >= 0) L.faults.splice(i, 1); };
  const word = (k, on, by) => { L.log.push({ t, k, on, by: by && typeof by === 'object' ? by.name || by.id || 'something' : by || '' }); emit('layer', { id: k, on, by }); };
  // Light or dark: the only place where the farm's power is switched.
  function drive() { const P = L.power, on = P.line || P.gen === 'running'; if (on !== P.on) { P.on = on; L.onPower?.(on); emit('layer:power', { on }); } else L.onPower?.(on, true); }
  function set(k, on, by, hard) {
    const P = L.power, W = L.mast, S = L.server;
    if (k === 'line') { if (P.line === on) return false; if (on && P.hard && by !== 'load') return false; P.line = on; P.hard = !on && !!hard; if (!on) { P.start = P.gen === 'ready' ? GEN_START : 0; fault(k, hard); } else { clear(k); P.start = 0; if (P.gen === 'running') { P.gen = 'ready'; emit(SIGNAL.gen, { on: false, by: 'line' }); } } }
    else if (k === 'gen') { if (!on && by === 'line') return false; if (!on) { if (P.gen === 'dead') return false; P.gen = 'dead'; P.genHard = !!hard; P.start = 0; fault(k, hard); } else { if (by === 'start' || P.gen === 'running') return false; if (P.gen === 'ready') { if (P.line) return false; P.gen = 'running'; P.start = 0; } else { if (P.genHard) return false; clear(k); P.gen = 'ready'; P.start = P.line ? 0 : 4; } } }
    else if (k === 'fibre') { if (L.fibre.on === on) return false; if (on && L.fibre.hard) return false; L.fibre.on = on; L.fibre.hard = !on && !!hard; on ? clear(k) : fault(k, hard); }
    else if (k === 'mast') { if (W.on === on) { if (!on && hard) W.standing = false; return false; } if (on && !W.standing) return false; W.on = on; if (!on && hard) W.standing = false; /* WORLD: switched off by a hand it stays off until a hand switches it on */ W.hand = !on && !hard && by !== 'battery' && by !== 'server'; W.hand ? fault(k) : clear(k); }
    else if (k === 'server') { if (S.on === on) return false; if (on && !S.drive) return false; S.on = on; S.hand = !on && !hard && by !== 'heat'; S.hand ? fault(k) : clear(k); if (!on) { S.slow = false; if (hard || by !== 'heat') S.drive = !hard; if (W.on) { set('mast', false, 'server'); emit(SIGNAL.mast, { on: false, by: 'server' }); } } }
    word(k, on, by); drive(); return true;
  }
  let own = false; const say = (k, on, by, hard) => { own = true; emit(SIGNAL[k], { on, by, hard }); own = false; };
  L.cut = (k, by = 'you', hard = false) => { const ok = set(k, false, by, hard); if (ok) say(k, false, by, hard); return ok; };
  L.mend = (k, by = 'them') => { const ok = set(k, true, by); if (ok) say(k, true, by); return ok; };
  L.cover = (on = true, by = 'you') => { if (L.server.covered === on) return; L.server.covered = on; on ? fault('vents') : clear('vents'); emit('server:vents', { on: !on, by }); };
  for (const k in SIGNAL) ev?.on?.(SIGNAL[k], d => { if (!own && d) set(k, !!d.on, d.by, d.hard); });
  // Something went off, or hit hard, near one of the spots. power as in M.explode. Things that are real in the MATTER world say so themselves; this is for the rest.
  L.blast = (x, z, power, by) => { const p = L.spots.pole, d = Math.hypot(x - p.x, z - p.z); if (d < 1.6 + power * 2.2) { L.cut('fibre', by, true); if (d < .8 + power * 1.4) L.cut('line', by, power > .4); } return d; };
  // A mast that has lost an aerial, a server with a hole in it: they still work, and you should know that the shot told.
  const hurt = { mast: 0, server: 0 }, HURT = { mast: ['An aerial gone. The mast still sends', 'One more like that and the mast is dumb'], server: ['You hit the server. It still runs', 'The server is nearly done'] }; let look = 0;
  const wounds = dt => { if ((look -= dt) > 0) return; look = .4; const f = ctx?.site?.farm?.layer; if (!f?.harm) return; for (const k in hurt) { const h = f.harm(k) || 0, on = k === 'mast' ? L.mast.standing && L.mast.on : L.server.on; const by = ctx.site.farm.things?.[k]?.by, mine = by === 'you' || by === 'player' || !!by && by === ctx.player; if (h > hurt[k] + .02 && on && h < .45 && mine) L.onHurt?.(k, HURT[k][h > .27 ? 1 : 0]); hurt[k] = h; } };
  L.update = dt => {
    t += dt; const P = L.power, W = L.mast, S = L.server; L.time = t; wounds(dt);
    if (!P.line && P.gen === 'ready') { P.start -= dt; if (P.start <= 0) { P.gen = 'running'; say('gen', true, 'start'); drive(); } }
    if (W.standing && S.on) { if (P.on) { W.battery = Math.min(W.full, W.battery + dt * 2); if (!W.on && !W.hand && W.battery > 20) L.mend('mast', 'power'); } else { W.battery = Math.max(0, W.battery - dt); if (W.on && W.battery <= 0) L.cut('mast', 'battery'); } }
    if (S.drive) { const hot = S.covered || !P.on; S.heat = clamp(S.heat + (hot ? dt / HEAT_STOP : -dt / 160)); const slow = S.heat >= HEAT_SLOW / HEAT_STOP; if (slow !== S.slow && S.on) { S.slow = slow; emit('server:slow', { on: slow }); } if (S.heat >= 1 && S.on) L.cut('server', 'heat'); if (!S.on && !S.hand && S.heat < .45) L.mend('server', 'cool'); }
    // somebody has to go and mend it. The world decides who (L.send) and tells L.work(k, dt) while he is at it.
    for (const f of L.faults) if (!f.hard && !f.sent && t - f.at > NOTICE && L.send?.(f)) f.sent = true;
  };
  L.work = (k, dt) => { const f = L.faults.find(q => q.k === k); if (!f) return true; f.work += dt; if (f.work < (REPAIR[k] || 40)) return false; if (k === 'vents') L.cover(false, 'them'); else L.mend(k, 'them'); return true; };
  L.lost = k => { const f = L.faults.find(q => q.k === k); if (f) { f.sent = false; f.at = t; } };                                       // the man never came back: another one, later
  L.skip = s => { for (; s > 0; s -= 5) L.update(Math.min(5, s)); };
  L.save = () => JSON.parse(JSON.stringify({ power: L.power, fibre: L.fibre, mast: L.mast, server: L.server, faults: L.faults.map(f => ({ ...f, sent: false })), log: L.log, t, road: L.road || false }));
  L.load = d => { if (!d) return; for (const k of ['power', 'fibre', 'mast', 'server']) Object.assign(L[k], d[k]); L.faults.splice(0, 9, ...d.faults.map(f => ({ ...f }))); L.log.splice(0, 999, ...d.log); t = d.t; L.road = d.road; L.onPower?.(L.power.on, true); };
  return L.reset();
}
