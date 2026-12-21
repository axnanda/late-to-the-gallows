// A small band that lives in Web Audio: upright bass, brushes, ride, electric piano, muted horn, tremolo guitar.
// Every tune is a chord chart; the players improvise over it, so it is never quite the same twice.
import { options } from './state.js';
let ac, master, mus, sfx, verb, noiseBuf, engine;
const hz = m => 440 * 2 ** ((m - 69) / 12);
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];

export function initAudio(ctx){
  if (ac) { ac.resume?.(); return; }
  try { ac = ctx || new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = .004; comp.release.value = .2;
  master = ac.createGain(); master.gain.value = .74; master.connect(comp); comp.connect(ac.destination);
  mus = ac.createGain(); sfx = ac.createGain(); mus.connect(master); sfx.connect(master);
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const len = Math.floor(ac.sampleRate * 2.2), ir = ac.createBuffer(2, len, ac.sampleRate);
  for (let c = 0; c < 2; c++) { const q = ir.getChannelData(c); for (let i = 0; i < len; i++) q[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3.2; }
  verb = ac.createConvolver(); verb.buffer = ir; const vg = ac.createGain(); vg.gain.value = .34; verb.connect(vg); vg.connect(mus);
  volumes();
  ac.resume?.();
}
const level = () => options.music * .62 * (TUNES[want]?.g || 1);
export function volumes(){ if (!ac) return; mus.gain.setTargetAtTime(level(), ac.currentTime, .1); sfx.gain.setTargetAtTime(options.sfx * .8, ac.currentTime, .05); }
export const audioOn = () => !!ac && ac.state === 'running';

// ------------------------------------------------ voices
function env(g, t, a, peak, d, sus = 0, rel = .05, hold = 0){ g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(Math.max(.0001, sus || .0001), t + a + d); if (sus) { g.gain.setValueAtTime(sus, t + a + d + hold); g.gain.exponentialRampToValueAtTime(.0001, t + a + d + hold + rel); } }
function osc(type, f, t, end, out, det = 0){ const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = det; o.connect(out); o.start(t); o.stop(end); return o; }
function filt(type, f, q, out){ const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(out); return b; }
function gain(v, out){ const g = ac.createGain(); g.gain.value = v; g.connect(out); return g; }
function pan(p, out){ if (!ac.createStereoPanner) return out; const s = ac.createStereoPanner(); s.pan.value = p; s.connect(out); return s; }
function noise(t, dur, out){ const s = ac.createBufferSource(); s.buffer = noiseBuf; s.connect(out); s.start(t, rnd(1.5), dur + .05); return s; }

const V = {
  bass(m, t, d, v = 1){ const g = ac.createGain(); g.connect(mus); const f = filt('lowpass', 900, 1.2, g); f.frequency.setValueAtTime(1100, t); f.frequency.exponentialRampToValueAtTime(260, t + .22);
    env(g, t, .008, .42 * v, Math.max(.2, d * 1.05)); const o = osc('triangle', hz(m), t, t + d * 1.4 + .3, f); o.frequency.setValueAtTime(hz(m) * 1.012, t); o.frequency.exponentialRampToValueAtTime(hz(m), t + .05);
    osc('sine', hz(m), t, t + d * 1.4 + .3, f); const n = gain(.05 * v, mus); noise(t, .018, filt('bandpass', 1500, 2, n)); },
  ep(ms, t, d, v = 1){ const p = pan(-.25, mus), s = gain(.35, verb); ms.forEach((m, i) => { const g = ac.createGain(); g.connect(p); g.connect(s); env(g, t + i * .006, .005, .085 * v, d * 1.1, .012 * v, .25, d * .2);
      const c = ac.createOscillator(); c.frequency.value = hz(m); const mo = ac.createOscillator(); mo.frequency.value = hz(m); const mg = ac.createGain(); mg.gain.setValueAtTime(hz(m) * 1.1 * v, t); mg.gain.exponentialRampToValueAtTime(hz(m) * .12, t + .5);
      mo.connect(mg); mg.connect(c.frequency); c.connect(g); const end = t + d * 1.4 + .5; c.start(t); mo.start(t); c.stop(end); mo.stop(end); }); },
  piano(m, t, d, v = 1){ const g = ac.createGain(); g.connect(mus); g.connect(gain(.6, verb)); const f = filt('lowpass', 700 + v * 2600, .5, g); env(g, t, .004, .2 * v, d * 1.8 + .5); const e = t + d * 2 + .8;
    osc('triangle', hz(m), t, e, f, -3); osc('triangle', hz(m), t, e, f, 4); const h = gain(.22, f); osc('sine', hz(m) * 2.002, t, e, h); osc('sine', hz(m) * 3.004, t, e, gain(.1, f)); },
  horn(m, t, d, v = 1, from){ const g = ac.createGain(), p = pan(.22, mus); g.connect(p); g.connect(gain(.45, verb)); const f1 = filt('bandpass', 900, 1.1, g), f2 = filt('bandpass', 1900, 2.2, g), lo = filt('lowpass', 1300, .8, gain(.5, g));
    env(g, t, .025, .3 * v, .09, .2 * v, .09, Math.max(.01, d - .12)); const e = t + d + .25; const bus = ac.createGain(); bus.connect(f1); bus.connect(f2); bus.connect(lo);
    const o = osc('sawtooth', hz(m), t, e, bus), o2 = osc('square', hz(m), t, e, gain(.25, bus), 5); if (from) for (const q of [o, o2]) { q.frequency.setValueAtTime(hz(from), t); q.frequency.exponentialRampToValueAtTime(hz(m), t + .07); }
    if (d > .28) { const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 5.3; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(hz(m) * .011, t + d); l.connect(lg); lg.connect(o.frequency); lg.connect(o2.frequency); l.start(t); l.stop(e); }
    noise(t, .05, filt('highpass', 2500, .5, gain(.012 * v, mus))); },
  gtr(m, t, d, v = 1){ const g = ac.createGain(), tr = ac.createGain(); g.connect(tr); tr.connect(pan(.3, mus)); tr.connect(gain(.8, verb)); tr.gain.value = .7; const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 6.2; lg.gain.value = .3; l.connect(lg); lg.connect(tr.gain); const e = t + d * 1.6 + 1; l.start(t); l.stop(e);
    const f = filt('lowpass', 2600, 2, g); f.frequency.setValueAtTime(3400, t); f.frequency.exponentialRampToValueAtTime(600, t + .8); env(g, t, .004, .2 * v, d * 1.5 + .6); osc('sawtooth', hz(m), t, e, gain(.5, f)); osc('triangle', hz(m), t, e, f, 3); },
  whistle(m, t, d, v = 1){ const g = ac.createGain(); g.connect(gain(.5, mus)); g.connect(gain(.9, verb)); env(g, t, .07, .12 * v, .1, .1 * v, .16, Math.max(.05, d - .25)); const e = t + d + .4, o = osc('sine', hz(m) * .985, t, e, g); o.frequency.exponentialRampToValueAtTime(hz(m), t + .09); const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 5.6; lg.gain.value = hz(m) * .012; l.connect(lg); lg.connect(o.frequency); l.start(t + .15); l.stop(e); },
  ride(t, v = 1){ const g = ac.createGain(); g.connect(pan(.35, mus)); env(g, t, .001, .055 * v, .32); noise(t, .35, filt('highpass', 7200, .7, g)); for (const f of [3170, 4530, 5870]) osc('square', f, t, t + .2, gain(.05, g)); },
  hat(t, v = 1){ const g = ac.createGain(); g.connect(pan(-.3, mus)); env(g, t, .001, .06 * v, .045); noise(t, .06, filt('highpass', 8500, .7, g)); },
  brush(t, d = .2, v = 1){ const g = ac.createGain(); g.connect(pan(-.1, mus)); env(g, t, d * .5, .035 * v, d * .6); noise(t, d + .1, filt('bandpass', 3400, .6, g)); },
  snare(t, v = 1){ const g = ac.createGain(); g.connect(mus); g.connect(gain(.2, verb)); env(g, t, .001, .16 * v, .11); noise(t, .14, filt('bandpass', 2300, .6, g)); osc('triangle', 190, t, t + .1, gain(.4, g)); },
  kick(t, v = 1){ const g = ac.createGain(); g.connect(mus); env(g, t, .002, .4 * v, .13); const o = osc('sine', 110, t, t + .2, g); o.frequency.exponentialRampToValueAtTime(44, t + .09); },
  pad(ms, t, d, v = 1){ const g = ac.createGain(); g.connect(gain(.6, mus)); g.connect(verb); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.05 * v, t + d * .4); g.gain.linearRampToValueAtTime(.0001, t + d * 1.15); const f = filt('lowpass', 800, 1, g); for (const m of ms) { osc('sawtooth', hz(m), t, t + d * 1.2, f, -7); osc('sawtooth', hz(m), t, t + d * 1.2, f, 7); } },
};
// ------------------------------------------------ theory
const Q = { m7:[0,3,7,10], m9:[0,3,7,10,14], '7':[0,4,7,10], '7b9':[0,4,7,10,13], maj7:[0,4,7,11], m7b5:[0,3,6,10], m6:[0,3,7,9], sus:[0,5,7,10], m:[0,3,7,12] };
const SC = { m7:[0,2,3,5,7,9,10], m9:[0,2,3,5,7,9,10], '7':[0,2,4,5,7,9,10], '7b9':[0,1,4,5,7,8,10], maj7:[0,2,4,7,9,11], m7b5:[0,1,3,5,6,8,10], m6:[0,2,3,5,7,9,11], sus:[0,2,5,7,9,10], m:[0,2,3,5,7,8,10] };
const N = { C:0, Db:1, D:2, Eb:3, E:4, F:5, Gb:6, G:7, Ab:8, A:9, Bb:10, B:11 };
const chart = s => s.trim().split(/\s+/).map(x => { const [r, q] = x.split(':'); return { r:N[r], q:q || '7' }; });
const near = (pc, ref) => { let m = ref - (((ref - pc) % 12) + 12) % 12; return m + 12 - ref < ref - m ? m + 12 : m; };
function voicing(c, ref = 60){ const iv = Q[c.q].slice(1).concat(Q[c.q].length > 4 ? [] : [14]); return iv.map(i => near((c.r + i) % 12, ref)).sort((a,b) => a - b); }

const TUNES = {
  title:{ g:1.55, bpm:76, beats:4, sw:.6, bars:chart('D:m D:m Bb:maj7 F:maj7 G:m7 D:m E:m7b5 A:7b9 D:m D:m Bb:maj7 C:7 G:m7 Bb:maj7 A:7b9 D:m'), play:['bassTwo','brushes','gtrArp','whistleLead'] },
  saloon:{ bpm:104, beats:4, sw:.64, bars:chart('F:m7 Bb:7 F:m7 F:7 Bb:m7 Bb:m7 F:m7 F:m7 G:m7b5 C:7b9 F:m7 C:7b9'), play:['bassWalk','brushes','rideSoft','comp','hornSparse'] },
  port2:{ bpm:92, beats:4, sw:.66, bars:chart('C:m9 F:7 Bb:maj7 Eb:maj7 A:m7b5 D:7b9 G:m7 G:7b9'), play:['bassWalk','brushes','rideSoft','comp','gtrSparse'] },
  cruise:{ bpm:88, beats:4, sw:.58, bars:chart('A:m9 A:m9 D:m7 D:m7 F:maj7 E:7b9 A:m9 A:m9'), play:['bassGroove','groove','comp','gtrSparse'] },
  chase:{ bpm:216, beats:4, sw:.6, bars:chart('D:m7 D:m7 D:m7 D:m7 Eb:m7 Eb:m7 D:m7 D:m7 G:m7 C:7 F:maj7 Bb:maj7 E:m7b5 A:7b9 D:m7 A:7b9'), play:['bassWalk','rideHot','snareHot','stabs','hornHot'] },
  chase2:{ bpm:188, beats:4, sw:.58, bars:chart('C:m7 C:m7 F:m7 F:m7 Ab:7 G:7b9 C:m7 G:7b9'), play:['bassWalk','rideHot','snareHot','stabs','gtrHot','hornHot'] },
  tense:{ g:2.6, bpm:60, beats:4, sw:.5, bars:chart('D:m D:m D:m Eb:maj7'), play:['heart','droneBar','gtrLone'] },
  letter:{ g:2.5, bpm:66, beats:4, sw:.5, bars:chart('F:maj7 D:m7 Bb:maj7 C:sus F:maj7 A:m7 Bb:maj7 C:7'), play:['pianoSolo'] },
  long:{ g:2.7, bpm:80, beats:7, sw:.5, bars:chart('B:m9 G:maj7 E:m9 Gb:7b9'), play:['droneBar','pianoDrops','heart'] },
  last:{ bpm:176, beats:5, sw:.58, bars:chart('B:m7 B:m7 G:maj7 Gb:7b9 E:m7 E:m7 G:maj7 Gb:7b9'), play:['bassFive','rideHot','snareHot','stabs','gtrHot','hornHot','droneBar'] },
};
// each player: (tune, chord, nextChord, barTime, beatLen, barIndex, swing)
let lead = { m:74, rest:0, motif:null, bars:0 };
const at = (t, bl, sw, b, e = 0) => t + bl * (b + (e ? sw : 0));
function phrase(T, c, t, bl, sw, o){           // horn / guitar line: a rhythm motif, chord tones on the beat, steps between
  if (lead.rest > 0) { lead.rest--; return; }
  if (!lead.motif || lead.bars-- <= 0) { lead.motif = Array.from({ length:T.beats * 2 }, (_, i) => Math.random() < (i % 2 ? o.off : o.on)); lead.bars = pick([1,1,3]); }
  const sc = SC[c.q], tones = Q[c.q]; let idx = lead.motif.map((v,i) => v ? i : -1).filter(i => i >= 0); if (!idx.length) return;
  let dir = lead.m > o.hi - 4 ? -1 : lead.m < o.lo + 4 ? 1 : pick([-1,1]);
  idx.forEach((i, k) => {
    const strong = i % 2 === 0, set = strong ? tones : sc; let target = lead.m + dir * pick(strong ? [1,2,3,4] : [1,2]);
    let best = target, bd = 99; for (let m = target - 5; m <= target + 5; m++) { const pc = ((m - c.r) % 12 + 12) % 12; if (set.some(s => s % 12 === pc) && m !== lead.m && Math.abs(m - target) < bd) { best = m; bd = Math.abs(m - target); } }
    if (best > o.hi || best < o.lo) { dir = -dir; best = near((c.r + pick(tones)) % 12, (o.hi + o.lo) / 2); }
    const nx = idx[k + 1] ?? i + pick([1,2,3]), dur = Math.min(o.max, (nx - i) * .5) * bl * .92, tt = at(t, bl, sw, i >> 1, i & 1);
    o.v(best, tt, dur, rnd(.7, 1) * o.vol * (strong ? 1 : .85), Math.random() < .18 ? best - 1 : 0); lead.m = best; if (Math.random() < .2) dir = -dir;
  });
  if (Math.random() < o.breath) lead.rest = pick([1,1,2]);
}
const P = {
  bassWalk(T, c, n, t, bl, bi, sw){ const lo = near(c.r, 40), tn = Q[c.q]; let nr = near(n.r, 40); const line = [lo, lo + tn[1 + Math.floor(rnd(2))], lo + pick([7, tn[3] > 9 ? 10 : 9, 12, 5]), nr + pick([1,-1])]; for (let b = 0; b < T.beats; b++) V.bass(line[b % 4], t + b * bl, bl * .9, b % 2 ? .82 : 1); if (Math.random() < .2) V.bass(line[1] - 12 > 26 ? line[1] - 12 : line[1], at(t, bl, sw, 1, 1), bl * .3, .5); },
  bassTwo(T, c, n, t, bl){ const lo = near(c.r, 40); V.bass(lo, t, bl * 1.8, .95); V.bass(lo + (Math.random() < .7 ? 7 : -5), t + 2 * bl, bl * 1.6, .8); if (Math.random() < .3) V.bass(near(n.r, 40) - 1, t + 3.62 * bl, bl * .3, .5); },
  bassGroove(T, c, n, t, bl, bi, sw){ const lo = near(c.r, 38); [[0,0,1],[0,1,.6],[1,1,.8],[2,1,.9],[3,0,.6]].forEach(([b,e,v], i) => V.bass(lo + [0,0,7,10,i % 2 ? 12 : 7][i], at(t, bl, sw, b, e), bl * .55, v)); },
  bassFive(T, c, n, t, bl, bi, sw){ const lo = near(c.r, 40); [[0,0,0],[0,1,7],[1,1,10],[3,0,0],[4,0,-2]].forEach(([b,e,i]) => V.bass(lo + i, at(t, bl, sw, b, e), bl * .7, 1)); },
  brushes(T, c, n, t, bl){ for (let b = 0; b < T.beats; b++) { V.brush(t + b * bl, bl * .55, b % 2 ? 1.5 : 1); if (b % 2) V.hat(t + b * bl, .6); } },
  rideSoft(T, c, n, t, bl, bi, sw){ for (let b = 0; b < 4; b++) { V.ride(t + b * bl, .5); if (b % 2) V.ride(at(t, bl, sw, b, 1), .35); } },
  rideHot(T, c, n, t, bl, bi, sw){ for (let b = 0; b < T.beats; b++) { V.ride(t + b * bl, b % 2 ? 1 : .75); if (b % 2) { V.ride(at(t, bl, sw, b, 1), .6); V.hat(t + b * bl, .9); } } V.kick(t, .5); },
  snareHot(T, c, n, t, bl, bi, sw){ for (let b = 0; b < T.beats; b++) if (Math.random() < .28) V.snare(at(t, bl, sw, b, Math.random() < .6), rnd(.25, .7)); if (bi % 4 === 3) for (let i = 0; i < 3; i++) V.snare(t + bl * (T.beats - 1 + i / 3), .5 + i * .2); if (bi % 8 === 0) { V.kick(t, .9); V.ride(t, 1.8); } },
  groove(T, c, n, t, bl, bi, sw){ V.kick(t, .8); V.kick(at(t, bl, sw, 2, 1), .7); V.snare(t + bl, .55); V.snare(t + 3 * bl, .6); for (let b = 0; b < 4; b++) { V.hat(t + b * bl, .8); V.hat(at(t, bl, sw, b, 1), .5); } if (bi % 4 === 3) V.snare(at(t, bl, sw, 3, 1), .3); },
  comp(T, c, n, t, bl, bi, sw){ const v = voicing(c, 61); pick([[[0,0,1.4],[1,1,1]], [[1,1,.6],[3,0,.6]], [[0,1,2.2]], [[0,0,.4],[2,1,1.2]], [[2,0,1.6]]]).forEach(([b,e,d]) => V.ep(v, at(t, bl, sw, b, e), d * bl, rnd(.7, 1))); },
  stabs(T, c, n, t, bl, bi, sw){ if (bi % 2 && Math.random() < .6) return; const v = voicing(c, 64); pick([[[0,1],[3,0]], [[1,1]], [[0,0],[0,1]], [[2,1],[3,1]]]).forEach(([b,e]) => { const tt = at(t, bl, sw, b, e); V.ep(v, tt, bl * .4, 1); if (bi % 4 === 0) v.slice(-2).forEach(m => V.horn(m, tt, bl * .35, .3)); }); },
  hornSparse(T, c, n, t, bl, bi, sw){ phrase(T, c, t, bl, sw, { v:V.horn, vol:.5, lo:63, hi:82, on:.34, off:.4, max:2.2, breath:.62 }); },
  hornHot(T, c, n, t, bl, bi, sw){ phrase(T, c, t, bl, sw, { v:V.horn, vol:.72, lo:62, hi:86, on:.72, off:.7, max:1.5, breath:.34 }); },
  gtrHot(T, c, n, t, bl, bi, sw){ if (bi % 4 < 2) [0,1.5,3].forEach(b => V.gtr(near(c.r, 45) + (b === 1.5 ? 7 : 0), t + b * bl, bl, .55)); },
  gtrSparse(T, c, n, t, bl, bi, sw){ if (bi % 2) return; phrase(T, c, t, bl, sw, { v:V.gtr, vol:.62, lo:55, hi:76, on:.38, off:.22, max:2.5, breath:.5 }); },
  gtrArp(T, c, n, t, bl){ const v = [near(c.r, 50), ...voicing(c, 58)]; [0,1,2,3,2,1].forEach((i, k) => V.gtr(v[i % v.length], t + k * bl * 2 / 3, bl * .9, k ? .34 : .55)); },
  gtrLone(T, c, n, t, bl, bi){ if (bi % 2 === 0) V.gtr(near(c.r, 50), t, bl * 3, .8); if (bi % 4 === 3) V.gtr(near(c.r, 50) + 6, t + 2 * bl, bl * 2, .5); },
  whistleLead(T, c, n, t, bl, bi, sw){ if (bi % 16 < 8 && bi % 32 < 16) return; phrase(T, c, t, bl, sw, { v:V.whistle, vol:.9, lo:72, hi:88, on:.4, off:.12, max:3, breath:.3 }); },
  droneBar(T, c, n, t, bl){ V.pad([near(c.r, 38), near(c.r + 7, 45), near(c.r + Q[c.q][1], 57)], t, T.beats * bl, 1); },
  heart(T, c, n, t, bl){ for (let b = 0; b < T.beats; b += 2) { V.kick(t + b * bl, .7); V.kick(t + (b + .32) * bl, .45); } },
  pianoSolo(T, c, n, t, bl, bi){ const v = voicing(c, 57); V.piano(near(c.r, 41), t, bl * 3, .5); v.slice(0,3).forEach((m, i) => V.piano(m, t + bl * (1 + i * .5), bl * 1.5, .3)); if (bi % 2 === 0 || Math.random() < .5) { const s = SC[c.q]; let m = near(c.r + pick(Q[c.q]), 74); [0, pick([1.5,2]), 3].forEach(b => { V.piano(m, t + b * bl + rnd(.02), bl * 1.6, .48); m = near(c.r + pick(s), m + pick([-2,2,3])); }); } },
  pianoDrops(T, c, n, t, bl){ for (let i = 0; i < 3; i++) if (Math.random() < .7) V.piano(near(c.r + pick(SC[c.q]), 78), t + bl * Math.floor(rnd(T.beats * 2)) / 2, bl * 2, .35); },
};
let cur = null, nextBar = 0, barI = 0, want = null, timer = null, fadeAt = 0;
export function schedule(until){ const T = TUNES[cur]; if (!T) return; const bl = 60 / T.bpm; while (nextBar < until) { const c = T.bars[barI % T.bars.length], n = T.bars[(barI + 1) % T.bars.length]; for (const p of T.play) P[p](T, c, n, nextBar, bl, barI, T.sw); nextBar += T.beats * bl; barI++; } }
export function music(name){ if (want === name) return; want = name; if (!ac) return; start(); }
function start(){ if (!ac) return; const t = ac.currentTime; const old = mus; if (cur) { old.gain.cancelScheduledValues(t); old.gain.setTargetAtTime(0, t, .22); setTimeout(() => { try { old.disconnect(); } catch {} }, 1800); mus = ac.createGain(); mus.gain.value = level(); mus.connect(master); const vg = ac.createGain(); vg.gain.value = .34; const nv = ac.createConvolver(); nv.buffer = verb.buffer; verb = nv; verb.connect(vg); vg.connect(mus); }
  else mus.gain.setTargetAtTime(level(), t, .05);
  cur = want; barI = 0; lead = { m:74, rest:1, motif:null, bars:0 }; nextBar = t + .12; if (!timer) timer = setInterval(tick, 90); }
function tick(){ if (!ac || ac.state !== 'running') return; if (want !== cur) start(); if (nextBar < ac.currentTime) nextBar = ac.currentTime + .05; if (!document.hidden) schedule(ac.currentTime + .5); }
export function wake(){ initAudio(); if (want && !cur) start(); }
export const TUNE_NAMES = Object.keys(TUNES);

// ------------------------------------------------ noises off
export const fx = new Proxy({}, { get:(_, k) => (...a) => { if (ac && ac.state !== 'closed' && FX[k]) try { FX[k](ac.currentTime, ...a); } catch {} } });
const S1 = (type, f0, f1, t, d, v, out = sfx) => { const g = ac.createGain(); g.connect(out); env(g, t, .002, v, d); const o = osc(type, f0, t, t + d + .05, g); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d); };
const NZ = (type, f0, f1, q, t, d, v, a = .002) => { const g = ac.createGain(); g.connect(sfx); env(g, t, a, v, d); const f = filt(type, f0, q, g); f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + d + a); noise(t, d + a, f); };
const FX = {
  gun(t, v = 1){ S1('square', 420, 70, t, .09, .13 * v); NZ('lowpass', 3800, 300, 1, t, .11, .3 * v); },
  foe(t, v = 1){ S1('sawtooth', 260, 60, t, .1, .1 * v); NZ('bandpass', 1200, 300, 1, t, .1, .15 * v); },
  hit(t){ S1('triangle', 900, 300, t, .05, .18); }, ping(t){ S1('sine', 1500, 900, t, .12, .12); },
  hurt(t){ NZ('lowpass', 900, 120, 2, t, .25, .6); S1('sawtooth', 120, 40, t, .22, .3); },
  shield(t){ S1('sine', 520, 180, t, .2, .22); NZ('bandpass', 2400, 700, 3, t, .16, .14); },
  boom(t, v = 1){ NZ('lowpass', 1600, 60, 1, t, .9, .95 * v); S1('sine', 120, 26, t, .7, .7 * v); NZ('bandpass', 3000, 500, .7, t + .05, .4, .22 * v); },
  whip(t){ NZ('bandpass', 700, 4200, 2, t, .16, .35, .06); S1('square', 1800, 200, t + .17, .05, .2); },
  latch(t){ S1('triangle', 220, 110, t, .16, .5); S1('square', 1300, 900, t, .04, .16); },
  reel(t){ S1('square', 1900, 1500, t, .018, .07); }, snap(t){ NZ('highpass', 1500, 6000, 1, t, .08, .4); S1('sawtooth', 600, 80, t, .16, .2); },
  boost(t){ NZ('bandpass', 260, 1700, .9, t, .7, .42, .12); },
  tick(t){ S1('triangle', 880, 700, t, .03, .1); }, ok(t){ S1('triangle', 440, 660, t, .07, .2); S1('triangle', 880, 880, t + .05, .08, .1); }, no(t){ S1('square', 200, 130, t, .14, .12); },
  scan(t){ S1('sine', 700, 1400, t, .1, .08); }, ring(t){ S1('sine', 988, 988, t, .3, .14); S1('sine', 1480, 1480, t + .06, .4, .1); },
  coin(t){ [1318,1568,2093].forEach((f,i) => S1('triangle', f, f, t + i * .07, .2, .14)); },
  bell(t){ [440, 880.5, 1322, 2110].forEach((f,i) => S1('sine', f, f * .998, t, 2.6 - i * .5, .2 / (i + 1))); },
  year(t){ S1('sine', 196, 194, t, .7, .22); S1('triangle', 1175, 1170, t, .1, .07); },
  shot(t){ NZ('lowpass', 7000, 200, .7, t, .5, 1); S1('square', 260, 40, t, .14, .5); NZ('bandpass', 900, 500, 1, t + .18, .7, .12); },
  long(t){ NZ('bandpass', 120, 2600, .8, t, 2.4, .5, .9); S1('sawtooth', 55, 220, t, 3, .13); },
  dock(t){ S1('sine', 90, 50, t, .5, .5); NZ('lowpass', 500, 90, 1, t, .5, .4); S1('triangle', 330, 330, t + .35, .3, .12); },
  rooster(t){ const g = ac.createGain(); g.connect(sfx); g.connect(gain(.3, verb)); g.gain.value = 0; const f1 = filt('bandpass', 1250, 3, g), f2 = filt('bandpass', 2600, 4, g), b = ac.createGain(); b.connect(f1); b.connect(f2); const o = ac.createOscillator(); o.type = 'sawtooth'; o.connect(b); let x = t; [[430,560,.13],[560,640,.12],[650,820,.2],[860,1010,.5],[1010,560,.42]].forEach(([a,z,d], i) => { o.frequency.setValueAtTime(a, x); o.frequency.linearRampToValueAtTime(z, x + d); g.gain.setValueAtTime(0, x); g.gain.linearRampToValueAtTime(.5, x + .02); g.gain.setValueAtTime(.5, x + d - .03); g.gain.linearRampToValueAtTime(i === 3 ? .5 : 0, x + d); x += d + (i < 2 ? .05 : 0); }); o.start(t); o.stop(x + .1); },
};
export function engineHum(on, thr = 0, boost = 0){ if (!ac) return; if (!engine) { const g = ac.createGain(); g.gain.value = 0; g.connect(sfx); const f = filt('lowpass', 240, 2, g); const a = ac.createOscillator(), b = ac.createOscillator(); a.type = 'sawtooth'; b.type = 'square'; a.frequency.value = 44; b.frequency.value = 44.7; a.connect(f); b.connect(gain(.4, f)); const n = ac.createBufferSource(); n.buffer = noiseBuf; n.loop = true; const nf = filt('bandpass', 420, .7, gain(.5, g)); n.connect(nf); a.start(); b.start(); n.start(); engine = { g, f, a, b, nf }; }
  const t = ac.currentTime; engine.g.gain.setTargetAtTime(on ? .05 + thr * .055 + boost * .07 : 0, t, .12); engine.f.frequency.setTargetAtTime(170 + thr * 260 + boost * 500, t, .1); engine.a.frequency.setTargetAtTime(38 + thr * 24 + boost * 22, t, .15); engine.b.frequency.setTargetAtTime(38.6 + thr * 24.4 + boost * 22, t, .15); engine.nf.frequency.setTargetAtTime(300 + thr * 500 + boost * 900, t, .1); }
export const _audio = { get ac(){ return ac; }, set(name){ want = cur = name; mus.gain.cancelScheduledValues(0); mus.gain.value = level(); barI = 0; nextBar = .05; lead = { m:74, rest:1, motif:null, bars:0 }; } };
