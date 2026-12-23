// Tree generator: grows every tree and shrub of the wood (bark mesh + leaf cards) as plain typed arrays, no three.js, no download.
// Leaf cards point into the foliage sheet (assets/tex/forest-leaves3.webp); wood uses layers of the bark texture array.
// Used by src/forest.js at start-up and by tools/forest/impostors.html, so near trees and far pictures always match.

export function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// Cells in pixels of the 2048 x 4096 sheet: x, y, w, h, then real size in metres (width, height). tools/forest/atlas.py reads this table.
const C = (x, y, w, h, mw, mh) => ({ x, y, w, h, mw, mh });
export const ATLAS = { w: 2048, h: 4096, cells: {
  fir0: C(0, 0, 512, 1024, .75, 1.5), fir1: C(512, 0, 512, 1024, .75, 1.5), fir2: C(1024, 0, 512, 1024, .75, 1.5), hem0: C(1536, 0, 512, 1024, .575, 1.15),
  hem1: C(0, 1024, 512, 1024, .575, 1.15), pine0: C(512, 1024, 512, 1024, .85, 1.7), pine1: C(1024, 1024, 512, 1024, .85, 1.7), dead0: C(1536, 1024, 512, 1024, .9, 1.8),
  maple0: C(0, 2048, 512, 512, 1.3, 1.3), maple2: C(512, 2048, 512, 512, 1.3, 1.3), birch0: C(1024, 2048, 512, 512, 1.2, 1.2), witch0: C(1536, 2048, 512, 512, 1.05, 1.05),
  oak0: C(0, 2560, 512, 512, 1.3, 1.3), beech0: C(512, 2560, 512, 512, 1, 1), beech1: C(1024, 2560, 512, 512, 1, 1), larch0: C(1536, 2560, 512, 512, 1.2, 1.2),
  bare0: C(0, 3072, 512, 512, 1.3, 1.3), bare2: C(512, 3072, 512, 512, 1.3, 1.3), dead1: C(1024, 3072, 512, 512, .85, .85), berry0: C(1536, 3072, 512, 512, .5, .5),
  hobble0: C(0, 3584, 512, 512, 1, 1), striped0: C(512, 3584, 512, 512, 1, 1), laurel0: C(1024, 3584, 512, 512, .7, .7), winter0: C(1536, 3584, 512, 512, .7, .7) } };
// the ends of the pine sprays alone: small tufts that stand up on a bough, so that it has body when seen from the side. (Pieces of cells above: atlas.py does not draw them.)
Object.assign(ATLAS.cells, { tuft0: C(619, 1131, 333, 307, .553, .51), tuft1: C(1079, 1091, 333, 373, .553, .62) });
// Single things on the ground, cells of 256 pixels in the lower strip of assets/tex/forest-ground3.webp (made by tools/forest/floor.py, same order)
export const GROUND = { w: 2048, h: 2048, cells: Object.fromEntries(['maple0', 'maple1', 'maple2', 'maple3', 'oak0', 'oak2', 'beech0', 'beech2', 'birch0', 'birch2', 'oldmaple', 'oldbeech', 'needles', 'moss', 'club', 'cap'].map((n, i) => [n, { x: i % 8 * 256, y: 1536 + (i >> 3) * 256, w: 256, h: 256 }])) };
export const BARK = { birch: 1, maple: 2, pine: 3, dark: 4, dead: 5, beech: 6, bronze: 7, oak: 8 }, BARKS = 8;       // layer + 1 in the bark array; metres one repeat covers:
export const BARKM = [0, 1.1, 1.25, 1.5, 1.4, 1.2, 1.5, .9, 1.4];

const V = (x, y, z) => [x, y, z], add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const sm = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };

