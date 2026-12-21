// Screens. Every one of them can be driven with a stick and two buttons.
import { input, pressed, label } from './input.js';
import { portrait, eyes, josieFace } from './portraits.js';
import { fx } from './audio.js';
import { PEOPLE } from './story.js';
const $ = s => document.querySelector(s); export const root = () => $('#ui');
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
export const UI = { opts:[], sel:-1, back:null, any:null, onSel:null, open:false };
const wait = ms => new Promise(r => setTimeout(r, ms)); export { wait };

// opts: [{ el or id, act, dis, adj }]. Elements carry data-o="index".
export function show(cls, html, { opts = [], back = null, sel = 0, any = null, onSel = null, keys = null } = {}){
  const s = document.createElement('section'); s.className = cls; s.innerHTML = html + (keys === null ? '' : `<div class="keys">${keys.map(([k,t]) => `<button type="button" tabindex="-1" data-k="${k}"><b>${label(k)}</b>${t}</button>`).join('')}</div>`); root().replaceChildren(s);
  UI.opts = opts; UI.back = back; UI.any = any; UI.onSel = onSel; UI.noPauseBack = false; UI.open = true; UI.since = performance.now(); UI.dev = input.device;
  s.querySelectorAll('[data-o]').forEach(b => { const i = +b.dataset.o; b.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && UI.sel !== i) select(i, true); }); b.addEventListener('click', e => { e.stopPropagation(); const first = UI.opts[i]?.look && input.device === 'touch' && UI.peek !== i; UI.peek = i; select(i, !first); if (!first) go(); }); });
  s.querySelectorAll('.keys [data-k]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); if (performance.now() - UI.since < 180) return; if (b.dataset.k === 'back') { if (UI.back) { fx.tick(); UI.back(); } } else if (UI.any) { fx.tick(); UI.any(); } else go(); }));
  s.querySelectorAll('.list,.say,article').forEach(l => l.addEventListener('wheel', () => {}, { passive:true })); if (any) s.addEventListener('click', () => { if (performance.now() - UI.since > 260) UI.any?.(); });
  UI.sel = UI.peek = -1; if (opts.length) { const i = opts[sel]?.dis ? opts.findIndex(o => !o.dis) : sel; select(Math.max(0, i), true); } return s;
}
export function hide(){ root().replaceChildren(); UI.opts = []; UI.sel = -1; UI.back = UI.any = null; UI.open = false; }
export function select(i, quiet){ if (i === UI.sel || !UI.opts[i]) return; root().querySelectorAll('[data-o].on').forEach(e => e.classList.remove('on')); UI.sel = i; const e = root().querySelector(`[data-o="${i}"]`); if (e) { e.classList.add('on'); e.scrollIntoView?.({ block:'nearest' }); } if (!quiet) fx.tick(); UI.onSel?.(i); }
function go(){ const o = UI.opts[UI.sel]; if (!o) return; if (o.dis) { fx.no(); return; } fx.ok(); o.act?.(); }
export function updateUI(){
  if (!UI.open) return; if (UI.dev !== input.device) { UI.dev = input.device; root().querySelectorAll('.keys [data-k]').forEach(k => k.firstChild.textContent = label(k.dataset.k)); }
  if (performance.now() - UI.since < 180) return;
  const yes = pressed('ok') || (input.device === 'keys' && pressed('drift')); if (UI.any && (yes || pressed('use'))) { fx.tick(); const a = UI.any; a(); return; }
  if (UI.opts.length) { const d = input.nav; if (d) { const o = UI.opts[UI.sel]; if (o?.adj && (d === 'left' || d === 'right')) { o.adj(d === 'left' ? -1 : 1); fx.tick(); } else move(d); } if (yes || (pressed('use') && input.device !== 'pad')) { go(); return; } }
  if ((pressed('back') || (pressed('pause') && !UI.noPauseBack)) && UI.back) { fx.tick(); UI.back(); }
}
function move(d){ const cur = root().querySelector(`[data-o="${UI.sel}"]`); if (!cur) { select(0); return; } const a = cur.getBoundingClientRect(), ax = a.left + a.width/2, ay = a.top + a.height/2; let best = -1, bs = 1e9; root().querySelectorAll('[data-o]').forEach(e => { const i = +e.dataset.o; if (i === UI.sel) return; const b = e.getBoundingClientRect(), dx = b.left + b.width/2 - ax, dy = b.top + b.height/2 - ay, [m, o] = d === 'up' ? [-dy, dx] : d === 'down' ? [dy, dx] : d === 'left' ? [-dx, dy] : [dx, dy]; if (m < 4) return; const s = m + Math.abs(o)*1.8; if (s < bs) { bs = s; best = i; } }); if (best >= 0) select(best); else if (d === 'down' && cur.classList.contains('opt')) select(0); else if (d === 'up' && cur.classList.contains('opt')) select(UI.opts.length - 1); }
export const opt = (i, t, { sub = '', right = '', dis = false } = {}) => `<button class="opt" data-o="${i}" ${dis ? 'disabled aria-disabled="true"' : ''} type="button">${right ? `<span class="r">${esc(right)}</span>` : ''}${esc(t)}${sub ? `<small>${esc(sub)}</small>` : ''}</button>`;

// ------------------------------------------------ radio
let q = [], talking = 0; const commEl = () => $('#comm');
export function say(lines, face){ q.push(...lines.map(l => [...l])); if (!talking) nextLine(); }
export function hush(){ q = []; talking = 0; clearTimeout(say.t); commEl().replaceChildren(); }
function nextLine(){ const l = q.shift(), e = commEl(); if (!l) { talking = 0; e.replaceChildren(); return; } talking = 1; const [w, t] = l; e.innerHTML = `<div class="c">${portrait(w, { crop:'70 60 160 160' })}<p><b>${esc(PEOPLE[w]?.name || w)}</b>${esc(t)}</p></div>`; say.t = setTimeout(nextLine, 1500 + t.length*46); }
let tt; export function toast(s){ if (!s) return; const e = $('#toast'); e.textContent = s; e.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('on'), 2600); }
export async function wipe(f){ UI.opts = []; UI.any = UI.back = null; /* nothing can be pressed twice */ const w = $('#wipe'); w.classList.add('on'); await wait(360); try { await f(); } finally { await wait(60); w.classList.remove('on'); } }
export const rays = (a, b) => `<svg class="rays" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><rect width="100" height="100" fill="${a}"/>${Array.from({ length:14 }, (_,i) => { const t = i/14*Math.PI*2, w = .12; return `<path d="M68,46 L${68+160*Math.cos(t-w)},${46+160*Math.sin(t-w)} L${68+160*Math.cos(t+w)},${46+160*Math.sin(t+w)}Z" fill="${b}" opacity=".16"/>`; }).join('')}<circle cx="68" cy="46" r="22" fill="${b}" opacity=".12"/></svg>`;
export { portrait, eyes, josieFace };
