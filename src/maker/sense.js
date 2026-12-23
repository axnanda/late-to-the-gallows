// What somebody means, as far as single words tell it, without asking anybody. read('leen to that keeps the rain off') -> the concepts of data/lexicon.js that are in it, and how much of what
// was said they account for. match(text, wishes) -> which of the wishes (data/wishes.js: `when` is a small query over concepts) this is, and whether that is certain enough to answer at once.
import { LEXICON, FILLER, WEAK, COMMON } from '../data/lexicon.js';
import { parseQuery } from '../matter/parse.js';
export const stem = w => { w = w.toLowerCase().replace(/[^a-z0-9]/g, ''); if (w.length > 5) w = w.replace(/(ings|ing|ers|ies|ed)$/, (m, _, i) => m === 'ies' ? 'y' : i > 2 && /[aeiouy]/.test(w.slice(0, i)) ? '' : m === 'ings' ? 'ing' : m === 'ers' ? 'er' : m); if (w.length > 3) w = w.replace(/([^s])s$/, '$1'); return w.replace(/(.)\1$/, '$1'); };
export const words = s => String(s || '').toLowerCase().replace(/['’`]/g, '').split(/[^a-z0-9]+/).filter(Boolean);
// How many letters are wrong, missing, too many, or have changed places.
export const slips = (a, b) => { if (Math.abs(a.length - b.length) > 2) return 9; let o = null, p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) { q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); if (o && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) q[j] = Math.min(q[j], o[j - 2] + 1); } o = p; p = q; } return p[b.length]; };

// "I want", "give me", "they", "that": how it is asked, never what for
const MANNER = new Set(['bring', 'they', 'that']);
const ONE = new Map(), MANY = new Map(), PLAIN = new Map(), set = s => { const l = words(s); return new Set([...l, ...l.map(stem)]); }, FILL = set(FILLER), SOFT = set(WEAK), KNOWN = set(COMMON), DENY = /^(no|not|without|less|hide|cant|dont|never)$/;
for (const line of LEXICON.trim().split('\n')) { const [c, l] = line.split(':'); for (const w of l.trim().split(/\s+/)) { const p = w.split('_').map(stem); if (p.length > 1) { const k = p[0]; if (!MANY.has(k)) MANY.set(k, []); MANY.get(k).push({ p, c: c.trim() }); } else { for (const [m, k] of [[ONE, p[0]], [PLAIN, w]]) { if (!m.has(k)) m.set(k, new Set()); m.get(k).add(c.trim()); } } } }
for (const l of MANY.values()) l.sort((a, b) => b.p.length - a.p.length);
export const CONCEPTS = new Set(LEXICON.trim().split('\n').map(l => l.split(':')[0].trim()));
const LONG = [...new Set([...ONE.keys(), ...[...MANY.values()].flat().flatMap(m => m.p)])].filter(w => w.length > 3 && !FILL.has(w)), guess = new Map();
// In a short word only the small slips count: two letters changed places, a wrong vowel, a vowel or a double letter missing or too many ("gard", "leen", "fier"; but "take" is no "tape").
const VOWEL = /[aeiouy]/, small = (a, b) => { if (a.length > b.length) [a, b] = [b, a]; let i = 0; while (i < a.length && a[i] === b[i]) i++; if (a.length === b.length) return VOWEL.test(a[i]) && VOWEL.test(b[i]) || a[i] === b[i + 1] && a[i + 1] === b[i]; return VOWEL.test(b[i]) || b[i] === b[i - 1] || b[i] === b[i + 1]; };
// A word that is nowhere: the nearest one that is, if it is one slip away (two in long words) and is not itself an ordinary word.
export function mend(w) { const s = stem(w); if (ONE.has(s) || FILL.has(w) || SOFT.has(w) || KNOWN.has(w) || w.length < 4 || /\d/.test(w)) return s; if (guess.has(s)) return guess.get(s); let best = s, bd = s.length > 7 ? 2.5 : 1.5; for (const k of LONG) { if (Math.abs(k.length - s.length) > 2) continue; const d = slips(s, k) + (k[0] !== s[0] ? s.length > 5 ? .6 : 9 : 0); if (d < bd && (s.length > 5 || small(s, k))) { bd = d; best = k; } } if (guess.size > 400) guess.clear(); guess.set(s, best); return best; }
export const senses = w => ONE.get(mend(w)) || null;

