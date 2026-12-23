// The shapes parts can have: how each fills its box, what it collides with, and into what it breaks.
// `size` is always the bounding box [x, y, z] of the part before it is turned. Long shapes run along their longest side,
// round ones (disc, wheel, can) turn about the side that differs from the other two: nobody has to think about axes.
import { V, Q, qmul, qrot, clamp } from './math.js';
const H = Math.SQRT1_2, AXQ = [Q(0, 0, -H, H), Q(), Q(H, 0, 0, H)];                 // take Y to X, Y, Z
//        family  round  fill (share of the box that is material)  what
const S = {
  box: ['box', 0, 1, 'a plain block'], plank: ['box', 0, 1, 'a sawn board, long side along the grain'], beam: ['box', 0, 1, 'a heavy squared timber or girder'], plate: ['box', 0, 1, 'a flat thick plate'], panel: ['box', 0, .5, 'a hollow panel or case, for boxes and electronics'],
  crate: ['box', 0, .16, 'a hollow box of thin walls'], glass: ['pane', 0, 1, 'a flat pane of glass'], sheet: ['sheet', 0, 1, 'thin sheet, dents and bends; give metal a ribbed look with tag "ribbed"'],
  log: ['log', 1, .785, 'a round log with bark'], stick: ['stick', 1, .7, 'a crooked branch'], cylinder: ['cyl', 1, .785, 'a solid round bar or drum'], pipe: ['cyl', 1, .2, 'a hollow round tube'], handle: ['cyl', 1, .785, 'a smooth turned handle'], rope: ['cyl', 1, .785, 'a straight piece of rope or cable'], disc: ['cyl', 1, .785, 'a flat round plate'],
  ring: ['ring', 1, .25, 'a hoop'], wheel: ['wheel', 1, .3, 'a tyre on a rim'], can: ['can', 1, .012, 'a ribbed steel drum or tin, hollow, holds liquid'], bottle: ['bottle', 1, .16, 'a bottle, hollow, holds liquid'], bucket: ['bucket', 1, .03, 'an open bucket, holds liquid'],
  sphere: ['ball', 2, .524, 'a ball'], cone: ['cone', 1, .262, 'a cone, point up'], wedge: ['wedge', 0, .5, 'a ramp: full height at -Z, nothing at +Z'], rock: ['rock', 3, .55, 'a natural stone or boulder'], chunk: ['chunk', 3, .5, 'a broken lump with flat faces'], shard: ['shard', 0, .6, 'a sharp flat splinter of glass or ice'], bag: ['bag', 3, .8, 'a filled sack, soft edges'], cloth: ['cloth', 0, 1, 'a hanging or lying sheet of fabric that moves'],
};
export const SHAPES = {}; for (const k in S) SHAPES[k] = { id: k, family: S[k][0], round: S[k][1], fill: S[k][2], what: S[k][3] };
export const HOLDS = new Set(['can', 'bottle', 'bucket']);
// Which way the grain or the axle runs: 0 x, 1 y, 2 z.
export function axisOf(shape, s) {
  const r = SHAPES[shape].round; if (shape === 'wedge' || shape === 'cone' && s[0] === s[2] || r >= 2) return 1;
  if (r === 1) { const a = Math.abs(s[1] - s[2]), b = Math.abs(s[0] - s[2]), c = Math.abs(s[0] - s[1]), m = Math.min(a, b, c); return m > .4 * Math.max(...s) ? (s[0] >= s[1] && s[0] >= s[2] ? 0 : s[2] > s[1] ? 2 : 1) : b <= m + 1e-6 ? 1 : a <= m + 1e-6 ? 0 : 2; }
  return s[0] >= s[1] && s[0] >= s[2] ? 0 : s[1] >= s[2] ? 1 : 2;
}
// The part as the renderer sees it: grain along local Y, sizes in that frame.
export const along = (axis, s) => axis === 0 ? [s[1], s[0], s[2]] : axis === 2 ? [s[0], s[2], s[1]] : [s[0], s[1], s[2]];
export const axisQ = axis => AXQ[axis];
export function measure(shape, size) {
  const d = SHAPES[shape], [x, y, z] = size, box = x * y * z, ax = axisOf(shape, size), c = along(ax, size); let vol = box * d.fill, area = 2 * (x * y + y * z + z * x) * (d.round ? .8 : 1);
  if (shape === 'pipe') { const r = (c[0] + c[2]) / 4, t = Math.min(r * .25, .006); vol = Math.PI * (r * r - (r - t) ** 2) * c[1]; } if (shape === 'crate') { const t = Math.min(.02, Math.min(x, y, z) * .1); vol = Math.min(box, area * t); } if (d.family === 'can') vol = Math.min(box, area * .0011); if (shape === 'bucket') vol = area * .0008; return { vol, area, axis: ax };
}
// One Rapier collider for a part, placed at (p, q) of its body. shrink < 1 makes tight neighbours rattle less.
export function collider(R, part, p, q, shrink = 1) {
  const s = part.size, r = SHAPES[part.shape].round, k = shrink / 2; let d, tq = q;
  // A bucket is open at the top: a floor and eight staves, so that what is put in lies in it. A mug is too small for that.
  if (part.shape === 'bucket' && Math.min(...s) > .12) { const c = along(part.axis, s), rad = (c[0] + c[2]) / 4 * shrink, h = c[1] * k, t = Math.max(.012, rad * .07), a = rad - t, S = [new R.Cylinder(t, rad * .97)], P = [{ x: 0, y: t - h, z: 0 }], T = [{ x: 0, y: 0, z: 0, w: 1 }]; for (let i = 0; i < 8; i++) { const w = i * Math.PI / 4; S.push(new R.Cuboid(a * .43, h, t)); P.push({ x: Math.sin(w) * a, y: 0, z: Math.cos(w) * a }); T.push({ x: 0, y: Math.sin(w / 2), z: 0, w: Math.cos(w / 2) }); } d = R.ColliderDesc.compound(S, P, T); tq = qmul(Q(), q, AXQ[part.axis]); }
  else if (r === 1 && part.shape !== 'cone') { const c = along(part.axis, s), rad = (c[0] + c[2]) / 4; d = R.ColliderDesc.cylinder(Math.max(.002, c[1] * k), Math.max(.003, rad * shrink)); tq = qmul(Q(), q, AXQ[part.axis]); }
  else if (part.shape === 'cone') d = R.ColliderDesc.cone(s[1] * k, (s[0] + s[2]) / 4); else if (r === 2) d = R.ColliderDesc.ball((s[0] + s[1] + s[2]) / 6);
  else if (part.shape === 'wedge') { const x = s[0] / 2, y = s[1] / 2, z = s[2] / 2; d = R.ColliderDesc.convexHull(new Float32Array([-x, -y, -z, x, -y, -z, -x, -y, z, x, -y, z, -x, y, -z, x, y, -z])); }
  else { const e = r === 3 ? .43 : k; d = R.ColliderDesc.cuboid(Math.max(.002, s[0] * e), Math.max(.002, s[1] * e), Math.max(.002, s[2] * e)); }
  return d.setTranslation(p.x, p.y, p.z).setRotation(tq);
}
// ---- breaking. Returns pieces [{shape, size, at (in the old part's frame), rot?, ends (bit 1 low end torn, 2 high end), keep}] or null if it only bends.
// k = how far past its strength the blow went (1 = just enough); at = hit point in the part's own frame; r = random.
export function pieces(part, k, at, r) {
  const s = part.size, a = part.axis, L = s[a], st = part.mat.style, out = [], push = (size, pos, e = {}) => { out.push({ shape: part.shape, size, at: V(...pos), ends: 0, ...e }); };
  const b = (a + 1) % 3, c = (a + 2) % 3, wide = s[b] >= s[c] ? b : c, thin = wide === b ? c : b, dim = (l, w, t) => { const o = [0, 0, 0]; o[a] = l; o[wide] = w; o[thin] = t; return o; };
  if (st === 'splinter' || st === 'tear' || st === 'dent') {
    if (st === 'dent' && part.dents < 2 && k < 5) return null; const min = st === 'splinter' ? .26 : .18; if (L < min * 1.7) return out;
    const n = Math.min(1 + (k > 2.5 && L > 1.2 ? 1 : 0) + (k > 6 && L > 2.2 ? 1 : 0), Math.floor(L / min) - 1), cuts = []; let t = clamp((a ? a > 1 ? at.z : at.y : at.x) + (r() - .5) * .16 * L, -L / 2 + min, L / 2 - min); cuts.push(t);
    for (let i = 1; i < n; i++) { const u = -L / 2 + min + r() * (L - 2 * min); if (cuts.every(q => Math.abs(q - u) > min)) cuts.push(u); } cuts.sort((p, q) => p - q); let lo = -L / 2;
    for (let i = 0; i <= cuts.length; i++) {
      const hi = i < cuts.length ? cuts[i] : L / 2, l = hi - lo, ends = (i ? 1 : part.ends & 1) | (i < cuts.length ? 2 : part.ends & 2), pos = [0, 0, 0]; pos[a] = (lo + hi) / 2; lo = hi;
      // a wide board also likes to split along the grain
      if (st === 'splinter' && !SHAPES[part.shape].round && s[wide] > s[thin] * 2.6 && s[wide] > .09 && r() < .3 + .1 * k) { const f = .3 + r() * .4, w = s[wide], p1 = pos.slice(), p2 = pos.slice(); p1[wide] = -w / 2 + w * f / 2; p2[wide] = w / 2 - w * (1 - f) / 2; const cutBack = r() < .5 ? l * (.55 + r() * .4) : l; push(dim(l, w * f * .985, s[thin]), p1, { ends }); p2[a] += (i ? -1 : 1) * 0 + (l - cutBack) / 2 * (i ? 1 : -1); push(dim(cutBack, w * (1 - f) * .985, s[thin]), p2, { ends }); }
      else push(dim(l, s[wide], s[thin]), pos, { ends });
    }
    if (st === 'splinter') for (let i = 0, m = Math.min(3, 1 + k * .5 + r() * 1.5 | 0); i < m; i++) { const pos = [0, 0, 0]; pos[a] = cuts[0] + (r() - .5) * .3; pos[wide] = (r() - .5) * s[wide]; pos[thin] = (r() - .5) * s[thin]; push(dim(.14 + r() * Math.min(.45, L * .25), .012 + r() * .02, .006 + r() * .008), pos, { shape: 'plank', ends: 3, small: true }); }
    return out;
  }
  if (st === 'shard') {
    const w = s[wide], t = s[thin], m = clamp(Math.round(L * w * 9 + 3), 3, 11), g = Math.max(1, Math.round(Math.sqrt(m * L / w))), h = Math.max(1, Math.round(m / g));
    for (let i = 0; i < g; i++) for (let j = 0; j < h; j++) { const pos = [0, 0, 0], dl = L / g, dw = w / h; pos[a] = -L / 2 + dl * (i + .5) + (r() - .5) * dl * .3; pos[wide] = -w / 2 + dw * (j + .5) + (r() - .5) * dw * .3; push(dim(dl * (1.05 + r() * .5), dw * (1.05 + r() * .5), t), pos, { shape: 'shard', keep: (i === 0 || j === 0 || i === g - 1 || j === h - 1) && r() < .35 / Math.sqrt(k) }); } return out;
  }
  if (st === 'chunk') {
    if (Math.max(...s) < .16) return out; const n = clamp(2 + (k > 2 ? 1 : 0) + (k > 5 ? 1 : 0), 2, 4); let lo = -L / 2; for (let i = 0; i < n; i++) { const l = i === n - 1 ? L / 2 - lo : L / n * (.75 + r() * .5), pos = [0, 0, 0]; pos[a] = lo + l / 2; pos[wide] = (r() - .5) * .1 * s[wide]; push(dim(l * 1.02, s[wide] * (.85 + r() * .15), s[thin] * (.85 + r() * .15)), pos, { shape: 'chunk' }); lo += l; } return out;
  }
  if (part.vol > .05) for (let i = 0; i < 3; i++) push(s.map(v => v * (.35 + r() * .2)), [(r() - .5) * s[0] * .5, (r() - .5) * s[1] * .3, (r() - .5) * s[2] * .5], { shape: part.mat.id === 'hay' ? 'bag' : 'chunk' });
  return out;
}
