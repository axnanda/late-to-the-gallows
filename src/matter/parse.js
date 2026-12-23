// The two tiny languages inside the data: expressions ("self.temp > 70 && !is(other, '#wet')") and queries ("kind:guard & !asleep").
// No eval: text -> tree -> closure, compiled once at install. Fields are read only through lib.get, so data can never reach JavaScript itself.
export const suggest = (w, list) => {                              // the nearest real word, or null
  let best = null, bd = Math.max(2, w.length * .4) + .01; const a = w.toLowerCase();
  for (const s of list) { if (s === w) return s; const b = s.toLowerCase(); let d; if (a.length > 2 && (b.startsWith(a) || a.startsWith(b))) d = .5; else { let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); p = q; } d = p[b.length]; } if (d < bd) { bd = d; best = s; } }
  return best;
};
const RE = /\s*(?:(\d+\.?\d*|\.\d+)|'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|([A-Za-z_]\w*)|(&&|\|\||[=!<>]=|[-+*\/%<>!?:().,\[\]]))/y;
const BP = { '?': 1, '||': 2, '&&': 3, '==': 4, '!=': 4, '<': 5, '>': 5, '<=': 5, '>=': 5, '+': 6, '-': 6, '*': 7, '/': 7, '%': 7 };
export function parseExpr(src) {
  src = String(src).replace(/^\s*\{([^{}]*)\}\s*$/, '$1'); /* MENDER: "={a ? 'x' : 'y'}" is the same formula in both kinds of brackets */ if (src.length > 600) throw Error('longer than 600 letters'); const T = []; let at = 0;
  while (src.slice(at).trim()) { RE.lastIndex = at; const m = RE.exec(src); if (!m) throw Error(`cannot read "${src.slice(at).trim().slice(0, 14)}"${/^\s*[|&]/.test(src.slice(at)) ? '. Between conditions write || and &&, a single one stands only in a query' : /^\s*=/.test(src.slice(at)) ? '. Compare with ==' : /^\s*#/.test(src.slice(at)) ? ". A tag is tested with is(x, '#tag')" : ''}`); at = RE.lastIndex; T.push(m[1] != null ? { n: +m[1] } : m[2] != null || m[3] != null ? { s: (m[2] ?? m[3]).replace(/\\(.)/g, '$1') } : m[4] ? { id: m[4] } : { op: m[5] }); }
  let i = 0, depth = 0; const is = o => T[i]?.op === o, need = o => { if (!is(o)) throw Error(`expected ${o}`); i++; };
  const prim = () => {
    const k = T[i++]; let e; if (!k) throw Error('it stops too early');
    if ('n' in k) e = { k: 'lit', v: k.n }; else if ('s' in k) e = { k: 'str', v: k.s }; else if (k.id) e = k.id === 'true' || k.id === 'false' ? { k: 'lit', v: k.id === 'true' } : k.id === 'null' ? { k: 'lit', v: null } : { k: 'id', v: k.id };
    else if (k.op === '(') { e = ex(0); need(')'); } else if (k.op === '!') return { k: 'not', a: ex(7) }; else if (k.op === '-') return { k: 'neg', a: ex(7) }; else throw Error(`unexpected ${k.op}`);
    for (;;) if (is('.')) { i++; const m = T[i++]; if (!m?.id) throw Error('a name must follow the dot'); e = { k: 'mem', a: e, m: m.id }; } else if (is('[')) { i++; e = { k: 'idx', a: e, b: ex(0) }; need(']'); }
      else if (is('(')) { if (e.k !== 'id') throw Error('only named functions can be called'); i++; const a = []; while (!is(')')) { a.push(ex(0)); if (is(',')) i++; else if (!is(')')) throw Error('expected , or )'); } i++; e = { k: 'call', f: e.v, a }; } else return e;
  };
  const ex = min => { if (++depth > 40) throw Error('too deeply nested'); let l = prim(); for (;;) { const o = T[i]?.op, b = BP[o]; if (!b || b <= min) break; i++; if (o === '?') { const y = ex(0); need(':'); l = { k: 'if', c: l, y, n: ex(0) }; } else l = { k: 'bin', o, l, r: ex(b) }; } depth--; return l; };
  const e = ex(0); if (i < T.length) throw Error(`left over: ${T[i].op || T[i].id || (T[i].n ?? T[i].s)}`); return e;
}
// MENDER: a count shown to the player leaves out whoever he has not seen. It says so instead of telling him "0": "at least 2", "some". In sums and comparisons it is the plain number (none known: a little more than nothing).
export class AtLeast { constructor(n) { this.n = n; } valueOf() { return this.n || .5; } toString() { return this.n ? 'at least ' + this.n : 'some'; } }
const plus = (a, b) => a instanceof AtLeast || b instanceof AtLeast ? typeof a === 'string' || typeof b === 'string' ? (word(a) + word(b)).slice(0, 2000) : num(a) + num(b) : plus_(a, b), plus_ = (a, b) => typeof a === 'string' || typeof b === 'string' ? (word(a) + word(b)).slice(0, 2000) : a + b, num = v => typeof v === 'number' ? v : v === true ? 1 : +v || 0;
export const word = v => v == null ? '' : typeof v === 'number' ? String(Math.abs(v) < 10 ? Math.round(v * 100) / 100 : Math.round(v)) : v instanceof AtLeast ? String(v) : typeof v === 'object' ? v.name || v.bp?.name || v.kind || '' : String(v);
// lib: {names: {self: E => ..}, fn: {dist: (E, a, b) => ..}, get: (object, field, E) => value}. Reading a field of nothing gives 0, so a thing that is gone never stops a rule.
// Where a function takes a query, a bare word is one too: count(person, 5) is count('person', 5).
export const ASKS = { count: [0], any: [0], nearest: [0], is: [1], has: [0, 1], dist: [0, 1], at: [0, 1], ahead: [0, 1], compass: [0, 1], sees: [0, 1], broken: [0, 1] };
export function compile(e, lib) {
  const C = x => compile(x, lib); switch (e.k) {
    case 'lit': case 'str': { const v = e.v; return () => v; } case 'id': { const g = lib.names[e.v]; if (!g) throw Error(`no name "${e.v}"`); return g; } case 'mem': { const a = C(e.a), m = e.m, get = lib.get; return E => get(a(E), m, E); } case 'idx': { const a = C(e.a), b = C(e.b), get = lib.get; return E => get(a(E), b(E), E); }
    case 'not': { const a = C(e.a); return E => !a(E); } case 'neg': { const a = C(e.a); return E => -a(E); } case 'if': { const c = C(e.c), y = C(e.y), n = C(e.n); return E => c(E) ? y(E) : n(E); }
    case 'call': { const f = lib.fn[e.f]; if (!f) throw Error(`no function ${e.f}()`); const a = e.a.map((x, i) => x.k === 'id' && !lib.names[x.v] && ASKS[e.f]?.includes(i) ? C({ k: 'str', v: x.v }) : C(x)); return E => f(E, ...a.map(x => x(E))); }
    case 'bin': { const l = C(e.l), r = C(e.r); switch (e.o) { case '&&': return E => l(E) && r(E); case '||': return E => l(E) || r(E); case '+': return E => plus(l(E), r(E)); case '-': return E => num(l(E)) - num(r(E)); case '*': return E => num(l(E)) * num(r(E)); case '/': return E => { const d = num(r(E)); return d ? num(l(E)) / d : 0; }; case '%': return E => { const d = num(r(E)); return d ? num(l(E)) % d : 0; }; case '==': return E => l(E) === r(E); case '!=': return E => l(E) !== r(E); case '<': return E => l(E) < r(E); case '>': return E => l(E) > r(E); case '<=': return E => l(E) <= r(E); case '>=': return E => l(E) >= r(E); } }
  } throw Error('cannot compile ' + e.k);
}
// MENDER: what a formula gives, as far as one sees it from the words: 'number', 'truth' or 'open' (a reading may be either). `wait` needs it: '=rand(15, 45)' are seconds, 'self.temp > 70' is something to wait for.
const COUNTS = new Set('dist count rand min max clamp lerp abs floor round sin cos sqrt len ahead'.split(' ')), TRUTHS = new Set('any is sees has chance broken wounded'.split(' '));
export const gives = e => e.k === 'lit' ? typeof e.v === 'number' ? 'number' : typeof e.v === 'boolean' ? 'truth' : 'open' : e.k === 'neg' ? 'number' : e.k === 'not' ? 'truth' : e.k === 'call' ? COUNTS.has(e.f) ? 'number' : TRUTHS.has(e.f) ? 'truth' : 'open' : e.k === 'if' ? (gives(e.y) === gives(e.n) ? gives(e.y) : 'open') : e.k === 'bin' ? /^[-+*\/%]$/.test(e.o) ? 'number' : /^(&&|\|\|)$/.test(e.o) ? [gives(e.l), gives(e.r)].includes('truth') ? 'truth' : 'open' : 'truth' : 'open';
export function walk(e, fn) { if (!e || typeof e !== 'object') return; fn(e); for (const k of ['a', 'b', 'l', 'r', 'c', 'y', 'n']) { const c = e[k]; if (Array.isArray(c)) c.forEach(x => walk(x, fn)); else walk(c, fn); } }
// query := and ('|' and)*   and := not ('&' not)*   not := '!'* atom   atom := '(' query ')' | word | #tag | kind: mat: side: place: with:   and any atom may carry [expression about it]
export function parseQuery(src) {
  src = String(src); if (src.length > 300) throw Error('longer than 300 letters'); let i = 0, depth = 0; const ws = () => { while (/\s/.test(src[i] || '')) i++; };
  const or = () => { if (++depth > 20) throw Error('too deeply nested'); let l = and(); for (ws(); src[i] === '|'; ws()) { i++; if (src[i] === '|') i++; l = { k: 'or', l, r: and() }; } depth--; return l; }, and = () => { let l = not(); for (ws(); src[i] === '&'; ws()) { i++; if (src[i] === '&') i++; l = { k: 'and', l, r: not() }; } return l; };
  const not = () => { ws(); if (src[i] === '!') { i++; return { k: 'not', a: not() }; } return atom(); };
  const atom = () => { ws(); let e; if (src[i] === '(') { i++; e = or(); ws(); if (src[i++] !== ')') throw Error('expected )'); } else { const m = /^(#|[a-z]+:)?([A-Za-z_]\w*(?:\.\w+)?)/.exec(src.slice(i)); if (!m) throw Error(`cannot read "${src.slice(i, i + 14)}"`); i += m[0].length; e = m[1] === '#' ? { k: 'tag', v: m[2] } : m[1] ? { k: m[1].slice(0, -1), v: m[2] } : { k: 'id', v: m[2] }; }
    if (src[i] === '[') { let d = 0, j = i; for (; j < src.length; j++) { if (src[j] === '[') d++; if (src[j] === ']' && !--d) break; } if (d) throw Error('expected ]'); e = { k: 'and', l: e, r: { k: 'test', e: parseExpr(src.slice(i + 1, j)) } }; i = j + 1; } return e; };
  const e = or(); ws(); if (i < src.length) throw Error(`cannot read "${src.slice(i, i + 14)}"`); return e;
}
export function walkQ(q, fn) { if (!q) return; fn(q); walkQ(q.l, fn); walkQ(q.r, fn); if (q.k === 'not') walkQ(q.a, fn); }