// Collects one mesh. nor = normal + ambient light 0..127; dat = kind (0 card, else bark layer), bend 0..255, random, 255 = a card whose leaves may have fallen;
// rad = radius of the tube at that vertex, so that a thinner or thicker tree can share the mesh.
// Bark round a stem: whole widths of the picture round a thick one; a thin one takes a strip as wide as itself, there and back again, so that nothing is squeezed and no seam shows.
const wrap = (circ, M, sides, rnd) => { const q = circ / M; if (q >= .8) { const n = Math.max(1, Math.round(q)); return s => s / sides * n; } const h = sides + 1 >> 1, w = Math.max(.05, q * .62), u0 = rnd * .37 + .05; return s => u0 + w * (s <= h ? s / h : (sides - s) / (sides - h)); };
class Mesh {
  constructor(H, crown) { this.r = []; this.w = []; this.p = []; this.n = []; this.uv = []; this.d = []; this.i = []; this.stems = []; this.H = H; this.crown = crown; }
  vert(p, n, u, v, kind, bend, rnd, ao, rad = 0, leaf = 0) { this.p.push(p[0], p[1], p[2]); this.r.push(rad); this.n.push(n[0] * 127, n[1] * 127, n[2] * 127, clamp(ao) * 127); this.uv.push(u, v); this.d.push(kind, clamp(bend) * 255, rnd * 255, leaf * 255); return this.p.length / 3 - 1; }
  ring(a, b, sides) { for (let s = 0; s < sides; s++) this.w.push(a + s, a + s + 1, b + s, a + s + 1, b + s + 1, b + s); }
  // Tube along pts with radius r(t); seam vertex doubled so the bark wraps cleanly.
  tube(pts, rad, sides, bark, bend0, bend1, rnd, ao = null) {
    const n = pts.length, M = BARKM[bark], U = wrap(rad(0) * 6.283, M, sides, rnd); let ax = null, len = 0, prev = -1;
    for (let k = 0; k < n; k++) {
      const t = k / (n - 1), d = norm(add(pts[Math.min(k + 1, n - 1)], pts[Math.max(k - 1, 0)], -1)); if (k) len += Math.hypot(...add(pts[k], pts[k - 1], -1));
      ax = ax ? norm(add(ax, d, -dot(ax, d))) : norm(cross(d, Math.abs(d[1]) > .9 ? [1, 0, 0] : [0, 1, 0])); const az = cross(d, ax), base = this.p.length / 3, r = rad(t), sh = ao ? ao(pts[k]) : this.shade(pts[k]);
      for (let s = 0; s <= sides; s++) { const a = s / sides * 6.28318, nn = add([ax[0] * Math.cos(a), ax[1] * Math.cos(a), ax[2] * Math.cos(a)], az, Math.sin(a)); this.vert(add(pts[k], nn, r), nn, U(s), len / M * (bark === 1 ? 1.75 : 1), bark, bend0 + (bend1 - bend0) * t, rnd, sh, r); }
      if (prev >= 0) this.ring(prev, base, sides); prev = base;
    }
  }
  // The stem: spreads into root ridges at the foot, slightly out of round, with lumps. hs: heights of the rings.
  stem(pts, rad, sides, bark, bend1, rnd, hs, { flare = 1, lumps = null, ao = null } = {}) {
    const M = BARKM[bark], y0 = pts[0][1], y1 = pts[pts.length - 1][1], ridges = 4 + Math.floor(rnd * 3.99), U = wrap(rad(.05) * 6.283, M, sides, rnd), ph = rnd * 9; let prev = -1;
    const R = (a, y, t) => {
      const base = rad(t), yy = Math.max(y, -.12), w = a + Math.sin(a * 2 + ph) * .28 + yy * .15; let k = 1 + .035 * Math.sin(a * 2 + y * .7 + ph) + .025 * Math.sin(a * 5 + y * 1.7 + ph * 3);
      if (flare) { const c = Math.pow(.5 + .5 * Math.cos(w * ridges + ph * 5), 1.6), c2 = .5 + .5 * Math.cos(w * ridges * .5 + ph); k += flare * ((.10 + .62 * c * (.6 + .4 * c2)) * Math.exp(-yy / (.16 + base * .55)) + .12 * c * Math.exp(-yy / (.7 + base * 2))); }
      let r = base * k; if (lumps) for (const [ly, la, lr, ls] of lumps) { const da = Math.atan2(Math.sin(a - la), Math.cos(a - la)); r += lr * Math.exp(-(((y - ly) / ls) ** 2) - (da * da) / (.18 + ls * .5)); } return r;
    };
    for (const y of hs) {
      if (y > y1) break; const t = (y - y0) / (y1 - y0), p = at(pts, t), base = this.p.length / 3, sh = (ao ? ao(p) : this.shade(p)) * (.62 + .38 * sm(-.05, .55, y)), rr = rad(t);
      for (let s = 0; s <= sides; s++) { const a = s / sides * 6.28318, c = Math.cos(a), q = Math.sin(a), r = R(a, y, t), e = .09, ra = (R(a + e, y, t) - R(a - e, y, t)) / (2 * e), ry = (R(a, y + .05, t) - R(a, y - .05, t)) / .1, n = norm([c * r + q * ra, -ry * r, q * r - c * ra]); this.vert([p[0] + c * r, p[1], p[2] + q * r], n, -U(s), y / M * (bark === 1 ? 1.75 : 1), bark, bend1 * t, rnd, sh, r); }
      if (prev >= 0) for (let s = 0; s < sides; s++) this.w.push(prev + s, base + s, prev + s + 1, prev + s + 1, base + s, base + s + 1); prev = base;
    }
  }
  // light that reaches a point inside the crown: the outside is open, the inside a little darker (the dark of the wood itself comes from the renderer)
  shade(p) { const c = this.crown, h = clamp((p[1] - c.lo) / (this.H - c.lo)), R = c.r(h) + .3, d = Math.hypot(p[0], p[2]) / R; return clamp(.58 + .32 * clamp(Math.max(d * d, (h - .72) * 3.2)) + .12 * h); }
  // Leaf card: base point, growth direction, facing, scale; bent over its length and folded along the middle.
  card(cell, b, dir, face, size, bend, rnd, { segs = 2, droop = .2, fold = 0, soft = .55, wide = 1, ao = null, leaf = LEAFY.test(cell) ? 1 : BARE.test(cell) ? .3 : 0 } = {}) {
    const c = ATLAS.cells[cell], y = norm(dir), f0 = norm(add(face, y, -dot(face, y))), x = cross(y, f0), L = c.mh * size, W = c.mw * size * wide, cols = fold ? 2 : 1, base = this.p.length / 3, e = 3;
    const u0 = (c.x + e) / ATLAS.w, u1 = (c.x + c.w - e) / ATLAS.w, v0 = 1 - (c.y + c.h - 1) / ATLAS.h, v1 = 1 - (c.y + e) / ATLAS.h, flip = rnd > .5, cr = this.crown; let p = b, d = y;
    for (let k = 0; k <= segs; k++) {
      const t = k / segs, f = cross(x, d); if (k) p = add(p, d, L / segs); d = norm(add(d, [0, -1, 0], droop / segs));
      const mid = V(0, cr.lo + (this.H - cr.lo) * .42, 0), out = norm([p[0] - mid[0], (p[1] - mid[1]) * .8 + .8, p[2] - mid[2]]);
      for (let j = 0; j <= cols; j++) {
        const s = j / cols - .5, q = add(add(p, x, s * W), f, fold ? Math.abs(s) * 2 * fold * W : 0), nf = dot(f, out) < 0 ? [-f[0], -f[1], -f[2]] : f, n = norm(mix(nf, out, soft));
        this.vert(q, n, flip ? u1 - (u1 - u0) * (j / cols) : u0 + (u1 - u0) * (j / cols), v0 + (v1 - v0) * t, 0, bend + t * .12, rnd, ao !== null ? ao : this.shade(q), 0, leaf);
      }
      if (k) for (let j = 0; j < cols; j++) { const a = base + (k - 1) * (cols + 1) + j, q = a + cols + 1; this.i.push(a, a + 1, q, a + 1, q + 1, q); }
    }
  }
  // bracket fungus: a half disc standing out of the stem
  shelf(p, out, r) { const sd = norm(cross(out, [0, 1, 0])), b = this.p.length / 3, n = 5; for (let k = 0; k <= n; k++) { const a = (k / n - .5) * 3.1, o = add(add(p, out, Math.cos(a) * r), sd, Math.sin(a) * r); this.vert(o, norm([out[0] * .5, .8, out[2] * .5]), k / n, .5, BARK.dead, 0, .95, 1); } const c = this.vert(add(p, [0, 1, 0], r * .38), [0, 1, 0], .5, .8, BARK.dead, 0, .95, .9), u = this.vert(add(p, [0, -1, 0], r * .12), [0, -1, 0], .5, .2, BARK.dead, 0, .95, .5); for (let k = 0; k < n; k++) this.w.push(b + k, c, b + k + 1, b + k, b + k + 1, u); }
  done() {
    const big = this.p.length / 3 > 65535 ? Uint32Array : Uint16Array;
    return { pos: new Float32Array(this.p), rad: new Float32Array(this.r), nor: new Int8Array(this.n), uv: new Float32Array(this.uv.map((q, i) => this.d[(i >> 1) * 4] && !this.sheet ? q / 32 : q)), dat: new Uint8Array(this.d), wood: new big(this.w), leaf: new big(this.i), stems: this.stems, tris: (this.i.length + this.w.length) / 3 };
  }
}
// A wandering path: start, direction, length, points; pull bends it up (+) or down (-).
function walk(R, p, d, L, n, wob, pull = 0) { const o = [p]; d = norm(d); let w = V(R() - .5, R() - .5, R() - .5); for (let i = 0; i < n; i++) { w = mix(w, V(R() - .5, R() - .5, R() - .5), .5); d = norm(add(add(d, w, wob * 2 / n), [0, 1, 0], pull / n)); p = add(p, d, L / n); o.push(p); } return o; }
const at = (P, t) => { const f = clamp(t) * (P.length - 1), i = Math.min(Math.floor(f), P.length - 2); return mix(P[i], P[i + 1], f - i); }, dirAt = (P, t) => { const i = Math.min(Math.floor(clamp(t) * (P.length - 1)), P.length - 2); return norm(add(P[i + 1], P[i], -1)); };
const GOLD = 2.39996, LEAFY = /^(maple|birch|oak|beech|larch|striped|hobble|witch|berry)/, BARE = /^(bare|dead)/, thin = (P, k) => P.filter((_, i) => i % k === 0 || i === P.length - 1);
const LOW = [-.45, -.12, 0, .06, .14, .25, .42, .68, 1.1, 1.7, 2.5];                                      // rings of a stem near the ground
const rings = (from, to, step) => { const o = []; for (let y = from; y < to - step * .4; y += step) o.push(y); o.push(to); return o; };
function stand(m, trunk, tr, o, lod, rnd, bend1, ao = null) { // one stem in two pieces: round and finely ringed at eye level, plain above
  const y1 = trunk[trunk.length - 1][1], from = m.w.length, big = o.r > .09, x = { flare: o.flare ?? clamp(o.r / .16, .3, 1), lumps: o.lumps, ao };
  if (lod) { m.stem(trunk, tr, big ? 6 : 5, o.bark, bend1, rnd, [-.4, 0, .3, 1, ...rings(3, y1, big ? 4 : 3.4)].filter(y => y <= y1), x); m.stems.push([from, m.w.length]); return; }
  m.stem(trunk, tr, big ? 15 : 9, o.bark, bend1 * .1, rnd, big ? LOW : LOW.filter((_, i) => i % 2 === 0), x); m.stem(trunk, tr, big ? 9 : 6, o.bark, bend1, rnd, rings(2.5, y1, big ? 1.5 : 1.7), { ...x, flare: 0 }); m.stems.push([from, m.w.length]);
}

