// The first picture of an evening: the valley with the farm in the middle, the van's nose just at the edge, free ground in front, the driver's door a few steps back.
// Tries places round the front of the van and takes the one with the best picture. Pure geometry, works wherever the van stands.
export function firstLook(ctx, van, to) {
  const T = ctx.terrain, F = ctx.forest, L = ctx.land || T.land, B = van.K?.box || { x: 1, z0: -2.5, z1: 2.7 }, s = Math.sin(van.yaw), c = Math.cos(van.yaw), at = (x, z) => ({ x: van.pos.x + x * c + z * s, z: van.pos.z - x * s + z * c });          // the car's own metres: x to its right, -z ahead
  const door = van.doors?.[0]?.getWorldPosition?.(van.pos.clone()) || at(-B.x - .8, -.4), corners = [at(-B.x, B.z0), at(B.x, B.z0)], solid = []; let best = null; const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  for (let ahead = 1.4; ahead <= 4.2; ahead += .35) for (let side = -4.6; side <= 4.6; side += .4) {
    const p = at(side, B.z0 - ahead), yaw = Math.atan2(-(to.x - p.x), -(to.z - p.z)), far = Math.hypot(door.x - p.x, door.z - p.z); if (far > 6.2) continue; solid.length = 0; F?.solids?.(p.x, p.z, .9, solid); if (solid.length || L?.free && !L.free(p.x, p.z, .8)) continue;
    // where the nose stands in the picture: 0 straight ahead, .82 is the edge of a wide screen
    const edge = Math.min(...corners.map(q => Math.abs(wrap(Math.atan2(-(q.x - p.x), -(q.z - p.z)) - yaw)))), y = T.height(p.x, p.z) + 1.62; let near = 40, block = 0;
    for (let k = -4; k <= 4; k++) { const a = yaw + k * .14, dx = -Math.sin(a), dz = -Math.cos(a), h = F?.ray?.(p.x, y - .1, p.z, dx, -.07, dz, 40), d = typeof h === 'number' ? h : h?.t ?? h?.d ?? h?.dist; if (d > 0 && d < 40) { near = Math.min(near, d); block += (1 - d / 40) * (1.6 - Math.abs(k) * .3); } for (let t = 6; t < 60; t += 6) if (T.height(p.x + dx * t, p.z + dz * t) > y - t * .02) { block += .5; break; } }
    if (near < 3) continue; const mark = -Math.abs(edge - .66) * 6 - Math.max(0, far - 4) * .8 - block * 1.1 - Math.abs(ahead - 2.4) * .15; if (!best || mark > best.mark) best = { x: p.x, z: p.z, yaw, pitch: -.07, mark, edge, far, near };
  }
  return best || { x: door.x, z: door.z, yaw: Math.atan2(door.x - to.x, door.z - to.z), pitch: -.07 };
}
