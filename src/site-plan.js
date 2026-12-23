// The layout of WARDEN's outpost: where every building, fence and crate stands, and the solid shapes behind them.
// Pure data and geometry (no three.js), so the AI, the tests and the visible site all agree.
// Plan frame: a = metres along the road toward the north-east, b = metres to the north-west of the road.
import { HOUSES, SPOT, ITEMS, LINES, GUYS, place } from './farm/layout.js';
import { yardList } from './farm/yardlist.js';
const A = [.72, -.694], B = [-.694, -.72];
export const ab = (a, b) => [a * A[0] + b * B[0], a * A[1] + b * B[1]];
const FRONT = Math.atan2(-.694, -.72);                   // yaw that turns a building's front (-Z) to face the road from the north-west side
const BACK = FRONT + Math.PI;                             // same for the south-east side

// patrol rounds in the plan's frame: [a, b, seconds he waits, which way he looks]. Their feet wear paths into the yard (farm/use.js).
export const ROUTES = [
  { id: 'yard', pair: false, pts: [[-8, 6, 3], [-16, 14], [-16, 34, 4, Math.PI], [-6.5, 45.6, 3], [8, 45.4], [12, 20], [10, 7, 4]] },
  { id: 'road', pair: true, pts: [[40, 5, 5], [24, 4], [2, 3], [-22, 6, 6], [-44, 11, 5], [-22, -4], [4, -5], [28, -4]] },
  { id: 'south', pair: false, pts: [[-4, -13, 3], [-10, -31, 5, 0], [-28, -38, 4], [-34, -22], [-22, -13], [2, -12]] },
  { id: 'house', pair: false, pts: [[21, -12, 3], [20.9, -21.5, 4] /* RIDERS: behind the trailer, not 12 m from its door */, [12, -29.5, 4], [1, -29.5, 3], [-7.6, -27.6, 2], [-.4, -29], [9.8, -28.6], [20.6, -21], [8, -12]] },
  { id: 'wire', pair: false, pts: [[-28, 12.8, 4], [-18, 17], [-17.5, 39], [-32, 43, 4], [-50, 40, 3], [-50, 20]] },
];

