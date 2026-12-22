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

// ---- the answer of matter.mods.trial, in words: for the card (measured), for Claude (missed), for the player when it stays half a thing (honest)
const fell = e => e.state ? e.state === 'failed' : !e.ok;            // a promise that was measured and not kept
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s, and = (l, w = 'and') => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} ${w} ${l.at(-1)}`, num1 = v => typeof v === 'number' ? Math.abs(v) < 10 ? Math.round(v * 100) / 100 : Math.round(v) : line(v, 40), whole = t => list(t.things).filter(x => x.stands === false && t.stands === false && x.why);
// A unit of the trial the way a person would name it. A rule has no name of its own.
const called = u => u.kind === 'verb' || u.kind === 'button' ? `"${line(u.name, 40)}"` : u.kind === 'fit' ? `putting ${line(u.text.replace(/^fitting /, ''), 40).toLowerCase()} on` : u.kind === 'do' ? 'what is to happen at once' : 'what it is to do by itself', group = (t, state) => [...new Set(list(t.units).filter(u => u.state === state || state === 'nothing' && u.state === 'fault').map(called))];
export function measured(t) {
  if (!t) return []; if (t.broke) return ['Not tried: the test yard was closed. Be careful with it the first time.']; const out = t.rushed ? ['There was no time to try all of it.'] : [];
  for (const x of whole(t)) out.push(`Did not stay up: ${x.name || x.id} ${line(x.why, 60).replace(/^it /, '')}.`); for (const e of list(t.expect)) { const v = e.measure !== undefined && e.measure !== null ? num1(e.measure) : null; out.push(fell(e) ? `Did not hold up: ${line(e.say, 90)}${v !== null ? ` (measured ${v})` : ''}.` : e.ok ? `Tried: ${line(e.say, 90)}${v !== null && typeof e.measure === 'number' ? `, measured ${v}` : ''}.` : `Not tried: whether it ${line(e.say, 90)}.`); }
  const works = group(t, 'works'), none = group(t, 'nothing'), rest = group(t, 'untried'); if (works.length) out.push(`Tried, and it does something: ${and(works.slice(0, 5))}.`); if (none.length) out.push(`Did nothing in the yard: ${and(none.slice(0, 4))}.`); if (rest.length) out.push(`Not tried, the yard could not: ${and(rest.slice(0, 4))}.`); const kg = Math.max(0, ...list(t.things).map(x => x.holds_kg || 0)); if (kg) out.push(`Tried: it carries ${kg} kg.`); return out.slice(0, 8);
}
// What did not happen, one plain sentence each, with the numbers. A slip of the engine is named without its text: it was not measured and it is nobody's fault out there.
export function missed(t) {
  if (!t || t.broke || t.ok !== false) return []; const out = list(t.errors).map(e => `${e.path ? e.path + ': ' : ''}${line(e.problem, 200)}`);
  for (const x of whole(t)) out.push(`items.${x.id} does not stay up: ${line(x.why, 80)}${x.kg ? ` (${x.kg} kg)` : ''}.`);
  for (const e of list(t.expect)) if (fell(e)) out.push(`It was to ${/^(it|the|a|an) /i.test(e.say) ? 'be true that ' : ''}"${line(e.say, 90)}", and it did not.${e.measure !== undefined && e.measure !== null ? ` The measure was ${e.before === undefined || e.before === null ? 'nothing' : num1(e.before)} before the deed and ${num1(e.measure)} after it.` : ''}${e.why ? ` ${cap(line(e.why, 160))}.` : ''}`);
  for (const n of list(t.nothing)) out.push(n.fault ? `${n.path}: the game could not carry out ${n.text} the way it is written. That is no fault of the thing; reach the same end with other words.` : `${n.path}: ${n.text} did nothing. ${cap(line(n.why, 220))}.`);
  if (!out.length && !t.proven) { for (const e of list(t.expect)) if (!e.ok) out.push(`"${line(e.say, 90)}" proves nothing: ${e.state === 'echo' ? 'the check reads back what it wrote itself' : 'it was true before anything was done'}. Do the deed in "do" and measure what it changes.`); for (const u of list(t.untried).slice(0, 4)) out.push(`${u.path}: ${u.text} was never seen to do anything. ${cap(line(u.why, 160))}.`); if (!out.length) out.push('Nothing of it was seen to do anything. Give it a verb, a rule that something sets off, or an "expect" that does the deed and measures it.'); }
  return out.slice(0, 14);
}
// Two repairs have failed. -> {some: does any of it work, say: what to tell the player}
export function honest(t, tries = 3) {
  const works = group(t, 'works'), kept = list(t?.expect).filter(e => e.ok).map(e => line(e.say, 80)), stands = list(t?.things).filter(x => x.stands !== false).length > 0, none = group(t, 'nothing'), down = whole(t || {}), not = [...list(t?.expect).filter(e => fell(e)).map(e => `it was to be so: ${line(e.say, 80)}${typeof e.measure === 'number' ? `, and it came to ${num1(e.measure)}` : ', and it was not'}`), ...none.map(n => `${n} does nothing`), ...down.map(x => `${x.name || x.id} ${line(x.why, 60).replace(/^it /, '')}`)];
  const some = works.length + kept.length > 0 || stands && !down.length && !none.length, yes = [...kept, ...works], n = { 1: 'once', 2: 'twice', 3: 'three times' }[tries] || `${tries} times`;
  return { some, works: yes, not, say: some ? `I built it ${n}, and only part of it holds. ${yes.length ? `This works: ${and(yes.slice(0, 4))}.` : 'It stands there, and that is all it does.'} ${not.length ? `This does not: ${and(not.slice(0, 3), 'and')}.` : ''} Take it as it is, or ask for less.` : `I built it ${n} and it does nothing I would hand you.${not.length ? ` ${cap(not[0])}.` : ''} Ask for something smaller, or say it another way.` };
}

// The card itself. shop: what the engine can say about needs; report: from check(); trial: from trial()
export function card(mod, { report = {}, trial = null, shop = null, from = 'claude', part = false } = {}) {
  const items = list(mod.items).filter(i => i && i.id).map(i => ({ id: i.id, name: line(i.name || i.id, 40), desc: line(i.desc || '', 140), kg: report[i.id]?.kg, parts: report[i.id]?.parts ?? list(i.parts).length, carry: i.carry, fits: i.fits?.on, verbs: list(i.verbs).map(v => line(v.name || v.id, 30)) }));
  const recipes = list(mod.recipes).filter(r => r?.gives).map(r => { const n = shop?.needs(r, mod, report) || null; return { id: r.id || r.gives, gives: r.gives, name: line(r.name || items.find(i => i.id === r.gives)?.name || r.gives, 40), time: time(r.time) || 10, noise: num(r.noise, 0), note: line(r.note || '', 120), needs: n ? n.needs : list(r.needs).map(x => ({ text: `${x.n || 1} x ${line(x.what, 40)}` })), tools: n ? n.tools : list(r.tools).map(t => ({ text: line(t, 30) })), at: r.at ? line(r.at, 40) : '', ready: n?.ready }; });
  let now = false, live = list(mod.rules).length > 0; actions(mod, (a, w) => { if (w === 'now') now = true; }); const what = []; const verbs = [...list(mod.verbs).map(v => line(v.name || v.id, 30)), ...items.flatMap(i => i.verbs)]; if (verbs.length) what.push(`Lets you: ${[...new Set(verbs)].slice(0, 5).join(', ').toLowerCase()}.`);
  return { id: mod.id, title: line(mod.name || items[0]?.name || 'Something new', 48), summary: part ? '' : line(mod.summary || '', 220), items, recipes, what, risks: risks(mod, report), tested: measured(trial), passed: trial && !trial.broke && trial.ok !== null ? trial.ok !== false : null, now, live, learn: recipes.length > 0 || items.length > 0, cheat: !!mod.cheat, from };
}
