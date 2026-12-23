// Slips with only one possible meaning are put right here instead of being sent back: "guards" for kind:guard, one panel row with several `buttons`. Each of them used to cost the player
// a whole round of waiting. Whatever could mean two things stays as it is, and the check says so. (A bare "guard", power true and launch self the language takes by itself.)
import { queriesOf } from './trial.js';
const KINDS = { people: 'person', persons: 'person', guards: 'guard', robots: 'robot', drones: 'drone', cameras: 'camera', vehicles: 'vehicle', car: 'vehicle', cars: 'vehicle', animals: 'animal', trees: 'tree', guns: 'gun', officers: 'officer', operators: 'operator' };
const WORD = new RegExp(`(?<![\\w#:.'"\\[])(${Object.keys(KINDS).join('|')})(?![\\w:('.])`, 'g'), INSIDE = /\b(is|count|nearest|sees|dist|ahead)\(((?:[^()']|'[^']*')*)\)/g, TEXT = new Set(['tell', 'note', 'say']);
export function tidy(mod, M) {
  if (!mod || typeof mod !== 'object') return mod; const D = M.data, own = new Set((Array.isArray(mod.items) ? mod.items : []).map(i => i?.id)), free = w => !own.has(w) && !D.raw(w), kinds = s => s.replace(WORD, (m, w) => free(w) ? 'kind:' + KINDS[w] : m), calls = s => s.replace(INSIDE, (m, f, a) => `${f}(${a.replace(/'([^']*)'/g, (n, q) => `'${kinds(q)}'`)})`), asked = new Set(), ACT = M.rules.ACTIONS;
  const list = v => Array.isArray(v) ? v : []; for (const p of [mod, ...list(mod.rules), ...list(mod.verbs), ...list(mod.expect), ...list(mod.items).flatMap(i => [i, ...list(i?.rules), ...list(i?.verbs), i?.fits && { of: i.fits.on }])]) if (p && typeof p === 'object') try { queriesOf(p, ACT, q => { if (typeof q === 'string') asked.add(q); }); } catch { /* the check will say what is wrong with it */ }
  const walk = (v, prose) => {
    if (typeof v === 'string') return prose ? v : asked.has(v) ? kinds(v) : /\w\(/.test(v) ? calls(v) : v;
    if (Array.isArray(v)) { const a = v[0], act = typeof a === 'string' && Object.hasOwn(ACT, a); for (let i = act ? 1 : 0; i < v.length; i++) v[i] = walk(v[i], act && TEXT.has(a) && typeof v[i] === 'string' && v[i][0] !== '='); return v; }
    if (v && typeof v === 'object') { if (Array.isArray(v.rows)) v.rows = v.rows.flatMap(r => !Array.isArray(r?.buttons) ? [r] : [...Object.keys(r).some(k => k !== 'buttons') ? [Object.fromEntries(Object.entries(r).filter(([k]) => k !== 'buttons'))] : [], ...r.buttons.map(b => typeof b === 'string' ? { button: b } : b && typeof b === 'object' && !b.button ? (({ text, label, name, title, ...o }) => ({ button: text || label || name || title || 'Go', ...o }))(b) : b)]); for (const k in v) v[k] = walk(v[k], /^(name|desc|summary|why|note|text|label|title|say)$/.test(k) && !(typeof v[k] === 'string' && v[k][0] === '=')); }
    return v;
  };
  try { for (const k of ['do', 'rules', 'verbs', 'expect', 'items']) if (mod[k]) mod[k] = walk(mod[k]); } catch { /* written in a way nobody can put right */ } return mod;
}
