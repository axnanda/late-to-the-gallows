// The one sign that is always there: somebody is about to notice you, where he is, how sure he is, and by what: a thin line on a ring round the middle, and one small word.
// Told apart by shape first (short, long, doubled, filling) and by colour second. No pictures: a word is quieter than an icon and needs no learning.
const TAU = Math.PI * 2, clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const PALETTES = { plain: { pale: '#ecebe6', warn: '#ecebe6', hot: '#e2845c', calm: '#c9d2d6' }, safe: { pale: '#ecebe6', warn: '#f0dc9a', hot: '#f08ab4', calm: '#9ec5ff' } };
const WORD = { eyes: 'seen', sound: 'heard', heat: 'warmth', radio: 'radio', scent: 'scent', bird: 'a bird', camera: 'camera', body: 'body found', silent: 'one is missing', van: 'the van' };
export const CAUSES = Object.keys(WORD);
const ALIAS = { eye: 'eyes', light: 'eyes', ear: 'sound', foot: 'sound', shot: 'sound', flame: 'heat', thermal: 'heat', rf: 'radio', bearing: 'radio', mast: 'radio', nose: 'scent', track: 'scent', jay: 'bird', lens: 'camera', dark: 'silent' };
export const causeOf = m => { const c = m?.cause || (m?.thermal ? 'heat' : m?.who && /camera|^cam/i.test(m.who.kind || m.who) ? 'camera' : 'eyes'); return WORD[c] ? c : ALIAS[c] || 'eyes'; };
// a: clockwise from straight ahead. v 0..1. state: 0 noticing, 1 glimpsed, 2 calling, 3 hunted, -1 a man who takes you for a hunter
export function arc(g, { x, y, r, a, v, cause, state = 0, pal = PALETTES.plain, k = 1, alpha = 1, bare = false, call = 0, word = '' }) {
  const h = .19 * k ** .3, a0 = a - Math.PI / 2, col = state < 0 ? pal.calm : state >= 2 ? pal.hot : state === 1 ? pal.warn : pal.pale, w = (state >= 2 ? 2.2 : state === 1 ? 1.7 : 1.2) * k, f = clamp(v); g.save(); g.lineCap = 'butt'; g.shadowColor = 'rgba(0,0,0,.8)'; g.shadowBlur = 5 * k; g.strokeStyle = col;
  const line = (q, from, to, wide, o) => { g.globalAlpha = alpha * o; g.lineWidth = wide; g.beginPath(); g.arc(x, y, q, from, to); g.stroke(); };
  line(r, a0 - h, a0 + h, Math.max(1, w * .45), .34); line(r, a0 - h * f, a0 + h * f, w, .62 + .38 * f); if (state >= 1) line(r, a0 - h * f, a0 + h * f, w, .5);                    // the second stroke only darkens the edge under it
  if (state >= 1) { g.globalAlpha = alpha * .9; g.lineWidth = w; g.beginPath(); for (const s of [-1, 1]) { const b = a0 + s * h, c = Math.cos(b), n = Math.sin(b); g.moveTo(x + c * (r - 4 * k), y + n * (r - 4 * k)); g.lineTo(x + c * (r + 5 * k), y + n * (r + 5 * k)); } g.stroke(); }
  // he is calling it in: a second line fills, full = everybody knows
  if (call > 0) { line(r + 6 * k, a0 - h, a0 + h, 1, .4); line(r + 6 * k, a0 - h, a0 - h + 2 * h * clamp(call), 2.6 * k, 1); } else if (state >= 2) line(r + 5 * k, a0 - h, a0 + h, 1.2 * k, .9);
  const t = word || !bare && WORD[cause]; if (t) { const q = r + 17 * k, c = Math.cos(a0), n = Math.sin(a0); g.globalAlpha = alpha * (.6 + .4 * f); g.font = `400 ${12.5 * k}px "Helvetica Neue", Helvetica, "Segoe UI", Arial, sans-serif`; g.textBaseline = 'middle'; g.textAlign = c > .35 ? 'left' : c < -.35 ? 'right' : 'center'; g.fillStyle = col; g.shadowBlur = 4 * k; for (let i = 0; i < 2; i++) g.fillText(t, x + c * q, y + n * q); }
  g.restore(); void TAU;
}
