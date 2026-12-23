// The list of what stands about in the yard, from the plan: which blueprint, where, tipped with the ground, and the boxes path finding uses.
import { V, Q, qrot } from '../matter/math.js';
export const LOOSE = new Set(['crate', 'barrier', 'drum', 'drum2', 'bale', 'pallets', 'spool', 'jerry', 'tyre', 'desk']), KNOWN = new Set([...LOOSE, 'utility', 'tarp', 'woodpile', 'boom', 'chopblock', 'bins', 'barrow', 'tyres', 'spades', 'ladder', 'lumber', 'trough', 'washing', 'mailbox', 'smoke', 'blocks', 'can', 'boots', 'hose', 'case', 'cement', 'gas']);
const lean = (H, x, z, yaw) => { const e = .5, nx = H(x - e, z) - H(x + e, z), nz = H(x, z - e) - H(x, z + e), n = V(nx, 2 * e, nz), l = Math.hypot(n.x, n.y, n.z); n.x /= l; n.y /= l; n.z /= l; const a = { x: n.z, y: 0, z: -n.x, w: 1 + n.y }, k = Math.hypot(a.x, a.y, a.z, a.w), s = Math.sin(yaw / 2), c = Math.cos(yaw / 2); a.x /= k; a.y /= k; a.z /= k; a.w /= k; return Q(a.w * 0 + a.x * c - a.z * s, a.w * s + a.y * c, a.x * s + a.z * c, a.w * c - a.y * s); };
// The list for createFarm: { h: what, w: where }. plan: src/site-plan.js, H: height of the ground.
export function yardList(plan, H) {
  const L = [], n = {}, add = (bp, w, e = {}) => { const id = `y-${bp}${n[bp] = (n[bp] || 0) + 1}`; L.push({ h: { id, bp, yard: true, ...e }, w }); return id; };
  for (const p of plan.props) {
    if (!KNOWN.has(p.m) || p.y !== undefined && p.m !== 'desk' && !p.by) continue; const free = LOOSE.has(p.m), y = (p.y ?? H(p.x, p.z)) + (p.dy || 0), q = free ? p.m === 'desk' ? Q(0, Math.sin(p.yaw / 2), 0, Math.cos(p.yaw / 2)) : lean(H, p.x, p.z, p.yaw) : null, u = q ? qrot(V(), q, V(0, 1, 0)) : V(0, 1, 0), b = plan.all.find(b => b.of === p.m && Math.hypot(b.x - p.x, b.z - p.z) < .05); if (b) b.farm = true; let under = p.m === 'jerry' ? L.filter(e => e.h.bp === 'crate' && Math.hypot(e.w.x - p.x, e.w.z - p.z) < 1.4).pop()?.h.id : null;
    for (let i = 0; i < (p.n || 1); i++) under = add(p.m, { x: p.x + u.x * i * .457, y: y + u.y * i * .457 - (free ? .012 : 0), z: p.z + u.z * i * .457, yaw: p.yaw + (i ? .12 : 0), q: q && (i ? lean(H, p.x, p.z, p.yaw + .12) : q) }, { loose: free, box: b, under });
  }
  plan.lamps.forEach((l, i) => { const e = { lamp: i, loose: false }; l.id = l.wall ? add('floodwall', { x: l.x, y: l.y + .1, z: l.z, yaw: l.yaw }, e) : add('floodstand', { x: l.x, y: l.y, z: l.z, yaw: l.yaw }, e); });
  for (const c of plan.cameras) if (!c.wall) c.post = add('campole', { x: c.x, y: c.y - 3.53, z: c.z, yaw: c.yaw });
  // The fence, a bay at a time: post, two rails, a tension wire, four strips of mesh one can cut out one by one.
  for (const f of plan.fences) for (let k = 0; k + 1 < f.p.length; k++) {
    const [x0, z0] = f.p[k], [x1, z1] = f.p[k + 1], len = Math.hypot(x1 - x0, z1 - z0), m = Math.max(1, Math.round(len / 2.4)), ux = (x1 - x0) / len, uz = (z1 - z0) / len, yaw = Math.atan2(-uz, ux), P = [], base = H(x0, z0), st = { mat: 'steel', rust: .2, dirt: .2, color: '#8d918f' }; let u0 = 0;
    for (let i = 0; i <= m; i++) { const u = len * i / m, y = H(x0 + ux * u, z0 + uz * u) - base; if (i < m || k + 2 === f.p.length) { P.push({ id: 'p' + i, shape: 'pipe', size: [.06, 2.7, .06], at: [u, y + .95, 0], tags: ['foot'], anchor: true, ...st }, { shape: 'cylinder', size: [.08, .05, .08], at: [u, y + 2.32, 0], tags: ['fine'], ...st }); }
      if (i) { const a = H(x0 + ux * u0, z0 + uz * u0) - base, w = u - u0, t = Math.atan2(y - a, w) * 57.29578, c = (u + u0) / 2, h = (a + y) / 2, L2 = Math.hypot(w, y - a), rail = (dy, d, e) => P.push({ shape: 'pipe', size: [L2 - (d > .02 ? .055 : .05), d, d], at: [c, h + dy, 0], rot: [0, 0, t], ...st, ...e }); rail(2.22, .042); rail(.1, .012, { mat: 'steel' }); rail(1.18, .012, { mat: 'steel' });
        for (let s = 0; s < 4; s++) { const f2 = (s + .5) / 4; P.push({ shape: 'sheet', size: [w / 4 - .004, 2.12, .006], at: [u0 + w * f2, a + (y - a) * f2 + 1.15, -.03], mat: 'wire', tags: ['mesh'] }); } const X = x0 + ux * c, Z = z0 + uz * c, box = { x: X, z: Z, c: Math.cos(yaw), s: Math.sin(yaw), yaw, hx: w / 2, hz: .05, y0: base + h - .5, y1: base + h + 2.2, kind: 'wire', rad: w / 2 + .05, see: true, thin: true, farm: true, of: 'fence', bay: true }; plan.all.push(box); }
      u0 = u; }
    const id = 'y-fence' + (n.fence = (n.fence || 0) + 1); L.push({ h: { id, yard: true, fence: true }, w: { x: x0, y: base, z: z0, yaw }, bp: { id: 'farm_fence', name: 'Chain-link fence', tags: ['fence', 'steel'], parts: P, joints: [], autoJoin: true, anchored: true, carry: 'no', farm: true } });
  }
  return L;
}
