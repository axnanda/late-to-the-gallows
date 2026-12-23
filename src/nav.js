// Ways over the whole hill for about sixty walkers, that notice walls coming and going.
//
// The map is cut into 16 m sectors of 1 m cells, built only where somebody needs them. Every cell keeps its clearance,
// the best spot to stand in it, what the ground costs, how deep the water is, and which neighbours can be reached.
// Every sector is divided into connected REGIONS. A way is a cheap search over regions, then exact steps for the next
// 50 m or so, refined again as the walker gets there. So a wall that falls costs one sector, and a long way costs little.
//
// Three kinds of walker: 0 small machine (28 cm, keeps dry), 1 wide machine (52 cm, keeps dry), 2 a person, who wades to
// the hip and climbs over anything lower than his chest.
// No three.js here. Work is counted, not timed, so two runs of the same game walk the same steps.
export const SMALL = 0, WIDE = 1, PERSON = 2, RADIUS = [.28, .52, .28];
const N = 16, NN = N * N, HALF = 1024, SN = 128, CAP = 2.5, STEP_UP = .5, HEAD = 1.6, HOP = 1.25, STEEP = [1.15, .7], NEED = [28, 52, 28], DRY = 7, WADE = 18; export const ROW = 8;
const DX = [1, 0, 1, -1, -1, 0, -1, 1], DZ = [0, 1, 1, 1, 0, -1, -1, -1], LEN = [1, 1, 1.414, 1.414, 1, 1, 1.414, 1.414];     // 0..3 are stored on the cell, 4..7 are the same links seen from the other end
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, EDGE = [0, 1, 4, 5];

