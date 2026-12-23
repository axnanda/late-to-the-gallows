// What he passes for. Whoever wears their jacket is one of them, from far enough and in bad light. Close by they look at faces, ask for the word of the evening, and
// WARDEN counts bands. `P.guise = {looks, beyond}` comes from matter (world.js): any thing on his body with signs {looks, beyond}, or a written `looks`.
//   fools(u, P, d, v, step, o)  -> true: this pair of eyes is taken in, or busy asking | a factor for how fast it makes him out
// The word: one a night. Men ask each other (chat.js 'word'); who has overheard it says it by himself when he is asked. Spoken over the radio it works, too.
import { clamp, lerp } from './util.js';
const WORDS = ['granite', 'maple', 'lantern', 'otter', 'kettle', 'copper', 'birch', 'shovel'];

export function createGuise(B) {
  const { W, mem, talk, rand, units } = B, now = () => B.clock, G = { asked: null, off: null }; let saidT = -99;
  G.word = () => mem.word ||= WORDS[Math.floor(rand() * WORDS.length)]; const spoke = t => new RegExp('\\b' + G.word() + '\\b', 'i').test(t || '');
  G.said = t => { if (spoke(t)) saidT = now(); }; G.heard = () => { mem.wordHeard = G.word(); };
  // How near they see through it. A sunny noon: as far as the thing says (15 m). Dusk and dark: half of it. A lamp on him, the alarm, or a man who creeps about: farther.
  const misfit = P => Math.max(0, Math.abs(P.build?.jacket || 0) - .3); /* BODY: their coats are cut for a middling man; and once they know your build, a rare one gives you away */ const near = (g, P, night, W_) => (g.beyond ?? 15) * (g.looks === 'guard' ? (1 + .55 * misfit(P)) * (1 + .8 * (B.build?.odd(P) || 0)) : 1) * lerp(1, .5, clamp(night * 1.5)) /* a night with a moon is a night */ * (P.lamp && night > .3 ? 1.6 : 1) * (W_ >= 2 ? 1.8 : 1) * ((P.stance || 0) > .4 ? 1.5 : 1) * ((P.speed || 0) > 4.5 ? 1.4 : 1);
  function blow(u, P, why, line) { G.off = why; G.asked = null; mem.guise = (mem.guise || 0) + 1; u.aware = Math.max(u.aware, 1); if (line) talk.urgent(u.name, line, 'guise'); B.raise(2); B.emit('guiseBlown', { unit: u, why }); if (W.relay) { mem.word = undefined; mem.wordHeard = undefined; if (mem.guise === 1) B.later(14, () => talk.adapt('guise', 'He has one of our jackets. New word from now on. Look at faces, not at coats.')); } }
  const watch = (m, u, P, v, friendly = true) => { m.v = Math.max(m.v, v); m.angle = Math.atan2(-(u.x - P.x), -(u.z - P.z)); m.who = u; m.friendly = friendly; m.cause = 'eyes'; m.glyph = 'eye'; };

  function theirs(u, P, g, d, v, step, o) {          // he looks like one of them
    if (G.off || now() - u.seen.t < 25 || W.phase === 'contact' && W.alert >= 3) return 1; if ((P.aim || 0) > .5 && u.K.person && P.aimed === u) { blow(u, P, 'aimed at one of them', 'He is aiming at me! That is not one of ours!'); return 1; }
    if (u.K.machine) {          // it counts bands, and there is none on this one. It takes a while to ask.
      if (u.tele) return d > near(g, P, o.night, W.alert) ? .35 : 1; if (!B.net(u)) return .5; const c = u.bandT = (u.bandT || 0) + step * clamp(1.4 - d / 90, .2, 1); if (c < 14) return 0; if (c - step * 1.4 < 14) { B.raise(1); talk.say('WARDEN', `Somebody ${talk.place(P.x, P.z).at} without a band. All posts: who is that?`, 'noband', 60); B.senses.report(u, P.x, P.z, 9, .5); } return c > 26 ? 1 : .1;
    }
    const n = near(g, P, o.night, W.alert); if (d > n * 1.12 && G.asked?.u !== u) { u.aware = Math.min(u.aware, .25); if (d < n * 2.2) watch(o.meter, u, P, .2); if (d < 40 && !W.alert && (P.speed || 0) < 2.5) talk.mutter(u, talk.pick(['Evening.', 'Cold one.', 'You are early.', 'All quiet?']), 'nod' + u.id, 240); return true; }
    if (d < 3.6 && o.night < .85 || d < 1.8) { const mf = P.build?.jacket || 0; blow(u, P, 'a face they do not know', mf < -.7 ? 'That coat hangs on you like a tent. Whose is it?' : mf > .7 ? 'That coat does not close on you. Whose is it?' : talk.pick(['I do not know that face. Who the hell are you?', 'You are not one of us! He is in our jacket!'])); return 1; }
    if (G.asked && now() - (G.asked.seen ?? G.asked.t) > 3) G.asked = null; const a = G.asked; if (a?.u === u) a.seen = now(); if (a && a.u !== u && a.u.alive && !a.u.out_) { u.lookAt = { x: P.x, z: P.z }; u.lookT = 1; return true; } if (u.passT > now()) { watch(o.meter, u, P, .3); return true; }
    if (!a) { u.guiseT = (u.guiseT || 0) + step; watch(o.meter, u, P, clamp(.35 + u.guiseT * .4)); u.lookAt = { x: P.x, z: P.z }; u.lookT = 2; if (u.guiseT > .9) { u.guiseT = 0; G.asked = { u, t: now(), d }; B.nav.cancel(u); u.path = u.goal = null; talk.say(u.name, talk.pick(['Who is that? Say the word.', 'Hold it. What is the word tonight?', 'Is that you, Reese? Give me the word.']), 'word', 3); B.emit('challenge', { unit: u, known: !!mem.wordHeard }); if (mem.wordHeard) B.later(1.7, () => { if (G.asked?.u !== u) return; saidT = now(); B.emit('mutter', { who: 'You', text: `${mem.wordHeard[0].toUpperCase() + mem.wordHeard.slice(1)}.`, x: B.player?.x, z: B.player?.z, key: 'word' }); }); } return true; }
    u.lookAt = { x: P.x, z: P.z }; u.lookT = 2; watch(o.meter, u, P, .85); if (saidT > a.t) { G.asked = null; u.passT = now() + 240; u.guiseT = 0; talk.mutter(u, talk.pick(['Right. Go on, then.', 'Good. Stay off the grass, it is loud.']), 'wordok', 4); B.emit('passed', { unit: u }); return true; }
    if (d > a.d + 5 && d > n) { G.asked = null; u.passT = now() + 20; u.itch = (u.itch || 0) + 1; u.itchT = now(); talk.mutter(u, talk.pick(['Hey. I asked you something. ... Fine.', 'Strange one, that.']), 'wordgone', 6); return true; }
    if (now() - a.t > 7 || d < a.d - 4) { blow(u, P, 'did not know the word', 'That is not the word! He is not one of ours!'); return 1; } return true;
  }
  // For whom he is a deer, a bush, nothing at all: as long as he is far enough and moves like it.
  function fools(u, P, d, v, step, o) {
    const g = P.guise; if (!g || o.thermal && g.looks !== 'animal' || o.veh) return 1; const L = g.looks; if (L === 'guard' || L === 'machine' && u.K.person) return theirs(u, P, g, d, v, step, o); const n = near(g, P, o.night, W.alert); if (d < n || now() - u.seen.t < 12) return 1; const sp = P.speed || 0;
    if (L === 'animal') { if (sp > 3.2 && (P.stance || 0) < .4) return 1; if (u.K.person && v > .1) talk.mutter(u, talk.pick(['Deer.', 'Just a deer.', 'Big one.']), 'deer' + u.id, 90); u.aware = Math.min(u.aware, .5); return .15; } if (L === 'bush' || L === 'nothing') return sp < .25 ? .08 : sp < 1 ? .5 : 1; return 1;
  }
  return Object.assign(G, { fools, reset() { G.asked = null; G.off = null; saidT = -99; for (const u of units) u.guiseT = u.passT = u.bandT = undefined; } });
}
