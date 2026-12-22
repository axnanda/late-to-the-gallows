// The cracked corner of the glass: one set of lines, drawn into the 3D glass and over the page that lies on it, so both are the same crack.
// Coordinates in millimetres from the top left of the front, 74 x 152. The blow came at the lower right corner.
const R = (s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; })(1031);
// Glass breaks straight: long flat runs with small corners, forks at a sharp angle, short straight pieces that join the rays into a web near the blow.
export const CRACKS = (() => {
  const X = 70.2, Y = 146.4, out = [], rays = [], run = (x, y, a, L, lo = 4, hi = 13) => { const l = [[x, y]]; let d = 0; while (d < L) { const s = Math.min(L - d + .5, lo + R() * (hi - lo)), b = a + (R() - .5) * .3; x += Math.cos(b) * s; y += Math.sin(b) * s; d += s; l.push([x, y]); if (x < 0 || y < 0 || x > 74 || y > 152) break; } return l; };
  for (let i = 0; i < 12; i++) { const a = Math.PI * (.95 + i / 11 * .62) + (R() - .5) * .13, L = [11, 63, 16, 24, 12, 82, 19, 13, 36, 12, 21, 9][i], l = run(X, Y, a, L, L > 30 ? 6 : 2.5, L > 30 ? 17 : 7); out.push({ l, w: L > 30 ? .1 : .08, k: 1 }); rays.push({ a, l }); if (L > 30) for (const at of L > 60 ? [1, 3] : [1]) { const q = l[Math.min(at, l.length - 2)]; if (q) out.push({ l: run(q[0], q[1], a + (R() < .5 ? 1 : -1) * (.34 + R() * .4), 9 + R() * 17, 4, 10), w: .07, k: .7 }); } }
  const along = (e, r) => { let d = 0; for (let j = 1; j < e.l.length; j++) { const p = e.l[j - 1], q = e.l[j], s = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d + s > r) { const t = (r - d) / s; return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; } d += s; } return null; }; out.shards = [];
  for (const r of [2.3, 4.4, 7.6, 12]) for (let i = 0; i < rays.length - 1; i++) { const p = along(rays[i], r * (.9 + R() * .3)), q = along(rays[i + 1], r * (.9 + R() * .3)); if (!p || !q) continue; if (R() < (r < 5 ? .85 : .5)) out.push({ l: [p, q], w: .06, k: .75 }); if (r < 9) out.shards.push({ l: [[X, Y], p, q], k: (R() - .42) * .16 }); }
  return out;
})();
// g: 2D context, k: pixels per millimetre, ox/oy: millimetres cut off at the left and top
export function drawCracks(g, k, ox = 0, oy = 0, light = 1) {
  g.lineCap = 'butt'; g.lineJoin = 'miter'; const path = (l, dx = 0, dy = 0) => { g.beginPath(); l.forEach((p, i) => { const x = (p[0] - ox + dx) * k, y = (p[1] - oy + dy) * k; i ? g.lineTo(x, y) : g.moveTo(x, y); }); };
  // splinters lie a hair out of the plane, so each has its own light
  for (const s of CRACKS.shards) { path(s.l); g.closePath(); g.fillStyle = s.k > 0 ? `rgba(255,255,255,${s.k * light})` : `rgba(10,12,14,${-s.k * light})`; g.fill(); }
  // a crack is a dark gap with one bright edge; both fade towards its end
  for (const c of CRACKS) { const a = c.l[0], b = c.l[c.l.length - 1], fade = (rgb, v) => { const q = g.createLinearGradient((a[0] - ox) * k, (a[1] - oy) * k, (b[0] - ox) * k, (b[1] - oy) * k); q.addColorStop(0, `rgba(${rgb},${v * light})`); q.addColorStop(.7, `rgba(${rgb},${v * .72 * light})`); q.addColorStop(1, `rgba(${rgb},${v * .12 * light})`); return q; }; path(c.l, .05, .06); g.lineWidth = Math.max(.55, c.w * k * 1.3); g.strokeStyle = fade('12,14,16', .46 * c.k); g.stroke(); path(c.l); g.lineWidth = Math.max(.45, c.w * k * .8); g.strokeStyle = fade('240,244,246', .6 * c.k); g.stroke(); }
  // the crushed spot itself
  const x = (70.2 - ox) * k, y = (146.4 - oy) * k, q = g.createRadialGradient(x, y, 0, x, y, 2.6 * k); q.addColorStop(0, `rgba(232,237,240,${.6 * light})`); q.addColorStop(.4, `rgba(212,218,222,${.2 * light})`); q.addColorStop(1, 'rgba(210,216,220,0)'); g.fillStyle = q; g.fillRect(x - 3 * k, y - 3 * k, 6 * k, 6 * k);
}
// Years in a pocket: the smear of a thumb, dust, two scratches. Only just there.
export function drawWear(g, k, w, H) {
  g.save(); for (const [x, y, r, a, v] of [[.62, .7, 11, .5, .032], [.4, .84, 9, -.3, .026], [.75, .36, 10, .8, .02], [.25, .55, 8, 0, .016]]) { g.save(); g.translate(x * w, y * H); g.rotate(a); g.scale(1, 1.5); const q = g.createRadialGradient(0, 0, 0, 0, 0, r * k); q.addColorStop(0, `rgba(190,196,200,${v})`); q.addColorStop(.7, `rgba(190,196,200,${v * .8})`); q.addColorStop(1, 'rgba(190,196,200,0)'); g.fillStyle = q; g.fillRect(-r * k, -r * k, 2 * r * k, 2 * r * k); g.restore(); }
  for (let i = 0; i < 46; i++) { const x = R() * w, y = R() * H, s = (.05 + R() * .09) * k; g.fillStyle = `rgba(${R() < .5 ? '225,222,214' : '40,38,34'},${.1 + R() * .16})`; g.fillRect(x, y, s, s); } g.lineWidth = Math.max(.4, .05 * k); g.strokeStyle = 'rgba(215,220,224,.14)'; for (const [a, b, c, d] of [[.12, .2, .31, .285], [.66, .1, .7, .19]]) { g.beginPath(); g.moveTo(a * w, b * H); g.lineTo(c * w, d * H); g.stroke(); } g.restore();
}
