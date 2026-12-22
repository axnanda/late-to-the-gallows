// Finding what you already know, without asking anybody: fuzzy words, a small book of synonyms, and ideas made by putting two known things together.
const STOP = new Set('a an the to of for on in at it its is are be can could would should will do does did i im ive me my mine you your we us so that this these those and or but if then than with w from into onto out up down over just like some any something thing things how what where when why who which want need wanna gonna let lets make makes making made build builds building built create craft get gets give put use using please plz pls ok okay hey uh um lol real really actually possible way there here them they he she his her have has had one two more no not dont turn turned into set'.split(' '));
const SAME = 'fire flame burn light ignite kindle campfire blaze|bomb explosive charge blast explode detonate boom blow|car truck vehicle pickup van suv drive|gun rifle weapon carbine firearm pistol|wait sleep rest skip nap pass until|trap snare ambush|guard guards man men soldier patrol|drone quad uav bird copter|robot machine bot dog hound sentry|wall barricade cover barrier block|shelter lean hut tent roof cabin house|rope cord string line lash tie|board plank wood lumber|noise sound alarm cans bottles warn|water drink boil brook|bench workbench table vise|cut saw chop axe blade knife|heal wound bandage bleed splint medic hurt|torch lamp lantern flashlight|decoy dummy scarecrow lure|dig hole pit trench|throw catapult trebuchet launch|hide camouflage cover conceal|silencer suppressor quiet silent muffle|ladder climb|bridge cross raft|tow winch pull drag|night dark midnight dawn morning dusk day|cook food eat meat|chair seat sit|mast antenna antena tower relay|fence gate door'.split('|').map(s => s.split(' '));
const GROUP = new Map(); SAME.forEach((g, i) => g.forEach(w => { if (!GROUP.has(w)) GROUP.set(w, new Set()); GROUP.get(w).add(i); }));
const CHANGE = /\b(bigger|smaller|larger|longer|shorter|taller|faster|slower|stronger|lighter|heavier|louder|quieter|twice|double|half|triple|instead|without|except|red|blue|green|black|white|another|different|better|remove|undo|also|add|change|modify|only|every|while|who|why|when|because|again|same|back)\b/;
export const stem = w => { w = w.toLowerCase().replace(/[^a-z0-9]/g, ''); if (w.length > 5) w = w.replace(/(ings|ing|ers|ies|ed)$/, m => m === 'ies' ? 'y' : ''); if (w.length > 3) w = w.replace(/([^s])s$/, '$1'); return w.replace(/(.)\1$/, '$1'); };
const words = s => String(s || '').toLowerCase().replace(/['’]/g, '').split(/[^a-z0-9]+/).filter(Boolean), keep = s => words(s).filter(w => !STOP.has(w) && (w.length > 1 || /\d/.test(w)));
const edits = (a, b) => { if (Math.abs(a.length - b.length) > 2) return 9; let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); p = q; } return p[b.length]; };
const near = (a, b) => { if (a === b) return 1; const x = stem(a), y = stem(b); if (x === y) return .95; if (Math.min(x.length, y.length) > 3 && (x.startsWith(y) || y.startsWith(x))) return .8; const l = Math.max(x.length, y.length); if (l > 4 && Math.min(x.length, y.length) > 3 && x[0] === y[0]) { const e = edits(x, y); if (e === 1 || e === 2 && l > 6) return e === 1 ? .82 : .7; } const g = GROUP.get(a) || GROUP.get(x), h = GROUP.get(b) || GROUP.get(y); if (g && h) for (const i of g) if (h.has(i)) return .55; return 0; };

// entries: [{ id, type, title, words?, say?, tags? }]. find(text) -> { best, sure, list: [{...entry, score, cover}] }
export function find(text, entries, limit = 8) {
  const q = [...new Set(keep(text))]; if (!q.length) return { best: null, sure: false, list: [], q }; const out = [];
  for (const e of entries) {
    const T = e._t ||= keep(e.title + ' ' + String(e.id || '').replace(/_/g, ' ')), W = e._w ||= [...new Set([...keep(e.say || ''), ...(e.tags || []).flatMap(keep), ...keep((e.words || []).join(' '))])];
    const J = T.length > 1 ? e._j ||= words(e.title).join('') : ''; let s = 0, hit = 0, strong = 0; const got = new Set(); for (const w of q) { let b = 0, at = -1; if (J && near(w, J) > .9) { b = 1; at = 0; T.forEach(t => got.add(t)); } T.forEach((t, i) => { const n = near(w, t); if (n > b) { b = n; at = i; } }); let k = b; if (k < .8) for (const t of W) { const n = near(w, t) * .8; if (n > k) k = n; } if (at >= 0 && b > .6) got.add(T[at]); if (k > .5) hit++; if (b > .78) strong++; s += Math.max(k, b * 1.15); }
    if (s < .5) continue; const cover = hit / q.length, title = T.length ? new Set([...got].map(stem)).size / new Set(T.map(stem)).size : 0; out.push({ ...e, score: s / q.length + title * .35 + strong * .05, cover, title: e.title, share: title, strong });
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
const HOURS = { midnight: 24, noon: 12, midday: 12, dawn: 6.8, 'first light': 6.8, sunrise: 7.28, sunup: 7.28, morning: 7.5, dusk: 18.2, sunset: 17.75, sundown: 17.75, dark: 18.4, nightfall: 18.4, night: 19 };
export function waiting(text) {
  const t = ' ' + words(text).join(' ') + ' '; if (!/ (wait|sleep|skip|rest|nap|pass|fast forward|lay low|lie low|sit tight|hide) /.test(t)) return null; if (words(text).length > 14) return null;
  if (/ (guard|gaurd|guards|gaurds|men|patrol|crew|they) .*(leave|go|gone|home|change|out)/.test(t)) return { kind: 'guards' }; if (/ shift/.test(t)) return { kind: 'shift' }; if (/ rain.* (stop|over|end)/.test(t)) return { kind: 'dry' }; if (/ rain/.test(t)) return { kind: 'rain' };
  for (const k in HOURS) if (t.includes(' ' + k + ' ')) return { kind: 'hour', hour: HOURS[k] % 24, word: k };
  let m = / (\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|twelve|couple|few) (?:of )?(hours?|hrs?|h|minutes?|mins?|m) /.exec(t); if (m) return { kind: 'for', hours: (NUM[m[1]] || +m[1]) * (m[2][0] === 'h' ? 1 : 1 / 60) }; if (/ half an hour /.test(t)) return { kind: 'for', hours: .5 };
  m = / (?:to|til|till|until|at) (\d{1,2})(?: (\d\d))? ?(am|pm)? /.exec(t); if (m && +m[1] < 25) { let h = +m[1] + (+m[2] || 0) / 60; if (m[3] === 'pm' && h < 12) h += 12; if (m[3] === 'am' && h >= 12) h -= 12; return { kind: 'hour', hour: h % 24, ap: m[3] || '', word: '' }; } return null;
}
