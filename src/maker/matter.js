// The one place that talks to the matter engine (ctx.matter). Everything else in the maker goes through here, so a missing or renamed call is mended here once.
import { line } from './text.js';
import { time } from './describe.js';
const round = v => v >= 10 ? Math.round(v) : Math.round(v * 10) / 10, article = s => /^(a|an|the|some)\s|s$/i.test(s) ? s : `${/^[aeiou]/i.test(s) ? 'an' : 'a'} ${s}`;
const many = s => /( of .+)$/.test(s) ? s.replace(/^(.+?)( of .+)$/, (_, a, b) => many(a) + b) : /s$/.test(s) ? s : /(x|ch|sh)$/.test(s) ? s + 'es' : /[^aeiou]y$/.test(s) ? s.slice(0, -1) + 'ies' : s + 's';
const plain = t => t.replace(/\b(need) (\d+) (?!kg\b)([a-z][a-z -]*)/i, (all, v, n, s) => +n > 1 && !/s$/.test(s.split(' of ')[0]) ? `${v} ${n} ${many(s)}` : all);
const some = (s, n, tag) => { s = s.replace(/^(a|an)\s+/i, '').toLowerCase(); return n > 1 ? tag && !/ of |s$/.test(s) ? `${n} pieces of ${s}` : `${n} ${many(s)}` : tag && !/ of /.test(s) ? s : article(s); };
const list = a => Array.isArray(a) ? a : [];
export function createBridge(ctx) {
  const B = {}, M = () => ctx.matter, D = () => ctx.matter?.data;
  Object.defineProperty(B, 'language', { get: () => typeof M()?.mods?.check === 'function' });            // can new things be written at all?
  Object.defineProperty(B, 'ready', { get: () => !!D() });
  B.docs = topic => { try { return String(M()?.docs?.(topic) || ''); } catch { return ''; } };
  B.blueprint = id => { try { return D()?.blueprint(id) || null; } catch { return null; } };
  B.blueprints = () => [...(D()?.blueprints?.values() || [])]; B.recipes = () => [...(D()?.recipes?.values() || [])]; B.verbs = () => [...(D()?.verbs?.values() || [])];
  B.fits = (q, bp) => { const M_ = M(); if (!q || !bp) return false; try { if (M_?.things && M_.lang?.fitsBlueprint) return !!M_.lang.fitsBlueprint(q, bp); } catch { return false; } const tags = new Set([bp.id, ...(bp.tags || []), ...(bp.kin || [])]); return String(q).split('|').some(alt => alt.trim().split(/\s+/).every(w => { const no = w[0] === '!', t = w.replace(/^!?#?/, ''); return /^[\w]+$/.test(t) ? tags.has(t) !== no : no; })); };
  // -> { ok, errors:[{path, problem, hint}], warnings:[text], lost:[those of them that say: this word fits nothing here], report }
  const told = w => line(typeof w === 'string' ? w : `${w.path ? w.path + ': ' : ''}${w.problem || ''}${w.hint ? '. ' + w.hint : ''}`, 260);
  B.check = mod => { const f = M()?.mods?.check; if (!f) return { ok: false, errors: [{ path: '', problem: 'the workshop is not open yet', hint: '' }], warnings: [], report: {} }; try { const r = f(mod) || {}; return { ok: !!r.ok, errors: list(r.errors).map(e => ({ path: line(e.path, 80), problem: line(e.problem || e, 200), hint: line(e.hint, 200) })), warnings: list(r.warnings).map(told), lost: list(r.warnings).filter(w => /fits nothing|nothing here is all/.test(w.problem || '')).map(told), report: r.report || {} }; } catch (e) { return { ok: false, errors: [{ path: '', problem: 'the checker stumbled over it: ' + line(e.message, 120), hint: 'write it more plainly' }], warnings: [], report: {} }; } };
  // Put up for a few seconds in a small copy of the world. Never throws; null = there is no test yard.
  B.trial = async (mod, seconds = 6) => { const f = M()?.mods?.trial; if (!f) return null; try { const t = await f(mod, seconds); for (const x of t?.faults || []) if (!B.faults.includes(x)) B.faults.push(line(x, 160)); return t; } catch (e) { B.faults.push(line(e?.message || e, 160)); console.warn('yard:', e); return { ok: true, broke: true, things: [], expect: [], units: [] }; } };
  B.faults = [];                                                      // slips of the engine: for us, never for Claude and never for the player
  // Two things cannot have one name. If a new thing took the id of something that exists, it gets an id of its own here instead of a round trip to Claude; what is meant to be read by people stays as it is.
  const PROSE = new Set(['name', 'desc', 'summary', 'say', 'why', 'note', 'text', 'label', 'title']); B.apart = mod => {
    const d = D(); if (!d?.raw || !mod?.id) return mod; const free = (get, id) => { const r = get(id); return !r || r.from === undefined || r.from === mod.id || r.from === mod.replace; }, swap = new Map(), used = new Set([...list(mod.items), ...list(mod.recipes)].map(x => x?.id));
    const own = (L, get) => { for (const x of L) if (typeof x?.id === 'string' && /^\w+$/.test(x.id) && !free(get, x.id)) { let n = x.id, i = 2; do n = `${x.id}_${i++}`; while ((used.has(n) || !free(get, n)) && i < 40); used.add(n); swap.set(x.id, n); } }; own(list(mod.items), d.raw); if (d.recipe) own(list(mod.recipes), d.recipe); if (!swap.size) return mod;
    const re = new RegExp(`(?<![\\w#])(${[...swap.keys()].join('|')})(?!\\w)`, 'g'), walk = (v, key, up) => { if (typeof v === 'string') return PROSE.has(key) || key === 'like' && up?.id === v ? v : v.replace(re, m => swap.get(m)); if (Array.isArray(v)) return v.map((x, i) => i && typeof x === 'string' && (v[0] === 'tell' || v[0] === 'note' || v[0] === 'say' && i > 1) && x[0] !== '=' ? x : walk(x, key, v)); if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, k, v)])); return v; };
    for (const k of ['items', 'recipes', 'verbs', 'rules', 'do', 'expect', 'vars']) if (mod[k] !== undefined) mod[k] = walk(mod[k], k, null); return mod;
  };
  B.install = (mod, o) => { const f = M()?.mods?.install; if (!f) return { ok: false, why: 'the workshop is not open yet' }; try { const r = f(mod, o); return r && r.ok === false ? { ok: false, why: line(r.errors?.[0]?.problem || r.why || 'it does not go in', 160) } : { ok: true, r }; } catch (e) { return { ok: false, why: line(e.message, 160) }; } };
  B.takeOut = id => { try { return M()?.mods?.takeOut?.(id) || null; } catch (e) { B.faults.push(line(e.message, 160)); return null; } }; B.whole = mod => { try { return M()?.mods?.whole?.(mod) || mod; } catch { return mod; } };
  B.remove = (id, o) => { try { M()?.mods?.remove?.(id, o); return true; } catch { return false; } };
  B.undo = id => { try { return !!M()?.mods?.undo?.(id); } catch (e) { console.warn('undo', e); return false; } }; B.installed = () => { try { return list(M()?.mods?.list?.()).map(m => m.id || m); } catch { return []; } };
  B.errors = () => list(M()?.errors).slice(-4).map(e => line(`${e.item || e.mod || ''} ${e.message || e}`, 140));

  // What a recipe takes and whether it is here: { needs:[{text, have, need, ok}], tools:[{text, ok}], ready, short }
  B.needs = (r, mod = null, report = {}) => {
    const C = M()?.craft; if (C?.needs) try { const n = C.needs(mod ? { ...r, mod } : r); if (n) return { ready: !!(n.ready ?? n.ok), short: plain(line(n.why || n.short || '', 140)), needs: list(n.needs).map((x, i) => ({ text: x.kg ? `${line(x.text, 60).replace(/, kg$/, '')}, ${round(x.need)} kg` : some(line(x.text, 60), x.need ?? 1, /^#/.test(list(r.needs)[i]?.what || '')), have: x.kg ? round(x.have) : x.have, need: x.need, kg: !!x.kg, ok: !!x.ok })), tools: list(n.tools).map(t => ({ text: some(line(t.text || t.name || t.what || t, 40), 1), ok: !!t.ok })) }; } catch { /* its own reckoning below */ }
    const mats = report[r.gives]?.needs || B.blueprint(r.gives)?.report?.needs || {}, words = q => String(q).replace(/[#!]/g, ' ').replace(/\bkind:|\bmat:/g, '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim(), name = q => B.blueprint(String(q).replace('#', ''))?.name || words(q);
    const needs = [...Object.entries(mats).filter(([, kg]) => kg > .2).map(([m, kg]) => ({ text: `${(M()?.materials?.[m]?.name || m).toLowerCase()}, ${kg < 10 ? Math.round(kg * 10) / 10 : Math.round(kg)} kg` })), ...list(r.needs).map(x => ({ text: `${x.n || 1} ${name(x.what).toLowerCase()}` }))]; return { needs, tools: list(r.tools).map(t => ({ text: name(t).toLowerCase() })), ready: undefined, short: '' };
  };
  // Begin: a ghost of the thing follows your eye until you put it down; then the hands do the work. free: at once, for nothing.
  B.build = (r, { free = false } = {}) => {
    const m = M(), C = m?.craft; try { if (C?.start || C?.place) { const ok = (C.start || C.place).call(C, r.id || r, { free, instant: free }); return ok === false || ok?.ok === false ? { ok: false, why: plain(line(ok?.why || C.why || '', 140)) } : { ok: true }; } } catch (e) { return { ok: false, why: line(e.message, 140) }; }
    if (free || !C) { const bp = B.blueprint(r.gives); if (!bp || !m?.spawn) return { ok: false, why: 'the workshop is not open yet' }; if (!free) { ctx.events?.emit('maker:build', { recipe: r }); if (ctx.maker?.onBuild) return ctx.maker.onBuild(r) || { ok: true }; return { ok: false, why: 'your hands cannot do that yet' }; } const t = B.spawn(bp.id); return t ? { ok: true, thing: t } : { ok: false, why: 'there is no room for it' }; } return { ok: false, why: '' };
  };
  B.spawn = (id, d = 2.2) => { const c = ctx.camera, m = M(); if (!c || !m?.spawn) return null; const e = c.matrixWorld.elements, l = Math.hypot(e[8], e[10]) || 1, x = c.position.x - e[8] / l * d, z = c.position.z - e[10] / l * d; try { return m.spawn(id, { x, z, up: .02, yaw: Math.atan2(e[8], e[10]), by: 'player' }); } catch { return null; } };
  // Let the clock run. o: {hours} or {until:'expression', max:hours}, wake:'expression', why. Resolves what ended it.
  B.skip = o => { const m = M(); if (m?.skip) { try { const a = {}; if (o.to !== undefined) a.to = o.to; if (o.until) a.until = compile(m, o.until); if (o.hours || o.max) a.max = { clock: Math.max(1, (o.hours || o.max) * 3600) }; if (o.wake) a.wake = compile(m, o.wake); if (o.why) a.why = line(o.why, 80); const r = m.skip(a, m.rules?.env?.(null) || {}); return r ? { ok: true, r } : { ok: false, why: 'not now' }; } catch (e) { return { ok: false, why: line(e.message, 120) }; } } if (ctx.clock?.skip) { const h = o.hours ?? (o.to !== undefined ? ((o.to - (ctx.clock.hour ?? 0)) % 24 + 24) % 24 : o.max ?? 1); try { const r = ctx.clock.skip(h, { why: o.why }); return { ok: r !== false, r, why: r === false ? line(ctx.clock.refused || 'not now', 160) : undefined }; } catch (e) { return { ok: false, why: line(e.message, 120) }; } } return { ok: false, why: 'time cannot be let run yet' }; };
  const compile = (m, s) => m.lang?.expr ? (f => ({ until: () => !!f(m.rules?.env?.(null) || {}) }))(m.lang.expr(s)) : s;
  B.time = time; return B;
}
