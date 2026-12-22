// Everything written in the matter language: our own content and what mods add. Entries are kept in layers, so taking a mod out brings back what it covered.
import { expand } from '../matter/expand.js';
import { MATERIALS } from '../matter/materials.js';
export const material = (m, from) => ({ ...MATERIALS[m.like], id: m.id, like: MATERIALS[m.like].like || m.like, name: m.name || m.id.replace(/_/g, ' '), tags: new Set([...(MATERIALS[m.like].tags || []), ...(m.tags || []), m.id]), tint: m.color || null, from });
export function createRegistry(warn = console.warn) {
  const store = { items: new Map(), recipes: new Map(), verbs: new Map() }, cache = new Map(), bad = new Set(), mats = new Map(), mine = new Set(); let all = null, tags = null; const top = (k, id) => { const s = store[k].get(id); return s ? s[s.length - 1] : null; };
  const D = {
    version: 0, rules: [], vars: {}, raw: id => top('items', id), recipe: id => top('recipes', id), verb: id => top('verbs', id), get recipes() { return new Map([...store.recipes.keys()].map(k => [k, top('recipes', k)])); }, get verbs() { return new Map([...store.verbs.keys()].map(k => [k, top('verbs', k)])); }, get ids() { return [...store.items.keys()]; },
    // An item ready to be made: short forms written out, weights and joints worked out. Kept until something is added or taken out.
    blueprint(id) { if (cache.has(id)) return cache.get(id); const r = top('items', id); if (!r || bad.has(r)) return null; let b = null; try { b = expand(r, D.raw); b.mod = r.from === 'game' ? null : r.from; } catch (e) { bad.add(r); warn(`${id}: ${e.message}`); return null; } cache.set(id, b); return b; },
    get blueprints() { if (!all) all = new Map(D.ids.map(i => [i, D.blueprint(i)]).filter(e => e[1])); return all; }, material: id => Object.prototype.hasOwnProperty.call(MATERIALS, id) ? MATERIALS[id] : null,
    get tags() { if (!tags) { tags = new Set(); for (const id of D.ids) { const r = top('items', id); r.tags?.forEach(t => tags.add(t)); r.parts?.forEach(p => p.tags?.forEach?.(t => tags.add(t))); } for (const m of mats.values()) m.tags?.forEach(t => tags.add(t)); } return tags; },
    add(pack, from = 'game') { for (const m of pack.materials || []) { mats.set(m.id, m); if (!D.material(m.id)) { MATERIALS[m.id] = material(m, from); mine.add(m.id); } } for (const [k, L] of [['items', pack.items || pack.blueprints], ['recipes', pack.recipes], ['verbs', pack.verbs]]) for (const e of L || []) { const r = { ...e, from }; if (!store[k].has(e.id)) store[k].set(e.id, []); const s = store[k].get(e.id), i = s.findIndex(x => x.from === from); if (i >= 0) s[i] = r; else s.push(r); } for (const r of pack.rules || []) D.rules.push({ ...r, from }); if (from === 'game') Object.assign(D.vars, pack.vars); return D.fresh(); },
    drop(from) { for (const k in store) for (const [id, s] of store[k]) { const l = s.filter(x => x.from !== from); if (l.length) store[k].set(id, l); else store[k].delete(id); } D.rules = D.rules.filter(r => r.from !== from); for (const id of [...mine]) if (MATERIALS[id]?.from === from) { delete MATERIALS[id]; mine.delete(id); mats.delete(id); } return D.fresh(); },
    // A copy for the trial yard: the same entries, changed on its own.
    clone() { const C = createRegistry(warn); C.copy(store, D.rules, mats); Object.assign(C.vars, D.vars); return C; }, copy(st, rules, ms) { for (const k in st) for (const [id, l] of st[k]) store[k].set(id, l.slice()); D.rules = rules.slice(); for (const [id, m] of ms) mats.set(id, m); }, release() { },
    fresh() { cache.clear(); all = tags = null; D.version++; return D; },
  }; return D;
}
