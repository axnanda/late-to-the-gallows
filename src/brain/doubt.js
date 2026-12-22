// What they make of things nobody can explain: of each other, of the machines beside them, and of what comes down on their heads.
//   tell(u, v, {sure, from, fact})   u has heard something about v. Words weigh little, the same voice again nearly nothing, three things in one minute look like
//                                    what they are. What he has seen for himself (fact: he was shot at) weighs more and does not fade.
//   ease(u, v, k)                    a word for him
//   fell(u, {what, by, thing, hard}) something hit him, and nobody fired
// Little by little: he looks at him twice (LOOK), walks over and asks (ASK), and then turns on him (TURN). A machine cannot answer.
// With the mast up WARDEN sees both of them and talks them down after a while. Without it nobody does.
import { clamp, dist } from './util.js';
const LOOK = .32, ASK = .62, TURN = 1, OVER = .55;

export function createDoubt(B) {
  const { units, W, mem, talk, rand } = B, now = () => B.clock, book = new Map(), scenes = []; let t = 0;
  const page = (u, v) => { let m = book.get(u); if (!m) book.set(u, m = new Map()); let d = m.get(v); if (!d) m.set(v, d = { k: 0, fact: 0, from: new Map(), t: -99, asked: -999, since: 0 }); return d; }, of = (u, v) => book.get(u)?.get(v)?.k || 0;
  const called = v => v.K.person ? v.who || v.name : v.kind === 'dog' ? 'the dog' : v.name, cap = s => s[0].toUpperCase() + s.slice(1);
  // How easily he believes ill of him: a nervous man sooner than a steady one, anything of a machine, nothing much of an officer or of the man he walks with.
  const easy = (u, v) => (u.K.person ? 1.35 - .6 * u.nerve : .8) * (v.K.machine ? 1.5 : v.kind === 'officer' ? .65 : v === u.pair ? .5 : 1);
  function tell(u, v, { sure = .4, from = 'somebody', fact = false } = {}) {
    if (!u?.alive || !v?.alive || u === v || u.out_ || u.tied || !(u.K.person || u.K.gun) || v.K.fixed) return 0; const d = page(u, v), n = d.from.get(from) || 0; d.from.set(from, n + 1);
    const k = (fact ? .5 : .15 + .35 * clamp(sure)) * easy(u, v) * (fact ? .7 : .3) ** n * (!fact && now() - d.t < 20 ? .4 : 1); d.k = Math.min(1.7, d.k + k); if (fact) d.fact = Math.min(1.2, d.fact + k); d.t = now();
    if (d.k > LOOK && !u.sees && dist(u, v) < 60) { u.lookAt = { x: v.x, z: v.z }; u.lookT = 3 + 2 * d.k; } if (!fact && u.K.person) talk.mutter(u, v.K.person ? talk.pick([`${cap(called(v))}? No.`, `I have known ${called(v)} for a year.`, `Funny. What was ${called(v)} doing there?`]) : talk.pick([`I never liked ${called(v)}.`, `Who drives ${called(v)} right now?`, 'They say it cannot turn on us. They say.']), 'doubt' + v.id, 12); return d.k;
  }
  function ease(u, v, k = .3) { const d = book.get(u)?.get(v); if (d) d.k = Math.max(d.fact * .6, d.k - k); }
  function turn(u, v, d) {
    if (u.foe || !u.K.gun || u.gunDown || u.sees || u.job?.type === 'surrender') return; u.foe = v; d.since = now(); d.calls = 0; B.nav.cancel(u); u.path = null; u.goal = null; B.raise(1); B.emit('turned', { unit: u, on: v });
    talk.urgent(u.name, v.K.machine ? talk.pick([`${cap(called(v))} has turned. Take it down!`, `That thing is not ours any more! Shoot it!`]) : talk.pick([`${cap(called(v))} is one of them! I see you, ${called(v)}!`, `It is ${called(v)}. It was ${called(v)} all along!`]), 'turned' + u.id);
  }
  // Somebody shot at him, or struck him, and it was one of ours.
  function burned(u, by, hard) { const d = page(u, by); tell(u, by, { fact: true, from: 'hurt' }); if (by.foe === u) { d.fact = Math.max(d.fact, .9); d.k = Math.max(d.k, TURN + .1); } else if (!hard) d.k = Math.min(d.k, .95 + d.from.size * .03); }

  // ---- something came down on him. Once is bad luck. But what hands have made says so to whoever bends over it, and twice is no luck at all.
  function fell(u, { what = 'something', by, thing, hard }) {
    const own = by?.K && !(by.hacked > 0) && by !== u ? by : null, a = /^(a|an|the|some)/.test(what) ? what : 'a ' + what.toLowerCase(); if (own) { if (u.alive && !u.out_ && u.K.person) talk.mutter(u, talk.pick([`Watch it, ${called(own)}!`, `${cap(called(own))}! Are you blind?`]), 'watchit', 20); burned(u, own, hard); return; }
    const mine = by === 'you' || by === 'player' || by === B.world.ctx?.player, made = mine || !!thing?.mod || thing?.by === 'player'; if (u.alive && !u.out_ && u.K.person && !u.asleep) { talk.mutter(u, talk.pick(hard ? ['Ah! God. Where did that come from?', `Argh! ${cap(a)}!`] : ['Ow. What the...', 'Hey!']), 'ow', hard ? 28 : 14); u.lookAt = { x: u.x + (rand() - .5) * 6, z: u.z + (rand() - .5) * 6 }; u.lookT = 4; u.itch = (u.itch || 0) + .5; u.itchT = now(); }
    if (!hard) return; mem.mishaps = (mem.mishaps || 0) + 1; u.mishap = { what: a, t: now(), n: mem.mishaps }; scenes.push({ x: u.x, z: u.z, what: a, made, t: now(), who: u, look: 0 }); if (scenes.length > 8) scenes.shift(); if (u.alive && !u.out_) { B.raise(1); if (B.net(u)) talk.say(u.name, `${cap(a)} just hit me, ${talk.place(u.x, u.z).at}.`, 'mishap', 6); }
    if (mem.mishaps === 2) B.later(9, () => { B.raise(2); talk.adapt('mishaps', 'Twice tonight something came down on one of us. That is not bad luck. Look up before you walk under anything.'); });
  }
  const luck = u => !!u.mishap && u.mishap.n < 2 && now() - u.mishap.t < 900;
  function bend(dt) {                                         // somebody stands over it and looks
    for (let i = scenes.length - 1; i >= 0; i--) { const s = scenes[i]; if (now() - s.t > 900) { scenes.splice(i, 1); continue; } if (!s.made) continue; const v = units.find(v => v !== s.who && v.alive && v.K.person && !v.out_ && !v.tied && !v.sees && dist(v, s) < 4); if (!v || (s.look += dt) < 4) continue; scenes.splice(i, 1); B.raise(2); B.senses.why('sign', null, { kind: 'broken', what: 'what you had rigged' }); B.senses.report(v, s.x, s.z, 70, .45); talk.say(v.name, `${cap(s.what)}, and it did not fall by itself. Somebody made this, ${talk.place(s.x, s.z).at}.`, 'made', 3); }
  }

  const free = u => B.plan.able(u) && !u.sees && (!u.job || ['patrol', 'post', 'hold', 'idle', 'look'].includes(u.job.type));
  function step(dt) {
    if ((t += dt) < .5) return; const e = t; t = 0; if (scenes.length) bend(e);
    for (const [u, m] of book) for (const [v, d] of m) {
      if (!u.alive || !v.alive || v.out_ || v.tied || v.surrendered) { m.delete(v); if (u.foe === v) settle(u); continue; } d.k = Math.max(d.fact * .6, d.k - e * .0022); if (d.k <= .01) { m.delete(v); continue; } if (u.out_ || u.tied || u.asleep) { if (u.foe) settle(u); continue; }
      if (u.foe === v) { const s = now() - d.since; if (d.k < OVER || s > 60 || u.sees || u.running || dist(u, v) > 120) { settle(u); if (s > 60) d.k = Math.min(d.k, .8); continue; } if (B.net(u) && s > 12 + 9 * d.calls) { d.calls++; d.k -= d.fact > .6 ? .12 : .4; talk.urgent('WARDEN', d.calls > 1 ? `${u.name}. Put it down. ${cap(v.name)} is ours. I am looking at you both.` : `Cease fire, ${u.name}! ${cap(v.name)} is ours!`, 'cease' + u.id); } continue; }
      if (d.k >= TURN && dist(u, v) < 90 && (free(u) || u.job?.quiz === v || d.fact > .4)) { turn(u, v, d); continue; }
      if (u.job?.quiz === v) { if (dist(u, v) < 3.4) question(u, v, d); continue; } if (d.k >= ASK && u.K.person && now() - d.asked > 90 && W.alert < 3 && dist(u, v) < 140 && free(u)) { d.asked = now(); B.plan.give(u, 'order', null, { follow: v, quiz: v, until: now() + 45, ordered: true, keep: 0 }); u.goal = { x: v.x, z: v.z }; u.arrived = false; u.wantPath = true; }
    }
  }
  function question(u, v, d) {
    u.job = null; u.lookAt = { x: v.x, z: v.z }; u.lookT = 6; if (!v.K.person) { d.k += .16; talk.mutter(u, talk.pick(['Say something. Go on.', 'Nothing. It just looks at you.', 'Who is in there?']), 'quiz', 12); return; }
    v.lookAt = { x: u.x, z: u.z }; v.lookT = 6; talk.mutter(u, talk.pick([`Where were you just now, ${called(v)}?`, `${cap(called(v))}. Show me your band.`, 'What is the word tonight? Say it.']), 'quiz', 14); B.emit('quiz', { unit: u, who: v });
    B.later(2.4, () => { if (!u.alive || !v.alive) return; if (d.fact > .3) { d.k += .2; talk.mutter(v, talk.pick(['Get that out of my face.', 'Are you out of your mind?']), 'answer', 14); return; } d.k = Math.min(d.k, .4); talk.mutter(v, talk.pick(['Right here, all night. What is wrong with you?', `${B.guise ? B.guise.word()[0].toUpperCase() + B.guise.word().slice(1) : 'Granite'}. The word is ${B.guise?.word() || 'granite'}. Happy?`]), 'answer', 14); tell(v, u, { sure: .3, from: 'quiz' }); });
  }
  function settle(u) { u.foe = null; u.out.fire = false; u.path = null; u.goal = null; u.job = null; }
  return { tell, ease, fell, burned, luck, of, step, reset() { for (const u of units) u.foe = undefined; book.clear(); scenes.length = 0; }, book, scenes };
}
