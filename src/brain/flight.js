// How small aircraft find their way between trunks, over crowns and roofs. Pure numbers: drones.js gives the wish to a real flight model.
// f: {x,y,z, vx,vz} of the craft plus what is remembered between calls. steer() writes f.wx, f.wz (wanted speed) and f.ty (wanted height, world).
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, FAN = [0, .22, -.22, .45, -.45, .7, -.7, 1, -1, 1.35, -1.35, 1.8, -1.8, 2.4, -2.4];
export function createFlight(world) {
  const H = world.height, list = [], boxes = [];
  // What stands around: trunks with their tops, roofs and walls. Looked up a few times a second, a little ahead of the craft.
  function look(f, R) {
    list.length = boxes.length = 0; const ax = f.x + (f.vx || 0) * .7, az = f.z + (f.vz || 0) * .7; world.circles?.(ax, az, R, list); world.boxes?.(ax, az, R, boxes); const T = f.trees ||= []; T.length = 0; let top = -1e9, near = -1e9;
    for (const s of list) { if (s.soft) continue; const y1 = s.top ?? H(s.x, s.z) + 16; if (y1 < f.y - 40) continue; const h = y1 - H(s.x, s.z); T.push(s.x, s.z, s.r, y1, h > 5 ? y1 - h * .52 : -1e9); const d = Math.hypot(s.x - ax, s.z - az); if (h > 5) { if (d < R * .8) top = Math.max(top, y1); if (d < 3.4) near = Math.max(near, y1 - h * .52); } }
    let roof = -1e9; for (const b of boxes) if (Math.hypot(b.x - ax, b.z - az) < b.rad + 2.5) roof = Math.max(roof, b.y1 ?? H(b.x, b.z) + 6); f.top = top; f.roof = roof; f.crown = near;
  }
  // tx, tz: where to. agl: how high over the ground it should be. v: how fast at the most. under: stay below the branches.
  function steer(f, tx, tz, agl, v, dt, under) {
    if ((f.lookT = (f.lookT ?? 0) - dt) <= 0) { f.lookT = .14 + Math.random() * .03; look(f, 13); }
    const dx = tx - f.x, dz = tz - f.z, d = Math.hypot(dx, dz), g = H(f.x, f.z), ahead = H(f.x + (f.vx || 0) * 1.6, f.z + (f.vz || 0) * 1.6); let ty = Math.max(g, ahead) + agl; if (!under && agl > 4 && f.top > -1e8 && f.top + 2.6 > ty) ty = f.top + 2.6; if (f.roof + 2 > ty) ty = f.roof + 2; f.ty = ty;
    let s = Math.min(v, d * .9); if (d < .05) { f.wx = f.wz = 0; return f; }
    const low = under || f.y < f.top + 1; f.brush = !under && f.crown > -1e8 && f.y > f.crown && f.y < f.top ? 1 : 0; if (f.brush) s = Math.min(s, 2.6); if (!under && low && ty > f.y + 1.5) s = Math.min(s, 1.6 + Math.max(0, 6 - (ty - f.y)) * .4); if (f.y < f.roof + .5) s = Math.min(s, 1.2);      // first up, then on
    let ux = dx / d, uz = dz / d; if (low && s > .05 && f.trees?.length) {
      const T = f.trees, L = s * 1.5 + 2.2; let best = -9, bx = ux, bz = uz, bc = L; const base = Math.atan2(ux, uz);
      for (const a of FAN) { const A = base + a, cx = Math.sin(A), cz = Math.cos(A); let c = L; for (let i = 0; i < T.length; i += 5) { if (f.y > T[i + 3] + .4) continue; const ex = T[i] - f.x, ez = T[i + 1] - f.z, t = ex * cx + ez * cz, R = T[i + 2] + .55; if (t < -.2) continue; const q = ex * ex + ez * ez - t * t; if (q > R * R) continue; const h = t - Math.sqrt(R * R - q); if (h < c) c = Math.max(0, h); } const k = Math.min(c, d) / Math.min(L, d) * 1.25 - Math.abs(a) * .3 - Math.abs(Math.atan2(Math.sin(A - (f.head ?? A)), Math.cos(A - (f.head ?? A)))) * .12; if (k > best) { best = k; bx = cx; bz = cz; bc = c; } }
      ux = bx; uz = bz; f.head = Math.atan2(ux, uz); s *= clamp(bc / (s * .9 + .6), .12, 1);
      for (let i = 0; i < T.length; i += 5) { if (f.y > T[i + 3] + .4) continue; const ex = f.x - T[i], ez = f.z - T[i + 1], q = Math.hypot(ex, ez) || .01, gap = q - T[i + 2]; if (gap < .8) { ux += ex / q * (.8 - gap) * 1.6; uz += ez / q * (.8 - gap) * 1.6; } }      // never closer than an arm to a trunk
    } else f.head = undefined;
    f.wx = ux * s; f.wz = uz * s; return f;
  }
  // Did it fly into something? Returns {nx, nz, v} of the trunk it met, or null.
  const out = { nx: 0, nz: 0, v: 0, x: 0, z: 0 }; function hit(f, r = .2) { const T = f.trees; if (!T) return null; for (let i = 0; i < T.length; i += 5) { if (f.y > T[i + 3]) continue; const ex = f.x - T[i], ez = f.z - T[i + 1], R = T[i + 2] + r, q = ex * ex + ez * ez; if (q < R * R) { const d = Math.sqrt(q) || .01; out.nx = ex / d; out.nz = ez / d; out.v = -((f.vx || 0) * out.nx + (f.vz || 0) * out.nz); out.x = T[i] + out.nx * R; out.z = T[i + 1] + out.nz * R; return out; } } return null; }
  return { steer, hit, look };
}