// Broadleaf tree. o: H height, lo crown base, R crown radius, r stem radius, bark, cells, leaves (cards per twig end when all are on), limbs, angle, twist, size,
// fork: stem splits into that many leaders at the crown base; stubs: dead snags below the crown
function broad(seed, o, lod) {
  const R = rng(seed), K = rng(seed + 991), H = o.H, prof = h => o.R * Math.pow(Math.max(0, Math.sin(Math.pow(clamp(h, 0, 1), o.pw || .85) * 2.60 + .40)), .75), m = new Mesh(H, { lo: o.lo, r: prof });
  const keep = [1, .59][lod], grow = [1, 1.29][lod] /* third round: at 30 to 60 m a card was as large as a hand at arm's length; more and smaller ones, the same share of sky */, stems = o.stems || 1, sub = o.sub ?? 1.6, dens = o.dens ?? 1.3;
  const one = (cell, p, d, s, bias) => { const hh = clamp((p[1] - o.lo) / (H - o.lo)), out = norm([p[0], .4 + (R() - .3), p[2]]), dd = norm(add(add(d, out, .5), V(R() - .5, R() - .62, R() - .5), bias)), face = norm(add(add(V(R() - .5, R() - .5, R() - .5), [0, 1, 0], .45), out, .25)), rnd = R(), leaf = LEAFY.test(cell); if (K() < keep) m.card(cell, p, dd, face, s * grow, clamp(hh * .5 + .35), rnd, { segs: lod ? 1 : 2, droop: leaf ? .35 : .05, soft: leaf ? .6 : .35 }); };
  const tip = (p, d, n) => { // a twig end: always its bare twigs, and the leaves that may still hang there
    if (R() < (o.twig ?? .8)) one(o.twigs[Math.floor(R() * o.twigs.length)], p, d, o.size * (.95 + R() * .5), .7); const q = n * o.leaves; for (let i = 0; i < q; i++) if (R() < q - i) one(o.cells[Math.floor(R() * o.cells.length)], p, d, o.size * (.72 + R() * .45), 1.25);
  };
  const branch = (p0, d0, L, r0, h, lev) => {
    const seg = lev ? 5 : 6, limb = walk(R, p0, d0, L, seg, o.twist, o.pull ?? .35), lr = q => r0 * (1 - q * .85) + .004, ns = Math.max(2, Math.round(L * sub)); let side = R() < .5 ? 1 : -1;
    m.tube(lod ? thin(limb, 2) : limb, lr, lod ? 3 : r0 > .045 ? 6 : 4, o.bark === BARK.birch && r0 < .05 ? BARK.dark : o.bark, .12 + h * .2, .5, R());
    for (let j = 0; j < ns; j++) {
      const q = .22 + .76 * (j + R() * .8) / ns, p1 = at(limb, q), dl = dirAt(limb, q), sd = norm(cross(dl, [0, 1, 0])); side = -side;
      const ls = Math.min(3.2, L * (.52 - q * .27)) * (.7 + R() * .6) + .25, d1 = norm(add(add(dl, sd, side * (.7 + R() * .5)), [0, 1, 0], (R() - .35) * .7)), s = walk(R, p1, d1, ls, 3, o.twist * 1.3, .25), rr = Math.min(.03, lr(q) * .6);
      if (!lod || K() < .35) m.tube(lod ? [s[0], s[3]] : s, x => rr * (1 - x * .75) + .003, 3, o.bark === BARK.birch ? BARK.dark : o.bark, .3 + h * .2, .6, R());
      const nc = Math.max(1, Math.round(ls * dens)); for (let c = 0; c < nc; c++) tip(at(s, (c + .5 + R() * .4) / nc), dirAt(s, (c + .5) / nc), 1); tip(s[3], dirAt(s, 1), 1);
    }
    tip(limb[seg], dirAt(limb, 1), 2); return limb;
  };
  for (let st = 0; st < stems; st++) {
    const a0 = st / stems * 6.283 + R() * 1.4, lean = stems > 1 ? .10 + R() * .12 : o.lean ?? .02, hs = H * (st ? .74 + R() * .2 : 1), rs = o.r * (stems > 1 ? .78 : 1), fork = o.fork && stems === 1, top = fork ? o.lo + (H - o.lo) * .38 : hs * .95;
    const trunk = walk(R, V(stems > 1 ? Math.cos(a0) * o.r * 1.1 : 0, -.45, stems > 1 ? Math.sin(a0) * o.r * 1.1 : 0), V(Math.cos(a0) * lean, 1, Math.sin(a0) * lean), top + .45, 16, o.wob || .10, .10), y1 = trunk[16][1], tEnd = fork ? .62 : 0;
    const tr = t => rs * ((1 - tEnd) * Math.pow(1 - t, .8) * .93 + tEnd * (1 - t * .25) + .05); stand(m, trunk, tr, o, lod, R(), .35);
    for (let k = 0, n = o.stubs || 0; k < n; k++) { const y = 2 + (o.lo - 1.5) * R(), a = R() * 6.283, el = -.1 + R() * .7, L = .15 + R() * R() * 1.6, p = at(trunk, clamp((y + .45) / (y1 + .45))), d = V(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)); if (lod && k % 3) continue; m.tube(lod ? [p, add(p, d, L)] : walk(R, p, d, L, 3, .35, -.05), x => (.010 + L * .012) * (1 - x * .6), 3, BARK.dead, .02, .2, R()); if (L > .7 && R() < .7) m.card('dead1', add(p, d, L * .7), d, V(R() - .5, 1, R() - .5), .5 + R() * .5, .3, R(), { segs: 1, droop: .15, soft: .15 }); }
    if (fork) { // leaders climb steeply from the split and carry the crown
      const p = trunk[16], n = o.fork, a1 = R() * 6.283; for (let k = 0; k < n; k++) { const a = a1 + k / n * 6.283 + (R() - .5) * .7, el = 1.02 + R() * .32, L = (H - p[1]) * (.86 + R() * .2) / Math.sin(el), pts = walk(R, add(p, [0, -1, 0], .25 + R() * .5), V(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)), L, 8, o.twist * .55, .3), r0 = rs * .58 / Math.sqrt(n / 2.2), lr = q => r0 * Math.pow(1 - q, .8) + .006; m.tube(lod ? thin(pts, 3) : pts, lr, lod ? 4 : 7, o.bark, .1, .45, R());
        const nb = Math.max(3, Math.round(o.limbs / n)); for (let i = 0; i < nb; i++) { const q = .16 + .8 * (i + R() * .7) / nb, b = at(pts, q), h = clamp((b[1] - o.lo) / (H - o.lo)), dl = dirAt(pts, q), aa = i * GOLD + a, e2 = .35 + R() * .6, out = norm(add(V(Math.cos(aa), 0, Math.sin(aa)), norm([b[0], 0, b[2]]), .75)), lb = prof(clamp(h + .1)) * (.34 + R() * .42) * (1 - q * .35); branch(b, norm(add(mix(out, dl, .35), [0, 1, 0], e2 * .5)), lb, Math.min(lr(q) * .6, .014 * lb + .010), h, 1); } tip(pts[8], dirAt(pts, 1), 3); }
    } else tip(trunk[16], V(0, 1, 0), 3);
    const nl = Math.round(fork ? o.limbs * .35 : o.limbs / (stems > 1 ? 1.7 : 1)); let phi = R() * 6.283;
    for (let i = 0; i < nl; i++) { const u = (i + R() * .7) / nl, y = o.lo * (st ? .9 : 1) + (y1 - .15 - o.lo) * Math.pow(u, .9), t = clamp((y + .45) / (y1 + .45)), h = clamp((y - o.lo) / (H - o.lo)); phi += GOLD + (R() - .5) * .7; const el = o.angle + (1.15 - o.angle) * h * .75 + (R() - .5) * .3, L = prof(clamp(h + .16)) * (.55 + R() * R() * .85) / Math.max(.55, Math.cos(el * .85)); if (L > .45) branch(at(trunk, t), V(Math.cos(phi) * Math.cos(el), Math.sin(el), Math.sin(phi) * Math.cos(el)), L, Math.min(tr(t) * .55, (.007 + .03 * o.r) * L + .005 + .02 * o.r), h, 0); }
  }
  return m.done();
}

