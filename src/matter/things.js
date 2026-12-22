// Things: trees of parts held together by bonds (rigid: weld nail screw lash glue rest) and links (moving: hinge slide ball rope wire).
// Parts that hang together rigidly share one Body. A body that reaches the ground through an anchored part never moves and costs nothing.
// When a part or bond gives way the body is looked at again: what no longer reaches the ground, or the rest, becomes a thing of its own.
import { V, Q, set, setq, add, sub, mad, scl, dist2, norm, len, qmul, qrot, qirot, qinv, qunit, qyaw, qeuler, clamp, hash, rayBox } from './math.js';
import { MATERIALS, bondOf } from './materials.js';
import { SHAPES, HOLDS, measure, collider, pieces } from './shapes.js';
import { STEP } from './physics.js';

const JOIN = { weld: 4, nail: 1, screw: 1.5, lash: .9, glue: .8, rest: .06, auto: 1 }, T1 = V(), T2 = V(), T3 = V(), T4 = V(), Q1 = Q(), Q2 = Q(), ZERO = V();
export const LINKS = new Set(['hinge', 'slide', 'rope', 'ball', 'wire', 'spring']); const MOVES = new Set(['hinge', 'slide', 'ball']);
let stampN = 1;
export class Part {
  constructor(o) {
    this.id = o.id || ''; this.shape = o.shape; this.size = o.size; this.mat = o.mat; this.axis = o.axis; this.vol = o.vol; this.area = o.area; this.mass = o.mass; this.color = o.color || null; this.tags = o.tags || null; this.model = o.model || null; this.label = o.label || null;
    this.thing = null; this.body = null; this.lp = V(); this.lq = Q(); this.bonds = []; this.links = null; this.col = null; this.hp = this.hp0 = Math.max(1.5, o.mat.strength * o.mass);
    this.dents = 0; this.ends = o.ends || 0; this.temp = 12; this.wet = 0; this.char = 0; this.left = 1; this.fire = 0; this.rust = o.rust || 0; this.dirt = o.dirt ?? .3; this.blood = 0; this.anchor = false; this.gone = false; this.stamp = 0; this.batch = null; this.slot = -1; this.seed = o.seed ?? Math.random(); this.dent = null; this.cut = 0; this.keep = false; this.small = false; this.src = -1; this.liq = 0; this.model = o.model || null;
  }
  get kind() { return 'part'; } get part() { return this; }
}
export class Body {
  constructor(fixed) { this.fixed = fixed; this.rb = null; this.parts = []; this.p = V(); this.q = Q(); this.pp = V(); this.pq = Q(); this.v = V(); this.v0 = V(); this.w = V(); this.slow = 0; this.mass = 0; this.rad = 1; this.c = V(); this.lc = V(); this.awake = false; this.born = 0; this.still = 0; this.small = false; this.touchy = false; this.cols = null; this.dirty = false; this.gone = false; this.grid = null; this.actor = null; }
  get kind() { return 'body'; } get body() { return this; }
}
export class Bond { constructor(a, b, type, p, n, area, S) { this.a = a; this.b = b; this.type = type; this.p = p; this.n = n; this.area = area; this.S = S; this.hp = Math.max(4, S * .014); this.broken = false; this.i = -1; this.e = -1; } other(x) { return this.a === x ? this.b : this.a; } }
export class Thing {
  constructor(uid, bp) { this.uid = uid; this.born = 0; this.bp = bp; this.id = bp.id; this.name = bp.name || bp.id; this.parts = []; this.bonds = []; this.links = []; this.tags = new Set(bp.tags || []); this.state = structuredClone(bp.state || {}); this.held = null; this.gone = false; this.debris = false; this.by = null; this.rules = null; this.touchy = false; this.anchored = false; this.last = null; this.mat = null; this.host = null; this.socketed = null; this.fitted = null; this.motors = null; this.rt = null; this.mod = null; }
  get isThing() { return true; } get kind() { return 'thing'; }
  get main() { let b = null, m = -1; for (const p of this.parts) { const q = p.body; if (q && q !== b && q.mass > m) { b = q; m = q.mass; } } return b; }
  get mass() { let m = 0; for (const p of this.parts) m += p.mass; for (const p of this.parts) m += p.liq; return m + (this.load || 0); }
  // (what is fixed to something bigger shares its body: then the middle of its own parts counts)
  pos(o = V()) { const b = this.main; if (b && b.parts.length > this.parts.length && this.parts.length < 40) { let m = 0, x = 0, y = 0, z = 0; for (const p of this.parts) if (p.body === b) { wpos(p, T1); m += p.mass; x += T1.x * p.mass; y += T1.y * p.mass; z += T1.z * p.mass; } if (m > 0) { o.x = x / m; o.y = y / m; o.z = z / m; return o; } } return b ? set(o, b.c) : this.last ? set(o, this.last) : o; }
  at(id) { return this.parts.find(p => p.id === id) || null; }
  line(id) { return this.links.find(l => l.id === id) || null; }
  // From the blueprint's frame to the world, by a part that is still where the blueprint put it (ref), however the bodies were split or joined since.
  place(v, out, ref) { const P = prepare(this.bp).P, r = ref || this.parts.find(p => p.body && p.src >= 0 && P[p.src]) || this.parts[0], m = r && P[r.src]; if (!r?.body) return this.pos(out); if (!m) return wpos(r, out); wquat(r, Q1); qmul(Q1, Q1, qinv(Q2, m.q)); T1.x = v.x - m.at.x; T1.y = v.y - m.at.y; T1.z = v.z - m.at.z; qrot(T1, Q1, T1); wpos(r, out); out.x += T1.x; out.y += T1.y; out.z += T1.z; return out; }
  turn(out, ref) { const P = prepare(this.bp).P, r = ref || this.parts.find(p => p.body && p.src >= 0 && P[p.src]) || this.parts[0], m = r && P[r.src]; if (!r?.body) return out; wquat(r, out); return m ? qmul(out, out, qinv(Q2, m.q)) : out; }
  // World place and turn of a named socket (or of the thing itself).
  socket(name, op, oq) { const s = this.bp.sockets?.[name], a = s?.at || [0, 0, 0]; if (!this.main) return false; this.place(V(...a), op); if (oq) { this.turn(oq); qmul(oq, oq, qeuler(Q(), s?.rot || [0, 0, 0])); } return !!s; }
}
export const wpos = (p, o) => { const b = p.body; qrot(o, b.q, p.lp); o.x += b.p.x; o.y += b.p.y; o.z += b.p.z; return o; }, wquat = (p, o) => qmul(o, p.body.q, p.lq);
export const halfX = (q, s) => (Math.abs(1 - 2 * (q.y * q.y + q.z * q.z)) * s[0] + Math.abs(2 * (q.x * q.y - q.w * q.z)) * s[1] + Math.abs(2 * (q.x * q.z + q.w * q.y)) * s[2]) / 2;
export const halfY = (q, s) => (Math.abs(2 * (q.x * q.y + q.w * q.z)) * s[0] + Math.abs(1 - 2 * (q.x * q.x + q.z * q.z)) * s[1] + Math.abs(2 * (q.y * q.z - q.w * q.x)) * s[2]) / 2;
export const halfZ = (q, s) => (Math.abs(2 * (q.x * q.z - q.w * q.y)) * s[0] + Math.abs(2 * (q.y * q.z + q.w * q.x)) * s[1] + Math.abs(1 - 2 * (q.x * q.x + q.y * q.y)) * s[2]) / 2;
/* JOINS: a colour somebody names is the colour you see. Plastic, rubber, leather, wire have a dark tint of their own that the shader multiplies in: divide it out, or a red fuel can comes out black. Lists of numbers are taken as they are (places.bin has done it already) */
export const dye = (mat, c) => { const k = toLinear(c), t = mat?.look?.[3]; return k && typeof c === 'string' && Array.isArray(t) && !(mat.look[5] > 0) && Math.max(...t) < .25 ? k.map((v, i) => v / Math.max(t[i], .01)) : k; };
export const toLinear = c => { const f = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; if (Array.isArray(c)) return c.slice(0, 3); const h = parseInt(String(c).replace('#', ''), 16); return Number.isFinite(h) ? [f((h >> 16 & 255) / 255), f((h >> 8 & 255) / 255), f((h & 255) / 255)] : null; };

// ---------------------------------------------------------------- which parts touch
// Pairs whose boxes meet (3 cm slack): [i, j, point, normal, area], in the blueprint's frame. P: [{at, q, size}]
export function contacts(P, slack = .03) {
  const out = [], cell = 1.2, grid = new Map(), box = P.map(p => [halfX(p.q, p.size) + slack / 2, halfY(p.q, p.size) + slack / 2, halfZ(p.q, p.size) + slack / 2]), fl = v => Math.floor(v / cell);
  P.forEach((p, i) => { const h = box[i]; for (let x = fl(p.at.x - h[0]); x <= fl(p.at.x + h[0]); x++) for (let y = fl(p.at.y - h[1]); y <= fl(p.at.y + h[1]); y++) for (let z = fl(p.at.z - h[2]); z <= fl(p.at.z + h[2]); z++) { const k = (x + 512) * 1048576 + (y + 512) * 1024 + z + 512, g = grid.get(k); if (g) g.push(i); else grid.set(k, [i]); } });
  const seen = new Set(), d = V(), c = V(), qi = Q(), rel = Q();
  const look = (a, b) => {                                          // overlap of a's box with b's bounds, in a's frame
    qirot(d, a.q, sub(d, b.at, a.at)); qmul(rel, qinv(qi, a.q), b.q); const e = [halfX(rel, b.size), halfY(rel, b.size), halfZ(rel, b.size)], dd = [d.x, d.y, d.z], o = [], m = [];
    for (let i = 0; i < 3; i++) { const lo = Math.max(-a.size[i] / 2, dd[i] - e[i]), hi = Math.min(a.size[i] / 2, dd[i] + e[i]); if (hi - lo < -slack) return null; o.push(hi - lo); m.push((lo + hi) / 2); }
    const k = o[0] <= o[1] && o[0] <= o[2] ? 0 : o[1] <= o[2] ? 1 : 2; return { k, A: Math.max(.0004, o[(k + 1) % 3]) * Math.max(.0004, o[(k + 2) % 3]), m, s: Math.sign(dd[k]) || 1 };
  };
  for (const g of grid.values()) for (let x = 0; x < g.length; x++) for (let y = x + 1; y < g.length; y++) {
    const i = Math.min(g[x], g[y]), j = Math.max(g[x], g[y]), k = i * P.length + j; if (seen.has(k)) continue; seen.add(k); const a = P[i], b = P[j], h = box[i], f = box[j];
    if (Math.abs(a.at.x - b.at.x) > h[0] + f[0] || Math.abs(a.at.y - b.at.y) > h[1] + f[1] || Math.abs(a.at.z - b.at.z) > h[2] + f[2]) continue;
    const u = look(a, b), v = u && look(b, a); if (!v) continue; const w = u.A <= v.A ? [a, u, 1] : [b, v, -1], n = V(); n[w[1].k === 0 ? 'x' : w[1].k === 1 ? 'y' : 'z'] = w[1].s * w[2]; qrot(n, w[0].q, n); c.x = w[1].m[0]; c.y = w[1].m[1]; c.z = w[1].m[2]; const p = V(); add(p, qrot(p, w[0].q, c), w[0].at); out.push([i, j, p, n, w[1].A]);
  }
  return out;
}
// What a joint holds, in newtons: by contact area, but a thin board or sheet tears off its nails long before that.
const grip = p => (p.mat.style === 'dent' ? 3e5 : p.mat.style === 'tear' ? 4e5 : p.mat.style === 'chunk' ? 5e4 : 6e4) * Math.min(...p.size);
export const strengthOf = (a, b, area, type) => clamp(Math.min(bondOf(a.mat, b.mat) * 1e6 * Math.min(area, .05), grip(a), grip(b)) * (type === 'weld' ? 4 : JOIN[type] ?? 1), type === 'rest' ? 10 : 60, 4e5);

