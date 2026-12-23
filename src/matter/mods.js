// What the player asked for, as data: checked, tried out in a small world of its own, put in, taken out again without a trace.
import { V } from './math.js';
import { createCheck } from './check.js';
import { createTrial } from './trial.js';
import { createHere } from './here.js';
import { tidy } from './tidy.js';
import { merge } from './expand.js';
import { prepare } from './things.js';
export function createMods(M, opt = {}) {
  const L = M.lang, R = M.rules, D = M.data, all = new Map(), rules = createCheck(M), here = createHere(M);
  // "like" on a thing of the very creation this one replaces: written out in full, for the old one is gone the moment this one comes in.
  const whole = mod => { if (!mod || !Array.isArray(mod.items)) return mod; const olds = new Set([mod.id, mod.replace].filter(Boolean)); mod.items = mod.items.map(i => { if (!i || typeof i !== 'object' || !i.like) return i; const r = D.raw(i.like); if (!r || !olds.has(r.from) || i.like !== i.id && mod.items.some(x => x !== i && x?.id === i.like)) return i; try { const { from, kin, ...m } = merge(i, D.raw); void from; void kin; if (i.like !== i.id) m.tags = [...new Set([...(m.tags || []), i.like])]; return m; } catch { return i; } }); return mod; };
  // The check, and what it cannot call an error: words that fit nothing in this world.
  const check = (raw, o) => { if (raw && typeof raw === 'object' && !Object.isFrozen(raw)) { whole(raw); if (o?.tidy !== false) tidy(raw, M); } const c = rules(raw, o); for (const e of c.errors) { const m = !e.hint && /^no (tag|kind|place) "#?(\w+)"/.exec(e.problem); if (m) e.hint = here.instead(m[2], m[1]); } if (c.mod && !opt.trial) try { c.warnings.push(...here.warn(c.mod)); } catch (e) { M.warn('here: ' + e.message); } return c; };
  const X = { check, whole, here, get: id => all.get(id) || null, last: null }, trial = createTrial(M, { check, get: X.get, opt });
  X.list = () => [...all.values()].map(m => ({ id: m.id, name: m.name, summary: m.raw.summary || '', cheat: !!m.cheat, at: m.at, items: (m.raw.items || []).map(i => i.id), things: [...M.things.things.values()].filter(t => t.mod === m.id).length, trial: m.trial || null }));
  X.install = (raw, o = {}) => {
    if (opt.trial && raw?.replace) D.drop(whole(raw).replace);      // the yard knows the old one only as data
    const c = check(raw, o); if (!c.ok) return { ok: false, errors: c.errors, warnings: c.warnings, report: c.report }; const mod = c.mod, again = []; for (const id of new Set([mod.id, mod.replace, o.over])) if (id && all.has(id)) { /* over: takes the place of that one, for undo: what stands there turns back, the rest of it goes */ for (const t of M.things.things.values()) if (t.mod === id && !t.debris && !t.held && !t.host && (mod.items || []).some(i => i.id === t.id) && t.parts.length === t.bp.parts.length) { const p = t.place(V(), V()); again.push({ id: t.id, x: p.x, z: p.z, y: t.anchored ? p.y : undefined, up: Math.max(0, p.y - M.height(p.x, p.z)), yaw: L.yaw(t), t }); } X.remove(id, { quiet: true, things: id === o.over }); }
    const m = { id: mod.id, name: mod.name, summary: mod.summary, cheat: !!mod.cheat, raw: mod, at: M.time.text(), vars: { isVars: true, data: { ...(mod.vars || {}) } }, wrote: [], told: new Set(), sky: null, trial: o.trial || null, before: o.snapshot === false || opt.trial ? null : point() }; all.set(m.id, m); D.add(mod, m.id); M.verbs?.forget();
    try { R.addGlobal(R.compile(mod.rules || [], { mod: m }), m); if (mod.do && o.run !== false) R.run(R.list(mod.do, { mod: m }), R.env(m), { mod: m }); } catch (e) { X.remove(m.id); return { ok: false, errors: [{ path: '', problem: e.message, hint: '' }], warnings: [], report: {} }; }
    for (const a of again) { if (!a.t.gone) M.things.remove(a.t, true); const n = M.things.spawn(a.id, a); if (n) n.mod = m.id; } if (!opt.trial) M.ctx.events?.emit?.('matter:mod', { id: m.id, name: m.name, on: true }); return { ok: true, errors: [], warnings: c.warnings, report: c.report, id: m.id };
  };
  X.remove = (id, o = {}) => {
    const m = all.get(id); if (!m) return false; all.delete(id); R.forgetMod(m); D.drop(id); M.verbs?.forget(); M.hide(s => s.mod === m);
    for (const w of (m.wrote || []).reverse()) { const k = L.memo(w.x); if (k[w.f] !== w.v || w.x.gone) continue; if (w.was === undefined) delete k[w.f]; else k[w.f] = w.was; const l = w.x.live?.[w.f]; if (l?.set && w.was !== undefined && l.get() === w.v && (w.f !== 'on' || !w.x.ref?.driver)) l.set(w.was); w.x.write?.(w.f, w.was); } for (const a of m.told) if (!a.gone && a.memo?.order) { a.memo.order = ''; a.say?.('free', {}); } if (m.sky) M.setWeather({ ...m.sky, over: 3 }, {});
    for (const t of [...M.things.things.values()]) if (t.mod === id) { if (o.things) { M.things.remove(t, true); continue; } R.detach(t); t.rules = null; t.motors = null; t.mod = null; t.dirtySave = true; t.bp = { ...t.bp, rules: null, verbs: null, fits: null, changes: null, motors: null, signs: null, mod: null }; prepare(t.bp); } if (!o.quiet && !opt.trial) M.ctx.events?.emit?.('matter:mod', { id, name: m.name, on: false }); return true;
  };
  // What a mod can change is more than the world: the body, what is in the pockets, the kit. All of it is kept (of the last four mods), all of it comes back.
  const point = () => { for (const m of [...all.values()].slice(0, -3)) m.before = null; const c = M.ctx, P = c.player, keep = f => { try { const v = f(); return v === undefined ? null : JSON.parse(JSON.stringify(v)); } catch { return null; } }; return { matter: M.save(), body: keep(() => c.body?.save?.()), pockets: keep(() => P?.work?.save?.()), kit: keep(() => c.kit?.save?.()) }; };
  const back = s => { const c = M.ctx, P = c.player; M.load(s.matter); try { if (s.body) c.body?.load?.(s.body); if (s.pockets) P?.work?.load?.(s.pockets); if (s.kit) (c.kit?.restore || c.kit?.load)?.call(c.kit, s.kit); } catch (e) { M.warn('undo: ' + e.message); } };
  // Taken out with everything of it that lies about, at somebody's wish. -> a way back: the mod again, and its things where they were. What else happened meanwhile stays.
  X.takeOut = id => { const m = all.get(id); if (!m) return null; const vars = { ...m.vars.data }, L_ = []; for (const t of M.things.things.values()) if (t.mod === id && !t.debris && !t.gone && D.raw(t.id)) { const p = t.place(V(), V()); L_.push({ id: t.id, x: p.x, z: p.z, y: t.anchored ? p.y : undefined, up: Math.max(0, p.y - M.height(p.x, p.z)), yaw: L.yaw(t), state: { ...t.state } }); } X.remove(id, { things: true }); return () => { const r = X.install(m.raw, { run: false }); if (!r.ok) return false; Object.assign(all.get(r.id).vars.data, vars); for (const { state, ...a } of L_) { const t = M.things.spawn(a.id, a); if (t) { t.mod = r.id; Object.assign(t.state, state); } } return true; }; };
  // The world as it was before that mod came in.
  X.undo = id => { const m = all.get(id), s = m?.before; if (!s) return false; X.remove(id, { things: true }); back(s); return true; };
  X.save = () => [...all.values()].map(m => ({ mod: m.raw, vars: { ...m.vars.data }, at: m.at })); X.load = l => { for (const id of [...all.keys()]) X.remove(id, { quiet: true }); for (const e of l) { const r = X.install(e.mod, { run: false, snapshot: false }); if (r.ok) { Object.assign(all.get(r.id).vars.data, e.vars); all.get(r.id).at = e.at; } } }; X.reset = () => { for (const id of [...all.keys()]) X.remove(id, { quiet: true }); };

  // What was asked for is done once in a yard of its own before it comes in: trial.js.
  // On a slow machine, or the first time in an evening, there may be no time to see all of it: then once more with more of it. It runs in slivers either way.
  X.trial = async (raw, seconds, o) => { const go = more => trial(raw, seconds, { exists: q => here.exists(q, raw), ...more, ...o }); let t = await go(); if (t?.rushed) t = await go({ most: 1200, room: 2000 }); return X.last = t; };
  return X;
}
