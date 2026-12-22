// What they say when they think nobody listens. Two men who meet stop and talk, a pair talks while it walks, one alone is on the phone.
// Half of it is only October. The other half is true and can be used: `tip` is what a listener has learned (event 'overheard').
// Whoever talks looks at the other one, so it is also your chance to pass.
import { dist } from './util.js';

// id, when: a condition on the evening, l: lines, 0 and 1 are the two men, tip
const TALK = [
  { id: 'arm', l: [[0, 'It put its arm up again. Right in my face.'], [1, 'That means it has a question. Somebody in the trailer has to look.'], [0, 'And if nobody looks?'], [1, 'Then it stands there. Four of them asking at once and it is a statue garden.']], tip: 'A machine with its arm up waits for a person. There are only a few of them.' },
  { id: 'lamp', l: [[0, 'How do you tell if somebody is in there?'], [1, 'Blue and jumpy, that is a person. Steady white is WARDEN.'], [0, 'And green?'], [1, 'Green is nobody. Green is a dishwasher with legs.']], tip: 'Green lamp: nobody is in it. White: WARDEN. Blue: a person.' },
  { id: 'crate', l: [[0, 'You hear about the crate?'], [1, 'What crate.'], [0, 'One of them walked past a crate that was not there this morning. Did not even slow down.'], [1, 'A box is a box to them. Kay would have seen it.']], tip: 'A machine that nobody rides takes a box for a box.' },
  { id: 'brook', l: [[0, 'Dog lost it at the brook again.'], [1, 'They cannot smell water. Well. They can only smell water.'], [0, 'Fifty thousand dollars and it is beat by a wet foot.']], tip: 'The dogs lose a track at the brook.' },
  { id: 'wind', l: [[0, 'Stand on this side of it.'], [1, 'Why?'], [0, 'You had onions. It has been looking at you since noon.'], [1, 'It smells me from here?'], [0, 'If the wind is right it smells you from the road.']], tip: 'The dogs smell down the wind, and far.' },
  { id: 'bird', when: q => q.bird, l: [[0, 'Big bird found a man this morning.'], [1, 'Yeah?'], [0, 'It was a compost heap. It only sees warm.'], [1, 'So stand under a hemlock and you are not there.'], [0, 'Do not put that in the report.']], tip: 'The big bird sees only warmth. Thick crowns hide it.' },
  { id: 'mast', l: [[0, 'What happens if the mast goes?'], [1, 'WARDEN goes quiet. Then we are ten guys with flashlights.'], [0, 'And the machines?'], [1, 'Most of them sit down.'], [0, 'I would kind of like to see that.']], tip: 'Without the mast WARDEN is gone and most machines sit down.' },
  { id: 'pole', l: [[0, 'Lights blinked again.'], [1, 'It is all on one pole, down the west road. Power, fibre, everything.'], [0, 'One pole.'], [1, 'One pole. A branch would do it. I told them in August.']], tip: 'Power and fibre hang on one pole on the west road.' },
  { id: 'phone', l: [[0, 'Turn that off.'], [1, 'It is on silent.'], [0, 'The mast does not care if it is silent. It hears a phone from half a mile.'], [1, 'It is my wife.'], [0, 'Then it knows where your wife thinks you are.']], tip: 'The mast hears everything that sends.' },
  { id: 'shift', l: [[0, 'What time do we change?'], [1, 'Six. Midnight. Six.'], [0, 'And who stands here while we walk over?'], [1, 'Nobody. It is four minutes. Who is going to come in four minutes.']], tip: 'At six and at midnight the posts are empty for a few minutes.' },
  { id: 'check', l: [[0, 'You missed your check-in.'], [1, 'I was in the bushes.'], [0, 'It had you dead for ten seconds. It said so. Out loud. To everybody.'], [1, 'What did they say?'], [0, 'Nothing, man. That is the part I would think about.']], tip: 'WARDEN counts them: who does not answer is looked for.' },
  { id: 'thread', when: q => q.thread, l: [[0, 'What is that? Fishing line?'], [1, 'Do not touch it. That is the kid. He flies on a thread.'], [0, 'And if I step on it?'], [1, 'Then he cries, and you get to explain it.']], tip: 'The kid flies on a thread. It cannot be jammed, but it can be cut.' },
  { id: 'dale', when: q => q.crew('dale'), l: [[0, 'Dale says he is done after this month.'], [1, 'Dale says that every month.'], [0, 'His truck is packed. I saw it. If one person asked him nicely he would be in Vermont.']], tip: 'Dale would go home if somebody asked him.' },
  { id: 'thib', when: q => q.crew('thib'), l: [[0, 'Thibodeau will not take the ones with guns.'], [1, 'What, never?'], [0, 'He says he did it once, for a different company. He only walks the plain ones.']], tip: 'Thibodeau does not want to shoot anybody.' },
  { id: 'reese', when: q => q.crew('reese'), l: [[0, 'Reese sits out there in the van all day.'], [1, 'With the heater on. Smart.'], [0, 'No, I mean alone. Doors locked, all day. One guy and three big guns.']], tip: 'Reese drives the sentries from a van, alone.' },
  { id: 'loft', l: [[0, 'I checked the loft.'], [1, 'And?'], [0, 'Hay. And something that looked at me.'], [1, 'You check it again?'], [0, 'I did not check it again.']] },
  { id: 'button', l: [[0, 'How do you even stop one?'], [1, 'Red button, between the shoulders.'], [0, 'So you have to be behind it.'], [1, 'You have to be behind it and you have to want to.']], tip: 'There is a red button on the back of a machine.' },
  { id: 'rain', when: q => q.rain, l: [[0, 'I like it when it rains.'], [1, 'You like it.'], [0, 'You cannot hear a thing. No one can blame you for anything.'], [1, 'That is exactly the wrong reason to like it.']], tip: 'In the rain nobody hears much.' },
  { id: 'gen', when: q => q.gen, l: [[0, 'I cannot hear you over that thing.'], [1, 'What?'], [0, 'I said I cannot HEAR you.'], [1, 'It is the generator!']], tip: 'Beside the generator nobody hears you.' },
  { id: 'cold', when: q => q.cold, l: [[0, 'My feet are gone.'], [1, 'You bought summer boots.'], [0, 'It was summer when they hired me. They said three weeks.']] },
  { id: 'box', l: [[0, 'You ever ask what is on the box?'], [1, 'No.'], [0, 'You ever want to?'], [1, 'They pay me two hundred a day not to want to.']] },
  { id: 'pay', l: [[0, 'Did you get paid?'], [1, 'Friday.'], [0, 'Which Friday.'], [1, 'I did not want to ask which Friday.']] },
  { id: 'hunters', when: q => !q.night, l: [[0, 'Two guys in orange on the ridge this morning.'], [1, 'It is October. It is the ones not in orange you worry about.'], [0, 'What do we do if they come down here?'], [1, 'Tell them it is posted. Nicely. They have guns too.']], tip: 'In October a man in orange is only a hunter, for a while.' },
  { id: 'moose', l: [[0, 'I shot at a moose last night.'], [1, 'You hit it?'], [0, 'I hit the shed.'], [1, 'That was you?']] },
  { id: 'dark', when: q => q.night, l: [[0, 'Is your light on so you can see, or so they can see you?'], [1, 'Do not say things like that.'], [0, 'I am just asking who it is for.']] },
  { id: 'kid', when: q => q.night && q.crew('micah'), l: [[0, 'The kid does not like it up there in the dark.'], [1, 'In the blind? He has a heater and a lock.'], [0, 'He leaves the net open so he can hear somebody breathe.']], tip: 'Micah sits alone in a blind in the woods and is afraid of the dark.' },
  { id: 'after', when: q => q.after, l: [[0, 'So what was it?'], [1, 'Nothing. A deer.'], [0, 'You saw a deer?'], [1, 'I saw nothing. I decided it was a deer.']] },
  { id: 'after2', when: q => q.after, l: [[0, 'I am telling you somebody was there.'], [1, 'WARDEN says it is cold.'], [0, 'WARDEN is a box in a barn. I have a neck, and the hair on it is standing up.']] },
  { id: 'power', when: q => q.out, l: [[0, 'Did it do that by itself?'], [1, 'It is an old line.'], [0, 'That is not what I asked.']] },
  { id: 'lost', when: q => q.lost, l: [[0, 'I keep looking for him in the yard.'], [1, 'Do not.'], [0, 'He owed me forty dollars. I would give him forty dollars.'], [1, 'Watch your side.']] },
  { id: 'again', when: q => q.known, l: [[0, 'They say it is the same one as last time.'], [1, 'Who says?'], [0, 'It has a page on him now. What he likes. How he walks.'], [1, 'Does it have one on us?'], [0, '{o}. It has had one on us since the interview.']] },
  { id: 'door', when: q => q.doors, l: [[0, 'Did you leave the door open?'], [1, 'Which one?'], [0, 'See, that is not a no.']] },
  // what you did tonight, as they tell it
  { id: 'straw', when: q => q.figures, l: [[0, 'He made a man out of straw.'], [1, 'I shot it. Twice.'], [0, 'Did you get him?'], [1, 'I would say he is resting comfortably.']] },
  { id: 'stones', when: q => q.stones, l: [[0, 'There is that little noise again.'], [1, 'Squirrel.'], [0, 'Squirrels do not have an arm like that.']] },
  { id: 'rifle', when: q => q.sniper, l: [[0, 'I am not crossing that yard.'], [1, 'You think he is still up there?'], [0, 'He could see us the whole time. We were eating lunch, and he could see us.']] },
  { id: 'slept', when: q => q.woken, l: [[0, 'What was it like?'], [1, 'Like nodding off at the wheel. Then I am on the ground and it is cold.'], [0, 'He could have done anything.'], [1, 'I know. He did not. I cannot stop thinking about that part.']] },
  { id: 'word', l: [[0, 'What is the word tonight? I was not listening.'], [1, '{w}. Do not make me say it louder.'], [0, 'Who comes up with these?'], [1, 'It does.']], tip: 'They ask for a word at night. Now you know it.' },
  { id: 'spared', when: q => q.spared, l: [[0, 'He put the bandage on you?'], [1, 'Said to keep my hand on it. Like a nurse.'], [0, 'So what do you do if you see him?'], [1, 'I have very bad eyes, {o}. Always have.']] },
  { id: 'scrap', when: q => q.scrap, l: [[0, 'Who is going to pay for that one?'], [1, 'It has a little number on it. Somebody signed for it.'], [0, 'It was you. I watched you sign for it.']] },
  { id: 'waved', when: q => q.rode, l: [[0, 'One of them waved at me.'], [1, 'They do not wave.'], [0, 'That is why I am telling you.']] },
  { id: 'fire', when: q => q.fire, l: [[0, 'Everything I own smells of smoke.'], [1, 'Everything you own smelled before.']] },
  { id: 'wife', l: [[0, 'What did you tell them at home?'], [1, 'Security. For a farm.'], [0, 'And?'], [1, 'She asked what kind of farm needs security. I said that is what I asked.']] },
  { id: 'walk', l: [[0, 'They walk the same way every time. You could set a watch.'], [1, 'Twelve steps, look left, twelve steps.'], [0, 'I dream about it.']], tip: 'The machines walk the same round every time.' },
];
const ALONE = [
  ['No. No, I am at work. ... Outside. ... A farm. ... I cannot say what kind of farm.', 'Because I do not know what kind of farm, Deb.'],
  ['Did he eat? ... What do you mean, he ate the box.', 'No. No, leave him, he is thinking about it.'],
  ['It is two hundred a day. ... For standing. ... No, you would hate it.', 'There is nobody to talk to. They have robots. They are not talkers.'],
  ['Tell him his father is guarding something. ... No, do not tell him what. ... Because I do not know what.'],
  ['I will be home for the pumpkins. I said I would. ... I know what I said last year.'],
  ['Okay. Say goodnight to the dog. ... No, put her on. ... Hey. Hey, stupid. Who is a good dog.'],
];
const ROBOT = ['Morning, sunshine.', 'After you. ... No, after you.', 'Do not look at me like that.', 'You and me both, pal.', 'I had a truck that sounded like you. I sold it.', 'Blink if you want out.'];
const HUSH = ['Shh. You hear that?', 'Hold on.', 'Quiet a second.'], WHAT = ['What?', 'I did not hear anything.', 'Hear what?'];

