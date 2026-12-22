// createMaker(ctx): you ask for something, it becomes true. The flow of one wish:
//   what you already know (instant) -> Claude, with the language and the present moment -> the checker, at most two mending rounds -> the test yard -> a card you accept or drop.
// The screens (phone, notebook) only show `mk.thread` and press the functions below. No Claude, no storage, no engine: each of them may be missing and the rest still works.
import { envelope, peek, line, size, pack, unpack } from './text.js';
import { createLink, createEar, explain } from './link.js';
import { compose, repair, retry, garbled } from './prompt.js';
import { createStore } from './store.js';
import { createBridge } from './matter.js';
import { createSituation, clockText, SUN, sunAt, heading } from './situation.js';
import { find, combine, waiting, article } from './search.js';
import { card, measured, actions, secs } from './describe.js';
import { createPanels } from './panels.js';
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k), uid = () => Math.random().toString(36).slice(2, 8), wait = ms => new Promise(r => setTimeout(r, ms));
const MENDS = 2;                                                       // answers sent back to Claude for one wish, at most

export function createMaker(ctx, opt = {}) {
  const store = createStore({ storage: opt.storage }), link = createLink({ claude: opt.claude ?? globalThis.claude }), ear = createEar({ claude: opt.claude ?? globalThis.claude }), B = createBridge(ctx), ears = new Set();
  const mk = { store, link, ear, matter: B, thread: [], busy: false, errors: [], device: null, clockText, heading, SUN, sun: sunAt, now: null, version: 0 }; const S = mk.situation = createSituation(ctx, mk), done = [];
  const change = why => { mk.version++; for (const f of ears) try { f(why); } catch (e) { console.warn('maker screen:', e); } }; mk.on = f => { ears.add(f); return () => ears.delete(f); }; mk.changed = change;
  Object.defineProperty(mk, 'sandbox', { get: () => !!(store.data.set.sandbox || ctx.settings?.sandbox), set: v => { store.data.set.sandbox = !!v; store.save(); change('set'); } });
  Object.defineProperty(mk, 'active', { get: () => !!mk.device?.up });
  mk.open = app => mk.device?.open?.(app) ?? false; mk.close = () => mk.device?.close?.();
  link.ready.then(() => change('link'));

  // ------------------------------------------------------------ what you know
  mk.known = () => B.recipes(); mk.title = r => line(r.name || B.blueprint(r.gives)?.name || String(r.gives || r.id).replace(/_/g, ' '), 48);
  let index = null, indexed = ''; function entries() {
    const v = `${ctx.matter?.data?.version ?? 0}|${store.data.items.length}|${mk.version}`; if (index && indexed === v) return index; indexed = v; const L = [], mine = new Set(store.data.items.flatMap(i => (i.mod.recipes || []).map(r => r.gives)));
    for (const r of B.recipes()) { const bp = B.blueprint(r.gives); L.push({ id: r.id || r.gives, type: 'recipe', recipe: r, bp, title: mk.title(r), say: `${r.note || ''} ${bp?.desc || ''}`, tags: bp?.tags, mine: mine.has(r.gives) }); }
    for (const i of store.data.items) if (!(i.mod.recipes || []).length || !i.on) L.push({ id: i.id, type: 'mod', item: i, title: i.name || i.mod.name, say: i.mod.summary }); for (const v2 of B.verbs()) L.push({ id: v2.id, type: 'verb', verb: v2, title: v2.name, say: v2.say || '' }); for (const h of opt.help || []) L.push({ type: 'help', ...h }); return index = L;
  }
  mk.search = (text, n = 8) => find(text, entries(), n);
  mk.ideas = text => { try { const near = S.near(14).map(n => n.e.bp).filter(Boolean); return combine(text, { items: B.blueprints().filter(b => b.name && !b.hidden), verbs: B.verbs(), fit: B.fits, near }); } catch (e) { console.warn('maker ideas:', e.message); return []; } };

  // ------------------------------------------------------------ one wish
  const forget = () => { while (mk.thread.length > 40) mk.thread.shift(); };
  function entry(you, o = {}) { const e = { id: uid(), you, state: 'looking', say: '', kind: '', at: S.hour(), step: '', options: [], use: [], list: [], ideas: [], ...o }; mk.thread.push(e); forget(); return mk.now = e; }
  const put = (e, o) => { Object.assign(e, o); change('entry'); return e; };
  const keepTalk = e => { if (!e.you || !e.say || e.state === 'failed') return; store.data.chat.push({ you: line(e.you, 400), say: line(e.say, 400), kind: e.kind, made: e.mod?.id }); store.data.chat.splice(0, Math.max(0, store.data.chat.length - 24)); store.save(); };

  // ask(text, {photo: Blob, claude: true = do not look for it among what is known}) -> the finished entry, or null when busy or empty
  mk.ask = async (text, o = {}) => {
    text = line(text, 900); if (!text || mk.busy) return null; mk.busy = true; const e = entry(text, { photo: o.photo || null }); change('ask');
    try {
      if (!o.photo && !o.claude) {
        if (/^\s*(undo|take (it|that) back|put it back)\s*\.?$/i.test(text)) { const u = mk.undo(); return end(e, { state: 'done', kind: 'answer', say: u ? `${u} is gone again.` : 'There is nothing to take back.' }); }
        const w = waiting(text), plan = w && mk.plan(w); if (plan) return end(e, { state: 'done', kind: 'wait', wait: plan, say: plan.say });
        const f = mk.search(text); if (f.sure) return end(e, { state: 'done', kind: 'known', list: f.list.filter(x => x.score > f.best.score * .8 && x.cover > .9).slice(0, 3), say: known(f.best) }); e.list = f.list.filter(x => x.score > .55).slice(0, 4);
      }
      if (o.quiet && link.can) return offline(e, 'radio');                          // the handset with its radio off asks nobody
      return link.can && (B.language || opt.answerOnly !== false) ? await think(e, o) : offline(e, link.why || 'missing');
    } catch (err) { console.error('maker:', err); mk.errors.push(line(err?.message || err, 120)); return end(e, { state: 'failed', say: 'Something in the works broke. Ask again.', how: 'again' }); } finally { mk.busy = false; change('done'); }
  };
  const end = (e, o) => { put(e, { step: '', ...o }); keepTalk(e); return e; };
  const known = b => b.type === 'recipe' ? (n => `You know this one already. ${n?.ready === true ? 'You have what it takes.' : n?.ready === false && n.short ? n.short : b.recipe.note || 'Pick a spot.'}`)(B.needs(b.recipe)) : b.type === 'mod' ? `You have that already${b.item.on ? '.' : ', put away.'}` : b.type === 'verb' ? `You can do that with your hands: ${b.title.toLowerCase()}. Stand at it and hold E.` : b.answer || b.say || 'That is there already.';
  function offline(e, code) {
    const x = explain(code), ideas = mk.ideas(e.you), list = e.list.length ? e.list : mk.search(e.you).list.filter(q => q.score > .4).slice(0, 4), more = list.length ? 'This is the nearest I have.' : ideas.length ? 'These two would go together.' : 'I know nothing like it. Try plainer words, or look through Make.';
    return end(e, { state: list.length || ideas.length ? 'done' : 'failed', kind: 'offline', say: `${x.say || ''} ${more}`.trim(), list, ideas, how: x.how });
  }

  const lastMade = () => { const e = [...mk.thread].reverse().find(q => q.mod); const m = e?.mod || store.data.items.at(-1)?.mod; if (!m) return ''; let s = JSON.stringify(m); if (s.length > 14000) s = s.slice(0, 14000) + ' ... (cut)'; const t = e?.trial ? measured(e.trial) : []; return `${s}\n${e && !e.accepted ? 'The player has not taken it yet.' : 'The player has it.'}${t.length ? '\nMeasured in the test yard: ' + t.join(' ') : ''}`; };
  const tools = e => { let n = 0; const T = (name, description, properties, f) => ({ name, description, inputSchema: { type: 'object', properties, additionalProperties: false }, execute: async a => { if (++n > 5) throw new Error('That is enough looking. Answer now.'); put(e, { step: 'looking around' }); return f(a || {}); } }); return [
    T('nearby', 'Lists the things, people and vehicles the player knows of within r metres (up to 60), with ids, distances, weights and tags. Only needed when what you were told is not enough.', { r: { type: 'number' } }, a => S.near(Math.min(60, +a.r || 20), 60).slice(0, 50).map(x => ({ id: x.id, name: x.name, kind: x.kind, metres: Math.round(x.d * 10) / 10, kg: Math.round((x.e.mass || 0) * 10) / 10, tags: x.e.tags ? [...x.e.tags].slice(0, 6) : [] }))),
    T('inspect', 'The full description of one item by id, as data in the language: its parts, sockets, state, verbs and rules. Use it before changing something that exists.', { id: { type: 'string' } }, a => { const b = B.blueprint(line(a.id, 60)); if (!b) return `There is no item "${line(a.id, 60)}". Known: ${B.blueprints().map(x => x.id).slice(0, 120).join(' ')}`; const s = JSON.stringify(b.raw || b, (k, v) => k === 'report' || k === 'raw' || k === 'from' && typeof v === 'string' && v.length < 12 && !/^[\[{]/.test(v) ? undefined : v); return s.length > 24000 ? s.slice(0, 24000) + ' ... (cut)' : s; }),
    T('check', 'Runs a mod through the workshop checker without building it and returns the errors, if any. Worth it for anything with more than ten parts or any rule.', { mod: { type: 'object' } }, a => { const c = B.check(a.mod || {}); return { ok: c.ok, errors: c.errors.slice(0, 16), warnings: c.warnings.slice(0, 8), report: size(c.report) < 6000 ? c.report : undefined }; }) ]; };

  async function think(e, o) {
    const t = link.begin(); if (!t) return end(e, { state: 'failed', say: 'One thing at a time.', how: 'again' }); e.ticket = t; put(e, { state: 'thinking', step: '', progress: { say: '', parts: 0, names: [] }, since: Date.now() });
    try {
      const turns = compose({ docs: B.language ? B.docs() : '', situation: S.text(), chat: store.data.chat, text: e.you, last: lastMade(), bytes: link.limits?.maxPromptBytes || 256 * 1024 }); let env = null, trial = null, report = {}, mends = 0, tested = false, r, best = null;
      for (;;) {
        const first = mends === 0; if (!first) put(e, { state: 'checking', step: tested ? 'changing what did not hold' : 'mending the drawing', round: mends });
        r = await link.send(t, turns, { tools: tools(e), tier: mends === MENDS ? 'complex' : 'default', images: first && o.photo ? [o.photo] : null, onText: s => { const p = peek(s); if (first || p.parts !== e.progress?.parts) put(e, { progress: p, step: '' }); } });
        let ask = ''; try { env = envelope(r.text); } catch (err) { env = null; ask = garbled(r.truncated || err.cut ? 'it stops in the middle' : err.message); }
        if (env?.mod) {
          put(e, { state: 'checking', step: 'going over the drawing', say: env.say, progress: { ...peek(r.text), say: env.say } }); await wait(opt.quick ? 0 : 250); fresh(env.mod); const c = B.check(env.mod); report = c.report;
          if (!c.ok) { ask = repair(c.errors, mends + 1); e.problems = c.errors.slice(0, 8); mk.errors.push(`${env.mod.name || 'a creation'}: ${c.errors[0]?.path || ''} ${c.errors[0]?.problem || ''}`); }
          else { e.problems = []; put(e, { state: 'trying', step: 'putting it up in the yard', mod: env.mod, report }); trial = await B.trial(env.mod); if (t.ctl.signal.aborted) throw { code: 'cancelled', ...explain('cancelled') }; const good = !trial || trial.ok !== false; if (good || !best) best = { env, trial, report, good }; if (!good && !tested && mends < MENDS && t.left > 0) { tested = true; ask = retry([...(trial.errors || []).map(x => `${x.path ? x.path + ': ' : ''}${x.problem}`), ...measured(trial)]); } }
        }
        if (!ask) break; if (mends >= MENDS || t.left <= 0) { env = null; break; } mends++; turns.push({ role: 'assistant', content: r.text || '(nothing)' }, { role: 'user', content: ask });
      }
      if (best && (!env || env.mod && !best.good)) env = best.env; if (best && env === best.env) ({ trial, report } = best);
      if (!env) { mk.errors.splice(0, Math.max(0, mk.errors.length - 6)); const again = offline(e, 'none'); return end(again, { state: 'failed', kind: 'failed', mod: null, say: `I drew it ${mends + 1} times and it will not hold together. Ask for something smaller, or say it another way.`, how: 'again' }); }
      return finish(e, env, { trial, report });
    } catch (x) {
      if (x?.code === 'cancelled') return end(e, { state: 'stopped', say: '', mod: null, progress: null, how: 'again' }); if (!x?.code) throw x; if (x.code === 'refused') e.progress = null; if (x.how === 'off' || x.code === 'rate_limited') return offline(e, x.code); mk.errors.push(line(`${x.code} ${x.message || ''}`, 100)); return end(e, { state: 'failed', kind: 'failed', mod: null, progress: null, say: x.say, how: x.how, code: x.code });
    } finally { t.done(); e.ticket = null; }
  }
  // An id must not belong to somebody else's mod already; the same id again means a new version of it.
  function fresh(mod) { if (typeof mod.id === 'string') mod.id = mod.id.toLowerCase().replace(/[^a-z0-9_]+/g, '_').slice(0, 40) || 'made_' + uid(); if (typeof mod.name === 'string') mod.name = line(mod.name, 60); B.apart(mod); }
  function finish(e, env, { trial = null, report = {}, from = 'claude' } = {}) {
    const use = [...(env.use || [])].map(id => entries().find(x => x.id === id || x.recipe?.gives === id || x.bp?.id === id)).filter(Boolean).slice(0, 3); const o = { state: 'done', kind: env.kind, say: env.say, options: env.options || [], remove: (env.remove || []).filter(id => store.find(id)), list: use, mod: env.mod || null, trial, report };
    if (env.mod) { o.card = card(env.mod, { report, trial, shop: B, from }); const old = store.find(env.mod.id); o.replaces = old ? old.name : o.remove.length ? store.find(o.remove[0])?.name : ''; } return end(e, o);
  }
  mk.stop = () => { const e = mk.now; if (e?.ticket) { e.ticket.stop(); put(e, { step: 'stopping' }); } };

  // ------------------------------------------------------------ taking it, and taking it back
  mk.accept = e => {
    if (!e?.mod || e.accepted) return { ok: false }; const m = e.mod, old = store.find(m.id), gone = (e.remove || []).map(id => store.find(id)).filter(x => x && x.id !== m.id); if (old) B.remove(old.id); const r = B.install(m); if (!r.ok) { if (old) B.install(quiet(old.mod)); put(e, { note: `It does not go in: ${r.why}` }); return r; }
    for (const g of gone) { B.remove(g.id); store.forget(g.id); } const it = store.keep({ id: m.id, name: line(m.name, 60), mod: m, on: true, from: e.card?.from || 'claude', asked: line(e.you, 160) }); done.push({ id: m.id, old, gone, name: it.name, e }); while (done.length > 12) done.shift(); put(e, { accepted: true, note: '' }); index = null; ctx.events?.emit('maker:learn', { id: m.id, name: it.name, mod: m }); const first = (m.recipes || [])[0]; return { ok: true, item: it, recipe: first || null };
  };
  // What is installed again when the game starts: everything but the things it does right away.
  const quiet = m => { const { do: _, ...rest } = m; return rest; };
  mk.undo = () => { const d = done.pop(); if (!d) return ''; B.remove(d.id, { things: true }); store.forget(d.id); for (const o of [d.old, ...d.gone]) if (o) { B.install(quiet(o.mod)); store.keep(o); } if (d.e) d.e.accepted = false; index = null; change('undo'); return d.name; }; mk.canUndo = () => done.at(-1)?.name || '';
  mk.rename = (id, name) => { const i = store.find(id); name = line(name, 60); if (!i || !name) return false; i.name = i.mod.name = name; const its = i.mod.items || [], rec = i.mod.recipes || []; if (rec.length === 1) { rec[0].name = name; const r = B.recipes().find(r => (r.id || r.gives) === (rec[0].id || rec[0].gives)); if (r) r.name = name; } if (its.length === 1) { its[0].name = name; const b = B.blueprint(its[0].id); if (b) b.name = name; } store.save(); index = null; change('rename'); return true; };
  mk.forget = id => { const i = store.forget(id); if (!i) return false; B.remove(id); index = null; change('forget'); return true; };
  mk.toggle = (id, on) => { const i = store.find(id); if (!i) return false; on ??= !i.on; if (on) { const r = B.install(quiet(i.mod)); if (!r.ok) { i.why = r.why; change('toggle'); return false; } i.why = ''; } else B.remove(id); i.on = on; store.save(); index = null; change('toggle'); return true; };
  mk.share = async id => { const i = store.find(id) || (mk.now?.mod?.id === id ? { mod: mk.now.mod } : null); return i ? pack({ v: 1, mod: i.mod }) : ''; };
  // A code from somebody else is looked at exactly like an answer from Claude: checked, tried, shown, and only then taken.
  mk.paste = async code => {
    if (mk.busy) return null; mk.busy = true; const e = entry('', { paste: true, state: 'checking', step: 'reading the code' }); change('ask');
    try { const v = await unpack(code), mod = v.mod && typeof v.mod === 'object' ? v.mod : v; if (size(mod) > 49152) throw new Error('That is far too big.'); fresh(mod); const c = B.check(mod); if (!c.ok) return end(e, { state: 'failed', kind: 'failed', say: `It will not go in here. ${c.errors[0]?.path ? c.errors[0].path + ': ' : ''}${c.errors[0]?.problem || ''}`, problems: c.errors.slice(0, 8) }); put(e, { state: 'trying', step: 'putting it up in the yard' }); const t = await B.trial(mod); return finish(e, { kind: 'mod', say: line(mod.summary || 'Somebody else made this.', 200), mod }, { trial: t, report: c.report, from: 'code' }); }
    catch (x) { return end(e, { state: 'failed', kind: 'failed', say: line(x.message, 160) }); } finally { mk.busy = false; change('done'); }
  };
  mk.clear = () => { mk.thread.length = 0; store.data.chat.length = 0; store.save(); change('clear'); };

  // ------------------------------------------------------------ building, waiting, writing down
  mk.needs = r => B.needs(r);
  mk.build = r => { if (typeof r === 'string') r = B.recipes().find(x => x.id === r || x.gives === r); if (!r) return { ok: false, why: 'you have forgotten how' }; const q = B.build(r, { free: mk.sandbox }); if (q.ok) { const i = store.data.items.find(i => (i.mod.recipes || []).some(x => x.gives === r.gives)); if (i) { i.used = Date.now(); store.save(); } ctx.events?.emit('maker:build', { recipe: r }); } return q; };
  const T = ctx.teleop, shifts = () => T?.SHIFT?.hours || T?.shifts || ctx.brain?.shifts || opt.shifts || null, ahead = (h, from = S.hour()) => ((h - from) % 24 + 24) % 24 || 24;
  mk.nextShift = () => { const l = shifts(); if (!l?.length) return null; return l.map(h => ({ h, in: ahead(h) })).sort((a, b) => a.in - b.in)[0].h; };
  const WAKE = 'world.alert >= 2';
  // plan(what) -> { title, say, to|until, max, hours, line:[what happens meanwhile] } ; what: {kind:'hour'|'for'|'shift'|'guards'|'rain'|'dry'|'light'|'dusk'}
  mk.plan = w => {
    const now = S.hour(); let to = null, title = '', until = null, max = null, say = ''; if (w.kind === 'dusk') w = { kind: 'hour', hour: SUN.dusk + .15, word: 'dark' }; if (w.kind === 'light') w = { kind: 'hour', hour: SUN.first, word: 'first light' };
    if (w.kind === 'hour') { let h = w.hour; if (!w.ap && !w.word && h < 12 && ahead(h) > ahead(h + 12)) h += 12; to = h % 24; title = w.word ? `Until ${w.word}` : `Until ${clockText(to)}`; } else if (w.kind === 'for') { if (!(w.hours > 0) || w.hours > 24) return null; to = (now + w.hours) % 24; title = `For ${secs(w.hours * 3600)}`; } else if (w.kind === 'shift') { const h = mk.nextShift(); if (h === null) return null; to = (h + .25) % 24; title = 'Until the shift has changed'; }
    else if (w.kind === 'guards') { if (!B.language && !ctx.clock?.skip) return null; until = '!any("kind:guard", "place:farm", 90)'; max = 12; title = 'Until the guards have left'; say = 'If they stay, you wake after twelve hours.'; } else if (w.kind === 'rain' || w.kind === 'dry') { until = w.kind === 'rain' ? 'world.rain > .25' : 'world.rain < .05'; max = 10; title = w.kind === 'rain' ? 'Until it rains' : 'Until the rain is over'; say = 'Ten hours at most.'; } else return null;
    const all = to !== null ? ahead(to) : max, most = Math.min(24, (ctx.matter?.limits?.time || 12 * 3600) / 3600), hours = Math.min(all, most), L = mk.meanwhile(hours); if (all > most + .01) { say = `It is ${clockText(now)} now. ${secs(most * 3600)} is the most you can wait in one go, that is until ${clockText(now + most)}.`; to = null; max = most; } return { kind: w.kind, title, to, until, max, hours, line: L, wake: WAKE, say: `${say || (w.kind === 'for' ? `It is ${clockText(now)} now, so until ${clockText(to)}.` : '') || `It is ${clockText(now)} now. ${title.replace(/^U/, 'u').replace(/^F/, 'f').replace(/^./, c => c.toUpperCase())} makes ${secs(hours * 3600)}.`} You wake if somebody finds you.` };
  };
  // What is known to happen in the hours ahead: sun, shifts, weather, your own fires.
  mk.meanwhile = hours => { const now = S.hour(), L = [], add = (h, text) => { const i = ahead(h, now); if (i <= hours + .01) L.push({ in: i, at: clockText(h), text }); }; add(SUN.set, 'Sunset'); add(SUN.dusk, 'Full dark'); add(SUN.first, 'First light'); add(SUN.rise, 'Sunrise'); for (const h of shifts() || []) add(h, 'Shift change at the farm'); for (const f of ctx.weather?.forecast?.(hours) || ctx.weather?.plan || []) if (f?.text && Number.isFinite(f.in)) { if (f.in <= hours) L.push({ in: f.in, at: clockText(now + f.in), text: line(f.text, 60) }); } const cold = S.weather().temp; if (hours > 3 && !(cold > 12)) L.push({ in: 3, at: '', text: 'You get cold without a fire or a roof' }); return L.sort((a, b) => a.in - b.in).slice(0, 7); };
  mk.wait = p => { mk.told = ''; const r = B.skip({ ...(p.to !== null && p.to !== undefined && !p.until ? { to: p.to } : { until: p.until, max: p.max }), wake: p.wake, why: p.title }); if (!r.ok && mk.told) r.why = mk.told; if (r.ok) { mk.close?.(); ctx.events?.emit('maker:wait', p); } return r; };
  mk.note = (text, o = {}) => { text = line(text, 400); if (!text) return null; const p = S.player(), n = { id: uid(), text, hour: S.hour(), x: Math.round(p.x), z: Math.round(p.z), ...o }; store.data.notes.push(n); if (store.data.notes.length > 200) store.data.notes.shift(); store.save(); change('note'); return n; };
  mk.unnote = id => { const i = store.data.notes.findIndex(n => n.id === id); if (i >= 0) { store.data.notes.splice(i, 1); store.save(); change('note'); } };
  mk.mark = (x, z, text = '', kind = 'note') => { const m = { id: uid(), x: Math.round(x), z: Math.round(z), text: line(text, 60), kind }; store.data.marks.push(m); store.save(); change('mark'); return m; }; mk.marks = () => store.data.marks.map(m => ({ id: m.id, x: m.x, z: m.z, text: m.text, kind: m.kind || 'note' })); mk.unmark = id => { store.data.marks = store.data.marks.filter(m => m.id !== id); store.save(); change('mark'); }; mk.path = pts => { store.data.path = pts.slice(0, 60); store.save(); change('mark'); };

  // ------------------------------------------------------------ joining the world
  mk.panels = createPanels(ctx, mk);
  function join() {
    const M = ctx.matter; if (!M || M._maker) return; M._maker = true; ctx.events?.on('matter:note', d => mk.note(d?.text, { by: 'it' })); ctx.events?.on('matter:tell', d => { mk.told = line(d?.text, 160); change('tell'); });
    const boot = () => { if (!B.language) return; for (const i of store.data.items) { if (!i.on) continue; let live = (i.mod.rules || []).length > 0; actions(i.mod, (a, w) => { if (w === 'world') live = true; }); if (live) { i.on = false; continue; } const r = B.install(quiet(i.mod)); if (!r.ok) { i.on = false; i.why = r.why; } } index = null; change('boot'); }; Promise.resolve(M.ready).then(boot, () => {});
  }
  mk.update = dt => { if (ctx.matter && !ctx.matter._maker) join(); mk.panels.update(dt); };
  mk.explain = explain; mk.own = own; mk.article = article; mk.dispose = () => { mk.stop(); store.flush(); };
  if (typeof addEventListener === 'function') addEventListener('pagehide', () => store.flush()); join(); return mk;
}
