// What you see through a tube: the ring of the eyepiece, the dark that creeps in when your eye wanders, the reticle, the turrets, and what the smart scope tells you.
// Sharp pictures laid over the 3D view and moved by the compositor, so they cost nothing while you hold still.
//   const S = createSights(ctx); S.update(dt, { k, kind: 'mil'|'big'|'smart'|'plain'|'heat', fov, ox, oy (aim point against the middle, radians), px, py (eye against the axis, -1..1), solution, zoom, up (turret mrad), text })
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, TAU = Math.PI * 2;
export function createSights(ctx) {
  if (typeof document === 'undefined') return { update() {}, on: 0 };
  const box = document.createElement('div'), mk = c => { const e = document.createElement('canvas'); e.className = c; e.style.cssText = 'position:absolute;left:50%;top:50%;will-change:transform;pointer-events:none'; box.appendChild(e); return e; }; box.id = 'gun-sight'; box.style.cssText = 'position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:1;display:none'; const shade = mk('shade'), ret = mk('ret'), tube = mk('tube'), info = mk('info'), black = document.createElement('div'); black.style.cssText = 'position:absolute;inset:0;background:#020303;opacity:0'; box.appendChild(black);
  const view = document.getElementById('view'); (view?.parentNode || document.body).insertBefore(box, view ? view.nextSibling : null);
  let W = 0, H = 0, R = 1, key = '', infoT = 0, on = 0, r = 0, said = '';
  function size() { const w = innerWidth, h = innerHeight, d = Math.min(2, devicePixelRatio || 1); if (w === W && h === H && d === R) return; W = w; H = h; R = d; key = ''; r = Math.min(W, H) * .455; rings(); }
  // the eyepiece: a black tube with one soft light on its lip, and a loose dark disc for the exit pupil
  function rings() {
    const S = Math.ceil(Math.hypot(W, H) * 1.3), n = Math.round(S / 2), q = S / n, put = e => { e.width = e.height = n; e.style.width = e.style.height = S + 'px'; e.style.marginLeft = e.style.marginTop = -S / 2 + 'px'; return e.getContext('2d'); }; let g = put(tube); const c = n / 2, a = r / q;
    let v = g.createRadialGradient(c, c, a * .90, c, c, a * 1.55); v.addColorStop(0, 'rgba(1,2,3,0)'); v.addColorStop(.11, 'rgba(1,2,3,.30)'); v.addColorStop(.155, 'rgba(1,2,3,.97)'); v.addColorStop(.17, 'rgba(2,3,4,1)'); v.addColorStop(.30, 'rgba(9,11,13,1)'); v.addColorStop(.42, 'rgba(26,30,33,1)'); v.addColorStop(.47, 'rgba(15,17,19,1)'); v.addColorStop(.62, 'rgba(8,9,10,1)'); v.addColorStop(1, 'rgba(4,5,5,1)'); g.fillStyle = v; g.fillRect(0, 0, n, n);
    g.lineWidth = a * .035; g.filter = `blur(${a * .012}px)`; for (const [r0, w0, w1, al] of [[1.245, 3.7, 5.2, .20], [1.10, 4.1, 5.0, .07], [1.27, .7, 1.5, .06]]) { g.strokeStyle = `rgba(176,188,200,${al})`; g.beginPath(); g.arc(c, c, a * r0, w0, w1); g.stroke(); } g.filter = 'none';
    g = put(shade); v = g.createRadialGradient(c, c, a * .72, c, c, a * 1.12); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(.35, 'rgba(0,0,0,.22)'); v.addColorStop(.75, 'rgba(0,0,0,.86)'); v.addColorStop(1, 'rgba(0,0,0,1)'); g.fillStyle = v; g.fillRect(0, 0, n, n);
  }
  function reticle(kind, fov) {                                           // drawn once per magnification, in milliradians, fine as a hair
    const n = Math.ceil(r * 2.3), e = ret; e.width = e.height = n * R; e.style.width = e.style.height = n + 'px'; e.style.marginLeft = e.style.marginTop = -n / 2 + 'px'; const g = e.getContext('2d'); g.scale(R, R); g.translate(n / 2, n / 2); const mil = H / (2 * Math.tan(fov * Math.PI / 360)) / 1000, L = n / 2; g.lineCap = 'butt';
    const line = (x0, y0, x1, y1, w, c = 'rgba(8,9,9,.92)') => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
    if (kind === 'plain') { line(-L, 0, -r * .38, 0, 4.5); line(L, 0, r * .38, 0, 4.5); line(0, L, 0, r * .38, 4.5); line(-r * .38, 0, r * .38, 0, 1.1); line(0, -L, 0, r * .38, 1.1); return; }
    if (kind === 'smart') { const c = 'rgba(120,235,190,.85)'; for (const [x, y] of [[1, 0], [-1, 0], [0, 1]]) line(x * mil * 2, y * mil * 2, x * mil * 9, y * mil * 9, 1.2, c); g.fillStyle = c; g.beginPath(); g.arc(0, 0, 1.6, 0, TAU); g.fill(); return; }
    line(-L, 0, -mil * .3, 0, 1); line(mil * .3, 0, L, 0, 1); line(0, -L, 0, -mil * .3, 1); line(0, mil * .3, 0, L, 1); g.fillStyle = kind === 'heat' ? 'rgba(255,255,255,.95)' : 'rgba(200,28,16,.95)'; g.beginPath(); g.arc(0, 0, Math.max(1.1, mil * .035), 0, TAU); g.fill();
    const big = 12 * mil; for (const s of [-1, 1]) line(s * big, 0, s * L, 0, 4); line(0, big * 1.15, 0, L, 4); g.font = '10px system-ui, sans-serif'; g.fillStyle = 'rgba(8,9,9,.9)'; g.textBaseline = 'middle';
    for (let m = 1; m <= 12; m++) { const w = m % 5 ? 3.2 : 6; for (const s of [-1, 1]) line(s * m * mil, -w, s * m * mil, w, 1); line(-w, m * mil, w, m * mil, 1); if (m % 2 === 0 && mil > 9) { g.fillText(m, w + 5, m * mil); if (m <= 8) for (let k = -Math.min(m, 6); k <= Math.min(m, 6); k++) if (k) { g.beginPath(); g.arc(k * mil, m * mil, .9, 0, TAU); g.fill(); } } if (mil > 16) for (const s of [-1, 1]) line(s * (m - .5) * mil, -2, s * (m - .5) * mil, 2, .8); }
    if (kind === 'big') { g.strokeStyle = 'rgba(8,9,9,.9)'; g.lineWidth = 1.1; g.beginPath(); for (let d = 200; d <= 1200; d += 100) { const y = r * .92 - 900 * mil * .5 / d * 1.0 * 1.8, x = -r * .60 + (d - 200) / 1000 * r * .42; if (d === 200) g.moveTo(x, y); else g.lineTo(x, y); if (d % 200 === 0) g.fillText(d / 100, x - 3, y - 8); } g.stroke(); line(-r * .62, r * .92 * .0 + r * .80, -r * .16, r * .80, 1); }
  }
  function writing(o) {                                                   // the smart scope's words, in its own small light
    const w = Math.round(r * 2), h = Math.round(r * 2); if (info.width !== w * R) { info.width = w * R; info.height = h * R; info.style.width = w + 'px'; info.style.height = h + 'px'; info.style.marginLeft = -w / 2 + 'px'; info.style.marginTop = -h / 2 + 'px'; } const g = info.getContext('2d'); g.setTransform(R, 0, 0, R, 0, 0); g.clearRect(0, 0, w, h); g.translate(w / 2, h / 2); const c = o.solution, mil = H / (2 * Math.tan(o.fov * Math.PI / 360)) / 1000; g.textAlign = 'center'; g.shadowColor = 'rgba(0,0,0,.85)'; g.shadowBlur = 3;
    if (o.kind === 'smart') {
      const col = c?.sure ? '#ffb347' : '#8fe8c4'; g.fillStyle = g.strokeStyle = col; g.font = `600 ${Math.round(r * .052)}px ui-monospace, Menlo, monospace`; g.fillText(c?.range ? Math.round(c.range) + ' m' : '--- m', 0, r * .66); g.font = `${Math.round(r * .038)}px ui-monospace, Menlo, monospace`; if (c?.wind !== undefined) g.fillText((c.wind > .3 ? '> ' : c.wind < -.3 ? '< ' : '  ') + Math.abs(c.wind).toFixed(1) + ' m/s', -r * .34, r * .66); if (c?.time) g.fillText(c.time.toFixed(2) + ' s', r * .34, r * .66); if (o.held) { g.fillStyle = '#ffb347'; g.fillText(c?.sure ? 'FIRE' : 'HOLDING', 0, r * .76); }
      if (c?.range) { const x = c.x * mil * 1000, y = c.y * mil * 1000; if (Math.hypot(x, y) < r * .85) { g.lineWidth = 1.6; const k = Math.max(7, (c.size || .5) / c.range * 1000 * mil); g.beginPath(); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.moveTo(x + a * k, y + b * k * .5); g.lineTo(x + a * k, y + b * k); g.lineTo(x + a * k * .5, y + b * k); } g.stroke(); g.beginPath(); g.arc(x, y, 1.8, 0, TAU); g.fill(); } }
    } else { g.fillStyle = 'rgba(214,220,214,.75)'; g.font = `${Math.round(r * .036)}px ui-monospace, Menlo, monospace`; if (o.up) g.fillText('up ' + o.up.toFixed(1), r * .52, r * .70); if (o.text) g.fillText(o.text, -r * .52, r * .70); }
  }
  return {
    get on() { return on; }, get r() { return r; },
    update(dt, o) {
      const want = o && o.k > .5 ? o.k : 0; if (!want) { if (on) { on = 0; box.style.display = 'none'; } return; } if (!on) { box.style.display = 'block'; infoT = 0; } on = want; size();
      // coming to the glass: dark first, then the picture opens as your eye finds the axis
      const at = want > .64, open = clamp((want - .66) / .30), k = o.kind + (o.fov * 4 | 0); black.style.opacity = at ? clamp(1 - open * 1.15) : (want - .5) / .14; for (const q of [tube, shade, ret]) q.style.visibility = at ? 'visible' : 'hidden'; if (k !== key) { key = k; reticle(o.kind, o.fov); infoT = 0; }
      const mil = H / (2 * Math.tan(o.fov * Math.PI / 360)), px = clamp(o.px, -1.6, 1.6), py = clamp(o.py, -1.6, 1.6), e = 1 + (1 - open) * .5; tube.style.transform = `translate(${(px * r * .05).toFixed(1)}px,${(py * r * .05).toFixed(1)}px)`; shade.style.transform = `translate(${(px * r * .42).toFixed(1)}px,${(py * r * .42).toFixed(1)}px) scale(${(1.08 / e).toFixed(3)})`; const m = `translate(${(o.ox * mil).toFixed(1)}px,${(-o.oy * mil).toFixed(1)}px)`; ret.style.transform = m;
      const txt = o.kind === 'smart' || o.up || o.text; info.style.display = txt && at ? 'block' : 'none'; if (txt && (infoT -= dt) <= 0) { infoT = o.kind === 'smart' ? .05 : .3; writing(o); } said = k;
    },
    clear() { on = 0; box.style.display = 'none'; }, get kind() { return said; },
  };
}
