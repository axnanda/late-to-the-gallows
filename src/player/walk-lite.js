// The plain walker: used in tests and wherever the matter engine is missing. Same calls as M.phys.walker (src/matter/physics.js).
// world: { height(x, z), solids(x, z, r, out) -> [{x, z, r, top?, soft?}], push?(at {x, z}, r, y) -> true if moved (walls) }
export function createLiteWalker({ height, solids = () => [], push = null, r = .3 }) {
  const pos = { x: 0, y: 0, z: 0 }, list = [], at = { x: 0, z: 0 }, out = { pos, grounded: true, on: 'ground', thing: null, wall: null, slope: 0 }, W = { pos, height: 1.78, vy: 0, grounded: true, landed: 0, out, r };
  const tops = (x, z, max) => { let y = height(x, z), on = null; list.length = 0; solids(x, z, .1, list); for (const s of list) if (!s.soft && s.top !== undefined && s.top <= max && s.top > y && Math.hypot(x - s.x, z - s.z) < s.r) { y = s.top; on = s; } W.over = on; return y; };
  W.teleport = (x, y, z) => { pos.x = x; pos.y = y; pos.z = z; W.vy = 0; W.grounded = true; };
  W.fits = () => true; W.setHeight = h => { W.height = h; return true; }; W.enable = () => {}; W.free = () => {};
  W.setRadius = n => { n += .02; if (n > W.r) { list.length = 0; for (const s of solids(pos.x, pos.z, n + 1.5, list) || list) if (!s.soft && !(s.top !== undefined && s.top < pos.y + .42) && Math.hypot(pos.x - s.x, pos.z - s.z) < s.r + n) return false; } W.r = n; return true; };          // BODY
  W.stand = (x, z, max) => tops(x, z, max);
  W.move = (v, dt, o = {}) => {
    if (o.jump && W.grounded) { W.vy = o.jump; W.grounded = false; } const air = !W.grounded; if (o.fly) W.vy = v.y || 0; else if (air) W.vy = Math.max(-55, W.vy - 9.81 * (W.g ?? 1) * dt); pos.x += v.x * dt; pos.z += v.z * dt; pos.y += (air || o.fly ? W.vy : 0) * dt; out.wall = null; const up = pos.y + .42;
    list.length = 0; for (const s of solids(pos.x, pos.z, W.r + 1.5, list) || list) { if (s.soft || s.top !== undefined && s.top < up) continue; const dx = pos.x - s.x, dz = pos.z - s.z, d = Math.hypot(dx, dz), m = s.r + W.r; if (d < m && d > 1e-4) { pos.x += dx / d * (m - d); pos.z += dz / d * (m - d); out.wall = s; } }
    if (push) { at.x = pos.x; at.z = pos.z; if (push(at, W.r, pos.y)) { pos.x = at.x; pos.z = at.z; out.wall ||= at; } }
    const g = tops(pos.x, pos.z, up), was = W.vy; W.landed = 0; if (!o.fly) { if (air) { if (pos.y <= g && W.vy <= 0) { pos.y = g; W.grounded = true; W.landed = -was; W.vy = 0; } } else if (pos.y - g > .32) { W.grounded = false; W.vy = 0; } else pos.y = pos.y + (g - pos.y) * (1 - Math.exp(-22 * dt)); } else if (pos.y < g) pos.y = g; out.grounded = W.grounded; out.on = W.over ? W.over.on || (W.over.kind === 'rock' ? 'rock' : 'wood') : 'ground'; return out;
  };
  W.ledge = (dx, dz, reach = .75, max = 2.2) => { for (const f of [reach, reach * .6, reach * 1.4]) { const x = pos.x + dx * f, z = pos.z + dz * f, y = tops(x, z, pos.y + max), u = y - pos.y; if (u > .42 && u <= max) return { x, y, z, up: u }; } return null; };
  return W;
}
