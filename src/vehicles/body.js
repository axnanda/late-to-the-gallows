// The shell of a vehicle as physics sees it: a ring of nodes round the waist that crumple one by one, and points underneath and on the roof that scrape and carry it when it lies on its side.
import { toWorld, velAt, force, invMass } from './dyn.js';
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, hyp = Math.hypot, abs = Math.abs, sign = Math.sign, min = Math.min, max = Math.max, G = 9.81, v3 = () => ({ x: 0, y: 0, z: 0 });

export function createShell(K) {
  const B = K.box, R = K.ring, nodes = [], pts = [], add = (x, z, nx, nz, zone, soft, lim) => { const l = hyp(nx, nz); nodes.push({ x, z, x0: x, z0: z, nx: nx / l, nz: nz / l, c: 0, zone, soft, lim }); };
  const z0 = B.z0, z1 = B.z1, n = R.nose, t = R.tail, s = R.side, len = z1 - z0, fr = min(.95, len * .22), rr = min(.8, len * .18), sd = .42 * s;
  for (const k of [-1, -.5, 0, .5, 1]) add(k * n, z0 + (abs(k) === 1 ? .04 : 0), -k * .25, 1, 'front', 1, fr);
  for (const k of [.09, .30, .50, .70, .91]) add(s, z0 + len * k, -1, k < .15 ? .5 : k > .85 ? -.5 : 0, 'right', .62, sd);
  for (const k of [1, .5, 0, -.5, -1]) add(k * t, z1 - (abs(k) === 1 ? .04 : 0), -k * .25, -1, 'rear', .8, rr);
  for (const k of [.91, .70, .50, .30, .09]) add(-s, z0 + len * k, 1, k < .15 ? .5 : k > .85 ? -.5 : 0, 'left', .62, sd);
  const p = (x, y, z, mu = .5, zone = 'floor', y1 = 60) => pts.push({ x, y, z, mu, zone, c: 0, lim: .5, fy: y1 }), W = s * .96, c = B.clear, zf = K.axleZ[0], zr = K.axleZ[1] ?? zf;
  if (K.trailer) { for (const x of [-W, W]) for (const z of [z0, z1]) { p(x, .42, z); p(x, B.top, z); } p(K.jack.x, .03, K.jack.z, .7); }
  else {
    for (const x of [-n * .95, n * .95]) p(x, c + .16, z0 + .04, .5, 'front'); for (const x of [-t * .95, t * .95]) p(x, c + .20, z1 - .04, .5, 'rear');
    if (!K.open) { for (const x of [-W, W]) { p(x, c + .06, zf + .75); p(x, c + .06, 0); p(x, c + .06, zr - .7); p(x, B.belt, zf); p(x, B.belt, 0); p(x, B.belt, B.bed ? z1 - .1 : zr); } p(0, c - .02, zr, .45); p(0, c + .03, zf + .15); p(-.3, c + .04, -.2); p(.3, c + .04, .5);
      const rf = B.hood + .62, rb = B.bed ? B.bed - .1 : z1 - .16; for (const x of [-s * .80, s * .80]) { p(x, B.top - .03, rf, .4, 'roof', 34); p(x, B.top - .03, rb, .4, 'roof', 34); p(x, B.belt - .08, z0 + .15, .4, 'roof', 40); } p(0, B.top, (rf + rb) / 2, .4, 'roof', 26); if (B.bed) for (const x of [-W, W]) p(x, B.belt + .05, z1 - .08, .4, 'roof', 30);
    } else if (K.type === 'tractor') { p(0, c, 0, .5); p(0, B.top - .02, -1.3, .4, 'roof'); p(0, 1.62, .1, .4, 'roof'); for (const x of [-.95, .95]) { p(x, 1.42, zr, .6, x < 0 ? 'left' : 'right'); p(x, .70, zr + .6, .6, x < 0 ? 'left' : 'right'); p(x, .7, zr - .6, .6, x < 0 ? 'left' : 'right'); } } else { p(0, c, 0, .45); p(0, c + .04, zr - .1, .45); for (const x of [-.44, .44]) { p(x, 1.06, -.36, .5, 'roof'); p(x * 1.2, .62, zf, .6, x < 0 ? 'left' : 'right'); p(x * 1.2, .62, zr, .6, x < 0 ? 'left' : 'right'); } p(0, 1.0, .75, .4, 'roof'); }
  }
  return { nodes, pts, y: R.y, worst: 0 };
}