// Conifer. o: H, lo, R, r, cells, prof(h) 0..1, step (m between branches), el(h) angle, droop, side (side sprays per metre), hang (sprays under the branch per metre), size, dead (dry branches below the crown)
function conifer(seed, o, lod) {
  const R = rng(seed), K = rng(seed + 991), H = o.H, prof = h => o.R * o.prof(h), m = new Mesh(H, { lo: o.lo, r: prof }), cl = ATLAS.cells[o.cells[0]].mh;
  const trunk = walk(R, V(0, -.45, 0), V((R() - .5) * .04, 1, (R() - .5) * .04), H * .985 + .45, 18, o.wob || .05, .12); if (o.nod) { const a = R() * 6.283; for (const [k, f] of [[16, .06], [17, .28], [18, .75]]) trunk[k] = add(trunk[k], [Math.cos(a), -.35, Math.sin(a)], o.nod * f); }
  const top = trunk[18][1], tr = t => o.r * (Math.pow(1 - t, .9) * .95 + .02), T = y => clamp((y + .45) / (top + .45)); stand(m, trunk, tr, o, lod, R(), .3);
  const put = (P, t, side, s, rnd, h, main) => { // one spray lying along the branch, or off to one side of it
    const b = at(P, t), d = dirAt(P, t), sd = norm(cross(d, [0, 1, 0])), dir = main ? d : norm(add(d, sd, side * (.75 + rnd * .35))), up = norm(add(cross(sd, d), sd, (R() - .5) * (main ? .6 : 1.5)));
    m.card(o.cells[Math.floor(R() * o.cells.length)], b, dir, up, s, clamp(.2 + h * .3 + t * .25), rnd, { segs: main && !lod ? 3 : lod || s < .55 ? 1 : 2, droop: o.droop * (.7 + R() * .6), wide: (o.wide || 1) * (lod ? 1.15 : 1), fold: lod ? 0 : main ? .10 : 0, soft: lod ? .72 : .52, leaf: o.shed ? 1 : 0 });
  };
  let phi = R() * 6.283, y = o.lo;
  while (y < H * .985) {
    const h = (y - o.lo) / (H - o.lo), whorl = o.whorl ? 3 + Math.floor(R() * 3) : 1;
    for (let w = 0; w < whorl; w++) {
      phi += o.whorl ? 6.283 / whorl + (R() - .5) * .7 : GOLD + (R() - .5) * .5; const gap = o.gap && R() < o.gap * (1 - h), L = prof(h) * (gap ? .35 : .62 + R() * .5); if (L < .12) continue;
      const el = o.el(h) + (R() - .5) * .42, p0 = at(trunk, T(y + (R() - .5) * .15)), br = walk(R, p0, V(Math.cos(phi) * Math.cos(el), Math.sin(el), Math.sin(phi) * Math.cos(el)), L, 5, o.wobb || .12, o.pull(h)), rb = Math.min(tr(T(y)) * .5, .006 + L * .0085);
      if (!lod || L > 1.6) m.tube(lod || L < 1.5 ? [br[0], br[2], br[5]] : [br[0], br[1], br[3], br[5]], x => rb * (1 - x * .8) + .003, 3, o.bark, .12 + h * .2, .5, R());
      const s0 = clamp(L / cl, .28, 1.05) * o.size, start = clamp(1 - cl * s0 * .86 / L); if (gap) { if (!lod) m.card('dead0', p0, dirAt(br, 0), [0, 1, 0], clamp(L / 1.8, .3, .9), .3, R(), { segs: 1, droop: .15, soft: .2 }); continue; }
      put(br, start, 0, s0 * (lod ? 1.2 : 1), R(), h, true);
      const n = Math.round(L * o.side * (lod ? .40 : 1)); let sd = 1; for (let j = 0; j < n; j++) { const t = o.from + (.92 - o.from) * (j + R() * .8) / n; sd = -sd; put(br, t, sd, clamp((1 - t * .72) * L * .55 / cl + .16, .24, 1) * o.size * (lod ? 1.42 : 1), R(), h, false); }
      // sprays that hang under the branch (hemlock, spruce) or stand up on it (pine): without them a conifer vanishes seen from the side
      const nh = Math.round(L * o.hang * (lod ? o.tuft ? .25 : .40 : 1) + R()); for (let j = 0; j < nh; j++) {
        if (o.tuft) { const t = .30 + .72 * Math.pow((j + R()) / nh, .8), tt = Math.min(1, t), d = dirAt(br, tt), s2 = norm(cross(d, [0, 1, 0])), wd = (1 - tt * .62) * Math.min(L * .30, 1.1), q = (R() * 2 - 1), b = add(add(at(br, tt), s2, q * wd), [0, 1, 0], Math.abs(q) * wd * .12 - .05), a = R() * 6.283; m.card(o.tuft[Math.floor(R() * o.tuft.length)], b, norm(add(add(add([0, 1, 0], d, .35 + R() * .75), s2, q * .8), V(R() - .5, 0, R() - .5), .5)), V(Math.cos(a), .25, Math.sin(a)), o.size * o.tuftS * (.75 + R() * .5) * (lod ? 1.8 : 1), clamp(.3 + h * .3 + tt * .3), R(), { segs: 1, droop: 0, soft: .6, wide: lod ? 1.2 : 1.05 }); continue; } const t = .18 + .8 * (j + R()) / nh, d = dirAt(br, t), s2 = norm(cross(d, [0, 1, 0])), q = R() < .5 ? 1 : -1, s = clamp((1 - t * .6) * L * .34 / cl + .2, .24, .7) * o.size * (lod ? 1.4 : 1); m.card(o.cells[Math.floor(R() * o.cells.length)], at(br, t), norm(add(add(d, s2, q * (.2 + R() * .7)), [0, 1, 0], o.lift * (.55 + R() * .8))), norm(add(add(s2, d, (R() - .5) * 1.2), [0, 1, 0], .5)), s, clamp(.25 + h * .3 + t * .25), R(), { segs: lod || s < .5 ? 1 : 2, droop: o.lift < 0 ? .35 : -.1, wide: (o.wide || 1) * (lod ? 1.15 : 1), soft: lod ? .72 : .55, leaf: o.shed ? 1 : 0 }); }
    }
    y += o.step * (.7 + R() * .6) * (.55 + .6 * (1 - h)) * (lod ? 1.28 : 1);
  }
  if (!o.nod) for (let k = 0; k < 3; k++) m.card(o.cells[0], at(trunk, .955), V((R() - .5) * .5, 1, (R() - .5) * .5), V(R() - .5, .1, R() - .5), .5 * o.size, .6, R(), { segs: 1, droop: 0 }); else for (let k = 0; k < 4; k++) m.card(o.cells[0], at(trunk, .90 + k * .03), add(dirAt(trunk, .97), V(R() - .5, R() * .4, R() - .5), .5), V(R() - .5, .4, R() - .5), .55 * o.size, .6, R(), { segs: 2, droop: .8 });
  if (o.dead) for (let k = 0, n = lod ? o.dead * .4 : o.dead; k < n; k++) { // dead lower branches, the forest-floor signature of a conifer stand
    const yy = .9 + (o.lo * 1.15 - .9) * R(), a = R() * 6.283, el = -.16 + R() * .3, s = (.3 + R() * .75) * (o.deadS || 1); m.card('dead0', at(trunk, T(yy)), V(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)), V(R() - .5, 1, R() - .5), s, .12, R(), { segs: 1, droop: .15, soft: .15, ao: .8 });
  }
  return m.done();
}
// Dead standing stem: broken top, few stubs, brackets of fungus
function snag(seed, o, lod) {
  const R = rng(seed), m = new Mesh(o.H, { lo: 0, r: () => 1 }), full = () => .95, trunk = walk(R, V(0, -.45, 0), V((R() - .5) * .12, 1, (R() - .5) * .12), o.H + .45, 16, .09, .05), tr = t => o.r * (1 - t * .55) * (t > .975 ? .4 : 1); stand(m, trunk, tr, o, lod, R(), .1, full);
  for (let k = 0; k < o.stubs; k++) { const t = .2 + R() * .77, a = R() * 6.283, el = R() * .6 - .1, L = .25 + R() * R() * o.arm, p = at(trunk, t), d = V(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)), b = walk(R, p, d, L, 4, .3, .05); if (lod && k % 2) continue; m.tube(lod ? [b[0], b[4]] : b, x => (.012 + L * .012) * (1 - x * .7), lod ? 3 : 5, o.bark, .05, .2, R(), full); if (R() < .6) m.card(o.fine || 'dead1', b[4], d, V(R() - .5, 1, R() - .5), .6 + R() * .6, .3, R(), { segs: 1, droop: .1, soft: .1, ao: .95 }); }
  if (!lod) for (let k = 0; k < (o.fungi || 0); k++) { const t = .06 + R() * .55, a = (k > 3 ? 2.4 : .6) + R() * .9, d = V(Math.cos(a), 0, Math.sin(a)); m.shelf(add(at(trunk, t), d, tr(t) * .92), d, .05 + R() * .09); }
  return m.done();
}
// Young trees: one thin stem with flat sprays. bare: share of twig ends without leaves even when all are on
function sapling(seed, o, lod) {
  const R = rng(seed), K = rng(seed + 5), m = new Mesh(o.H, { lo: 0, r: () => o.R * .8 }), t0 = walk(R, V(0, -.2, 0), V((R() - .5) * .25, 1, (R() - .5) * .25), o.H + .1, 7, o.wob ?? .25, .2); let phi = 0; m.tube(lod ? thin(t0, 3) : t0, t => o.r * (1 - t * .85) + (t < .01 ? o.r * .4 : 0), lod ? 3 : 6, o.bark, 0, .5, R());
  for (let i = 0; i < o.n; i++) { phi += GOLD; const u = (i + R()) / o.n, t = (o.from ?? .16) + (1 - (o.from ?? .16)) * u, L = o.R * (1.15 - u * .75) * (.6 + R() * .6), p = at(t0, t), el = (o.el ?? .15) + u * .6 + (R() - .5) * .4, d = V(Math.cos(phi) * Math.cos(el), Math.sin(el), Math.sin(phi) * Math.cos(el)), b = walk(R, p, d, L, 4, .62, 0); if (!lod) { m.tube(b, x => o.r * .32 * (1 - x * .7), 3, o.bark, .3, .6, R()); for (const [q, f] of [[4, .62], [2, .42]]) m.card(K() < .6 ? 'bare2' : 'bare0', b[q], norm(add(dirAt(b, q / 4), V(K() - .5, K() * .4, K() - .5), .9)), norm(add([0, 1, 0], V(K() - .5, 0, K() - .5), .9)), o.size * f * (.8 + K() * .5), .55, K(), { segs: 1, droop: .1, soft: .3, ao: .8 }); }
    for (let c = 0, n = Math.max(1, Math.round(L * o.dens)); c < n; c++) { const q = b[2 + Math.floor(R() * 3)], dd = norm(add(d, V(R() - .5, R() * .5 - .3, R() - .5), 1.3)), bare = R() < (o.bare ?? 0), cell = bare ? 'bare2' : o.cells[Math.floor(R() * o.cells.length)]; if (K() < (lod ? .72 : 1)) m.card(cell, q, dd, norm(add([0, 1, 0], V(R() - .5, 0, R() - .5), .9)), o.size * (.75 + R() * .5) * (lod ? 1.18 : 1), .55, R(), { segs: lod ? 1 : 2, droop: .3, soft: .35, ao: .72 + u * .28 }); } }
  return m.done();
}
// Shrubs: several stems from one foot. o: stems, H, R, cells, size, per (cards on a stem), arch (how far they bend over), twig (share of bare cards)
function shrub(seed, o, lod) {
  const R = rng(seed), K = rng(seed + 3), m = new Mesh(o.H, { lo: 0, r: () => o.R });
  for (let s = 0; s < o.stems; s++) { const a = s * GOLD + R() * .8, out = o.R / o.H * (.35 + R() * .8), L = o.H * (.6 + R() * .5), P = walk(R, V(Math.cos(a) * o.R * .12, -.1, Math.sin(a) * o.R * .12), V(Math.cos(a) * out, 1, Math.sin(a) * out), L, 5, o.wob ?? .35, o.arch ?? -.1); if (!lod || s % 2 === 0) m.tube(lod ? [P[0], P[3], P[5]] : P, t => o.r * (1 - t * .7), lod ? 3 : 4, o.bark, 0, .5, R());
    for (let c = 0; c < o.per; c++) { const t = (o.from ?? .3) + (1 - (o.from ?? .3)) * (c + R() * .7) / o.per, b = c * GOLD + a, d = norm(add(dirAt(P, t), V(Math.cos(b), (R() - .3) * .8, Math.sin(b)), .9 * (1 - t * .5))), bare = R() < (o.twig ?? 0), cell = bare ? 'bare2' : o.cells[Math.floor(R() * o.cells.length)]; if (K() < (lod ? .62 : 1)) m.card(cell, at(P, t), d, norm(add([0, 1, 0], V(R() - .5, R() * .4, R() - .5), 1)), o.size * (.7 + R() * .55) * (lod ? 1.22 : 1), .3 + t * .4, R(), { segs: lod ? 1 : 2, droop: o.droop ?? .3, soft: .3, ao: .66 + t * .34 }); } }
  return m.done();
}
// Creeping juniper: a disc of upswept sprays, seldom above the knee
function disc(seed, o, lod) { const R = rng(seed), m = new Mesh(o.H, { lo: 0, r: () => o.R }), n = lod ? 22 : o.n; for (let i = 0; i < n; i++) { const a = i * GOLD, q = Math.sqrt((i + .5) / n), d = V(Math.cos(a), .45 + (1 - q) * .8 + R() * .3, Math.sin(a)); m.card(o.cells[i % o.cells.length], V(Math.cos(a) * q * o.R * .72, .02, Math.sin(a) * q * o.R * .72), d, V(R() - .5, 1, R() - .5), o.size * (.8 + R() * .5) * (lod ? 1.5 : 1), .25, R(), { segs: lod ? 1 : 2, droop: .1, soft: .45, ao: .6 + R() * .3 }); } return m.done(); }

