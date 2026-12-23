// Paper cards and the title with a pad: stick or cross moves, A does it, B goes back, the right stick scrolls. Works on whatever buttons and sliders are in `root`.
//   const p = padMenu(() => root element or null, { back(), first() })   p.on() when a card opens; it stops by itself when root() gives nothing
// Things happen when a button is let go, so that the press never reaches the game behind the card.
const find = () => { try { for (const g of navigator.getGamepads?.() || []) if (g?.connected && g.buttons.length >= 12) return g; } catch { /* blocked in some frames */ } return null; };
export function seen() { const c = document.documentElement?.classList; if (!c || c.contains('padded')) return; c.add('padded'); addEventListener('pointerdown', () => c.remove('padded'), { once: true, capture: true }); }
export function padMenu(root, o = {}) {
  let run = false, old = -1, armed = 0, wait = 0, last = 0; const P = {};
  P.step = (p, now) => {
    const el = root(); if (!el) { run = false; return false; } if (!p) return true; /* CONSOLE: a card laid over everything (the speed test) has the pad to itself */ { const t = document.querySelector?.('[data-over]'); if (t && t !== el) { old = -1; armed = 0; return true; } } const dt = Math.min(.1, (now - last) / 1000 || 0); last = now;
    let down = 0; for (const i of [0, 1, 9, 12, 13, 14, 15]) if (p.buttons[i]?.pressed) down |= 1 << i; if (old < 0) old = down; armed |= down & ~old; const up = old & ~down & armed; armed &= down; old = down;
    const c = i => down >> i & 1, ax = p.axes[0] || 0, ay = p.axes[1] || 0, x = c(15) - c(14) || (Math.abs(ax) > .5 && Math.abs(ax) > Math.abs(ay) ? Math.sign(ax) : 0), y = c(13) - c(12) || (Math.abs(ay) > .5 && !x ? Math.sign(ay) : 0);
    const L = [...el.querySelectorAll('button,input,select')].filter(b => !b.disabled && b.offsetParent !== null), a = document.activeElement, i = L.indexOf(a); wait = x || y ? wait - dt : 0;
    if ((x || y) && wait <= 0) { wait = P.held ? .12 : .34; P.held = true; if (x && a?.type === 'range') { a.value = +a.value + x * (+a.step || 1); a.dispatchEvent(new Event('input', { bubbles: true })); } else { const q = L[i < 0 ? 0 : (i + (y || x) + L.length) % L.length]; q?.focus(); q?.scrollIntoView?.({ block: 'nearest' }); } } else if (!x && !y) P.held = false;
    if (x || y || down) /* XBOX: the thing you are on must show, also for a browser that thinks you use a mouse */ seen(); const s = Math.abs(p.axes[3] || 0) > .2 ? p.axes[3] : 0; if (s) for (const q of el.querySelectorAll('*')) if (q.scrollHeight > q.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(q).overflowY)) { q.scrollTop += s * dt * 900; break; }
    if (up & 1) { if (i >= 0 && a.type !== 'range') a.click(); else if (i < 0) (o.first ? o.first() : L[0]?.click()); } if (up & (2 | 512)) o.back?.(); return true;
  };
  const loop = now => { if (!P.step(find(), now)) return; requestAnimationFrame(loop); };
  P.on = () => { old = -1; armed = 0; if (run || typeof requestAnimationFrame !== 'function') return; run = true; requestAnimationFrame(loop); }; return P;
}
