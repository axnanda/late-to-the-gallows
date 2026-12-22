// What two hands do to other people and to places: taking a man down from behind, dragging him, hiding him, searching him; hiding yourself, playing dead, climbing, drinking.
// Every deed is an offer (see work.js). Distances and times from play.md section 4. The rules are plain functions, so node can test them.
import { clamp, lerp, wrap } from './move.js';
export const GRAB = .9, SLEEP = 2.2, REACH = 1.6;
// May I take him from here? null or {d, back}: back 1 = straight behind him
export function behind(u, x, z, speed = 0, y = null) { const dx = x - u.x, dz = z - u.z, d = Math.hypot(dx, dz); if (d > REACH || d < .05 || speed > 2 || y !== null && Math.abs(y - (u.y || y)) > .8) return null; const f = (dx * -Math.sin(u.yaw) + dz * -Math.cos(u.yaw)) / d, off = Math.PI - Math.acos(clamp(f, -1, 1)); return off < Math.PI / 3 ? { d, back: 1 - off / (Math.PI / 3) } : null; }
// How far a body can be found: 24 m in the open, 4 m under hay. k 0..1 how well the place hides.
export const foundAt = k => lerp(24, 4, clamp(k));
export const KINDS = { hay: ['hay', 'Get into the hay', .97, .35], stall: ['stall', 'Get behind the boards', .8, .9], brush: ['brush', 'Crawl into the brush', .8, .9], culvert: ['culvert', 'Crawl into the pipe', .95, .5], under: ['floor', 'Crawl underneath', .85, .8], vehicle: ['truck', 'Crawl under it', .85, .55], closet: ['closet', 'Get in', .97, .8], cellar: ['cellar', 'Get in', .97, .6], water: ['water', 'Go under', .9, .15] };

