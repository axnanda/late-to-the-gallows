// Finding what you already know, without asking anybody: fuzzy words, what they mean (sense.js, data/lexicon.js), and ideas made by putting two known things together.
import { stem, words, slips, senses, read, undoing as undone } from './sense.js';
export { stem };
const STOP = new Set('a an the to of for on in at it its is are be can could would should will do does did i im ive me my mine you your we us our so and or but if then than with w from into onto out up down over just like some any something thing things how what whats where when who which need want wanna gonna let lets make makes making made build builds building built create craft get gets give put use using please plz pls ok okay hey uh um lol real really actually possible way there here them they he she his her have has had one two more no not dont turn turned into set this that these those why'.split(' '));
const CHANGE = /\b(bigger|smaller|larger|longer|shorter|taller|faster|slower|stronger|lighter|heavier|louder|quieter|twice|double|half|triple|instead|without|except|red|blue|green|black|white|another|different|better|remove|undo|also|add|change|modify|only|every|while|who|why|when|because|again|same|back)\b/;
const keep = s => words(s).filter(w => !STOP.has(w) && (w.length > 1 || /\d/.test(w)));
const near = (a, b) => { if (a === b) return 1; const x = stem(a), y = stem(b); if (x === y) return .95; if (Math.min(x.length, y.length) > 3 && (x.startsWith(y) || y.startsWith(x))) return .8; const l = Math.max(x.length, y.length); if (l > 4 && Math.min(x.length, y.length) > 3 && x[0] === y[0]) { const e = slips(x, y); if (e === 1 || e === 2 && l > 6) return e === 1 ? .82 : .7; } const g = senses(a), h = senses(b); if (g && h) for (const c of g) if (h.has(c)) return .55; return 0; };

// entries: [{ id, type, title, words?, say?, tags? }]. find(text) -> { best, sure, list: [{...entry, score, cover}] }
export function find(text, entries, limit = 8) {
  const q = [...new Set(keep(text))]; if (!q.length) return { best: null, sure: false, list: [], q }; const out = [];
  for (const e of entries) {
    const T = e._t ||= keep(e.title + ' ' + String(e.id || '').replace(/_/g, ' ')), W = e._w ||= [...new Set([...keep(e.say || ''), ...(e.tags || []).flatMap(keep), ...keep((e.words || []).join(' '))])];
    const J = T.length > 1 ? e._j ||= words(e.title).join('') : ''; let s = 0, hit = 0, strong = 0; const got = new Set(); for (const w of q) { let b = 0, at = -1; if (J && near(w, J) > .9) { b = 1; at = 0; T.forEach(t => got.add(t)); } T.forEach((t, i) => { const n = near(w, t); if (n > b) { b = n; at = i; } }); let k = b; if (k < .8) for (const t of W) { const n = near(w, t) * .8; if (n > k) k = n; } if (at >= 0 && b > .6) got.add(T[at]); if (k > .5) hit++; if (b > .78) strong++; s += Math.max(k, b * 1.15); }
    if (s < .5) continue; const cover = hit / q.length, all = new Set([...got].map(stem)), N = e._n ||= [...new Set(keep(e.title).map(stem))], title = T.length ? Math.max(all.size / new Set(T.map(stem)).size, N.length ? N.filter(t => all.has(t)).length / N.length : 0) : 0; out.push({ ...e, score: s / q.length + title * .35 + strong * .05, cover, title: e.title, share: title, strong });
  }
  out.sort((a, b) => b.score - a.score); const best = out[0] || null, two = out[1];
  // Sure only when every word is accounted for, the name itself was said, and nothing asks for a change.
  const sure = !!best && best.cover >= .99 && best.strong > 0 && best.share >= .5 && !CHANGE.test(String(text).toLowerCase()) && (!two || best.score - two.score > .06 || best.share > two.share) && words(text).length < 12; return { best, sure, list: out.slice(0, limit), q };
}

