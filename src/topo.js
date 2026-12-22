// The hill as a map, drawn from the real elevation data: a worn paper quad for the van wall and your hands,
// and a plain dark version for the visor. Everything is in metres; a canvas covers x,z -1024..1024, north up.
const HALF = 1024, N = 513, CELL = 2 * HALF / (N - 1);
let data = null, paper = null, dark = null, dataP = null, paperP = null, darkP = null;
const lerp = (a, b, t) => a + (b - a) * t;

// Heights on a 4 m grid (lightly smoothed so contours run clean), open ground, roads and brooks.
export const loadTopo = (ctx = {}) => dataP ||= readTopo(ctx);
async function readTopo(ctx) {
  const at = f => new URL('../assets/terrain/' + f, import.meta.url), T = ctx.terrain, kept = T?.files; if (T) T.files = null;      // SHIP: the ground has read the same three files a moment ago
  const [info, hb, mb] = kept || [await (await fetch(at('terrain.json'))).json(), ...await Promise.all(['height.bin', 'mask.bin'].map(async f => (await fetch(at(f))).arrayBuffer()))];
  const n = info.n, k = (n - 1) / (N - 1), raw = new Uint16Array(hb), mask = new Uint8Array(mb), s = (info.max - info.min) / 65535, h = new Float32Array(N * N), open = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let a = 0, w = 0; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) { const jj = Math.max(0, Math.min(n - 1, j * k + y)), ii = Math.max(0, Math.min(n - 1, i * k + x)), g = (3 - Math.abs(x)) * (3 - Math.abs(y)); a += raw[jj * n + ii] * g; w += g; } h[j * N + i] = info.min + a / w * s; open[j * N + i] = mask[(j * k * n + i * k) * 2 + 1] / 255; }
  const P = p => ({ x: p.x ?? p[0], z: p.z ?? p[1] }); data = { h, open, min: info.min, max: info.max, roads: (T?.roads || info.roads).map(r => r.map(P)).map((r, i, all) => i ? [all[0][all[0].length - 1], ...r] : r), start: P(info.start), site: P(info.site) }; data.brooks = brooks(h); data.farm = farm(ctx, data); return data;
}
async function farm(ctx, d) { try { const { sitePlan } = await import('./site-plan.js'); return sitePlan(d.site, ctx.terrain?.height || ((x, z) => heightAt(x, z))); } catch { return null; } }
export function heightAt(x, z) { if (!data) return 0; const u = Math.max(0, Math.min(N - 1.001, (x + HALF) / CELL)), v = Math.max(0, Math.min(N - 1.001, (z + HALF) / CELL)), i = u | 0, j = v | 0, h = data.h, a = u - i, b = v - j; return lerp(lerp(h[j * N + i], h[j * N + i + 1], a), lerp(h[j * N + N + i], h[j * N + N + i + 1], a), b); }

