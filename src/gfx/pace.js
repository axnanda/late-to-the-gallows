// Keeps the frame rate even: measures the screen's rate and, where the browser allows it, the time the graphics chip really
// needs, and picks one of three fixed inner resolutions. On an Xbox the timer is never asked for: asking crashes the graphics process there (WebView2Feedback 4370). Each has its own set of targets, so a step costs nothing.
// SPEED: spare(gfx, ms): how many of its milliseconds a piece of work may have in this frame. Without the real picture (tests hand over stand-ins): all of them.
export const spare = (gfx, ms) => { const v = gfx?.pace?.spare?.(ms); return typeof v === 'number' ? v : ms; };
export function createPace(gl, { off = false } = {}) {
  const xbox = /xbox/i.test(globalThis.navigator?.userAgent || ''), ext = off || xbox ? null : gl.getExtension?.('EXT_disjoint_timer_query_webgl2'), free = [], wait = [], gaps = [], P = { hz: 60, every: 1, gpu: 0, timer: !!ext, late: 0, step: 0 };
  let open = null, last = 0, tick = 0, high = 0, low = 0, lates = [], calm = 0, patience = 20, rest = .7;                     // rest: seconds without a judgement
  // The screen's rate: the middle one of 60 gaps between calls of requestAnimationFrame.
  function gap(ms) { if (!(ms > 1 && ms < 60)) return; gaps.push(ms); if (gaps.length < 60) return; const s = [...gaps].sort((a, b) => a - b), hz = 1000 / s[24]; gaps.length = 0; const near = [30, 48, 50, 60, 72, 75, 90, 100, 120, 144, 165, 240].reduce((a, b) => Math.abs(b - hz) < Math.abs(a - hz) ? b : a); if (near > P.hz || s[50] < 1080 / P.hz || P.seen === near) P.hz = near; P.seen = near; }
  // Called with every requestAnimationFrame. True: leave this one out (a 120 Hz screen gets an even 60).
  P.skip = (now, want = 60) => { P.t0 = performance.now(); if (last) gap(now - last); last = now; P.every = Math.max(1, Math.round(P.hz / want)); return tick++ % P.every !== 0; };
  P.begin = () => { if (!ext || open || wait.length > 3) return; open = free.pop() || gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, open); };
  P.end = () => { if (open) { gl.endQuery(ext.TIME_ELAPSED_EXT); wait.push(open); open = null; }
    while (wait.length && gl.getQueryParameter(wait[0], gl.QUERY_RESULT_AVAILABLE)) { const q = wait.shift(); if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) { const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; if (ms > .05 && ms < 400) { P.last = ms; P.fresh = true; P.gpu += (ms - P.gpu) * (P.gpu ? .1 : 1); } } free.push(q); } };
  // SPEED: the last minute of play, frame by frame: time from picture to picture, time of our own code, time of the chip.
  const N = 3600, G = new Float32Array(N), C = new Float32Array(N), D = new Float32Array(N); let at = 0, have = 0;
  P.note = (raw, scale) => { G[at] = raw; C[at] = P.cpu = P.t0 ? performance.now() - P.t0 : 0; D[at] = P.gpu > 0 ? P.last : 0; P.scale = scale; at = (at + 1) % N; if (have < N) have++; };
  P.forget = () => { have = at = 0; };
  // SPEED: the guard against long frames. Work that can wait (growing brush, loads of a house, light in the rooms, the next thing of a place) asks here how
  // many of its milliseconds it may have: all of them while there is room, a quarter when this frame has already used its time. P.draw: what drawing takes, measured.
  P.draw = 0; P.drew = t => { P.draw += (performance.now() - t - P.draw) * .1; }; P.guard = false; /* on while the game itself runs a step (main.js), off in tests that step by hand */ P.left = () => P.guard && P.t0 ? 1000 / 60 - (performance.now() - P.t0) - P.draw : Infinity; P.spare = ms => Math.min(ms, Math.max(ms * .25, P.left()));
  P.recent = (n = N) => { n = Math.min(n, have); if (!n) return null; let g = 0, c = 0, d = 0, m = 0, late = 0, worst = 0, cw = 0, dw = 0; const l = []; for (let i = 1; i <= n; i++) { const k = (at - i + N) % N; g += G[k]; c += C[k]; if (D[k] > 0) { d += D[k]; m++; } l.push(G[k]); if (G[k] > 20) late++; worst = Math.max(worst, G[k]); cw = Math.max(cw, C[k]); dw = Math.max(dw, D[k]); } l.sort((a, b) => a - b); return { n, avg: g / n, slow: l[Math.min(n - 1, n * .99 | 0)], worst, late, cpu: c / n, cpuWorst: cw, gpu: m ? d / m : 0, gpuWorst: dw, scale: P.scale }; };
  // One frame has passed: -1 go down a step (-2: two), +1 go up a step, 0 stay. cpu: what our own code took, seconds; a frame that is late because of it does not get better with fewer pixels.
  P.judge = (dt, budget = 1 / 60, cpu = 0) => {
    const late = dt > budget * 1.25 && cpu < budget * .9; lates.push(late ? 1 : 0); if (lates.length > 60) lates.shift(); P.late = lates.reduce((a, b) => a + b, 0); if (rest > 0) { rest -= Math.min(dt, .1); return 0; }
    if (P.gpu > 0) { // the true time: act on it at once
      const b = budget * 1000; if (P.fresh) { P.fresh = false; high = P.last > b * 1.3 ? high + 3 : P.last > b * .86 ? high + 1 : Math.max(0, high - 2); } low = P.gpu < b * .6 && !late ? low + 1 : 0; if (high > 20) return go(P.gpu > b * 1.5 ? -2 : -1, .5);                                                      // far too slow: after 7 frames; a little: after 20
      if (low > 240) return go(1, 4); return 0; }
    if (P.late > 12) { if (calm < 600) patience = Math.min(240, patience * 2); calm = 0; return go(-1, .5); }                          // no timer: 12 late frames in 60
    if (++calm > patience * 60 && P.late < 2) { calm = 0; return go(1, .5); } return 0;                                       // try a step up now and then, less often after each failure
  };
  const go = (n, r) => { rest = r; high = low = 0; lates = []; return n; };
  P.hold = (n = 90) => { rest = Math.max(rest, n / 60); lates = []; high = low = 0; };                                              // after a cut or a load: do not judge
  return P;
}
