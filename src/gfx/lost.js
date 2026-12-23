// The graphics chip can let go of a page: a Mac that wakes up, a console that slept, a driver that fell over, too little memory. Every picture, mesh and shader is gone then, and the pictures cannot be sent again,
// because they were thrown away after sending (tex.js). Fetching and building all of it is the same work as loading. So: stand still, keep the evening, say it in plain words, load the page again; the title then offers to go on from there.
//   watchLost(ctx, { canvas, playing(), pause(), again() })     gfx.lost is true from then on: nothing is drawn and the game does not move
import * as machine from './measure.js'; import { spoken } from '../clock.js'; import { padMenu } from '../hud/pad.js';
const KEY = 'livefree-lost', SOON = 20 * 60e3;
// When this happened before, here on this machine. Twice within twenty minutes is no accident: then the picture is too much for this machine.
const times = add => { try { const l = (JSON.parse(localStorage.getItem(KEY)) || []).filter(t => Date.now() - t < SOON); if (add) { l.push(Date.now()); localStorage.setItem(KEY, JSON.stringify(l.slice(-5))); } return l.length; } catch { return 1; } };
export function watchLost(ctx, { canvas, playing, pause, again = () => location.reload() }) {
  const gfx = ctx.gfx, L = { card: null, auto: false }; let timer = 0;
  const line = (p, t) => p.appendChild(Object.assign(document.createElement('p'), { textContent: t }));
  L.gone = () => {
    if (gfx.lost) return; gfx.lost = true; const M = ctx.mission, n = times(true); let run = null, now = false;
    // the evening: this very moment if it can be kept, else the last calm one, which the browser has already
    if (playing()) { try { now = !!M.saves?.make?.(M.where?.(ctx.player.pos) || '', 'lost'); run = M.saves?.kept?.() || null; } catch (e) { console.warn('not kept', e.message); } }
    try { pause(); } catch (e) { console.warn(e.message); } ctx.audio?.suspend?.(true); document.exitPointerLock?.();
    const low = n > 1 && gfx.quality > 0; if (low && (ctx.settings?.quality ?? -1) < 0) machine.keep({ level: gfx.quality - 1, why: 'the graphics chip gave up twice' });
    const box = L.card = document.createElement('div'); box.className = 'h-over on lost'; box.style.zIndex = 60; box.style.position = 'fixed'; box.style.background = '#0d0d0a'; box.dataset.over = '1'; box.setAttribute('role', 'alert');
    const s = document.createElement('div'); s.className = 'sheet paper'; s.style.maxWidth = '32em'; box.append(s); s.append(Object.assign(document.createElement('h2'), { textContent: 'The picture is gone' }));
    line(s, 'The graphics chip has let go of the game. That happens when a computer or a console wakes up, or when the memory for pictures runs out. Nothing is broken.');
    if (run) line(s, now ? `Your evening is kept as it is, ${spoken(run.hour)}.` : `Your evening is kept from the last calm moment, ${spoken(run.hour)}.`);
    if (low) line(s, (ctx.settings?.quality ?? -1) < 0 ? 'It is not the first time tonight, so the picture will be a little plainer from now on.' : 'It is not the first time tonight. If it happens again, choose a lighter picture in the options.');
    const b = document.createElement('button'); b.className = 'lo-go'; b.style.marginTop = '1.6em'; b.textContent = 'Load the game again'; b.onclick = () => { clearTimeout(timer); again(); }; s.append(b); L.note = line(s, run ? 'Then choose "Go on" on the title.' : ''); L.note.className = 'small';
    (document.getElementById('ui') || document.body).append(box); b.focus?.({ preventScroll: true }); padMenu(() => box.isConnected ? box : null, { first: () => b.click() }).on(); ctx.events?.emit?.('picture:lost', { times: n });
  };
  // The chip is back: load at once, unless this is the second time in a short while. Somebody must be there then, or it would go round and round.
  L.back = () => { if (!gfx.lost || times() > 1) return; L.auto = true; if (L.note) L.note.textContent = 'The chip is back. The game loads by itself.'; timer = setTimeout(again, 3500); };
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); L.gone(); }); canvas.addEventListener('webglcontextrestored', L.back); return L;
}