// world: { height(x,z), circles(x,z,r,out) -> {x,z,r,top?,soft?}, boxes?(x,z,r,out) -> {x,z,c,s,hx,hz,y0,y1}, floor?(x,z), depth?(x,z) }
export function createNav(world) {
  const sec = new Array(SN * SN).fill(null), ghosts = new Array(SN * SN).fill(null), dirty = [], queue = [], wish = [], wished = new Set(), listeners = [];
  const st = { bits: 0, built: 0, links: 0, regions: 0, fine: 0, coarse: 0, flood: 0, nbs: 0, legs: 0, asked: 0, failed: 0, queued: 0 };
  let run = 0, seq = 0;
  const ground = world.floor ? (x, z) => Math.max(world.height(x, z), world.floor(x, z)) : world.height;
  // The earth under a house with a cellar is dug out, metres deep. In a doorway, under a wall or over the stair well there is no floor, and yet nobody stands down there: the floor beside it counts.
  const PIT = 1.5, level = world.floor ? (x, z, e = .45) => { const h = world.height(x, z), f = world.floor(x, z); if (f > -1e8) return f > h ? f : h; const m = Math.max(world.floor(x + e, z), world.floor(x - e, z), world.floor(x, z + e), world.floor(x, z - e)); return m > h + PIT ? m : h; } : world.height;
  const secAt = (x, z) => { const i = Math.floor((x + HALF) / 16), j = Math.floor((z + HALF) / 16); return i < 0 || j < 0 || i >= SN || j >= SN ? -1 : j * SN + i; };
  // What a wall stands on is the higher floor of its two sides: a sill under a raised floor is no wall.
  const under = b => { let g = ground(b.x, b.z); if (world.floor && Math.min(b.hx, b.hz) < .3 && (b.y1 >= g + STEP_UP && b.y1 < g + 1.6 || b.y0 > g + HEAD)) { const l = Math.min(b.hx, b.hz) + .3, a = b.hx < b.hz, nx = (a ? b.c : b.s) * l, nz = (a ? -b.s : b.c) * l; g = Math.max(g, Math.min(b.y1 + .1, ground(b.x + nx, b.z + nz)), Math.min(b.y1 + .1, ground(b.x - nx, b.z - nz))); } return g; };
  const cellAt = (x, z) => (Math.floor(z + HALF) & 15) * N + (Math.floor(x + HALF) & 15);

  // ---------------------------------------------------------------- geometry against a flat list of solids: rows of [box?, x, z, r|cos, sin, hx, hz, low]
  let ax = 0, az = 0;                                                    // the way out of the nearest solid, left here by room()
  function room(list, x, z, high, end = list.length) {
    let best = CAP; ax = az = 0;
    for (let q = 0; q < end; q += ROW) {
      if (high && list[q + 7]) continue;
      if (!list[q]) { const dx = x - list[q + 1], dz = z - list[q + 2], d2 = dx * dx + dz * dz, R = best + list[q + 3]; if (R <= 0 || d2 >= R * R) continue; const d = Math.sqrt(d2); best = d - list[q + 3]; ax = dx / (d || 1); az = dz / (d || 1); continue; }
      const rx = x - list[q + 1], rz = z - list[q + 2], c = list[q + 3], s = list[q + 4], lx = rx * c - rz * s, lz = rx * s + rz * c, ex = Math.abs(lx) - list[q + 5], ez = Math.abs(lz) - list[q + 6]; if (ex >= best || ez >= best) continue; let g, nx, nz;
      if (ex > 0 && ez > 0) { g = Math.sqrt(ex * ex + ez * ez); nx = Math.sign(lx) * ex / g; nz = Math.sign(lz) * ez / g; } else if (ex > ez) { g = ex; nx = Math.sign(lx) || 1; nz = 0; } else { g = ez; nx = 0; nz = Math.sign(lz) || 1; }
      if (g < best) { best = g; ax = nx * c + nz * s; az = -nx * s + nz * c; }
    }
    return best;
  }
  // Can a circle of radius r slide from a to b past these solids?
  function clearLine(list, x0, z0, x1, z1, r, high) {
    const dx = x1 - x0, dz = z1 - z0, l2 = dx * dx + dz * dz || 1e-9;
    for (let q = 0; q < list.length; q += ROW) {
      if (high && list[q + 7]) continue;
      if (!list[q]) { const px = list[q + 1] - x0, pz = list[q + 2] - z0, t = clamp((px * dx + pz * dz) / l2, 0, 1), ex = px - dx * t, ez = pz - dz * t, R = r + list[q + 3]; if (ex * ex + ez * ez < R * R) return false; continue; }
      const c = list[q + 3], s = list[q + 4], hx = list[q + 5] + r, hz = list[q + 6] + r, rx = x0 - list[q + 1], rz = z0 - list[q + 2], lx = rx * c - rz * s, lz = rx * s + rz * c, ex = dx * c - dz * s, ez = dx * s + dz * c; let lo = 0, hi = 1;
      if (Math.abs(ex) < 1e-9) { if (Math.abs(lx) > hx) continue; } else { const p = (-hx - lx) / ex, u = (hx - lx) / ex; lo = Math.max(lo, Math.min(p, u)); hi = Math.min(hi, Math.max(p, u)); }
      if (Math.abs(ez) < 1e-9) { if (Math.abs(lz) > hz) continue; } else { const p = (-hz - lz) / ez, u = (hz - lz) / ez; lo = Math.max(lo, Math.min(p, u)); hi = Math.min(hi, Math.max(p, u)); }
      if (lo <= hi) return false;
    }
    return true;
  }
  // Two cells either side of a narrow gap that is not on the straight line between them: slide the middle point into the gap.
  const mid = { x: 0, z: 0 };
  function bend(list, x0, z0, x1, z1, high) {
    let x = (x0 + x1) / 2, z = (z0 + z1) / 2, g = room(list, x, z, high);
    for (let t = 0; t < 8 && g < .62; t++) { const m = g < 0 ? .3 - g : .1, X = x + ax * m, Z = z + az * m, G = room(list, X, Z, high); if (G <= g + .01) break; x = X; z = Z; g = G; }
    if (g < .28 || Math.hypot(x - (x0 + x1) / 2, z - (z0 + z1) / 2) > .8 || !clearLine(list, x0, z0, x, z, .28, high) || !clearLine(list, x, z, x1, z1, .28, high)) return false;
    mid.x = x; mid.z = z; return true;
  }

  // ---------------------------------------------------------------- one sector
  const scrap = []; let part = new Float32Array(ROW * 400), few = new Float32Array(ROW * 400);
  const fresh = (k, i, j) => ({ k, i, j, x0: i * 16 - HALF, z0: j * 16 - HALF, ver: 0, done: -1, dirty: false, clear: new Uint8Array(NN), clearH: new Uint8Array(NN), cost: new Uint8Array(NN), wet: new Uint8Array(NN), ox: new Int8Array(NN), oz: new Int8Array(NN), hx: new Int8Array(NN), hz: new Int8Array(NN), link: new Uint8Array(NN), linkP: new Uint8Array(NN), obs: null, reg: [0, 1, 2].map(() => new Uint8Array(NN)), regs: [[], [], []], regVer: [-1, -1, -1], slot: 0, srun: 0 });
  let bx = 0, bz = 0, bg = 0;                                           // best standing point inside a cell, left here by settle()
  function settle(list, x, z, high, end) { let g = room(list, x, z, high, end); bx = bz = 0; for (let t = 0; t < 4 && g < .62; t++) { const m = g < 0 ? Math.min(.46, .3 - g) : .22, nx = clamp(bx + ax * m, -.46, .46), nz = clamp(bz + az * m, -.46, .46), g2 = room(list, x + nx, z + nz, high, end); if (g2 <= g) break; g = g2; bx = nx; bz = nz; } bg = clamp(g * 100, 0, 250); }
  // It is made in 20 small steps (where much stands about the first ones are dear, `dear`: then nothing else in that frame), so that no frame has to carry a whole one: a new sector appears, or the old one changes, only with the last step.
  let dear = false, tick = 0; const joints = new Set(), making = new Map(), ARR = ['clear', 'clearH', 'cost', 'wet', 'ox', 'oz', 'hx', 'hz'];
  function build(k) { let g = making.get(k); if (!g) making.set(k, g = make(k)); while (!g.next().done); making.delete(k); return sec[k]; }
  const bit = k => { let g = making.get(k); if (!g) making.set(k, g = make(k)); const r = g.next(); dear = r.value === true; if (!r.done) return false; making.delete(k); return true; };
  function* make(k) {
    const i = k % SN, j = (k / SN) | 0, S = fresh(k, i, j), old = sec[k]; if (old) old.dirty = false;          // whatever breaks from now on asks for another round
    const hs = new Float32Array((N + 3) * (N + 3)), fl = new Uint8Array((N + 3) * (N + 3)), { x0, z0 } = S, mx = x0 + 8, mz = z0 + 8, L = [];
    const glass = (world.windows?.() || []).filter(q => q.x > x0 - 6 && q.x < x0 + 22 && q.z > z0 - 6 && q.z < z0 + 22);          // nobody climbs through a window to save three steps
    scrap.length = 0; world.boxes?.(mx, mz, 11.4 + CAP, scrap); for (const b of scrap) { const g = under(b); if (b.y1 < g + STEP_UP || b.y0 > g + HEAD) continue; L.push(1, b.x, b.z, b.c, b.s, b.hx, b.hz, b.y1 - g < HOP && Math.min(b.hx, b.hz) < .8 && !(b.y1 - g > .6 && glass.some(q => Math.abs(q.x - b.x) < .7 && Math.abs(q.z - b.z) < .7)) ? 1 : 0); }
    const busy = L.length > 20 * ROW; if (busy) { st.bits++; yield true; } const round = []; world.circles(mx, mz, 11.4 + CAP, round); const many = round.length > 150; if (busy || many) { st.bits++; yield true; }
    let lx = 1e9, lz = 0, lr = 0; for (const o of round) { if (o.soft || Math.abs(o.x - lx) < .1 && Math.abs(o.z - lz) < .1 && o.r <= lr + .05) continue; const g = ground(o.x, o.z), up = o.top === undefined ? 9 : o.top - g; if (up < STEP_UP) continue; lx = o.x; lz = o.z; lr = o.r; L.push(0, o.x, o.z, o.r, 0, 0, 0, up < HOP && o.r < .8 ? 1 : 0); }
    S.obs = Float32Array.from(L); let low = false; for (let q = 7; q < L.length; q += ROW) if (L[q]) low = true; st.bits += 2; yield many;
    let inside = false, pit = false; for (let b = 0; b < N + 3; b++) for (let a = 0; a < N + 3; a++) { const x = x0 + a - 1, z = z0 + b - 1, h = world.height(x, z), f = world.floor ? world.floor(x, z) : -Infinity, q = b * (N + 3) + a; fl[q] = f > -1e8 ? 1 : 0; inside ||= f > -1e8; hs[q] = f > h ? f : h; }
    // over a pit under the house: as high as the floor beside it, and nobody walks there
    if (inside) for (let b = 0; b < N + 3; b++) for (let a = 0; a < N + 3; a++) { const q = b * (N + 3) + a; if (fl[q]) continue; let m = -1e9; for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { const p = q + v * (N + 3) + u; if (a + u >= 0 && a + u < N + 3 && b + v >= 0 && b + v < N + 3 && fl[p] === 1 && hs[p] > m) m = hs[p]; } if (m > hs[q] + PIT) { hs[q] = m; pit = true; } }
    st.bits++; yield busy || many;
    for (let block = 0; block < 16; block++) {                          // 4 x 4 cells share one short list of what is near them
      const cx = x0 + (block & 3) * 4 + 2, cz = z0 + (block >> 2) * 4 + 2, R = CAP + 3.6; let end = 0;
      for (let q = 0; q < L.length; q += ROW) { const r = L[q] ? Math.hypot(L[q + 5], L[q + 6]) : L[q + 3], dx = L[q + 1] - cx, dz = L[q + 2] - cz; if (dx * dx + dz * dz > (R + r) * (R + r)) continue; if (end + ROW > part.length) { const w = new Float32Array(part.length * 2); w.set(part); part = w; } for (let e = 0; e < ROW; e++) part[end++] = L[q + e]; }
      for (let cell = 0; cell < 16; cell++) { const a = (block & 3) * 4 + (cell & 3), b = (block >> 2) * 4 + (cell >> 2);
      const q = b * N + a, h = (b + 1) * (N + 3) + a + 1, gx = (hs[h + 1] + hs[h + N + 4] - hs[h] - hs[h + N + 3]) * .5, gz = (hs[h + N + 3] + hs[h + N + 4] - hs[h] - hs[h + 1]) * .5, gr = Math.hypot(gx, gz), x = x0 + a + .5, z = z0 + b + .5, hole = pit && level(x, z, .22) < hs[h] - PIT;          /* a crack under a sill is no hole */
      const d = world.depth ? world.depth(x, z) : 0; S.wet[q] = clamp(d * 20, 0, 255);
      S.cost[q] = hole || gr > STEEP[0] ? 255 : Math.min(240, 10 + gr * gr * 90 + (gr > STEEP[1] ? 100 : 0) + (d > .1 ? 14 + d * 60 : 0));
      settle(part, x, z, false, end); S.ox[q] = bx * 254; S.oz[q] = bz * 254; S.clear[q] = bg; if (low && bg < 120) settle(part, x, z, true, end); S.hx[q] = bx * 254; S.hz[q] = bz * 254; S.clearH[q] = bg;
      } st.bits++; yield;
    }
    // MENDER: an open pit that somebody dug is seen and walked round (one under branches is not in this list).
    S.pits = world.pits?.(x0, z0, 16) || null; for (const p of S.pits || []) { const R = p.r + .35; for (let b = Math.max(0, Math.floor(p.z - R - z0)); b < Math.min(N, p.z + R - z0); b++) for (let a = Math.max(0, Math.floor(p.x - R - x0)); a < Math.min(N, p.x + R - x0); a++) if (Math.hypot(x0 + a + .5 - p.x, z0 + b + .5 - p.z) < R) S.cost[b * N + a] = 255; }
    // A door is narrow and the walls run across the grid: its cell is stood on in the middle of the doorway, so that both sides meet there.
    for (const d of world.doors?.() || []) { if (d.x < x0 || d.z < z0 || d.x >= x0 + 16 || d.z >= z0 + 16) continue; const g = level(d.x, d.z); if (d.y !== undefined && (d.y > g + 1.2 || d.y < g - .9)) continue; const q = Math.floor(d.z - z0) * N + Math.floor(d.x - x0), r = room(S.obs, d.x, d.z, false); if (r < .28 || S.cost[q] === 255) continue; S.ox[q] = S.hx[q] = clamp((d.x - Math.floor(d.x) - .5) * 254, -127, 127); S.oz[q] = S.hz[q] = clamp((d.z - Math.floor(d.z) - .5) * 254, -127, 127); S.clear[q] = S.clearH[q] = clamp(r * 100, 28, 250); S.cost[q] = Math.max(S.cost[q], Math.min(95, S.cost[q] + 55)); }          // a door costs a few steps: the house is no short cut
    if (sec[k]) { const O = sec[k]; unlink(O); for (const n of ARR) O[n].set(S[n]); O.obs = S.obs; O.pits = S.pits; O.ver++; } else { S.ver++; sec[k] = S; } st.built++;
  }
  const isLow = (S, q) => S.clear[q] < 28 && S.clearH[q] >= 28;
  const px = (S, q, c) => S.x0 + (q & 15) + .5 + (c === 2 && S.clear[q] < 28 ? S.hx[q] : S.ox[q]) / 254, pz = (S, q, c) => S.z0 + (q >> 4) + .5 + (c === 2 && S.clear[q] < 28 ? S.hz[q] : S.oz[q]) / 254;
  const ok = (S, q, c) => S.cost[q] !== 255 && (c === 2 ? S.clearH[q] >= 28 && S.wet[q] <= WADE : S.clear[q] >= NEED[c] && S.wet[q] <= DRY);
  const price = (S, q, c) => S.cost[q] / 10 + (c === 2 && S.clear[q] < 28 ? 5 : S.clear[q] < 80 ? .5 : 0);
  // Links need the neighbours' standing points, so they are made when both sides exist.
  // Also in pieces: `most` of its 16 blocks now, true when all are done.
  function finish(S, most = 16) {
    if (S.done === S.ver) return true; if (S.finV !== S.ver) { S.finV = S.ver; S.finB = 0; } const { i, j } = S, B0 = S.finB, B1 = Math.min(16, B0 + most); let low = false; for (let q = 7; q < S.obs.length; q += ROW) if (S.obs[q]) low = true;
    for (let block = B0; block < B1; block++) { const cx = S.x0 + (block & 3) * 4 + 2, cz = S.z0 + (block >> 2) * 4 + 2, all = S.obs, R = 6.6; let end = 0;          // only what is near these 16 cells
    for (let q = 0; q < all.length; q += ROW) { const r = all[q] ? Math.hypot(all[q + 5], all[q + 6]) : all[q + 3], dx = all[q + 1] - cx, dz = all[q + 2] - cz; if (dx * dx + dz * dz > (R + r) * (R + r)) continue; if (end + ROW > few.length) { const w = new Float32Array(few.length * 2); w.set(few); few = w; } for (let e = 0; e < ROW; e++) few[end++] = all[q + e]; }
    const obs = few.subarray(0, end); for (let cell = 0; cell < 16; cell++) {
      const a = (block & 3) * 4 + (cell & 3), b = (block >> 2) * 4 + (cell >> 2), q = b * N + a, m0 = ok(S, q, 0), p0 = ok(S, q, 2); let bits = 0, pers = 0;
      if (m0 || p0) for (let d = 0; d < 4; d++) {
        let T = S, na = a + DX[d], nb = b + DZ[d];
        if (na < 0 || na > 15 || nb > 15) { const ti = i + (na < 0 ? -1 : na > 15 ? 1 : 0), tj = j + (nb > 15 ? 1 : 0); if (ti < 0 || ti >= SN || tj >= SN) continue; T = sec[tj * SN + ti] || build(tj * SN + ti); na &= 15; nb &= 15; }
        const m = nb * N + na; let v = 0;
        if (m0 && ok(T, m, 0)) {
          const lo = Math.min(S.clear[q], T.clear[m]); if (lo >= 200) v = 2; else { const x = px(S, q, 0), z = pz(S, q, 0), X = px(T, m, 0), Z = pz(T, m, 0); if (clearLine(obs, x, z, X, Z, .52)) v = 2; else if (clearLine(obs, x, z, X, Z, .28) || bend(obs, x, z, X, Z)) v = 1; }
          if (v === 2 && (S.cost[q] > 100 || T.cost[m] > 100 || !ok(S, q, 1) || !ok(T, m, 1))) v = 1; bits |= v << d * 2;
        }
        if (v) pers |= 1 << d * 2; else if (p0 && ok(T, m, 2)) { const x = px(S, q, 2), z = pz(S, q, 2), X = px(T, m, 2), Z = pz(T, m, 2); if (clearLine(obs, x, z, X, Z, .28)) pers |= 1 << d * 2; else if (low && (clearLine(obs, x, z, X, Z, .28, true) || bend(obs, x, z, X, Z, true))) pers |= 2 << d * 2; }
      }
      S.link[q] = bits; S.linkP[q] = pers;
    } }
    st.links += (B1 - B0) / 16; S.finB = B1; if (B1 < 16) return false; S.done = S.ver; return true;
  }
  const got = k => sec[k] || build(k);          // enough for asking about solids; `need` also has the steps from cell to cell
  const need = k => { const S = sec[k] || build(k); if (S.done !== S.ver) finish(S); return S; };
  const open = (S, q, d, c) => c === 2 ? S.linkP[q] >> d * 2 & 3 : (S.link[q] >> d * 2 & 3) > c ? 1 : 0;      // 2 = over something low
  // May a walker of kind c step from cell q of S in direction d? The cell he lands on is left in tS, tm.
  let tS = null, tm = 0;
  function step(S, q, d, c) {
    let a = (q & 15) + DX[d], b = (q >> 4) + DZ[d], T = S;
    if (a < 0 || a > 15 || b < 0 || b > 15) { const ti = S.i + (a < 0 ? -1 : a > 15 ? 1 : 0), tj = S.j + (b < 0 ? -1 : b > 15 ? 1 : 0); if (ti < 0 || tj < 0 || ti >= SN || tj >= SN) return 0; T = need(tj * SN + ti); a &= 15; b &= 15; }
    tS = T; tm = b * N + a; return d < 4 ? open(S, q, d, c) : open(T, tm, d - 4, c);
  }
  const stack = new Uint8Array(NN);
  function regions(S, c) {
    if (S.regVer[c] === S.ver) return S.regs[c]; need(S.k); const R = S.reg[c], L = S.regs[c] = []; R.fill(0);
    for (let s = 0; s < NN; s++) {
      if (R[s] || !ok(S, s, c)) continue; if (L.length > 250) break; const r = { S, c, id: L.length + 1, n: 0, x: 0, z: 0, cost: 0, nb: null, nbVer: 0, g: 0, run: 0, shut: 0, from: null }; let sp = 0; stack[sp++] = s; R[s] = r.id;
      while (sp) { const q = stack[--sp]; r.n++; r.x += q & 15; r.z += q >> 4; r.cost += price(S, q, c); for (let d = 0; d < 8; d++) { const a = (q & 15) + DX[d], b = (q >> 4) + DZ[d]; if (a < 0 || a > 15 || b < 0 || b > 15) continue; const m = b * N + a; if (R[m]) continue; if (d < 4 ? open(S, q, d, c) : open(S, m, d - 4, c)) { R[m] = r.id; stack[sp++] = m; } } }
      r.x = S.x0 + r.x / r.n + .5; r.z = S.z0 + r.z / r.n + .5; r.cost /= r.n; L.push(r); st.regions++;
    }
    S.regVer[c] = S.ver; st.flood++; return L;
  }
  const regionAt = (S, q, c) => { regions(S, c); return S.reg[c][q] ? S.regs[c][S.reg[c][q] - 1] : null; };
  // Ground nobody has looked at yet counts as open, at a price guessed from its slope, so a long way never waits for sectors to be built.
  function ghost(k, c) { const G = ghosts[k] ||= []; let g = G[c]; if (!g) { const i = k % SN, j = (k / SN) | 0, x = i * 16 + 8 - HALF, z = j * 16 + 8 - HALF, h = world.height, gr = Math.hypot(h(x + 7, z) - h(x - 7, z), h(x, z + 7) - h(x, z - 7)) / 14, wet = world.depth ? world.depth(x, z) : 0; g = G[c] = { ghost: true, k, i, j, c, S: null, x, z, cost: 1.35 + gr * gr * 9 + (gr > (c === 1 ? .7 : 1.15) ? 20 : 0) + (wet > .4 ? 12 : 0), g: 0, run: 0, shut: 0, from: null }; } return g; }
  const known = k => { const S = sec[k]; if (!S || S.dirty) return S && S.done === S.ver ? S : null; if (S.done === S.ver) return S; for (const [a, b] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) { const i = S.i + a, j = S.j + b; if (i >= 0 && i < SN && j < SN && !sec[j * SN + i]) return null; } return S; };
  const side = [];
  function around(r) { if (!r.ghost) return neighbours(r); side.length = 0; for (let e = 0; e < 4; e++) { const i = r.i + DX[EDGE[e]], j = r.j + DZ[EDGE[e]]; if (i < 0 || j < 0 || i >= SN || j >= SN) continue; const S = known(j * SN + i); if (S) side.push(...regions(S, r.c)); else side.push(ghost(j * SN + i, r.c)); } return side; }
  const verAround = S => { let v = S.ver * 7 + (S.done === S.ver); for (const d of EDGE) { const i = S.i + DX[d], j = S.j + DZ[d]; if (i >= 0 && j >= 0 && i < SN && j < SN) { const k = j * SN + i, Q = sec[k]; v = v * 31 + (Q ? Q.ver * 2 + (known(k) ? 1 : 0) : 0) | 0; } } return v; };
  function neighbours(r) {
    const S = r.S, v = verAround(S), c = r.c; if (r.nb && r.nbVer === v) return r.nb; st.nbs++; const seen = new Set(), R = S.reg[c]; r.nb = [];
    for (let e = 0; e < 16; e++) for (let f = 0; f < 4; f++) {
      const q = f === 0 ? e * 16 + 15 : f === 1 ? 240 + e : f === 2 ? e * 16 : e, d = EDGE[f]; if (R[q] !== r.id) continue; const ti = S.i + DX[d], tj = S.j + DZ[d]; if (ti < 0 || tj < 0 || ti >= SN || tj >= SN) continue; const tk = tj * SN + ti; let o;
      if (!known(tk)) o = ghost(tk, c); else { if (!step(S, q, d, c)) continue; o = regionAt(tS, tm, c); } if (o && !seen.has(o)) { seen.add(o); r.nb.push(o); }
    }
    r.nbVer = v; return r.nb;
  }
  function unlink(S) { S.done = -1; for (const L of S.regs) for (const r of L) r.dead = true; }

  // ---------------------------------------------------------------- searching
  const hk = [], hf = []; let hn = 0;                                   // a heap of things by price
  const push = (k, f) => { let i = hn++; while (i) { const p = (i - 1) >> 1; if (hf[p] <= f) break; hf[i] = hf[p]; hk[i] = hk[p]; i = p; } hf[i] = f; hk[i] = k; };
  const pop = () => { const r = hk[0], f = hf[--hn], k = hk[hn]; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= hn) break; if (c + 1 < hn && hf[c + 1] < hf[c]) c++; if (hf[c] >= f) break; hf[i] = hf[c]; hk[i] = hk[c]; i = c; } hf[i] = f; hk[i] = k; return r; };
  // The nearest cell a walker of this kind can stand in, on his side of the wall.
  const spot = { S: null, q: 0 };
  function nearest(x, z, c) {
    const i0 = Math.floor(x + HALF), j0 = Math.floor(z + HALF); let best = 1e9; spot.S = null;
    for (let r = 0; r < 7 && best > 1e8; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; const a = i0 + i, b = j0 + j; if (a < 0 || b < 0 || a >= 2048 || b >= 2048) continue;
      const S = need((b >> 4) * SN + (a >> 4)), q = (b & 15) * N + (a & 15); if (!ok(S, q, c) || isLow(S, q) && r < 2) continue;
      const dx = px(S, q, c) - x, dz = pz(S, q, c) - z, d = dx * dx + dz * dz; if (d < best && (r > 1 || clearLine(S.obs, x, z, px(S, q, c), pz(S, q, c), .05))) { best = d; spot.S = S; spot.q = q; }
    }
    return spot.S;
  }
  // Regions from a to b, or to the nearest it can get.
  // late: may stop when the frame's budget is used up (null). What it has found out about the ground is kept, so the next try gets further.
  // Is the goal shut in (a room without a door wide enough)? Then the search must not look for the way over the whole hill: it goes as near as it gets.
  const isle = []; function shutIn(b, a) { isle.length = 0; isle.push(b); for (let i = 0; i < isle.length; i++) { if (isle[i] === a || isle[i].ghost || isle.length > 14) return false; for (const o of around(isle[i])) if (!isle.includes(o)) isle.push(o); } return true; }
  function coarse(a, b, risk, late) {
    const f0 = st.flood * 6 + st.nbs, cut = a !== b && shutIn(b, a); let bn = 0; if (cut) st.shut = (st.shut || 0) + 1; run++; hn = 0; a.g = 0; a.run = run; a.from = null; push(a, 0); let best = a, bh = 1e9, n = 0; const rc = risk && new Map();
    while (hn && n < 3000) {
      if (late && over() && st.flood * 6 + st.nbs > f0) return null; const r = pop(); if (r.shut === run) continue; r.shut = run; n++; st.coarse++; if (r === b) { best = r; break; } const hx = r.x - b.x, hz = r.z - b.z, h = Math.sqrt(hx * hx + hz * hz); if (h < bh) { bh = h; best = r; bn = n; } if (cut && bh < 40 && n - bn > 24) break;
      for (const o of around(r)) { if (o.shut === run) continue; const ex = o.x - r.x, ez = o.z - r.z, tx = o.x - b.x, tz = o.z - b.z; let e = Math.sqrt(ex * ex + ez * ez) * (o.cost + r.cost) * .5; if (risk) { let v = rc.get(o); if (v === undefined) rc.set(o, v = risk(o.x, o.z)); e *= 1 + v * .5; } const g = r.g + e; if (o.run === run && o.g <= g) continue; o.run = run; o.g = g; o.from = r; push(o, g + Math.sqrt(tx * tx + tz * tz) * 1.15); }
    }
    const out = []; for (let r = best; r; r = r.from) out.push(r); out.reverse(); out.ok = best === b; out.cost = best.g; return out;
  }
  // Exact steps inside a short row of sectors.
  const SL = 12, fg = new Float32Array(SL * NN), ff = new Int16Array(SL * NN), fm = new Uint32Array(SL * NN), fs = new Uint32Array(SL * NN), slotS = []; let frun = 0;
  function fine(S0, q0, regs, S1, q1, c, risk) {
    frun++; slotS.length = 0; const slot = S => { if (S.srun !== frun && slotS.length < SL) { S.slot = slotS.length; S.srun = frun; slotS.push(S); } }; slot(S0); slot(S1); for (const r of regs) if (!r.ghost) slot(r.S);
    const goal = S1.slot * NN + q1, gx = px(S1, q1, c), gz = pz(S1, q1, c), start = S0.slot * NN + q0, rc = risk && new Map(); hn = 0; fg[start] = 0; fm[start] = frun; ff[start] = -1; push(start, 0); let best = start, bh = 1e9;
    while (hn) {
      const k = pop(); if (fs[k] === frun) continue; fs[k] = frun; st.fine++; const S = slotS[k >> 8], q = k & 255, x = px(S, q, c), z = pz(S, q, c); if (k === goal) { best = k; break; } const hh = Math.hypot(x - gx, z - gz); if (hh < bh && !isLow(S, q)) { bh = hh; best = k; }
      for (let d = 0; d < 8; d++) {
        const how = step(S, q, d, c); if (!how) continue; const T = tS, m = tm; if (T.srun !== frun) continue; const o = T.slot * NN + m; if (fs[o] === frun) continue; let e = price(T, m, c) + (how === 2 ? 5 : 0);
        if (risk) { const rk = (T.k << 4) + (m >> 6 << 2) + ((m & 15) >> 2); let v = rc.get(rk); if (v === undefined) rc.set(rk, v = risk(px(T, m, c), pz(T, m, c))); e += v; }
        const g = fg[k] + e * LEN[d]; if (fm[o] === frun && fg[o] <= g) continue; fm[o] = frun; fg[o] = g; ff[o] = k; push(o, g + Math.hypot(px(T, m, c) - gx, pz(T, m, c) - gz) * 1.1);
      }
    }
    // back along the steps; a low wall becomes one hop from the cell before it to the cell behind it
    const out = []; let last = null, hop = false;
    for (let k = best; k >= 0; k = ff[k]) {
      const S = slotS[k >> 8], q = k & 255; if (c === 2 && isLow(S, q) && last && ff[k] >= 0) { hop = true; continue; } const p = { x: px(S, q, c), z: pz(S, q, c) }; if (hop) { last.hop = true; p.keep = true; hop = false; }
      else if (last && c !== 1 && S.clear[q] < 150 && !clearLine(S.obs, last.x, last.z, p.x, p.z, .27)) { if (bend(S.obs, last.x, last.z, p.x, p.z) || bend(S.obs, p.x, p.z, last.x, last.z)) out.push({ x: mid.x, z: mid.z }); else if (c === 2) { last.hop = true; p.keep = true; } }
      out.push(p); last = p;
    }
    out.reverse(); out.ok = best === goal; return out;
  }
  // Can a walker go straight? Exact against the solids of every sector on the line. Low walls count: those are hops.
  function free(x0, z0, x1, z1, c = 0) { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(L / 4); let last = -1; for (let i = 0; i <= n; i++) { const t = i / (n || 1), x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, k = secAt(x, z); if (k < 0) return false; const S = got(k), q = cellAt(x, z); if (S.cost[q] > (c === 1 ? 70 : 100) || S.wet[q] > (c === 2 ? 8 : DRY)) return false; if (k !== last) { last = k; if (!clearLine(S.obs, x0, z0, x1, z1, RADIUS[c] * .98)) return false; if (S.pits?.length) for (const p of S.pits) { const e = Math.max(0, Math.min(1, ((p.x - x0) * (x1 - x0) + (p.z - z0) * (z1 - z0)) / (L * L || 1))); if (Math.hypot(x0 + (x1 - x0) * e - p.x, z0 + (z1 - z0) * e - p.z) < p.r + .3) return false; } } } return true; }

  // ---------------------------------------------------------------- ways for walkers
  const AHEAD = 4;                                                       // sectors refined at a time
  // The next stretch of a way: exact points, pulled tight. null = the ground ahead has changed, look again.
  function leg(w) {
    const c = w.c, S0 = nearest(w.x, w.z, c); if (!S0) return false; const q0 = spot.q; let at = w.regs.findIndex((r, i) => i >= w.at && r.S === S0); if (at < 0) at = w.at; const end = Math.min(w.regs.length - 1, at + AHEAD), row = w.regs.slice(at, end + 1); if (row.some(r => r.dead || r.ghost)) return null;
    let S1, q1; if (end === w.regs.length - 1) { S1 = w.S1; q1 = w.q1; } else { const r = w.regs[end]; if (!nearest(r.x, r.z, c)) return false; S1 = spot.S; q1 = spot.q; } const p = fine(S0, q0, row, S1, q1, c, w.risk); st.legs++;
    // stop where the last sector of this stretch begins, so the middle of a sector is never a detour
    let n = p.length; if (end < w.regs.length - 1) { const s = w.regs[end].S; while (n > 2 && secAt(p[n - 1].x, p[n - 1].z) === s.k && !p[n - 1].hop) n--; }
    const pts = [], lim = w.risk ? 6 : 24, sx = w.x, sz = w.z; if (n) pts.push(p[0]); let a = 0;
    while (a < n - 1) { let b = a + 1; if (!p[b].hop) { let top = b; while (top < Math.min(n - 1, a + lim) && !p[top].keep && !p[top + 1].hop) top++; b = top; while (b > a + 1 && !free(p[a].x, p[a].z, p[b].x, p[b].z, c)) b = a + ((b - a) >> 1) || a + 1; } pts.push(p[b]); a = b; }
    if (pts.length > 1 && !pts[1].hop && !pts[0].keep && free(w.x, w.z, pts[1].x, pts[1].z, c)) pts.shift();
    const e = pts[pts.length - 1]; if (e) { w.x = e.x; w.z = e.z; } w.at = end; w.more = end < w.regs.length - 1; if (!w.more && w.ok && e && free(e.x, e.z, w.gx, w.gz, c)) pts.push({ x: w.gx, z: w.gz });
    // Where the corner may not be cut (a doorway, the end of a wall) the point has to be walked to, not only come near to.
    for (let i = 0; i < pts.length - 1; i++) { const q = pts[i], f = i ? pts[i - 1] : { x: sx, z: sz }, t = pts[i + 1], l = Math.hypot(f.x - q.x, f.z - q.z); if (q.hop || t.hop || l < .05) continue; const k = Math.min(1, .7 / l); if (!free(q.x + (f.x - q.x) * k, q.z + (f.z - q.z) * k, t.x, t.z, c)) q.tight = true; } return pts;
  }
  const want = k => { if (k >= 0 && !sec[k] && !wished.has(k)) { wished.add(k); wish.push(k); } };
  function look(ra, rb, risk) { let regs; for (let t = 0; t < 4; t++) { regs = coarse(ra, rb, risk); let g = 0; for (let i = 0; i <= Math.min(AHEAD + 1, regs.length - 1); i++) if (regs[i].ghost) { need(regs[i].k); g++; } if (!g) break; } for (const r of regs) if (r.ghost) want(r.k); return regs; }
  // -> way {ok, more, ...} with its first points in way.pts, or null
  function find(x0, z0, x1, z1, c, risk, had) {
    st.asked++; const A = nearest(x0, z0, c); if (!A) return null; const ra = regionAt(A, spot.q, c), B = nearest(x1, z1, c); if (!B || !ra) return null; let S1 = B, q1 = spot.q; const rb = regionAt(B, q1, c); if (!rb) return null;
    const regs = ra === rb ? Object.assign([ra], { ok: true, cost: 0 }) : had && had.ra === ra && had.rb === rb && !had.regs.some(r => r.dead) ? had.regs : look(ra, rb, risk); if (!regs.ok) { st.failed++; const r = regs[regs.length - 1]; if (nearest(r.x, r.z, c)) { S1 = spot.S; q1 = spot.q; } }
    const w = { c, regs, at: 0, x: x0, z: z0, gx: x1, gz: z1, S1, q1, risk, ok: regs.ok, cost: regs.cost, more: false, pts: null }; w.pts = leg(w) || []; return w;
  }
  // What a request needs to know about the ground, built one sector at a time over as many frames as it takes. true = ready.
  let stop = Infinity, frame = 0; const over = () => spent() >= stop;
  function raise(k) { if (k < 0) return true; const i = k % SN, j = (k / SN) | 0; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1], [-1, 1]]) { const ni = i + a, nj = j + b, m = nj * SN + ni; if (ni < 0 || ni >= SN || nj >= SN || sec[m]) continue; do if (over() || dear && stop - frame < 2000) { dear = false; return false; } while (!bit(m)); dear = false; } const S = sec[k]; while (S.done !== S.ver) { if (over()) return false; if (!finish(S, stop - frame < 2000 ? 6 : 16)) return false; } return true; }
  function ready(q) {
    if (q.done) return true;
    if (!q.asked) { q.asked = true; q.look = 0; q.todo = [secAt(q.sx, q.sz), secAt(q.x, q.z)]; }
    for (;;) {
      while (q.todo.length) { if (!raise(q.todo[0])) return false; q.todo.shift(); } if (over()) return false; if (q.look++ > 12) break; const A = nearest(q.sx, q.sz, q.c); if (!A) break; const ra = regionAt(A, spot.q, q.c), Z = nearest(q.x, q.z, q.c), rb = Z && regionAt(Z, spot.q, q.c); if (!ra || !rb || ra === rb) break;
      if (q.risk) q.risk.missed = false; const regs = coarse(ra, rb, q.risk, true); if (!regs) { q.look--; return false; } if (q.risk?.missed && (q.again = (q.again || 0) + 1) < 12) { q.look--; return false; } for (let i = 0; i <= Math.min(AHEAD + 1, regs.length - 1); i++) if (regs[i].ghost) q.todo.push(regs[i].k); if (!q.todo.length) { q.regs = regs; q.ra = ra; q.rb = rb; for (const r of regs) if (r.ghost) want(r.k); break; }
    } return true;
  }
  function solve(q) {
    const u = q.unit, w = find(q.sx, q.sz, q.x, q.z, q.c, q.risk, q.regs && q); if (!w) { if (!q.add) { u.path = null; u.pathOk = false; } return; }
    u.way = w; if (q.add && u.path) { for (const e of w.pts) u.path.push(e); return; } u.path = w.pts.length ? w.pts : null; u.pathOk = w.ok; u.pathAt = 0;
  }
  const spent = () => st.fine + st.coarse * 2 + st.bits * 16 + st.links * 260 + st.flood * 230 + st.nbs * 45;
  const nav = {
    stats: st, sec, need, secAt, free, near: () => true, RADIUS,
    // Is a spot shut for this kind of walker?
    blocked(x, z, c = PERSON) { const k = secAt(x, z); if (k < 0) return true; const S = got(k); return !ok(S, cellAt(x, z), c); },
    // One way, right now, for anybody: [{x, z, hop?}] or null. size: 'person' | 'small' | 'wide' or 0..2
    path(a, b, o = {}) {
      const c = typeof o.size === 'number' ? o.size : { person: 2, small: 0, wide: 1 }[o.size] ?? 2, w = find(a.x, a.z, b.x, b.z, c, o.risk); if (!w) return null; const pts = w.pts;
      for (let i = 0; i < 60 && w.more; i++) { for (const r of w.regs.slice(w.at, w.at + AHEAD + 1)) if (r.ghost) need(r.k); const p = leg(w); if (p === null) { const v = find(w.x, w.z, w.gx, w.gz, c, o.risk); if (!v) break; pts.push(...v.pts); if (!v.more) { w.ok = v.ok; break; } Object.assign(w, v, { pts }); } else if (p) pts.push(...p); else break; }
      pts.ok = w.ok; return pts;
    },
    // Walkers ask and are served in turn: unit.path, .pathOk, .pathAt are filled in. pri: higher first.
    request(unit, x, z, risk, pri = 0) { nav.cancel(unit); unit.way = null; queue.push({ unit, sx: unit.x, sz: unit.z, x, z, risk, c: unit.walker ?? unit.K?.walker ?? SMALL, pri, n: seq++ }); st.queued = Math.max(st.queued, queue.length); },
    cancel(unit) { const i = queue.findIndex(q => q.unit === unit); if (i >= 0) queue.splice(i, 1); }, pending: unit => queue.some(q => q.unit === unit), get waiting() { return queue.length; },
    // The walker is near the end of the exact part: add the next stretch.
    extend(u) { const w = u.way; if (!w?.more || !u.path) return false; if (spent() - frame > 200 && u.path.length - u.pathAt > 1) return true; const p = leg(w); if (p === null) { queue.push({ unit: u, sx: w.x, sz: w.z, x: w.gx, z: w.gz, risk: w.risk, c: w.c, pri: 9, n: seq++, add: true }); w.more = false; return null; } if (p) for (const q of p) u.path.push(q); return true; },
    // Something solid came or went inside this circle.
    touch(x, z, r = 1) { const m = r + CAP, i0 = Math.max(0, Math.floor((x - m + HALF) / 16)), i1 = Math.min(SN - 1, Math.floor((x + m + HALF) / 16)), j0 = Math.max(0, Math.floor((z - m + HALF) / 16)), j1 = Math.min(SN - 1, Math.floor((z + m + HALF) / 16)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const S = sec[j * SN + i]; if (S && !S.dirty) { S.dirty = true; dirty.push(S.k); } } for (const f of listeners) f(x, z, r); },
    onTouch(f) { listeners.push(f); }, get dirty() { return dirty.length; },
    // How much room there is around a point (metres, at most 2.5).
    room(x, z) { const k = secAt(x, z); return k < 0 ? 0 : room(got(k).obs, x, z, false); },
    // Straight-line test and the solids themselves, for steering.
    obs: (x, z) => { const k = secAt(x, z); return k < 0 ? null : got(k).obs; },
    // budget in work: 1 = one cell or half a region looked at, 700 = one sector built
    update(budget = 700) {
      const t = frame = spent(), calm = budget < 2000; stop = t + budget; dear = false; tick++;
      // What broke: a sector is made anew at most every second or so, however many boards fly; then the steps from cell to cell, one sector a frame.
      for (let n = 0; dirty.length && (n < 7 || !calm); n++) { if (over()) return; if (n === 0 || !making.has(dirty[0])) { const d = calm ? dirty.findIndex(k => making.has(k) || tick - (sec[k].at ?? -999) > 70) : 0; if (d < 0) break; if (d) dirty.unshift(dirty.splice(d, 1)[0]); } const k = dirty[0]; if (!making.has(k)) sec[k].at = tick; if (!bit(k)) { if (dear && calm) return; continue; } const S = sec[k]; dirty.shift(); joints.add(k); for (const [a, b] of [[-1, 0], [0, -1], [-1, -1], [1, -1]]) { const i = S.i + a, j = S.j + b, T = i >= 0 && j >= 0 && i < SN ? sec[j * SN + i] : null; if (T) { T.done = -1; T.ver++; joints.add(T.k); for (const L of T.regs) for (const r of L) r.dead = true; } } }
      for (const k of joints) { const S = sec[k]; if (S.done !== S.ver && S.i > 0 && S.i < SN - 1 && S.j < SN - 1 && [1, SN, SN + 1, SN - 1].every(n => sec[k + n])) { const all = finish(S, calm ? 5 : 16); if (all) joints.delete(k); if (calm) return; } else joints.delete(k); }
      while (queue.length) { let b = 0; for (let i = 1; i < queue.length; i++) if (queue[i].pri > queue[b].pri || queue[i].pri === queue[b].pri && queue[i].n < queue[b].n) b = i; const q = queue[b]; if (q.unit.alive === false) { queue.splice(b, 1); continue; } if (!q.add && !ready(q)) return; if (spent() - t > budget * .5 && !q.done) { q.done = true; return; } const at = queue.indexOf(q); /* SPEED: the ground changed between the look and the way: look again in small bites, not all at once (95 ms) */ if (!q.add && q.regs && (q.redo || 0) < 3 && q.regs.some(r => r.dead)) { q.redo = (q.redo || 0) + 1; q.done = q.asked = false; q.regs = null; return; } if (at >= 0) queue.splice(at, 1); solve(q); if (over()) return; }
      while (wish.length) { if (!raise(wish[0])) return; const S = sec[wish[0]]; if (S) for (let c = 0; c < 3; c++) { if (over()) return; regions(S, c); } wished.delete(wish.shift()); if (over()) return; }
    },
    // Build the ground around a place in the background, nearest first.
    warm(x, z, R) { const L = []; for (let j = -R; j <= R; j += 16) for (let i = -R; i <= R; i += 16) if (i * i + j * j <= R * R) { const k = secAt(x + i, z + j); if (k >= 0) L.push([i * i + j * j, k]); } L.sort((a, b) => a[0] - b[0]); for (const e of L) want(e[1]); }, get wish() { return wish.length; },
    reset() { queue.length = 0; }, spent,
  };
  return nav;
}
