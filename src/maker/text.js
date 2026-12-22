// Reading what a language model, a pasted code or an old save gives us. All of it is data: parsed by hand, cut to size, never run, never markup.

// JSON, and the relaxed form people and models write: unquoted keys, single quotes, .5, trailing commas, comments, a code fence around it.
// parse(text) -> { value, end } from the first { or [ on; throws Error with a readable message. Broken off half way: { cut: true }.
const BAD = new Set(['__proto__', 'constructor', 'prototype']);
export function parse(src, { depth = 24, nodes = 30000 } = {}) {
  const s = String(src); let i = s.search(/[{[]/), n = 0; if (i < 0) throw new Error('there is no { in it');
  const cut = () => { const e = new Error('it stops in the middle'); e.cut = true; return e; }, fail = w => { const line = s.slice(Math.max(0, i - 24), i + 12).replace(/\s+/g, ' '); return new Error(`${w} near "${line}"`); };
  const gap = () => { for (;;) { while (i < s.length && /\s/.test(s[i])) i++; if (s[i] === '/' && s[i + 1] === '/') { while (i < s.length && s[i] !== '\n') i++; } else if (s[i] === '/' && s[i + 1] === '*') { const e = s.indexOf('*/', i); if (e < 0) throw cut(); i = e + 2; } else return; } };
  const text = q => { let o = ''; i++; for (;;) { if (i >= s.length) throw cut(); const c = s[i++]; if (c === q) return o; if (c === '\\') { const e = s[i++]; if (e === 'u') { const h = s.slice(i, i + 4); if (!/^[0-9a-f]{4}$/i.test(h)) throw i + 4 > s.length ? cut() : fail('a broken \\u'); o += String.fromCharCode(parseInt(h, 16)); i += 4; } else o += { n: '\n', t: '\t', r: '', b: '', f: '' }[e] ?? e ?? ''; } else o += c; } };
  const value = d => {
    if (d > depth) throw new Error('it is nested too deep'); if (++n > nodes) throw new Error('it is too big'); gap(); const c = s[i]; if (c === undefined) throw cut();
    if (c === '{') { i++; const o = {}; for (;;) { gap(); if (s[i] === undefined) throw cut(); if (s[i] === '}') { i++; return o; } if (s[i] === ',') { i++; continue; } let k; if (s[i] === '"' || s[i] === "'") k = text(s[i]); else { const m = /^[\w$-]+/.exec(s.slice(i, i + 80)); if (!m) throw fail('a key is missing'); k = m[0]; i += k.length; } gap(); if (s[i] === undefined) throw cut(); if (s[i] !== ':') throw fail(`":" is missing after ${k}`); i++; const v = value(d + 1); if (!BAD.has(k)) o[k] = v; gap(); if (s[i] === undefined) throw cut(); if (s[i] !== ',' && s[i] !== '}') throw fail('a comma is missing'); } }
    if (c === '[') { i++; const a = []; for (;;) { gap(); if (s[i] === undefined) throw cut(); if (s[i] === ']') { i++; return a; } if (s[i] === ',') { i++; continue; } a.push(value(d + 1)); gap(); if (s[i] === undefined) throw cut(); if (s[i] !== ',' && s[i] !== ']') throw fail('a comma is missing'); } }
    if (c === '"' || c === "'" || c === '`') return text(c);
    const m = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/i.exec(s.slice(i, i + 40)); if (m) { i += m[0].length; return +m[0]; }
    const w = /^[a-z]+/i.exec(s.slice(i, i + 12))?.[0]; if (w === 'true' || w === 'false' || w === 'null') { i += w.length; return w === 'null' ? null : w === 'true'; } if (w === 'undefined') { i += 9; return null; } if (i + 5 > s.length) throw cut(); throw fail('something that is not a value');
  };
  const v = value(0); return { value: v, end: i };
}

// The answer while it is still being written: what is said so far, and the names that have appeared, so the page can show real progress.
export function peek(s) {
  const m = /["']?say["']?\s*:\s*"((?:[^"\\]|\\.)*)/.exec(s), say = m ? m[1].replace(/\\n/g, ' ').replace(/\\(.)/g, '$1').replace(/\\$/, '') : '', at = s.search(/["']?mod["']?\s*:\s*\{/);
  if (at < 0) return { say, parts: 0, names: [] }; const mod = s.slice(at), names = [...mod.matchAll(/["']?name["']?\s*:\s*"([^"\\]{2,40})"/g)].map(q => q[1]); return { say, parts: (mod.match(/["']?shape["']?\s*:/g) || []).length, names: [...new Set(names)], drawing: true };
}

export const line = (v, max = 200) => { const s = String(v ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').replace(/\s+/g, ' ').trim(); return s.length > max ? s.slice(0, max - 1).replace(/\s+\S*$/, '') + '…' : s; };
export const size = v => { try { return JSON.stringify(v).length; } catch { return Infinity; } };

// {say, kind, mod?, options?, use?, remove?} or an Error that says what is wrong with it. Nothing else gets through.
export const KINDS = ['mod', 'answer', 'bend', 'refuse'];
export function envelope(text, max = 49152) {
  let v; const all = String(text), from = all.search(/\{\s*["']?(say|kind)["']?\s*:/); v = parse(from > 0 ? all.slice(from) : all).value; if (Array.isArray(v)) v = v[0]; if (!v || typeof v !== 'object') throw new Error('the answer is not an object');
  if (!v.say && !v.kind && (v.items || v.rules || v.do)) v = { say: v.summary || '', kind: 'mod', mod: v }; const o = { say: line(v.say, 900), kind: KINDS.includes(v.kind) ? v.kind : v.mod ? 'mod' : 'answer' };
  if (v.mod && typeof v.mod === 'object' && !Array.isArray(v.mod)) { if (size(v.mod) > max) throw new Error(`the mod is longer than ${max} letters`); o.mod = v.mod; } if (o.kind === 'mod' && !o.mod) throw new Error('kind is "mod" but there is no mod in it'); if (o.kind === 'answer' || o.kind === 'refuse') delete o.mod;
  if (!o.say) { if (o.mod) o.say = line(o.mod.summary || o.mod.name || 'Here.', 300); else throw new Error('it says nothing'); }
  const list = (a, m, n) => Array.isArray(a) ? a.filter(x => typeof x === 'string' && x.trim()).slice(0, n).map(x => line(x, m)) : []; o.options = list(v.options, 90, 3); o.use = list(v.use, 60, 4); o.remove = list(v.remove, 60, 6); return o;
}

// ---- share codes: "LF1." + base64url(deflate(json)) + "." + checksum, or uncompressed "LF0." where the browser cannot deflate
const sum = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }, unb64 = s => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/')), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
async function pipe(u, stream, max = 400000) { const r = new Blob([u]).stream().pipeThrough(stream).getReader(), out = []; let n = 0; for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > max) { r.cancel(); throw new Error('That code unpacks to far too much.'); } out.push(value); } const o = new Uint8Array(n); let k = 0; for (const a of out) { o.set(a, k); k += a.length; } return o; }
export async function pack(o) { const u = new TextEncoder().encode(JSON.stringify(o)); let head = 'LF0.', body = u; if (typeof CompressionStream !== 'undefined') try { body = await pipe(u, new CompressionStream('deflate-raw')); head = 'LF1.'; } catch { body = u; head = 'LF0.'; } const s = b64(body); return head + s + '.' + sum(s); }
export async function unpack(code) {
  const m = /LF([01])\.([\w-]+)\.([0-9a-z]+)/.exec(String(code).replace(/\s+/g, '')); if (!m) { const t = String(code).trim(); if (t.startsWith('{')) return parse(t).value; throw new Error('That is not a creation. A code starts with LF1.'); }
  if (m[2].length > 200000) throw new Error('That code is too long.'); if (sum(m[2]) !== m[3]) throw new Error('A piece of the code is missing. Copy all of it.'); let u = unb64(m[2]); if (m[1] === '1') { if (typeof DecompressionStream === 'undefined') throw new Error('This browser cannot unpack the code.'); u = await pipe(u, new DecompressionStream('deflate-raw')); } return parse(new TextDecoder().decode(u)).value;
}
