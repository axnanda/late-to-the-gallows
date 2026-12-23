// What they work out about your body, and only from what you leave them: the length and depth of a print, the length of a step, a glimpse from near by. (BODY)
// WARDEN says it aloud once it is sure enough. After that a borrowed jacket helps you less, if you are built unlike everybody else: size 50 is a name.
//   read(p)     a print under somebody's lamp {shoe, press, stride, kg, tall, load, limp} -> what he says of it, or ''
//   saw(P, d)   somebody has had a good look at you from d metres
//   odd(P)      0 nobody knows, or you are like half the county, or it is another man they are looking for .. 1 they know, and there is only one like you
// What they knew at the end of an evening goes into the dossier and is there the next time (B.fx.build). Come back as somebody else and they look for the wrong man.
import { clamp } from './util.js';
export const ODD = b => clamp(Math.max(Math.abs((b.tall ?? 1) - 1) / .09, Math.abs(Math.log(b.kg / 80)) / .42, Math.abs(b.shoe - 42) / 7) - .3, 0, 1);
const five = v => Math.round(v / 5) * 5;
export const said = k => {                                              // a body in WARDEN's words: only what is out of the ordinary
  if (!k || !k.kg) return ''; const cm = five(k.tall * 180), kg = five(k.kg), bits = []; if (k.n) bits.push(`Size ${k.shoe}`); if (cm >= 190) bits.push(`near ${cm >= 200 ? 'two metres' : `${(cm / 100).toFixed(2)} m`}`); else if (cm <= 165) bits.push(`no more than ${(cm / 100).toFixed(2)} m`); if (kg >= 100) bits.push(`over ${five(kg - 4)} kilos`); else if (kg <= 65) bits.push(`${kg} kilos at the most`);
  if (k.side < 0) bits.push('shoots left-handed'); return bits.length ? bits.join(', ') + '.' : '';
};
export function createBuild(B) {
  const { mem, talk, eyes } = B, D = {}, K = () => mem.build ||= { n: 0, shoe: 0, kg: 0, tall: 0, load: 0, side: 0, known: 0, said: 0 }, like = (k, b) => !b || !k.kg ? 1 : clamp(1.5 - Math.abs((b.tall ?? 1) - k.tall) / .05 - Math.abs(Math.log(b.kg / k.kg)) / .3);
  if (B.fx?.build?.kg && !mem.build) mem.build = { ...B.fx.build, n: 0, known: .6, said: 1, seen: 0, old: 1 };
  // What a man with a lamp reads: the shoe at once; weight from the depth, a tenth or two wrong the first time; height from shoe and step together.
  D.read = p => {
    if (!p.shoe) return ''; if (mem.build?.old) { const o = mem.build; mem.build = undefined; if (Math.abs(o.shoe - p.shoe) > 2 || like(o, p) < .4) { D.read(p); return `Size ${p.shoe}. Last time it was ${o.shoe}. This is somebody else.`; } mem.build = { ...o, old: 0, n: 1, known: 1 }; return `Size ${p.shoe}. The same one.`; } const k = K(), err = () => 1 + (eyes() - .5) * .36 / (1 + k.n), was = k.n++; k.shoe = p.shoe; const mix = 1 / (1 + was); k.kg += (p.kg * err() - k.kg) * mix; k.tall += ((p.tall ?? 1) * (1 + (eyes() - .5) * .1 / (1 + was)) - k.tall) * mix; k.load = Math.max(k.load, p.load || 0); if (p.limp) k.limp = p.limp; k.known = clamp(k.known + .34); if (k.n === 3 && B.W.relay) B.later(4, D.tell);
    return was === 0 ? `Size ${p.shoe}.` : k.limp && !k.limpSaid ? (k.limpSaid = 1, `He is dragging the ${k.limp === 'L' ? 'left' : 'right'} one.`) : p.load > 28 && !k.loadSaid ? (k.loadSaid = 1, 'Deep, for that size. He is carrying something heavy.') : '';
  };
  D.saw = (P, d) => { const b = P.build; if (!b || d > 45) return; if (mem.build?.old) mem.build = like(mem.build, b) < .4 ? undefined : { ...mem.build, old: 0 }; const k = K(); if (k.seen) return; k.seen = 1; k.tall = b.tall; k.kg = k.kg ? (k.kg + b.kg) / 2 : b.kg * (1 + (eyes() - .5) * .16); k.shoe ||= b.shoe; k.side = b.side; k.known = 1; if (B.W.relay) B.later(9, D.tell); };
  D.odd = P => { const k = mem.build; return k && k.kg ? k.known * ODD(k) * like(k, P?.build) : 0; };
  D.words = () => said(mem.build);
  D.tell = () => { const k = K(), w = D.words(), o = D.odd(); if (!w || k.said >= (o > .4 ? 2 : 1)) return; k.said = o > .4 ? 2 : 1; talk.say('WARDEN', o > .4 ? `${w} ${k.tall > 1.05 ? 'You will know him when he stands up.' : k.tall < .93 ? 'Look for somebody small, and look low.' : 'You will know him by his shape.'} Nobody of ours is built like that.` : `${w} An ordinary build. That is half of you, so ask for the word.`, 'build', 30); B.emit('build', { words: w, odd: o }); };
  D.reset = () => { mem.build = undefined; }; return D;
}
