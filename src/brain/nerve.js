// Nerve, wounds and what men do for each other. Fear is a number the others can lower and you can raise.
import { clamp, dist, lerp, compass, yawTo } from './util.js';
import { bearing } from '../signal.js';

const TAKES = { sick: [-.5, -.35], pain: [-.3, 0], calm: [-.1, -.3], sleep: [-.5, -.6], alert: [.05, .3], strength: [.12, 0], warmth: [0, -.05] };          // for a full dose: how much faster he walks, how much sharper he is
export function createNerve(B) {
  const { world, units, W, mem, talk, rand } = B, now = () => B.clock, near = (u, r) => units.some(v => v !== u && v.alive && v.K.person && !v.out_ && !v.surrendered && dist(u, v) < r);
  const N = {
    shaken: u => u.fear > .35 + .5 * u.nerve, broken: u => u.fear > .72 + .55 * u.nerve,
    add(u, k) { if (u.K.person) u.fear = clamp(u.fear + k * (1.35 - u.nerve), 0, 1.6); },
    // Something terrible happened near here.
    shock(x, z, r, k) { for (const u of units) if (u.alive && u.K.person) { const d = Math.hypot(u.x - x, u.z - z); if (d < r) { N.add(u, k * (1 - d / r)); u.suppressed = Math.min(1, u.suppressed + .7 * (1 - d / r)); } } },
    // He sees a friend on the ground. Worse when nobody heard a shot.
    saw(u, b) { N.add(u, .22 + (b.silent ? .2 : 0)); if (N.shaken(u)) talk.mutter(u, talk.pick(['Oh God.', `${b.who || b.name}. ${b.who || b.name}, get up.`, 'No, no, no.']), 'saw', 20); },
    // Rounds going by. dir is how the bullet flies; who is under fire learns where from.
    near(u, miss, dir, d) { const k = clamp(1.15 - miss / 3) * (u.K.person ? 1 : .2); if (k <= 0) return; u.suppressed = Math.min(1, u.suppressed + .42 * k); N.add(u, .05 * k); u.peek = Math.min(u.peek, -.2); if (dir && !u.sees) { const a = Math.atan2(-dir.x, dir.z); u.lookAt = { x: u.x + Math.sin(a) * 50, z: u.z - Math.cos(a) * 50 }; u.lookT = 3; B.senses.know(u, u.lookAt.x, u.lookAt.z, 40); } },

    // Every half second for every man.
    tick(u, dt) {
      if (u.out_) return bleed(u, dt); if (u.surrendered) return kneeling(u, dt); if (u.asleep) return;
      const hot = W.phase === 'contact', pals = units.filter(v => v !== u && v.alive && v.K.person && !v.out_ && dist(u, v) < 22), boss = pals.some(v => v.kind === 'officer');
      let f = -.018 - .012 * Math.min(2, pals.length) - (boss ? .02 : 0); if (hot && !pals.length) f += .034; if (u.suppressed > .7) f += .045; if (!W.relay && W.alert >= 2) f += .012; if (W.alert && u.lamp < .5 && (world.light?.() ?? .8) < .25) f += .012; if (u.hp < u.maxHp * .5) f += .01;
      u.fear = clamp(u.fear + f * dt * (f > 0 ? 1.35 - u.nerve : 1), 0, 1.6);
      if (N.broken(u) && !u.running && u.job?.type !== 'flee' && u.job?.type !== 'cower' && u.kind !== 'officer') run(u);
      if (u.running && u.fear < .3 + .3 * u.nerve) { u.running = false; u.job = null; talk.say(u.name, 'I am all right. I am coming back.', 'back' + u.id, 10); }
      // close, caught, and nobody to help: hands up
      if (hot && u.sees && dist(u, u.seen) < 13 && (u.reloadT > 0 || u.mag <= 0 || u.hp < u.maxHp * .45 || !near(u, 25)) && u.fear > .5 + .5 * u.nerve) N.surrender(u);
    },

    // ---- WORLD: what he swallowed, how tired he is, what a wish does to his legs and his eyes. fit: how fast, wits: how sharp. 1 is as he came. Asked for one body a frame.
    fit(u) {
      const t = u.tired || 0; let p = 1 - .35 * t, w = 1 - .4 * t; if (u.dosed) { let any = false; for (const k in u.dosed) { const q = u.dosed[k], n = q.n; if (now() > q.end) { delete u.dosed[k]; continue; } any = true; const e = TAKES[k]; if (e) { p *= 1 + e[0] * n; w *= 1 + e[1] * n; } } if (!any) u.dosed = undefined; }
      p *= world.bend?.(u, 'speed') ?? 1; u.fit = Math.abs(p - 1) < .002 ? 1 : clamp(p, .15, 3); u.wits = Math.abs(w - 1) < .002 ? 1 : clamp(w, .15, 1.6);
    },
    dose(u, k, n, secs = 60) {
      if (!u.alive || !u.K.person) return; if (n <= 0) { if (u.dosed) delete u.dosed[k]; return; } (u.dosed ||= {})[k] = { n: clamp(n), end: now() + secs }; N.fit(u);
      if (k === 'calm' || k === 'steadiness') { u.fear = Math.max(0, u.fear - n * (k === 'calm' ? 1 : .4)); u.suppressed *= 1 - n; } else if (k === 'pain') N.add(u, .25 * n); else if (k === 'alert') u.tired = clamp((u.tired || 0) - n);
      else if (k === 'sick' && n > .3) { talk.mutter(u, talk.pick(['I am going to be sick.', 'Something I ate. God.']), 'sick', 14); if (!u.sees) B.plan.order(u, { order: 'sit', for: 4 + 14 * n }); }
      else if (k === 'sleep') { u.tired = clamp((u.tired || 0) + n * .6); if (n < .5 || u.out_ || u.tied) return; talk.mutter(u, talk.pick(['I need to sit down a minute.', 'Why am I so...', 'My legs are gone.']), 'drowsy', 12); const doze = u.dosed.sleep; B.later(3 + 14 * (1 - n), () => { if (u.dosed?.sleep !== doze || !u.alive || u.out_ || u.tied) return; u.mishap = { what: 'a drug', t: now(), n: 9, dosed: true }; B.brain.takedown(u, 'sleep'); B.later(Math.max(60, secs), () => { if (u.asleep && !u.alive && !u.tied && !u.held && !u.gone) N.wake(u); }); }); }
    },

    // ---- giving up
    // You tell him to. Fear, surprise, being alone and your nearness decide. Returns true when his hands go up.
    demand(u, o = {}) {
      if (!u?.alive || !u.K.person || u.out_ || u.surrendered) return !!u?.surrendered; const d = o.d ?? 6, back = !u.sees && u.aware < .6; u.demandT = now();
      const k = .15 + u.fear * .5 + (back ? .55 : 0) + (near(u, 18) ? -.35 : .2) + (d < 5 ? .2 : d > 12 ? -.4 : 0) + (u.reloadT > 0 || u.mag <= 0 ? .25 : 0) + (u.hp < u.maxHp * .5 ? .2 : 0) - u.nerve * .55 + (o.aim === false ? -.5 : 0); if (k > .45 + rand() * .15) return N.surrender(u);
      u.aware = Math.max(u.aware, 1); u.lookAt = o.at || null; u.lookT = 3; talk.mutter(u, talk.pick(['HERE! He is HERE!', 'Not today.', 'Gun! GUN!']), 'refuse', 60); return false;
    },
    surrender(u) { if (u.surrendered) return true; u.surrendered = { t: now(), lost: 0 }; u.call = undefined; u.running = false; u.path = null; B.nav.cancel(u); B.plan.give(u, 'surrender', null); u.out.fire = false; talk.mutter(u, talk.pick(['Okay. Okay! Do not.', "I'm done. I'm done. Look, hands.", 'They pay me nineteen an hour. Please.', 'I have a kid. Okay? Okay.']), 'surrender', 25); B.emit('surrender', { unit: u }); return true; },
    tie(u) { if (!u.surrendered && !u.asleep) return false; u.tied = true; u.deadT = now(); u.found = false; B.emit('tied', { unit: u }); return true; },
    // What a man with his hands up tells you: three of his friends, and what WARDEN wants right now.
    ask(u) { if (!u.surrendered || u.asked) return null; u.asked = true; const L = units.filter(v => v !== u && v.alive && v.K.person && !v.out_).sort((a, b) => dist(a, u) - dist(b, u)).slice(0, 3); for (const v of L) { v.tagged = true; B.emit('tag', { unit: v, by: 'talk' }); } const first = L[0], text = first ? `${first.who || first.name} is ${talk.place(first.x, first.z).at}. ${W.said ? 'The machine told us: ' + W.said : 'Nobody told us anything.'}` : 'There is nobody left. It is just me and that thing in the box.'; talk.mutter(u, text, 'ask', 8); return { text, units: L }; },

    // ---- wounds
    // He goes down but is alive: he crawls, he calls, and he has a minute or two.
    down(u, dir) { u.out_ = 'down'; u.found = false; u.deadT = now(); u.call = undefined; u.surrendered = null; u.running = false; u.sees = false; u.bleedT = 70 + rand() * 45; u.cryT = (u.aware < .9 ? 12 : 5) + rand() * 1.5; for (const b of units) if (b.helper === u) { b.helper = null; b.riskT = now(); } u.gunDown = true; u.path = null; B.nav.cancel(u); B.plan.give(u, 'down', null); const o = u.out; o.fire = false; o.aim = 0; o.moveX = o.moveZ = 0; B.emit('unitHurt', { unit: u, dir }); if (u.pair) { u.pair.trail = false; } },
    help(b, u) {
      if (now() - (b.riskT ?? -99) < 45) return;
      if (b.helper?.alive && b.helper.job?.who === b) return; const L = units.filter(v => v !== b && v.alive && v.K.person && !v.out_ && !v.surrendered && !v.running && !N.shaken(v) && v.job?.type !== 'rescue' && dist(v, b) < 90).sort((p, q) => dist(p, b) - dist(q, b)), v = u && !u.out_ && u.K.person && L.includes(u) ? u : L[0]; if (!v) return;
      b.helper = v; B.plan.give(v, 'rescue', { x: b.x, z: b.z }, { who: b, risk: true, keep: 0 }); talk.say(v.name, talk.pick([`I'm coming, ${b.who || b.name}. Hold on.`, `Going for ${b.who || b.name}. Cover me.`]), 'help', 4); const c = L.find(q => q !== v); if (c && W.phase === 'contact') { B.plan.give(c, 'suppress', { x: c.x, z: c.z }, { face: W.target, keep: 0 }); talk.say(c.name, 'Covering.', 'cover', 8); }
    },
    treated(b) { b.out_ = 'hurt'; b.hp = Math.max(b.hp, b.maxHp * .32); b.bleedT = 1e9; b.found = true; B.emit('unitTreated', { unit: b }); talk.say(b.name, talk.pick(['Thanks. I owe you one.', 'It is through and through. I will live.']), 'treated', 10); },
    // A sleeping man is shaken awake and tells what he knew.
    rouse(b, u) { if (b.rousing || !b.asleep) return; const L = units.filter(v => v.alive && v.K.person && !v.out_ && !v.surrendered && !v.op && !v.inside && dist(v, b) < 220).sort((p, q) => dist(p, b) - dist(q, b)), v = u?.K.person ? u : L[0]; if (!v) return; b.rousing = v; B.plan.give(v, 'wake', { x: b.x, z: b.z }, { who: b, keep: 0 }); },
    wake(b) {
      if (b.alive && !b.tied) return; mem.woken = (mem.woken || 0) + 1; const k = b.takenAt; b.alive = true; b.asleep = false; b.tied = false; b.found = false; b.rousing = null; b.surrendered = null; b.hp = Math.max(b.hp, b.maxHp * .7); b.aware = 0; b.fear = Math.max(b.fear, .3); b.job = null; b.told = false; B.emit('unitUp', { unit: b });
      B.later(1.5, () => { if (!b.alive) return; const at = k ? talk.place(k.x, k.z).at : null; const h = b.mishap && k && Math.abs(b.mishap.t - k.t) < 2 ? b.mishap : null; b.mishap = undefined; if (h) B.raise(1); else { B.senses.why('told', null, { name: b.name }); B.raise(2); } if (h) { talk.urgent(b.name, h.dosed ? 'I went out like a light. There was something in what I had.' : `${h.what[0].toUpperCase() + h.what.slice(1)} on my head${at ? `, ${at}` : ''}. I never saw where it came from.`, 'told' + b.id); return; } if (k) B.senses.report(b, k.x, k.z, 20 + Math.min(120, (now() - k.t) * 1.4), .5); talk.urgent(b.name, at ? `He came up behind me, ${at}. One man. ${mem.kit === 'digital' ? 'Lights on his face.' : 'Nothing on him, no lights, no radio.'}` : 'Somebody put me down. I never saw him.', 'told' + b.id); });
    },
  };
  // He runs: to the barn, or away down the road when the barn is the wrong side of the trouble.
  function run(u) { u.running = true; const T = u.know, home = B.home, toward = dist(home, T) < dist(u, T) - 5, away = Math.atan2(u.x - T.x, u.z - T.z); const g = toward || dist(u, home) < 25 ? { x: u.x + Math.sin(away) * 60, z: u.z + Math.cos(away) * 60 } : home; B.plan.give(u, 'flee', B.plan.ground(g.x, g.z), { keep: 0 }); talk.say(u.name, talk.pick(['No. No, I am not doing this.', 'I am out! I am getting out!', 'They do not pay me for this!']), 'run' + u.id, 12); B.emit('fled', { unit: u }); }
  function kneeling(u, dt) {
    if (u.tied) return; const s = u.surrendered, P = u.know, away = dist(u, P) > 18; s.lost = u.sees || !away && now() - u.know.t < 12 ? 0 : s.lost + dt; if (s.lost < 12) return;
    // nobody is watching him any more
    u.surrendered = null; if (u.nerve > .42) { B.raise(2); B.senses.report(u, u.know.x, u.know.z, 18, .6); talk.urgent(u.name, `He had me on my knees, ${talk.place(u.x, u.z).at}! He went ${compass(bearing(u.x, u.z, u.know.x, u.know.z))}!`, 'escape' + u.id); u.told = true; u.job = null; }
    else { u.gone = true; talk.mutter(u, 'I am going home. I am just going home.', 'home', 12); const r = world.wayOut?.() || { x: B.home.x - 330, z: B.home.z - 40 }; B.plan.give(u, 'leave', r, { keep: 0 }); u.found = true; B.emit('quit', { unit: u }); }
  }
  function bleed(u, dt) {
    if (u.out_ !== 'down') { u.fear = clamp(u.fear - .02 * dt); return; } u.bleedT -= dt; u.cryT -= dt; if (u.bleedT <= 0) { B.brain.kill(u, null, { bled: true }); return; }
    if (u.cryT <= 0) { u.cryT = 7 + rand() * 6; const at = talk.place(u.x, u.z).at; if (!u.cried && u.jammed <= 0 && W.relay) { u.cried = true; const luck = B.doubt?.luck(u); B.raise(luck ? 1 : 2); talk.urgent(u.name, luck ? `${u.mishap.what[0].toUpperCase() + u.mishap.what.slice(1)} came down on me, ${at}. I can't get up.` : `I'm hit. ${at[0].toUpperCase() + at.slice(1)}. I can't get up.`, 'medic' + u.id); u.found = true; N.help(u); } else { talk.mutter(u, talk.pick(['Help me.', 'Somebody. Please.', 'God, it hurts.', 'Do not leave me here.']), 'cry', 32); for (const v of units) if (v !== u && v.alive && v.K.person && !v.out_ && dist(u, v) < 32) { u.found = true; N.help(u, v); break; } } }
    else if (u.found && !u.helper?.alive && rand() < .1) N.help(u);
  }
  return N;
}
