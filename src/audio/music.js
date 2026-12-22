// Music, written while you play. A few real strings, a cello, a felt piano, breath-long beds and a lot of nothing.
// calm: a phrase of guitar now and then, minutes of woods between. watched: one low note that should not be there. hunted: skins and a muted string that count faster the hotter it gets.
// aftermath: one tired piece, once. Nothing here is a loop you can learn, except the beds, and those you only feel.
import { clamp, rnd, lin } from './mix.js';
const SEMI = { C: 0, Db: 1, D: 2, Eb: 3, E: 4, F: 5, Gb: 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 }, num = n => { const m = /^([A-G]b?)(\d)$/.exec(n); return SEMI[m[1]] + 12 * +m[2]; };
const GTR = ['D2', 'A2', 'D3', 'G3', 'A3', 'D4'], CEL = ['D2', 'A2', 'D3', 'F3', 'A3'], PNO = ['D3', 'A3', 'D4', 'F4'], HAR = ['A5', 'D6'];
// phrases: [beats after the last one, note, how hard]; open tuning, thumb on the bass, no hurry
const CALM = [
  [[0, 'D2', .9], [1, 'A2', .6], [1, 'D3', .7], [1.5, 'F3', .6], [.5, 'E3', .5], [2, 'D3', .7], [2, 'A2', .5]], [[0, 'D3', .7], [1, 'A3', .6], [.5, 'G3', .5], [1.5, 'F3', .6], [1, 'D3', .5], [2, 'C3', .5], [2, 'D2', .8]], [[0, 'A2', .7], [1, 'E3', .5], [1, 'G3', .6], [2, 'A3', .6], [1.5, 'D4', .5], [2.5, 'D3', .5]],
  [[0, 'D2', .8], [2, 'D3', .5], [.5, 'E3', .45], [.5, 'F3', .55], [1, 'A3', .6], [2, 'G3', .5], [3, 'D3', .5]], [[0, 'G2', .8], [1, 'D3', .5], [1, 'G3', .5], [1, 'B3', .55], [2, 'A3', .5], [3, 'D2', .7], [.06, 'A2', .5], [.06, 'D3', .4]], [[0, 'D4', .5], [2, 'C4', .45], [1, 'A3', .5], [2, 'F3', .45], [1, 'G3', .45], [3, 'D3', .5]],
];
const AFTER = [[0, 'D3', .6], [2, 'A3', .5], [2, 'F4', .6], [3, 'E4', .5], [1, 'D4', .5], [3, 'A3', .5], [2, 'C4', .45], [3, 'B3', .45], [2, 'G3', .5], [4, 'D3', .55], [.1, 'D4', .4], [4, 'F4', .4], [3, 'D4', .35]];