// ---------------------------------------------------------------- reading a blueprint (once each)
const ready = new WeakMap();
export function prepare(bp) {
  let r = ready.get(bp); if (r) return r; const by = {};
  const P = (bp.parts || []).map((p, i) => { if (!SHAPES[p.shape]) throw Error(`${bp.id || 'thing'}: there is no shape "${p.shape}"`); const mat = MATERIALS[p.mat || 'wood'] || MATERIALS.wood, size = p.size.length === 1 ? [p.size[0], p.size[0], p.size[0]] : p.size, m = measure(p.shape, size); if (p.id) by[p.id] = i; return { i, id: p.id || '', shape: p.shape, size, at: V(...(p.at || [0, 0, 0])), q: p.q ? { x: p.q[0], y: p.q[1], z: p.q[2], w: p.q[3] } : qeuler(Q(), p.rot || [0, 0, 0]), bend: p.bend, mat, color: p.color || mat.tint ? dye(mat, p.color || mat.tint) : null, tags: p.tags ? new Set(p.tags) : null, model: p.model || null, anchor: !!p.anchor, ...m, mass: p.mass || m.vol * mat.density, rust: p.rust, dirt: p.dirt, label: p.label, seed: p.seed, char: p.char || 0 }; });
  const bonds = [], links = [], find = k => typeof k === 'number' ? k : by[k], had = new Set(), key = (a, b) => Math.min(a, b) * 1e5 + Math.max(a, b);
  if (Array.isArray(bp.joints)) for (const j of bp.joints) {
    const a = find(j.a), b = find(j.b); if (!P[a] || !P[b]) continue; const type = j.type || 'nail'; had.add(key(a, b)); if (LINKS.has(type)) { links.push({ a, b, type, axis: AXES[j.axis] || j.axis || [0, 1, 0], at: j.at || null, limit: j.limit || null, length: j.length, strength: j.strength || 0, motor: j.motor || 0 }); continue; }
    const c = contacts([P[a], P[b]], .4)[0], mid = scl(V(), add(V(), P[a].at, P[b].at), .5), area = Math.max(c?.[4] || .004, .002); bonds.push([a, b, type, j.at ? V(...j.at) : c?.[2] || mid, c?.[3] || V(0, 1), area, j.strength || strengthOf(P[a], P[b], area, type)]);
  }
  const lone = new Set(), split = new Set(); for (const [a, b] of bp.apart || []) if (b === null) lone.add(by[a]); else split.add(key(by[a], by[b]));   // parts that touch but are not joined
  if (bp.packed) bonds.push(...bp.packed.bonds); else if (!Array.isArray(bp.joints) || bp.autoJoin) for (const [i, j, p, n, A] of contacts(P)) if (!had.has(key(i, j)) && !lone.has(i) && !lone.has(j) && !split.has(key(i, j))) bonds.push([i, j, 'auto', p, n, A, strengthOf(P[i], P[j], A, 'auto')]);
  let low = 1e9; for (const p of P) low = Math.min(low, p.at.y - halfY(p.q, p.size)); const sunk = (bp.place && bp.place.on !== 'any' || bp.anchored) && low < -.04 && low > -1.2; const said = (bp.raw?.apart || []).flatMap(x => Array.isArray(x) && x.length > 1 && x[1] !== null ? [] : [Array.isArray(x) ? x[0] : x]), loose = said.length ? new Set(said.map(k => by[k]).filter(i => i !== undefined)) : null; r = { P, bonds, links, loose, low: !P.length || sunk ? 0 : low, sunk: sunk ? -low : 0 }; ready.set(bp, r); return r;                      // (posts drawn below zero stay below the ground)
}

