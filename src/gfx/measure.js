// The game finds out by itself what this machine can draw, and remembers it.
//   level()                     what was found last time, or null
//   tryOut(gfx, sleep)          at the end of loading: draws the view behind the title some times over and waits for the chip each time -> { ms, level }
//   settle(gfx)                 called now and then in play: when even the coarsest picture is too slow, one level down is remembered for the next start
//   advise(ms, level)           milliseconds a frame at a level -> the level this machine should have
const KEY = 'livefree-machine', COST = [.42, 1, 1.75];                                // what a frame costs at the three levels, medium = 1 (counted: pixels, shadow maps, haze)
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; } };
const write = o => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* private window */ } return o; };
const chip = gl => { const e = gl.getExtension('WEBGL_debug_renderer_info'); return String(e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)); };
let now = null;                                                                        // what is known in this session

export const known = () => now || (now = read());
export function level() { const k = known(); return k && k.v === 1 && k.level >= 0 && k.level <= 2 ? k.level : null; }

// The hill is light, the deep woods cost about half as much again, and the pace keeper can take the inner resolution down to 3/4 of its side.
export function advise(ms, at = 1) { const medium = ms / COST[at]; return medium <= 7.5 ? 2 : medium <= 15 ? 1 : 0; }

const px = new Uint8Array(4);
export const finish = gl => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);  // waits until the chip is done; works in every browser, unlike a timer
export async function tryOut(gfx, sleep = () => new Promise(r => setTimeout(r, 0)), most = 900) {
  const gl = gfx.renderer.getContext(), t = [], from = performance.now(), was = gfx.stats().scale; gfx.pace.freeze(true); if (gfx.top) gfx.setScale(gfx.top());
  try { // the first frames wake the chip up and do not count
    for (let i = 0; i < 40 && (t.length < 8 || performance.now() - from < most * .6) && performance.now() - from < most * 3; i++) { const a = performance.now(); gfx.render(1 / 60); finish(gl); if (i > 3) t.push(performance.now() - a); if (i % 3 === 2) await sleep(); }
  } finally { gfx.setScale(was); gfx.pace.freeze(false); gfx.pace.hold(60); }
  const s = t.sort((a, b) => a - b), ms = s[s.length * .4 | 0] || 0; return now = write({ v: 1, level: advise(ms, gfx.quality), ms: +ms.toFixed(1), at: gfx.quality, chip: chip(gl), size: gfx.stats().width + ' x ' + gfx.stats().height });
}
export const keep = (o) => now = write({ v: 1, ...known(), ...o });

// In play: the numbers of the last minute say more than any test.
let bad = 0; export function settle(gfx, auto) {
  const p = gfx.pace; if (!auto || !gfx.quality || p.frozen) return; const s = p.recent(120); if (!s || s.n < 100) return;
  const heavy = s.scale <= gfx.least() + .001 && s.cpu < 11 && (s.gpu ? s.gpu > 15.5 : s.avg > 21); bad = heavy ? bad + 1 : Math.max(0, bad - 1);
  if (bad >= 5) { bad = 0; keep({ level: gfx.quality - 1, why: 'too slow in play' }); return true; }                       // ten seconds in a row
}
