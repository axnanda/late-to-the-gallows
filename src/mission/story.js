// What happened, with the hour and the place: for the card at the end and for the map. add(kind, text, at?, more)
import { clockText } from '../clock.js';
export function createStory(ctx) {
  const S = { list: [], why: [] }, last = {}; S.reset = () => { S.list.length = 0; S.why.length = 0; for (const k in last) delete last[k]; };
  // What you heard them say to its end is worth keeping: it stands in the pause card, and on the card at the end.
  ctx.events?.on?.('learned', e => { if (e?.text && !S.list.some(q => q.kind === 'heard' && q.said === e.text)) { const q = S.add('heard', 'You overheard: ' + e.text[0].toLowerCase() + e.text.slice(1), e); if (q) q.said = e.text; } }); S.heard = () => S.list.filter(e => e.kind === 'heard').map(e => e.said);
  S.add = (kind, text, at, o = {}) => { const p = at || ctx.player?.pos || { x: 0, z: 0 }, t = ctx.clock?.t ?? 0; if (o.every && t - (last[kind] ?? -99) < o.every) return null; last[kind] = t; const e = { kind, text, t, hour: ctx.clock?.hour ?? 0, x: Math.round(p.x), z: Math.round(p.z), big: !!o.big }; S.list.push(e); if (S.list.length > 160) S.list.splice(S.list.findIndex(q => !q.big), 1); if (kind === 'why' && S.why.length < 40) S.why.push(e); return e; };
  S.text = e => `${clockText(e.hour)}  ${e.text}`; S.save = () => JSON.parse(JSON.stringify({ list: S.list, why: S.why })); S.load = d => { S.reset(); if (d) { S.list.push(...d.list); S.why.push(...d.why); } };
  // The best dozen lines: the big ones all, the others as far as there is room, in order.
  S.best = (n = 12) => { const big = S.list.filter(e => e.big), small = S.list.filter(e => !e.big && e.kind !== 'why'), k = Math.max(0, n - big.length), step = small.length / Math.max(1, k); const pick = k ? small.filter((e, i) => Math.floor(i / step) !== Math.floor((i - 1) / step) || i === 0).slice(0, k) : []; return [...big.slice(0, n), ...pick].sort((a, b) => a.t - b.t); };
  return S;
}
