// The one sign that is always there: who is about to notice you, where, how sure, and by what. Told apart by shape first and by colour second.
const TAU = Math.PI * 2, clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const PALETTES = { plain: { pale: '#efe9dc', warn: '#ffe0a0', hot: '#ff6b35', calm: '#ffffff' }, safe: { pale: '#efe9dc', warn: '#ffdc7a', hot: '#ff5fa2', calm: '#9ec5ff' } };
// Glyphs on a field of 20 by 20, middle 0,0. Strokes only, so that they read at any size.
const G = {
  eyes(g) { g.moveTo(-8, 0); g.quadraticCurveTo(0, -8.5, 8, 0); g.quadraticCurveTo(0, 8.5, -8, 0); g.moveTo(2.6, 0); g.arc(0, 0, 2.6, 0, TAU); },
  sound(g) { g.moveTo(-4.5, -1.5); g.bezierCurveTo(-4.5, -8.5, 5.5, -8.5, 5.5, -1.5); g.bezierCurveTo(5.5, 2.5, 1.5, 3, 1.5, 6); g.bezierCurveTo(1.5, 9, -3, 9, -3.6, 5.6); g.moveTo(-1.6, -1.2); g.bezierCurveTo(-1.6, -5, 2.8, -5, 2.8, -1.4); g.bezierCurveTo(2.8, .8, .2, .6, .4, 2.6); },
  heat(g) { g.moveTo(0, -8.5); g.bezierCurveTo(1, -4, 6, -2, 5.6, 3); g.bezierCurveTo(5.2, 9.5, -5.2, 9.5, -5.6, 3); g.bezierCurveTo(-5.7, .6, -4, -1, -3.2, -3); g.bezierCurveTo(-2, -1.5, -1, -1.5, -.6, -2.6); g.bezierCurveTo(0, -4.4, -.6, -6.6, 0, -8.5); },
  radio(g) { g.moveTo(0, -3); g.lineTo(-4.4, 8.5); g.moveTo(0, -3); g.lineTo(4.4, 8.5); g.moveTo(-2.8, 4.2); g.lineTo(2.8, 4.2); for (const s of [-1, 1]) { g.moveTo(s * 3.2, -6.4); g.quadraticCurveTo(s * 5, -3.6, s * 3.2, -.8); g.moveTo(s * 6.2, -8.6); g.quadraticCurveTo(s * 9.2, -3.6, s * 6.2, 1.4); } g.moveTo(1.2, -3.6); g.arc(0, -3.6, 1.2, 0, TAU); },
  scent(g) { g.moveTo(1, -8.5); g.bezierCurveTo(1.6, -3, 6.6, 1, 5.4, 4.6); g.bezierCurveTo(4.4, 7.4, 1.6, 6, .4, 7); g.bezierCurveTo(-1.4, 8.4, -4.6, 7, -4, 4); g.moveTo(-3.8, -7.4); g.quadraticCurveTo(-6.4, -4.6, -4, -2.4); g.quadraticCurveTo(-1.8, 0, -4.4, 1.6); },
  bird(g) { g.moveTo(-8.5, -1); g.lineTo(-5, -2.6); g.bezierCurveTo(-4.4, -6.6, .4, -6.8, 1.6, -3.4); g.bezierCurveTo(4, -.6, 6, .4, 9, 1.6); g.bezierCurveTo(5, 6, -2, 6.4, -4.6, 1.6); g.quadraticCurveTo(-5.4, 0, -5, -2.6); g.moveTo(-.4, 5); g.lineTo(-.4, 8.6); g.moveTo(2.2, 4.8); g.lineTo(2.2, 8.4); g.moveTo(-1.9, -3.4); g.arc(-2.2, -3.4, .4, 0, TAU); },
  camera(g) { g.rect(-7.5, -5, 15, 11); g.moveTo(-3, -5); g.lineTo(-2, -7.6); g.lineTo(2, -7.6); g.lineTo(3, -5); g.moveTo(3.4, .6); g.arc(0, .6, 3.4, 0, TAU); },
  body(g) { g.moveTo(-8, 5); g.lineTo(6, 5); g.moveTo(-8, 5); g.quadraticCurveTo(-6, .6, -1, 1.4); g.lineTo(4, 2.4); g.moveTo(8.6, 2.6); g.arc(6.2, 2.6, 2.4, 0, TAU); },
  silent(g) { g.rect(-3.6, -4.5, 7.2, 12.5); g.moveTo(1.8, -4.5); g.lineTo(1.8, -9); g.moveTo(-1.6, -1.6); g.lineTo(1.6, 1.6); g.moveTo(1.6, -1.6); g.lineTo(-1.6, 1.6); },
  van(g) { g.moveTo(-8.5, 4.5); g.lineTo(-8.5, -4.5); g.lineTo(3, -4.5); g.lineTo(6, -.6); g.lineTo(8.5, .4); g.lineTo(8.5, 4.5); g.closePath(); for (const x of [-4.6, 4.6]) { g.moveTo(x + 1.9, 4.8); g.arc(x, 4.8, 1.9, 0, TAU); } g.moveTo(2, -4.5); g.lineTo(2, -.6); g.lineTo(6, -.6); },
};
export const CAUSES = Object.keys(G), WORD = { eyes: 'Seen', sound: 'Heard', heat: 'Warm', radio: 'Radio', scent: 'Tracked', bird: 'Bird', camera: 'Camera', body: 'Body found', silent: 'Missed', van: 'Van found' };
const ALIAS = { eye: 'eyes', light: 'eyes', ear: 'sound', foot: 'sound', shot: 'sound', flame: 'heat', thermal: 'heat', rf: 'radio', bearing: 'radio', mast: 'radio', nose: 'scent', track: 'scent', jay: 'bird', lens: 'camera', dark: 'silent' };
export const causeOf = m => { const c = m?.cause || (m?.thermal ? 'heat' : m?.who && /camera|^cam/i.test(m.who.kind || m.who) ? 'camera' : 'eyes'); return G[c] ? c : ALIAS[c] || 'eyes'; };
export function glyph(g, cause, x, y, s, col, back = 'rgba(10,11,10,.86)') { g.save(); g.translate(x, y); g.scale(s, s); g.lineCap = g.lineJoin = 'round'; g.beginPath(); (G[cause] || G.eyes)(g); g.strokeStyle = back; g.lineWidth = 5.4; g.stroke(); g.strokeStyle = col; g.lineWidth = 1.75; g.stroke(); g.restore(); }
// a: clockwise from straight ahead. v 0..1. state: 0 noticing, 1 glimpsed, 2 calling, 3 hunted, -1 a man who takes you for a hunter
export function arc(g, { x, y, r, a, v, cause, state = 0, pal = PALETTES.plain, k = 1, alpha = 1, bare = false, call = 0 }) {
  const h = .25 * k ** .3, a0 = a - Math.PI / 2, col = state < 0 ? pal.calm : state >= 2 ? pal.hot : state === 1 ? pal.warn : pal.pale, w = (state >= 2 ? 5.2 : state === 1 ? 4.4 : 3) * k, f = clamp(v); g.save(); g.lineCap = 'butt'; g.globalAlpha = alpha * (.45 + f * .55);
  // the dark casing keeps its own strength, with a soft halo round it: a thin amber line is one more twig in an October wood
  const halo = b => { g.shadowColor = b ? 'rgba(8,8,6,.85)' : 'transparent'; g.shadowBlur = b * k * 2; };
  const dark = (o = .8) => { g.strokeStyle = `rgba(10,11,10,${o})`; g.globalAlpha = alpha * (.72 + f * .28); }, pen = () => { g.strokeStyle = col; g.globalAlpha = alpha * (.78 + f * .22); };
  halo(7); dark(.62); g.lineWidth = w + 5 * k; g.beginPath(); g.arc(x, y, r, a0 - h - .018, a0 + h + .018); g.stroke(); halo(0); pen(); g.globalAlpha *= .7; g.lineWidth = Math.max(1, w * .3); g.beginPath(); g.arc(x, y, r, a0 - h, a0 + h); g.stroke(); pen();
  g.lineWidth = w; g.beginPath(); g.arc(x, y, r, a0 - h * f, a0 + h * f); g.stroke();
  // shape says it again: one pair of ticks when he has glimpsed you, a second arc when it is known
  if (state >= 1) { const ticks = (e = 0) => { g.beginPath(); for (const s of [-1, 1]) { const b = a0 + s * h, c = Math.cos(b), n = Math.sin(b); g.moveTo(x + c * (r - (5 + e) * k), y + n * (r - (5 + e) * k)); g.lineTo(x + c * (r + (7 + e) * k), y + n * (r + (7 + e) * k)); } g.stroke(); }; dark(); g.lineWidth = 5 * k; ticks(1.4); pen(); g.lineWidth = 2 * k; ticks(); }
  // he is calling it in: a second ring runs round, full = everybody knows
  if (call > 0) { dark(); g.globalAlpha = alpha; g.lineWidth = 6.6 * k; g.beginPath(); g.arc(x, y, r + 7.4 * k, a0 - h - .01, a0 + h + .01); g.stroke(); g.strokeStyle = col; g.lineWidth = 3.4 * k; g.beginPath(); g.arc(x, y, r + 7.4 * k, a0 - h, a0 - h + 2 * h * clamp(call)); g.stroke(); }
  else if (state >= 2) { const two = () => { g.beginPath(); g.arc(x, y, r + 6.4 * k, a0 - h * .8, a0 - h * .2); g.stroke(); g.beginPath(); g.arc(x, y, r + 6.4 * k, a0 + h * .2, a0 + h * .8); g.stroke(); }; dark(); g.lineWidth = 5 * k; two(); pen(); g.lineWidth = 2.2 * k; two(); }
  if (!bare && cause) { const q = r + 23 * k; glyph(g, cause, x + Math.cos(a0) * q, y + Math.sin(a0) * q, 1.12 * k, col); } g.restore();
}