// Brooks: rain runs downhill; where enough of it gathers, the survey draws a blue line.
function brooks(h) {
  const M = 257, g = new Float32Array(M * M), to = new Int32Array(M * M).fill(-1), acc = new Float32Array(M * M).fill(1); for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) g[j * M + i] = h[j * 2 * N + i * 2];
  // fill small pits so water always finds a way off the sheet (priority flood)
  const heap = [], done = new Uint8Array(M * M), push = c => { heap.push(c); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (g[heap[p]] <= g[heap[i]]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } }, pop = () => { const r = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let m = i, a = 2 * i + 1; if (a < heap.length && g[heap[a]] < g[heap[m]]) m = a; if (++a < heap.length && g[heap[a]] < g[heap[m]]) m = a; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return r; };
  for (let i = 0; i < M; i++) for (const c of [i, (M - 1) * M + i, i * M, i * M + M - 1]) if (!done[c]) { done[c] = 1; push(c); }
  const order = []; while (heap.length) { const c = pop(), x = c % M, y = c / M | 0; order.push(c); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const a = x + dx, b = y + dy, q = b * M + a; if ((!dx && !dy) || a < 0 || b < 0 || a >= M || b >= M || done[q]) continue; done[q] = 1; to[q] = c; if (g[q] <= g[c]) g[q] = g[c] + 1e-3; push(q); } }
  for (let i = order.length - 1; i >= 0; i--) if (to[order[i]] >= 0) acc[to[order[i]]] += acc[order[i]];
  const lines = [], min = 620, head = c => acc[c] >= min; const src = new Uint8Array(M * M).fill(1); for (const c of order) if (head(c) && to[c] >= 0) src[to[c]] = 0;
  const used = new Uint8Array(M * M); for (const c0 of order.slice().reverse()) if (head(c0) && src[c0]) { let c = c0, l = []; while (c >= 0) { l.push({ x: c % M * 8 - HALF, z: (c / M | 0) * 8 - HALF, a: acc[c] }); if (used[c]) break; used[c] = 1; c = to[c]; } if (l.length > 8) { const main = used[c] && lines.length ? lines.flat().reduce((b, p) => { const d = Math.hypot(p.x - l[l.length - 1].x, p.z - l[l.length - 1].z); return d < b[0] ? [d, p] : b; }, [30, null])[1] : null; for (let k = 0; k < 4; k++) l = l.map((p, i) => i && i < l.length - 1 ? { x: (l[i - 1].x + p.x * 2 + l[i + 1].x) / 4, z: (l[i - 1].z + p.z * 2 + l[i + 1].z) / 4, a: p.a } : p); if (main) l.push({ x: main.x, z: main.z, a: l[l.length - 1].a }); lines.push(l); } }
  return lines;
}

// Contour lines at one height, joined into long strokes (marching squares).
function contour(level) {
  const h = data.h, seg = new Map(), pts = [], key = (e, i, j) => e * N * N + j * N + i, f = (a, b) => (level - a) / (b - a);
  const add = (k1, k2) => { (seg.get(k1) || seg.set(k1, []).get(k1)).push(k2); (seg.get(k2) || seg.set(k2, []).get(k2)).push(k1); };
  for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const a = h[j * N + i], b = h[j * N + i + 1], c = h[j * N + N + i + 1], d = h[j * N + N + i]; const q = (a > level) | (b > level) << 1 | (c > level) << 2 | (d > level) << 3; if (!q || q === 15) continue; const T = key(0, i, j), R = key(1, i + 1, j), B = key(0, i, j + 1), L = key(1, i, j);
    if (q === 1 || q === 14) add(L, T); else if (q === 2 || q === 13) add(T, R); else if (q === 3 || q === 12) add(L, R); else if (q === 4 || q === 11) add(R, B); else if (q === 6 || q === 9) add(T, B); else if (q === 7 || q === 8) add(L, B); else if (q === 5) { add(L, B); add(T, R); } else { add(L, T); add(R, B); } }
  const at = k => { const e = k >= N * N ? 1 : 0, r = k - e * N * N, j = r / N | 0, i = r % N; return e ? [i * CELL - HALF, (j + f(h[j * N + i], h[j * N + N + i])) * CELL - HALF] : [(i + f(h[j * N + i], h[j * N + i + 1])) * CELL - HALF, j * CELL - HALF]; };
  const seen = new Set(), walk = s => { const l = [at(s)]; seen.add(s); let c = s; for (;;) { const nx = seg.get(c).find(q => !seen.has(q)); if (nx === undefined) break; seen.add(nx); l.push(at(nx)); c = nx; } if (seg.get(c).includes(s) && l.length > 3) l.push(l[0]); return l; };
  for (const [k, v] of seg) if (v.length === 1 && !seen.has(k)) pts.push(walk(k)); for (const k of seg.keys()) if (!seen.has(k)) pts.push(walk(k)); return pts.filter(l => l.length > 14);
}
let lines = null; const contours = () => lines ||= (() => { const o = []; for (let z = Math.ceil(data.min / 5) * 5; z < data.max; z += 5) o.push({ z, index: z % 25 === 0, l: contour(z) }); return o; })();
const trace = (g, l, S) => { g.moveTo(S(l[0].x ?? l[0][0]), S(l[0].z ?? l[0][1])); for (let i = 1; i < l.length; i++) g.lineTo(S(l[i].x ?? l[i][0]), S(l[i].z ?? l[i][1])); };
function rng(s) { return () => (s = Math.imul(s ^ s >>> 15, 1 | s) + 0x6d2b79f5 | 0, ((s ^ s >>> 14) >>> 0) / 4294967296); }