const B = BARK, hemEl = h => -.05 + h * .75, hemPull = h => -.6 + h * .4, cone = p => h => Math.pow(1 - h, p);
const hard = (H, seed, lo, R, r, bark, cells, x = {}) => [broad, seed, { H, lo: H * lo, R, r, bark, cells, twigs: ['bare0', 'bare0', 'bare2'], leaves: 1.25, limbs: 13, angle: .55, twist: .34, size: .82, stubs: 5, ...x }];
const hem = (H, seed, lo, R, r, x = {}) => [conifer, seed, { H, lo, R, r, bark: B.dark, cells: ['hem0', 'hem1'], prof: h => Math.pow(1 - h, .70) * (.70 + .30 * Math.min(1, h * 5)), step: .24, hang: 2.6, lift: -.75, el: hemEl, pull: hemPull, droop: .75, side: 4.2, from: .22, size: 1.0, wide: .84, dead: 10, nod: .8, ...x }];
const spr = (H, seed, lo, R, r, x = {}) => [conifer, seed, { H, lo, R, r, bark: B.dark, cells: ['fir0', 'fir1', 'fir2'], prof: cone(.80), step: .17, hang: 3.6, lift: -.55, el: h => -.18 + h * .8, pull: () => .34, droop: .18, side: 3.0, from: .24, size: .95, wide: .62, dead: 14, ...x }];
const pin = (H, seed, lo, R, r, x = {}) => [conifer, seed, { H, lo, R, r, bark: B.pine, cells: ['pine0', 'pine1'], prof: h => Math.pow(1 - h, .5) * (.80 + .20 * Math.sin(h * 14 + seed)), whorl: 1, step: 1.0, hang: 13, tuft: ['tuft0', 'tuft1'], tuftS: .74, lift: .7, el: h => .06 + h * .78, pull: () => .38, droop: -.30, side: 1.9, from: .30, size: .92, wide: .72, dead: 16, deadS: 1.3, wob: .035, wobb: .3, gap: .12, ...x }];
// kind: species group for colour and what is left of its leaves; heights are at scale 1; far: gets a far picture
export const VARIANTS = [
  { name: 'hemlockA', kind: 'hemlock', g: hem(21, 101, 2.2, 3.9, .24) }, { name: 'hemlockB', kind: 'hemlock', g: hem(22, 137, 9, 3.4, .22, { dead: 22, gap: .12 }) }, { name: 'hemlockC', kind: 'hemlock', g: hem(12, 149, 1.6, 2.6, .10, { step: .24 }) },
  { name: 'spruceA', kind: 'spruce', g: spr(15, 211, .9, 2.5, .15) }, { name: 'spruceB', kind: 'spruce', g: spr(16, 223, 6.2, 1.9, .13, { dead: 34, gap: .15 }) }, { name: 'firA', kind: 'spruce', g: spr(12, 229, 3.2, 1.5, .08, { dead: 24, prof: cone(.95), step: .24 }) },
  { name: 'pineA', kind: 'pine', g: pin(25, 307, 13, 4.1, .27) }, { name: 'pineB', kind: 'pine', g: pin(20, 331, 6.5, 4.9, .27, { dead: 24 }) },
  { name: 'birchA', kind: 'birch', g: hard(19, 401, .52, 2.7, .11, B.birch, ['birch0'], { limbs: 17, angle: .85, twist: .3, pull: -.05, size: .78, twigs: ['bare2'], wob: .16, stubs: 3 }) },
  { name: 'birchB', kind: 'birch', g: hard(16, 419, .42, 3.4, .10, B.birch, ['birch0'], { stems: 3, limbs: 15, sub: 1.3, angle: .85, pull: -.05, size: .82, twigs: ['bare2'], wob: .2, stubs: 2 }) },
  { name: 'birchC', kind: 'birch', g: hard(15, 433, .55, 2.0, .065, B.birch, ['birch0'], { limbs: 10, angle: .8, pull: -.1, size: .7, twigs: ['bare2'], wob: .42, lean: .1, stubs: 2 }) },
  { name: 'mapleA', kind: 'maple', g: hard(21, 503, .54, 3.6, .15, B.maple, ['maple2', 'maple0', 'maple2'], { fork: 3, limbs: 15 }) }, { name: 'mapleB', kind: 'maple', g: hard(19, 521, .50, 3.1, .12, B.maple, ['maple0', 'maple2'], { limbs: 17, angle: .62, lumps: [[1.5, 1.1, .05, .24]] }) },
  { name: 'mapleC', kind: 'maple', g: hard(21, 547, .30, 6.0, .28, B.oak, ['maple2', 'maple0', 'maple2'], { fork: 4, limbs: 24, sub: 1.25, dens: 1.15, size: .92, stubs: 4, lumps: [[2.2, 4, .11, .3], [.9, 2, .07, .25]] }) },
  { name: 'beechA', kind: 'beech', g: hard(21, 561, .48, 4.0, .18, B.beech, ['beech0', 'beech1'], { fork: 2, limbs: 18, angle: .45, leaves: 1.5, size: .95, lumps: [[1.2, .4, .03, .12], [1.9, 2.4, .035, .14], [2.7, 5, .03, .12]] }) }, { name: 'beechB', kind: 'beech', g: hard(18, 569, .40, 3.0, .11, B.beech, ['beech0', 'beech1'], { limbs: 18, angle: .35, leaves: 1.5, size: .95 }) },
  { name: 'oakA', kind: 'oak', g: hard(20, 601, .48, 4.4, .20, B.oak, ['oak0'], { fork: 3, limbs: 18, angle: .4, twist: .5, leaves: 1.35, stubs: 8 }) }, { name: 'oakB', kind: 'oak', g: hard(17, 619, .42, 3.8, .15, B.oak, ['oak0'], { limbs: 17, angle: .35, twist: .6, wob: .22, leaves: 1.3, stubs: 8 }) },
  { name: 'aspen', kind: 'aspen', g: hard(18, 633, .60, 2.2, .10, B.beech, ['birch0'], { limbs: 14, angle: .8, twist: .25, size: .74, twigs: ['bare2'], stubs: 6 }) }, { name: 'ash', kind: 'ash', g: hard(21, 641, .58, 2.8, .14, B.oak, ['maple2'], { limbs: 15, angle: .8, leaves: 0, twig: 1, dens: 1.5, twigs: ['bare0'], size: 1.0 }) },
  { name: 'ybirch', kind: 'yellowbirch', g: hard(20, 653, .48, 3.6, .15, B.bronze, ['birch0'], { fork: 2, limbs: 17, angle: .5, size: .82, twigs: ['bare2', 'bare0'] }) },
  { name: 'poleA', kind: 'maple', g: hard(15, 701, .56, 1.9, .05, B.maple, ['maple0', 'maple2'], { limbs: 9, twist: .7, angle: .7, size: .7, wob: .2, stubs: 4 }) }, { name: 'poleB', kind: 'maple', g: hard(14, 719, .62, 1.6, .045, B.maple, ['maple2'], { limbs: 7, twist: .7, angle: .75, size: .7, leaves: .8, wob: .38, stubs: 5 }) }, { name: 'poleC', kind: 'beech', g: hard(10, 727, .20, 2.2, .04, B.beech, ['beech0', 'beech1'], { limbs: 14, twist: .6, angle: .22, leaves: 1.6, size: .8, wob: .25, stubs: 1 }) },
  { name: 'snagA', kind: 'snag', g: [snag, 801, { H: 11, r: .16, bark: B.dead, stubs: 13, arm: 2.6, fungi: 5 }] }, { name: 'snagB', kind: 'snag', g: spr(13, 811, 2, 1.3, .09, { cells: ['dead0'], bark: B.dead, side: .7, hang: .5, step: .5, dead: 12, size: .8, prof: cone(.8), droop: .1, lift: -.2 }) },
  { name: 'tamarack', kind: 'larch', g: spr(14, 821, 3, 1.7, .10, { cells: ['larch0'], step: .34, side: 1.7, hang: 1.6, size: .8, dead: 12, shed: 1 }) },
  { name: 'stub', kind: 'snag', g: [snag, 831, { H: 3.6, r: .15, bark: B.birch, stubs: 2, arm: .5, fungi: 9 }] },
  { name: 'apple', kind: 'apple', g: hard(5.4, 841, .30, 2.9, .13, B.oak, ['birch0'], { fork: 3, limbs: 20, angle: .1, twist: .9, pull: .6, size: .5, leaves: .9, stubs: 3, wob: .5, lumps: [[.8, 1, .05, .2]] }) },
  // ---- the middle storey: no far pictures, gone past about a hundred metres
  { name: 'beechSapA', low: 1, kind: 'youngbeech', g: [sapling, 851, { H: 3.4, R: 1.15, r: .017, bark: B.beech, cells: ['beech0', 'beech1'], n: 16, dens: 3.2, size: .56, wob: .4 }] }, { name: 'beechSapB', low: 1, kind: 'youngbeech', g: [sapling, 857, { H: 1.7, R: .8, r: .009, bark: B.beech, cells: ['beech1', 'beech0'], n: 10, dens: 3.4, size: .46, from: .1, wob: .4 }] },
  { name: 'hemSap', low: 1, kind: 'hemlock', g: hem(3.4, 861, .25, 1.35, .028, { step: .125, side: 4.4, hang: 2.6, size: .80, wide: .85, dead: 0, nod: .5, flare: .2 }) }, { name: 'firSap', low: 1, kind: 'spruce', g: spr(2.8, 877, .2, .9, .026, { step: .10, side: 4.4, hang: 3.0, lift: -.3, el: h => .02 + h * .7, size: .66, wide: .85, dead: 0, flare: .2 }) }, { name: 'pineSap', low: 1, kind: 'pine', g: pin(3.2, 881, .4, .95, .026, { step: .30, side: 2.6, hang: 13, tuftS: .62, size: .50, wide: 1, dead: 0, gap: 0, flare: .2 }) },
  { name: 'striped', low: 1, kind: 'striped', g: [sapling, 893, { H: 3.8, R: 1.0, r: .017, bark: B.beech, cells: ['striped0'], n: 9, dens: 1.5, size: .66, from: .4, bare: .2 }] }, { name: 'mapleSap', low: 1, kind: 'maple', g: [sapling, 897, { H: 4.2, R: 1.05, r: .018, bark: B.maple, cells: ['maple0', 'maple2'], n: 10, dens: 1.4, size: .5, from: .35, bare: .35 }] },
  { name: 'whip', low: 1, kind: 'whip', g: [sapling, 901, { H: 4.4, R: .85, r: .015, bark: B.beech, cells: ['bare2', 'bare0'], n: 7, dens: 1.2, size: .62, from: .45, el: .7 }] }, { name: 'whipB', low: 1, kind: 'graybirch', g: [shrub, 907, { stems: 4, H: 4.6, R: 1.1, r: .012, wob: .55, bark: B.birch, cells: ['birch0', 'bare2'], size: .6, per: 6, from: .4, arch: -.15 }] },
  { name: 'hobble', low: 1, kind: 'hobble', g: [shrub, 911, { stems: 6, H: 1.35, R: 1.1, r: .009, bark: B.maple, cells: ['hobble0'], size: .54, per: 6, from: .3, twig: .3, wob: .7, arch: -.55 }] }, { name: 'witch', low: 1, kind: 'witch', g: [shrub, 919, { stems: 5, H: 3.2, R: 1.5, r: .012, wob: .75, bark: B.maple, cells: ['witch0'], size: .8, per: 9, from: .35, twig: .15, arch: -.35 }] },
  { name: 'winterberry', low: 1, kind: 'winterberry', g: [shrub, 929, { stems: 7, H: 2.2, R: .9, r: .008, wob: .7, bark: B.maple, cells: ['winter0', 'winter0', 'bare2'], size: .8, per: 6, from: .25 }] }, { name: 'laurel', low: 1, kind: 'laurel', g: [shrub, 937, { stems: 7, H: 1.4, R: 1.05, r: .013, bark: B.maple, cells: ['laurel0'], size: .72, per: 7, from: .3, wob: .6, droop: .05 }] },
  { name: 'alder', low: 1, kind: 'alder', g: [shrub, 941, { stems: 8, H: 3.6, R: 1.5, r: .013, wob: .75, bark: B.maple, cells: ['bare0', 'bare2', 'bare2', 'birch0'], size: .7, per: 8, from: .35, arch: -.2 }] }, { name: 'deadfir', low: 1, kind: 'snag', g: spr(4.6, 947, .5, .7, .024, { cells: ['dead1'], bark: B.dead, side: 1, hang: .4, step: .34, dead: 6, deadS: .6, size: .7, droop: .1, lift: -.1, flare: .2 }) },
  { name: 'juniper', low: 1, kind: 'juniper', g: [disc, 953, { H: .8, R: 1.35, r: .02, bark: B.dark, cells: ['fir0', 'fir2', 'fir1'], size: .30, n: 92 }] }, { name: 'oakSap', low: 1, kind: 'oak', g: [sapling, 967, { H: 2.1, R: .7, r: .012, bark: B.oak, cells: ['oak0'], n: 8, dens: 1.7, size: .42, from: .2 }] },
];

