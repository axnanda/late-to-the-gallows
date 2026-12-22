// The handset and the notebook with a controller (phone.js calls step once a frame, up or down).
//   cross        from thing to thing, by where they lie on the page     A  press it            B  back, then away with it
//   X            the line to write on, with the console's keyboard       Y  handset or notebook LB, RB  the page before, the next one
//   right stick  scrolls, moves the map, looks through the camera        LT, RT  map smaller, larger
//   left stick   walks, as always: the world does not stop
// While the page is up the game sees no buttons (input.padTo), and a button that was down stays without meaning until it is let go.
import { h } from './dom.js';
import { keyboard } from '../xbox.js';
import { seen } from '../hud/pad.js';
const PICK = 'button,input,select,textarea,canvas[tabindex]', A = 0, B = 1, X = 2, Y = 3, LB = 4, RB = 5, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15;
export const usable = root => [...root.querySelectorAll(PICK)].filter(e => !e.disabled && !e.hidden && e.getClientRects?.().length !== 0);
// The next thing in a direction: as near as possible, and rather straight ahead than to the side.
export function next(list, from, dx, dy) {
  const f = from.getBoundingClientRect(), cx = f.left + f.width / 2, cy = f.top + f.height / 2; let best = null, bd = 1e9;
  for (const e of list) { if (e === from) continue; const r = e.getBoundingClientRect(), ex = r.left + r.width / 2, ey = r.top + r.height / 2, along = (ex - cx) * dx + (ey - cy) * dy; if (along < 3) continue; const gap = dx ? Math.max(0, r.top - f.bottom, f.top - r.bottom) : Math.max(0, r.left - f.right, f.left - r.right), side = dx ? Math.abs(ey - cy) : Math.abs(ex - cx), d = along + gap * 3 + side * .3; if (d < bd) { bd = d; best = e; } }
  return best;
}