// ---- the paper sheet, printed once at size px and then reused
const MARGIN = .052;                                                   // white border, as a share of the sheet
export const paperPos = (size, x, z) => { const m = size * MARGIN, w = size - 2 * m; return [m + (x + HALF) / (2 * HALF) * w, m + (z + HALF) / (2 * HALF) * w]; };
function print(size) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d', { willReadFrequently: true }), m = size * MARGIN, w = size - 2 * m, S = v => m + (v + HALF) / (2 * HALF) * w, u = size / 2048, r = rng(7);
  g.fillStyle = '#efe9d9'; g.fillRect(0, 0, size, size);
  // woods tint and a breath of hill shade, light from the north-west
  const t = document.createElement('canvas'); t.width = t.height = N; const tg = t.getContext('2d'), im = tg.createImageData(N, N), h = data.h; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = Math.min(1, Math.max(0, (data.open[j * N + i] - .35) * 4)), sx = h[j * N + Math.min(N - 1, i + 1)] - h[j * N + Math.max(0, i - 1)], sz = h[Math.min(N - 1, j + 1) * N + i] - h[Math.max(0, j - 1) * N + i], sh = Math.max(-1, Math.min(1, (sx + sz) * .13)), q = (j * N + i) * 4; const lit = 1 + sh * .085; im.data[q] = lerp(206, 240, o) * lit; im.data[q + 1] = lerp(212, 233, o) * lit; im.data[q + 2] = lerp(178, 214, o) * lit; im.data[q + 3] = 255; } tg.putImageData(im, 0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(t, m, m, w, w);
  g.save(); g.beginPath(); g.rect(m, m, w, w); g.clip(); g.lineJoin = g.lineCap = 'round';
  const labels = []; for (const k of contours()) { g.strokeStyle = k.index ? 'rgba(148,96,54,.95)' : 'rgba(168,116,72,.62)'; g.lineWidth = (k.index ? 2.3 : 1.05) * u; g.beginPath(); for (const l of k.l) { trace(g, l, S); if (k.index && l.length > 260) labels.push([k.z, l[Math.floor(l.length * (.2 + r() * .5))], l]); } g.stroke(); }
  g.font = `${17 * u}px "National Park"`; g.textAlign = 'center'; g.textBaseline = 'middle'; for (const [z, p, l] of labels) { const i = l.indexOf(p), a = l[Math.max(0, i - 5)], b = l[Math.min(l.length - 1, i + 5)]; let an = Math.atan2(b[1] - a[1], b[0] - a[0]); if (an > Math.PI / 2) an -= Math.PI; if (an < -Math.PI / 2) an += Math.PI; g.save(); g.translate(S(p[0]), S(p[1])); g.rotate(an); g.fillStyle = '#dcdfc3'; g.fillRect(-19 * u, -9 * u, 38 * u, 18 * u); g.fillStyle = '#8a5730'; g.fillText(z, 0, 1 * u); g.restore(); }
  g.strokeStyle = '#4c86a8'; for (const b of data.brooks) { for (let i = 1; i < b.length; i++) { g.lineWidth = Math.min(4.2, 1.2 + Math.sqrt(b[i].a) * .022) * u; g.beginPath(); trace(g, [b[i - 1], b[i]], S); g.stroke(); } }
  // the dirt road: two thin lines with paper between them
  for (const [col, wd] of [['#3b342c', 7.4], ['#f4eee0', 4.6]]) { g.strokeStyle = col; g.lineWidth = wd * u; for (const l of data.roads) { g.beginPath(); trace(g, l, S); g.stroke(); } }
  g.strokeStyle = '#3b342c'; g.lineWidth = 1 * u; g.setLineDash([9 * u, 8 * u]); for (const l of data.roads) { g.beginPath(); trace(g, l, S); g.stroke(); } g.setLineDash([]);
  g.restore(); g.strokeStyle = '#2c2822'; g.lineWidth = 1.6 * u; g.strokeRect(m, m, w, w);
  // kilometre grid ticks and numbers
  g.fillStyle = '#2c2822'; g.font = `${17 * u}px "National Park"`; for (let v = -1000; v <= 1000; v += 250) { const p = S(v), L = v % 1000 ? 9 * u : 16 * u; g.lineWidth = 1.2 * u; g.beginPath(); for (const [a, b, d, e] of [[p, m, p, m - L], [p, m + w, p, m + w + L], [m, p, m - L, p], [m + w, p, m + w + L, p]]) { g.moveTo(a, b); g.lineTo(d, e); } g.stroke(); }
  g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.font = `500 ${30 * u}px "National Park"`; g.fillText('Lookout hill, New Hampshire', m, m - 32 * u); g.font = `${18 * u}px "National Park"`; g.textAlign = 'right'; g.fillText('Contour interval 5 metres. Woods green, fields white.', m + w, m - 32 * u);
  const sy = m + w + 50 * u, bar = 250 / (2 * HALF) * w; g.textAlign = 'center'; for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#efe9d9' : '#2c2822'; g.fillRect(m + i * bar, sy, bar, 7 * u); g.strokeRect(m + i * bar, sy, bar, 7 * u); } g.fillStyle = '#2c2822'; for (let i = 0; i <= 4; i++) g.fillText(i * 250 + (i === 4 ? ' m' : ''), m + i * bar, sy + 27 * u);
  g.textAlign = 'right'; g.fillText('Field checked 2019', m + w, sy + 14 * u);
  rose(g, S(812), S(-812), 82 * u, u); return c;
}
function rose(g, x, y, R, u) {                                        // compass rose with magnetic north 14 degrees west
  g.save(); g.translate(x, y); g.fillStyle = 'rgba(239,233,217,.82)'; g.beginPath(); g.arc(0, 0, R * 1.3, 0, 7); g.fill(); g.strokeStyle = g.fillStyle = '#2c2822'; g.lineWidth = 1.2 * u; g.beginPath(); g.arc(0, 0, R, 0, 7); g.moveTo(R * .8, 0); g.arc(0, 0, R * .8, 0, 7); g.stroke(); g.beginPath(); for (let a = 0; a < 360; a += 10) { const s = Math.sin(a * Math.PI / 180), c = Math.cos(a * Math.PI / 180), k = a % 30 ? .9 : .84; g.moveTo(s * R, c * R); g.lineTo(s * R * k, c * R * k); } g.stroke();
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, L = i % 2 ? R * .46 : R * .76, q = R * .1; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.sin(a) * L, -Math.cos(a) * L); g.lineTo(Math.sin(a + s * .55) * q * 1.4, -Math.cos(a + s * .55) * q * 1.4); g.closePath(); s > 0 ? g.fill() : g.stroke(); } }
  g.font = `500 ${22 * u}px "National Park"`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('N', 0, -R * 1.15); g.rotate(-14 * Math.PI / 180); g.strokeStyle = '#a5452c'; g.beginPath(); g.moveTo(0, R * .7); g.lineTo(0, -R * .98); g.lineTo(5 * u, -R * .86); g.stroke(); g.restore();
}
// Somebody has been over the sheet with a marker.
const wob = (g, x, y, rx, ry, r, a0 = 0) => { g.beginPath(); for (let i = 0; i <= 44; i++) { const a = a0 + i / 41 * Math.PI * 2, k = 1 + Math.sin(a * 2 + 1) * .035 + i / 44 * .06 + (r() - .5) * .008; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k); } g.stroke(); };
function mark(c, plan) {
  const size = c.width, g = c.getContext('2d'), u = size / 2048, P = (x, z) => paperPos(size, x, z), r = rng(3), red = '#a8321c', ink = '#26303f', hand = (t, x, z, s = 46, col = red, a = -.03) => { const p = P(x, z); g.save(); g.translate(...p); g.rotate(a); g.font = `${s * u}px "Covered By Your Grace"`; g.fillStyle = col; g.textAlign = 'left'; g.fillText(t, 0, 0); g.restore(); };
  if (plan) { g.fillStyle = '#26221d'; for (const b of plan.buildings) { const p = P(b.x, b.z); g.save(); g.translate(...p); g.rotate(-b.yaw); const k = (size * (1 - 2 * MARGIN)) / (2 * HALF) * 1.25; g.fillRect(-b.w * k / 2, -b.l * k / 2, b.w * k, b.l * k); g.restore(); } }
  g.lineCap = 'round'; g.strokeStyle = red; g.globalAlpha = .88; g.lineWidth = 5 * u; const f = P(data.site.x, data.site.z); wob(g, f[0], f[1], 72 * u, 58 * u, r, 2); hand('WARDEN', data.site.x - 60, data.site.z + 112, 58); hand('relay on the mast', data.site.x - 60, data.site.z + 156, 40);
  const e = P(data.start.x, data.start.z); g.strokeStyle = ink; g.beginPath(); g.moveTo(e[0] - 15 * u, e[1] - 14 * u); g.lineTo(e[0] + 15 * u, e[1] + 15 * u); g.moveTo(e[0] + 15 * u, e[1] - 16 * u); g.lineTo(e[0] - 14 * u, e[1] + 14 * u); g.stroke(); hand('van', data.start.x + 24, data.start.z - 14, 54, ink);
  const w = data.roads[1]; if (w?.length > 8) { const i = Math.floor(w.length * .55), a = w[i], b = w[Math.max(0, i - Math.ceil(w.length * .1))], p = P(a.x, a.z), q = P(b.x, b.z), an = Math.atan2(q[1] - p[1], q[0] - p[0]), o = 24 * u, nx = -Math.sin(an) * o, ny = Math.cos(an) * o; g.strokeStyle = red; g.lineWidth = 4.4 * u; g.beginPath(); g.moveTo(p[0] - nx, p[1] - ny); g.lineTo(q[0] - nx, q[1] - ny); g.lineTo(q[0] - nx - Math.cos(an - .5) * 22 * u, q[1] - ny - Math.sin(an - .5) * 22 * u); g.moveTo(q[0] - nx, q[1] - ny); g.lineTo(q[0] - nx - Math.cos(an + .5) * 22 * u, q[1] - ny - Math.sin(an + .5) * 22 * u); g.stroke(); hand('trucks come in here', a.x - 150, a.z + 74, 42); }
  g.globalAlpha = 1;
}
function wear(c) {                                                    // folds, soft corners, grain, one coffee ring
  const size = c.width, g = c.getContext('2d'), r = rng(11), im = g.getImageData(0, 0, size, size), d = im.data, F = [1 / 3, 2 / 3].map(v => v * size), H = [.5 * size];
  const n = new Float32Array(66 * 66).map(() => r()), sm = (x, y) => { const i = x | 0, j = y | 0, a = x - i, b = y - j; return lerp(lerp(n[j * 66 + i], n[j * 66 + i + 1], a), lerp(n[j * 66 + 66 + i], n[j * 66 + 67 + i], a), b); };
  for (let y = 0, q = 0; y < size; y++) for (let x = 0; x < size; x++, q += 4) { const u = x / size, v = y / size, big = sm(u * 5, v * 5), fine = sm(u * 64, v * 64); let k = .955 + big * .05 + (fine - .5) * .035 + (r() - .5) * .035, fade = 0; for (const f of F) { const e = Math.abs(x - f - Math.sin(v * 9) * 1.2) / size * 2048; k -= Math.exp(-e * e / 90) * .05 * (x < f ? 1 : -.7); if (e < 3.2) fade = Math.max(fade, (1 - e / 3.2) * sm(v * 60, u * 3 + 1) * 1.1); } for (const f of H) { const e = Math.abs(y - f - Math.sin(u * 7) * 1.2) / size * 2048; k -= Math.exp(-e * e / 90) * .05 * (y < f ? 1 : -.7); if (e < 3.2) fade = Math.max(fade, (1 - e / 3.2) * sm(u * 60, 3) * 1.1); }
    const edge = Math.min(u, v, 1 - u, 1 - v), brown = Math.exp(-edge * 40) * .13 * (0.5 + big); fade = Math.min(1, fade); const w = [246, 241, 229]; for (let i = 0; i < 3; i++) d[q + i] = (lerp(d[q + i], w[i], fade * .8)) * (k - brown * [.4, .8, 1.3][i]); }
  g.putImageData(im, 0, 0); g.globalCompositeOperation = 'multiply'; g.strokeStyle = 'rgba(150,108,62,.30)'; for (let i = 0; i < 5; i++) { g.lineWidth = size * (.001 + r() * .0022); g.beginPath(); g.ellipse(size * .165 + r() * 3, size * .80 + r() * 3, size * .047, size * .0465, 0, r() * 6, r() * 2 + 5.6); g.stroke(); } g.globalCompositeOperation = 'source-over';
}
const fonts = () => Promise.all(['16px "National Park"', '500 16px "National Park"', '16px "Covered By Your Grace"'].map(f => document.fonts.load(f).catch(() => 0)));
// The finished sheet as a canvas (2048 px by default). Shared: do not draw on it.
export const paperMap = (ctx, size) => paperP ||= makePaper(ctx, size);
async function makePaper(ctx, size = globalThis.NODRAW ? 64 : 2048) { await Promise.all([loadTopo(ctx), fonts()]); const plan = await data.farm, c = print(size); mark(c, plan); wear(c); return paper = c; }