// ---- dead wood. Everything lies along +x around its middle, y 0 is the ground. Each gives { wood, brush } (bark mesh, cards of twigs)
function log(seed, o) {
  const R = rng(seed), m = new Mesh(9, { lo: 0, r: () => 9 }), b = new Mesh(9, { lo: 0, r: () => 9 }), L = o.L, one = () => 1, n = o.n || 11, P = []; let y = 0, z = 0;
  for (let k = 0; k <= n; k++) { const t = k / n; y += (R() - .5) * .05 * o.r * 6; z += (R() - .5) * (o.wob ?? .12); P.push(V((t - .5) * L, o.r * (o.sink ?? .55) + y * .5 + (o.prop || 0) * t, z)); }
  const rad = t => o.r * (1 - t * (o.taper ?? .35)) * (1 + .05 * Math.sin(t * 31 + seed)), sides = o.r > .13 ? 11 : 7, breaks = o.breaks || 0;
  const piece = (a, c, roll) => { const Q = [], K = Math.max(2, Math.round((c - a) * n)); for (let k = 0; k <= K; k++) { const q = at(P, a + (c - a) * k / K); Q.push(roll ? add(q, V(0, -roll * .25 * o.r, roll * o.r * .5)) : q); }
    const base = m.p.length / 3; m.tube(Q, t => rad(a + (c - a) * t), sides, o.bark, 0, 0, R(), one); if (o.flat) for (let i = base * 3 + 1; i < m.p.length; i += 3) m.p[i] = m.p[i] * o.flat; if (o.rag) for (let i = base; i < m.p.length / 3; i++) { const e = i - base; if (e <= sides || e >= m.p.length / 3 - base - sides - 1) m.p[i * 3] += (R() - .5) * o.rag * o.r; }
    for (const [q, d, first] of [[Q[0], -1, true], [Q[Q.length - 1], 1, false]]) { const r0 = rad(first ? a : c) * .97, c0 = m.p.length / 3, end = o.hollow ? BARK.dark : BARK.dead; m.vert(add(q, V(d * (o.hollow ? -.28 : .02 + R() * o.r * .5), 0, 0)), V(d, 0, 0), .5, .5, end, 0, .5, o.hollow ? .16 : .85); for (let s = 0; s <= sides; s++) { const w = s / sides * 6.283; m.vert(V(q[0], (q[1] + Math.cos(w) * r0) * (o.flat || 1), q[2] + Math.sin(w) * r0), norm(V(d, Math.cos(w) * .3, Math.sin(w) * .3)), .5 + Math.cos(w) * .16, .5 + Math.sin(w) * .16, end, 0, .5, o.hollow ? .7 : .95); } for (let s = 0; s < sides; s++) d > 0 ? m.w.push(c0, c0 + s + 1, c0 + s + 2) : m.w.push(c0, c0 + s + 2, c0 + s + 1); } };
  let a = 0; for (let k = 0; k <= breaks; k++) { const c = k === breaks ? 1 : (k + .7 + R() * .6) / (breaks + 1); piece(a, c, k % 2 ? 1 : 0); a = c + (breaks ? .012 : 0); }
  for (let k = 0; k < (o.stubs || 0); k++) { const t = .12 + R() * .84, w = R() * 6.283, d = norm(V(.45, Math.cos(w) * .9 + .25, Math.sin(w))), l = .12 + R() * R() * (o.arm || .7), p = at(P, t); m.tube([p, add(p, d, l * .5 + rad(t)), add(p, add(d, V(0, R() * .2, 0)), l + rad(t))], x => (.010 + l * .013) * (1 - x * .5), 4, o.bark, 0, .1, R(), one); if (o.twigs && l > .3) b.card(R() < .5 ? 'dead0' : 'bare0', add(p, d, l), norm(add(d, V(.6, 0, 0))), V(R() - .5, 1, R() - .5), .5 + R() * .7, .2, R(), { segs: 1, droop: .1, ao: .8, soft: .2 }); }
  for (let k = 0; k < (o.crown || 0); k++) { const t = .72 + R() * .28, w = R() * 6.283, d = norm(V(.8 + R(), Math.cos(w) * .7 + .25, Math.sin(w))), p = at(P, t), l = .6 + R() * 1.6; m.tube([p, add(p, d, l * .5), add(add(p, d, l), V(0, -.1, 0))], x => .035 * (1 - x * .8) + .004, 4, o.bark, 0, .2, R(), one); for (let j = 0; j < 2; j++) b.card(o.fine || (R() < .5 ? 'bare0' : 'bare2'), add(p, d, l * (.3 + R() * .7)), norm(add(d, V(R() - .5, R() * .5, R() - .5))), V(R() - .5, 1, R() - .5), .8 + R() * .5, .3, R(), { segs: 1, droop: .2, ao: .85, soft: .3 }); }
  if (o.fungi) for (let k = 0; k < o.fungi; k++) { const t = .15 + R() * .7, p = at(P, t), s = R() < .5 ? -1 : 1, d = norm(V(0, .25, s)); m.shelf(add(p, d, rad(t) * .95), d, .035 + R() * .06); }
  return { wood: m.done(), brush: b.i.length ? b.done() : null, r: o.r, L, moss: o.moss ? cushions(seed, P, rad, o) : null };
}
// moss lying over the top of a log: bent cards of the cushion picture (ground sheet)
function cushions(seed, P, rad, o) { const R = rng(seed + 7), m = new Mesh(9, { lo: 0, r: () => 9 }), g = GROUND.cells.moss; m.sheet = 1; for (let k = 0; k < o.moss; k++) { const t = (k + R()) / o.moss, p = at(P, t), r = rad(t) * 1.05 + .01, w0 = (R() - .5) * 1.5, half = .85 + R() * .5, l = r * (1.5 + R() * 1.5), b = m.p.length / 3, rn = R(), fl = R() < .5; for (let i = 0; i <= 2; i++) for (let j = 0; j <= 4; j++) { const u = i / 2, v = j / 4, w = w0 + (v - .5) * 2 * half, lift = .018 + .012 * Math.sin(v * 3.14) * Math.sin(u * 3.14), rr = r + lift; m.vert(V(p[0] + (u - .5) * l, (p[1] + Math.cos(w) * rr) * (o.flat || 1), p[2] + Math.sin(w) * rr), norm(V((u - .5) * .4, Math.cos(w), Math.sin(w))), (g.x + 4 + (fl ? 1 - u : u) * 248) / 2048, 1 - (g.y + 4 + v * 248) / 2048, 6, 0, rn, 1); } for (let i = 0; i < 2; i++) for (let j = 0; j < 4; j++) { const a = b + i * 5 + j; m.i.push(a, a + 1, a + 5, a + 1, a + 6, a + 5); } } return m.done(); }
function cutStump(seed, o) { const R = rng(seed), m = new Mesh(1, { lo: 0, r: () => 9 }), P = [V(0, -.3, 0), V(0, o.H, 0)], r = () => o.r; m.stem(P, r, 13, o.bark, 0, R(), [-.3, -.1, 0, .06, .15, .27, o.H - .02, o.H], { flare: o.flare ?? .8, ao: () => 1 }); const top = m.p.length / 3 - 14, c = m.p.length / 3, k = o.rot ? -.12 : .012; m.vert(V(0, o.H + k, 0), V(0, 1, 0), .5, .5, o.rot ? BARK.dark : BARK.dead, 0, .5, o.rot ? .3 : 1); for (let s = 0; s <= 13; s++) { const i = (top + s) * 3, w = s / 13 * 6.283, e = o.rot ? (R() - .3) * .1 : 0; m.p[i + 1] += e; m.vert(V(m.p[i], m.p[i + 1], m.p[i + 2]), V(0, 1, 0), .5 + Math.cos(w) * .2, .5 + Math.sin(w) * .2, o.rot ? BARK.dark : BARK.dead, 0, .6, o.rot ? .7 : 1); } for (let s = 0; s < 13; s++) m.w.push(c, c + s + 2, c + s + 1);
  if (o.fungi) for (let q = 0; q < o.fungi; q++) { const a = R() * 6.283, d = V(Math.cos(a), 0, Math.sin(a)); m.shelf(add(V(0, .1 + R() * (o.H - .1), 0), d, o.r * 1.02), d, .04 + R() * .05); }
  let moss = null; if (o.moss) { const b = new Mesh(1, { lo: 0, r: () => 9 }), g = GROUND.cells.moss; b.sheet = 1; for (let q = 0; q < o.moss; q++) { const a = q / o.moss * 6.283 + R(), y = R() * o.H * .7, w = o.r * (.8 + R() * .5), b0 = b.p.length / 3, rn = R(); for (let i = 0; i <= 2; i++) for (let j = 0; j <= 2; j++) { const u = i / 2 - .5, v = j / 2 - .5, aa = a + u * w / o.r * 1.1, rr = o.r * (1.05 + .55 * Math.exp(-Math.max(0, y + v * w) / .17)) + .02; b.vert(V(Math.cos(aa) * rr, Math.max(-.02, y + v * w), Math.sin(aa) * rr), norm(V(Math.cos(aa), .5, Math.sin(aa))), (g.x + 4 + (u + .5) * 248) / 2048, 1 - (g.y + 4 + (v + .5) * 248) / 2048, 6, 0, rn, .9); } for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const q0 = b0 + i * 3 + j; b.i.push(q0, q0 + 1, q0 + 3, q0 + 1, q0 + 4, q0 + 3); } } moss = b.done(); } return { wood: m.done(), brush: null, moss, r: o.r, L: 0, H: o.H }; }