// -> { parts: [{ text, c: [concepts], w: how much it weighs }], has: Set of concepts, words: the words as they were meant }
export function read(text) {
  const W = words(text).slice(0, 80), S = W.map(mend), parts = [], has = new Set();
  for (let i = 0; i < W.length;) {
    // A phrase may have small words in it that the lexicon does not list: "pop (their) tires", "put (that thing) back".
    const spans = m => { let j = i + 1; for (let k = 1; k < m.p.length; k++) { let gap = 0; while (j < W.length && S[j] !== m.p[k] && stem(W[j]) !== m.p[k] && FILL.has(W[j]) && gap < 2) { j++; gap++; } if (j >= W.length || S[j] !== m.p[k] && stem(W[j]) !== m.p[k]) return 0; j++; } return j - i; };
    const hit = (MANY.get(S[i]) || MANY.get(stem(W[i])) || []).map(m => ({ c: m.c, n: spans(m), l: m.p.length })).filter(m => m.n), top = Math.max(0, ...hit.map(m => m.l)), n = hit.find(m => m.l === top)?.n || 1, all = new Set(hit.filter(m => m.l === top).map(m => m.c));
    if (n === 1) for (const c of ONE.get(S[i]) || []) all.add(c); else if (!W.slice(i, i + n).some(w => DENY.test(w))) for (let k = 0; k < n; k++) if (!FILL.has(W[i + k])) for (const c of ONE.get(S[i + k]) || []) all.add(c);
    const l = W.slice(i, i + n), w = n === 1 && FILL.has(l[0]) || all.size && [...all].every(c => MANNER.has(c)) ? 0 : n === 1 && (SOFT.has(l[0]) || /^\d/.test(l[0])) ? .25 : 1; parts.push({ text: l.join(' '), c: [...all], w }); for (const c of all) has.add(c); i += n;
  } return { parts, has, words: W.map((w, i) => ONE.has(stem(w)) || S[i] === stem(w) ? w : S[i]) };
}

const asked = new Map(), query = s => { let q = asked.get(s); if (!q) asked.set(s, q = parseQuery(s)); return q; }, holds = (q, has) => q.k === 'and' ? holds(q.l, has) && holds(q.r, has) : q.k === 'or' ? holds(q.l, has) || holds(q.r, has) : q.k === 'not' ? !holds(q.a, has) : has.has(q.v), named = (q, L, no = false) => { if (q.k === 'id') { if (!no) L.add(q.v); } else if (q.k === 'not') named(q.a, L, !no); else { named(q.l, L, no); named(q.r, L, no); } return L; }, depth = (q, has) => q.k === 'and' ? depth(q.l, has) + depth(q.r, has) : q.k === 'or' ? Math.max(depth(q.l, has), depth(q.r, has)) : q.k === 'not' ? 0 : has.has(q.v) ? 1 : 0;
// What makes a wish somebody else's business as soon as nothing in the answer deals with it: another size or colour, a condition, a question for the reason.
const STOPS = ['change', 'only', 'why', 'count', 'howlong', 'real', 'recipeword'];
// wishes: [{ id, when, ok?, always? }] -> { best, sure, list: [{ wish, cover, score }], read }
export function match(text, wishes) {
  const r = typeof text === 'string' ? read(text) : text, sum = r.parts.reduce((s, p) => s + p.w, 0) || 1, list = [];
  for (const wish of wishes) { const q = query(wish.when); if (!holds(q, r.has)) continue; const K = wish._k ||= named(q, new Set()), N = wish._n ||= new Set([...K, ...String(wish.ok || '').split(/\s+/).filter(Boolean)]), of = p => p.c.some(c => N.has(c)), cover = r.parts.reduce((s, p) => s + (of(p) ? p.w : 0), 0) / sum, core = r.parts.reduce((s, p) => s + (p.c.some(c => K.has(c)) ? p.w : 0), 0) / sum, stop = r.parts.some(p => p.w && !of(p) && p.c.some(c => STOPS.includes(c))); list.push({ wish, cover, stop, score: wish.always ? 9 : cover + core * .2 + depth(q, r.has) * .12 }); }
  list.sort((a, b) => b.score - a.score); const best = list[0] || null; return { best, sure: !!best && (!!best.wish.always || best.cover >= .68 && !best.stop), /* MENDER: a word that means something and that nothing in the answer deals with ("over the van", "on the hood") */ open: best && !best.wish.always ? r.parts.filter(p => p.w >= 1 && !p.c.some(c => best.wish._n.has(c))).map(p => p.text) : [], list, read: r };
}

// "put it back how it was", "that did nothing, get rid of it": the last thing. "get rid of the swinging log": that one. -> null | { what: '' or its name as he says it }
export function undoing(text) { const r = read(text); if (!r.has.has('undo') || r.words.length > 16) return null; const rest = r.parts.filter(p => p.w && p.text !== 'again' && !p.c.some(c => c === 'undo' || c === 'that' || c === 'complaint' || c === 'all')); return { what: rest.map(p => p.text).join(' ') }; }