export function phonePad(ctx, ph, { dev, host, live, wake }) {
  const I = ctx.input, down = Array(16).fill(false), hint = h('p.mk-pad'), cross = h('div.mk-mid', h('i'), h('i')); hint.hidden = true; host.append(hint); let wait = 0, wasUp = false, at = '', words = '', used = false, mute = false;
  const D = () => dev[ph.which], app = () => D()?.apps[D().at], page = () => D().el, focus = e => { seen(); e?.focus({ preventScroll: true }); if (e?.tagName !== 'CANVAS') e?.scrollIntoView?.({ block: 'nearest' }); };
  const now = () => { const e = document.activeElement; return e && e !== document.body && page().contains(e) && e.getClientRects().length ? e : null; };
  const start = () => { const L = usable(app().el); focus(L.find(e => e.tagName === 'CANVAS') || L.find(e => e.matches('.main')) || L.find(e => e.tagName === 'BUTTON') || L[0] || page().querySelector('.tab.on') || usable(page())[0]); };
  // Pages paint themselves anew every few seconds: then the same line, or the one in its place, gets the focus again.
  let was = null, name = '', place = 0, row = ''; const label = e => e.textContent || e.getAttribute('aria-label') || '', note = e => { if (e === was) return; was = e; name = label(e); place = usable(page()).indexOf(e); };
  const again = () => { const L = usable(page()); let b = null; if (was) L.forEach((e, i) => { if (label(e) === name && (!b || Math.abs(i - place) < Math.abs(L.indexOf(b) - place))) b = e; }); if (b) focus(b); else start(); };
  function write() { const a = app(); if (ph.app === 'map') { mid(); return; } if (!a?.field) ph.open('ask'); const f = app()?.field; if (f) { focus(f); keyboard(); } }
  const mid = () => { const m = app(), c = m.el.querySelector('canvas'); if (!m.touch) return; m.touch(c.clientWidth / 2, c.clientHeight / 2); const b = m.el.querySelector('.maptip button'); if (b) focus(b); else focus(c); };
  function turn(d) { const P = Object.keys(D().apps).filter(k => k !== 'home'), i = P.indexOf(ph.app); ph.open(P[(i + d + P.length) % P.length]); start(); }
  function press() {
    const e = now(); if (!e) { start(); return; } if (e.tagName === 'CANVAS') { mid(); return; } if (/^(TEXTAREA|INPUT)$/.test(e.tagName) && e.type !== 'range') { keyboard(); return; } if (e.type === 'range') return;
    if (app().el.contains(e)) row = label(e); e.click(); if (!ph.up) return; const f = app()?.field; if (f && document.activeElement === f && f.value && e !== f) focus(app().el.querySelector('.go')); else if (!now()) { was = null; queueMicrotask(() => ph.up && !now() && start()); }   // a word was put into the line for you: the next press sends it
  }
  function back() { const e = now(); if (e && /^(TEXTAREA|INPUT)$/.test(e.tagName) && e.type !== 'range' && e.value) { focus(usable(app().el).find(q => q.tagName === 'BUTTON')); return; } if (app()?.back?.()) { if (row) { was = page(); name = row; place = 0; again(); } return; } if (D().kind === 'phone' && ph.app !== 'home') { ph.home(); start(); return; } ph.close(); }
  function scroll(v) { for (const q of app().el.querySelectorAll('*')) if (q.scrollHeight > q.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(q).overflowY)) { q.scrollTop += v; return; } }

  return function step(dt) {
    const g = I?.gp; if (!I) return; if (!g) { if (I.padTo) I.padTo = ''; hint.hidden = true; return; }
    const hit = []; for (let i = 0; i < 16; i++) { const v = !!g.buttons[i]?.pressed || (g.buttons[i]?.value || 0) > .35; hit[i] = v && !down[i]; down[i] = v; } const any = hit.includes(true); if (any && I.pad) used = true; if (!I.pad) used = false;
    if (wake?.() && any) { wake()(); return; }
    if (!ph.up) {
      if (wasUp) { wasUp = false; I.padTo = ''; hint.hidden = true; cross.remove(); } if (!live()) return; const sheet = ctx.mission?.items?.includes?.('map');
      if (I.hit('phone')) { I.use('phone'); ph.open(); } else if (I.hit('ask') && !ctx.mission?.drone) { I.use('ask'); ph.open('ask'); } else if (I.pad && I.hit('map') && !sheet && ph.pick() === 'phone' && !ctx.mission?.drone) { I.use('map'); ph.open('map'); } if (!ph.up) return;
      mute = true; if (!used) { wasUp = true; return; }
    }
    if (!used && !any) return; used = true; I.pad = true; I.padTo = ph.app === 'camera' ? 'look' : 'page';
    if (!wasUp || at !== ph.which + ph.app) { wasUp = true; at = ph.which + ph.app; was = null; if (now()?.tagName === 'TEXTAREA') start(); const m = ph.app === 'map' && app().el; if (m) m.append(cross); else cross.remove(); }
    if (cross.isConnected) { const c = app().el.querySelector('canvas'); cross.style.left = c.offsetLeft + c.clientWidth / 2 + 'px'; cross.style.top = c.offsetTop + c.clientHeight / 2 + 'px'; }
    const w = ph.app === 'map' ? 'A  Mark the middle   B  Back   LT, RT  Size' : D().kind === 'book' ? `A  Choose   B  ${app().at ? 'Back' : 'Away with it'}   X  Write   LB, RB  Turn the page` : `A  Choose   B  ${ph.app === 'home' ? 'Away with it' : 'Back'}   X  Write   LB, RB  Next page`, t = w + (ph.has.phone && ph.has.book ? `   Y  ${D().kind === 'book' ? 'Handset' : 'Notebook'}` : ''); if (words !== t) { words = t; hint.replaceChildren(...t.split('   ').map(q => { const [k, v] = q.split('  '); return h('span', h('kbd', { text: k }), v); })); } hint.hidden = false;
    { const e = now(); if (e) note(e); else again(); }
    if (hit[A]) press(); else if (hit[B]) back(); else if (hit[X]) write(); else if (hit[Y]) { ph.swap(); if (ph.up) start(); } else if (hit[LB]) turn(-1); else if (hit[RB]) turn(1); else if (hit[8] && ph.app === 'map' || hit[9]) ph.close(); if (!ph.up) { wasUp = false; I.padTo = ''; hint.hidden = true; cross.remove(); return; }
    const dx = down[RIGHT] - down[LEFT], dy = dx ? 0 : down[DOWN] - down[UP]; if (!dx && !dy) { wait = 0; mute = false; } else if (!mute && (wait -= dt) <= 0) { const e = now(); wait = hit[UP] || hit[DOWN] || hit[LEFT] || hit[RIGHT] ? .36 : .13; if (!e) start(); else if (dx && e.type === 'range') { const s = e.step === 'any' ? (e.max - e.min) / 20 : +e.step * (e.step < .05 ? 5 : 1); e.value = +e.value + dx * s; e.dispatchEvent(new Event('input', { bubbles: true })); } else focus(next(usable(page()), e, dx, dy)); }
    const rx = Math.abs(g.axes[2]) > .18 ? g.axes[2] : 0, ry = Math.abs(g.axes[3]) > .18 ? g.axes[3] : 0, a = app();
    if (ph.app === 'map') { const z = (g.buttons[7]?.value || 0) - (g.buttons[6]?.value || 0); if (rx || ry || Math.abs(z) > .1) { a.cx += rx * Math.abs(rx) * a.m * 520 * dt; a.cz += ry * Math.abs(ry) * a.m * 520 * dt; if (Math.abs(z) > .1) a.m *= Math.exp(-z * dt * 1.6); a.redraw(); } } else if (ry && ph.app !== 'camera') scroll(ry * dt * 900);
  };
}