function slash(seed) { const R = rng(seed), m = new Mesh(2, { lo: 0, r: () => 9 }), b = new Mesh(2, { lo: 0, r: () => 9 }); for (let k = 0; k < 11; k++) { const a = (R() - .5) * 1.5 + (R() < .3 ? 1.5 : 0), l = 1.6 + R() * 2.2, y = .06 + R() * .6, d = V(Math.cos(a), (R() - .4) * .25, Math.sin(a)), c = V((R() - .5) * .9, y, (R() - .5) * .9); m.tube([add(c, d, -l / 2), c, add(c, d, l / 2)], x => (.018 + R() * .012) * (1.2 - x * .6), 5, R() < .5 ? BARK.maple : BARK.dark, 0, .1, R(), p => .5 + clamp(p[1]) * .5); } for (let k = 0; k < 40; k++) { const a = R() * 6.283, q = Math.sqrt(R()) * 1.25, d = V(Math.cos(a), .15 + R() * .7, Math.sin(a)); b.card(['dead0', 'bare0', 'dead1', 'bare2'][R() * 4 | 0], V(Math.cos(a) * q * .5, R() * .45 * (1.2 - q * .6), Math.sin(a) * q * .5), norm(d), V(R() - .5, .6, R() - .5), .55 + R() * .55, .2, R(), { segs: 1, droop: .25, ao: .5 + R() * .4, soft: .25 }); } return { wood: m.done(), brush: b.done(), moss: null, r: 1.2, L: 0, H: .75 }; }
// what: fresh | bark | mossy | bare | rot | hollow | birch | thrown | stump...
export const DEADWOOD = {
  birch: () => log(1103, { L: 6.5, r: .125, bark: B.birch, taper: .3, stubs: 3, fungi: 7, rag: .7, sink: .8 }), bark: () => log(1109, { L: 7.5, r: .17, bark: B.maple, taper: .4, stubs: 7, twigs: 1, rag: .5, sink: .85 }),
  bare: () => log(1117, { L: 6.6, r: .15, bark: B.dead, taper: .45, stubs: 12, arm: .9, rag: .9, wob: .2, sink: .75 }), mossy: () => log(1123, { L: 6.8, r: .20, bark: B.dark, taper: .3, stubs: 3, arm: .3, rag: .8, sink: .5, moss: 34, breaks: 1 }),
  rot: () => log(1129, { L: 5.6, r: .22, bark: B.pine, taper: .25, rag: 1.4, sink: .22, flat: .62, moss: 20, breaks: 2 }), hollow: () => log(1151, { L: 4.6, r: .27, bark: B.oak, taper: .18, rag: .8, sink: .72, hollow: 1, moss: 9, stubs: 2, arm: .3 }),
  thrownA: () => log(1163, { L: 13, r: .19, bark: B.maple, taper: .62, stubs: 9, twigs: 1, crown: 16, sink: 1.25, n: 16 }), thrownB: () => log(1171, { L: 12.5, r: .17, bark: B.dark, taper: .72, stubs: 26, arm: 1.5, twigs: 1, crown: 10, fine: 'dead0', sink: 1.3, n: 16 }),
  slash: () => slash(1181), cut: () => cutStump(1187, { H: .38, r: .20, bark: B.maple }), cutOld: () => cutStump(1193, { H: .42, r: .24, bark: B.oak, rot: 1, moss: 13, fungi: 4, flare: 1 }), cutBig: () => cutStump(1201, { H: .5, r: .36, bark: B.pine, flare: .6, moss: 5 }),
};
export function growTree(i, lod) { const [fn, seed, o] = VARIANTS[i].g; return fn(seed, o, lod); }
export const treeSpec = i => { const o = VARIANTS[i].g[2]; return { H: o.H, lo: o.lo ?? 0, R: o.R ?? 1.2, r: o.r, stems: o.stems || 1 }; };
