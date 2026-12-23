// Draws the standing parts of the farm's buildings. Each part is in one of three places, by its distance from the eye:
//   near     bevelled boxes within a few metres, plain ones to about 30 m, one mesh per shape and building
//   far      one mesh per shape for the whole farm: a board is two triangles, on the side that shows (tools/farm/expose.mjs worked out which)
//   hidden   what cannot be seen from outside, when you are outside and not close
// Every part is drawn once, so nothing pops or doubles, and a board that is shot away is gone at any distance.
// Parts that fall, burn off or are carried away go back to MATTER's own painter by themselves (render.js calls painter() again).
import * as THREE from 'three';
import { geometryOf, flat, prism, gem } from '../matter/geometry.js';
import { V, qrot } from '../matter/math.js';
import { wpos } from '../matter/things.js';
import { Net } from './yard.js';
import { Glow, glowTime, glows, glowSamples } from './glow.js';
const F = 24, T = V();
class Flock {                                                        // one family of shapes in one building at one level of detail: a lot in MATTER's pool (SPEED)
  constructor(P, home, f, l, side) { this.side = side; this.P = P; this.home = home; this.f = f; this.l = l; this.n = 0; this.parts = []; this.lo = 1e9; this.hi = -1; this.fixed = true; this.ball = home.sphere; P.R.pool.join(this, f, l === 3 ? gem(1) : l === 2 ? farShape(f, side) : geometryOf(f, l), l ? 64 : 32); P.R.pool.moved(this); }
  grow(cap) { this.P.R.pool.grow(this, cap); }
  put(p) { if (this.n >= this.cap) this.grow(this.cap * 2); p.batch = this; p.slot = this.n; this.parts[this.n++] = p; this.P.R.write(p); }
  take(p) { this.pull(p); (p.home || this.home).lost(p); }
  pull(p) { const i = p.slot, l = --this.n, q = this.parts[l]; if (i !== l) { this.parts[i] = q; q.slot = i; this.data.copyWithin(i * F, l * F, l * F + F); this.mark(i); } this.parts.length = l; p.batch = null; p.slot = -1; }
  mark(i) { if (i < this.lo) this.lo = i; if (i > this.hi) this.hi = i; }
  flush() { if (this.hi >= this.lo && this.n) this.P.R.pool.sent(this, this.lo, Math.min(this.hi, this.n - 1)); this.lo = 1e9; this.hi = -1; }      // only what has changed goes to the card
}
// ---- far shapes
const ROUND = new Set(['cyl', 'log', 'stick', 'can', 'bottle', 'bucket', 'cone']), BALL = new Set(['rock', 'chunk', 'bag', 'ball']);
// how near the finest shape is needed, as a share of the distance for bevelled boxes; a flat sheet needs it only where it is dented or ribbed
const FINE = { rock: .4, bag: .6, can: .5, bucket: .7, bottle: .4, ball: .5, chunk: .5, sheet: .7, wheel: 1.4 };
// Beyond this a pixel is 7 cm or more: every round thing is a prism, every sheet a board, and what is thinner than a hand on a building is left out.
const DISTANT = 70, PLAIN = { log: 'cyl', stick: 'cyl', can: 'cyl', bottle: 'cyl', bucket: 'cyl', cone: 'cyl', wheel: 'cyl', sheet: 'box', torn: 'box', wedge: 'box', bag: 'rock', ball: 'rock', chunk: 'rock' };
function farShape(f, side) { return (f === 'pane' && side || f === 'box' || f === 'sheet' || f === 'torn') && side ? flat(side) : f === 'wheel' ? prism(12) : ROUND.has(f) ? prism(6) : BALL.has(f) ? gem() : f === 'sheet' || f === 'torn' ? geometryOf('box', 1) : geometryOf(f, 1); }
class Hidden { constructor(home) { this.home = home; this.f = 'none'; this.data = new Float32Array(F); this.n = 0; } put(p) { p.batch = this; p.slot = 0; this.n++; } take(p) { this.pull(p); this.home.lost(p); } pull(p) { p.batch = null; p.slot = -1; this.n--; } mark() { this.home.hurt = true; } flush() {} count() {} }
// SURFACE: how weather reaches a part of a building that stands (h: where it stands), for matter/look.js. Also for the places outside the farm (places.js).
export function weatherOf(p, T, h, eave, ground) { const t = p.tags; if (p.mat.id === 'cloth' || !(t?.has('face') || t?.has('ribbed') || !t?.has('in') && !t?.has('dry'))) return 0; const dx = T.x - h.x, dz = T.z - h.z, l = Math.hypot(dx, dz) || 1, g = Math.min(h.y + .1, ground(T.x + dx / l * .7, T.z + dz / l * .7)); return 64 * (Math.max(1, Math.min(511, Math.round((T.y - g) / .05) + 40)) + 512 * Math.min(63, Math.max(0, Math.round((h.y + eave - g) * 4)))); }
class Home {                                                         // one building
  constructor(P, t) { this.P = P; this.thing = t; this.id = t.bp.id; this.sphere = new THREE.Sphere(new THREE.Vector3(), 1); this.parts = []; this.fam = []; this.pos = new Float32Array(4096); this.flocks = new Map(); this.hidden = new Hidden(this); this.x0 = this.y0 = this.z0 = 1e9; this.x1 = this.y1 = this.z1 = -1e9; this.at = V(1e9); this.total = 0; this.cursor = 0; this.left = 0; this.open = this.breach = false; this.cut = -1e9; this.lid = 1e9; }
  flock(f, l) { const k = f + l; let q = this.flocks.get(k); if (!q) this.flocks.set(k, q = new Flock(this.P, this, f, l)); return q; }
  gain(p, f) {
    p.home = this; const i = p.fi = this.parts.length; this.parts.push(p); this.fam[i] = f; if (i * 5 + 5 > this.pos.length) { const n = new Float32Array(this.pos.length * 2); n.set(this.pos); this.pos = n; } this.P.R.frame(p, f); wpos(p, T); const r = Math.hypot(...p.size) / 2, o = i * 5; this.pos[o] = T.x; this.pos[o + 1] = T.y; this.pos[o + 2] = T.z; this.pos[o + 3] = r; this.pos[o + 4] = (p.tags?.has('fine') || Math.max(...p.size) < .16 ? 1 : 0) + (p.tags?.has('deep') ? 2 : 0) + (p.tags?.has('in') ? 4 : 0); p.side = sideOf(p, f); { const [a, b] = [...p.size].sort((x, y) => x - y); p.thin = (f === 'ring' && a < .06 ? 1 : 0) + (b < .06 ? 2 : 0); }
    if (T.x - r < this.x0 || T.x + r > this.x1 || T.y - r < this.y0 || T.y + r > this.y1 || T.z - r < this.z0 || T.z + r > this.z1) { this.x0 = Math.min(this.x0, T.x - r); this.x1 = Math.max(this.x1, T.x + r); this.y0 = Math.min(this.y0, T.y - r); this.y1 = Math.max(this.y1, T.y + r); this.z0 = Math.min(this.z0, T.z - r); this.z1 = Math.max(this.z1, T.z + r); this.sphere.center.set((this.x0 + this.x1) / 2, (this.y0 + this.y1) / 2, (this.z0 + this.z1) / 2); this.sphere.radius = Math.hypot(this.x1 - this.x0, this.y1 - this.y0, this.z1 - this.z0) / 2; }
    if (glows(p.tags)) (this.glow ||= new Glow(this.P.root, this.P.gfx, this.id)).add(p); this.level(i, this.P.eye).put(p); this.total = Math.max(this.total, this.parts.length); return true;
  }
  // SURFACE: what the rain has to know about a part of the outside: its height above the ground there (5 cm steps) and that of the eaves (25 cm), packed for look.js. 0 = not out of doors.
  weather(p, T, h, eave) { return weatherOf(p, T, h, eave, this.P.ground); }
  lost(p) { const i = p.fi, l = this.parts.length - 1; if (this.parts[i] !== p) return; if (this.decks && !this.breach && !(this.pos[i * 5 + 4] & 4)) for (const d of this.decks) if (Math.abs(this.pos[i * 5 + 1] - d) < .4) this.breach = true; if (i !== l) { this.parts[i] = this.parts[l]; this.parts[i].fi = i; this.fam[i] = this.fam[l]; this.pos.copyWithin(i * 5, l * 5, l * 5 + 5); } this.parts.length = l; this.glow?.drop(p); const g = this.skins?.[p.sk]; if (!g?.on) return; if (g.loose && !p.gone && p.body && !p.body.fixed && !p.body.gone) p.skin = g; else this.bare(p.sk); }
  // SURFACE: scans worn by this thing (skins.js), and what takes them off: a lost part, a dent, fire, blood.
  wear(L) { this.skins = L; const loose = !!this.thing.farm?.loose; for (const p of this.parts) p.sk = Math.max(0, L.findIndex(g => g.k ? p.tags?.has(g.k) : true)); if (L.some(g => g.k)) for (const p of this.parts) if (!L.some(g => !g.k || p.tags?.has(g.k))) p.sk = -1; for (const p of this.parts) L[p.sk]?.all.push(p); if (loose) for (const g of L) g.loose = !g.k; this.all_(); }
  bare(k) { const g = this.skins[k]; if (!g?.on) return; g.off(); this.all_(); }
  all_() { this.left = 0; this.at.x = 1e9; this.sort(this.P.eye, 1e9); }
  look() { this.hurt = false; if (this.skins) for (const p of this.parts) if (this.skins[p.sk]?.on && (p.dent || p.char > .02 || p.blood > .05 || p.left < .98)) this.bare(p.sk); }
  level(i, e) {
    const o = i * 5, P = this.pos, r = P[o + 3], y = P[o + 1], d = Math.hypot(P[o] - e.x, y - e.y, P[o + 2] - e.z) * this.P.zoom - r, b = P[o + 4], W = this.P;
    if (this.skins && this.skins[this.parts[i].sk]?.on) return this.hidden; if ((b & 2) && !this.inside && !this.open && d > W.insides || (b & 1) && d > W.fine || (b & 4) && d > W.rooms && !this.inside) return this.hidden; if ((b & 6) && (y < this.cut || y > this.lid)) return this.hidden;
    const f = this.fam[i]; if (d > W.far) { if (r < d * (this.thing.farm?.walls ? .0011 : .0028)) return this.hidden; if (d < DISTANT) return W.farFlock(f, this.parts[i].side); const t = this.parts[i].thin; return t & 1 || t & 2 && this.thing.farm?.walls ? this.hidden : W.farFlock(PLAIN[f] || f, f === 'pane' ? '+' : f === 'wedge' ? null : this.parts[i].side); } if (BALL.has(f) && d > W.bevel * 1.7) return d > W.bevel * 3.4 ? W.farFlock(f, this.parts[i].side) : this.flock(f, 3);
    return this.flock(f, d < W.bevel * (FINE[f] || 1) && (f !== 'sheet' || this.parts[i].dent || this.parts[i].tags?.has('ribbed')) ? 0 : 1);
  }
  // From one storey the things and inner walls of another are not drawn, unless he stands near a stair or a floor has been broken.
  storeys(e) {
    const t = this.thing.home, H = this.thing.farm; let cut = -1e9, lid = 1e9; if (H && t && this.inside && !this.breach && !this.open && H.cellar && H.stairs) { const c = Math.cos(t.yaw), s = Math.sin(t.yaw), rx = e.x - t.x, rz = e.z - t.z, x = rx * c - rz * s, z = rx * s + rz * c, y = e.y - t.y; let near = 9; for (const q of H.stairs) if (q.kind === 'stair') { const k = Math.max(0, Math.min(1, ((x - q.a[0]) * (q.b[0] - q.a[0]) + (z - q.a[2]) * (q.b[2] - q.a[2])) / ((q.b[0] - q.a[0]) ** 2 + (q.b[2] - q.a[2]) ** 2 || 1))); near = Math.min(near, Math.hypot(x - q.a[0] - k * (q.b[0] - q.a[0]), z - q.a[2] - k * (q.b[2] - q.a[2]))); }
      if (near > 1.9) { if (y > H.up + .6) cut = t.y + H.up - .45; else if (y > H.floor + .6) { cut = t.y + H.floor - .4; lid = t.y + H.up + .1; } else if (y < H.floor - .3) lid = t.y + H.floor + .1; } }
    if (cut !== this.cut || lid !== this.lid) { this.cut = cut; this.lid = lid; this.at.x = 1e9; } this.decks = H && t && H.cellar ? [t.y + H.floor, t.y + (H.up || H.floor)] : null;
  }
  gap(e) { return Math.hypot(Math.max(this.x0 - e.x, 0, e.x - this.x1), Math.max(this.y0 - e.y, 0, e.y - this.y1), Math.max(this.z0 - e.z, 0, e.z - this.z1)); }
  // Look again at some parts after the eye has moved; a big building takes a few frames.
  sort(e, max) { const n = this.parts.length; if (!this.left) { this.left = n; this.at.x = e.x; this.at.y = e.y; this.at.z = e.z; this.zoomed = this.P.zoom; this.was = this.inside; } for (let k = Math.min(max, this.left); k > 0; k--) { const i = (this.cursor = (this.cursor + 1) % Math.max(1, n)); if (i >= n) break; const p = this.parts[i], q = this.level(i, e); if (q !== p.batch) { p.batch.pull(p); q.put(p); } this.left--; } if (!n) this.left = 0; }
}
// Which side of a flat piece shows from afar, seen in the painter's own frame (thin axis = Z there): '+', '-', '2', or null for a whole box.
const QI = { x: 0, y: 0, z: 0, w: 1 }, NN = V(); function sideOf(p, f) { if (f !== 'box' && f !== 'sheet' && f !== 'torn' || !p.tags) return null; const t = p.tags.has('far2') ? '2' : p.tags.has('far+') ? 1 : p.tags.has('far-') ? -1 : 0; if (t === '2' || !t) return t || null; const s = p.size, a = s[0] <= s[1] && s[0] <= s[2] ? 0 : s[1] <= s[2] ? 1 : 2; QI.x = -p.rq.x; QI.y = -p.rq.y; QI.z = -p.rq.z; QI.w = p.rq.w; NN.x = a === 0 ? t : 0; NN.y = a === 1 ? t : 0; NN.z = a === 2 ? t : 0; qrot(NN, QI, NN); return Math.abs(NN.z) < .9 ? '2' : NN.z > 0 ? '+' : '-'; }
// Does this building lie before the camera?
function seen(h, e, m, cam) { const c = h.sphere.center, x = c.x - e.x, y = c.y - e.y, z = c.z - e.z, d = Math.hypot(x, y, z), r = h.sphere.radius; if (d < r) return true; return -(x * m[8] + y * m[9] + z * m[10]) / d > Math.cos(Math.min(3.1, (cam.fov || 60) * .0165 + r / d)); }
export function createPainter(M, { level = 2, gfx = null, lit = () => true, skins = null } = {}) {
  const R = M.render, root = new THREE.Group(), homes = new Map(); root.name = 'farm parts'; root.matrixAutoUpdate = false; R.root.add(root);
  const P = { R, root, ground: (x, z) => M.ctx.terrain?.height?.(x, z) ?? 0, gfx, lit, homes, farFlocks: new Map(), eye: { x: 0, y: 1e5, z: 0 }, zoom: 1, bevel: [2.2, 3, 3.8, /* CONSOLE: */ 6][level], fine: [10, 14, 20, 32][level], insides: [8, 10, 13, 14][level], rooms: [30, 45, 60, 70][level], far: [16, 21, 26, 40][level], budget: 900, tick: 0, most: [60e3, 90e3, 125e3, 260e3][level], near: 0, k: 1, busy: 0, last: { x: 0, y: 1e5, z: 0, k: 1 },
    farFlock(f, side) { const k = f + (side || ''); let q = P.farFlocks.get(k); if (!q) { P.farFlocks.set(k, q = new Flock(P, P.all, f, 2, side)); } return q; }, all: { id: 'far', sphere: new THREE.Sphere(new THREE.Vector3(0, 1e5, 0), 1e6) },
    // Where a lot stands close together (a laid table, a workshop) the fine shapes and the full boxes begin a little nearer, so that the sum stays the same.
    weigh() { let n = 0; for (const h of homes.values()) for (const f of h.flocks.values()) if (f.n) n += f.n * f.range.tris; P.near = n; const k = n > P.most ? Math.max(.4, P.k * .8) : n < P.most * .5 && P.k < 1 ? Math.min(1, P.k * 1.25) : P.k; if (k === P.k) return false; P.k = k; P.bevel = Bevel * k; P.fine = Fine * (.4 + .6 * k); P.far = Far * (.3 + .7 * k); for (const h of homes.values()) if (h.flocks.size && !h.left) h.at.x = 1e9; return true; },
    // Everything of a building that has just gone up; h: its middle and ground, eave: where the roof begins.
    weather(t, h, eave = 2.6) { for (const p of t.parts) if (p.home && p.home.thing === t && p.batch) { p.weather = p.home.weather(p, wpos(p, T), h, eave); if (p.weather && p.batch.data) R.write(p); } },
    // The scan a small thing wears while it is whole. w: where it was set down.
    dress(t, w) { const h = skins?.on && homes.get(t.uid), L = h && skins.of(t.farm?.bp || t.bp.id, w); if (L) h.wear(L); }, skins,
    // Whoever looks: the player, or a camera that stands somewhere else (a picture, a look back at what happened). A camera set elsewhere without a step of the game is noticed before the scene is drawn.
    from(cam) { const m = cam?.matrixWorld?.elements, e = M.eye; if (!m || Math.hypot(m[12] - e.x, m[13] - e.y, m[14] - e.z) < 4) return e; const o = P.other; o.x = m[12]; o.y = m[13]; o.z = m[14]; return o; }, other: { x: 0, y: 0, z: 0 }, scene: null,
    watch() { let o = root; while (o.parent) o = o.parent; if (!o.isScene) return; const before = o.onBeforeRender; P.scene = o; o.onBeforeRender = function (r, s, cam, t) { before.call(this, r, s, cam, t); if (cam !== gfx?.camera || !root.parent) return; const m = cam.matrixWorld.elements, l = P.last; if (Math.hypot(m[12] - l.x, m[13] - l.y, m[14] - l.z) > 12) P.update(cam); }; },
    update(cam) { skins?.update();
      if (!P.scene) P.watch(); const e = P.from(cam); P.eye = e; P.zoom = Math.tan((cam?.fov || 60) * .008727) / .577; P.tick++; glowTime.value = M.clock % 1000;
      // A jump (a checkpoint, a new evening, a camera set somewhere else) or a scope raised: everything at once, or half a house stands there as it looked from the hill. Else a few hundred parts a frame.
      const jump = Math.hypot(e.x - P.last.x, e.y - P.last.y, e.z - P.last.z) > 12, turn = P.zoom / P.last.k > 1.25 || P.zoom / P.last.k < .8; P.last.x = e.x; P.last.y = e.y; P.last.z = e.z; P.last.k = P.zoom; if (jump) for (const h of homes.values()) { h.left = 0; h.at.x = 1e9; }
      let left = jump ? 1e9 : turn || P.busy > 0 ? P.budget * 2 : P.budget; P.busy = turn ? 12 : Math.max(0, P.busy - 1); const mw = cam?.matrixWorld?.elements; for (let pass = 0; pass < 2; pass++) for (const h of homes.values()) { if (mw && seen(h, e, mw, cam) !== (pass === 0)) continue; else if (!mw && pass) break;         // what he looks at comes first
        if (h.thing.gone && !h.parts.length) { for (const f of h.flocks.values()) R.pool.leave(f); h.glow?.free(); homes.delete(h.thing.uid); continue; }
        if (h.hurt) h.look(); const g = h.gap(e); h.inside = g < .5; h.open = h.parts.length < h.total * .86; if ((P.tick + h.thing.uid) % 8 === 0 || h.at.x > 1e8) h.storeys(e); if (h.left || h.inside !== h.was || Math.hypot(h.at.x - e.x, h.at.y - e.y, h.at.z - e.z) > (g < 14 ? .8 : g < 60 ? 5 : 25) || Math.abs(h.zoomed - P.zoom) > .15 * P.zoom) if (left > 0) { const n = Math.min(left, h.left || h.parts.length); left -= n; h.sort(e, n); }
        if (h.glow && (jump || h.glow.dirty || (P.tick + h.thing.uid) % 12 === 0)) h.glow.update(P.lit(h.thing.farm?.id || h.id), g * P.zoom < 60); for (const f of h.flocks.values()) f.flush(); }
      for (const f of P.farFlocks.values()) f.flush(); R.pool.tidy(); net.flush(); if (P.tick % 40 === 0) P.weigh();
    },
    // Everything in its right place at once (after loading, for a picture).
    settle(cam) { P.budget = 1e9; for (const h of homes.values()) h.left = 0; for (const h of homes.values()) h.at.x = 1e9; P.update(cam); for (let i = 0; i < 6 && P.weigh(); i++) { for (const h of homes.values()) { h.left = 0; h.at.x = 1e9; } P.update(cam); } P.budget = 900; },
    count() { let calls = 0, tris = 0; let n = 0, hid = 0; for (const h of homes.values()) { hid += h.hidden.n; for (const f of h.flocks.values()) if (f.n) { calls++; tris += f.n * f.range.tris; n += f.n; } } const far = { calls: 0, tris: 0, n: 0 }; for (const f of P.farFlocks.values()) if (f.n) { far.calls++; far.n += f.n; far.tris += f.n * f.range.tris; } return { calls, tris, n, hidden: hid, far }; } };
  try { gfx?.warm?.(glowSamples()); } catch (e) { console.warn('farm: warm-up', e.message); } const Bevel = P.bevel, Fine = P.fine, Far = P.far;
  // mesh of the fence: always ours, standing or flying
  const net = P.net = new Net(root); net.R = R; const own = L => { for (const p of L) if (p.tags?.has('mesh') && p.batch && p.batch !== net) { p.batch.take(p); net.put(p); } }, moved = R.moved, add = R.add; R.moved = L => { moved(L); own(L); }; R.add = t => { add(t); own(t.parts); };
  R.painter = (p, f) => { const t = p.thing; if (p.tags?.has('mesh')) { R.frame(p, f); p.home = null; net.put(p); return true; } if (!t?.bp?.farm) return false; let h = homes.get(t.uid); if (!h) homes.set(t.uid, h = new Home(P, t)); return h.gain(p, f); };
  return P;
}
