// The steel over the drive: a plate in two rails in front of its rack. A motor holds it up. When the alarm is real, or the current fails, the motor lets go
// and the plate falls by its own weight. All of it is a thing in MATTER: the 20, a charge or a car break it, and a wedge under it holds it up.
// By hand: with current the brake is on and it goes up a hand's breadth at a time, five heaves of 5 s in one long pull (let go and it stays where it is); without current it is only its weight, one lift of 4 s.
// Whoever cuts the power first without a wedge has it down, but light; whoever wedges it first never has to lift it.
const PW = .62, PH = .9, TOP = 2.64, HEAVE = 5, clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const plan = (y, up) => { const g = up - y, c = '#59605d', d = '#3a3f3d', y0 = y - PH / 2; return { id: 'drive_shutter', name: 'Steel shutter', desc: 'A plate in two rails. A motor holds it up, its own weight brings it down', tags: ['steel', 'shutter'], carry: 'no', anchorsOnly: true, anchored: true, joints: [
  ...['rib0', 'rib1', 'grip'].map(b => ({ a: 'plate', b, type: 'weld' })), { a: 'head', b: 'rail0', type: 'weld' }, { a: 'head', b: 'rail1', type: 'weld' }, { a: 'plate', b: 'head', type: 'slide', axis: 'y', limit: [-.02, g] }], parts: [
  { id: 'head', shape: 'beam', size: [PW + .14, .05, .07], at: [0, TOP + .03, .01], mat: 'steel', color: d, anchor: true }, ...[-1, 1].map((s, i) => ({ id: 'rail' + i, shape: 'beam', size: [.03, TOP - y0, .04], at: [s * (PW / 2 + .025), (TOP + y0) / 2, 0], mat: 'steel', color: d, anchor: true })),
  { id: 'plate', shape: 'plate', size: [PW, PH, .008], at: [0, up, 0], mat: 'steel', color: c, dirt: .2, tags: ['leaf'] }, ...[-.3, .3].map((k, i) => ({ id: 'rib' + i, shape: 'beam', size: [PW - .06, .05, .02], at: [0, up + k, -.0142], mat: 'steel', color: c, tags: ['leaf'] })), { id: 'grip', shape: 'beam', size: [.2, .03, .03], at: [0, up - .4, -.0192], mat: 'steel', color: '#b08a2a', tags: ['leaf'] }] }; };

