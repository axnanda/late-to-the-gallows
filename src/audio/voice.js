// Voices. The words are in the subtitles; what you hear is who, how far, how upset, and through what.
import { clamp, rnd, hyp } from './mix.js';
const WHAT = [[/reload|mag/, 'reload'], [/shot|sniper|long gun|rifle/, 'sniper'], [/cover|angle|suppress/, 'cover'], [/medic|bleed/, 'medic'], [/hurt|hit|down|net is|help|backup/, 'backup'], [/flank|left|right|around/, 'flank'], [/go|moving|bound|push/, 'go'], [/fire|open up/, 'fire'], [/contact|there|movement|moved|close|see him|eyes on/, 'contact'], [/hold|wait|stay|stop/, 'hold']];

export function createVoice(M) {
  const { ctx, L, mix } = M; let lastRadio = 0; const busy = new Map();
  const what = t => { const s = String(t).toLowerCase(); if (M.bank.has('shout_' + s)) return s; return WHAT.find(([r]) => r.test(s))?.[1] || 'hold'; };
  function shout(w, pos, gain = 1) { return M.play('shout_' + what(w), { pos, gain: typeof gain === 'number' ? gain : 1, vary: .07, wet: 1.4, late: .3 }); }
  // say: loud in metres. A shout carries, talk needs you near, a whisper is a breath. Length follows the text.
  function say(pos, text = '', o = {}) {
    const loud = o.loud ?? 25, T = clamp(.4 + String(text).length * .055, .5, 7), key = o.who ?? (pos ? Math.round(pos.x / 2) + ',' + Math.round(pos.z / 2) : 'me'); if ((busy.get(key) || 0) > M.clock + .4) return null; busy.set(key, M.clock + T); if (busy.size > 60) busy.clear(); if (o.radio) return radio(o.who || '', text, { pos });
    if (loud > 70) return shout(text, pos, clamp(loud / 160, .5, 1.3)); let t = 0, v = null, n = 0; const pitch = o.pitch || .92 + (Math.abs([...String(key)].reduce((a, c) => a * 31 + c.charCodeAt(0) | 0, 7)) % 100) / 620; while (t < T && n++ < 4) { const len = Math.min(T - t, 2.6); v = M.play(o.robot ? 'murmur' : loud > 12 ? 'talk' : 'murmur', { pos, gain: clamp(loud / 25, .3, 1.6), db: o.robot ? -28 : undefined, delay: t, len: Math.max(.4, len), pitch, vary: .02, fx: o.robot ? 'robot' : undefined, late: .5, pri: 7 }) || v; t += len + rnd(.05, .3); } return v;
  }
  // WARDEN's net: in your ear (no pos), or from somebody's shoulder (pos), small and tinny
  function radio(who, text = '', o = {}) {
    const w = /warden/i.test(who || ''), p = o.pos, T = clamp(.5 + String(text).length * .05, .7, 6.5), base = { pos: p, bus: p ? undefined : mix.B.ui, late: .5, pri: 8 }, t0 = Math.max(0, lastRadio - M.clock); if (t0 > 5) return null; lastRadio = M.clock + t0 + T * .8; M.play('squelch', { ...base, delay: t0, gain: .7 }); if (w) { const v = M.play('warden', { ...base, delay: t0 + .08, vary: .01, gain: o.gain ?? 1 }); if (T > 2.6) M.play('warden', { ...base, delay: t0 + 1.9, vary: .01, gain: o.gain ?? 1 }); return v; }
    let t = t0 + .1, v = null, n = 0; const pitch = .92 + (String(who).length * 7 % 13) / 80; while (t < t0 + T && n++ < 3) { v = M.play('radio_chat', { ...base, delay: t, len: Math.max(.5, t0 + T - t), pitch, vary: .015, gain: o.gain ?? .9 }) || v; t += v?.src?.buffer ? v.src.buffer.duration * .96 : 1.7; } M.play('radio_key', { ...base, delay: Math.min(t, t0 + T) + .05, gain: .6 }); return v;
  }
  // a bored man hums low or whistles: a few notes of a tune nobody knows, always his own, so you learn to know him and hear him before you see him
  const TUNES = [[0, 2, 4, 7, 4, 2, 0], [7, 5, 4, 0, 2, 0], [0, 0, 7, 7, 9, 7, 4], [4, 2, 0, -3, 0, 2, 0], [0, 3, 5, 7, 5, 3, 0, -2]];
  function tune(pos, kind = 'hum', secs = 4, who = '') { const h = Math.abs([...String(who)].reduce((a, c) => a * 31 + c.charCodeAt(0) | 0, 7)), T = TUNES[h % TUNES.length], base = (kind === 'whistle' ? 1040 : 112) * Math.pow(2, (h >> 3) % 5 / 12), notes = []; let t = .05; for (let i = 0; t < secs && i < 16; i++) { const d = i % 3 === 2 ? .62 : .31; notes.push({ t, d, f: base * Math.pow(2, T[i % T.length] / 12) }); t += d + (i % T.length === T.length - 1 ? .7 : .03); } return M.synth.tune(kind === 'whistle', notes, pos); }
  const machine = (w, pos) => M.play('machine_' + ({ look: 'ask', search: 'ask', found: 'seen', target: 'lock', dead: 'die', hurt: 'fault' }[w] || w), { pos, late: .4 }), dog = (w = 'bark', pos) => M.play(w === 'growl' ? 'growl' : w === 'far' ? 'dog' : 'bark', { pos, late: .4 });
  return { say, tune, shout, radio, machine, dog, what, reset() { busy.clear(); lastRadio = 0; } };
}