export function createChat(B) {
  // its own dice, so that a talk near the camera changes nothing else in the evening
  let seed = (B.rand() * 4294967296) >>> 0; const rand = () => { seed = seed + 0x6D2B79F5 | 0; let q = Math.imul(seed ^ seed >>> 15, 1 | seed); q = q + Math.imul(q ^ q >>> 7, 61 | q) ^ q; return ((q ^ q >>> 14) >>> 0) / 4294967296; }, any = l => l[Math.floor(rand() * l.length)];
  const { units, W, mem, talk, world } = B, now = () => B.clock, who = u => u.who || u.name; let cur = null, next = 12, t = 0;
  const free = u => u.alive && u.K.person && !u.op && !u.seated && !u.out_ && !u.asleep && !u.tied && !u.held && !u.surrendered && !u.sees && !u.vault && !u.running && u.call === undefined && (u.itch || 0) < 1 && (u.lookT <= 0 || cur) && (!u.job || ['patrol', 'post', 'idle', 'hold'].includes(u.job.type));
  const at = u => ({ x: u.x, z: u.z });
  function evening(a) {
    const L = world.light?.() ?? .8, T = B.machines?.tele, crew = id => !!B.machines?.crew?.some(c => c.op?.id === id && c.alive && !c.goneHome);
    return { night: L < .3, rain: (world.rain?.() ?? 0) > .25, cold: (world.temp?.() ?? 6) < 3, after: W.alert === 1 && W.sightings > 0 || mem.shots > 0, out: !!W.dark, lost: mem.kills > 0 && units.some(u => u.K.person && !u.alive && u.found), known: (B.fx?.level && Object.values(B.fx.level).some(v => v > 0)), doors: (mem.doors || 0) > 0, crew, thread: units.some(u => u.kind === 'fibre' && u.alive), bird: units.some(u => u.kind === 'uav' && u.alive), gen: !!B.site?.objectives?.generator && (world.powered?.() ?? true) && dist(a, B.site.objectives.generator) < 24, T, figures: mem.figures > 0, stones: (mem.stones?.length || 0) > 2, sniper: mem.sniper, woken: mem.woken > 0, spared: units.some(u => u.spared && u.alive), scrap: units.some(u => u.tele && !u.alive), rode: mem.rode > 0, fire: B.senses?.signs?.some?.(s => s.kind === 'fire') }; 
  }
  function pick(q) { const used = mem.said ||= [], fit = TALK.filter(c => !used.includes(c.id) && (!c.when || c.when(q))); if (!fit.length) { mem.said = used.slice(-6); return null; } const own = fit.filter(c => c.when), L = own.length && rand() < .55 ? own : fit, c = L[Math.floor(rand() * L.length)]; used.push(c.id); return c; }
  const secs = s => .9 + s.length * .06;
  function line(u, text, key) { talk.mutter(u, text, 'chat' + key + (cur?.n ?? 0), 17); }
  function start(a, b, l, o = {}) {
    cur = { a, b, l, i: 0, n: 0, t: .4, alert: W.alert, robot: !!o.robot, tip: o.tip, id: o.id, walk: !!b && (a.pair === b && (a.trail || b.trail)) }; if (b && !cur.walk && !o.robot) { const T = l.reduce((s, q) => s + secs(q[1]) + .8, .5); for (const u of [a, b]) if (u.job?.type !== 'post') u.wait_ = Math.min(26, T); }
  }
  function stop(hush) {
    const c = cur; cur = null; next = 35 + rand() * 50; if (!c) return; for (const u of [c.a, c.b]) if (u && !c.walk && !c.robot) u.wait_ = 0; if (!hush || !c.b || c.robot || W.alert > 1) return;
    const u = (c.a.itch || 0) >= (c.b.itch || 0) ? c.a : c.b, v = u === c.a ? c.b : c.a; if (u.alive && !u.out_ && !u.sees && u.call === undefined) { talk.mutter(u, any(HUSH), 'hush', 14); B.later(1.6, () => { if (v.alive && !v.out_ && !v.sees && W.alert < 2) talk.mutter(v, any(WHAT), 'what', 14); }); }
  }
  return {
    get now() { return cur; }, TALK, stop, reset() { cur = null; next = 12; },
    update(dt) {
      if ((t += dt) < .2) return; const d = t; t = 0;
      if (cur) {
        const c = cur, { a, b } = c; if (!free(a) || b && !c.robot && !free(b) || W.alert > c.alert || b && dist(a, b) > (c.walk ? 12 : 8)) return stop(W.alert <= c.alert);
        if (b && !c.walk) { a.lookAt = at(b); a.lookT = 1; if (!c.robot) { b.lookAt = at(a); b.lookT = 1; } }
        if ((c.t -= d) > 0) return; const q = c.l[c.i++]; if (!q) { if (c.tip) B.emit('overheard', { id: c.id, text: c.tip, x: a.x, z: a.z, who: [who(a), b && who(b)] }); return stop(false); }
        c.n = c.i; line(q[0] ? b : a, q[1].replace('{w}', B.guise ? B.guise.word()[0].toUpperCase() + B.guise.word().slice(1) : 'Granite').replace('{o}', b ? who(q[0] ? a : b) : ''), c.id || 'alone'); c.t = secs(q[1]) + .35 + rand() * .7; return;
      }
      if ((next -= d) > 0) return; next = 6; if (W.alert > 1 || W.phase !== 'calm') return;
      // Only where somebody could hear it: a talk that nobody hears is not worth its jokes. The ear is the camera's, nobody's behaviour is told where you are.
      const ear = world.ear?.(), near = u => !ear || dist(u, ear) < 70, L = units.filter(u => free(u) && !u.inside && near(u)); let best = null, bd = 6.5;
      for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const e = dist(L[i], L[j]); if (e < bd && Math.abs(L[i].y - L[j].y) < 1.5 && now() - (L[i].chatT ?? -99) > 50) { bd = e; best = [L[i], L[j]]; } }
      if (best) { const c = pick(evening(best[0])); if (!c) return; if (rand() < .5) best.reverse(); for (const u of best) u.chatT = now(); return start(best[0], best[1], c.l, c); }
      if (rand() > .35) return; const u = L[Math.floor(rand() * L.length)]; if (!u || now() - (u.chatT ?? -99) < 90) return;
      const m = units.find(v => v.tele && v.alive && v.K.ground && v.tele.mode === 'loop' && dist(v, u) < 4.5); if (m) { u.chatT = now(); return start(u, m, [[0, any(ROBOT)]], { robot: true, id: 'robot' }); }
      if (['checks his phone', 'talks'].includes(u.tell) && !W.dark) { u.chatT = now(); const l = ALONE[Math.floor(rand() * ALONE.length)]; if ((mem.calls ||= []).includes(l[0].slice(0, 12))) return; mem.calls.push(l[0].slice(0, 12)); start(u, null, l.map(s => [0, s]), { id: 'call' }); }
    },
  };
}
