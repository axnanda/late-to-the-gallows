// Machines: engines by speed and load, tyres by ground, drones by angle and effort, and bodies that walk. You should be able to tell what is out there,
// where it is going, and whether a program or a person is driving it, with your eyes shut.
import { TAU, clamp, rnd, hyp, lin } from './mix.js';

const RPM = [680, 1300, 2200, 3400], TYRE = { road: 'tyres_dirt', dirt: 'tyres_dirt', gravel: 'tyres_dirt', tarmac: 'tyres_wet', wood: 'tyres_wet', leaves: 'tyres_leaves', grass: 'tyres_leaves', needles: 'tyres_leaves', slash: 'tyres_leaves', moss: 'tyres_leaves', mud: 'tyres_wet', water: 'tyres_wet', wade: 'tyres_wet', rock: 'tyres_dirt' };

export function createMachines(M) {
  const { ctx, L, mix } = M, engines = new Map(), bots = new Map(), crew = new Map(); let near = 1e9;
  const dist = p => hyp(p.x - L.pos.x, (p.y ?? L.pos.y) - L.pos.y, p.z - L.pos.z), play = (n, o) => M.play(n, o);

  // ---- a car. Eight recordings of one V8, blended by rpm and by how hard it pulls; the rest is ground, metal and air.
  function engine(v, type) {
    if (!v) return { stop() { } }; const old = engines.get(v); if (old) return old; type ||= v.electric ? 'ev' : 'v8'; const ev = type === 'ev', big = v.type === 'pickup' ? .94 : v.type === 'van' ? 1 : 1.06;
    const mk = (n, o) => M.loop(n, { pos: v.pos, gain: 0, ...o }), low = ev ? [mk('ev')] : [1, 2, 3, 4].map(i => mk('v8_low_' + i)), high = ev ? [mk('ev_whistle')] : [2, 3, 4].map(i => mk('v8_high_' + i)), X = {}; const lp = (n, g, o) => { if (!X[n]) { if (g < .02) return; X[n] = mk(n); } X[n].set({ gain: g, ...o }); };
    const e = { v, type }; let rpm = 0, load = 0, was = null, gear = null, lastT = 0, bumpT = 0, shift = 0, st = null, bangs = 0, airT = 0;
    e.tick = dt => {
      const run = v.running ?? !!v.driver, sp = Math.abs(v.speed || 0), p = v.pos, mine = L.vehicle === v || (L.inside > .5 && hyp(p.x - L.pos.x, p.z - L.pos.z) < 5), body = mine ? .62 : 1, d = dist(p);
      if (v.starting && st !== v.starting) play('engine_crank', { pos: p, late: .4 }); st = v.starting; if (was !== null && run !== was && !ev) play(run ? 'engine_start' : 'engine_stop', { pos: p, vary: .01, late: .5 }); was = run;
      rpm += ((run ? clamp(v.rpm || 700, 500, 5200) : 0) - rpm) * Math.min(1, dt * (run ? 11 : 5)); load += (clamp(Math.abs(v.load ?? v.throttleNow ?? 0)) - load) * Math.min(1, dt * 10); if (v.gear !== undefined && v.gear !== gear) { if (gear !== null && sp > 1) { play('gear', { pos: p, gain: mine ? .8 : .5 }); shift = .16; } gear = v.gear; } shift = Math.max(0, shift - dt);
      const miss = clamp(v.misfire || 0), sick = miss > .02 && Math.random() < miss * dt * 14 ? (bangs = .07) : (bangs = Math.max(0, bangs - dt)), on = clamp(rpm / 450) * (sick > 0 ? .35 : 1); if (miss > .3 && Math.random() < miss * dt * .5) play('bang', { pos: p, gain: .25, pitch: 1.4 });
      const push = load * (1 - shift * 4); if (d < 900) {
        if (ev) { const w = clamp(sp / 16); low[0].set({ gain: on * (.3 + w * .8), pitch: .5 + sp * .055 }); high[0].set({ gain: on * (.12 + push * .9) * clamp(sp / 5 + .1), pitch: .5 + sp * .062 }); }
        else { const r = rpm / big; let i = 0; while (i < 3 && r > RPM[i + 1]) i++; const f = i < 3 ? clamp((r - RPM[i]) / (RPM[i + 1] - RPM[i])) : 0; for (let j = 0; j < 4; j++) { const w = j === i ? Math.cos(f * Math.PI / 2) : j === i + 1 ? Math.sin(f * Math.PI / 2) : 0, q = clamp(rpm / RPM[j], .55, 1.75), g = w * on * body * (.3 + clamp((r - 650) / 3400) * .62 + clamp(push) * .3); low[j].set({ gain: g * (j ? Math.sqrt(1 - clamp(push) * .85) : 1), pitch: q }); if (j) high[j - 1].set({ gain: g * Math.sqrt(clamp(push)) * 1.12, pitch: q }); } }
      } else for (const l of [...low, ...high]) l.set({ gain: 0 });
      if (d < 260) {
        // each tyre talks about its own ground; the loop is per kind of ground, not per wheel
        const W = v.wheels, G = { tyres_dirt: 0, tyres_leaves: 0, tyres_wet: 0 }; let slide = 0, spin = 0; if (W?.length) for (const w of W) { const c = w.N === undefined || w.N > 40 ? 1 : 0; G[TYRE[w.s || w.surface] || 'tyres_dirt'] += c / W.length; slide = Math.max(slide, c * Math.max(w.slide || 0, (w.slip || 0) * .8)); spin = Math.max(spin, c * (w.spin || 0)); if (w.hit > .25 && M.clock - bumpT > .12) { bumpT = M.clock; play(w.hit > .8 ? 'bottom' : 'susp', { pos: p, gain: .3 + w.hit * .9, vary: .08 }); if (mine && w.hit > .5) play('gear_light', { gain: w.hit * .6, bus: mix.B.world }); } if (w.flat > .4 && sp > .5) G.tyres_dirt += .4; } else { G[TYRE[ctx.terrain?.surface?.(p.x, p.z)] || 'tyres_dirt'] = 1; slide = v.slip || 0; }
        const roll = Math.pow(clamp(sp / 17), .8) * (v.airborne > .05 ? .15 : 1); for (const n in G) lp(n, G[n] * roll * (mine ? .85 : 1), { pitch: .72 + clamp(sp / 24) * .55 }); const sk = Math.max(clamp((slide - .15) * 1.5) * clamp(sp / 4), spin * .8); lp('skid_dirt', sk, { pitch: .85 + clamp(sp / 20) * .3 + spin * .15 });
        const rat = v.rattle ?? clamp(sp / 9) * clamp((v.bump ?? .4) * 1.4, .15, 1); lp('van_rattle', clamp(rat) * (mine ? 1 : .35) * clamp(sp / 3), { pitch: .85 + clamp(sp / 18) * .4 }); lp('wind_open', mine ? clamp(v.wind ?? sp / 34) * (.55 + (v.windowOpen || 0)) : 0, { pos: undefined, pitch: .9 + sp * .012, bus: mix.B.world, wet: 0 }); if (v.squeal > .03 || X.scrape_metal) lp('scrape_metal', clamp(v.squeal || 0) * .5 + clamp(v.scrape?.k || 0), { pitch: 1.25 - clamp(v.scrape?.k || 0) * .4, pos: v.scrape?.k > .05 && v.scrape.pos ? v.scrape.pos : p }); if (v.hornOn || X.horn) lp('horn', v.hornOn ? 1 : 0); if (v.radioOn || X.mu_bed_calm) lp('mu_bed_calm', v.radioOn ? .8 : 0, { cut: 2400, db: -34 }); if (v.gear === -1 && v.type !== 'pickup' && run || X.beeper) lp('beeper', v.gear === -1 ? .4 : 0);
        if (v.airborne > 0) airT = v.airborne; else if (airT > .18) { play('bottom', { pos: p, gain: clamp(airT * 1.6, .3, 1.4) }); airT = 0; }
      } else for (const n in X) X[n].set({ gain: 0 }); e.t = M.clock; void lastT;
    };
    e.stop = () => { engines.delete(v); for (const l of [...low, ...high, ...Object.values(X)]) l.stop(.4); }; engines.set(v, e); return e;
  }
  let brushT = 0; const brush = (pos, sp = 5) => { if (M.clock - brushT < .16) return; brushT = M.clock; play('brush', { pos, gain: clamp(.3 + sp / 14, .3, 1.3), vary: .1 }); };
  function crash(E = 1000, pos, kind) { const k = E < 6000 ? 'crash_s' : E < 45000 ? 'crash_m' : 'crash_l', g = clamp(Math.pow(E / { crash_s: 2000, crash_m: 18000, crash_l: 140000 }[k], .2), .45, 1.5); play(k, { pos, gain: g, pri: 9 }); if (kind && /tree|trunk|wood/.test(kind)) { play('wood_l', { pos, gain: g }); play('leaf_fall', { pos, gain: 1, delay: .3 }); } else if (/rock|stone|wall/.test(kind || '')) play('stone_l', { pos, gain: g }); if (E > 60000) play('debris_metal', { pos, delay: .35, late: .3 }); M.world?.wild?.({ kind: 'shot', pos, loud: .7 }); if (dist(pos) < 5) mix.bang(clamp(E / 90000)); }

  // ---- things that fly. From the side you hear the blades' tone, from below the wash; climbing and turning load the blades and the tone sags and roughens.
  function flyer(id, kind) { return { id, air: M.loop(kind === 'uav' ? 'uav' : kind === 'fpv' || kind === 'fibre' ? 'fpv' : kind === 'hexa' ? 'hexa' : 'quad', { pos: null, gain: 0 }), wash: kind === 'uav' ? null : M.loop('quad_air', { gain: 0 }), v: 0, vy: 0, ld: .3, x: null, kind }; }
  function fly(f, p, dt, o = {}) {
    if (f.x === null) { f.x = p.x; f.y = p.y; f.z = p.z; } const vx = dt > 0 ? (p.x - f.x) / dt : 0, vy = dt > 0 ? (p.y - f.y) / dt : 0, vz = dt > 0 ? (p.z - f.z) / dt : 0, sp = Math.min(40, hyp(vx, vz)), acc = Math.abs(sp - f.v) / Math.max(dt, .01); f.x = p.x; f.y = p.y; f.z = p.z; f.v += (sp - f.v) * Math.min(1, dt * 5); f.vy += (clamp(vy, -12, 12) - f.vy) * Math.min(1, dt * 5); const load = o.load ?? clamp(.35 + f.vy * .05 + f.v * .018 + clamp(acc / 30) * .3); f.ld += (load - f.ld) * Math.min(1, dt * 6);
    const d = Math.max(1, dist(p)), below = clamp((p.y - L.pos.y) / d), hurt = o.hurt ? 1 + Math.sin(M.clock * 31) * .03 * o.hurt : 1, pitch = (o.rpm ? o.rpm : .86 + f.ld * .34) * hurt; f.air.set({ pos: p, gain: (.55 + f.ld * .7) * (1 - below * .35), pitch }); f.wash?.set({ pos: p, gain: (.3 + f.ld * .8) * (.25 + below * .9), pitch: .9 + f.ld * .25 });
  }
  const land = f => { f.air.stop(.35); f.wash?.stop(.35); };

  // ---- WARDEN's people and small machines, straight from the brain's list
  function units(dt) {
    near = 1e9; const us = ctx.brain?.units; if (!us) return; for (const u of us) {
      const d = hyp(u.x - L.pos.x, u.z - L.pos.z), man = u.kind === 'guard' || u.kind === 'officer' || u.kind === 'operator' || u.kind === 'handler', ok = u.alive !== false; if (ok && man && !u.asleep && d < near) near = d; let c = crew.get(u.id ?? u); if (!c) crew.set(u.id ?? u, c = { x: u.x, z: u.z, run: rnd(0, .5), v: 0 }); if (u.robot && bots.has(u.robot)) continue; if (/^(biped|hound|mule|humanoid|worker)$/.test(u.kind)) { if (!u.robot && !c.bot) c.bot = robot({ type: u.kind, pos: u, get link() { return u.link; }, get state() { return u.alive === false ? 'dead' : 'up'; } }); continue; }
      const v = dt > 0 ? Math.min(9, hyp(u.x - c.x, u.z - c.z) / dt) : 0; c.x = u.x; c.z = u.z; c.v += (v - c.v) * Math.min(1, dt * 6);
      if (/^(hunter|uav|fibre|fpv|quad|hexa|interceptor)$/.test(u.kind)) { if (ok && !u.grounded && !u.docked) { if (!c.f) { c.f = flyer(u.id, u.kind); if (d < 140 && u.kind !== 'uav') play('drone_up', { pos: u, late: .5 }); } if (d < 1700) fly(c.f, u, dt, { hurt: u.hp !== undefined && u.max ? 1 - u.hp / u.max : 0 }); } else if (c.f) { land(c.f); c.f = null; if (ok && d < 200) play('drone_down', { pos: u, late: .5 }); } }
      else if (man || u.kind === 'dog') { if (!ok || d > 70 || u.vehicle || u.seated || M.clock - (c.own || -9) < 2) continue; c.run += c.v * dt; const st = u.kind === 'dog' ? .5 : c.v > 3 ? 1.25 : .78; if (c.run > st) { c.run = c.v < .2 ? 0 : rnd(0, .06); if (u.kind === 'dog') play('scurry', { pos: u, gain: .4 }); else M.you.step({ pos: u, by: u, speed: Math.max(1.1, c.v), stance: u.crouch ? 'crouch' : 'stand', kg: 18 }); } }
      else if (u.kind === 'sentry') { if (!ok || d > 130) { c.l?.stop(.3); c.l = null; continue; } c.run += c.v * dt; if (c.run > .62) { c.run = 0; play('sentry_step', { pos: u, gain: .8 }); } (c.l ||= M.loop('servo', { pos: u, gain: 0 })).set({ pos: u, gain: clamp(c.v * .6 + .06) }); if (u.yaw !== undefined) { if (Math.abs(u.yaw - (c.yaw ?? u.yaw)) > .5) { play('sentry_turn', { pos: u, gain: .7 }); c.yaw = u.yaw; } c.yaw ??= u.yaw; } }
    } if (crew.size > us.length + 30) for (const [k, c] of crew) if (!us.some(u => (u.id ?? u) === k)) { drop(c); crew.delete(k); }
  }
  const drop = c => { if (c.f) land(c.f); c.l?.stop(.2); c.f = c.l = null; };

  // ---- bodies. The program walks like a clock, WARDEN drives them square and mute, a person inside one overshoots, fidgets and breathes.
  const FLY = /hunter|fibre|fiber|fpv|quad/, STATIC = /dock|rig/;
  function robot(r) { if (!r || bots.has(r)) return bots.get(r); const b = { r, st: 0, tick: rnd(0, 4), fid: rnd(1, 4), talkT: rnd(2, 9), link: null, sv: 0, last: 0, five: 0, tone: null, x: null, own: 0 }; if (bots.size < 40) bots.set(r, b); return b; }
  function bot(b, dt) {
    const r = b.r, p = r.root?.position || r.pos; if (!p || STATIC.test(r.type || '')) return; const d = dist(p), dead = /dead|crashed/.test(r.state || ''), S = r.sounds || {}, link = r.link || 'idle';
    if (FLY.test(r.type || '')) { const up = r.state === 'flying' && !dead; if (up && d < 900) { b.f ||= flyer(0, r.type); fly(b.f, p, dt, { load: S.load, hurt: 0 }); } else if (b.f) { land(b.f); b.f = null; } if (d < 200) for (const e of S.events || []) happen(b, e, d, link); return; }
    if (d > 130 || dead) { b.m?.set({ gain: 0 }); b.t?.set({ gain: 0 }); return; } const hound = r.type === 'hound', loopy = link === 'warden' ? 'w' : link === 'ridden' ? 'r' : link === 'lost' ? 'x' : 'i';
    // motor under load. WARDEN: on and off like a switch. Person: rises late, runs past, comes back. Program: even.
    const want = clamp(S.servo ?? (r.drive ? Math.abs(r.drive.speed || 0) * .4 + Math.abs(r.drive.turn || 0) * .3 : 0)); let g = want, pitch = .9 + clamp(S.load ?? .4) * .25; if (loopy === 'w') { g = want > .12 ? .55 + want * .3 : 0; pitch = 1.12; b.sv = g; } else if (loopy === 'r') { b.sp = (b.sp || 0) + ((want - b.sv) * 42 - (b.sp || 0) * 5.2) * dt; b.sv += b.sp * dt; g = Math.max(0, b.sv); pitch += clamp(b.sp * .12, -.16, .2); } else { b.sv += (want - b.sv) * Math.min(1, dt * 9); g = b.sv; }
    b.m ||= M.loop(hound ? 'dog_motor' : 'servo', { pos: p, gain: 0 }); b.m.set({ pos: p, gain: g * (hound ? 1 : .9), pitch, tc: loopy === 'w' ? .012 : .05 }); if (link !== b.link) { if (b.link && d < 90) { if (loopy === 'x') b.five = 5; else if (loopy === 'w') M.synth.synth({ kind: 'beep', freq: 1975, time: .07, gain: .5 }, p, { near: 5 }); else if (loopy === 'r') play('radio_key', { pos: p, gain: 1.6, fx: 'robot' }); } b.link = link; b.beepT = 0; }
    // WARDEN's bodies carry a thin steady tone you can only hear close by
    if (loopy === 'w' && d < 45) { b.t ||= M.loop('ev_whistle', { pos: p, gain: 0, wet: .2 }); b.t.set({ pos: p, gain: .34, pitch: 1.5, db: -36 }); } else b.t?.set({ gain: 0 });
    if (loopy === 'x' && b.five > 0 && (b.beepT -= dt) <= 0) { b.beepT = .42; b.five--; M.synth.synth({ kind: 'beep', freq: 1050 - (5 - b.five) * 60, time: .14, gain: .8 }, p, { near: 7 }); if (!b.five) play('servo_move', { pos: p, gain: 1.2, pitch: .6, delay: .3 }); }
    if (loopy === 'i' && (b.tick -= dt) < 0) { b.tick = 4; if (d < 45) play('servo_move', { pos: p, gain: .4, pitch: 1.3, vary: 0, len: .22 }); }                       // the head goes tick, every four seconds, exactly
    if (loopy === 'r') { if ((b.fid -= dt) < 0) { b.fid = rnd(.8, 3.6); if (d < 45 && want < .25) play('servo_move', { pos: p, gain: rnd(.3, .8), pitch: rnd(.85, 1.2), vary: .1 }); } if ((b.talkT -= dt) < 0) { b.talkT = rnd(6, 16); if (d < 40) play(Math.random() < .6 ? 'breath_out' : 'murmur', { pos: p, gain: rnd(.7, 1.2), db: -33, fx: 'robot', len: 1.4 }); } const vo = r.voice?.talking || 0; if (vo > .2 && M.clock - b.last > 1.2) { b.last = M.clock; play('murmur', { pos: p, gain: vo, db: -29, fx: 'robot', len: 1.3 }); } }
    for (const e of S.events || []) happen(b, e, d, link);
    if (!S.events) { if (b.x === null) { b.x = p.x; b.z = p.z; } const m = hyp(p.x - b.x, p.z - b.z); b.x = p.x; b.z = p.z; b.own += Math.min(m, .5); const st = (hound ? .34 : .62) * (loopy === 'r' ? 1 + Math.sin(M.clock * 3.1) * .22 : 1); if (b.own > st) { b.own = 0; happen(b, { kind: 'step', x: p.x, y: p.y, z: p.z, k: .6 }, d, link); } }
  }
  function happen(b, e, d, link) {
    const p = { x: e.x ?? b.r.pos.x, y: e.y ?? b.r.pos.y, z: e.z ?? b.r.pos.z }, k = clamp(e.k ?? .6, .1, 1.5), hound = b.r.type === 'hound'; if (e.kind === 'step') { if (M.clock - b.st < .06) return; b.st = M.clock; const even = link !== 'ridden', soft = M.you.ground(M.you.surfaceAt(p)); play(hound ? 'dogstep' : 'bodystep', { pos: p, gain: (even ? .85 : rnd(.6, 1.25)) * (.6 + k * .5), pitch: link === 'warden' ? 1.06 : 1, vary: even ? .008 : .09 }); if (d < 45) play('step_' + soft, { pos: p, gain: hound ? .35 : .75, vary: even ? .015 : .08 }); if (!even && d < 30 && Math.random() < .5) play('servo_move', { pos: p, gain: .5, delay: .07, pitch: rnd(.9, 1.15) }); }
    else if (e.kind === 'servo') play('servo_move', { pos: p, gain: k, vary: link === 'ridden' ? .1 : .01 }); else if (e.kind === 'clank' || e.kind === 'snap') M.matter.impact('metal', 4 + k * 30, p, { mass: 6 }); else if (e.kind === 'fall') { M.matter.impact('machine', 300 * k, p, { mass: hound ? 30 : 70, mat2: 'dirt' }); play('machine_fault', { pos: p, delay: .3 }); } else if (e.kind === 'spark') M.matter.spark(p, k); else if (e.kind === 'dock') play('mag_in_big', { pos: p, gain: k }); else if (e.kind === 'grab') play('grab', { pos: p, gain: k });
  }

  let scanT = 0;
  function update(dt) {
    if ((scanT -= dt) < 0) { scanT = .4; for (const v of ctx.vehicles?.list || []) if (!engines.has(v) && v.pos && !v.gone && dist(v.pos) < 220 && (v.running ?? (v.driver || Math.abs(v.speed || 0) > .3))) engine(v); for (const [v, e] of engines) if ((v.gone || v.disposed) || (dist(v.pos) > 1200)) e.stop(); const R = ctx.robots?.list; if (R) { for (const r of R) if (!bots.has(r)) robot(r); if (R.length) for (const [r, b] of bots) if (r.disposed || r.gone) { b.m?.stop(); b.t?.stop(); if (b.f) land(b.f); bots.delete(r); } } }
    for (const e of engines.values()) e.tick(dt); units(dt); for (const b of bots.values()) bot(b, dt);
  }
  return { engine, engines, robot, bots, crew, brush, crash, update, get near() { return near; }, own(u) { const c = crew.get(u?.id ?? u); if (c) c.own = M.clock; }, reset() { for (const c of crew.values()) drop(c); crew.clear(); for (const b of bots.values()) { b.m?.stop(); b.t?.stop(); if (b.f) land(b.f); } bots.clear(); } };
}