// Ideas from what fits what: things that can be fitted (`fits`), and tools a verb wants. fit(query, blueprint) asks the engine's own query language.
export function combine(text, { items, verbs = [], fit = () => false, near: about = [] }) {
  const q = keep(text), like = bp => Math.max(0, ...q.map(w => Math.max(...keep(`${bp.name} ${bp.id} ${(bp.tags || []).join(' ')}`).map(t => near(w, t)), 0))), out = [], seen = new Set();
  const add = (a, b, s, say) => { const k = a.id + '+' + b.id; if (seen.has(k) || a.id === b.id) return; seen.add(k); out.push({ a, b, score: s, say }); };
  const all = [...items, ...about.filter(n => !items.some(i => i.id === n.id))];
  for (const a of items) if (a.fits?.on) { const x = like(a); for (const b of all) { if (!fit(a.fits.on, b)) continue; const s = x + like(b) + (about.some(n => n.id === b.id) ? .25 : 0); if (s > 1) add(a, b, s, `${a.name} goes on ${article(b.name)}`); } }
  for (const v of verbs) if (v.tool && v.target) { const n = Math.max(0, ...q.map(w => Math.max(0, ...keep(v.name).map(t => near(w, t))))); if (n < .5) continue; const t = all.filter(i => fit(v.tool, i)).sort((a, b) => like(b) - like(a))[0], g = all.filter(i => i !== t && fit(v.target, i)).sort((a, b) => like(b) - like(a))[0]; if (t && g) add(t, g, n + like(t) * .5 + like(g) * .5, `${v.name}: ${t.name.toLowerCase()} on ${article(g.name)}`); }
  return out.sort((a, b) => b.score - a.score).slice(0, 4);
}
export const article = n => { n = String(n || 'thing'); const l = /^[A-Z]{2}/.test(n) ? n : n[0].toLowerCase() + n.slice(1); return /^(the|a|an|\d)/i.test(l) ? l : /^[aeiou]/i.test(l) ? 'an ' + l : 'a ' + l; };

// Asking for time in plain words: "skip to midnight", "wait two hours", "sleep till dawn", "wait until the guards leave". -> a small mod in the ordinary language, or null
const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, couple: 2, few: 3 };
const HOURS = { midnight: 24, daylight: 7.5, tomorrow: 7.5, evening: 18, afternoon: 14, noon: 12, midday: 12, dawn: 6.8, 'first light': 6.8, sunrise: 7.28, sunup: 7.28, morning: 7.5, dusk: 18.2, sunset: 17.75, sundown: 17.75, dark: 18.4, nightfall: 18.4, night: 19 };
export const undoing = undone;
export function waiting(text) {
  const r = read(text), t = ' ' + r.words.join(' ') + ' ', sit = r.has.has('wait') || / (sleep|sleeping|nap|doze) /.test(t) && !r.has.has('guard') || / (hide|sit|stay|chill|camp) .*(til|till|until) /.test(t), turn = /^ (?:(?:can|could) you |please |lets? )?(?:make|turn|set|change)(?: it| the (?:time|clock)(?: to| into)?)(?: to| into| be)? /.test(t); if (!sit && !turn || r.words.length > 14 || !sit && r.parts.some(p => p.c.includes('change') || p.w >= 1 && !p.text.split(' ').every(w => w in HOURS || w in NUM || /^(\d+|am|pm|oclock|clock|time|hours?|minutes?|half)$/.test(w)))) return null;          // (MENDER: "make it foggy for ten minutes" is no wish to wait)
  if (sit) { if ((r.has.has('guard') || r.has.has('they')) && / (leave|leaves|left|go|goes|gone|home|change|out|away) /.test(t)) return { kind: 'guards' }; if (/ shift/.test(t)) return { kind: 'shift' }; if (r.has.has('rain')) return { kind: / rain.* (stop|stops|over|ends?|passes) | dry /.test(t) ? 'dry' : 'rain' }; }
  for (const k in HOURS) if (t.includes(' ' + k + ' ')) return { kind: 'hour', hour: HOURS[k] % 24, word: k };
  let m = / (\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|twelve|couple|few) (?:of )?(hours?|hrs?|h|minutes?|mins?|m) /.exec(t); if (m) return { kind: 'for', hours: (NUM[m[1]] || +m[1]) * (m[2][0] === 'h' ? 1 : 1 / 60) }; if (/ half an hour /.test(t)) return { kind: 'for', hours: .5 };
  m = / (?:to|til|till|until|at) (\d{1,2})(?: (\d\d))? ?(am|pm)? /.exec(t); if (m && +m[1] < 25) { let h = +m[1] + (+m[2] || 0) / 60; if (m[3] === 'pm' && h < 12) h += 12; if (m[3] === 'am' && h >= 12) h -= 12; return { kind: 'hour', hour: h % 24, ap: m[3] || '', word: '' }; } return null;
}
