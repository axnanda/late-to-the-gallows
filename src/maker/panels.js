// Panels a creation puts up itself: ["ui", {id, where:'hud'|'phone', title, rows:[..]}]. The engine keeps them (matter.panels) and works the numbers out; here they are read four times a second and handed to whoever shows them.
import { line } from './text.js';
export function createPanels(ctx, mk) {
  const P = { list: [], sig: '' }; let t = 0; const kind = r => r.button !== undefined ? 'button' : r.slider !== undefined ? 'slider' : r.bar !== undefined ? 'bar' : r.map !== undefined ? 'map' : 'text', n = v => Number.isFinite(+v) ? Math.round(+v * 1000) / 1000 : 0;
  P.read = () => {
    const M = ctx.matter?.panels, L = []; if (M?.size) for (const [id, p] of M) { if (L.length >= 6) break; let rows = []; try { rows = p.view().slice(0, 14).map((r, i) => ({ i: r.i ?? i, kind: kind(r), text: line(r.button ?? r.text ?? r.label ?? '', 160), value: n(r.bar ?? r.slider), min: n(r.min), max: r.max === undefined ? 1 : n(r.max), points: Array.isArray(r.map) ? r.map.slice(0, 40).map(q => ({ name: line(q.name, 40), x: Math.round(q.x), z: Math.round(q.z) })) : null })); } catch (e) { rows = [{ i: 0, kind: 'text', text: line('It does not answer: ' + e.message, 120) }]; } L.push({ id, where: p.where === 'hud' ? 'hud' : 'phone', title: line(p.title || p.mod?.name || '', 48), mod: p.mod?.id || p.mod || null, rows }); }
    const s = JSON.stringify(L); if (s === P.sig) return false; P.sig = s; P.list = L; return true;
  };
  P.press = (id, i, v) => { try { ctx.matter?.panels?.get(id)?.press(i, v); ctx.audio?.play?.('ui_ok', { gain: .4 }); t = 0; } catch (e) { mk.matter.faults.push(line(e.message, 120)); } };
  P.close = id => { ctx.matter?.panels?.delete(id); t = 0; };
  P.update = dt => { if ((t -= dt) > 0) return; t = .25; if (P.read()) mk.changed('panel'); }; return P;
}