export function createShutter(ctx, M) {
  const S = { on: false, thing: null, shut: false, broken: false, wedge: null, k: 0, heaves: 0 }, ev = ctx.events, F = () => ctx.site?.farm, X = () => ctx.matter; let link = null, plate = null, at = null, quiet = 0, moving = 0, held = false, whole0 = 0, hp0 = 0, last = 0, rising = 0, h0 = 0, low = 0, up = 0;
  const powered = () => M.layers?.power?.on !== false, live = () => S.on && !S.broken && link && !link.cut && plate?.body && !plate.gone, near = r => { const p = ctx.player?.pos; return !!(p && at && Math.hypot(p.x - at.x, p.z - at.z) < r); };
  const noise = (r, by) => { if (at) ctx.brain?.noise?.({ x: at.x, y: at.y, z: at.z, kind: 'metal', loud: r, r, friendly: !by, by: by ? ctx.player : null }); }, y = () => { const b = plate.body, v = plate.lp, q = b.q, tz = 2 * (q.x * v.y - q.y * v.x), tx = 2 * (q.y * v.z - q.z * v.y); return b.p.y + v.y + q.w * 2 * (q.z * v.x - q.x * v.z) + q.z * tx - q.x * tz; };
  const wedged = () => !!(S.wedge && !S.wedge.gone && S.wedge.parts[0]?.body?.fixed), blueprint = {};
  S.stop = () => { const m = X(); if (m?.things) for (const t of [...(m.things.list?.() || m.things.things?.values?.() || [])]) if (t.id === 'drive_shutter' || t.id === 'shutter_wedge') m.things.remove(t, true); for (const t of [S.thing, S.wedge]) if (t && !t.gone) m?.things?.remove(t, true); S.thing = S.wedge = link = plate = at = null; S.on = S.shut = S.broken = false; S.k = S.heaves = rising = 0; };
  // Stand it up in front of the rack that holds the drive.
  S.start = () => {
    S.stop(); const m = X(), box = F()?.things?.server, h = box?.home, r = M.rack?.(); if (!m?.spawn || !h || !r || box.gone) return false; const c = Math.cos(h.yaw), s = Math.sin(h.yaw), dx = r.x - h.x, dz = r.z - h.z, sx = r.stand.x - h.x, sz = r.stand.z - h.z, x = dx * c - dz * s, z = dx * s + dz * c, side = Math.sign(sx * s + sz * c - z) || -1, zz = z + side * .425;
    const yy = Math.min(r.y - h.y, TOP - PH * 1.5 - .06), top = TOP - PH / 2 - .01, key = yy.toFixed(2), t = m.spawn(blueprint[key] ||= plan(yy, top), { x: h.x + x * c + zz * s, y: h.y, z: h.z - x * s + zz * c, yaw: h.yaw + (side > 0 ? Math.PI : 0), quiet: true, by: 'world', seed: .5 }); if (!t) return false;
    t.keep = true; S.thing = t; S.side = side; S.home = h; S.z = zz; link = t.links.find(l => l.type === 'slide'); plate = t.at('plate'); at = { x: r.x, y: r.y, z: r.z }; low = h.y + yy; up = h.y + top; S.on = !!link && !!plate; whole0 = box.parts.length; hp0 = last = plate.hp; hold(0); return S.on;
  };
  // The motor holds it at k (0 up, 1 down), or lets it fall.
  function hold(k) { if (!live()) return; held = true; link.goal = k * (up - low); link.stiff = 900; link.joint?.configureMotorPosition(link.goal, 900, 60); wake(); }
  function let_go() { if (!live()) return; held = false; link.goal = undefined; link.joint?.configureMotorPosition(0, 0, .6); wake(); }
  const wake = () => { link.a.body?.rb?.wakeUp(); moving = 4; };
  function fall(why) { if (S.shut || !live()) return; S.shut = true; S.heaves = 0; let_go(); if (wedged()) { noise(12); return; } noise(why === 'alarm' ? 40 : 28); ctx.audio?.play?.('crash', { pos: at, gain: .8 }); ev.emit('shutter', { on: true, why }); if (near(60)) ctx.hud?.note?.(why === 'alarm' ? 'In the server box steel falls over the drive' : 'The motor lets go. Steel falls over the drive', 5); }
  function off(by) { if (S.broken) return; S.broken = true; S.shut = false; if (link && !link.cut) X().things.cutLink(link); if (by === 'box' && S.thing && !S.thing.gone) for (const p of S.thing.parts.slice()) X().things.loosen(p); ev.emit('shutter', { on: false, broken: true, by }); if (near(80)) ctx.hud?.note?.('The steel over the drive is off its rails', 4); }
  // A car cannot get in to it, but the whole box jumps when one runs into its wall at 25 km/h and more, and the plate jumps out of its rails. What stands in the rack stays whole.
  ev.on('crash', e => { if (!live() || !(e.speed > 7) || !e.pos) return; const h = S.home, c = Math.cos(h.yaw), s = Math.sin(h.yaw), dx = e.pos.x - h.x, dz = e.pos.z - h.z; if (Math.abs(dx * c - dz * s) < 3.6 && Math.abs(dx * s + dz * c) < 1.8) off('car'); });
  S.update = dt => {
    if (!S.on || S.broken || M.phase !== 'play') return; const box = F()?.things?.server; if (!live() || S.thing.gone) return off('hit'); if (!box || box.gone || box.parts.length < whole0 * .45) return off('box'); const blow = last - plate.hp; last = plate.hp; if (blow > hp0 * .06 || last < .55 * hp0 || plate.left < .7 || !plate.body.parts.includes(S.thing.at('rib0'))) return off('hit');
    if (moving > 0) { moving -= dt; link.a.body?.rb?.wakeUp(); } S.k = clamp((up - y()) / (up - low)); const a = ctx.brain?.alert || 0, P = powered();
    if (a >= 2) { quiet = 0; fall('alarm'); } else if (!P) fall('power'); else if (S.shut && (quiet += dt) > 25) { S.shut = false; S.heaves = quiet = 0; hold(0); noise(20); ev.emit('shutter', { on: false }); }
    if (rising > 0) { rising -= dt; if (S.k < .05 || rising <= 0) { rising = 0; if (S.k < .05) { jam(); ctx.hud?.note?.('It stays up. Your wedge is under it', 4); } else { S.heaves = 0; let_go(); } } }   // the wedge goes in when the plate is up there
    if (S.shut && held && !P && !wedged() && !rising) { S.heaves = 0; let_go(); }   // the brake goes with the current
  };
  // Is the drive behind steel for somebody who stands here? Only from outside, through a broken wall behind the rack, it is not. Beside the rack it is: the plate stands .4 m before it, and an arm does not go round that corner.
  S.blocks = p => { if (!live() || S.k < .3) return false; const h = S.home, z = (p.x - h.x) * Math.sin(h.yaw) + (p.z - h.z) * Math.cos(h.yaw); return (z - S.z) * S.side > -.925; };
  S.offer = () => {
    const P = ctx.player; if (!live() || !near(1.7) || Math.abs(P.pos.y - (at.y - 1.1)) > 1.6 || !S.front()) return null; const pw = powered();
    if (S.k >= .3 && !rising) return { id: 'shutter', name: pw ? 'Heave the steel up against its brake' : 'Lift the steel, the brake has no current', at, hold: pw ? HEAVE * (5 - S.heaves) : 4, rank: 9, pose: 'work', begin() { h0 = S.heaves; }, tick(k) { const n = Math.min(4, h0 + Math.floor(k * (5 - h0))); if (pw && n > S.heaves) { S.heaves = n; hold(1 - n * .13); noise(14, true); ctx.audio?.play?.('metal_s', { pos: at }); } },   // let go and what is up stays up
      run() { S.heaves = 5; noise(pw ? 14 : 8, true); ctx.audio?.play?.('metal_s', { pos: at }); hold(0); rising = 3; } };
    if (!wedged() && !rising && S.k < .1) return { id: 'shutterwedge', name: 'Wedge the steel shutter so that it cannot fall', at, hold: 2.5, rank: 3, pose: 'work', run() { jam(); ctx.hud?.note?.('Now it cannot fall over the drive', 4); } }; return null;
  };
  S.front = () => { const p = ctx.player.pos, h = S.home, z = (p.x - h.x) * Math.sin(h.yaw) + (p.z - h.z) * Math.cos(h.yaw); return (z - S.z) * S.side > 0; };
  // A real wedge in both rails, just under the plate. Take it out or shoot it away and nothing holds the plate but its motor.
  function jam() { const m = X(), h = S.home, t0 = S.thing, r = t0.at('head').body, q = r.p, yaw = h.yaw + (S.side > 0 ? Math.PI : 0); if (S.wedge && !S.wedge.gone) m.things.remove(S.wedge, true); const b = up - PH / 2 - .055, hp = t0.at('head'); void q; const o = { x: 0, z: 0 }; { const v = hp.lp, k = r.q, tx = 2 * (k.y * v.z - k.z * v.y), ty = 2 * (k.z * v.x - k.x * v.z), tz = 2 * (k.x * v.y - k.y * v.x); o.x = r.p.x + v.x + k.w * tx + k.y * tz - k.z * ty; o.z = r.p.z + v.z + k.w * tz + k.x * ty - k.y * tx; }
    const t = m.spawn({ id: 'shutter_wedge', name: 'Wedges in the rails', desc: 'They keep the steel up', tags: ['shutter_wedge'], carry: 'no', anchored: true, anchorsOnly: true, joints: [{ a: 'w0', b: 'bar', type: 'weld' }, { a: 'w1', b: 'bar', type: 'weld' }], parts: [...[-1, 1].map((s, i) => ({ id: 'w' + i, shape: 'box', size: [.05, .05, .05], at: [s * (PW / 2 - .035), 0, -.012], mat: 'steel', color: '#7d3b22', anchor: true })), { id: 'bar', shape: 'beam', size: [PW - .12, .02, .02], at: [0, 0, -.03], mat: 'steel', color: '#7d3b22', anchor: true }] }, { x: o.x, y: b, z: o.z, yaw, quiet: true, by: 'you' }); if (t) { t.keep = true; S.wedge = t; } }
  S.save = () => S.on ? { shut: S.shut, broken: S.broken, wedge: wedged() } : null;
  S.load = d => { if (!S.start() || !d) return; if (d.broken) { X().things.remove(S.thing, true); S.broken = true; return; } if (d.wedge) jam(); if (d.shut) { S.shut = true; let_go(); } };
  return S;
}