// A set that also gives itself as a list, copied only when it has changed (asked for thousands of times a second in a big fire).
// SPEED: a Pile also knows who lies where: cells of 16 m, each with the balls that reach into it (a metre wider than they are, so that small movements need no new entry). A ray or a question looks only into the cells it crosses.
const CS = 16, CN = 192, CH = CN * CS / 2, col = v => v < -CH ? 0 : v >= CH ? CN - 1 : (v + CH) / CS | 0;
class Pile extends Set {
  l = null; cells = new Array(CN * CN);
  add(b) { this.l = null; if (b.pile !== this) { unseat(b); b.pile = this; } seat(b); return super.add(b); } delete(b) { this.l = null; if (b.pile === this) { unseat(b); b.pile = null; } return super.delete(b); } clear() { this.l = null; super.clear(); this.cells.fill(undefined); } list() { return this.l ||= [...this]; }
  // the cells around a point
  about(x, z, r, fn) { const C = this.cells, st = ++stampP, i1 = col(x + r), j1 = col(z + r); for (let j = col(z - r); j <= j1; j++) for (let i = col(x - r); i <= i1; i++) { const l = C[j * CN + i]; if (l) for (let k = 0; k < l.length; k++) { const b = l[k]; if (b.pst !== st) { b.pst = st; fn(b); } } } }
  // does the ray meet the ball of anything here?
  meets(ox, oy, oz, dx, dy, dz, max) {
    const C = this.cells; let i = col(ox), j = col(oz); const i1 = col(ox + dx * max), j1 = col(oz + dz * max), si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1, ax = i === i1 ? 1e9 : Math.abs(CS / dx), az = j === j1 ? 1e9 : Math.abs(CS / dz); let tx = i === i1 ? 1e9 : ((i + (si > 0 ? 1 : 0)) * CS - CH - ox) / dx, tz = j === j1 ? 1e9 : ((j + (sj > 0 ? 1 : 0)) * CS - CH - oz) / dz;
    for (let n = 0; n < CN * 2; n++) { const l = C[j * CN + i]; if (l) for (let k = 0; k < l.length; k++) { const b = l[k], c = b.c, x = c.x - ox, y = c.y - oy, z = c.z - oz, q = x * dx + y * dy + z * dz, s = q < 0 ? 0 : q > max ? max : q, X = x - dx * s, Y = y - dy * s, Z = z - dz * s; if (X * X + Y * Y + Z * Z < b.rad * b.rad) return true; }
      if (i === i1 && j === j1) return false; if (tx < tz) { i += si; tx = i === i1 ? 1e9 : tx + ax; } else { j += sj; tz = j === j1 ? 1e9 : tz + az; } if (i < 0 || j < 0 || i >= CN || j >= CN) return false; }
    return false;
  }
}
let stampP = 0;
function unseat(b) { const L = b.seat, C = b.pile?.cells; if (!L || !C) return; for (const k of L) { const l = C[k], i = l ? l.indexOf(b) : -1; if (i >= 0) { l[i] = l[l.length - 1]; l.pop(); } } b.seat = null; }
function seat(b) { const C = b.pile?.cells; if (!C) return; const x = b.c.x, z = b.c.z, r = b.rad + 1, i0 = col(x - r), i1 = col(x + r), j0 = col(z - r), j1 = col(z + r), key = i0 + CN * (j0 + CN * (i1 - i0 + CN * (j1 - j0))); b.sx = x; b.sz = z; b.sr = b.rad; if (b.seat && b.skey === key) return; unseat(b); b.skey = key; const L = b.seat = []; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * CN + i; (C[k] ||= []).push(b); L.push(k); } }
const reseat = b => { if (Math.abs(b.c.x - b.sx) > .7 || Math.abs(b.c.z - b.sz) > .7 || b.rad > b.sr + .2) seat(b); };
const AXES = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
export function createThings(M) {
  const { phys } = M, { R, world, owner: own, GROUPS } = phys, things = new Map(), bodies = new Pile(), statics = new Pile(), veils = new Set(), dirty = new Set(), falling = [], rand = Math.random, S = M.stats, H = M.height; let uid = 1;
  const FORCE = R.ActiveEvents.CONTACT_FORCE_EVENTS;

  // ---------------------------------------------------------------- bodies
  function measureBody(b) {                                          // mass, middle and reach
    let m = 0, x = 0, y = 0, z = 0, r = 0; for (const p of b.parts) { const w = p.mass + p.liq; m += w; x += p.lp.x * w; y += p.lp.y * w; z += p.lp.z * w; } m = m || 1; b.mass = m; const c = b.lc; c.x = x / m; c.y = y / m; c.z = z / m;
    for (const p of b.parts) r = Math.max(r, Math.hypot(p.lp.x - c.x, p.lp.y - c.y, p.lp.z - c.z) + Math.hypot(...p.size) / 2); b.rad = r; add(b.c, qrot(b.c, b.q, c), b.p); reseat(b); return b;
  }
  const surface = (c, m) => c.setFriction(m.fric).setRestitution(m.bounce * .6), level = b => b.touchy ? 1 : Math.max(24, b.mass * 62);
  function solidPart(p, b) {                                          // a collider of its own
    if (p.shape === 'cloth') { veils.add(p); return; } const out = b.fixed && p.framed !== b, c = surface(collider(R, p, out ? wpos(p, T1) : p.lp, out ? wquat(p, Q1) : p.lq, b.fixed ? 1 : .985), p.mat).setCollisionGroups(b.fixed ? GROUPS.static : b.small ? GROUPS.debris : GROUPS.thing);
    if (!b.fixed) c.setMass(Math.max(.02, p.mass + p.liq)); if (!b.fixed || b.touchy) c.setActiveEvents(FORCE).setContactForceEventThreshold(level(b)); p.col = phys.make(c, out ? undefined : b.fixed ? pinOf(b) : b.rb, p);
  }
  function fitColliders(b) {                                          // few parts: one collider each; big pieces: one box, or their biggest parts
    const P = b.parts, wreck = !!P[0]?.thing?.debris && !b.touchy; if (P.length <= (wreck ? 3 : 10) || P.length <= 60 && P[0].thing && !P[0].thing.debris) { for (const p of P) solidPart(p, b); return; }
    let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9, vol = 0; for (const p of P) { const q = p.lq, ex = halfX(q, p.size), ey = halfY(q, p.size), ez = halfZ(q, p.size); x0 = Math.min(x0, p.lp.x - ex); x1 = Math.max(x1, p.lp.x + ex); y0 = Math.min(y0, p.lp.y - ey); y1 = Math.max(y1, p.lp.y + ey); z0 = Math.min(z0, p.lp.z - ez); z1 = Math.max(z1, p.lp.z + ez); vol += p.vol; }
    const w = x1 - x0, h = y1 - y0, d = z1 - z0, mat = P.reduce((a, p) => p.mass > a.mass ? p : a).mat;
    if (Math.min(w, h, d) < .55 || vol / (w * h * d) > .2) { const c = R.ColliderDesc.cuboid(Math.max(.01, w * .485), Math.max(.01, h * .485), Math.max(.01, d * .485)).setTranslation((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); surface(c, mat).setCollisionGroups(GROUPS.thing).setMass(b.mass).setActiveEvents(FORCE).setContactForceEventThreshold(level(b)); b.cols = [phys.make(c, b.rb, b)]; }
    else { const big = P.slice().sort((a, c) => c.vol - a.vol).slice(0, wreck ? 6 : 10), k = b.mass / big.reduce((s, p) => s + p.mass, 0); b.cols = []; for (const p of big) { solidPart(p, b); p.col?.setMass(p.mass * k); } }
  }
  function dropColliders(b) { for (const p of b.parts) if (p.col) { phys.drop(p.col, false); p.col = null; } if (b.cols) { for (const c of b.cols) phys.drop(c, false); b.cols = null; } }
  function makeBody(parts, p, q, o = {}) {
    const b = new Body(!!o.fixed); set(b.p, p); setq(b.q, q); set(b.pp, p); setq(b.pq, q); b.parts = parts.slice(); b.born = b.still = M.clock; b.small = !!o.small; b.touchy = !!o.touchy; for (const x of parts) x.body = b; measureBody(b);
    if (b.fixed) { statics.add(b); for (const x of parts) solidPart(x, b); return b; }
    let thin = 0; for (const x of parts) thin += x.area; const k = b.thin = thin / b.mass; b.rb = phys.body(R.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation(q).setLinearDamping(clamp(k * .05, .02, 2.5)).setAngularDamping(clamp(.35 + k * .1, .35, 3)));
    if (o.vel) b.rb.setLinvel(o.vel, true); if (o.spin) b.rb.setAngvel(o.spin, true); fitColliders(b); bodies.add(b); b.awake = true; if (o.vel) set(b.v, o.vel); phys.need(b.c.x, b.c.z, b.rad + 1); return b;
  }
  // Rapier leaves sleepers asleep when what they lay on is taken away. Wake what touches this body, or this part of it.
  const rouse = (c, r) => { for (const o of bodies) if (!o.awake && o.rb && !o.parts[0]?.thing?.held && dist2(o.c, c) < (o.rad + r + .06) ** 2) { o.rb.wakeUp(); o.awake = true; o.slow = 0; } };
  function dropBody(b) { if (b.gone) return; b.gone = true; if (bodies.size > 1) rouse(b.c, b.rad); if (b.fixed) { for (const p of b.parts) if (p.col) phys.drop(p.col, true); M.changed(b.c.x, b.c.z, b.rad); } if (b.rb) { phys.dropBody(b.rb); b.rb = null; } if (b.pin) { phys.dropBody(b.pin); b.pin = null; } for (const p of b.parts) p.col = null; b.cols = null; bodies.delete(b); statics.delete(b); dirty.delete(b); M.stress?.forget(b); }

  // ---------------------------------------------------------------- links: hinges, slides, ropes, wires
  const nail = b => phys.body(R.RigidBodyDesc.fixed().setTranslation(b.p.x, b.p.y, b.p.z).setRotation(b.q)), frameOf = b => b.rb || (b.rb = nail(b)), pinOf = b => b.pin || (b.pin = nail(b));   // something fixed to hang on, made only when needed; the pin carries what a joint holds (see framed)
  function link(l) {                                                // (re)make the joint between the bodies its parts are in now
    unlink(l); const a = l.a.body, b = l.b.body; if (l.cut || !a || !b || a === b) return; const at = b => b.fixed && MOVES.has(l.type) ? pinOf(b) : frameOf(b), A = at(a), B = at(b), pa = V(), pb = V(), J = R.JointData; add(pa, qrot(pa, l.a.lq, l.pa), l.a.lp); add(pb, qrot(pb, l.b.lq, l.pb), l.b.lp); let d;
    if (l.type === 'rope' || l.type === 'wire') d = J.rope(Math.max(.05, l.length), pa, pb); else if (l.type === 'spring') d = J.spring(l.length, l.strength || 2000, 60, pa, pb); else if (l.type === 'ball') d = J.spherical(pa, pb);
    else { const xa = qrot(V(), l.a.lq, l.xa), xb = qrot(V(), l.b.lq, l.xb); d = l.type === 'hinge' ? J.revoluteWithAxes(pa, pb, xa, xb) : J.prismatic(pa, pb, xa); if (l.limit) { const k = l.type === 'hinge' ? Math.PI / 180 : 1; d.limitsEnabled = true; d.limits = [l.limit[0] * k, l.limit[1] * k]; } }
    l.joint = world.createImpulseJoint(d, A, B, true); l.joint.setContactsEnabled((l.type === 'rope' || l.type === 'wire') && (a.fixed || b.fixed || !l.a.thing.links.some(k => MOVES.has(k.type) && k.joint && (k.a.body === a && k.b.body === b || k.a.body === b && k.b.body === a)))); if (MOVES.has(l.type)) { if (a.fixed) framed(l.a, a, b); if (b.fixed) framed(l.b, b, a); } if (l.type === 'hinge') { if (l.limit) l.joint.setLimits(l.limit[0] * Math.PI / 180, l.limit[1] * Math.PI / 180); /* Rapier forgets the limits given to a new hinge */ l.joint.configureMotorVelocity(l.speed || 0, l.motor || .6); } if (l.goal !== undefined) l.joint.configureMotorPosition(l.goal, l.stiff || 60, 12);
  }
  // What a joint holds does not rub against it. The engine leaves out contacts between two bodies that a joint joins, but the colliders of what is fixed hang on no body:
  // a runner that overlapped its rail stood still for ever. So the held part, and those of its neighbours that reach into the moving side from the start, go on a body of their own, the pin.
  function framed(p, b, o) { const box = x => ({ at: wpos(x, V()), q: wquat(x, Q()), size: x.size }), M0 = o.parts.length < 40 ? o.parts : o.parts.filter(x => x.links); for (const x of [p, ...p.bonds.map(q => q.other(p))]) { if (x.framed === b || x.body !== b || !x.col) continue; if (x !== p && !contacts([box(x), ...M0.map(box)], -.004).some(c => c[0] === 0)) continue; x.framed = b; phys.drop(x.col, false); x.col = null; solidPart(x, b); } }
  const unlink = l => { if (l.joint) { try { if (l.joint.isValid()) world.removeImpulseJoint(l.joint, true); } catch { /* went with its body */ } l.joint = null; } };
  function makeLink(thing, a, b, o) {                                // o: {type, p (world), pa?, pb?, axis?, limit?, length?, strength?, motor?}
    const l = { a, b, type: o.type, limit: o.limit || null, length: o.length ?? 1, strength: o.strength || 0, motor: o.motor || 0, joint: null, pa: V(), pb: V(), xa: V(), xb: V(), thing, id: o.id || null, holds: o.holds || 0, d: o.d || .01, mat: o.mat || null, tension: 0, goal: undefined, speed: 0, stiff: 0, cut: false, hot: 0, data: o.data || null }; if (o.rest) l.rest = { ...o.rest };
    const w = (p, at, out) => { sub(T1, at, wpos(p, T2)); qirot(out, wquat(p, Q1), T1); }; w(a, o.pa || o.p, l.pa); w(b, o.pb || o.p, l.pb); norm(T3, o.axis || V(0, 1)); qirot(l.xa, wquat(a, Q1), T3); qirot(l.xb, wquat(b, Q1), T3);
    (a.links ||= []).push(l); (b.links ||= []).push(l); thing?.links.push(l); if (l.type === 'rope' || l.type === 'wire') ropes.add(l); if (l.type === 'hinge' && l.limit) hinges.add(l); link(l); M.render?.link(l); if (l.type === 'wire') M.nets?.stale(); if (l.type === 'hinge' && !l.rest) M.lang?.hinge(a); return l;   /* an angle is counted from here */
  }
  // How hard each rope pulls, from what its ends do besides falling freely; more than it holds and it snaps.
  const ropes = new Set(), hinges = new Set(), ta = V(), tb = V(), u = V(); function pull() {
    for (const l of ropes) { const a = l.a.body, b = l.b.body; if (!a || !b || !(a.awake || b.awake)) continue; add(ta, qrot(ta, qmul(Q1, a.q, l.a.lq), l.pa), wpos(l.a, T1)); add(tb, qrot(tb, qmul(Q1, b.q, l.b.lq), l.pb), wpos(l.b, T1)); const d = Math.sqrt(dist2(ta, tb)) || 1e-6; l.span = d; let t = 0; if (d > l.length * .97) { scl(u, sub(u, tb, ta), 1 / d); const side = (b, s) => b.fixed || b.gone || !b.v0 ? 1e9 : b.mass * (((b.v.x - b.v0.x) / STEP) * u.x + ((b.v.y - b.v0.y) / STEP + 9.81) * u.y + ((b.v.z - b.v0.z) / STEP) * u.z) * s; const x = side(a, 1), y = side(b, -1); t = Math.max(0, x > 9e8 ? y : y > 9e8 ? x : Math.min(x, y)); if (t > 9e8) t = 0; } l.tension += (t - l.tension) * .3; if (l.holds && l.tension > l.holds) { const o = l.thing || l.a.thing; M.fx?.snap?.(tb); cutLink(l); if (o) M.emit(o, 'snap', null, { name: l.id }); } }
  }
  function cutLink(l) { if (l.cut) return; ropes.delete(l); hinges.delete(l); l.cut = true; unlink(l); for (const p of [l.a, l.b]) if (p.links) p.links = p.links.filter(q => q !== l); if (l.thing) l.thing.links = l.thing.links.filter(q => q !== l); M.render?.unlink(l); if (l.type === 'wire') M.nets?.stale(); }

  // ---------------------------------------------------------------- making and removing things
  function spawn(bp, o = {}) {
    const name = bp; if (typeof bp === 'string') bp = M.data.blueprint(bp); if (!bp?.parts?.length) { M.warn(`nothing to spawn called "${typeof name === 'string' ? name : bp?.id}"`); return null; }
    const pre = prepare(bp), t = new Thing(o.uid || uid++, bp), q = o.q ? setq(Q(), o.q) : qyaw(Q(), o.yaw || 0), p = V(o.x || 0, 0, o.z || 0), fixed = o.anchored ?? !!bp.anchored; if (o.uid) uid = Math.max(uid, o.uid + 1);
    if (o.state) Object.assign(t.state, o.state); t.by = o.by || null; t.mod = bp.mod || null; t.born = M.clock + t.uid * 1e-7; p.y = o.y ?? H(p.x, p.z) - pre.low + (o.up || 0) + (fixed ? 0 : .012); t.anchored = fixed; const seed = o.seed ?? rand();
    const P = t.parts = pre.P.map(m => { const x = new Part(m); x.thing = t; x.src = m.i; set(x.lp, m.at); setq(x.lq, m.q); if (m.seed === undefined) x.seed = (hash(bp.id + m.i) % 997 / 997 + seed) % 1; x.wet = o.wet || 0; x.char = m.char; x.bend = m.bend; return x; });
    for (const [a, b, type, at, n, A, str] of pre.bonds) { const k = new Bond(P[a], P[b], type, set(V(), at), n, A, str); P[a].bonds.push(k); P[b].bonds.push(k); t.bonds.push(k); }
    if (P.some(x => HOLDS.has(x.shape))) t.state.litres ??= 0; tagUp(t); fillUp(t); M.rules?.attach(t);
    if (fixed) stand(P, pre, bp, p, q);
    if (!pre.links.length && !bp.lines?.length && !pre.loose) makeBody(P, p, q, { fixed, vel: o.vel, spin: o.spin, touchy: t.touchy });
    else {                                                          // several bodies held by hinges and ropes
      for (const c of clusters(P)) makeBody(c, p, q, { fixed: fixed && c.some(x => x.anchor), vel: o.vel, spin: o.spin, touchy: t.touchy });
      for (const l of pre.links) { const c = l.at ? V(...l.at) : contacts([pre.P[l.a], pre.P[l.b]], .5)[0]?.[2] || pre.P[l.b].at, w = V(); add(w, qrot(w, q, c), p); makeLink(t, P[l.a], P[l.b], { type: l.type, p: w, axis: qrot(V(), q, V(...l.axis)), limit: l.limit, length: l.length, strength: l.strength, motor: l.motor }); }
    }
    const ends = []; if (bp.lines) for (const l of bp.lines) { const a = t.at(l.a), b = t.at(l.b), w = v => add(V(), qrot(V(), q, V(...v)), p); if (!a?.body || !b?.body) { ends.push([l, l.pa && w(l.pa), l.pb && w(l.pb), a, b]); continue; } const k = makeLink(t, a, b, { type: l.mat === 'wire' ? 'wire' : 'rope', p: w(l.pa), pa: w(l.pa), pb: w(l.pb), length: l.length * 1.002 }); k.id = l.id; k.holds = l.holds || 0; k.d = l.d; k.mat = l.mat; k.data = l.data || null; }
    if (bp.motors) { t.motors = Object.fromEntries(Object.entries(bp.motors).map(([k, m]) => [k, { ...m, now: 0, done: false }])); M.fit?.watch(t); }
    if (bp.packed?.rest && fixed) M.stress?.adopt(t, bp.packed.rest); things.set(t.uid, t); S.things = things.size; M.render?.add(t); M.soft?.add(t); M.nets?.stale(); if (fixed) M.changed(p.x, p.z, t.main.rad); for (const [l, pa, pb, a, b] of ends) M.rope?.(a ? { of: a, at: pa } : M.lineEnd(pa), b ? { of: b, at: pb } : M.lineEnd(pb), { id: l.id, type: l.mat === 'wire' ? 'wire' : 'rope', mat: l.mat, d: l.d, holds: l.holds, length: l.length && l.length * 1.002, owner: t, data: l.data }); if (!o.quiet) M.emit(t, 'spawn', null, null); return t;
  }
  // What holds a placed thing to the ground: each part within 7 cm of it. Not what is said to be loose (apart), not the moving side of a joint, and not what hangs on a line
  // just above the ground, as long as something else stands: a gate leaf, a log in a trap, a weight on a rope have to come free.
  function stand(P, pre, bp, p, q) {
    const free = new Set(pre.loose || []); if (pre.links.length || bp.lines?.length) { const C = clusters(P), of = new Map(); C.forEach(c => c.forEach(x => of.set(x, c))); for (const l of pre.links) { const A = of.get(P[l.a]), B = of.get(P[l.b]); if (MOVES.has(l.type) && A !== B) (!bp.raw && B.length < A.length ? B : A).forEach(x => free.add(P.indexOf(x))); }   /* (what structure.js builds names the post first) */ for (const l of bp.lines || []) for (const k of ['a', 'b']) { const x = P.find(y => y.id === l[k]), c = x && of.get(x); if (c && Math.min(...c.map(y => { const m = pre.P[P.indexOf(y)]; return m.at.y - halfY(m.q, m.size); })) - Math.max(0, pre.low) > .015) c.forEach(y => free.add(P.indexOf(y))); } }
    const down = i => { const m = pre.P[i]; qrot(T1, q, m.at); return p.y + T1.y - halfY(qmul(Q1, q, m.q), m.size) < H(p.x + T1.x, p.z + T1.z) + .07; }; let any = false; P.forEach((x, i) => { if (pre.P[i].anchor || !bp.anchorsOnly && !free.has(i) && down(i)) x.anchor = any = true; }); if (any) return;
    const L = P.filter((x, i) => !free.has(i)); (L.length ? L : P).reduce((a, b) => b.lp.y < a.lp.y ? b : a).anchor = true;
  }
  // Liquid lies in the thing's cans, bottles and buckets and weighs there.
  function fillUp(t) { const l = t.state.litres; if (l === undefined) return; const C = t.parts.filter(p => p.body !== undefined && (HOLDS.has(p.shape) || p.shape === 'crate' && !t.parts.some(q => HOLDS.has(q.shape)))), k = (MATERIALS[t.state.liquid]?.density || 1000) / 1000; let v = 0; for (const p of C) v += p.vol / SHAPES[p.shape].fill; for (const p of C) { p.liq = l * k * (p.vol / SHAPES[p.shape].fill) / v; if (p.body && !p.body.fixed && p.col) p.col.setMass(Math.max(.02, p.mass + p.liq)); } }
  function fill(t, litres, liquid) { t.state.litres = Math.max(0, litres); if (liquid) t.state.liquid = liquid; fillUp(t); for (const b of new Set(t.parts.map(p => p.body))) if (b?.rb && !b.fixed) { measureBody(b); b.rb.recomputeMassPropertiesFromColliders(); } }
  const room = t => { let v = 0; for (const p of t.parts) if (HOLDS.has(p.shape)) v += p.vol / SHAPES[p.shape].fill * .785 * 920; return t.bp.holdsLitres || v; };
  // Other stuff, same shape: weight, strength and what burns follow the new material.
  function recast(P, m) { const B = new Set(), S0 = new Set(); for (const p of P) { if (p.gone || !p.body) continue; const k = p.hp / p.hp0; p.mass *= m.density / p.mat.density; if (p.mass0) p.mass0 *= m.density / p.mat.density; p.hp0 = Math.max(1.5, m.strength * p.mass); p.hp = p.hp0 * k; p.mat = m; p.color = m.tint ? dye(m, m.tint) : null; if (!m.ignite) p.fire = 0; if (p.col) { p.col.setFriction(m.fric); p.col.setRestitution(m.bounce * .6); } for (const b of p.bonds) b.S = Math.min(b.S, strengthOf(b.a, b.b, b.area, b.type)); B.add(p.body); S0.add(p.thing); M.render?.changed(p); } for (const b of B) { if (!b.fixed) { if (b.cols && b.parts.length <= 10) { dropColliders(b); fitColliders(b); } else for (const p of b.parts) p.col?.setMass(Math.max(.02, p.mass + p.liq)); measureBody(b); b.rb.recomputeMassPropertiesFromColliders(); b.rb.wakeUp(); } touch(b); } for (const t of S0) tagUp(t); }
  // Put together again exactly as saved (world.js writes the rows).
  function rebuild(e, bp) {
    const t = new Thing(e.uid, bp); uid = Math.max(uid, e.uid + 1); t.name = e.name; t.state = structuredClone(e.state || {}); t.debris = !!e.debris; t.made = !!e.made; t.anchored = !!e.fixed; for (const g of e.tags || []) t.tags.add(g); const sets = e.bodies.map(() => []);
    t.parts = e.parts.map(r => { const [bi, x, y, z, qx, qy, qz, qw, id, shape, size, mat, hp, left, char, wet, ends, dents, anchor, seed, color, tags, rust, dirt, fire, temp, kg, src] = r, m = measure(shape, size), M0 = MATERIALS[mat], p = new Part({ id, shape, size, mat: M0, ...m, mass: kg ?? m.vol * M0.density * left, color: color || null, tags: tags ? new Set(tags) : null, ends, seed, rust, dirt }); p.thing = t; if (src >= 0) p.src = src; if (kg && left > .02) p.mass0 = kg / left; set(p.lp, V(x, y, z)); setq(p.lq, Q(qx, qy, qz, qw)); p.left = left; p.char = char; p.wet = wet; p.dents = dents; p.anchor = !!anchor; p.hp0 = Math.max(1.5, M0.strength * (kg && left > .02 ? kg / left : m.vol * M0.density)); p.hp = hp * p.hp0; p.temp = temp; p.wasFire = fire; sets[bi].push(p); return p; });
    for (const [a, b, type, px, py, pz, nx, ny, nz, area, S, hp] of e.bonds) { const k = new Bond(t.parts[a], t.parts[b], type, V(px, py, pz), V(nx, ny, nz), area, S); k.hp = hp; t.parts[a].bonds.push(k); t.parts[b].bonds.push(k); t.bonds.push(k); } tagUp(t); M.rules?.attach(t);
    sets.forEach((P, i) => { if (P.length) { const b = e.bodies[i]; makeBody(P, V(b[0], b[1], b[2]), Q(b[3], b[4], b[5], b[6]), { fixed: !!b[7], touchy: t.touchy, small: P.length === 1 && P[0].vol < .0016 }); } }); if (t.state.litres > 0) fill(t, t.state.litres); things.set(t.uid, t); S.things = things.size; M.render?.add(t); M.soft?.add(t); for (const p of t.parts) if (p.wasFire) M.fields?.caught(p, p.wasFire); if (e.held) hold(t, e.held); return t;
  }
  const tagsOf = bp => { const t = { tags: new Set(bp.tags || []), parts: prepare(bp).P }; tagUp(t); return t.tags; };
  function tagUp(t) {                                                // tags that follow from the parts
    let big = null, m = 0, any = false; for (const p of t.parts) { m += p.mass; if (!big || p.mass > big.mass) big = p; if (p.mat.burn) any = true; if (p.mat.id === 'battery') t.tags.add('battery'); if (HOLDS.has(p.shape)) t.tags.add('container'); if (p.tags) for (const g of p.tags) t.tags.add(g); }
    if (!big) return; t.mat = big.mat; for (const g of big.mat.tags) if (g !== 'flammable') t.tags.add(g); if (any) t.tags.add('flammable'); t.tags.add(m < 4 ? 'light' : m > 45 ? 'heavy' : 'medium'); if (t.parts.length === 1) t.tags.add(big.shape); if (Math.max(...big.size) > 1.4) t.tags.add('long');
  }
  function remove(t, quiet) {
    if (!t || t.gone) return; part(t); t.last = t.pos(V()); t.gone = true; if (!quiet) M.emit(t, 'leave', null, null); for (const l of t.links.slice()) cutLink(l); for (const p of t.parts) if (p.links) for (const l of p.links.slice()) cutLink(l);
    M.render?.remove(t); M.soft?.remove(t); M.fields?.forget(t); for (const b of new Set(t.parts.map(p => p.body))) if (b) dropBody(b); for (const p of t.parts) { p.gone = true; p.body = null; } M.rules?.detach(t); heldSet.delete(t); things.delete(t.uid); S.things = things.size; M.nets?.stale();
  }
  function clusters(P) {                                              // parts that hang together through unbroken bonds
    const st = ++stampN, out = []; for (const p of P) p.stamp = -st;
    for (const s of P) { if (s.stamp !== -st) continue; const c = [s]; s.stamp = st; for (let i = 0; i < c.length; i++) for (const b of c[i].bonds) { const o = b.a === c[i] ? b.b : b.a; if (o.stamp === -st) { o.stamp = st; c.push(o); } } out.push(c); } return out;
  }

  // ---------------------------------------------------------------- coming apart
  const tiny = p => p.vol < .0016 || S.awake + S.fresh > M.limits.awake * .4 && Math.min(...p.size) < .036;       // while much is moving, single boards and sheets pass through one another (not through beams, walls, ground or cars)
  const loosened = new Set(), order = () => { for (const t of loosened) if (!t.gone) t.bonds = t.bonds.filter(b => !b.broken && b.a.thing === t && b.b.thing === t); loosened.clear(); };
  const touch = b => { if (b && !b.gone) { b.dirty = true; dirty.add(b); } };
  const unhook = (p, b) => { const i = p.bonds.indexOf(b); if (i >= 0) p.bonds.splice(i, 1); touch(p.body); };
  function breakBond(b, loud) { if (b.broken) return; b.broken = true; M.stress?.cut(b); if (loud !== false && b.a.body) { add(T1, qrot(T1, b.a.body.q, b.p), b.a.body.p); M.fx?.crack(T1, b.a.mat, b.S); } unhook(b.a, b); unhook(b.b, b); S.bonds++; }
  // Cut free: these parts of body `from` move on their own from now on. A thing that comes away whole stays itself; a piece of one becomes a new thing.
  function detach(parts, from, o = {}) {
    const rb = from.fixed ? null : from.rb; let m = 0; const c = V(); for (const p of parts) { m += p.mass; mad(c, c, p.lp, p.mass); } scl(c, c, 1 / (m || 1)); const at = V(); add(at, qrot(at, from.q, c), from.p); const st = ++stampN, by = new Map(); for (const p of parts) { p.stamp = st; const L = by.get(p.thing); if (L) L.push(p); else by.set(p.thing, [p]); }
    from.parts = from.parts.filter(p => p.stamp !== st); if (from.grid && (from.left = (from.left || 0) + parts.length) > 300) { from.grid = null; from.left = 0; } for (const p of parts) if (p.col) { phys.drop(p.col, true); p.col = null; } const B = new Set(); for (const p of parts) for (const b of p.bonds) B.add(b); for (const b of B) sub(b.p, b.p, c); let first = null;
    for (const [t0, L] of by) {
      let t = t0; const tied = L.length < t0.parts.length && t0.links.some(l => !l.cut && (l.a.stamp === st) !== (l.b.stamp === st)); if (L.length < t0.parts.length && !o.keep && !tied) {   /* a part that still hangs on its own thing's ropes or hinges stays part of it */ t = new Thing(uid++, scrap(L)); t.debris = true; t.by = t0.by; things.set(t.uid, t); t0.parts = t0.parts.filter(p => p.stamp !== st); const S0 = new Set(L), B0 = new Set(); for (const p of L) for (const b of p.bonds) if (!b.broken && S0.has(b.a) && S0.has(b.b)) B0.add(b); t.bonds = [...B0]; loosened.add(t0);   /* its own list of joints is put in order once, at the end of the step */ t.parts = L; for (const p of L) p.thing = t; for (const l of t0.links.slice()) if (S0.has(l.a) && S0.has(l.b)) { t0.links.splice(t0.links.indexOf(l), 1); l.thing = t; t.links.push(l); } tagUp(t); } else if (L.length === t0.parts.length) t.anchored = false; first ||= t;
    }
    let vel, spin; if (rb) { vel = rb.velocityAtPoint(at); spin = rb.angvel(); } if (o.vel) vel = V(o.vel.x, o.vel.y || 0, o.vel.z); if (o.kick) vel = add(V(), vel || ZERO, o.kick); for (const p of parts) { sub(p.lp, p.lp, c); p.anchor = false; }
    const nb = makeBody(parts, at, from.q, { vel: vel || V(0, -.05), spin: o.spin || spin, small: parts.length === 1 && tiny(parts[0]), touchy: first.touchy }); for (const p of parts) if (p.links) for (const l of p.links) link(l); if (from.fixed) { M.changed(at.x, at.z, Math.max(1, nb.rad)); rouse(at, nb.rad); } M.render?.moved(parts); S.things = things.size; return first;
  }
  // Take a thing out of a body it shares with others.
  function part(t) { const st = new Set(t.parts); for (const b of new Set(t.parts.map(p => p.body))) if (b && b.parts.some(p => !st.has(p))) { const L = b.parts.filter(p => st.has(p)); for (const p of L) for (const q of p.bonds.slice()) if (!st.has(q.other(p))) breakBond(q, false); detach(L, b, { keep: true }); touch(b); } }
  // The place where two parts touch, or the middle of the gap between them. (The middle of their middles lay half a metre off: a hook on a wall hung on a long lever and fell off at once.)
  const inside = (p, v) => { sub(T4, v, wpos(p, T3)); qirot(T4, wquat(p, Q2), T4); const s = p.size; T4.x = clamp(T4.x, -s[0] / 2, s[0] / 2); T4.y = clamp(T4.y, -s[1] / 2, s[1] / 2); T4.z = clamp(T4.z, -s[2] / 2, s[2] / 2); qrot(T4, Q2, T4); return add(V(), T4, T3); };
  function between(a, b) { let u = wpos(b, V()), w = u; for (let i = 0; i < 5; i++) { u = inside(a, w); w = inside(b, u); } return scl(V(), add(V(), u, w), .5); }
  // Make two parts one body: nailed, welded, lashed. Both things keep their names.
  function join(pa, pb, o = {}) {
    if (!pa?.body || !pb?.body) return null; let A = pa.body, B = pb.body; const at = o.at || between(pa, pb), type = o.type || 'lash'; if (LINKS.has(type)) return makeLink(pa.thing, pa, pb, { ...o, type, p: at });
    if (A !== B) { if (B.fixed && !A.fixed || !B.fixed && !A.fixed && B.mass > A.mass) { const t = A; A = B; B = t; } if (B.fixed) return null; const L = B.parts.slice(), qi = qinv(Q(), A.q), dq = qmul(Q(), qi, B.q), dp = qirot(V(), A.q, sub(V(), B.p, A.p)), J = new Set(L.flatMap(x => x.links || [])); J.forEach(unlink); phys.dropBody(B.rb); B.rb = null; B.gone = true; B.cols = null; bodies.delete(B); dirty.delete(B); const bonds = new Set(L.flatMap(p => p.bonds)); for (const b of bonds) add(b.p, qrot(b.p, dq, b.p), dp);
      for (const p of L) { add(p.lp, qrot(p.lp, dq, p.lp), dp); qmul(p.lq, dq, p.lq); p.body = A; p.col = null; A.parts.push(p); if (A.fixed) solidPart(p, A); } A.grid = null; if (!A.fixed) { dropColliders(A); fitColliders(A); measureBody(A); A.rb.recomputeMassPropertiesFromColliders(); A.rb.wakeUp(); } else { measureBody(A); M.changed(at.x, at.z, 1); } J.forEach(link); for (const p of L) { if (p.thing.held && !pa.thing.held) p.thing.held = null; } M.render?.moved(L); }
    const n = norm(V(), sub(V(), wpos(pb, V()), wpos(pa, T4))), k = new Bond(pa, pb, type, qirot(V(), A.q, sub(V(), at, A.p)), qirot(V(), A.q, n), .004, o.strength || strengthOf(pa, pb, o.area || .004, type)); pa.bonds.push(k); pb.bonds.push(k); pa.thing.bonds.push(k); if (A.fixed) M.stress?.touch(A, null, k); return k;
  }
  const kinds = new Map(), many = {}; function scrap(parts) {           // a made-up blueprint for what came off, shared by everything alike
    if (parts.length > 1) return many.x ||= { id: 'wreckage', name: 'Wreckage', desc: 'Parts still holding together', tags: ['debris'], parts: [], carry: 'drag' };
    const p = parts[0], long = p.size[p.axis] > .75, m = p.mat, wood = m.tags.has('wood'), k = SHAPES[p.shape].round === 1 && wood ? Math.min(...p.size) > .09 ? 'log' : 'stick' : ['box', 'plate'].includes(p.shape) && wood ? long ? 'beam' : 'block' : p.shape, w = p.mass < 12 ? 'hand' : p.mass < 32 ? 'two' : p.mass < 90 ? 'drag' : 'no', key = `${k}|${m.id}|${long}|${w}`; let s = kinds.get(key); if (s) return s;
    const good = long || !['plank', 'beam', 'log', 'stick'].includes(k); s = { id: good ? k : k + '_piece', name: ((wood ? '' : m.name + ' ') + k + (good ? '' : ' piece')).replace(/^./, c => c.toUpperCase()), tags: ['debris', k, ...(good ? [] : ['short'])], parts: [], carry: w }; kinds.set(key, s); return s;
  }
  const massOf = c => { let m = 0; for (const p of c) m += p.mass; return m; };
  function resolve(b) {                                              // look at a body again after something in it gave way
    b.dirty = false; if (b.gone) return; if (!b.parts.length) return dropBody(b);
    if (b.fixed) { for (let i = falling.length; i--;) if (falling[i].b === b) falling.splice(i, 1); if (M.stress && b.parts.length > 1) for (const c of M.stress.islands(b)) falling.push({ b, c }); else for (const c of clusters(b.parts)) if (!c.some(p => p.anchor)) falling.push({ b, c }); return; }
    const C = clusters(b.parts); if (C.length < 2) { measureBody(b); return; }
    C.sort((x, y) => massOf(y) - massOf(x)); const many = b.parts.length > 10; for (let i = 1; i < C.length; i++) detach(C[i], b); if (many) { dropColliders(b); fitColliders(b); } measureBody(b); b.rb.recomputeMassPropertiesFromColliders(); b.rb.wakeUp();
  }
  function fall(budget, whole) {                                            // big unsupported pieces come down as several chunks, a few per step
    const t0 = performance.now(); let n = 0; while (falling.length && n < budget && (!n || performance.now() - t0 < 2.5)) {
      const f = falling[0], b = f.b; f.c = b.gone ? [] : f.c.filter(p => p.body === b && !p.gone); if (!f.c.length || f.c.some(p => p.anchor)) { falling.shift(); continue; }
      if (f.c.length <= (whole ? 400 : 26) || f.c[0].thing.bp?.whole) { falling.shift(); n += f.c.length; for (const c of clusters(f.c)) detach(c, b); if (!b.parts.length) dropBody(b); continue; }
      // grow one chunk from the highest part along the strongest bonds, and tear it out
      const st = ++stampN, seed = f.c.reduce((a, p) => p.lp.y > a.lp.y ? p : a), want = whole ? 400 : f.c.length > 260 ? 34 + (rand() * 40 | 0) : f.c.length > 90 ? 18 + (rand() * 26 | 0) : 9 + (rand() * 14 | 0), g = [seed]; seed.stamp = st;
      for (let i = 0; i < g.length && g.length < want; i++) for (const q of g[i].bonds.slice().sort((x, y) => y.S - x.S)) { const o = q.other(g[i]); if (o.stamp !== st && dist2(o.lp, seed.lp) < (whole ? 260 : want > 33 ? 22 : want > 23 ? 12 : 7.5) && g.length < want) { o.stamp = st; g.push(o); } }
      const edge = new Set(); for (const p of g) for (const q of p.bonds) if (q.other(p).stamp !== st) edge.add(q); let k = 0; for (const q of edge) breakBond(q, k++ < 2); f.c = f.c.filter(p => p.stamp !== st); dirty.delete(b); n += g.length; detach(g, b);
      if (f.c.length) { const rest = clusters(f.c); if (rest.length > 1) { falling.shift(); for (const c of rest) falling.push({ b, c }); } }
    } return n;
  }

  // ---------------------------------------------------------------- damage
  // J joules into a part at world point `at`. Returns true if it broke.
  function damage(p, J, at, o = {}) {
    if (p.gone || !p.body || J <= 0) return false; const t = p.thing; p.hp -= J * (1 + p.char); if (J > Math.min(p.hp0 * .04, 40)) { M.emit(t, 'hit', o.other || null, { energy: J, part: p, by: o.by }); if (p.gone || !p.body) return true; }
    if (p.mat.style === 'dent' && J > p.hp0 * .02) dentAt(p, at, J / p.hp0); if (p.hp <= 0) return breakPart(p, 1 - p.hp / p.hp0, at, o); if (p.body.fixed && J > p.hp0 * .3) M.stress?.touch(p.body); M.render?.changed(p); return false;
  }
  const lt = V(), local = (p, at, o) => { wpos(p, T1); return qirot(o, wquat(p, Q1), sub(o, at || T1, T1)); };
  function dentAt(p, at, k) { local(p, at, lt); const d = p.dent ||= { x: 0, y: 0, z: 0, k: 0 }, w = d.k < .001 ? 1 : .5; d.x += (lt.x - d.x) * w; d.y += (lt.y - d.y) * w; d.z += (lt.z - d.z) * w; d.k = Math.min(1, d.k + clamp(k * .7, .03, .6)); }
  const bodyPoint = (b, l, o) => { qrot(o, b.q, l); return add(o, o, b.p); };
  function breakPart(p, k, at, o = {}) {
    if (p.gone || !p.body) return false; const t = p.thing, b = p.body; local(p, at, lt); const L = o.pieces || pieces(p, k, lt, rand);
    if (!L) { p.dents++; p.hp = p.hp0 * (.75 - .2 * p.dents); dentAt(p, at, .5); M.render?.changed(p); M.fx?.hit(at || wpos(p, V()), p.mat, k * 40); for (const q of p.bonds.slice()) if ((q.hp -= p.hp0 * .1) < 0) breakBond(q); touch(b); return false; }
    if (!L.length && p.mat.style === 'dent' && !o.quiet && (t.parts.length > 1 || t.host)) { S.broken++; p.dents = Math.max(3, p.dents); p.hp = p.hp0 * .3; dentAt(p, at, .9); M.render?.changed(p); M.fx?.hit(at || wpos(p, V()), p.mat, k * 40); M.emit(t, 'break', o.other || null, { part: p, by: o.by }); if (p.gone || !p.body) return true; if (t.host && t.parts.length === 1) M.fit.off(t); else loosen(p); return true; }
    const wp = wpos(p, V()), at0 = at ? set(V(), at) : wp, dir = o.dir, kick = o.speed ?? clamp(Math.sqrt(2 * Math.max(0, -p.hp) / p.mass) * .35, 0, 14); S.broken++; M.emit(t, 'break', o.other || null, { part: p, by: o.by }); if (p.gone || !p.body) return true; M.fx?.break(at0, p, k, dir);
    const held = [], loose = [], bonds = p.bonds.slice(), room = bodies.size < M.limits.bodies && S.awake + S.fresh < M.limits.awake;
    for (const q of L) {
      const m = measure(q.shape, q.size), x = new Part({ ...q, mat: p.mat, ...m, mass: Math.max(.004, m.vol * p.mat.density * p.left), color: p.color, tags: p.tags, seed: (p.seed + q.at.x * .37 + q.at.y * .71 + 9) % 1, rust: p.rust, dirt: p.dirt }); add(x.lp, qrot(x.lp, p.lq, q.at), p.lp); setq(x.lq, p.lq);
      x.char = p.char; x.temp = p.temp; x.wet = p.wet; x.left = p.left; x.blood = p.blood; x.wasFire = p.fire; x.thing = t; x.keep = !!q.keep; x.small = !!q.small || x.vol < 4e-5; (x.small ? loose : held).push(x);
    }
    // the old bonds go to whichever piece is still there
    for (const q of bonds) {
      let best = null, bd = .15; const isA = q.a === p; for (const x of held) { if (p.mat.style === 'shard' && !x.keep) continue; qirot(T2, x.lq, sub(T2, q.p, x.lp)); const d = Math.hypot(Math.max(0, Math.abs(T2.x) - x.size[0] / 2), Math.max(0, Math.abs(T2.y) - x.size[1] / 2), Math.max(0, Math.abs(T2.z) - x.size[2] / 2)); if (d < bd) { bd = d; best = x; } }
      if (!best) { breakBond(q, false); continue; } if (isA) q.a = best; else q.b = best; q.S *= .75; q.hp *= .6; best.bonds.push(q); if (q.hp <= 0) breakBond(q, false);
    }
    if (p.anchor) { let lo = null, ly = 1e9; for (const x of held) { const y = bodyPoint(b, x.lp, T2).y - halfY(qmul(Q1, b.q, x.lq), x.size); if (y < ly) { ly = y; lo = x; } } if (lo) lo.anchor = true; }
    if (p.links) for (const l of p.links.slice()) { let best = null, bd = 1e9; add(T3, qrot(T3, p.lq, l.a === p ? l.pa : l.pb), p.lp); for (const x of held) { const d = dist2(x.lp, T3); if (d < bd) { bd = d; best = x; } } if (!best || p.mat.style === 'shard') { cutLink(l); continue; } const w = qirot(V(), best.lq, sub(T4, T3, best.lp)); if (l.a === p) { l.a = best; l.pa = w; } else { l.b = best; l.pb = w; } (best.links ||= []).push(l); }
    // swap the part for its pieces
    if (p.col) { phys.drop(p.col, true); p.col = null; } M.render?.lose(p); p.gone = true; b.parts.splice(b.parts.indexOf(p), 1); t.parts.splice(t.parts.indexOf(p), 1); let n = 0; const relink = [];
    for (const x of held) {
      if (x.bonds.length || x.anchor || x.links && !b.fixed || held.length === 1 && !b.parts.length) { x.body = b; b.parts.push(x); t.parts.push(x); if (b.grid) if (b.fixed) inGrid(b.grid, x); else b.grid = null; if (b.fixed || !b.cols) solidPart(x, b); M.render?.gain(x); if (x.links) relink.push(...x.links); } else if (room || n < 1 && S.fresh < 40) { n++; loosePiece(x, b, wp, dir, kick, t); } if (x.wasFire) M.fields?.caught(x, x.wasFire);
    }
    if (room) for (const x of loose) if (S.loose < M.limits.loose) loosePiece(x, b, wp, dir, kick * 1.4 + .6, t); for (const l of relink) link(l); M.fields?.lost(p); p.body = null; if (b.fixed) M.changed(wp.x, wp.z, 1.5);
    if (!t.parts.length) { t.last = wp; if (!t.debris) M.emit(t, 'burnout', null, { broken: true }); remove(t, true); if (!b.parts.length) dropBody(b); return true; } if (!b.parts.length) { dropBody(b); return true; }
    if (!b.fixed) { if (b.cols && b.parts.length <= 10) { dropColliders(b); fitColliders(b); } measureBody(b); b.rb.recomputeMassPropertiesFromColliders(); } touch(b); return true;
  }
  // One part goes out of the world whole: no splinters, no stump; what hung on it lets go.
  function lose(p) {
    if (p.gone || !p.body) return; const b = p.body, t = p.thing, at = wpos(p, V()); if (p.links) for (const l of p.links.slice()) cutLink(l); for (const q of p.bonds.slice()) breakBond(q, false); if (p.col) { phys.drop(p.col, true); p.col = null; } M.render?.lose(p); p.gone = true; b.parts.splice(b.parts.indexOf(p), 1); t.parts.splice(t.parts.indexOf(p), 1); rouse(at, Math.max(...p.size) * .5); if (b.fixed) M.changed(at.x, at.z, 1); p.body = null;
    if (!t.parts.length) { t.last = at; remove(t, true); } if (!b.parts.length) dropBody(b); else { if (!b.fixed) { if (b.cols && b.parts.length <= 10) { dropColliders(b); fitColliders(b); } measureBody(b); b.rb.recomputeMassPropertiesFromColliders(); b.rb.wakeUp(); } touch(b); }
  }
  function loosePiece(x, b, c, dir, speed, t0) {                       // a piece that flies off on its own
    const t = new Thing(uid++, scrap([x])), p = bodyPoint(b, x.lp, V()), v = b.rb && !b.fixed ? b.rb.velocityAtPoint(p) : V(), w = Math.min(9, speed * 1.2); t.debris = true; t.by = t0.by; t.parts = [x]; x.thing = t; x.anchor = false; sub(T2, p, c); const l = len(T2) || 1;
    v.x += T2.x / l * speed * .6 + (dir ? dir.x * speed : 0) + (rand() - .5) * speed * .4; v.y += T2.y / l * speed * .4 + (dir ? dir.y * speed * .6 : 0) + rand() * speed * .3; v.z += T2.z / l * speed * .6 + (dir ? dir.z * speed : 0) + (rand() - .5) * speed * .4;
    x.lp = V(); const q = setq(Q(), b.q); things.set(t.uid, t); tagUp(t); makeBody([x], p, q, { vel: v, spin: V((rand() - .5) * w, (rand() - .5) * w, (rand() - .5) * w), small: tiny(x) }); if (x.links) for (const k of x.links) link(k); M.render?.add(t); S.loose++; S.fresh++; return t;
  }
  function shock(p, J) {                                             // a blow runs on through the joints from the part that was struck
    const st = ++stampN, q = [[p, J]]; p.stamp = st; let n = 0; for (let i = 0; i < q.length && n < 70; i++) { const [x, e] = q[i]; if (e < 3) continue; const B = x.bonds.slice(), share = e / Math.max(1, Math.min(4, B.length)); for (const b of B) { if (b.broken) continue; n++; const y = b.other(x), used = Math.min(share, b.hp * 1.4); b.hp -= share; if (b.hp <= 0) breakBond(b, n < 5); if (y.stamp !== st && share - used * .5 > 3) { y.stamp = st; q.push([y, (share - used * .5) * .55]); } } }
  }
  // The one way to hurt matter: {thing?, part?, point, dir, energy J, kind, by, cal mm}. Returns {absorbed, through, broke, out: metres from the point to where a bullet leaves the part}; copy what you keep.
  const res = { absorbed: 0, through: 0, broke: false, out: 0 }, hollow = { can: .02, crate: .06, panel: .06, pipe: .15, bucket: .02, bottle: .2 };
  function hit(e) {
    const p = e.part || (e.thing && nearestPart(e.thing, e.point)); res.absorbed = 0; res.through = e.energy; res.broke = false; res.out = 0; if (!p || p.gone || !p.body) return res; const m = p.mat, k = e.kind || 'blunt', b = p.body, t = p.thing; let J = e.energy, thru = 0; if (e.by !== undefined) t.by = e.by;
    if (k === 'bullet') { const s = p.size, d = qirot(T1, wquat(p, Q1), e.dir), path = Math.min(s[0] / (Math.abs(d.x) + 1e-3), s[1] / (Math.abs(d.y) + 1e-3), s[2] / (Math.abs(d.z) + 1e-3)) * (hollow[p.shape] || 1), take = Math.min(J, m.stop * path * 100 * (e.cal ? (e.cal / 7.6) ** 1.35 : 1)); thru = J - take; if (!hollow[p.shape]) { const l = qirot(T4, wquat(p, Q1), sub(T4, e.point, wpos(p, T3))), way = (a, v, h) => Math.abs(v) < 1e-6 ? 9 : ((v > 0 ? h : -h) / 2 - a) / v; res.out = clamp(Math.min(way(l.x, d.x, s[0]), way(l.y, d.y, s[1]), way(l.z, d.z, s[2])), 0, 9); } J = take * ({ splinter: .55, shard: 1, dent: .35, chunk: .5 }[m.style] || .1); M.fx?.bullet(e.point, p, e.dir, take, thru); if (t.state.litres > 0) t.state.leak = Math.min(4, (t.state.leak || 0) + 1); }
    else if (k === 'heat') { p.temp += J / Math.max(1, p.mass * m.cap); if (m.ignite && p.temp > m.ignite) M.fields?.ignitePart(p); return res; } else if (k === 'cut' || k === 'saw') J *= m.hard < 3 ? 1.6 : m.hard < 5 ? .5 : .08; else if (k === 'blunt' && m.style === 'tear') J *= .2;
    res.absorbed = J; res.through = thru; if (!b.fixed && e.dir && b.rb && !t.held) { const v = Math.min(k === 'bullet' ? (e.energy - thru) * .0035 : Math.sqrt(2 * e.energy * Math.min(b.mass, 20)) * .3, b.mass * 9); b.rb.applyImpulseAtPoint(scl(T2, e.dir, v), e.point || b.c, true); }
    if (J > 0) { if (k !== 'bullet' && p.bonds.length) shock(p, J * .3); res.broke = p.gone ? true : damage(p, J, e.point, e); } return res;
  }
  const boxDist = (p, at) => { sub(T4, at, wpos(p, T3)); qirot(T4, wquat(p, Q2), T4); return Math.hypot(Math.max(0, Math.abs(T4.x) - p.size[0] / 2), Math.max(0, Math.abs(T4.y) - p.size[1] / 2), Math.max(0, Math.abs(T4.z) - p.size[2] / 2)); };
  // A clean cut across the grain at that point: two lengths, no splinters.
  function sawAt(p, at) { if (p.gone || !p.body) return false; const a = p.axis, L = p.size[a], c = local(p, at, V()), v = clamp(a ? a > 1 ? c.z : c.y : c.x, -L / 2 + .12, L / 2 - .12); if (L < .3) return false; const half = (lo, hi) => { const size = p.size.slice(), q = V(); size[a] = hi - lo; q[a ? a > 1 ? 'z' : 'y' : 'x'] = (lo + hi) / 2; return { shape: p.shape, size, at: q, ends: (lo > -L / 2 ? 0 : p.ends & 1) | (hi < L / 2 ? 0 : p.ends & 2) }; }; return breakPart(p, 1, at, { pieces: [half(-L / 2, v - .002), half(v + .002, L / 2)], speed: 0 }); }
  // Take one part off the thing it belongs to.
  function loosen(p) { if (p.gone || !p.body) return; const b = p.body; if (p.links) for (const l of p.links.slice()) if (l.type !== 'rope' && l.type !== 'wire') cutLink(l); for (const q of p.bonds.slice()) breakBond(q, false); if (b.parts.length > 1) { if (b.fixed) { p.anchor = false; detach([p], b); touch(b); } else resolve(b); } else if (b.fixed) { p.anchor = false; detach([p], b, { keep: p.thing.parts.length === 1 || !!p.links?.length }); if (!b.parts.length) dropBody(b); if (!p.thing.parts.some(q => q.body?.fixed)) p.thing.anchored = false; } if (p.body && !p.body.fixed) M.feel?.ghost(p.body); }
  // Put a whole thing somewhere, with its middle at p.
  function putAt(t, p, q, vel) { if (t.anchored) free(t); part(t); const B = [...new Set(t.parts.map(x => x.body))].filter(b => b?.rb && !b.fixed), m = t.main; if (!m) return; if (t.held) release(t); const d = sub(V(), p, m.c); for (const b of B) { if (q && b === m) { b.rb.setRotation(q, true); setq(b.q, q); sub(b.p, p, qrot(V(), q, b.lc)); } else add(b.p, b.p, d); set(b.pp, b.p); setq(b.pq, b.q); add(b.c, qrot(b.c, b.q, b.lc), b.p); reseat(b); b.rb.setTranslation(b.p, true); b.rb.setLinvel(vel || ZERO, true); b.rb.setAngvel(ZERO, true); b.awake = true; phys.need(b.c.x, b.c.z, b.rad + 2); if (vel && len(vel) > 8) ahead(b, true); } }
  const listen = t => { t.touchy = true; for (const p of t.parts) { if (p.body) p.body.touchy = true; p.col?.setActiveEvents(FORCE); p.col?.setContactForceEventThreshold(1); } };
  const nearestPart = (t, at) => { let best = null, bd = 1e9; if (!at) return t.parts[0]; for (const p of t.parts) { const d = boxDist(p, at); if (d < bd) { bd = d; best = p; } } return best; };

  // ---------------------------------------------------------------- finding
  const cell = (i, j) => (i + 32768) * 65536 + j + 32768, fl = v => Math.floor(v / 2);
  const inGrid = (g, p) => { wpos(p, T1); wquat(p, Q1); const rx = halfX(Q1, p.size), rz = halfZ(Q1, p.size); const X = p.wb ||= new Float32Array(6); X[0] = T1.x; X[1] = T1.y; X[2] = T1.z; X[3] = rx; X[4] = halfY(Q1, p.size); X[5] = rz; for (let i = fl(T1.x - rx); i <= fl(T1.x + rx); i++) for (let j = fl(T1.z - rz); j <= fl(T1.z + rz); j++) { const k = cell(i, j), l = g.get(k); if (l) l.push(p); else g.set(k, [p]); } };
  const gridOf = b => { if (b.grid) return b.grid; const g = b.grid = new Map(); for (const p of b.parts) inGrid(g, p); return g; };         // what leaves stays in the lists (near() looks at p.body); what is new is put in
  // Every part whose box comes within r of a point: fn(part, distance).
  function near(at, r, fn, skip) {
    const go = b => { const c = b.c, x = c.x - at.x, z = c.z - at.z, y = c.y - at.y, m = b.rad + r; if (x * x + z * z + y * y > m * m || b === skip) return; if (b.fixed && b.parts.length > 30) { const g = gridOf(b), st = ++stampN, F = []; for (let i = fl(at.x - r); i <= fl(at.x + r); i++) for (let j = fl(at.z - r); j <= fl(at.z + r); j++) { const l = g.get(cell(i, j)); if (l) for (const p of l) if (p.stamp !== st && p.body === b) { p.stamp = st; const X = p.wb; if (Math.abs(at.y - X[1]) < X[4] + r && Math.abs(at.x - X[0]) < X[3] + r && Math.abs(at.z - X[2]) < X[5] + r) F.push(p); } } for (const p of F) { const d = p.body ? boxDist(p, at) : 1e9; if (d <= r) fn(p, d); } } else for (const p of b.parts.slice()) if (p.body) { const d = boxDist(p, at); if (d <= r) fn(p, d); } };
    const top = !busyFind, L = top ? found : []; let n = 0; const put = b => { L[n++] = b; }; statics.about(at.x, at.z, r, put); bodies.about(at.x, at.z, r, put); if (top) busyFind = true; try { for (let i = 0; i < n; i++) go(L[i]); } finally { if (top) { busyFind = false; for (let i = 0; i < n; i++) L[i] = null; } }      // SPEED: only what lies about here. fn may ask again: then with a list of its own
  }
  const found = []; let busyFind = false;
  // First part on a ray, or null. opt.skip: thing, or a list of things and parts; opt.glass === false looks through glass; opt.held includes what is carried.
  const N = V(), out = { t: 0, thing: null, part: null, mat: '', nx: 0, ny: 0, nz: 0 }, rr = new R.Ray(V(), V()), onRay = (b, ox, oy, oz, dx, dy, dz, max) => { const x = b.c.x - ox, y = b.c.y - oy, z = b.c.z - oz, s = clamp(x * dx + y * dy + z * dz, 0, max); return (x - dx * s) ** 2 + (y - dy * s) ** 2 + (z - dz * s) ** 2 < b.rad * b.rad; };
  function ray(ox, oy, oz, dx, dy, dz, max, opt = {}) {
    if (!(heldSet.size > 0 || statics.meets(ox, oy, oz, dx, dy, dz, max) || bodies.meets(ox, oy, oz, dx, dy, dz, max))) return null; /* SPEED: asked cell by cell; a walk over all bodies was the dearest function of the whole game */ let best = max, bp = null;
    const not = opt.skip, set1 = Array.isArray(not) ? not : null, test = p => { if (set1 ? set1.includes(p) || set1.includes(p.thing) : p.thing === not || opt.glass === false && (p.mat.id === 'glass' || p.tags?.has?.('mesh'))) return; wpos(p, T2); wquat(p, Q2); const rd = SHAPES[p.shape].round === 1 ? .9 : 1, s = p.size, t = rayBox(ox, oy, oz, dx, dy, dz, best, T2, Q2, s[0] / 2 * (p.axis ? rd : 1), s[1] / 2 * (p.axis !== 1 ? rd : 1), s[2] / 2 * (p.axis !== 2 ? rd : 1), N); if (t >= 0 && t < best) { best = t; bp = p; out.nx = N.x; out.ny = N.y; out.nz = N.z; } };
    rr.origin.x = ox; rr.origin.y = oy; rr.origin.z = oz; rr.dir.x = dx; rr.dir.y = dy; rr.dir.z = dz; world.intersectionsWithRay(rr, max, true, h => { const o = own.get(h.collider.handle); if (o) if (o.kind === 'part') test(o); else if (o.kind === 'body') for (const p of o.parts) test(p); return true; }, undefined, GROUPS.solids); for (const t of heldSet) if (t.held !== 'player' || opt.held) for (const p of t.parts) if (p.body && onRay(p.body, ox, oy, oz, dx, dy, dz, best)) test(p); if (!bp) return null; out.t = best; out.part = bp; out.thing = bp.thing; out.mat = bp.mat.id; return out;
  }

  // ---------------------------------------------------------------- blows from collisions
  const ev = [], pt = V(), bodyOf = o => o.kind === 'part' || o.kind === 'body' ? o.body : null, whom = o => o.thing || o.actor || o.parts?.[0]?.thing || null;
  // The stronger partner takes little of the blow.
  // How fast the two were closing in just before the step, along the line of contact: a pile resting on a board is not a blow.
  const speedAt = (b, p, d) => { if (!b || b.fixed) return 0; const x = p.x - b.c.x, y = p.y - b.c.y, z = p.z - b.c.z, w = b.w; return (b.v.x + w.y * z - w.z * y) * d.x + (b.v.y + w.z * x - w.x * z) * d.y + (b.v.z + w.x * y - w.y * x) * d.z; };
  const yields = o => o.kind === 'part' ? Math.max(1, o.mat.strength) : o.kind === 'body' ? Math.max(1, o.parts[0]?.mat.strength || 40) : o.kind === 'ground' ? 30 : o.kind === 'actor' ? 120 : 200, weight = (o, b) => b ? b.fixed ? 1e9 : b.mass : o.actor?.mass || 1e9;
  // A thing against somebody: what counts is how fast the THING came, not how fast he ran into it. feel.js does the rest.
  const past = l => { const g = l.type === 'hinge' && l.limit && M.lang ? M.lang.hinge(l.a) : 0; return !!g && (g < l.limit[0] - 4 || g > l.limit[1] + 4); };   // (a leaf that finds its way back between its stops strikes nobody)
  /* PLAYTEST: a door is a leaf on hinges between two people in a hurry. Whoever runs through it is moved by hand, the leaf is squeezed between him and the frame and comes out at 24 m/s: three guards of five chases lay dead in their own doors (5400 J, "by world"). A leaf on its hinges now meets nobody but the player faster than a hard shove, unless something went off in the last second. */
  const leaf = (o, b) => o.actor?.kind !== 'player' && M.clock - (M.boomAt ?? -9) > 1 && b.parts.some(p => p.links?.some(l => l.type === 'hinge'));
  function meet(o, b, s, t) { if (!b || b.fixed || b.gone || hinges.size && b.parts.some(p => p.links?.some(past))) return; const v = speedAt(b, pt, s), sp = Math.min(Math.abs(v), leaf(o, b) ? 1.1 : 99), m = o.actor.mass || 80, dir = scl(V(), V(s.x, s.y, s.z), v < 0 ? -1 : 1), v0 = V(b.v.x, b.v.y, b.v.z), w0 = V(b.w.x, b.w.y, b.w.z); const E = .5 * b.mass * m / (b.mass + m) * Math.min(sp, 40) ** 2; if (M.feel?.strike(o.actor, { energy: E, speed: sp, mass: b.mass, dir, point: V(pt.x, pt.y, pt.z), thing: t }) && E > 150 && o.kind === 'actor') M.feel.plough(o.actor, b, v0, w0); }
  // What was thrown comes down: its first touch with anything but the one who threw it.
  function down(o, other, b) { const t = o.thing || o.parts?.[0]?.thing; if (!t?.flying) return; const w = whom(other); if (M.clock - t.flying < .25 && w?.isActor && (w === t.by || w.kind === 'player' && t.by === 'player')) return; t.flying = 0; M.emit(t, 'land', w, { speed: len(b.v), part: o.kind === 'part' ? o : null }); }
  function collisions() {
    let n = 0, looks = 0; phys.queue.drainContactForceEvents(e => { if (n >= 96) return; const s = ev[n++] ||= { a: 0, b: 0, f: 0, x: 0, y: 0, z: 0 }, d = e.maxForceDirection(); s.a = e.collider1(); s.b = e.collider2(); s.f = e.totalForceMagnitude(); s.x = d.x; s.y = d.y; s.z = d.z; });
    if (n > 24) { for (let i = n; i < ev.length; i++) ev[i].f = -1; ev.sort((a, b) => b.f - a.f); } const t0 = n > 12 ? performance.now() : 0;      // the hardest blows first; what does not fit into this step is let go
    for (let i = 0; i < n; i++) {
      if (t0 && i > 7 && (i & 3) === 0 && performance.now() - t0 > 2.2) break; const s = ev[i], a = own.get(s.a), b = own.get(s.b); if (!a || !b) continue; const A = bodyOf(a), B = bodyOf(b), ma = weight(a, A), mb = weight(b, B), mu = ma * mb / (ma + mb); let v = s.f * STEP / mu;
      if (A?.touchy) M.emit(whom(a), 'touch', whom(b), { speed: Math.min(v, 30) }); if (B?.touchy) M.emit(whom(b), 'touch', whom(a), { speed: Math.min(v, 30) }); const man = a.kind === 'actor' ? a : b.kind === 'actor' ? b : null; if (man?.actor && M.feel?.feelers.has(man.actor)) M.emit(man.actor, 'touch', whom(man === a ? b : a), { speed: Math.min(v, 30) }); if (A?.touchy) down(a, b, A); if (B?.touchy) down(b, a, B); if (v < .8) continue; const ca = world.getCollider(s.a), cb = world.getCollider(s.b); if (!ca || !cb || !own.has(s.a) || !own.has(s.b)) continue;
      const lone = a.kind === 'actor' || b.kind === 'actor'; if (!lone) { set(pt, (ma < mb ? A : B)?.c || ZERO); if (Math.abs(speedAt(A, pt, s) - speedAt(B, pt, s)) + (A && !A.fixed ? len(A.w) * A.rad : 0) + (B && !B.fixed ? len(B.w) * B.rad : 0) < .8) continue; }
      let ok = false; if (looks++ < 26) world.contactPair(ca, cb, m => { if (!ok && m.numSolverContacts() > 0) { const q = m.solverContactPoint(0); if (q) { set(pt, q); ok = true; } } }); if (!ok) set(pt, (ma < mb ? A : B)?.c || A?.c || B?.c || ZERO);
      if (!lone) v = Math.min(v, Math.abs(speedAt(A, pt, s) - speedAt(B, pt, s)) * 1.15); else { /* a body that is only pressed (a door closed on somebody) strikes no blow, however hard the engine pushes them apart */ const o = a.kind === 'actor' ? a : b, u = o.actor?.vel?.(T2); if (o.actor?.kind !== 'vehicle') v = Math.min(v, Math.abs(speedAt(o === a ? B : A, pt, s) - (u ? u.x * s.x + u.y * s.y + u.z * s.z : 0)) * 1.15 + .3); } if (v < .8) continue; const E = .5 * mu * Math.min(v, 30) ** 2;
      const ha = yields(a), hb = yields(b), sum = 1 / ha + 1 / hb, dir = V(s.x, s.y, s.z), wa = whom(a), wb = whom(b); for (const b of [A, B]) if (b && !b.fixed && b.parts.length > 40 && E > b.mass * 7 && !b.parts[0].thing.bp?.whole) crack(b); M.fx?.thud(pt, a, b, E, v); if (a.actor) meet(a, B, s, wb); if (b.actor) meet(b, A, s, wa); blow(a, E / ha / sum, pt, wb); blow(b, E / hb / sum, pt, wa);
    }
  }
  // A big piece that comes down hard goes across the middle of its longer side: 300 parts become two, and those again if they still fall.
  function crack(b) {
    if (b.crackT > M.clock) return; b.crackT = M.clock + .4; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], on = (p, k) => k ? k > 1 ? p.lp.z : p.lp.y : p.lp.x; for (const p of b.parts) for (let k = 0; k < 3; k++) { const v = on(p, k); if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
    let a = 0; for (let k = 1; k < 3; k++) if (hi[k] - lo[k] > hi[a] - lo[a]) a = k; const at = lo[a] + (hi[a] - lo[a]) * (.35 + .3 * rand()); let n = 0; for (const p of b.parts.slice()) if (on(p, a) > at) for (const q of p.bonds.slice()) { const o = q.other(p); if (!q.broken && o.body === b && on(o, a) <= at) breakBond(q, n++ < 3); }
  }
  function blow(o, J, at, other) { if (o.kind !== 'part' && o.kind !== 'body' || J < 1 || o.gone) return; let p = o.kind === 'part' ? o : null; if (!p) { let bd = 1e9; for (const x of o.parts) { const d = boxDist(x, at); if (d < bd) { bd = d; p = x; } } } if (!p || p.gone || !p.body || p.thing.held) return; if (p.bonds.length) shock(p, J * .5); if (!p.gone && p.body && J > (p.thing.rules?.on.hit ? Math.min(p.hp0 * .06, 25) : p.hp0 * .06)) damage(p, J * .6, at, { other, speed: 0 }); }

  // ---------------------------------------------------------------- every step, and tidying
  const lost = [], quick = new Set(), ahead = (b, on) => { b.rb.enableCcd(on); if (on) { quick.add(b); world.integrationParameters.maxCcdSubsteps = 1; } }; let calm = 0, beat = 0, hang = 0; function afterStep() {
    if (quick.size) for (const b of quick) if (b.gone || !b.rb || !b.rb.isEnabled() || len(b.rb.linvel()) < 4) { quick.delete(b); if (b.rb) b.rb.enableCcd(false); } world.integrationParameters.maxCcdSubsteps = quick.size ? 1 : 0;      /* looking ahead costs a sixth of the step, and only what was thrown needs it */
    collisions(); const busy = S.awake > M.limits.awake * .5, lazy = busy ? 4 : 1; world.numSolverIterations = busy ? 2 : 4; let awake = 0; beat = (beat + 1) % 5; for (const b of bodies) { const rb = b.rb; if (!rb || !rb.isEnabled()) continue; if (rb.isSleeping()) { if (b.awake) { b.awake = false; b.still = M.clock; set(b.pp, b.p); setq(b.pq, b.q); M.render?.rest(b); } continue; } b.awake = true; awake++; if (b.parts[0]?.links || ropes.size) set(b.v0, b.v); set(b.pp, b.p); setq(b.pq, b.q); rb.translation(b.p); rb.rotation(b.q); rb.linvel(b.v); rb.angvel(b.w); if (b.parts.length < 4 && b.parts[0]?.thing.debris && !b.parts[0].links) { const X = b.p.x - b.pp.x, Y = b.p.y - b.pp.y, Z = b.p.z - b.pp.z, d2 = X * X + Y * Y + Z * Z; if (d2 > .05) { /* a light board squeezed between heavy ones is shot out: loose rubble goes no further in one step than its own speed takes it (not things that somebody places) */ const d = Math.sqrt(d2), most = len(b.v) * STEP * 1.6 + .12; if (d > most) { const k = most / d; b.p.x = b.pp.x + X * k; b.p.y = b.pp.y + Y * k; b.p.z = b.pp.z + Z * k; rb.setTranslation(b.p, true); } } } { const v2 = b.v.x * b.v.x + b.v.y * b.v.y + b.v.z * b.v.z; if (v2 > 49) { /* air: half the density of air times a fifth of the skin; brings splinters down within ten metres */ const s = Math.sqrt(v2), k = Math.min(60 / s, 1 / (1 + .13 * (b.thin || 0) * s * STEP)); b.v.x *= k; b.v.y *= k; b.v.z *= k; rb.setLinvel(b.v, false); } } if (b.v.x * b.v.x + b.v.y * b.v.y + b.v.z * b.v.z < .02 * lazy && b.w.x * b.w.x + b.w.y * b.w.y + b.w.z * b.w.z < .12 * lazy) b.slow = Math.min(60, b.slow + 1); else b.slow = b.v.x * b.v.x + b.v.y * b.v.y + b.v.z * b.v.z > .6 ? 0 : Math.max(0, b.slow - 6); add(b.c, qrot(b.c, b.q, b.lc), b.p); reseat(b); if (awake % 5 === beat) { const h = H(b.c.x, b.c.z) - .015; if (b.c.y < h) { b.p.y += h - b.c.y + b.rad * .3 + .03; b.c.y = h + b.rad * .3 + .03; rb.setTranslation(b.p, true); rb.setLinvel(V(b.v.x * .3, .2, b.v.z * .3), true); } } /* thin things pressed through the ground come up again */ if (b.p.y < -500 || !(Math.abs(b.p.x) < 3000)) lost.push(b); }
    if (++calm > (busy ? 7 : 14)) {                                              // only together with everything awake that leans on it: Rapier forgets the contacts of a sleeper
      calm = 0; const A = [], go = []; for (const b of bodies) if (b.awake && b.rb) { A.push(b); b.still_ = b.slow > (busy ? 12 : 24); } if (busy) for (const b of A) if (b.still_ && b.small && !A.some(c => c !== b && c.awake && !c.still_ && dist2(b.c, c.c) < (b.rad + c.rad + .1) ** 2)) { b.rb.sleep(); b.awake = false; awake--; set(b.pp, b.p); setq(b.pq, b.q); b.still = M.clock; M.render?.rest(b); b.still_ = false; }      // under load loose boards rest on their own, but not on something that still moves: it would go away and leave them in the air
      const wake = A.filter(b => b.awake && !b.still_); let rest = A.filter(b => b.still_); for (let i = 0; i < wake.length && rest.length; i++) { const b = wake[i]; rest = rest.filter(c => { if (dist2(b.c, c.c) >= (b.rad + c.rad + .1) ** 2) return true; c.still_ = false; wake.push(c); return false; }); } for (const b of A) if (b.still_) go.push(b); for (const b of go) { b.rb.sleep(); awake--; }
    }   // a pile that hardly moves goes to sleep all at once
    if (ropes.size) pull(); S.awake = awake; S.fresh = 0; while (lost.length) { const b = lost.pop(), t = b.parts[0]?.thing; if (t) remove(t, true); else dropBody(b); } /* when much is moving, pieces hold together a little longer */ if (dirty.size) for (const b of [...dirty]) { if (!b.fixed && S.awake + S.split > M.limits.awake || b.fixed && b.parts.length > 500 && M.clock - (b.lookT || -9) < .07) continue; b.lookT = M.clock; dirty.delete(b); const n = bodies.size; resolve(b); S.split += bodies.size - n; } S.split = 0; if (falling.length) { if (awake < M.limits.awake) S.fell += fall(M.limits.fall); else { /* too much is moving already: what hangs on nothing still comes down now, the heaviest first and in one piece (one body is cheaper than 26 loose boards; it breaks when it lands); litter waits */ let h = 0; for (let i = 1; i < falling.length; i++) if (falling[i].c.length > falling[h].c.length) h = i; if (h) { const f = falling[h]; falling[h] = falling[0]; falling[0] = f; } if (falling[0].c.length > 11 || (hang += 1 / 60) > .03) { hang = 0; S.fell += fall(1, true); } } } if (loosened.size) order(); if (awake > M.limits.awake) thin(awake - M.limits.awake);
  }
  function thin(n) {                                                 // too much is moving: small pieces go up in dust or stop where they are
    const c = []; for (const b of bodies) if (b.awake && b.parts.length === 1 && b.parts[0].thing.debris && !b.parts[0].links) c.push(b); c.sort((a, b) => a.parts[0].vol - b.parts[0].vol); for (let i = 0; i < Math.min(n, c.length, 12); i++) { const b = c[i], p = b.parts[0], sp = len(b.v); if (p.vol < .0025 || sp > 1.5 && p.vol < .006) { M.fx?.vanish(b.c, p); remove(p.thing, true); } else if (b.slow > 6) b.rb.sleep(); }
  }
  let look = 0; function tidy(eye) {                                               // about once a second: old litter fades where nobody looks; the ground under movers is kept
    // Whatever sleeps with nothing at all near it wakes up (eight are looked at each time).
    { const L = bodies.list(); for (let i = 0; i < 8 && i < L.length; i++) { const b = L[look++ % L.length]; if (b.awake || !b.rb || !b.rb.isEnabled() || b.c.y - b.rad - .1 < H(b.c.x, b.c.z)) continue; let any = false; near(b.c, b.rad + .1, p => { if (p.body !== b) any = true; }); if (!any) { b.rb.wakeUp(); b.slow = 0; } } }
    let loose = 0, n = 0; const old = []; for (const b of bodies) { const t = b.parts[0]?.thing; if (!t) continue; n++; if (b.awake) phys.need(b.c.x, b.c.z, b.rad + 1.5); else if (dist2(b.c, eye) < 900) phys.need(b.c.x, b.c.z, b.rad); if (t.debris && b.parts.length === 1) { loose++; const v = b.parts[0].vol, life = v < 1e-4 ? 14 : v < .0016 ? 40 : v < .01 ? 240 : 900; if (!b.awake && !t.held && M.clock - b.still > life && !M.watched(b.c)) old.push(t); } }
    for (const t of old) remove(t, true); if (n > M.limits.bodies) { const v = b => b.parts[0].vol / (1 + (M.clock - b.born) * .02), c = [...bodies].filter(b => b.parts[0]?.thing.debris && !b.parts[0].thing.held && b.parts.length < 4).sort((a, b) => v(a) - v(b)); for (let i = 0; i < n - M.limits.bodies && i < c.length; i++) remove(c[i].parts[0].thing, true); } S.loose = loose; S.bodies = bodies.size;
  }

  // ---------------------------------------------------------------- in the hand, in the ground
  const heldSet = new Set();
  function hold(t, who = 'player') { let b = t.main; if (!b) return false; part(t); b = t.main; if (b.fixed) { free(t); b = t.main; if (!b || b.fixed) return false; } t.held = who; heldSet.add(t); t.debris = false; b.rb.setEnabled(false); b.awake = false; M.render?.rest(b); return true; }
  function carryTo(t, p, q) { const b = t.main; if (!b || !Number.isFinite(p.x + p.y + p.z)) return; qunit(q); setq(b.q, q); sub(b.p, p, qrot(T1, q, b.lc)); set(b.pp, b.p); setq(b.pq, q); set(b.c, p); reseat(b); M.render?.pose(b); }   // p: where the middle of the thing goes
  function release(t, o = {}) { const b = t.main; if (!b?.rb) return; t.held = null; heldSet.delete(t); b.rb.setEnabled(true); b.rb.setTranslation(b.p, true); b.rb.setRotation(b.q, true); b.rb.setLinvel(o.vel || ZERO, true); b.rb.setAngvel(o.spin || ZERO, true); b.awake = true; phys.need(b.c.x, b.c.z, b.rad + 2); ahead(b, !!o.vel && len(o.vel) > 6); }
  function free(t) {                                                 // pull a fixed thing out of the ground
    for (const p of t.parts) p.anchor = false; t.anchored = false; for (const b of new Set(t.parts.map(p => p.body))) if (b.fixed) { const P = b.parts.filter(p => p.thing === t); if (P.length) detach(P, b, { keep: true }); if (!b.parts.length) dropBody(b); } }
  function anchor(t) {                                               // fix a loose thing to the ground where it stands
    for (const b of new Set(t.parts.map(p => p.body))) { if (b.fixed) continue; const P = b.parts, L = new Set(P.flatMap(x => x.links || [])), p = set(V(), b.p), q = setq(Q(), b.q); L.forEach(unlink); phys.dropBody(b.rb); b.rb = null; b.gone = true; b.cols = null; bodies.delete(b); dirty.delete(b); for (const x of P) x.col = null; makeBody(P, p, q, { fixed: true, touchy: b.touchy }); let any = false; for (const x of P) { wpos(x, T1); x.anchor = T1.y - halfY(wquat(x, Q1), x.size) < H(T1.x, T1.z) + .08; any ||= x.anchor; } if (!any) P.reduce((a, x) => x.lp.y < a.lp.y ? x : a).anchor = true; L.forEach(link); M.render?.moved(P); M.changed(p.x, p.z, P[0].body.rad); } t.anchored = true; }

  return { recast, midY: p => wpos(p, T3).y, lose, between, hinges, veils, tagsOf, sawAt, loosen, putAt, listen, things, bodies, statics, dirty, falling, spawn, rebuild, fill, room, remove, detach, clusters, breakBond, breakPart, damage, hit, shock, near, ray, resolve, touch, join, part, heldSet, makeBody, measureBody, dropBody, makeLink, cutLink, link, hold, carryTo, release, free, anchor, rouse, afterStep, tidy, nearestPart, boxDist, tagUp, fitColliders, dropColliders, solidPart, scrap, gridOf, get nextUid() { return uid; }, set nextUid(v) { uid = Math.max(uid, v); } };
}