const A = v3(), P = v3(), Vp = v3(), Vo = v3(), out = [];
export function touchGround(S, sh, W, h, hitFn) {
  const u = S.Y, low = u.y > .93 ? .55 : 9; let carried = 0; const ke = S.m * 125, cd = .55 * Math.sqrt(ke * S.m / 3);
  for (const q of sh.pts) {
    if (q.up) continue; if (q.y > low && u.y > .5) { if (q.y > 1.1 && u.y > .72) continue; } toWorld(S, q.x * (1 - q.c * .4), q.zone === 'roof' ? q.y - q.c : q.y, q.z, P); const g = W.over(S, P.x, P.z, 0), pen = g - P.y; if (pen <= 0) { q.on = 0; continue; }
    const e = .25, sx = (W.ground(P.x + e, P.z) - W.ground(P.x - e, P.z)) / (2 * e), sz = (W.ground(P.x, P.z + e) - W.ground(P.x, P.z - e)) / (2 * e), l = 1 / Math.sqrt(1 + sx * sx + sz * sz), nx = -sx * l, ny = l, nz = -sz * l; velAt(S, P.x, P.y, P.z, Vp); const vn = Vp.x * nx + Vp.y * ny + Vp.z * nz;
    let F = clamp(ke * pen * l - cd * vn, 0, S.m * G * 9); const fy = q.fy * S.m * .55 + q.c * S.m * 110; if (F > fy && vn < 0) { q.c = min(q.lim, q.c + (F - fy) / ke * .6); F = fy; }
    const me = 1 / invMass(S, P.x, P.y, P.z, nx, ny, nz); F = min(F, me * (max(0, -vn) * 1.1 + min(pen, .2) * 14) / h); if (F <= 0) continue; carried += F; const tx = Vp.x - nx * vn, ty = Vp.y - ny * vn, tz = Vp.z - nz * vn, vt = hyp(tx, ty, tz), ft = min(q.mu * F, me * vt * .5 / h) / (vt || 1);
    force(S, nx * F - tx * ft, ny * F - ty * ft, nz * F - tz * ft, P.x, P.y, P.z); hitFn(S, { x: P.x, y: P.y, z: P.z, nx, ny, nz, F, vn, vt, kind: 'ground', zone: q.zone, first: !q.on, px: q.x, py: q.y, pz: q.z, plastic: 0 }, h); q.on = 1;
  }
  S.belly = carried;
}
// Nearest point of the (crushed) ring to a circle in the vehicle's own plane. Returns {pen, nx, nz (push on the vehicle), i, t, x, z} or null.
const near = {}; const rx = q => q.x, X_ = sh => sh.nodes;
export function ringCircle(sh, cx, cz, r) {
  const N = X_(sh), n = N.length; let inside = false, best = 1e9, bi = 0, bt = 0, bx = 0, bz = 0; for (let i = 0, j = n - 1; i < n; j = i++) { const a = N[j], b = N[i]; if ((a.z > cz) !== (b.z > cz) && cx < (b.x - a.x) * (cz - a.z) / (b.z - a.z) + a.x) inside = !inside; const ex = b.x - a.x, ez = b.z - a.z, t = clamp(((cx - a.x) * ex + (cz - a.z) * ez) / (ex * ex + ez * ez || 1)), x = a.x + ex * t, z = a.z + ez * t, d = hyp(cx - x, cz - z); if (d < best) { best = d; bi = j; bt = t; bx = x; bz = z; } }
  const pen = inside ? r + best : r - best; if (pen <= 0) return null; const a = N[bi], b = N[(bi + 1) % n]; let nx = a.nx * (1 - bt) + b.nx * bt, nz = a.nz * (1 - bt) + b.nz * bt; if (!inside && best > .02) { const kx = (bx - cx) / best, kz = (bz - cz) / best; nx = nx * .35 + kx * .65; nz = nz * .35 + kz * .65; } const l = hyp(nx, nz) || 1; near.pen = pen; near.nx = nx / l; near.nz = nz / l; near.i = bi; near.t = bt; near.x = bx; near.z = bz; return near;
}
// Press on the shell at a ring position: springs back a little, then crumples. other: null for something that will not move, or {S, sh, i, t} for a second vehicle.
export function press(S, sh, c, wx, wy, wz, nx, ny, nz, h, o, hitFn) {
  const N = sh.nodes, a = N[c.i], b = N[(c.i + 1) % N.length], M = S.m, ke = 4.4e4 * Math.sqrt(M), k0 = a.c * (1 - c.t) + b.c * c.t, soft = a.soft * (1 - c.t) + b.soft * c.t, lim = a.lim * (1 - c.t) + b.lim * c.t; velAt(S, wx, wy, wz, Vp); if (o?.S) { velAt(o.S, wx, wy, wz, Vo); Vp.x -= Vo.x; Vp.y -= Vo.y; Vp.z -= Vo.z; } else if (o?.v) { Vp.x -= o.v.x; Vp.y -= o.v.y; Vp.z -= o.v.z; }
  const vn = Vp.x * nx + Vp.y * ny + Vp.z * nz; let F = ke * c.pen + (vn < 0 ? -vn * .30 * Math.sqrt(ke * M) : 0), fy = (M * 24 + M * 300 * k0) * soft, plastic = 0; if (vn > 0) F *= .06; if (k0 >= lim) fy *= 6;                             // bent metal hardly springs back
  const od = o?.sh ? o.sh.nodes[o.i] : null, fo = od ? (o.S.m * 24 + o.S.m * 300 * od.c) * od.soft : 1e12, weak = min(fy, fo); if (o?.limit && F > o.limit && weak > o.limit) { F = o.limit; o.broke = true; }
  if (F > weak && vn < 0) { const over = min((F - weak) / ke, -vn * h); if (fy <= fo) { plastic = over; a.c = min(a.lim * 1.1, a.c + over * (1 - c.t * .75)); b.c = min(b.lim * 1.1, b.c + over * (.25 + c.t * .75)); for (const [q, w] of [[N[(c.i + N.length - 1) % N.length], (1 - c.t) * .35], [N[(c.i + 2) % N.length], c.t * .35]]) q.c = min(q.lim, q.c + over * w); for (const q of N) { q.x = q.x0 + q.nx * q.c; q.z = q.z0 + q.nz * q.c; } sh.dirty = true; } else { od.c = min(od.lim * 1.1, od.c + over); od.x = od.x0 + od.nx * od.c; od.z = od.z0 + od.nz * od.c; o.sh.dirty = true; } F = weak; }
  let im = invMass(S, wx, wy, wz, nx, ny, nz); if (o?.S) im += invMass(o.S, wx, wy, wz, nx, ny, nz); else if (o?.im) im += o.im; F = min(F, (max(0, -vn) * 1.12 + c.pen * 9) / (im * h)); if (F <= 0) return 0;
  const tx = Vp.x - nx * vn, ty = Vp.y - ny * vn, tz = Vp.z - nz * vn, vt = hyp(tx, ty, tz), ft = min((o?.mu ?? .42) * F, vt * .5 / (im * h)) / (vt || 1), fx = nx * F - tx * ft, fy_ = ny * F - ty * ft, fz = nz * F - tz * ft; force(S, fx, fy_, fz, wx, wy, wz); if (o?.S) force(o.S, -fx, -fy_, -fz, wx, wy, wz); if (o) { o.F = F; o.fx = -fx; o.fy = -fy_; o.fz = -fz; }
  const rec = { x: wx, y: wy, z: wz, nx, ny, nz, F, vn, vt, kind: o?.kind || 'wood', zone: a.zone, first: false, px: a.x0 * (1 - c.t) + b.x0 * c.t, py: sh.y, pz: a.z0 * (1 - c.t) + b.z0 * c.t, r: o?.r || .4, plastic, node: c.i, other: o?.S || null, id: o?.id }; hitFn(S, rec, h); if (o?.S) hitFn(o.S, { ...rec, nx: -nx, ny: -ny, nz: -nz, other: S, zone: od?.zone || 'left', px: od ? od.x0 : 0, pz: od ? od.z0 : 0, plastic: fy > fo ? plastic || .001 : 0 }, h); return F;
}
// Trunks, posts, walls (round or boxes) near the vehicle.
export function touchSolids(S, sh, W, h, hitFn) {
  const D = S.solidList; if (!D?.length) return; const { X, Y, Z } = S, K = S.K; if (Y.y < .3) return;
  for (const s of D) {
    if (s.dead) continue; toLocalXZ(S, s.x, s.z, A); if (abs(A.x) > 3 + s.r || abs(A.z) > 5 + s.r) continue; const lift = S.p.y - S.com.y * Y.y; if (s.top < lift + K.box.clear + .12 || s.g > lift + K.box.top) continue;
    if (s.soft) { const c = ringCircle(sh, A.x, A.z, s.r); if (c) { const sp = hyp(S.v.x, S.v.z), f = min(sp * 700, 5200) * min(1, S.m / 1500); if (sp > .1) { force(S, -S.v.x / sp * f, 0, -S.v.z / sp * f, S.p.x, S.p.y, S.p.z); S.brush = max(S.brush || 0, clamp(sp / 8)); S.brushAt = s; } } continue; }
    if (s.hx !== undefined) { boxSolid(S, sh, s, h, hitFn); continue; }
    const c = ringCircle(sh, A.x, A.z, s.r); if (!c) continue; toWorld(S, c.x, sh.y, c.z, P); const nx = X.x * c.nx + Z.x * c.nz, nz = X.z * c.nx + Z.z * c.nz, l = hyp(nx, nz) || 1; const o = s.o ||= { kind: s.kind, r: s.r, id: s.id, mu: s.kind === 'rock' ? .5 : .42 }; o.limit = s.kind === 'wood' && s.r < .16 ? 7.5e7 * s.r ** 3 + 2500 : 0; o.broke = false;
    press(S, sh, c, P.x, P.y, P.z, nx / l, 0, nz / l, h, o, hitFn); if (o.broke) { s.dead = true; W.gone.add(s.id); W.fell?.(S, s, o.F); }
  }
}
export const toLocalXZ = (S, x, z, o) => { const a = x - S.p.x, d = z - S.p.z, b = 0; o.x = S.X.x * a + S.X.y * b + S.X.z * d + S.com.x; o.z = S.Z.x * a + S.Z.y * b + S.Z.z * d + S.com.z; return o; };
function boxSolid(S, sh, s, h, hitFn) { // a wall or a crate: ring nodes inside it are pushed out through the nearest face; its corners press like posts
  const cy = Math.cos(s.yaw || 0), sy = Math.sin(s.yaw || 0), N = sh.nodes; let any = false; for (let i = 0; i < N.length; i++) { const q = N[i]; toWorld(S, q.x, sh.y, q.z, P); const dx = P.x - s.x, dz = P.z - s.z, lx = dx * cy - dz * sy, lz = dx * sy + dz * cy, ax = s.hx - abs(lx), az = s.hz - abs(lz); if (ax <= 0 || az <= 0) continue; any = true; let nx, nz, pen; if (ax < az) { pen = ax; nx = (sign(lx) || 1) * cy; nz = -(sign(lx) || 1) * sy; } else { pen = az; nx = (sign(lz) || 1) * sy; nz = (sign(lz) || 1) * cy; }
    near.pen = min(pen, .6); near.i = i; near.t = 0; press(S, sh, near, P.x, P.y, P.z, nx, 0, nz, h, s.o ||= { kind: s.kind, r: 2, flat: true, id: s.id }, hitFn); }
  for (const u of [-1, 1]) for (const w of [-1, 1]) { const x = s.x + u * s.hx * cy + w * s.hz * sy, z = s.z - u * s.hx * sy + w * s.hz * cy; toLocalXZ(S, x, z, A); const c = ringCircle(sh, A.x, A.z, .02); if (!c) continue; toWorld(S, c.x, sh.y, c.z, P); const nx = S.X.x * c.nx + S.Z.x * c.nz, nz = S.X.z * c.nx + S.Z.z * c.nz, l = hyp(nx, nz) || 1; press(S, sh, c, P.x, P.y, P.z, nx / l, 0, nz / l, h, s.o ||= { kind: s.kind, r: .1, id: s.id }, hitFn); }
}
// Two vehicles: every ring node of one inside the ring of the other.
export function touchPair(S, sh, O, oh, h, hitFn) {
  const dx = O.p.x - S.p.x, dz = O.p.z - S.p.z; if (dx * dx + dz * dz > 42 || abs(O.p.y - S.p.y) > 1.9) return false; let any = false; const go = (A1, a1, B1, b1) => { for (let i = 0; i < b1.nodes.length; i++) { const q = b1.nodes[i]; toWorld(B1, q.x, b1.y, q.z, P); toLocalXZ(A1, P.x, P.z, A); const c = ringCircle(a1, A.x, A.z, .015); if (!c) continue; any = true; const nx = A1.X.x * c.nx + A1.Z.x * c.nz, nz = A1.X.z * c.nx + A1.Z.z * c.nz, l = hyp(nx, nz) || 1; press(A1, a1, c, P.x, P.y, P.z, nx / l, 0, nz / l, h, { S: B1, sh: b1, i, t: 0, kind: 'metal', r: .5, mu: .3 }, hitFn); } }; go(S, sh, O, oh); go(O, oh, S, sh); return any;
}
