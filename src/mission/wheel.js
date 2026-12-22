// Everything you carry, on one ring round the middle of the view. Hold Tab, push the mouse (or the stick) towards a thing, let go. The number keys keep working.
import { nameOf, GUNS, KIT } from '../kit.js';
export function createWheel(ctx, M) {
  const { input, hud } = ctx, P = ctx.player, W = { on: false }; let x = 0, y = 0, pick = -1, list = [], n = 0, held = 0;
  const cap = s => s ? s[0].toUpperCase() + s.slice(1) : '';
  function gather() {
    const out = [], K = ctx.kit, slots = [...new Set((P.slots || []).filter(Boolean))]; slots.forEach((id, i) => out.push({ id, name: cap(nameOf(id) || GUNS[id]?.name || id), key: String(i + 1), on: P.weapon === id && !P.holding, small: ammo(id), run() { P.holding = null; if (P.arms?.equip) P.arms.equip(id); else P.equip?.(id); } }));
    if (M.items.includes('map')) out.push({ id: 'map', name: 'Map', key: input.label?.('map') || 'N', on: P.holding === 'map', run() { M.map?.show?.(); } }); if (M.items.includes('binos')) out.push({ id: 'binos', name: 'Glasses', key: input.label?.('binos') || 'B', on: P.holding === 'binos', run() { P.holding = P.holding === 'binos' ? null : 'binos'; } });
    for (const q of M.field.list()) if (!KIT[q.id]?.worn || ['visor', 'suit', 'nods', 'scanner'].includes(q.id)) out.push({ ...q, name: cap(q.name), small: [q.n !== undefined && !(q.n === 1 && !KIT[q.id]?.n) ? q.n ? String(q.n) : 'none left' : '', q.batt !== undefined && isFinite(q.batt) ? `${Math.max(0, Math.round(q.batt / 60))} min` : ''].filter(Boolean).join(', '), off: q.n === 0, run() { M.use(q.id); } });
    if (K?.now?.cold?.sheet && K.vent) out.push({ id: 'sheet', name: K.S?.open ? 'Close the sheet' : 'Open the sheet', key: '', on: !K.S?.open, small: K.S?.open ? 'airing' : '', run() { K.vent(); } }); return out;
  }
  const ammo = id => { const a = P.ammo?.[id], s = P.spare?.[id]; return id === P.weapon || a === undefined ? '' : a + (s || 0) > 0 ? '' : 'empty'; };
  W.close = () => { if (!W.on) return; W.on = false; hud.wheel?.(null); };
  // before the player moves: the mouse belongs to the ring while it is open
  W.step = dt => {
    /* XBOX: LB was used together with another button: that was the wish, not the ring */ input.riding = !!(P.vehicle || M.drone); if (input.second) { W.close(); return; }
    const down = input.is?.('wheel') && P.alive && !P.seized && !M.held && !M.drone && !M.riding; if (down && !W.on) { W.on = true; list = gather(); x = y = 0; pick = -1; held = 0; hud.wheel?.(list, -1, input.pad ? input.seconds?.() : null); ctx.audio?.play?.('ui_tick', { gain: .25 }); }
    if (!W.on) return; if (!down) { W.close(); if (pick >= 0) { const q = list[pick]; if (q.off) ctx.audio?.play?.('ui_no', { gain: .3 }); else q.run(); } return; }
    held += dt; x += input.look.x * 6; y += input.look.y * 6; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } input.look.x = input.look.y = 0; let p = pick; if (l > .28) { const a = Math.atan2(x, -y); p = Math.round(((a + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2) * list.length) % list.length; } if (input.wheel) { p = ((p < 0 ? 0 : p) + Math.sign(input.wheel) + list.length) % list.length; input.wheel = 0; const a = p / list.length * Math.PI * 2; x = Math.sin(a); y = -Math.cos(a); }
    input.fire = input.aim = false; input.use?.('fire'); input.use?.('aim'); if (p !== pick) { pick = p; hud.wheel?.(list, pick); ctx.audio?.play?.('ui_tick', { gain: .18 }); } void n;
  };
  return W;
}