// The buildings come from src/farm/layout.js, the same table the carpenter builds from: walls with their openings, floors, stairs, rooms.
export function sitePlan(site, heightAt) {
  const cx = site.x ?? site[0], cz = site.z ?? site[1];
  const at = (a, b) => { const p = ab(a, b); return [cx + p[0], cz + p[1]]; };
  const plan = { x: cx, z: cz, buildings: [], boxes: [], props: [], walls: [], fences: [], rails: [], lamps: [], cables: [], cover: [], keepClear: [], routes: [], posts: [], cameras: [], parking: [], floors: [], objectives: {}, sniper: [], approaches: [], mud: [], doors: [], windows: [], openings: [], stairs: [], rooms: [], hides: [], climb: [] };

  // Solid box: centre, yaw, half sizes, bottom and top in world height.
  const box = (x, z, yaw, hx, hz, y0, y1, kind, extra) => { const b = { x, z, c: Math.cos(yaw), s: Math.sin(yaw), yaw, hx, hz, y0, y1, kind, rad: Math.hypot(hx, hz), ...extra }; plan.boxes.push(b); return b; };
  // Local (x,z) of something with a yaw to world.
  const loc = (o, x, z) => { const c = Math.cos(o.yaw), s = Math.sin(o.yaw); return [o.x + x * c + z * s, o.z - x * s + z * c]; };
  plan.local = loc;

  // ---- buildings: every wall cut into pieces round its doors and windows. Doors are boxes of their own (box.door = name), open to feet.
  function building(h) {
    const w = place(h), o = { ...h, x: w.x, z: w.z, y: w.y, yaw: w.yaw }; delete o.walls; let lo = 1e9; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = loc(o, i * h.w / 2, j * h.l / 2); lo = Math.min(lo, heightAt(p[0], p[1])); } o.drop = o.y - lo; plan.buildings.push(o); const c = Math.cos(w.yaw), s = Math.sin(w.yaw), tall = h.ridge - .1;
    const wall = (x0, z0, x1, z1, y0, y1, holes, id, t, kind = 'wood') => {
      const L = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / L, uz = (z1 - z0) / L, turn = w.yaw + Math.atan2(-uz, ux), piece = (u0, u1, a, b, e) => { if (u1 - u0 < .06 || b - a < .06) return; const n = e?.door ? 1 : Math.max(1, Math.round((u1 - u0) / 2.2)); for (let k = 0; k < n; k++) { const m0 = u0 + (u1 - u0) * k / n, m1 = u0 + (u1 - u0) * (k + 1) / n, m = (m0 + m1) / 2, p = loc(o, x0 + ux * m, z0 + uz * m); box(p[0], p[1], turn, (m1 - m0) / 2, t, o.y + a, o.y + b, kind, { of: h.id, farm: true, wall: id, ...e }); } };
      const H = (holes || []).slice().sort((a, b) => a.u0 - b.u0), cuts = [...new Set([0, L, ...H.flatMap(q => [q.u0, q.u1])])].sort((a, b) => a - b); for (let i = 0; i + 1 < cuts.length; i++) { const u0 = cuts[i], u1 = cuts[i + 1], m = (u0 + u1) / 2, col = H.filter(q => m > q.u0 && m < q.u1).sort((a, b) => a.y0 - b.y0); let y = y0; for (const q of col) { piece(u0, u1, y, q.y0); y = q.y1; } piece(u0, u1, y, y1); }
      for (const q of H) { const e = { u: (q.u0 + q.u1) / 2 }, p = loc(o, x0 + ux * e.u, z0 + uz * e.u), n = [uz * c - ux * s, -uz * s - ux * c]; if (q.kind === 'door' || q.kind === 'slide') { piece(q.u0, q.u1, q.y0, q.y1, { door: q.id, dead: true }); plan.doors.push({ id: q.id, of: h.id, kind: q.kind, x: p[0], z: p[1], y: o.y + q.y0, w: q.u1 - q.u0, h: q.y1 - q.y0, yaw: turn, inward: !!q.inward, nx: -n[0], nz: -n[1] }); } else if (q.kind === 'window') plan.windows.push({ of: h.id, x: p[0], z: p[1], y: o.y + q.y0, y1: o.y + q.y1, w: q.u1 - q.u0, yaw: turn, nx: -n[0], nz: -n[1] }); else plan.openings.push({ of: h.id, x: p[0], z: p[1], y: o.y + q.y0, w: q.u1 - q.u0, yaw: turn }); }
    };
    for (const q of h.walls) { if (h.skip?.includes(q.id)) continue; wall(q.p[0][0], q.p[0][1], q.p[1][0], q.p[1][1], q.y0 - .4, q.y1, q.holes, q.id, .08); if (q.gable) { const L = Math.hypot(q.p[1][0] - q.p[0][0], q.p[1][1] - q.p[0][1]); for (const [f, t] of [[.32, .5], [.14, .95]]) { const ux = (q.p[1][0] - q.p[0][0]) / L, uz = (q.p[1][1] - q.p[0][1]) / L, p = loc(o, (q.p[0][0] + q.p[1][0]) / 2, (q.p[0][1] + q.p[1][1]) / 2), y = q.y1 + (q.gable - q.y1) * (f === .32 ? 0 : .5); box(p[0], p[1], w.yaw + Math.atan2(-uz, ux), L * f, .08, o.y + y, o.y + y + (q.gable - q.y1) * .5, 'wood', { of: h.id, farm: true, wall: q.id, high: true }); } } }
    for (const [x0, z0, x1, z1, y0, y1, holes] of h.inner || []) wall(x0, z0, x1, z1, y0, y1, holes, 'inner', .06);
    for (const [x, z] of h.posts || []) { const p = loc(o, x, z); box(p[0], p[1], w.yaw, .12, .12, o.y, o.y + (h.loft || h.eave) - .1, 'wood', { of: h.id, farm: true, post: true }); }
    for (const f of h.floors) plan.floors.push({ of: h.id, id: h.id, x: w.x, z: w.z, c, s, y: o.y + f.y, x0: f.x0 ?? -h.w / 2, x1: f.x1 ?? h.w / 2, z0: f.z0 ?? -h.l / 2, z1: f.z1 ?? h.l / 2, holes: f.holes || [], upper: h.floors.indexOf(f) > 0 });
    if (h.porch) plan.floors.push({ of: h.id, id: 'porch', x: w.x, z: w.z, c, s, y: o.y + h.porch.y, x0: h.porch.x0, x1: h.porch.x1, z0: h.porch.z, z1: -h.l / 2, holes: [] });
    for (const t of h.stairs || []) { if (t.kind === 'ramp') continue; const p = loc(o, t.a[0], t.a[2]), q = loc(o, t.b[0], t.b[2]); if (t.kind === 'ladder') plan.climb.push({ kind: 'ladder', of: h.id, x: p[0], z: p[1], y0: o.y + t.a[1], y1: o.y + t.b[1], yaw: w.yaw + (t.yaw || 0) * Math.PI / 180, w: t.w }); else plan.stairs.push({ kind: t.kind, of: h.id, a: { x: p[0], y: o.y + t.a[1], z: p[1] }, b: { x: q[0], y: o.y + t.b[1], z: q[1] }, w: t.w }); }
    for (const m of h.rooms || []) { const p = loc(o, m.x, m.z); plan.rooms.push({ id: m.id, of: h.id, x: p[0], z: p[1], c, s, hx: m.hx, hz: m.hz, y0: o.y + m.y0, y1: o.y + m.y1, doors: m.doors || [], yaw: w.yaw }); }
    for (const q of h.hides || []) { const p = loc(o, q.x, q.z); plan.hides.push({ kind: q.kind, of: h.id, x: p[0], y: o.y + q.y, z: p[1], r: q.r, k: q.k, bodies: q.bodies || 0 }); }
    return o;
  }
  const B_ = {}; for (const h of HOUSES) B_[h.id] = building(h); const barn = B_.barn, lean = B_.genshed, BARN = { floor: HOUSES[0].floor };
  { const q = SPOT.silo, [x, z] = at(q.a, q.b); for (let i = 0; i < 10; i++) { const t = (i + .5) / 10 * 6.2832; if (i === 0) continue; box(x + Math.cos(t) * q.r, z + Math.sin(t) * q.r, Math.PI / 2 - t, .66, .06, q.y - .4, q.y + 2.2, 'stone', { of: 'silo', farm: true }); } const c = SPOT.crib, p = at(c.a, c.b); box(p[0], p[1], BACK, 1.25, 2.5, c.y + .4, c.y + 3.6, 'wood', { of: 'crib', farm: true }); const w = SPOT.well, e = at(w.a, w.b); box(e[0], e[1], BACK, .85, .85, w.y - .3, w.y + .85, 'stone', { of: 'well', farm: true }); plan.wells = [{ x: e[0], z: e[1], y: w.y, r: .55 }]; }

  // ---- compound: server container and relay mast inside chain-link
  const put = (m, a, b, yaw = 0, e) => { const [x, z] = at(a, b), p = { m, x, z, yaw: FRONT + yaw, ...e }; plan.props.push(p); return p; };
  const server = put('server', -32, 22.5, 0, { y: B_.server.y }), mast = put('mast', -39, 33, 17 * Math.PI / 180), gen = put('genset', 18, 28, 0, { y: lean.y + .05 });
  const solid = (p, hx, hz, h, kind = 'metal', e = {}) => { const y = p.y ?? heightAt(p.x, p.z); return box(p.x, p.z, p.yaw, hx, hz, y - .4, y + h, kind, { of: p.m, ...e }); }, own = { farm: true };   // farm: matter has the real thing, this box is for path finding only
  solid(gen, 1.7, .62, 1.75, 'metal', own); solid(mast, .5, .5, 18.2, 'metal', own); for (const q of LINES.posts) { const [x, z] = at(q.a, q.b); box(x, z, 0, .14, .14, heightAt(x, z) - .5, heightAt(x, z) + 5.8, 'wood', { of: q.id, farm: true, pole: true }); }
  for (const q of ITEMS) { const [x, z] = at(q.a, q.b), y = q.y ?? heightAt(x, z), yaw = FRONT + (q.face === 'se' ? Math.PI : 0), o = { x, z, yaw }; if (q.id === 'dockbarn') { const p = loc(o, 1.1, .15); box(p[0], p[1], yaw, .55, .35, y - .3, y + 1.9, 'metal', { of: q.id, farm: true }); } if (q.id === 'dockshed') { const p = loc(o, 0, .6); box(p[0], p[1], yaw, 3.9, .16, y - .3, y + 1.0, 'metal', { of: q.id, farm: true }); } if (q.id === 'doghouse') box(x, z, yaw, .56, .45, y - .3, y + 1.1, 'wood', { of: q.id, farm: true }); if (q.id === 'antennas') box(x, z, yaw, .4, .4, y - .3, y + 3.4, 'metal', { of: q.id, farm: true, pole: true }); }
  plan.guys = GUYS.map(t => [mast.x + Math.cos(t) * 8, mast.z + Math.sin(t) * 8]); for (const [x, z] of plan.guys) box(x, z, 0, .3, .3, heightAt(x, z) - .4, heightAt(x, z) + .5, 'stone', { of: 'guy', farm: true });

  // ---- lines: chain-link, stone walls, split rail
  const line = (list, pts, extra = {}) => { const p = pts.map(q => at(q[0], q[1])); list.push({ p, ...extra }); return p; };
  const seg = (p, h, half, kind, soft) => { for (let i = 0; i + 1 < p.length; i++) { const [x0, z0] = p[i], [x1, z1] = p[i + 1], n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 6)); for (let k = 0; k < n; k++) { const f = (k + .5) / n, x = x0 + (x1 - x0) * f, z = z0 + (z1 - z0) * f, y = heightAt(x, z), len = Math.hypot(x1 - x0, z1 - z0) / n; box(x, z, Math.atan2(-(z1 - z0), x1 - x0), len / 2, half, y - .5, y + h, kind, soft ? { see: true, thin: true } : { wall: true }); } } };
  // gate at a -25..-21 on the road side; a cut in the wire at the north-west corner
  line(plan.fences, [[-25, 15], [-47, 15], [-47, 36.8]]);
  line(plan.fences, [[-45.6, 40], [-20, 40], [-20, 15], [-21.2, 15]]);
  const stone = [[[23, -8.6], [40, -8.6]], [[8.4, -8.6], [-4, -8.6]], [[44, -10], [44, -42]], [[-12, 47], [8, 48], [27, 46.5]], [[33, 45], [47, 41], [47, 12]], [[-46, -42], [-20, -46], [4, -44]], [[12, -43], [30, -40]], [[-34, -9.5], [-46, -5]]];
  for (const w of stone) seg(line(plan.walls, w), .95, .34, 'stone');
  for (const w of [[[26, 10], [26, 40]], [[26, 10], [42, 9]], [[30, 40], [44, 38]]]) seg(line(plan.rails, w), 1.15, .06, 'wood', true);

  // ---- checkpoint, crates, drums, bales: something to hide behind every 6 to 10 m
  const P = (m, a, b, yaw, hx, hz, h, kind, e) => { const p = put(m, a, b, yaw, e); if (hx) solid(p, hx, hz, h, kind); return p; };
  for (const [a, b, y] of [[50.6, 3.6, .1], [50.4, 2.0, .04], [57, -5.5, -.08], [57.2, -3.9, .02], [63, 3.4, .5], [-59, 12.2, .55], [-61.3, 18.9, .7], [37, 5.2, 1.5]]) P('barrier', a, b, y + Math.PI / 2, .79, .24, 1.05, 'stone');
  // LEAD: the two at 57 stood on half the lane: every car the game drives ran into them. 1.6 m from the middle of the road now: narrow, but a van fits
  plan.booth = B_.booth;
  P('boom', 46.2, 2.9, Math.PI / 2, .2, .2, 1.1, 'metal');          // LEAD: across the road (it lay beside it, along it): post at the near edge, the tip's rest beyond the far one
  for (const [a, b, y, n = 1] of [[-6.6, 9.2, .3, 2], [9.5, 9.5, -.5], [-12.4, 19.4, 1.4, 2], [-28, 11.5, .2], [33.6, 13.6, .8], [-9, -13, .4, 2], [2.8, -30, 1.2], [29, -31.4, .2]]) P('crate', a, b, y, .62, .28, .46 * n, 'wood', { n });
  for (const [a, b, n] of [[11.6, 12.2, 4], [-14.2, 27.6, 3], [22.6, 24.4, 5], [-26.6, 33.4, 3], [-26, -19, 4], [38, -13, 2]]) for (let i = 0; i < n; i++) { const t = i * 2.4 + a, r = i ? .66 : 0; P(i % 2 ? 'drum2' : 'drum', a + Math.cos(t) * r, b + Math.sin(t) * r, t, .29, .29, .88, 'metal'); }
  for (const [a, b, y] of [[-6.6, 36.5, .2], [6.4, 38, 1.1], [11, 41, .7], [29.6, 30.4, .4], [36, 33.5, 1.5], [33, 14.5, 2.2], [-16, 42, .9], [22, 35, .1]]) P('bale', a, b, y, .62, .78, 1.5, 'wood');
  for (const [a, b, y] of [[-16.6, 11.2, .1], [30, -14, .7], [-32, -14.5, .3], [-2, -34, .5]]) P('pallets', a, b, y, .62, .52, 1.05, 'wood');
  for (const [a, b, y] of [[-37.5, 21.9, 0], [-42.5, 27, 1.57], [24.7, 27.6, 1.5]]) P('utility', a, b, y, .46, .22, 1.12, 'metal');
  P('tarp', 5.3, 34.2, .3, 1.5, 1.0, 1.35, 'wood'); P('tarp', -27, -31, -.4, 1.5, 1.0, 1.35, 'wood'); P('tarp', 20.5, -34, 1.2, 1.5, 1.0, 1.35, 'wood');
  P('woodpile', 18.15, -20.6, Math.PI / 2, 2.3, .28, 1.3, 'wood'); P('woodpile', 6.5, -27.5, .06, 2.3, .28, 1.3, 'wood');
  solid(put('fueltank', 29, 20.5, 1.57), 1.05, .5, 1.75, 'metal', own); P('spool', -22, 45, .4, .62, .55, 1.15, 'wood'); P('spool', 38.5, 11.5, 1.1, .62, .55, 1.15, 'wood');
  P('jerry', -5.6, 9.4, .4, 0, 0, 0, '', { dy: .92 });
  for (const [a, b, y] of [[9.2, 27, 0], [9.5, 28, .4]]) P('tyre', a, b, y, 0);
  
  // what people leave behind, by the wall it leans on: [building, what, x, z in the building's own frame, turn, half sizes and height of the box that ways go round]. +z of the thing is the wall's side.
  for (const [h, m, x, z, turn, hx, hz, tall, kind, up] of [
    ['ell', 'chopblock', 3.3, 5.0, .4, .3, .3, .45, 'wood'], ['house', 'bins', 1.15, 4.25, Math.PI, .8, .3, .75, 'metal'], ['house', 'washing', -.9, 7.1, .03, 2.7, .1, 1.6, 'wood'], ['ell', 'barrow', -2.7, 3.55, 1.1, .75, .4, .7, 'metal'],
    ['barn', 'spades', 5.36, -9.09, 0, .7, .22, 1.4, 'wood'], ['barn', 'ladder', -6.09, -5.2, Math.PI / 2, .25, .5, 1.6, 'wood'], ['machine', 'tyres', 5.1, -2.3, 1.4, .9, .5, .85, 'wood'], ['machine', 'lumber', -4.56, 1.4, Math.PI / 2, 1.5, .35, 2, 'wood'],
    ['shed', 'lumber', 3.4, 3.06, Math.PI, 1.5, .35, 2, 'wood'], ['shed', 'blocks', 8.35, 1.9, Math.PI / 2, .7, .25, .4, 'stone'], ['coop', 'spades', 2.57, -.3, -Math.PI / 2, .7, .22, 1.4, 'wood'], ['trailer', 'smoke', .9, -3.9, .2, 1.1, .9, .8, 'wood'], ['genshed', 'blocks', 3.65, .9, Math.PI / 2, .7, .25, .4, 'stone'], ['genshed', 'cement', 3.8, -1.1, .1, .5, .4, .45, 'stone'],
    ['ell', 'hose', -3.25, 2.58, Math.PI, 0, 0, 0, '', 1.05], ['house', 'can', 3.75, 4.05, 2.2, 0], ['house', 'boots', 3.05, 3.98, 2.9, 0, 0, 0, '', .53], ['trailer', 'case', 2.9, -2.0, .15, .45, .28, .32, 'wood'], ['trailer', 'gas', 2.45, -3.35, .8, 0], ['server', 'case', -.9, -1.75, -.2, .45, .28, .32, 'wood'], ['booth', 'case', -1.5, .5, 1.5, .45, .28, .32, 'wood'], ['booth', 'tyre', 1.7, -1.3, .4, 0],
  ]) { const o = B_[h], [px, pz] = loc(o, x, z), p = { m, x: px, z: pz, yaw: o.yaw + turn, by: h, ...(up && { y: o.y + up }) }; plan.props.push(p); if (hx) solid(p, hx, hz, tall, kind); }
  P('trough', 6.9, -11.6, 1.2, .95, .35, .6, 'metal'); P('mailbox', .6, -3.6, Math.PI, .1, .25, 1.35, 'wood');

  // inside the barn (own frame of the barn)
  const inBarn = (m, x, z, yaw, hx, hz, h, kind, e = {}) => { const q = loc(barn, x, z), p = { m, x: q[0], z: q[1], yaw: barn.yaw + yaw, y: barn.y + BARN.floor + (e.dy || 0), ...e }; plan.props.push(p); if (hx) box(p.x, p.z, p.yaw, hx, hz, p.y, p.y + h, kind, { of: m }); return p; };
  inBarn('desk', .4, 1.2, Math.PI, .95, .42, .78, 'metal');
  // the operators' chairs: who sits where, which way he looks
  plan.rigs = (HOUSES.find(h => h.id === 'trailer').rigs || []).map((q, i) => { const o = B_.trailer, p = loc(o, q.x, q.z); return { id: 'rig' + i, op: q.op, x: p[0], y: o.y + o.floor, z: p[1], yaw: o.yaw + q.yaw * Math.PI / 180 }; });
  // where the machines change packs: one place per bay, facing the way they back in
  plan.docks = ITEMS.filter(q => /^dock/.test(q.id)).map(q => { const [x, z] = at(q.a, q.b), yaw = FRONT + (q.face === 'se' ? Math.PI : 0), y = q.y ?? heightAt(x, z); return { id: q.id === 'dockbarn' ? 'barn' : 'shed', thing: q.id, x, y, z, yaw, bays: (q.id === 'dockbarn' ? [-1.5, -.4] : [0, 1, 2, 3, 4, 5].map(i => -3.4 + i * 1.36)).map(u => { const p = loc({ x, z, yaw }, u, -.05); return { x: p[0], y, z: p[1], yaw }; }) }; });

  // ---- lamps: [a, b, aim a, aim b, height or 0 for a tripod]
  for (const [a, b, ta, tb, h] of [[-3.5, 11.2, -10, 2, 5.2], [3.5, 11.2, 12, 1, 5.2], [44.6, 10.4, 52, 0, 0], [-19.2, 17, -26, 10, 0], [-28, 38.6, -36, 28, 0], [26, 7.8, 34, 16, 0], [6.4, 27, 14, 34, 4.2]]) { const [x, z] = at(a, b), [tx, tz] = at(ta, tb); plan.lamps.push({ x, z, y: h ? barn.y + h : heightAt(x, z), wall: !!h, yaw: Math.atan2(-(tx - x), -(tz - z)), tx, tz }); }
  // cameras sweep: yaw centre, half sweep
  for (const [id, a, b, ta, tb, h] of [['cam1', 6.3, 11.6, 20, -4, 4.2], ['cam2', -6.3, 30.2, -16, 44, 4.2], ['cam3', 47.4, 9.4, 66, 2, 3.4], ['cam4', -20.1, 15.2, -12, 0, 3.2], ['cam5', 8.2, -16, -4, -2, 4.4]]) { const [x, z] = at(a, b), [tx, tz] = at(ta, tb); plan.cameras.push({ id, x, z, y: heightAt(x, z) + h, h, yaw: Math.atan2(-(tx - x), -(tz - z)), sweep: .7, wall: id === 'cam1' || id === 'cam2' || id === 'cam5' }); }

  // ---- objectives
  const use = (p, x, z, e) => { const q = loc(p, x, z); return { x: p.x, z: p.z, y: p.y ?? heightAt(p.x, p.z), use: { x: q[0], z: q[1] }, ...e }; };
  plan.objectives = { relay: use(mast, 0, -1.3, { name: 'Relay mast', h: 18 }), generator: use(gen, 0, -1.3, { name: 'Generator', h: 1.7 }), server: use(server, 1.9, -2.0, { name: 'Server container', h: 2.8, inside: (q => ({ x: q[0], z: q[1] }))(loc(server, 1.6, -.4)) }) };

  // ---- people: patrol routes, standing posts with a facing, flat parking spots
  for (const { id, pair, pts } of ROUTES) plan.routes.push({ id, pair, pts: pts.map(q => { const [x, z] = at(q[0], q[1]); return { x, z, wait: q[2] || 0, yaw: q[3] === undefined ? undefined : FRONT + q[3] }; }) });
  const S = (id, a, b, ta, tb, e) => { const [x, z] = at(a, b), [tx, tz] = at(ta, tb); plan.posts.push({ id, x, z, yaw: Math.atan2(-(tx - x), -(tz - z)), ...e }); };
  S('gate', 45, 3.2, 60, 0); S('gate2', 46.5, -4, 60, -2); S('server', -27.5, 19, -24, 8); S('barndoor', 2.6, 10.6, 6, -4); S('barnin', -1, 23, 0, 12, { inside: true }); S('mast', -36, 29.5, -46, 40); S('west', -56, 14.5, -70, 22); S('ridge', 34, 38, 40, 60); S('officer', -1.4, 19.5, .4, 21, { inside: true });
  for (const [a, b, y] of [[-27, 8.2, 1.55], [20.4, 7.2, 1.6], [-37, 9.6, 1.5]]) { const [x, z] = at(a, b); plan.parking.push({ x, z, yaw: FRONT + y }); }

  // ---- how a careful person gets in, and where a rifleman would lie (north slope)
  plan.approaches = [['road', 60, 0], ['north treeline to the barn back door', 2, 54], ['cut wire at the mast', -50, 43], ['orchard wall behind the farmhouse', 14, -50], ['below the south wall', -20, -54], ['east wall', 52, -26]].map(([name, a, b]) => { const [x, z] = at(a, b); return { name, x, z }; });
  plan.sniper = [[-6, 104], [22, 122], [60, 92], [-52, 96], [96, 60]].map(([a, b]) => { const [x, z] = at(a, b); return { x, z, y: heightAt(x, z) }; });

  // Cover points: beside every solid thing between knee and head height or taller.
  for (const b of plan.boxes) {
    if (b.door || b.high || b.y0 > heightAt(b.x, b.z) + 1.2 || b.wall === 'inner') continue; if (b.see || b.pole || b.y1 - heightAt(b.x, b.z) < .7) continue;
    const high = b.y1 - heightAt(b.x, b.z) > 1.55, n = Math.max(1, Math.round(b.hx / 1.6));
    for (let i = 0; i < n; i++) { const f = n > 1 ? -1 + (i + .5) * 2 / n : 0; plan.cover.push({ x: b.x + b.c * b.hx * f, z: b.z - b.s * b.hx * f, r: Math.max(.3, b.hz), high }); }
  }
  // ground the forest must leave free
  const clear = (a, b, r) => { const [x, z] = at(a, b); plan.keepClear.push({ x, z, r, yard: true }); };      // yard: trees keep out, grass asks farm/use.js instead
  clear(0, 21, 15); clear(13, -20, 11); clear(-17, -23, 12); clear(18, 28, 9); clear(-33, 27, 19); clear(48, 2, 12); clear(0, 0, 24); clear(26, 0, 14); clear(-24, 4, 14); clear(36, 24, 11); clear(4, -34, 8); clear(-4, -22, 9); clear(37, -26, 10); clear(27, -29, 7); clear(0, 47, 9); clear(0, 38, 9); clear(-16, 38, 7); clear(-6, -28, 9); clear(24, -26, 8); clear(-57, 14, 6);
  for (const p of plan.props) p.y0 = p.y ?? heightAt(p.x, p.z);

  // ---- spatial lookup over the boxes (12 m buckets)
  plan.all = plan.boxes; plan.yard = yardList(plan, heightAt);                              // crates, lamps, fence bays: their boxes too
  const G = 12, X0 = cx - 156, Z0 = cz - 156, N = 26, cells = Array.from({ length: N * N }, () => []);
  for (const b of plan.boxes) { const i0 = Math.floor((b.x - b.rad - X0) / G), i1 = Math.floor((b.x + b.rad - X0) / G), j0 = Math.floor((b.z - b.rad - Z0) / G), j1 = Math.floor((b.z + b.rad - Z0) / G); for (let j = Math.max(0, j0); j <= Math.min(N - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(N - 1, i1); i++) cells[j * N + i].push(b); }
  let stamp = 0; for (const b of plan.boxes) b.stamp = 0;
  const near = (x, z, r) => Math.abs(x - cx) < 156 + r && Math.abs(z - cz) < 156 + r;

  // Distance along a ray to the nearest solid, or null. what: 'see' ignores wire and rails.
  const hit = { t: 0, kind: '', box: null };
  plan.ray = (ox, oy, oz, dx, dy, dz, max, see) => {
    // clip to the site square first
    let t0 = 0, t1 = max; for (const [o, d, lo, hi] of [[ox, dx, X0, X0 + N * G], [oz, dz, Z0, Z0 + N * G]]) { if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) return null; } else { const p = (lo - o) / d, q = (hi - o) / d; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); } } if (t0 > t1) return null;
    stamp++; let best = max, bb = null; const h = Math.hypot(dx, dz);
    // walk the buckets
    let x = ox + dx * (t0 + 1e-4), z = oz + dz * (t0 + 1e-4), i = Math.floor((x - X0) / G), j = Math.floor((z - Z0) / G), t = t0;
    const si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1, di = Math.abs(G / (dx || 1e-9)), dj = Math.abs(G / (dz || 1e-9)); let ti = t0 + Math.abs(((dx > 0 ? i + 1 : i) * G + X0 - x) / (dx || 1e-9)), tj = t0 + Math.abs(((dz > 0 ? j + 1 : j) * G + Z0 - z) / (dz || 1e-9));
    for (let n = 0; n < 60 && i >= 0 && j >= 0 && i < N && j < N && t <= Math.min(best, t1); n++) {
      for (const b of cells[j * N + i]) {
        if (b.stamp === stamp || see && b.see || b.dead || plan.real && b.farm) continue; b.stamp = stamp;
        const rx = ox - b.x, rz = oz - b.z, lx = rx * b.c - rz * b.s, lz = rx * b.s + rz * b.c, ex = dx * b.c - dz * b.s, ez = dx * b.s + dz * b.c;
        let lo = 0, hi = best;
        if (Math.abs(ex) < 1e-9) { if (Math.abs(lx) > b.hx) continue; } else { const p = (-b.hx - lx) / ex, q = (b.hx - lx) / ex; lo = Math.max(lo, Math.min(p, q)); hi = Math.min(hi, Math.max(p, q)); }
        if (Math.abs(ez) < 1e-9) { if (Math.abs(lz) > b.hz) continue; } else { const p = (-b.hz - lz) / ez, q = (b.hz - lz) / ez; lo = Math.max(lo, Math.min(p, q)); hi = Math.min(hi, Math.max(p, q)); }
        if (Math.abs(dy) < 1e-9) { if (oy < b.y0 || oy > b.y1) continue; } else { const p = (b.y0 - oy) / dy, q = (b.y1 - oy) / dy; lo = Math.max(lo, Math.min(p, q)); hi = Math.min(hi, Math.max(p, q)); }
        if (lo <= hi && lo < best) { best = lo; bb = b; }
      }
      if (ti < tj) { t = ti; ti += di; i += si; } else { t = tj; tj += dj; j += sj; }
      if (h < 1e-6) break;
    }
    if (!bb) return null; hit.t = best; hit.kind = bb.kind; hit.box = bb; return hit;
  };
  // 1 when a wall, crate or container stands between two points.
  plan.sight = (ax, ay, az, bx, by, bz) => { const dx = bx - ax, dy = by - ay, dz = bz - az, d = Math.hypot(dx, dy, dz) || 1; if (!near((ax + bx) / 2, (az + bz) / 2, d / 2)) return 0; return plan.ray(ax, ay, az, dx / d, dy / d, dz / d, d - .05, true) ? 1 : 0; };
  // Is a standing circle at height y (feet) inside something? Used by path finding.
  plan.blocked = (x, z, r, y) => { if (!near(x, z, 0)) return false; const i = Math.floor((x - X0) / G), j = Math.floor((z - Z0) / G); if (i < 0 || j < 0 || i >= N || j >= N) return false; const Y = y ?? heightAt(x, z); for (let q = Math.max(0, j - 1); q <= Math.min(N - 1, j + 1); q++) for (let p = Math.max(0, i - 1); p <= Math.min(N - 1, i + 1); p++) for (const b of cells[q * N + p]) { if (b.dead || b.y1 < Y + .55 || b.y0 > Y + 1.7) continue; const rx = x - b.x, rz = z - b.z, lx = Math.abs(rx * b.c - rz * b.s) - b.hx, lz = Math.abs(rx * b.s + rz * b.c) - b.hz; if (lx < r && lz < r && (lx < 0 || lz < 0 || lx * lx + lz * lz < r * r)) return true; } return false; };
  // Push a circle out of the walls. pos {x,z} is changed. Returns true when something was touched.
  plan.push = (pos, r, y, top = 1.8) => { if (!near(pos.x, pos.z, 0)) return false; let any = false; const i = Math.floor((pos.x - X0) / G), j = Math.floor((pos.z - Z0) / G); for (let q = Math.max(0, j - 1); q <= Math.min(N - 1, j + 1); q++) for (let p = Math.max(0, i - 1); p <= Math.min(N - 1, i + 1); p++) for (const b of cells[q * N + p]) {
    if (b.dead || b.y1 < y + .45 || b.y0 > y + top) continue; const rx = pos.x - b.x, rz = pos.z - b.z, lx = rx * b.c - rz * b.s, lz = rx * b.s + rz * b.c, qx = Math.max(-b.hx, Math.min(b.hx, lx)), qz = Math.max(-b.hz, Math.min(b.hz, lz)); let ex = lx - qx, ez = lz - qz, d = Math.hypot(ex, ez); if (d >= r) continue; any = true;
    if (d < 1e-5) { const gx = b.hx - Math.abs(lx), gz = b.hz - Math.abs(lz); if (gx < gz) { ex = Math.sign(lx) || 1; ez = 0; d = -gx; } else { ez = Math.sign(lz) || 1; ex = 0; d = -gz; } } else { ex /= d; ez /= d; }
    const k = r - d, wx = ex * k, wz = ez * k; pos.x += wx * b.c + wz * b.s; pos.z += -wx * b.s + wz * b.c; } return any; };
  // Walls as circles, for callers that only know circles (contract: {x,z,r,top}).
  plan.solids = (x, z, r, out) => { if (!near(x, z, r)) return out; const i0 = Math.max(0, Math.floor((x - r - X0) / G)), i1 = Math.min(N - 1, Math.floor((x + r - X0) / G)), j0 = Math.max(0, Math.floor((z - r - Z0) / G)), j1 = Math.min(N - 1, Math.floor((z + r - Z0) / G)); stamp++;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (const b of cells[j * N + i]) { if (b.stamp === stamp || b.dead || b.y0 > heightAt(b.x, b.z) + 1.8) continue; b.stamp = stamp; const c = Math.max(.12, b.hz), n = Math.max(1, Math.ceil(b.hx / Math.max(.35, c))); for (let k = 0; k < n; k++) { const f = n > 1 ? -1 + (2 * k + 1) / n : 0, px = b.x + b.c * b.hx * f, pz = b.z - b.s * b.hx * f; if ((px - x) ** 2 + (pz - z) ** 2 < (r + c) ** 2) out.push({ x: px, z: pz, r: Math.max(c, b.hx / n), top: b.y1, soft: b.see }); } } return out; };
  // Height of the floor under a point, or -Infinity outdoors. y = the feet (plus a step): the highest floor not above that. Without y: the ground floor.
  plan.floor = (x, z, y) => { let best = -Infinity; const top = y === undefined ? 1e9 : y + .65;   // a sill or a step is no obstacle; storeys lie more than two metres apart.
    for (const f of plan.floors) { const rx = x - f.x, rz = z - f.z, lx = rx * f.c - rz * f.s, lz = rx * f.s + rz * f.c; if (lx < f.x0 || lx > f.x1 || lz < f.z0 || lz > f.z1 || f.y > top || f.y <= best) continue; if (y === undefined && f.upper) continue; if (f.holes.some(h => lx > h[0] && lx < h[2] && lz > h[1] && lz < h[3])) continue; best = f.y; }
    for (const t of plan.stairs) { const dx = t.b.x - t.a.x, dz = t.b.z - t.a.z, L2 = dx * dx + dz * dz || 1, k = ((x - t.a.x) * dx + (z - t.a.z) * dz) / L2; if (k < -.06 || k > 1.06) continue; const L = Math.sqrt(L2), off = Math.abs((x - t.a.x) * dz - (z - t.a.z) * dx) / L; if (off > t.w / 2 + .05) continue; if (y === undefined && t.kind !== 'steps') continue; const h = t.a.y + (t.b.y - t.a.y) * Math.max(0, Math.min(1, k)); if (h <= top && h > best) best = h; } return best; };
  // A door between two floors that do not touch gets a sill, so that no foot finds a crack in it.
  for (const d of plan.doors) { const at = k => plan.floor(d.x + d.nx * k, d.z + d.nz * k, d.y + .3) > -1e3, out = at(-.4), into = at(.4); if (!into || !out) continue; let g0 = 9, g1 = -9; for (let k = -.38; k < .4; k += .02) if (!at(k)) { g0 = Math.min(g0, k); g1 = Math.max(g1, k); } if (g1 > g0 - .001) plan.floors.push({ of: d.of, id: d.id, x: d.x, z: d.z, c: d.nz, s: d.nx, y: d.y, x0: -d.w / 2, x1: d.w / 2, z0: g0 - .04, z1: g1 + .04, holes: [], upper: plan.floor(d.x + d.nx * .4, d.z + d.nz * .4) < d.y - 1 }); }
  plan.roomAt = (x, y, z) => { for (const m of plan.rooms) { if (y < m.y0 - .3 || y > m.y1) continue; const rx = x - m.x, rz = z - m.z; if (Math.abs(rx * m.c - rz * m.s) < m.hx && Math.abs(rx * m.s + rz * m.c) < m.hz) return m; } return null; };
  plan.climbs = (x, z, r, out = []) => { for (const c of plan.climb) if ((c.x - x) ** 2 + (c.z - z) ** 2 < r * r) out.push(c); return out; };
  plan.hiding = (x, z, r, out = []) => { for (const h of plan.hides) if ((h.x - x) ** 2 + (h.z - z) ** 2 < r * r) out.push(h); return out; };
  // The game takes the farm's own walls from the matter engine; plan.all keeps every box for path finding.
  plan.asMatter = () => { plan.boxes = plan.all.filter(b => !b.farm); plan.real = true; }; return plan;
}