export function createMusic(M) {
  const { mix } = M; let mood = 'off', heat = .4, t = 0, bed = null, bedName = '', until = 0, step = 0, nextBeat = 0, lastPhrase = -1, done = false, offAt = 0, primed = {};
  const play = (n, o) => M.play(n, { bus: mix.B.music, wet: 0, vary: 0, late: 1.5, pri: 8, ...o });
  // the nearest recorded string, bent by at most a few semitones
  function note(kit, set, n, o) { const v = num(n); let b = set[0], d = 99; for (const s of set) { const q = Math.abs(num(s) - v); if (q < d) { d = q; b = s; } } play(kit + b, { ...o, pitch: Math.pow(2, (v - num(b)) / 12) * (1 + (o.sour || 0) * .006) }); }
  function setBed(n, g, tc = 4) { if (bedName !== n) { bed?.stop(tc); bed = n ? M.loop(n, { bus: mix.B.music, gain: 0, tc: tc / 2, wet: 0, db: -36 }) : null; bedName = n; } bed?.set({ gain: g, tc: tc / 2 }); }
  const need = { calm: 'mu_gtr_D2 mu_gtr_A2 mu_gtr_D3 mu_gtr_G3 mu_gtr_A3 mu_gtr_D4 mu_slide mu_har_A5 mu_har_D6 mu_cel_D2 mu_bed_calm', watched: 'mu_bed_watch mu_cel_D2 mu_cel_A2 mu_cel_D3 mu_cel_F3 mu_har_Eb6 mu_har_D6 mu_trem_D3 mu_trem_A3 mu_swell mu_tick', hunted: 'mu_bed_hunt mu_drum mu_tick mu_stab_D2 mu_stab_F2 mu_stab_Eb2 mu_stab_A2 mu_plk_D2 mu_swell mu_trem_D3', aftermath: 'mu_pno_D3 mu_pno_A3 mu_pno_D4 mu_pno_F4 mu_cel_D2 mu_cel_A2 mu_cel_F3' };
  const NAMES = { patrol: 'calm', search: 'watched', alert: 'watched', combat: 'hunted', contact: 'hunted', none: 'off', title: 'calm', after: 'aftermath', done: 'aftermath' };
  function music(m = 'off', h) {
    m = NAMES[m] || m; if (typeof h === 'number') heat = clamp(h); if (m === mood) return; const was = mood; mood = m; step = 0; done = false; if (need[m] && !primed[m]) { primed[m] = 1; M.bank.prime(need[m]); } const now = M.clock;
    if (m === 'hunted') { if (typeof h !== 'number') heat = .6; play('mu_swell', { db: -24, gain: .8 }); t = now + .9; nextBeat = 0; setBed('mu_bed_hunt', .8, 1.6); } else if (m === 'watched') { t = now + rnd(3, 7); setBed('mu_bed_watch', .55, 5); until = now + rnd(50, 80); } else if (m === 'calm') { t = now + (was === 'off' ? rnd(4, 9) : rnd(25, 50)); setBed('', 0, 6); } else if (m === 'aftermath') { t = now + 3; setBed('mu_bed_calm', .35, 6); } else setBed('', 0, was === 'hunted' ? 2.5 : 6);
  }
  function calm(now) {
    if (now < t) return; let i = Math.random() * CALM.length | 0; if (i === lastPhrase) i = (i + 1) % CALM.length; lastPhrase = i; const beat = rnd(.86, 1.02), soft = rnd(.75, 1); let at = .2; const r = Math.random(); if (r < .16) play('mu_slide', { db: -29, gain: .8, delay: .4 }); else for (const [w, n, v] of CALM[i]) { at += w * beat * rnd(.97, 1.05); note('mu_gtr_', GTR, n, { db: -28, gain: v * soft * rnd(.9, 1.1), delay: at }); }
    if (Math.random() < .35) note('mu_har_', HAR, Math.random() < .5 ? 'A5' : 'D6', { db: -37, delay: at + beat * 1.5 }); if (Math.random() < .3) note('mu_cel_', CEL, Math.random() < .6 ? 'D2' : 'A2', { db: -34, delay: Math.max(.2, at - beat * 3) });
    step++; t = now + at + (step % 3 === 0 ? rnd(70, 150) : rnd(5, 22));                                                                    // two or three phrases, then the woods have the word
  }
  function watched(now) {
    if (now > until) { setBed('mu_bed_watch', 0, 8); if (now > until + 25) until = now + rnd(40, 70); } else if (bedName) setBed('mu_bed_watch', .35 + heat * .4, 5); if (now < t) return; const r = Math.random();
    if (r < .3) note('mu_cel_', CEL, ['D2', 'D2', 'Eb2', 'A2'][Math.random() * 4 | 0], { db: -31, gain: rnd(.7, 1) }); else if (r < .5) play('mu_trem_' + (Math.random() < .6 ? 'D3' : 'A3'), { db: -34 }); else if (r < .66) play('mu_har_' + (Math.random() < .5 ? 'Eb6' : 'D6'), { db: -38 }); else if (r < .82) { const n = 3 + (Math.random() * 3 | 0); for (let i = 0; i < n; i++) play('mu_tick', { db: -37, gain: .6 + i * .1, delay: i * rnd(.62, .66) }); } else { note('mu_cel_', CEL, 'D3', { db: -34 }); note('mu_cel_', CEL, 'Eb3', { db: -36, delay: 1.6 }); }
    t = now + rnd(6, 17) * (1.3 - heat * .6);
  }
  // 3 + 3 + 2, 84 to 104 beats a minute. What plays is dealt anew every bar; at low heat most of the bar is empty.
  let bar = null; function deal() { const h = heat, B = []; for (let i = 0; i < 8; i++) { const s = i === 0 || i === 3 || i === 6; B.push({ drum: s ? (i === 0 ? 1 : .72) * (Math.random() < .5 + h * .5 ? 1 : 0) : Math.random() < h * .25 ? .35 : 0, tick: Math.random() < .25 + h * .5 ? .4 + (s ? .4 : 0) : 0, plk: Math.random() < (s ? .5 : .28) * h ? .6 : 0 }); } B.stab = Math.random() < .12 + h * .22 ? ['D2', 'D2', 'F2', 'Eb2', 'A2'][Math.random() * 5 | 0] : null; B.rest = Math.random() < .14 * (1.2 - h); return B; }
  function hunted(now) {
    setBed('mu_bed_hunt', .5 + heat * .5, 1.6); const ac = M.ac; if (now < t) return; if (!nextBeat || nextBeat < ac.currentTime) nextBeat = ac.currentTime + .08; const e = 60 / (84 + heat * 20) / 2; while (nextBeat < ac.currentTime + .25) { const i = step % 8; if (i === 0 || !bar) bar = deal(); const d = nextBeat - ac.currentTime, b = bar[i]; if (!bar.rest) { if (b.drum) play('mu_drum', { db: -25, gain: b.drum * (.6 + heat * .5), delay: d, vary: .015 }); if (b.tick) play('mu_tick', { db: -34, gain: b.tick, delay: d + rnd(0, .006) }); if (b.plk) play('mu_plk_D2', { db: -30, gain: b.plk, delay: d, pitch: i === 6 && Math.random() < .3 ? 1.0595 : 1 }); if (i === 0 && bar.stab) play('mu_stab_' + bar.stab, { db: -26, delay: d }); if (i === 4 && heat > .8 && Math.random() < .12) play('mu_trem_D3', { db: -31, delay: d }); } step++; nextBeat += e; }
  }
  function after(now) { if (now < t || done) return; done = true; let at = .2; for (const [w, n, v] of AFTER) { at += w * .92 * rnd(.97, 1.06); note('mu_pno_', PNO, n, { db: -27, gain: v * rnd(.92, 1.06), delay: at }); } note('mu_cel_', CEL, 'D2', { db: -32, delay: 6 }); note('mu_cel_', CEL, 'A2', { db: -33, delay: 14 }); note('mu_cel_', CEL, 'F3', { db: -34, delay: 21 }); offAt = now + 34; }
  function update() { const now = M.clock; if (mood === 'calm') calm(now); else if (mood === 'watched') watched(now); else if (mood === 'hunted') hunted(now); else if (mood === 'aftermath') { after(now); if (offAt && now > offAt) { offAt = 0; setBed('', 0, 12); } } }
  let stung = -9; function sting(n) { if (!M.bank.has('sting_' + n) || M.clock - stung < 3 && M.clock >= stung) return; stung = M.clock;                                              // the mission and its last card both ask for one
    if (/done|lost/.test(n)) { music('off'); } play('sting_' + n, { db: n === 'seen' ? -25 : -23, pri: 12, late: 3 }); }
  return { music, sting, update, get mood() { return mood; }, get heat() { return heat; }, set heat(h) { heat = clamp(h); }, reset() { music('off'); setBed('', 0, .5); lastPhrase = -1; } }; void lin;
}
