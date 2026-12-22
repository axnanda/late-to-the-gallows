// The doors of the farm, by hand. FARM moves them (site.door), PLAYER has the hand on the leaf (hold E and it goes as slowly as you like);
// this says which one you are looking at. Without it only the one board that carries the hinge would answer.
export function createDoors(ctx, M) {
  const P = ctx.player, X = {}, live = d => d.link && !d.link.cut && d.link.a?.body && !d.link.a.gone;
  // The leaf in front of your eyes: straight on it, or through the crack between two boards.
  X.at = () => {
    const m = ctx.matter, e = m?.eye, L = ctx.site.farm?.doors; if (!L || !m.ready || !e || m.hands?.main) return null; let any = false; for (const d of L) if (Math.abs(d.cx - e.x) < 5 && Math.abs(d.cz - e.z) < 5 && Math.abs(d.y + 1 - e.y) < 2) { any = true; break; } if (!any) return null;
    const c = Math.cos(P.pitch || 0), dx = -Math.sin(P.yaw) * c, dy = Math.sin(P.pitch || 0), dz = -Math.cos(P.yaw) * c, h = m.ray(e.x, e.y, e.z, dx, dy, dz, 2.4); let b = h?.part ? L.find(d => d.id !== 'boom' && live(d) && d.link.a.body === h.part.body) : null; if (b) return b;
    let k = .55; for (const d of L) { if (d.id === 'boom' || !live(d)) continue; const x = d.cx - e.x, y = d.y + 1.1 - e.y, z = d.cz - e.z, a = x * dx + y * dy + z * dz; if (a < .15 || a > 2.3 || h && h.t < a - .3 || Math.abs(y - dy * a) > 1) continue; const s = Math.hypot(x - dx * a, z - dz * a); if (s < k) { k = s; b = d; } } return b;
  };
  X.offer = () => {
    if (M.phase !== 'play' || P.vehicle || M.drone || M.riding || M.held) return null; const d = X.at(); if (!d) return null; const open = (d.open || 0) > .15, slide = d.type === 'slide', id = d.id.replace(/[LR]$/, '');
    if (d.proxy?.of !== d.thing) d.proxy = Object.assign(Object.create(d.thing, { links: { value: [d.link] } }), { of: d.thing });
    const name = open ? 'Close' : 'Open', ok = !d.locked || open, run = () => { ctx.site.door(slide ? id : d, open ? 0 : 1, 'you'); ctx.events.emit('matter:door', { thing: d.thing, open: !open, x: d.x, y: d.y + 1, z: d.z }); };
    return [{ id: 'm:swing', name, ok, why: ok ? '' : 'It is locked.', hold: 0, rank: 5.3, run, ...(slide ? {} : { matter: { id: 'swing', native: true, name, ok, why: ok ? '' : 'It is locked.', hold: 0, reach: 2.5, target: d.proxy, run } }) }];
  };
  return X;
}
