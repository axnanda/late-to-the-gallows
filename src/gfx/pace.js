// Keeps the frame rate even: measures the screen's rate and, where the browser allows it, the time the graphics chip really
// needs, and picks one of three fixed inner resolutions. Each has its own set of targets, so a step costs nothing.
export function createPace(gl, { off = false } = {}) {
  const ext = off ? null : gl.getExtension?.('EXT_disjoint_timer_query_webgl2'), free = [], wait = [], gaps = [], P = { hz: 60, every: 1, gpu: 0, timer: !!ext, late: 0, step: 0 };
  let open = null, last = 0, tick = 0, high = 0, low = 0, lates = [], calm = 0, patience = 20, rest = 90;
  // The screen's rate: the middle one of 60 gaps between calls of requestAnimationFrame.
  function gap(ms) { if (!(ms > 1 && ms < 60)) return; gaps.push(ms); if (gaps.length < 60) return; const s = [...gaps].sort((a, b) => a - b), hz = 1000 / s[24]; gaps.length = 0; const near = [30, 48, 50, 60, 72, 75, 90, 100, 120, 144, 165, 240].reduce((a, b) => Math.abs(b - hz) < Math.abs(a - hz) ? b : a); if (near > P.hz || s[50] < 1080 / P.hz || P.seen === near) P.hz = near; P.seen = near; }
  // Called with every requestAnimationFrame. True: leave this one out (a 120 Hz screen gets an even 60).
  P.skip = (now, want = 60) => { if (last) gap(now - last); last = now; P.every = Math.max(1, Math.round(P.hz / want)); return tick++ % P.every !== 0; };
  P.begin = () => { if (!ext || open || wait.length > 3) return; open = free.pop() || gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, open); };
  P.end = () => { if (open) { gl.endQuery(ext.TIME_ELAPSED_EXT); wait.push(open); open = null; }
    while (wait.length && gl.getQueryParameter(wait[0], gl.QUERY_RESULT_AVAILABLE)) { const q = wait.shift(); if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) { const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; if (ms > .05 && ms < 400) { P.last = ms; P.gpu += (ms - P.gpu) * (P.gpu ? .1 : 1); } } free.push(q); } };
  // One frame has passed: -1 go down a step, +1 go up a step, 0 stay.
  P.judge = (dt, budget = 1 / 60) => {
    const late = dt > budget * 1.25; lates.push(late ? 1 : 0); if (lates.length > 60) lates.shift(); P.late = lates.reduce((a, b) => a + b, 0); if (rest > 0) { rest--; return 0; }
    if (P.gpu > 0) { // the true time: act on it at once
      const b = budget * 1000; high = P.gpu > b * .85 ? high + 1 : 0; low = P.gpu < b * .6 && !late ? low + 1 : 0; if (high > 20) return go(-1, 60); if (low > 240) return go(1, 240); return 0; }
    if (P.late > 12) { if (calm < 600) patience = Math.min(240, patience * 2); calm = 0; return go(-1, 90); }                          // no timer: 12 late frames in 60
    if (++calm > patience * 60 && P.late < 2) { calm = 0; return go(1, 90); } return 0;                                       // try a step up now and then, less often after each failure
  };
  const go = (n, r) => { rest = r; high = low = 0; lates = []; return n; };
  P.hold = (n = 90) => { rest = Math.max(rest, n); lates = []; high = low = 0; };                                              // after a cut or a load: do not judge
  return P;
}
