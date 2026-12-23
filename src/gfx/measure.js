// The game finds out by itself what this machine can draw, and remembers it.
//   level()                     what was found last time, or null
//   tryOut(gfx, sleep)          at the end of loading: draws the view behind the title some times over and waits for the chip each time -> { ms, level }
//   settle(gfx)                 called now and then in play: when even the coarsest picture is too slow, one level down is remembered for the next start
//   advise(ms, level)           milliseconds a frame at a level -> the level this machine should have
const KEY = 'livefree-machine', COST = [.42, 1, 1.75, 3.3];                           // what a frame costs at the four levels, medium = 1 (counted: pixels, shadow maps, haze)
// CONSOLE: the start is made at level 3 only on an Xbox where the app runs as a game (the app says so in window.livefreeHost; ?console says the same, for tests). That word comes from the app's MEMORY; how much of the graphics unit
// a page inside an app gets, nobody has shown. So the trial at the end of loading always runs there (untried), at the levels themselves, from 3 downward. An Xbox without a game's memory: never more than "High" by itself; by hand "Full" from 3 GB on, else "High".
const Q = new URLSearchParams(globalThis.location?.search || ''), xbox = /xbox/i.test(globalThis.navigator?.userAgent || ''); export const big = globalThis.livefreeHost?.type === 'game' || Q.has('console');
let most = !xbox || big ? 3 : globalThis.livefreeHost?.memory >= 3000 ? 2 : 1; export const fit = v => Math.min(v, most);
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; } };
const write = o => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* private window */ } return o; };
const chip = gl => { const e = gl.getExtension('WEBGL_debug_renderer_info'); return String(e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)); };
const V = big ? 2 : 1;                                                                 // LOADING: what an Xbox found out for itself before (v 1: a trial of all levels, which chose far too high) no longer counts there
let now = null;                                                                        // what is known in this session

export const known = () => now || (now = read());
const good = k => !!k && k.v === V && k.level >= 0 && k.level <= (big ? 3 : 2) && !!k.big === big;
export const untried = () => !big && !good(known());                                           // nothing found out yet for this kind of machine: main.js then runs tryOut at the end of loading
export function level() { const k = known(); return good(k) ? fit(k.level) : /* LOADING: an Xbox starts with Full, without a trial: the trial made the first start long and took Console, which stuttered on a real Series X. settle() goes down from there; Console only by hand */ big ? fit(2) : null; }
// CONSOLE: level 3 may need more memory than there is, and then the page dies while loading. Twice in a row without getting to the title, or once when the app says it was the memory: one level less, and that is remembered like a measurement
// ("Measure this machine" or the choice "Console" in the options tries again). Whoever leaves while it loads, or puts the console to sleep, has not seen it die: that does not count. When the graphics process dies the page still lives for a moment: `lost`.
const N3 = 'livefree-3', forget3 = () => { try { localStorage.removeItem(N3); } catch { /* private window */ } }; let lost = false, there = false;
export const begin = () => { try { const n = +localStorage.getItem(N3) || 0; if (n > 1 || /OutOfMemory/.test(globalThis.livefreeHost?.stopped || '')) { most = 2; forget3(); keep({ level: 2, why: 'level 3 did not get through loading' }); return 2; } localStorage.setItem(N3, n + 1); } catch { /* private window */ }
  const E = globalThis.addEventListener; if (E) { E('webglcontextlost', () => { lost = true; }, true); E('pagehide', () => { if (!lost && !there) forget3(); }); E('livefree:sleep', e => { if (e.detail) setTimeout(() => { if (!lost) forget3(); }, 2500); }); } return 3; };
export const arrived = () => { there = true; forget3(); };
// Seconds from the start of the page to the title: the very first time, when every shader is new, and this time. For the measuring page.
export const took = (s, steps) => { try { const k = 'livefree-loads', o = JSON.parse(localStorage.getItem(k)) || {}; if (s) { o.first ??= Math.round(s); o.now = Math.round(s); /* LOADING: seconds of each step, the first time and now */ if (steps) { o.firstSteps ??= steps; o.steps = steps; } localStorage.setItem(k, JSON.stringify(o)); } return o; } catch { return {}; } };

// The hill is light, the deep woods cost about half as much again, and the pace keeper can take the inner resolution down to 3/4 of its side.
export function advise(ms, at = 1) { const medium = ms / COST[at]; return medium <= 7.5 ? 2 : medium <= 15 ? 1 : 0; }

const px = new Uint8Array(4);
export const finish = gl => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);  // waits until the chip is done; works in every browser, unlike a timer
/* CONSOLE: what a picture costs where the browser does not tell the time of the chip (any Xbox): six pictures in a row, then wait until the chip is done; once as they are, once drawn tiny (an eighth of the side, also what is put together).
   -> { whole, bare } in ms a picture. whole is the slowest of our code, the browser's own work and the chip. whole well over bare: the chip is the limit, and whole is its time. Both alike: the processor is (or triangles). */
