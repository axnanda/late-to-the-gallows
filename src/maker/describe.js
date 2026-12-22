// A creation on a card: what it is, what it takes, what it costs, what can go wrong. Read off the thing itself, never taken from what anybody claims about it.
import { line } from './text.js';
const list = a => Array.isArray(a) ? a : [];
export const secs = s => s < 90 ? `${Math.max(1, Math.round(s))} seconds` : s < 5400 ? `${Math.round(s / 60)} minutes` : `${Math.round(s / 360) / 10} hours`;
export const kilos = k => k < 1 ? `${Math.max(1, Math.round(k * 100) * 10)} g` : k < 10 ? `${Math.round(k * 10) / 10} kg` : `${Math.round(k)} kg`;
export const time = v => { if (typeof v === 'number') return v; const m = /^([\d.]+)\s*(s|m|h)?$/.exec(String(v || '')); return m ? +m[1] * ({ m: 60, h: 3600 }[m[2]] || 1) : 0; };

// every action of a mod, however deep: walk(mod, (action, where) => {})
export function actions(mod, f) {
  const go = (l, w) => { for (const a of list(l)) if (Array.isArray(a)) f(a, w); else if (a && typeof a === 'object') { go(a.do, w); go(a.else, w); } }, rules = (l, w) => { for (const r of list(l)) { go(r?.do, w); go(r?.else, w); } }, verbs = (l, w) => { for (const v of list(l)) { go(v?.effects, w); go(v?.during, w); } };
  go(mod.do, 'now'); rules(mod.rules, 'world'); verbs(mod.verbs, 'verb'); for (const i of list(mod.items)) { rules(i?.rules, 'item'); verbs(i?.verbs, 'verb'); }
}
const opt = a => { const o = a[a.length - 1]; return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; }, num = (v, d) => typeof v === 'number' ? v : typeof v === 'string' && +v ? +v : d;

export function risks(mod, report = {}) {
  const out = []; let boom = 0, loud = 0, radio = 0, burn = false, rf = 0, clock = false, wound = false; actions(mod, a => { const o = opt(a); if (a[0] === 'explode') boom = Math.max(boom, num(o.power, 4)); if (a[0] === 'sound' || a[0] === 'say') loud = Math.max(loud, num(o.loud, 0)); if (o.radio !== undefined) radio = Math.max(radio, num(o.radio, 100)); if (a[0] === 'ignite') burn = true; if (a[0] === 'time') clock = true; if (a[0] === 'wound' || a[0] === 'pin') wound = true; });
  for (const i of list(mod.items)) { const c = i?.changes?.rf; if (typeof c === 'string' && /^\+/.test(c)) rf = Math.max(rf, +c.slice(1) || 0); }
  if (boom) out.push(`Goes off. Be ${Math.ceil(Math.pow(320 * Math.pow(boom, .667) / 40, 1 / 1.1))} metres away, behind something.`); if (burn) out.push('Fire goes where it likes. Look at the wind and at what is lying around.'); if (radio || rf) out.push(radio ? `Talks on the radio, ${Math.round(radio)} metres. WARDEN can take a line on that.` : 'Gives off radio the whole time. WARDEN can take a line on that.');
  if (loud >= 12) out.push(`When it goes, it is heard ${Math.round(loud)} metres away.`); if (list(mod.items).some(i => list(i?.tags).includes('trap')) || wound) out.push('It does not know whose side you are on.'); if (clock) out.push('The farm goes on without you while you wait.'); if (mod.cheat) out.push('This bends the rules. The tally at the end will say so.');
  for (const [id, r] of Object.entries(report)) { const w = r?.kg, i = list(mod.items).find(x => x.id === id), max = { hand: 15, two: 40, back: 45, drag: 150 }[i?.carry]; if (w && max && w > max) out.push(`${i.name}: ${kilos(w)} is more than you can carry like that.`); } return out.slice(0, 5);
}

// tested: the answer of matter.mods.trial, in words
export function measured(t) {
  if (!t) return []; const out = []; for (const x of list(t.things)) if (x.stands === false) out.push(`${x.name || x.id} fell over or came apart when it was put down${x.why ? ` (${line(x.why, 100)})` : ''}.`); for (const e of list(t.expect)) out.push(e.ok ? `Tried: ${line(e.say, 90)}${Number.isFinite(e.measure) ? `, measured ${Math.round(e.measure * 10) / 10}` : ''}.` : `Did not hold up: ${line(e.say, 90)}${e.measure !== undefined && e.measure !== null ? ` (measured ${typeof e.measure === 'number' ? Math.round(e.measure * 100) / 100 : line(e.measure, 40)})` : ''}.`);
  // a verb that said no with a reason was only out of place in the yard; an error is an error
  for (const v of list(t.verbs)) if (v.ok === false) { const name = line(v.name || String(v.id || '').replace(/_/g, ' '), 40), broke = v.error || list(t.errors).some(e => e.path === `verbs.${v.id}`); out.push(broke ? `${name[0]?.toUpperCase()}${name.slice(1)} went wrong: ${line(v.error || v.why, 100)}.` : `Not tried in the yard: ${name}. ${line(v.why, 100)}`.trim()); }
  for (const v of list(t.rules)) if (v.ok === false) out.push(`A thing it does by itself went wrong: ${line(v.name || v.id || v.path || '', 40)}${v.error ? `, ${line(v.error, 100)}` : ''}.`); return out.slice(0, 8);
}

// The card itself. shop: what the engine can say about needs; report: from check(); trial: from trial()
export function card(mod, { report = {}, trial = null, shop = null, from = 'claude' } = {}) {
  const items = list(mod.items).filter(i => i && i.id).map(i => ({ id: i.id, name: line(i.name || i.id, 40), desc: line(i.desc || '', 140), kg: report[i.id]?.kg, parts: report[i.id]?.parts ?? list(i.parts).length, carry: i.carry, fits: i.fits?.on, verbs: list(i.verbs).map(v => line(v.name || v.id, 30)) }));
  const recipes = list(mod.recipes).filter(r => r?.gives).map(r => { const n = shop?.needs(r, mod, report) || null; return { id: r.id || r.gives, gives: r.gives, name: line(r.name || items.find(i => i.id === r.gives)?.name || r.gives, 40), time: time(r.time) || 10, noise: num(r.noise, 0), note: line(r.note || '', 120), needs: n ? n.needs : list(r.needs).map(x => ({ text: `${x.n || 1} x ${line(x.what, 40)}` })), tools: n ? n.tools : list(r.tools).map(t => ({ text: line(t, 30) })), at: r.at ? line(r.at, 40) : '', ready: n?.ready }; });
  let now = false, live = list(mod.rules).length > 0; actions(mod, (a, w) => { if (w === 'now') now = true; }); const what = []; const verbs = [...list(mod.verbs).map(v => line(v.name || v.id, 30)), ...items.flatMap(i => i.verbs)]; if (verbs.length) what.push(`Lets you: ${[...new Set(verbs)].slice(0, 5).join(', ').toLowerCase()}.`);
  return { id: mod.id, title: line(mod.name || items[0]?.name || 'Something new', 48), summary: line(mod.summary || '', 220), items, recipes, what, risks: risks(mod, report), tested: measured(trial), passed: trial ? trial.ok !== false : null, now, live, learn: recipes.length > 0 || items.length > 0, cheat: !!mod.cheat, from };
}
