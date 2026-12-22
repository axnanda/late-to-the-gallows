// Where might he be: a grid of probability over the whole hill, shared by everybody on the net.
// Knows only what was reported. Time makes it wider, evidence makes it narrower, looking at empty ground eats holes in it.
import { clamp, wrap, dirOf } from './util.js';
const BN = 256, BC = 8, BO = -1024, NN = BN * BN;                       // 8 m cells
export function createBelief(world) {
  const p = new Float32Array(NN), q = new Float32Array(NN), ease = new Uint8Array(NN);   // ease: how quickly ground can be crossed
  const b = { p, n: BN, cell: BC, origin: BO, live: false, peak: { x: 0, z: 0, p: 0, r: 300 }, conf: 0, age: 1e9, version: 0 };
  let i0 = 0, i1 = -1, j0 = 0, j1 = -1;                                 // active rectangle
  const idx = v => Math.max(1, Math.min(BN - 2, Math.floor((v - BO) / BC))), mid = i => BO + (i + .5) * BC;
  const grow = (a, c, d, e) => { i0 = Math.min(i0, a); i1 = Math.max(i1, c); j0 = Math.min(j0, d); j1 = Math.max(j1, e); };
  const easeAt = k => { let e = ease[k]; if (e) return e; const x = mid(k % BN), z = mid(Math.floor(k / BN)), g = Math.hypot(world.height(x + 5, z) - world.height(x - 5, z), world.height(x, z + 5) - world.height(x, z - 5)) / 10, wet = world.depth ? world.depth(x, z) : 0; e = 1 + Math.round(99 * clamp(1.15 - g * 1.1, .08, 1) * (world.blocked?.(x, z, .3) ? .3 : 1) * (wet > .6 ? .3 : 1)); return ease[k] = e; };
  // The ground is looked at a little every frame, from the farm outwards, so that the first alarm does not have to do it all at once.
  let ring = 0, at = 0; b.learn = (x, z, n) => { const ci = idx(x), cj = idx(z); while (n > 0 && ring < BN) { const side = ring * 2, all = ring ? side * 4 : 1; if (at >= all) { ring++; at = 0; continue; } const s = ring ? (at / side) | 0 : 0, t = ring ? at % side : 0; at++; const i = ci + (s === 0 ? t - ring : s === 1 ? ring : s === 2 ? ring - t : -ring), j = cj + (s === 0 ? -ring : s === 1 ? t - ring : s === 2 ? ring : ring - t); if (i < 0 || j < 0 || i >= BN || j >= BN) continue; const k = j * BN + i; if (!ease[k]) { easeAt(k); n--; } } };
  const norm = () => { let s = 0; for (let j = j0; j <= j1; j++) for (let i = i0, k = j * BN + i0; i <= i1; i++, k++) s += p[k]; if (s > 1e-12) { const f = 1 / s; for (let j = j0; j <= j1; j++) for (let i = i0, k = j * BN + i0; i <= i1; i++, k++) p[k] *= f; } else b.live = false; return s; };
  b.reset = () => { p.fill(0); b.live = false; i0 = j0 = BN; i1 = j1 = -1; b.conf = 0; b.age = 1e9; b.peak.r = 300; job = null; };
  let job = null;                                                       // a spreading step in progress, a few rows a frame
  b.reset();
  // Evidence that he is near a point. w: how sure (0..1). Mixes with the old belief, so one false lure does not erase it.
  b.point = (x, z, sigma, w = .8) => {
    b.settle(); sigma = Math.max(3.4, sigma); const s = Math.min(60, Math.ceil(sigma * 3 / BC)), ci = idx(x), cj = idx(z), a = Math.max(1, ci - s), c = Math.min(BN - 2, ci + s), d = Math.max(1, cj - s), e = Math.min(BN - 2, cj + s), f = -.5 / (sigma * sigma);
    let sum = 0; for (let j = d; j <= e; j++) for (let i = a; i <= c; i++) { const dx = mid(i) - x, dz = mid(j) - z; sum += q[j * BN + i] = Math.exp((dx * dx + dz * dz) * f); }
    const keep = b.live ? 1 - w : 0, add = b.live ? w / sum : 1 / sum;
    if (keep) for (let j = j0; j <= j1; j++) for (let i = i0, k = j * BN + i0; i <= i1; i++, k++) p[k] *= keep;
    grow(a, c, d, e); for (let j = d; j <= e; j++) for (let i = a; i <= c; i++) { const k = j * BN + i; p[k] += q[k] * add * (keep ? 1 + p[k] / keep * 60 : 1); }       // where old and new agree, sharpen
    b.live = true; b.age = 0; norm(); b.find();
  };
  // A direction from somewhere (radio bearing, sound, bullet strike). range/spread: rough distance if known.
  b.ray = (x, z, ang, sigma, range, spread, w = .75) => {
    b.settle(); const L = v => { const dx = v.x - x, dz = v.z - z, d = Math.hypot(dx, dz); if (d < 6) return .2; const e = wrap(Math.atan2(dx, -dz) - ang) / sigma; if (Math.abs(e) > 4) return 0; const r = range ? (d - range) / spread : 0; return Math.exp(-.5 * (e * e + r * r)); }, v = { x: 0, z: 0 };
    if (!b.live) {                                                      // first clue: the whole wedge
      const reach = range ? range + spread * 2.5 : 900, u = dirOf(ang), W = Math.min(reach, 900) * Math.tan(Math.min(1, sigma * 3)) + 16, xs = [x, x + u.x * reach], zs = [z, z + u.z * reach];
      grow(idx(Math.min(...xs) - W), idx(Math.max(...xs) + W), idx(Math.min(...zs) - W), idx(Math.max(...zs) + W));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { v.x = mid(i); v.z = mid(j); const d = Math.hypot(v.x - x, v.z - z); p[j * BN + i] = L(v) / (1 + d / 150); } b.live = true;
    } else {
      let got = 0; for (let j = j0; j <= j1; j++) for (let i = i0, k = j * BN + i0; i <= i1; i++, k++) if (p[k] > 1e-9) { v.x = mid(i); v.z = mid(j); const l = L(v); got += p[k] * l; q[k] = l; } else q[k] = 0;
      if (got < .004) { const keep = b.age; b.live = false; p.fill(0); i0 = j0 = BN; i1 = j1 = -1; b.ray(x, z, ang, sigma, range, spread, w); b.age = Math.min(keep, 1); return; }        // nothing fits: start again from this clue
      for (let j = j0; j <= j1; j++) for (let i = i0, k = j * BN + i0; i <= i1; i++, k++) p[k] *= 1 - w + w * q[k];
    }
    b.age = 0; norm(); b.find();
  };
  // Somebody looked at a cell and saw nobody. pd: chance he would have been noticed there.
  b.clear = (x, z, pd) => { if (!b.live) return; const k = idx(z) * BN + idx(x); p[k] *= 1 - pd; if (job) q[k] *= 1 - pd; };
  // Time passes: he may walk or run. Roads and easy slopes are likelier. begin() starts a step, work(cells) does a part of it.
  b.spread = (dt, speed) => { b.begin(dt, speed); b.settle(); };
  b.begin = (dt, speed) => { b.settle(); if (!b.live) return; b.age += dt; grow(Math.max(1, i0 - 1), Math.min(BN - 2, i1 + 1), Math.max(1, j0 - 1), Math.min(BN - 2, j1 + 1)); job = { D: Math.min(.2, speed * speed * dt * 5 / (BC * BC) * .25) / 100, at: j0, stage: 0, j: j0, lo: BN, hi: -1, lj: BN, hj: -1, sum: 0 }; };
  b.settle = () => { if (job) b.work(1e9); };
  b.work = budget => {
    while (job && budget > 0) {
      const J = job, w = i1 - i0 + 1;
      if (J.stage === 0) { const r = J.j * BN; q.fill(0, r + i0, r + i1 + 1); budget -= w >> 4; if (++J.j > j1) { J.stage = 1; J.j = j0; } }
      else if (J.stage === 1) {
        const j = J.j, D = J.D; for (let i = i0, k = j * BN + i0; i <= i1; i++, k++) {
          const v = p[k]; if (v < 2e-8) { q[k] += v; continue; } let keep = v; const f = v * D;
          if (i > 1) { const a = f * easeAt(k - 1); q[k - 1] += a; keep -= a; } if (i < BN - 2) { const a = f * easeAt(k + 1); q[k + 1] += a; keep -= a; }
          if (j > 1) { const a = f * easeAt(k - BN); q[k - BN] += a; keep -= a; } if (j < BN - 2) { const a = f * easeAt(k + BN); q[k + BN] += a; keep -= a; }
          q[k] += keep; if (i < J.lo) J.lo = i; if (i > J.hi) J.hi = i; if (j < J.lj) J.lj = j; J.hj = j;
        }
        budget -= w; if (++J.j > j1) { J.stage = 2; J.j = j0; }
      } else { let s = 0; for (let i = i0, k = J.j * BN + i0; i <= i1; i++, k++) s += p[k] = q[k]; J.sum += s; budget -= w >> 1; if (++J.j > j1) { job = null; if (J.hi >= 0) { i0 = Math.max(1, J.lo - 1); i1 = Math.min(BN - 2, J.hi + 1); j0 = Math.max(1, J.lj - 1); j1 = Math.min(BN - 2, J.hj + 1); } if (J.sum < 1e-12) { b.live = false; } else if (J.sum < .5) norm(); b.find(); } }
    }
  };
  Object.defineProperty(b, 'busy', { get: () => !!job });
  // Best guess, how wide it is, and how much of the belief sits within 24 m of it.
  b.find = () => {
    let best = -1, bk = 0; for (let j = j0; j <= j1; j++) for (let i = i0, k = j * BN + i0; i <= i1; i++, k++) { if (p[k] < best * .2) continue; const s = p[k] * 2 + p[k - 1] + p[k + 1] + p[k - BN] + p[k + BN]; if (s > best) { best = s; bk = k; } }
    const ci = bk % BN, cj = Math.floor(bk / BN); let m = 0, sx = 0, sz = 0, sr = 0, all = 0; for (let j = Math.max(1, cj - 3); j <= Math.min(BN - 2, cj + 3); j++) for (let i = Math.max(1, ci - 3); i <= Math.min(BN - 2, ci + 3); i++) { const v = p[j * BN + i]; m += v; sx += v * mid(i); sz += v * mid(j); }
    if (m > 0) { b.peak.x = sx / m; b.peak.z = sz / m; } b.peak.p = best; for (let j = j0; j <= j1; j++) for (let i = i0, k = j * BN + i0; i <= i1; i++, k++) { const v = p[k]; all += v; if (v > 1e-7) sr += v * ((mid(i) - b.peak.x) ** 2 + (mid(j) - b.peak.z) ** 2); } b.conf = all > 0 ? m / all : 0; b.peak.r = all > 0 ? Math.sqrt(sr / all) : 300; b.version++;
  };
  b.at = (x, z) => p[idx(z) * BN + idx(x)];
  // Several likely places, spaced apart: where to search. avoid: list of {x,z} already covered.
  b.spots = (n, gap, avoid = []) => { const out = [], used = avoid.slice(); for (let c = 0; c < n; c++) { let best = 0, bx = 0, bz = 0; for (let j = j0; j <= j1; j++) for (let i = i0, k = j * BN + i0; i <= i1; i++, k++) { const v = p[k]; if (v <= best) continue; const x = mid(i), z = mid(j); let ok = true; for (const u of used) if ((u.x - x) ** 2 + (u.z - z) ** 2 < gap * gap) { ok = false; break; } if (ok) { best = v; bx = x; bz = z; } } if (best < 1e-6) break; const s = { x: bx, z: bz, p: best }; out.push(s); used.push(s); } return out; };
  b.dump = () => { const o = []; for (let j = j0; j <= j1; j++) for (let i = i0, k = j * BN + i0; i <= i1; i++, k++) if (p[k] > 1e-5) o.push(k, +p[k].toFixed(6)); return o; };
  b.fill = o => { b.reset(); for (let n = 0; n < o.length; n += 2) { p[o[n]] = o[n + 1]; const i = o[n] % BN, j = Math.floor(o[n] / BN); grow(i, i, j, j); } if (o.length) { b.live = true; b.age = 30; norm(); b.find(); } };
  return b;
}