// drawMap(canvas, {player?: {x, z, yaw}, path?: [{x,z}], fixes?: [{x,z,r}], rings?: [{x,z,r,text,done}], marks?: [{x,z,text,kind:'way|man|note'}], notes?: [{x,z,n}], centre?: {x,z}, zoom?: 1..6})
// Draws the paper sheet to fill any square canvas. player: a pencil ring where you reckon you are. Returns false until the sheet is ready.
export function drawMap(canvas, o = {}) {
  if (!paper) { if (!o.quietly) paperMap(o.ctx).then(() => o.onReady?.()); return false; }
  const g = canvas.getContext('2d'), W = canvas.width, H = canvas.height, z = o.zoom || 1, S = paper.width, k = Math.max(W, H) * z / S; let ox = 0, oy = 0; if (o.centre) { const p = paperPos(S, o.centre.x, o.centre.z); ox = Math.max(0, Math.min(S - W / k, p[0] - W / k / 2)); oy = Math.max(0, Math.min(S - H / k, p[1] - H / k / 2)); } else { ox = (S - W / k) / 2; oy = (S - H / k) / 2; }
  g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(paper, ox, oy, W / k, H / k, 0, 0, W, H); const P = (x, zz) => { const p = paperPos(S, x, zz); return [(p[0] - ox) * k, (p[1] - oy) * k]; }, u = Math.max(W, H) / 900; g.lineCap = g.lineJoin = 'round';
  if (o.fixes) for (const f of o.fixes) { const p = P(f.x, f.z), R = Math.max(5 * u, f.r / (2 * HALF) * S * (1 - 2 * MARGIN) * k); g.strokeStyle = 'rgba(190,74,28,.75)'; g.fillStyle = 'rgba(214,96,40,.13)'; g.lineWidth = 1.5 * u; g.beginPath(); g.arc(p[0], p[1], R, 0, 7); g.fill(); g.stroke(); }
  if (o.path?.length > 1) { g.strokeStyle = 'rgba(28,36,52,.86)'; g.lineWidth = 2.6 * u; g.setLineDash([]); g.beginPath(); o.path.forEach((p, i) => { const q = P(p.x, p.z); g[i ? 'lineTo' : 'moveTo'](q[0], q[1]); }); g.stroke(); }
  // pencil: rumours (a loose ring and a few words), your own crosses, numbers along the walk
  const pen = 'rgba(38,42,52,.92)', hand = (t, x, y, px, col = pen, al = 'left') => { g.font = `${px}px "Covered By Your Grace"`; g.textAlign = al; g.textBaseline = 'alphabetic'; g.lineWidth = px * .16; g.strokeStyle = 'rgba(239,233,217,.75)'; g.strokeText(t, x, y); g.fillStyle = col; g.fillText(t, x, y); }, per = S * (1 - 2 * MARGIN) / (2 * HALF) * k;
  // words keep off each other and off what is printed: right of the thing, else left, below, above
  const full = [], hit = (b, c) => Math.max(0, Math.min(b[2], c[2]) - Math.max(b[0], c[0])) * Math.max(0, Math.min(b[3], c[3]) - Math.max(b[1], c[1])), take = (x0, z0, x1, z1) => { const p = P(x0, z0), q = P(x1, z1); full.push([p[0], p[1], q[0], q[1]]); }, w = data?.roads[1]?.[Math.floor((data.roads[1].length || 0) * .55)];
  if (data) { take(data.site.x - 80, data.site.z - 60, data.site.x + 240, data.site.z + 165); take(data.start.x - 20, data.start.z - 50, data.start.x + 110, data.start.z + 20); if (w) take(w.x - 150, w.z - 45, w.x + 200, w.z + 84); } for (const c of [...o.rings || [], ...(o.marks || []).map(m => ({ x: m.x, z: m.z, r: 14 }))]) { const p = P(c.x, c.z), R = Math.max(12 * u, (c.r || 100) * per) * .8; full.push([p[0] - R, p[1] - R, p[0] + R, p[1] + R]); }
  const label = (t, p, R, px, col) => { g.font = `${px}px "Covered By Your Grace"`; const tw = g.measureText(t).width; let best = null, bs = 1e18; for (const [x, y] of [[p[0] + R, p[1] + px * .25], [p[0] - R - tw, p[1] + px * .25], [p[0] - tw / 2, p[1] + R + px * .8], [p[0] - tw / 2, p[1] - R - px * .1]]) { const b = [x, y - px * .75, x + tw, y + px * .2], n = full.reduce((q, c) => q + hit(b, c), 0) + 4 * (Math.max(0, -b[0]) + Math.max(0, b[2] - W) + Math.max(0, -b[1]) + Math.max(0, b[3] - H)) * px + (best ? px : 0); if (n < bs) { bs = n; best = b; } } full.push(best); hand(t, best[0], best[1] + px * .75, px, col); };
  for (const [i, c] of (o.rings || []).entries()) { const p = P(c.x, c.z), R = Math.max(12 * u, (c.r || 100) * per); g.strokeStyle = c.done ? 'rgba(38,42,52,.4)' : pen; g.lineWidth = 1.9 * u; wob(g, p[0], p[1], R, R * .94, rng(31 + i), i); if (c.done) { g.beginPath(); g.moveTo(p[0] - R * .5, p[1] - R * .5); g.lineTo(p[0] + R * .5, p[1] + R * .5); g.stroke(); } if (c.text) label(c.text, p, R + 8 * u, 25 * u, c.done ? 'rgba(38,42,52,.55)' : pen); }
  for (const m of o.marks || []) { const p = P(m.x, m.z), q = 7 * u; g.strokeStyle = m.col || (m.kind === 'way' ? 'rgba(168,50,28,.95)' : pen); g.lineWidth = 2.6 * u; g.beginPath(); if (m.kind === 'man') { g.arc(p[0], p[1], 4 * u, 0, 7); } else { g.moveTo(p[0] - q, p[1] - q); g.lineTo(p[0] + q, p[1] + q); g.moveTo(p[0] + q, p[1] - q * 1.1); g.lineTo(p[0] - q, p[1] + q); } g.stroke(); if (m.text) label(m.text, p, 12 * u, 22 * u, m.kind === 'way' ? 'rgba(168,50,28,.95)' : pen); }
  { const put = []; for (const m of o.notes || []) { const p = P(m.x, m.z); let a = -.7, x = p[0], y = p[1]; for (let i = 0; i < 9; i++) { const R = (17 + (i > 4 ? 15 : 0)) * u; x = p[0] + Math.cos(a) * R; y = p[1] + Math.sin(a) * R; if (!put.some(q => Math.hypot(q[0] - x, q[1] - y) < 21 * u)) break; a += 1.25; } put.push([x, y]); g.fillStyle = pen; g.beginPath(); g.arc(p[0], p[1], 3 * u, 0, 7); g.fill(); g.strokeStyle = pen; g.lineWidth = 1.1 * u; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(x, y); g.stroke(); g.fillStyle = '#efe9d9'; g.beginPath(); g.arc(x, y, 10.5 * u, 0, 7); g.fill(); g.lineWidth = 1.4 * u; g.stroke(); g.font = `700 ${13.5 * u}px "National Park"`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#26221d'; g.fillText(m.n, x, y + .8 * u); } }
  if (o.player) { const p = P(o.player.x, o.player.z), r = rng(5); g.strokeStyle = 'rgba(30,34,44,.9)'; g.lineWidth = 2 * u; wob(g, p[0], p[1], 15 * u, 14 * u, r, 1); if (o.player.yaw !== undefined) { const a = o.player.yaw, x = -Math.sin(a), y = -Math.cos(a); g.beginPath(); g.moveTo(p[0] + x * 19 * u, p[1] + y * 19 * u); g.lineTo(p[0] + x * 33 * u, p[1] + y * 33 * u); g.stroke(); } }
  return true;
}

// The same hill for the visor: thin pale lines on clear, 1 px = 2 m by default.
export const visorMap = (ctx, size) => darkP ||= makeVisor(ctx, size);
async function makeVisor(ctx, size = 1024) {
  await loadTopo(ctx); const plan = await data.farm, c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'), S = v => (v + HALF) / (2 * HALF) * size;
  const t = document.createElement('canvas'); t.width = t.height = N; const tg = t.getContext('2d'), im = tg.createImageData(N, N); for (let i = 0; i < N * N; i++) { const o = Math.min(1, Math.max(0, (data.open[i] - .35) * 4)); im.data[i * 4] = lerp(30, 92, o); im.data[i * 4 + 1] = lerp(35, 91, o); im.data[i * 4 + 2] = lerp(32, 80, o); im.data[i * 4 + 3] = 215; } tg.putImageData(im, 0, 0); g.drawImage(t, 0, 0, size, size);
  g.lineJoin = 'round'; for (const k of contours()) { if (k.z % 10) continue; g.strokeStyle = k.z % 50 ? 'rgba(214,206,186,.17)' : 'rgba(214,206,186,.36)'; g.lineWidth = 1; g.beginPath(); for (const l of k.l) trace(g, l, S); g.stroke(); }
  g.strokeStyle = 'rgba(120,160,178,.55)'; g.lineWidth = 1; for (const b of data.brooks) { g.beginPath(); trace(g, b, S); g.stroke(); } g.strokeStyle = 'rgba(236,226,204,.85)'; g.lineWidth = 2; for (const l of data.roads) { g.beginPath(); trace(g, l, S); g.stroke(); }
  if (plan) { g.fillStyle = '#efe9da'; for (const b of plan.buildings) { g.save(); g.translate(S(b.x), S(b.z)); g.rotate(-b.yaw); const k = size / (2 * HALF); g.fillRect(-b.w * k / 2, -b.l * k / 2, b.w * k, b.l * k); g.restore(); } }
  return dark = c;
}
