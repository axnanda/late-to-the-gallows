// The hour on the hill. One clock for everybody: light, shifts, cold, fires, patrols. Pure logic, runs in node.
//   ctx.clock = createClock(ctx)          24 October, 16:20, four times as fast as you live it
//   .hour 0..24   .day 0 = 24 October   .rate 4   .t hours since that midnight
//   .update(dt) play seconds, once a frame    .advance(s) clock seconds, at once
//   .on(hour, fn) every day when the hour comes (18, 'dusk', 6.5)   .once(hour, fn) the next time   both return a function that ends it
//   .skip(hours | {to, until, max, why}) let it run, about 6 s of real time. false: not now, and .refused says why in a sentence.
//      until(): true ends it. It also ends when you are seen, hurt, cold, or somebody comes near: .woke = 'max|until|seen|near|hurt|cold|no'
//   ctx.events 'clock:skip' {on, hours, why, woke}   'clock:leap' {seconds, hour} for every piece of a skip   'clock:hour' {hour}
// The sun over 43.9 N, 71.6 W in the last week of October, daylight time: elevation in degrees. 0 is the horizon.
const RAD = Math.PI / 180;
export const sunAt = h => Math.asin(Math.sin(43.9 * RAD) * Math.sin(-12.0 * RAD) + Math.cos(43.9 * RAD) * Math.cos(-12.0 * RAD) * Math.cos((h - 12.51) * 15 * RAD)) / RAD;
const cross = (el, up) => { for (let h = up ? 4 : 13; h < (up ? 12 : 23); h += 1 / 120) if (up ? sunAt(h) >= el : sunAt(h) <= el) return h; return up ? 7 : 18; };
export const SUN = { first: cross(-6, true), rise: cross(-.8, true), set: cross(-.8, false), dusk: cross(-6, false) };
const WORD = { dusk: SUN.dusk, dawn: SUN.first, sunset: SUN.set, sunrise: SUN.rise, midnight: 24, noon: 12 }, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const hourOf = h => typeof h === 'string' ? WORD[h] ?? +h : h;
// How much of you the light shows, 0..1, in the open. The moon is past its first quarter and goes down at half past midnight.
const LIT = [[-90, .10], [-12, .12], [-6, .25], [-.8, .55], [6, .8], [13, .9], [90, .95]];
export const daylight = (h, cloud = 0) => { const e = sunAt(h); let v = LIT[0][1]; for (let i = 1; i < LIT.length; i++) if (e <= LIT[i][0]) { const [a, x] = LIT[i - 1], [b, y] = LIT[i]; v = x + (y - x) * clamp((e - a) / (b - a), 0, 1); break; } const moon = e < -8 && (h > 17 || h < .5) ? .05 * (1 - cloud) : 0; return clamp(v * (1 - .22 * cloud * (e > -2 ? 1 : .4)) + moon, .06, 1); };
export const two = n => String(n).padStart(2, '0'), clockText = h => { const m = Math.floor(((h % 24 + 24) % 24) * 60 + 1e-6); return `${m / 60 | 0}:${two(m % 60)}`; };
// The way a person says it: "twenty past four", "about nine", "midnight".
const NUM = ['twelve', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven'], PART = ['', 'five past ', 'ten past ', 'quarter past ', 'twenty past ', 'twenty-five past ', 'half past ', 'twenty-five to ', 'twenty to ', 'quarter to ', 'ten to ', 'five to '];
export const spoken = h => { const m = Math.round(((h % 24 + 24) % 24) * 12), q = m % 12, n = Math.floor(m / 12) + (q > 6 ? 1 : 0); if (!q && n % 24 === 0) return 'midnight'; if (!q && n === 12) return 'noon'; return PART[q] + NUM[n % 12]; };
export const lasting = h => { const m = Math.round(h * 60); return m < 50 ? `${Math.max(1, m)} minute${m > 1 ? 's' : ''}` : m < 80 ? 'an hour' : m < 105 ? 'an hour and a half' : `${NUM[Math.round(h) % 12] || Math.round(h)} hours`; };

export function createClock(ctx = {}, o = {}) {
  const START = o.start ?? 16 + 1 / 3, C = { hour: START, day: 0, rate: o.rate ?? 4, start: START, skipping: null, woke: '', refused: '', get t() { return C.day * 24 + C.hour; } }, bells = new Set(), emit = (n, d) => ctx.events?.emit?.(n, d);
  C.reset = (hour = START, day = 0) => { C.hour = hour; C.day = day; C.skipping = null; C.rate = o.rate ?? 4; for (const b of [...bells]) if (b.once) bells.delete(b); };
  // Clock seconds go by. Every bell between then and now rings, in order.
  C.advance = s => {
    while (s > 0) {
      const from = C.hour, left = s / 3600; let next = null, d = left; for (const b of bells) { const g = (b.h - from + 24) % 24 || 24; if (g <= d + 1e-9 && (!next || g < d)) { d = g; next = [b]; } else if (next && Math.abs(g - d) < 1e-9) next.push(b); }
      const whole = Math.floor(from), step = next ? d : left; C.hour += step; if (Math.floor(C.hour + 1e-9) !== whole) emit('clock:hour', { hour: Math.floor(C.hour + 1e-9) % 24 }); while (C.hour >= 24 - 1e-9) { C.hour = Math.max(0, C.hour - 24); C.day++; }
      if (next) for (const b of next) { if (!bells.has(b)) continue; if (b.once) bells.delete(b); try { b.f(b.h % 24); } catch (e) { console.error('clock', e); } } s -= step * 3600; if (s < 1e-6) break;
    }
  };
  const bell = (h, f, once) => { const b = { h: (hourOf(h) % 24 + 24) % 24, f, once }; bells.add(b); return () => bells.delete(b); };
  C.on = (h, f) => bell(h, f, false); C.once = (h, f) => bell(h, f, true); C.until = h => ((hourOf(h) - C.hour) % 24 + 24) % 24 || 24; C.text = (h = C.hour) => clockText(h); C.spoken = (h = C.hour) => spoken(h);
  C.light = () => daylight(C.hour, ctx.weather?.now?.cloud || 0); C.dark = () => sunAt(C.hour) < -5; C.sun = () => sunAt(C.hour);
  C.update = dt => { if (C.skipping) return run(dt); if (!ctx.matter?.skipping) C.advance(dt * C.rate * (ctx.matter?.haste?.() ?? 1)); };          /* WORLD: dt itself already runs with the world's speed (main.js, matter/facts.js) */

  // ---- letting it run. MATTER has the full version (fires, drying, rules); without it this plain one does.
  const PIECE = 30; C.checks = [];                                      // checks: () => {why, text} | null, asked before and during a skip
  const stop = why => { const s = C.skipping; C.skipping = null; C.woke = why; emit('clock:skip', { on: false, woke: why, why: s?.why || '', hours: s ? s.all - s.left : 0 }); s?.done?.(why); };
  C.wake = why => { if (C.skipping) stop(why); else ctx.matter?.wakeUp?.(why); };
  const not = () => { for (const f of C.checks) { const q = f(); if (q) return q; } return null; };
  C.skip = (h, more = {}) => {
    const q = typeof h === 'object' ? { ...h } : { hours: h, ...more }; if (C.skipping || ctx.matter?.skipping) return false; C.refused = ''; const no = not(); if (no) { C.woke = 'no'; C.refused = no.text; return false; }
    let hours = q.hours ?? (q.to !== undefined ? C.until(q.to) : q.max ?? 8); if (!(hours > 0)) return false; hours = Math.min(hours, 12); const u = typeof q.until === 'function' ? q.until : null, m = ctx.matter;
    if (m?.on && m.skip && !q.plain) { const r = m.skip({ max: { clock: hours * 3600 }, why: q.why, until: u ? { until: () => u() } : undefined, wake: { until: () => { const n = not(); if (n) C.said = n; return !!n; } } }); if (!r) { C.refused ||= 'Not now.'; return false; } C.matter = { q, hours }; return true; }
    C.skipping = { left: hours, all: hours, until: u, why: q.why || '', done: q.done, per: hours * 3600 / PIECE / 340 * 1.0, acc: 0 }; emit('clock:skip', { on: true, hours, why: q.why || '' }); return true;
  };
  function run(dt) { const S = C.skipping; S.acc += Math.max(1, S.per) * dt * 60; for (; S.acc >= 1 && C.skipping === S; S.acc--) { const s = Math.min(PIECE, S.left * 3600); S.left -= s / 3600; C.advance(s); ctx.brain?.skip?.(s); ctx.body?.skip?.(s); emit('clock:leap', { seconds: s, hour: C.hour }); if (S.until?.()) return stop('until'); const n = not(); if (n) { C.said = n; return stop(n.why || 'near'); } if (S.left <= 1e-6) return stop('max'); } }
  // MATTER's own skip speaks with its own words: pass them on under one name.
  ctx.events?.on?.('matter:leap', d => { emit('clock:leap', d); }); ctx.events?.on?.('matter:skip', d => { C.woke = d.woke || ''; const m = C.matter; if (d.on) emit('clock:skip', { on: true, hours: d.seconds / 3600, why: d.why }); else { C.matter = null; emit('clock:skip', { on: false, woke: d.woke, hours: (d.passed || 0) / 3600, why: m?.q.why || '' }); m?.q.done?.(d.woke); } });
  C.save = () => ({ hour: +C.hour.toFixed(5), day: C.day }); C.load = d => { if (d) { C.hour = d.hour; C.day = d.day; C.skipping = null; } };
  return C;
}