export async function chipTime(gfx, sleep = () => new Promise(r => setTimeout(r, 0)), turns = 5) {
  const gl = gfx.renderer.getContext(), was = gfx.stats().scale, froze = gfx.pace.frozen, out = {}; gfx.pace.freeze(true);
  try { for (const k of ['whole', 'bare']) { if (k === 'bare') gfx.tiny(true); gfx.setScale(was); const t = []; for (let i = 0; i <= turns; i++) { gfx.render(1 / 60); finish(gl); const a = performance.now(); for (let n = 0; n < 6; n++) gfx.render(1 / 60); finish(gl); if (i) t.push((performance.now() - a) / 6); await sleep(); } out[k] = t.sort((a, b) => a - b)[turns >> 1]; } }
  finally { gfx.tiny(false); gfx.setScale(was); gfx.pace.freeze(!!froze); gfx.pace.hold(60); } return out;
}
/* CONSOLE: the trial there. Every level is drawn itself, from the best one down; nothing is reckoned from one to the other. The first that takes at most GOOD ms on the hill is taken (the deep wood costs about half as much again, and the pace keeper can take
   a third off). A level that brings less than an eighth of the time is not worth going down for: then something else than the picture is slow, and the better picture costs nothing. set(l): switches the whole game to a level (main.js). */
const GOOD = [99, 15, 13, 13.5]; async function ladder(gfx, sleep, set) {
  const seen = []; let best = null; if (set && gfx.quality !== fit(3)) await set(fit(3)); await chipTime(gfx, sleep, 3);      /* not counted: what is drawn first is always slower, because the browser has not translated all of our code yet, and that would speak against the best level */
  for (let l = gfx.quality; l >= 0; l--) { if (l !== gfx.quality) await set(l); gfx.setScale(gfx.top()); const c = { level: l, ms: 0, bare: 0 }, { whole, bare } = await chipTime(gfx, sleep, 3); c.ms = +whole.toFixed(1); c.bare = +bare.toFixed(1); seen.push(c); if (best && c.ms > best.ms * .88) break; best = c; if (!set || c.ms <= GOOD[l]) break; }
  if (!set && best.ms > GOOD[best.level]) best = { ...best, level: Math.max(0, best.level - 1) }; if (set && gfx.quality !== best.level) await set(best.level);
  return now = write({ v: V, big, ...best, at: best.level, seen: seen.map(c => [c.level, c.ms, c.bare]), chip: chip(gfx.renderer.getContext()), size: gfx.stats().width + ' x ' + gfx.stats().height });
}
export async function tryOut(gfx, sleep = () => new Promise(r => setTimeout(r, 0)), most = 900, set = null) {
  if (big) return ladder(gfx, sleep, set);
  const gl = gfx.renderer.getContext(), t = [], from = performance.now(), was = gfx.stats().scale; gfx.pace.freeze(true); if (gfx.top) gfx.setScale(gfx.top());
  try { // the first frames wake the chip up and do not count
    for (let i = 0; i < 40 && (t.length < 8 || performance.now() - from < most * .6) && performance.now() - from < most * 3; i++) { const a = performance.now(); gfx.render(1 / 60); finish(gl); if (i > 3) t.push(performance.now() - a); if (i % 3 === 2) await sleep(); }
  } finally { gfx.setScale(was); gfx.pace.freeze(false); gfx.pace.hold(60); }
  const s = t.sort((a, b) => a - b), ms = s[s.length * .4 | 0] || 0; return now = write({ v: 1, level: Math.min(advise(ms, gfx.quality), xbox ? 1 : 2), ms: +ms.toFixed(1), at: gfx.quality, chip: chip(gl), size: gfx.stats().width + ' x ' + gfx.stats().height });
}
export const keep = (o) => now = write({ ...known(), ...(big ? { big } : null), ...o, v: V });

// In play: the numbers of the last minute say more than any test.
let bad = 0, before = null, stay = false; export function settle(gfx, auto) {
  const p = gfx.pace; if (!auto || p.frozen) return; const s = p.recent(120); if (!s || s.n < 100) return; const w = 60 / (p.want || 60);      // w: 1 at 60 pictures a second, 2 at a steady 30
  /* CONSOLE: a step down that brought less than a tenth is taken back after ten seconds, once: then it was not the picture that was slow */ if (before && ++before.n > 5) { const b = before; before = null; if (s.avg > b.avg * .9) { stay = true; bad = 0; keep({ level: b.level, why: 'less did not help' }); return true; } }
  /* SPEED: how long our own code takes does not matter, but whether the picture is what comes late (on every machine; it used to be "less than 11 ms", and a slow processor beside a slow chip stayed slow for good).
     With the chip's time: that alone, unless our code takes longer still. Without: a third of the pictures were late because of the chip (pace.js, blame). */
  if (!gfx.quality || stay) return; const heavy = s.scale <= gfx.least() + .001 && (s.gpu ? s.gpu > 15.5 * w && s.gpu > s.cpu * .95 : s.avg > 21 * w && (s.chip === undefined ? s.avg > 1.3 * Math.max(16.7 * w, s.cpu) : s.chip > s.n * .3)); bad = heavy ? bad + 1 : Math.max(0, bad - 1);
  if (bad >= 5) { bad = 0; before = { level: gfx.quality, avg: s.avg, n: 0 }; keep({ level: gfx.quality - 1, why: 'too slow in play' }); return true; }                       // ten seconds in a row
}