export function createDeeds(P, ctx, offers) {
  const S = P.S, ev = (n, d) => ctx.events?.emit(n, d), B = () => ctx.brain, spots = [], climbs = [], DD = { hides: [], climbs: [] }; let look = 0;
  const men = () => (B()?.units || []).filter(u => u.K?.person !== false && (u.K?.person || u.kind === 'guard' || u.kind === 'officer')), facing = (x, z) => { const dx = x - P.pos.x, dz = z - P.pos.z, d = Math.hypot(dx, dz) || 1; return (dx * -Math.sin(P.yaw) + dz * -Math.cos(P.yaw)) / d; }, pose = (n, k = 1, o) => P.person?.hands?.pose?.(n, k, o);
  const freeze = (u, on) => { u.held = on; if (u.out) { u.out.moveX = u.out.moveZ = 0; u.out.fire = false; } };

  // ---- taking a man down
  function takedown(u) {
    let stage = 0, from = null; return { id: 'takedown', name: 'Take him down', rank: 9, hold: GRAB + SLEEP, lock: true, unit: u, key: 'down' + u.id, at: u,
      ok: P.hands > 0 && !P.dragging, why: P.dragging ? 'Your hands are full.' : 'You need a free hand.',
      begin() { stage = 1; P.grabbing = u; P.S.want = 0; from = { x: P.pos.x, z: P.pos.z, yaw: P.yaw }; u.grabbed = { by: 'you', k: 0 }; freeze(u, true); B()?.takedown?.(u, 'grab'); P.makeNoise(6, 'struggle', u); ev('takedown', { unit: u, k: 0, on: true }); ctx.audio?.move?.('grab', 1); u.person?.hands?.pose?.('startle', .7); },
      tick(k) { const t = k * (GRAB + SLEEP), s = clamp(t / .35), bx = u.x + Math.sin(u.yaw) * .5, bz = u.z + Math.cos(u.yaw) * .5; P.pos.x = lerp(from.x, bx, s); P.pos.z = lerp(from.z, bz, s); P.vel.set(0, 0, 0); P.yaw = wrap(from.yaw + wrap(u.yaw - from.yaw) * s); P.pitch += (-.18 - .5 * clamp((t - .5) / 2.2) - P.pitch) * .1; u.grabbed.k = k; freeze(u, true); if (u.person?.pose) { u.person.pose.crouch = clamp((t - .5) / 2.2) * .9; u.person.pose.look = Math.sin(t * 9) * .5 * (1 - k); } P.head?.kick({ roll: Math.sin(t * 13) * .02 * (1 - k), x: Math.sin(t * 11) * .01 }); if (stage === 1 && t > GRAB) { stage = 2; ev('takedown', { unit: u, k, on: true, held: true }); } if (stage === 2 && Math.random() < .03) P.makeNoise(6, 'struggle', u); },
      stop() { P.grabbing = null; u.grabbed = null; freeze(u, false); if (u.alive === false) return; ev('takedown', { unit: u, k: 0, on: false }); if (B()?.takedown) B().takedown(u, 'free'); else { ctx.audio?.shout?.('contact', { x: u.x, y: u.y + 1.6, z: u.z }); B()?.noise?.({ x: u.x, y: u.y + 1.6, z: u.z, r: 45, loud: 45, kind: 'shout', by: 'you' }); if (u.sus !== undefined) u.sus = 1; } P.push(Math.sin(u.yaw) * 2, Math.cos(u.yaw) * 2); },
      run() { P.grabbing = null; u.grabbed = null; freeze(u, false); u.asleep = true; u.quiet = true; if (B()?.takedown) B().takedown(u, 'sleep'); else B()?.kill?.(u, { x: Math.sin(u.yaw) * .4, y: 0, z: Math.cos(u.yaw) * .4 }); u.asleep = true; ev('takedown', { unit: u, k: 1, on: false, done: true }); P.makeNoise(5, 'body', u); } };
  }

  // ---- a man who gives up, sleeps or bleeds: talk, tie, mend. The brain decides what he does.
  const at2 = (u, x, z) => Math.hypot(u.x - x, u.z - z);
  function people(u, p, out) {
    const br = B(), d = at2(u, p.x, p.z), f = facing(u.x, u.z); if (!br) return; const id = u.id;
    if (u.alive && !u.out_ && !u.surrendered && !u.asleep && P.aim > .5 && d > 1.6 && d < 14 && f > .985 && br.demand && !((u.askT || 0) > (ctx.time || 0))) out.push({ id: 'demand', key: 'demand' + id, name: 'Hands up!', rank: 6, hold: 0, ok: true, run() { u.askT = (ctx.time || 0) + 6; ctx.audio?.say?.(null, 'Hands up!', { loud: 24 }); P.makeNoise(24, 'voice'); u.grin = br.demand(u, { d, aim: true, at: { x: p.x, y: P.pos.y + 1.6, z: p.z } }); ev('demand', { unit: u, gave: !!u.grin }); } });
    if (d > 1.9 || f < .2) return; const free = P.hands > 0, why = 'You need a free hand.';
    if ((u.surrendered || u.asleep) && !u.tied && br.tie) out.push({ id: 'tie', key: 'tie' + id, name: 'Tie his hands', rank: 6.2, hold: 2.4, pose: 'knot', noise: 4, crouch: true, at: u, ok: P.hands > 1, why: 'You need both hands.', run() { br.tie(u); ev('tie', { unit: u }); } });
    if (u.surrendered && !u.asked && br.ask) out.push({ id: 'ask', key: 'ask' + id, name: 'Where are the others?', rank: 6.4, hold: 0, at: u, ok: true, run() { const a = br.ask(u); P.makeNoise(6, 'voice'); ev('ask', { unit: u, text: a?.text || a }); } });
    if (u.out_ === 'down' && (br.treat || br.treated)) { const it = P.pockets?.find('#bandage'); out.push({ id: 'mercy', key: 'mercy' + id, name: 'Dress his wound', rank: 5.8, hold: 5, pose: 'press_belly', noise: 5, crouch: true, at: u, ok: free && !!it, why: free ? 'Nothing left to dress it with.' : why, run() { it.spend?.(); (br.treat || br.treated)(u); ev('mercy', { unit: u }); } }); }
  }
  // ---- a body on the ground: search, drag, hide
  const lay = u => { const p = u.person; if (p?.root) { p.root.position.x += u.x - (u.px ?? u.x); p.root.position.z += u.z - (u.pz ?? u.z); p.root.position.y = u.y; } u.px = u.x; u.pz = u.z; };
  const search = u => ({ id: 'search', name: 'Search him', rank: 4.5, hold: 2.4, noise: 5, key: 'search' + u.id, at: u, ok: P.hands > 0, why: 'Not with full hands.', crouch: true, pose: 'pickup', run() { u.searched = true; ev('search', { unit: u }); } });
  function drag(u) { return { id: 'drag', name: 'Drag him', rank: 5, hold: 0, key: 'drag' + u.id, at: u, ok: P.hands > 1, why: 'You need both hands.', run() { P.dragging = u; u.px = u.x; u.pz = u.z; u.body ||= { hidden: 0 }; u.body.hidden = 0; u.body.spot = null; P.dragLine = 0; ev('dragging', { unit: u, on: true }); } }; }
  const drop = () => { const u = P.dragging; if (!u) return; P.dragging = null; pose('drag', 0); ev('dragging', { unit: u, on: false }); };
  function hideHim(u, h) { const n = KINDS[h.kind]?.[0] || 'dark'; return { id: 'hideBody', name: `Hide him in the ${n}`, rank: 7, hold: 2, noise: 7, at: h, pose: 'push', ok: (h.full || 0) < (h.bodies ?? 2), why: 'No room for another one.', run() { drop(); u.x = h.x; u.z = h.z; u.y = h.y ?? P.ground(h.x, h.z); lay(u); u.body = { ...(u.body || {}), x: u.x, y: u.y, z: u.z, hidden: h.k ?? KINDS[h.kind]?.[2] ?? .8, spot: h.kind, found: foundAt(h.k ?? .8) }; h.full = (h.full || 0) + 1; if (h.kind === 'hay' || h.kind === 'closet' || h.kind === 'vehicle') { if (u.person?.root) u.person.root.visible = false; u.unseen = true; } ev('hideBody', { unit: u, spot: h }); } }; }
  DD.step = dt => {
    const u = P.dragging; if (u) {
      // he trails behind on a short line, heels first; the ground feels it
      const dx = u.x - P.pos.x, dz = u.z - P.pos.z, l = Math.hypot(dx, dz) || 1e-3, keep = .82; if (l > keep) { u.x = P.pos.x + dx / l * keep; u.z = P.pos.z + dz / l * keep; u.y = P.ground(u.x, u.z); lay(u); } u.body.x = u.x; u.body.z = u.z; u.body.y = u.y; if (P.speed > .3) { P.dragLine += P.speed * dt; if (P.dragLine > .5) { P.dragLine = 0; P.traces?.drag(u.x, u.z, Math.atan2(-dx, -dz)); P.makeNoise(9, 'drag'); } } pose('drag', 1); if (l > 2.4 || !P.alive || S.mode !== 'walk') drop();
    }
    const h = P.hidden; if (h) { if (h.in) { if (P.alive && (Math.hypot(P.pos.x - h.x, P.pos.z - h.z) > .9 || P.body?.down)) DD.leave(); } }
    if (!h?.in) soft();
  };
  const KSIDE = new Set(['pistol', 'revolver', 'suppressed', 'jamgun', 'sling']);
  // ---- a ridden robot has you by the arm (PLAYTEST, NOTICE 14:55). One alone never ends the evening: you crawl, you tug with E, or you hit it, and it is off balance. Every time within a minute
  // costs one tug more. Two of them with their hands on you for 3 s: that is an arrest. Whatever you hold in one hand still works; the trigger with a long gun in your hands is the butt of it.
  const torn = P.torn = { t: -99, n: 0 }; let blow = 0;
  DD.seize = (u, secs = 3) => {
    if (P.vehicle || !P.alive || P.mode === 'down') return false; const q = P.seized, now = ctx.state?.time ?? 0; if (q) { if (u && q.u !== u && !q.v) { q.v = u; q.both = 0; q.need += 1; P.head?.kick({ roll: -.14, x: -.05 }); ctx.audio?.move?.('grab', 1); ev('seized', { unit: u, on: true, second: true }); } return true; }
    const strong = P.body ? P.body.strength() : 100, w = u?.x !== undefined ? u : { x: P.pos.x, z: P.pos.z - 1 }; if (now < torn.t) torn.n = 0; else torn.n = Math.max(0, torn.n - Math.floor((now - torn.t) / 12)); blow = 0;          /* who stays among them tires: each tear soon after the last costs more, until two of them can hold him. Twelve seconds of peace give one back. */
    P.seized = { u: w, v: null, t: 0, both: 0, secs, tugs: 0, need: 3 + 1.5 * Math.min(6, torn.n) + (strong < 80 ? 1 : 0) + ((P.wind || 1) < .4 ? 1 : 0), pull: 0 }; if (P.hidden?.in) DD.leave(); drop(); P.head?.kick({ roll: .12, x: .05 }); ctx.audio?.move?.('grab', 1); ev('seized', { unit: u, on: true }); return true; };
  const gone = u => !u || u.alive === false || u.asleep || Math.hypot(u.x - P.pos.x, u.z - P.pos.z) > 2.2;
  // Free of both, or of one of them: he who is hit lets go, the other one does not.
  P.letGo = (u, why = 'hurt') => { const q = P.seized; if (!q) return; if (u && q.v && (u === q.u || u === q.v)) { if (u === q.u) q.u = q.v; q.v = null; q.both = 0; q.need = Math.max(3, q.need - 1); return ev('seized', { unit: u, on: false, why }); } P.seized = null; if (why !== 'gone' && why !== 'caught') { torn.t = ctx.state?.time ?? 0; torn.n++; P.fresh = 2; } ev('seized', { unit: q.u, on: false, why }); if (q.v) ev('seized', { unit: q.v, on: false, why }); };
  function away() { const q = P.seized; let x = 0, z = 0; for (const u of [q.u, q.v]) if (u) { const dx = P.pos.x - u.x, dz = P.pos.z - u.z, d = Math.hypot(dx, dz) || 1; x += dx / d; z += dz / d; } const l = Math.hypot(x, z); return l < .2 ? [Math.cos(P.yaw), -Math.sin(P.yaw)] : [x / l, z / l]; }
  const held = (dt, inp) => {
    const q = P.seized; if (!q) return; q.t += dt; if (!P.alive) return P.letGo(null, 'gone'); if (q.v && gone(q.v)) P.letGo(q.v, 'gone'); if (gone(q.u)) { P.letGo(q.v ? q.u : null, 'gone'); if (!P.seized) return; }
    const [ax, az] = away(), g = ctx.guns?.defs?.[P.weapon], one = P.weapon && g && (g.hands === 1 || g.slot === 'side' || KSIDE.has(P.weapon)); q.pull = Math.max(0, q.pull - dt * 4);
    if (inp.hit('use') || inp.hit('jump')) { inp.use('use'); inp.use('jump'); q.tugs += .6 + .4 * Math.min(1, q.last === undefined ? 1 : (q.t - q.last) / .3); q.last = q.t; q.pull = 1; P.head?.kick({ roll: (q.tugs % 2 > 1 ? -1 : 1) * .07, z: .03, pitch: -.03 }); P.makeNoise(8, 'struggle'); if (P.body) P.body.S.wind = Math.max(0, P.body.S.wind - .04 - .02 * Math.min(3, torn.n)); ctx.audio?.move?.('grab', .7); if (q.tugs >= q.need - .05) { P.push(ax * 5.2, az * 5.2); return P.letGo(null, 'loose'); } } else if (Math.hypot(q.u.x - P.pos.x, q.u.z - P.pos.z) > .75) P.push(-ax * dt * 3, -az * dt * 3);
    // the trigger with something long in your hands, or with nothing: a blow. It needs half a second and breath; it lands on the one in front of you.
    if (blow > 0) { if ((blow -= dt) <= 0) { const f = [q.u, q.v].filter(Boolean).sort((a, b) => facing(b.x, b.z) - facing(a.x, a.z))[0], hard = P.weapon && !one; P.makeNoise(hard ? 22 : 9, 'struggle'); P.head?.kick({ pitch: -.06, z: .06 }); if (P.body) P.body.S.wind = Math.max(0, P.body.S.wind - .12); if (hard) ev('machineHit', { kind: f.kind, part: 'body', stopped: true, pos: { x: f.x, y: P.pos.y + 1.1, z: f.z } }); else ctx.audio?.play?.('cloth_m', { pos: P.pos }); ev('blow', { unit: f, hard }); if (hard && (P.wind ?? 1) > .15) { const [bx, bz] = [ax, az]; P.letGo(f, 'struck'); if (!P.seized) P.push(bx * 3, bz * 3); } else { q.tugs += 1.3; if (q.tugs >= q.need) { P.push(ax * 5.2, az * 5.2); P.letGo(null, 'loose'); } } } } else if (inp.hit('fire') && !one) { inp.use('fire'); blow = .45; P.head?.kick({ pitch: .05, z: -.05, roll: .05 }); }
    if (P.seized && q.v && (q.both += dt) > q.secs) { const u = q.u; P.letGo(null, 'caught'); torn.n = 0; ev('caught', { unit: u, by: 'robot' }); } };
  ctx.events?.on?.('seize', e => DD.seize(e.unit, e.secs)); DD.held = held;
  // ---- being hard to see without a hiding place: flat in the ferns, up to the eyes in the brook
  let softT = 0; function soft() { if ((softT = (softT + 1) % 15)) return; let k = 0, kind = 'brush'; if (P.prone > .7) { k = clamp((S.brush || 0) * .8 + (ctx.forest?.cover?.(P.pos.x, P.pos.z) || 0) * .5); if (S.surface === 'leaves' || S.surface === 'grass') k = Math.max(k, .15); } if (S.depth > .35 && S.stance > .8 || S.mode === 'swim') { const w = S.mode === 'swim' ? (S.under ? 1 : .8) : clamp(S.depth * .9); if (w > k) { k = w; kind = 'water'; } } P.hidden = k > .12 ? { k, kind, x: P.pos.x, z: P.pos.z, heat: kind === 'water' ? 1 - .8 * k : 1 } : null; }
  DD.hideIn = h => { const K = KINDS[h.kind] || KINDS.hay; P.hidden = { in: true, k: h.k ?? K[2], heat: K[3], kind: h.kind, x: h.x, z: h.z, y: h.y, back: { x: P.pos.x, y: P.pos.y, z: P.pos.z }, spot: h, shoot: h.kind === 'brush' || h.kind === 'under' }; S.stand(h.stance ?? (h.kind === 'closet' || h.kind === 'stall' ? 0 : h.kind === 'hay' ? 1 : 2)); P.pos.set(h.x, h.y ?? P.ground(h.x, h.z), h.z); ev('hidden', { on: true, kind: h.kind }); P.makeNoise(7, 'cloth'); };
  DD.leave = () => { const h = P.hidden; if (!h?.in) return; P.hidden = null; S.stand(1); if (h.back && Math.hypot(P.pos.x - h.x, P.pos.z - h.z) < 1) P.pos.set(h.back.x, h.back.y, h.back.z); ev('hidden', { on: false, kind: h.kind }); P.makeNoise(8, 'cloth'); };

  // ---- play dead: lie down and hold Z
  DD.playDead = on => { if (on === P.playingDead) return; P.playingDead = on; S.stand(on ? 2 : 1); ev('playDead', { on }); };
  let deadT = 0; DD.keys = (dt, inp) => {
    if (P.playingDead) { P.playRoll = Math.min(1.05, (P.playRoll || 0) + dt * 1.4); if (inp.hit('prone') || inp.hit('jump') || inp.hit('fire') || inp.move.y || inp.move.x) DD.playDead(false); } else { P.playRoll = Math.max(0, (P.playRoll || 0) - dt * 2.5); if (inp.is('prone') && P.prone > .9 && S.speed < .3) { if ((deadT += dt) > .55) { deadT = -9; DD.playDead(true); } } else deadT = 0; }
    if (P.hidden?.in && (inp.hit('jump') || inp.hit('crouch') || inp.move.y < -.5 || Math.abs(inp.move.x) > .7 || inp.move.y > .7) && (P.hidden.t = (P.hidden.t || 0) + dt) > .25) DD.leave();
  };

  // ---- what is near enough, ten times a second
  function around() {
    const x = P.pos.x, z = P.pos.z; spots.length = climbs.length = 0; const f = ctx.site?.farm; for (const h of f?.hides || []) if (Math.hypot(h.x - x, h.z - z) < 2.4 && Math.abs((h.y ?? P.pos.y) - P.pos.y) < 1.6) spots.push(h); ctx.places?.hides?.(x, z, 2.4, spots); ctx.site?.hides?.(x, z, 2.4, spots);
    for (const t of ctx.matter?.things?.things?.values?.() || []) if (t.tags?.has?.('hideout')) { const p = t.pos(); if (Math.hypot(p.x - x, p.z - z) < 2.2) spots.push({ kind: t.state?.hide || 'hay', x: p.x, y: P.ground(p.x, p.z), z: p.z, k: t.state?.k, thing: t }); }
    for (const v of ctx.vehicles?.list || []) if (v.root.visible && (v.K?.clear ?? v.K?.box?.top > 1.7) && Math.abs(v.speed || 0) < .1) { const d = Math.hypot(v.pos.x - x, v.pos.z - z); if (d < 3.4 && P.stance !== 'stand') spots.push({ kind: 'vehicle', x: v.pos.x, y: P.ground(v.pos.x, v.pos.z), z: v.pos.z, v, d }); }
    for (const c of [...(f?.climb || []), ...(ctx.site?.climb || [])]) if (Math.hypot(c.x - x, c.z - z) < 1.6 && P.pos.y > (c.y0 ?? c.y) - .8 && P.pos.y < (c.y1 ?? c.top) + .6) climbs.push({ kind: c.kind || 'ladder', x: c.x, z: c.z, y0: c.y0 ?? c.y, y1: c.y1 ?? c.top, yaw: c.yaw ?? P.yaw, top: typeof c.top === 'object' ? c.top : undefined }); ctx.places?.climbs?.(x, z, 1.6, climbs);
    for (const t of ctx.matter?.things?.things?.values?.() || []) if (t.tags?.has?.('ladder') && !t.held) { const b = t.bounds?.() || null, p = t.pos(); if (b && b.max.y - b.min.y > 1.4 && Math.hypot(p.x - x, p.z - z) < 1.7) climbs.push({ kind: 'ladder', x: p.x, z: p.z, y0: Math.max(b.min.y, P.ground(p.x, p.z)), y1: b.max.y, yaw: Math.atan2(-(p.x - x), -(p.z - z)), thing: t }); }
    // a tree you look up along
    if (P.pitch > .38 && S.mode === 'walk' && P.stance === 'stand') { const l = []; ctx.forest?.solids?.(x - Math.sin(P.yaw) * .7, z - Math.cos(P.yaw) * .7, .5, l); let t = null; for (const s of l) if (!s.soft && s.kind === 'wood' && s.r > .07 && s.r < .34 && (s.top === undefined || s.top > P.pos.y + 6) && facing(s.x, s.z) > .7 && (!t || s.r < t.r)) t = s; if (t) { const y = P.ground(t.x, t.z), sp = String(t.species || ''), low = /hemlock|spruce|fir|pine|maple|oak|beech/.test(sp) || !sp; if (low) climbs.push({ kind: 'tree', x: t.x, z: t.z, r: t.r, y0: y, y1: y + clamp(4 + t.r * 16, 4.5, 8.5), yaw: Math.atan2(-(t.x - x), -(t.z - z)) }); } }
  }
  const mine = () => {
    const p = P.pos;
    if (!P.alive || P.vehicle || P.body?.down) return null; const out = []; if ((look = (look + 1) % 2) === 0 || !spots.length) around();
    if (P.hidden?.in) return [{ id: 'leave', name: 'Get out', rank: 8, hold: 0, ok: true, run: DD.leave }];
    if (S.mode === 'climb') return null; const sp = P.speed;
    if (!P.dragging) for (const u of men()) { if (Math.abs(u.x - p.x) > 2.2 || Math.abs(u.z - p.z) > 2.2) continue; if (u.alive && !u.held && !u.surrendered && !u.asleep && !u.out_) { const b = behind(u, p.x, p.z, sp, p.y); if (b && facing(u.x, u.z) > .6 && S.mode === 'walk') out.push(takedown(u)); } else if ((!u.alive || u.asleep) && !u.unseen && Math.hypot(u.x - p.x, u.z - p.z) < 1.9 && facing(u.x, u.z) > .2) { out.push(drag(u)); if (!u.searched) out.push(search(u)); } }
    if (!P.dragging && S.mode === 'walk') for (const u of men()) if (Math.abs(u.x - p.x) < 14 && Math.abs(u.z - p.z) < 14) people(u, p, out);
    if (P.dragging) { for (const h of spots) if (h.kind !== 'water') { out.push(hideHim(P.dragging, h)); break; } out.push({ id: 'letgo', name: 'Let go of him', rank: 6, hold: 0, ok: true, run: drop }); return out; }
    let best = null; for (const h of spots) { const d = Math.hypot(h.x - p.x, h.z - p.z); if (facing(h.x, h.z) > .3 && (!best || d < best.d)) best = { h, d }; } if (best) out.push({ id: 'hide', name: KINDS[best.h.kind]?.[1] || 'Hide here', rank: 3.5, hold: .7, noise: 6, at: best.h, ok: !(best.h.full > 0 && best.h.kind === 'closet'), why: 'It is taken.', run: () => DD.hideIn(best.h) });
    for (const c of climbs) { const top = P.pos.y > c.y1 - .5; if (!top && facing(c.x, c.z) < .3) continue; const ok = c.kind !== 'tree' && c.kind !== 'rope' || P.load.climb; out.push({ id: 'climb', name: c.kind === 'tree' ? 'Climb the tree' : top ? 'Climb down' : 'Climb', rank: c.kind === 'tree' ? 2 : 5.5, hold: 0, at: c, ok, why: 'Not with this load.', run: () => S.climbOn(c, P.load) }); break; }
    const b = P.body; if (S.surface === 'water' && b && (b.S.blood < 94 && !b.S.doses.some(d => d.blood) || P.pockets?.count('water') < 2) && P.pitch < -.5 && ctx.brain?.phase !== 'contact') out.push({ id: 'drink', name: P.pockets?.count('water') < 2 ? 'Drink, fill the bottle' : 'Drink', rank: 2.5, hold: 2.2, pose: 'drink', crouch: true, ok: true, run() { b.treat('#fluid', null, .8); if (P.pockets?.count('water') < 2) P.pockets.add('water', 2 - P.pockets.count('water')); ctx.audio?.heal?.('drink'); } });
    // a loose stone you look down at (LAND's stones become things when you take them)
    if (ctx.stones?.pick && P.pitch < -.4 && S.speed < 1.2 && !ctx.matter?.hands?.main && P.hands > 0) { let m = null, bd = 1.5; const ax = p.x - Math.sin(P.yaw) * .7, az = p.z - Math.cos(P.yaw) * .7; ctx.stones.near?.(ax, az, .8, q => { const d = Math.hypot(q.x - ax, q.z - az); if (q.r < .28 && d < bd) { bd = d; m = { x: q.x, z: q.z, r: q.r }; } }); if (m) out.push({ id: 'stone', name: m.r < .19 ? 'Pick up a stone' : 'Pry the stone out', rank: .8, hold: m.r < .19 ? 0 : 1.6, ok: true, at: m, run() { const H = ctx.matter?.hands, t = ctx.stones.pick(m.x, m.z, .3), no = t ? H?.refuse?.(t) : 'It sits too deep.'; if (t && !no && t.bp?.carry !== 'drag') H.take(t); else if (no === 'drag' || t && !no) H.pull?.(t); else ctx.hud?.note?.(no === 'no' ? 'Too heavy.' : no, 2); } }); }
    // your own blood on the ground: leaves over it
    const mk = P.traces?.marks; if (mk && P.pitch < -.45 && S.surface !== 'water') { let m = null; for (const t of mk) if (t.kind === 'blood' && t.k > 0 && Math.abs(t.x - p.x) < 1.3 && Math.abs(t.z - p.z) < 1.3 && facing(t.x, t.z) > .2) { m = t; break; } if (m) out.push({ id: 'cover', name: 'Kick leaves over the blood', rank: 1.2, hold: 1.2, noise: 7, ok: true, at: m, run: () => P.traces.cover(m.x, m.z, .9) }); }
    return out;
  };
  offers.add(mine); DD.drop = drop; DD.behind = behind; return DD;
}
