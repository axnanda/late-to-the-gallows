// Keeps the frame rate even: measures the screen's rate and, where the browser allows it, the time the graphics chip really
// needs, and picks one of three fixed inner resolutions. On an Xbox the timer is never asked for: asking crashes the graphics process there (WebView2Feedback 4370). Each has its own set of targets, so a step costs nothing.
// SPEED: spare(gfx, ms): how many of its milliseconds a piece of work may have in this frame. Without the real picture (tests hand over stand-ins): all of them.
export const spare = (gfx, ms) => { const v = gfx?.pace?.spare?.(ms); return typeof v === 'number' ? v : ms; };
export function createPace(gl, { off = false } = {}) {
  const xbox = /xbox/i.test(globalThis.navigator?.userAgent || ''), ext = off || xbox ? null : gl.getExtension?.('EXT_disjoint_timer_query_webgl2'), free = [], wait = [], gaps = [], P = { hz: 60, want: 60, /* CONSOLE: pictures a second that are asked for: 60, or a steady 30 */ every: 1, gpu: 0, timer: !!ext, late: 0, slow: 0, step: 0, ms: 0, given: 0 };
  let open = null, last = 0, high = 0, low = 0, lates = [], calm = 0, patience = 20, rest = .7, drawn = 0, raw = 0, look = 0, looked = 60, wait_ = 6e4, next = 0, out = false, idle = 60, idles = 0, up = 1e9;                     // rest: seconds without a judgement
  // The screen's rate: the middle one of 60 gaps between calls of requestAnimationFrame.
  // SPEED: a slow machine gives a slow row of gaps just like a slow screen. Taken for the screen's rate, 30 pictures a second were "in time", and the picture grew while every one was late. So the rate goes down only when our own work cannot
  // explain the gaps; without the chip's time that takes a look: five calls in which nothing is drawn (a tenth of a second, at most once a minute, then more and more seldom). Gaps that stay long then belong to the screen.
  const near = ms => [30, 48, 50, 60, 72, 75, 90, 100, 120, 144, 165, 240].reduce((a, b) => Math.abs(b - 1000 / ms) < Math.abs(a - 1000 / ms) ? b : a);
  function gap(ms, now) {
    if (look) { look--; if (look < 3) looked = Math.min(looked, ms); if (!look) { if (looked > 900 / P.seen) P.hz = P.seen; else { next = now + wait_; wait_ = Math.min(2 * wait_, 9.6e5); } gaps.length = 0; } return; }
    if (!(ms > 1 && ms < 60)) return; gaps.push(ms); if (gaps.length < 60) return; const s = [...gaps].sort((a, b) => a - b), hz = near(s[24]), tick = 1000 / P.hz; gaps.length = 0;
    if (hz >= P.hz || s[50] < 1.08 * tick) P.hz = hz; else if (P.seen === hz) { const work = Math.max(P.usual, P.gpu); if (idles > 5) { if (idle > 900 / hz) P.hz = hz; } /* calls in which nothing was drawn: do they come late as well? */ else if (P.gpu > 0) { if (Math.ceil((work + 1) / tick) * tick * 1.05 < 1000 / hz) P.hz = hz; } else if (now >= next) { look = 5; looked = 60; } } P.seen = hz; idle = 60; idles = 0; }
  // Called with every requestAnimationFrame. True: leave this one out (a 120 Hz screen gets an even 60). want: pictures a second (P.want: 60, or 30 from the options).
  P.skip = (now, want = P.want) => { P.t0 = performance.now(); P.given = 0; P.want = want; if (last) { if (out) { idles++; idle = Math.min(idle, now - last); } gap(now - last, now); } last = now; out = false; if (look) return true; P.every = Math.max(1, Math.round(P.hz / want));
    /* by the clock, not every second call: on a 120 Hz screen a picture of 10 ms made the next call come late, that one was left out, and 60 pictures a second became 40 */ if (drawn > now) drawn = 0; if (drawn && now - drawn < (P.every - .5) * 1000 / P.hz) return out = true; raw = drawn ? now - drawn : 0; drawn = now; return false; };
  P.begin = () => { if (!ext || open || wait.length > 3) return; open = free.pop() || gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, open); };
  P.end = () => { if (open) { gl.endQuery(ext.TIME_ELAPSED_EXT); wait.push(open); open = null; }
    while (wait.length && gl.getQueryParameter(wait[0], gl.QUERY_RESULT_AVAILABLE)) { const q = wait.shift(); if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) { const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; if (ms > .05 && ms < 400) { P.last = ms; P.fresh = true; P.gpu += (ms - P.gpu) * (P.gpu ? .1 : 1); } } free.push(q); } };
  // SPEED: the last minute of play, frame by frame: time from picture to picture, time of our own code, time of the chip.
  const N = 3600, G = new Float32Array(N), C = new Float32Array(N), D = new Float32Array(N), B = new Uint8Array(N); let at = 0, have = 0;
  // SPEED: `was`, the time of our code in the picture BEFORE this one, is what the gap we have just seen was made of. `ms` is the true gap: what the game steps by is cut off at 50 ms.
  P.note = (dt, scale) => { look = 0; G[at] = P.ms = Math.min(1000, raw || dt); raw = 0; P.was = P.cpu ?? 0; C[at] = P.cpu = P.t0 ? performance.now() - P.t0 : 0; D[at] = P.gpu > 0 ? P.last : 0; B[at] = blame(P.ms, P.was, Math.max(1000 / 60, 1000 * P.every / P.hz)) === 2 ? 1 : 0; P.scale = scale;
    // what waiting work was given does not count as this machine's own time as long as it is only that work which makes the picture late: or everything would be given for ever after
    const own = P.cpu - P.given, b = 1000 / P.want; P.usual += (Math.min(40, own < b ? Math.min(P.cpu, b) : Math.min(P.cpu, own + 2)) - P.usual) * .05; at = (at + 1) % N; if (have < N) have++; };
  // Why did this picture come late? 0 it did not. 1: our own code alone would have made it so late (a picture waits for the next beat of the screen: 17 ms of code are a gap of 33). 2: something else did, the chip; then fewer points help.
  const blame = (ms, own, b) => { if (!(ms > b * 1.25)) return 0; const tick = 1000 / P.hz; return ms > Math.max(P.every, Math.ceil((own + 1) / tick - .001)) * tick + b * .25 ? 2 : 1; };
  P.forget = () => { have = at = drawn = 0; };
  // SPEED: the guard against long frames. Work that can wait (growing brush, loads of a house, light in the rooms, the next thing of a place) asks here how
  // many of its milliseconds it may have: all of them while there is room, a quarter when this frame has already used its time. P.draw: what drawing takes, measured.
  // Late means later than this machine usually is (P.usual, our own code with the drawing, at most 36 ms counted): one that never reaches a sixtieth of a second still gets its brush, floor and places.
  P.usual = 0; P.draw = 0; P.drew = t => { P.draw += (performance.now() - t - P.draw) * .1; }; P.guard = false; /* on while the game itself runs a step (main.js), off in tests that step by hand */ P.left = () => P.guard && P.t0 ? (P.usual > 1010 / P.want ? Math.max(1000 / P.want, Math.min(36, P.usual * 1.1)) : 1000 / P.want - .8 /* what the browser still does itself */) - (performance.now() - P.t0) - P.draw : Infinity; P.spare = ms => { const g = Math.min(ms, Math.max(ms * .25, P.left())); P.given += g; return g; };
  P.recent = (n = N) => { n = Math.min(n, have); if (!n) return null; let g = 0, c = 0, d = 0, m = 0, late = 0, chip = 0, worst = 0, cw = 0, dw = 0; const l = []; for (let i = 1; i <= n; i++) { const k = (at - i + N) % N; g += G[k]; c += C[k]; if (D[k] > 0) { d += D[k]; m++; } l.push(G[k]); if (G[k] > 1200 / P.want) late++; chip += B[k]; worst = Math.max(worst, G[k]); cw = Math.max(cw, C[k]); dw = Math.max(dw, D[k]); } l.sort((a, b) => a - b); return { n, avg: g / n, slow: l[Math.min(n - 1, n * .99 | 0)], worst, late, chip /* pictures that were late because of the chip */, cpu: c / n, cpuWorst: cw, gpu: m ? d / m : 0, gpuWorst: dw, scale: P.scale }; };
  // One frame has passed: -1 go down a step (-2: two), +1 go up a step, 0 stay. cpu: what our own code took, seconds; a frame that is late because of it does not get better with fewer pixels.
  // SPEED: the same for every browser. Never up while pictures are late, whoever is to blame.
  P.judge = (dt, budget = 1 / 60, cpu = 0) => {
    const b = budget * 1000; lates.push(blame(dt * 1000, P.was ?? cpu * 1000, b)); if (lates.length > 60) lates.shift(); P.late = P.slow = 0; for (const l of lates) if (l) { P.slow++; if (l === 2) P.late++; } if (rest > 0) { rest -= Math.min(dt, .1); return 0; }
    if (P.gpu > 0) { // the true time: act on it at once
      if (P.fresh) { P.fresh = false; high = P.last > b * 1.3 ? high + 3 : P.last > b * .86 ? high + 1 : Math.max(0, high - 2); } low = P.gpu < b * .6 && P.slow < 6 ? low + 1 : 0; if (high > 20) return go(P.gpu > b * 1.5 ? -2 : -1, .5);                                                      // far too slow: after 7 frames; a little: after 20
      if (low > 240) return go(1, 4); return 0; }
    up++; if (P.late > 12) { if (up < 600) patience = Math.min(240, patience * 2); /* only a try that failed, not the second step of one way down */ up = 1e9; calm = 0; return go(-1, .5); }                          // no timer: 12 late frames in 60
    if (P.slow > 12) calm = 0;
    if (++calm > patience * Math.min(60, P.want) && P.slow < 2) { calm = up = 0; return go(1, .5); } return 0;                                       // try a step up now and then, less often after each failure
  };
  const go = (n, r) => { rest = r; high = low = 0; lates = []; return n; };
  P.hold = (n = 90) => { drawn = 0; rest = Math.max(rest, n / 60); lates = []; high = low = 0; };                                              // after a cut or a load: do not judge
  return P;
}
