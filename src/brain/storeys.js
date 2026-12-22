// The floors above and below the one that src/nav.js makes ways for: a hay loft, bedrooms, a cellar. Each has its own small grid, made when
// somebody first has to go there; stairs join it to the ground. So nobody is safe upstairs, and a man up there finds his way down again.
const G = .4, D8 = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.42], [1, -1, 1.42], [-1, 1, 1.42], [-1, -1, 1.42]];
export function createStoreys(world, nameOf) {
  let list = null; const NAMES = { loft: 'loft', landing: 'upstairs', bed1: 'upstairs', bed2: 'upstairs', cellar: 'cellar' };
  function make() {
    if (list) return list; const R = world.rooms?.(), T = world.stairs?.(); if (!R?.length || !T?.length) return []; list = [];
    const base = {}, under = (x, z) => Math.max(world.height(x, z), world.floor?.(x, z) ?? -1e9); for (const r of R) base[r.of] = Math.max(base[r.of] ?? -1e9, under(r.x, r.z));          // the ground floor of each house (the earth itself is dug out where there is a cellar)
    for (const r of R) {
      const g = base[r.of]; if (r.y0 < g + 1.9 && r.y0 > g - 1) continue; let S = list.find(q => q.of === r.of && Math.abs(q.y - r.y0) < .5);
      if (!S) list.push(S = { of: r.of, y: r.y0, y1: r.y0 > g ? r.y0 + 2.3 : Math.min(r.y0 + 2.3, g - .4), up: r.y0 > g, name: NAMES[r.id] || (r.y0 > g ? 'upstairs' : 'cellar'), x: r.x, z: r.z, c: r.c, s: r.s, x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9, rooms: [], links: [], ok: null });
      const [a, b] = local(S, r.x, r.z); S.x0 = Math.min(S.x0, a - r.hx); S.x1 = Math.max(S.x1, a + r.hx); S.z0 = Math.min(S.z0, b - r.hz); S.z1 = Math.max(S.z1, b + r.hz); S.rooms.push(r);
    }
    for (const S of list) for (const t of T) {
      if (t.of !== S.of) continue; const [top, foot] = S.up ? [t.b, t.a] : [t.a, t.b]; if (Math.abs(top.y - S.y) > .4) continue; const dx = foot.x - top.x, dz = foot.z - top.z, l = Math.hypot(dx, dz) || 1, fx = foot.x + dx / l * .35, fz = foot.z + dz / l * .35, g = Math.max(world.height(fx, fz), world.floor?.(fx, fz, foot.y) ?? -1e9); if (Math.abs(g - foot.y) > .9) continue;          // it has to begin where one can stand
      S.links.push({ top: { x: top.x - dx / l * .35, z: top.z - dz / l * .35 }, foot: { x: foot.x + dx / l * .35, z: foot.z + dz / l * .35 }, y: foot.y });
    }
    return list = list.filter(S => S.links.length);
  }
  const local = (S, x, z) => { const a = x - S.x, b = z - S.z; return [a * S.c - b * S.s, a * S.s + b * S.c]; }, X = (S, a, b) => S.x + a * S.c + b * S.s, Z = (S, a, b) => S.z - a * S.s + b * S.c;
  function grid(S) {
    if (S.ok) return S; S.w = Math.ceil((S.x1 - S.x0) / G); S.h = Math.ceil((S.z1 - S.z0) / G); S.ok = new Uint8Array(S.w * S.h);
    for (let j = 0; j < S.h; j++) for (let i = 0; i < S.w; i++) { const a = S.x0 + (i + .5) * G, b = S.z0 + (j + .5) * G, x = X(S, a, b), z = Z(S, a, b); S.ok[j * S.w + i] = stands(S, x, z) ? 1 : 0; } return S;
  }
  const even = (S, x, z) => Math.abs((world.floor?.(x, z, S.y + .1) ?? S.y) - S.y) < .35, stands = (S, x, z) => even(S, x, z) && even(S, x + .3, z) && even(S, x - .3, z) && even(S, x, z + .3) && even(S, x, z - .3) && !world.blocked(x, z, .24, S.y);          // not on the edge of the stair well
  function cell(S, x, z) { grid(S); const [a, b] = local(S, x, z), i0 = Math.floor((a - S.x0) / G), j0 = Math.floor((b - S.z0) / G); let q = -1, m = 1e9; for (let r = 0; r < 14 && q < 0; r++) for (let j = j0 - r; j <= j0 + r; j++) for (let i = i0 - r; i <= i0 + r; i++) { if (i < 0 || j < 0 || i >= S.w || j >= S.h || !S.ok[j * S.w + i]) continue; const d = (i - i0) ** 2 + (j - j0) ** 2; if (d < m) { m = d; q = j * S.w + i; } } return q; }
  const mid = (S, q) => { const a = S.x0 + (q % S.w + .5) * G, b = S.z0 + (((q / S.w) | 0) + .5) * G; return { x: X(S, a, b), z: Z(S, a, b) }; };
  const free = (S, p, q) => { const d = Math.hypot(q.x - p.x, q.z - p.z), n = Math.ceil(d / .22); for (let i = 1; i < n; i++) if (!stands(S, p.x + (q.x - p.x) * i / n, p.z + (q.z - p.z) * i / n)) return false; return true; };
  // Steps over one floor, from here to there, or to the nearest it can get.
  function path(S, from, to) {
    const a = cell(S, from.x, from.z), b = cell(S, to.x, to.z); if (a < 0 || b < 0) return null; const N = S.ok.length, g = new Float32Array(N).fill(1e9), f = new Int32Array(N).fill(-1), done = new Uint8Array(N), open = [a], bx = b % S.w, bz = (b / S.w) | 0, H = q => Math.hypot(q % S.w - bx, ((q / S.w) | 0) - bz); g[a] = 0; let end = a, eh = H(a);
    while (open.length) { let k = 0; for (let i = 1; i < open.length; i++) if (g[open[i]] + H(open[i]) < g[open[k]] + H(open[k])) k = i; const q = open[k]; open[k] = open[open.length - 1]; open.pop(); if (done[q]) continue; done[q] = 1; const h = H(q); if (h < eh) { eh = h; end = q; } if (q === b) break; const i = q % S.w, j = (q / S.w) | 0;
      for (const [dx, dz, l] of D8) { const x = i + dx, z = j + dz; if (x < 0 || z < 0 || x >= S.w || z >= S.h) continue; const o = z * S.w + x; if (!S.ok[o] || done[o] || l > 1 && !(S.ok[j * S.w + x] && S.ok[z * S.w + i])) continue; if (g[q] + l < g[o]) { g[o] = g[q] + l; f[o] = q; open.push(o); } } }
    const all = []; for (let q = end; q >= 0; q = f[q]) all.push(mid(S, q)); all.reverse(); const out = [all[0]]; for (let i = 0; i < all.length - 1;) { let k = all.length - 1; while (k > i + 1 && !free(S, all[i], all[k])) k = i + Math.max(1, (k - i) >> 1); out.push(all[k]); i = k; } out.ok = end === b; return out;
  }
  return {
    get list() { return make(); }, path, free,
    // Which upper or lower floor is this place on? null: the ground floor, or out of doors.
    at(x, z, y) { for (const S of make()) { if (y < S.y - .5 || y > S.y1) continue; const [a, b] = local(S, x, z); if (a > S.x0 - .15 && a < S.x1 + .15 && b > S.z0 - .15 && b < S.z1 + .15) return S; } return null; },
    // Is there another floor over or under this place?
    over(x, z) { return make().filter(S => { const [a, b] = local(S, x, z); return a > S.x0 && a < S.x1 && b > S.z0 && b < S.z1; }); },
    link(S, p) { let b = null, m = 1e9; for (const l of S.links) { const d = Math.hypot(l.foot.x - p.x, l.foot.z - p.z); if (d < m) { m = d; b = l; } } return b; }, top(S, p) { let b = null, m = 1e9; for (const l of S.links) { const d = Math.hypot(l.top.x - p.x, l.top.z - p.z); if (d < m) { m = d; b = l; } } return b; },
    // Is there a floor between two points? Nobody sees or shoots through the boards, only down the stair well.
    shut(ax, ay, az, bx, by, bz) { if (Math.abs(ay - by) < .5) return false; for (const S of make()) { const y = S.up ? S.y : S.y + 2.2; if (ay < y === by < y) continue; const k = (y - ay) / (by - ay), x = ax + (bx - ax) * k, z = az + (bz - az) * k, [a, b] = local(S, x, z); if (a > S.x0 && a < S.x1 && b > S.z0 && b < S.z1 && (!S.up || even(S, x, z))) return true; } return false; },
    // The free place nearest to a point, as a goal for feet.
    place(S, x, z) { const q = cell(S, x, z); return q < 0 ? null : { ...mid(S, q), y: S.y, deck: S }; },
    // Places worth a look: in every room, away from the stairs.
    spots(S, rand, n = 3) { grid(S); const out = []; for (const r of S.rooms) for (let i = 0; i < n; i++) { const a = (rand() - .5) * 1.5 * r.hx, b = (rand() - .5) * 1.5 * r.hz, q = this.place(S, r.x + a * r.c + b * r.s, r.z - a * r.s + b * r.c); if (q) out.push(q); } return out; },
    touch(x, z, r = 1) { for (const S of list || []) if (S.ok && Math.hypot(S.x - x, S.z - z) < r + 14) S.ok = null; },
  };
}
