// Sheets over the picture: stopped, the end of a run, a short choice; and the hour while time runs.
import { el, drawMap } from '../loadout.js';
import { paperMap } from '../topo.js';
import { settingsPanel, controlsPanel } from '../title.js';
import { clockText, spoken, lasting } from '../clock.js';
import { padMenu } from './pad.js';
const mins = s => s < 50 ? 'less than a minute' : s < 95 ? 'about a minute' : `about ${Math.round(s / 60)} minutes`;
export function createCards(ctx, H, dom) {
  const C = {}, tick = () => ctx.audio?.play?.('ui_tick', { gain: .5 }); let keys = null; const pad = padMenu(() => C.open ? dom.over : null, { back: () => keys?.({ code: 'Escape', preventDefault() {}, stopPropagation() {} }) });
  const listen = f => { if (keys) removeEventListener('keydown', keys, true); keys = f; if (f) addEventListener('keydown', f, true); };
  const sheet = (cls, html) => { dom.over.className = 'h-over on ' + cls; dom.over.innerHTML = ''; pad.on(); return el('div', 'sheet paper', html || '', dom.over); };
  C.close = () => { H.asking = false; listen(null); dom.over.className = 'h-over'; dom.over.innerHTML = ''; }; Object.defineProperty(C, 'open', { get: () => dom.over.classList.contains('on') });
  // A row of plain buttons; the first one is what Enter does.
  const button = (parent, name, f, cls = 'plain', note = '') => { const b = el('button', cls, '', parent); el('span', '', undefined, b).textContent = name; if (note) el('em', '', undefined, b).textContent = note; b.onclick = () => { tick(); f?.(); }; return b; };

  // ---- stopped
  C.pause = (o = {}) => {
    const c = sheet('pause'), l = el('div', 'left', '<h2>Stopped</h2>', c), r = el('div', 'right', '', c), go = button(l, 'Carry on', () => { C.close(); o.onResume?.(); }, 'lo-go'); for (const s of o.saves || []) button(l, 'Go back', () => { C.close(); o.onBack(s.c); }, 'plain', s.note); if (o.onLoadout) button(l, 'Start again at the van', () => { C.close(); o.onLoadout(); }); if (o.onQuit) button(l, 'To the title', () => { C.close(); o.onQuit(); });
    const tabs = el('div', 'tabs', '', r), body = el('div', 'body', '', r), T = [['How it stands', p => stands(p, o)], ['Options', p => settingsPanel(p, o.settings || {}, (k, v, S) => { if (k === 'master' || k === 'music') ctx.audio?.volume?.({ [k]: v }); if (k === 'subtitles') H.subtitles = v; H.set(S); o.onChange?.(k, v, S); }, ctx)], ['Keys', p => controlsPanel(p, ctx)]].map(([n, f]) => { const x = el('button', '', n, tabs); x.onclick = () => { T.forEach(q => q.classList.toggle('on', q === x)); body.innerHTML = ''; f(body); }; return x; }); C.tab = i => T[i].click(); T[0].click(); go.focus({ preventScroll: true });
    listen(e => { if (e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); e.stopPropagation(); go.click(); } });
  };
  // What is left to do, what is broken and what the hour is, in sentences.
  function stands(p, o) {
    const M = ctx.mission, L = M?.layers, k = ctx.clock; el('p', 'now', H.now || 'Go down the hill.', p); if (k) el('p', '', `It is ${spoken(k.hour)}. ${ctx.weather?.says || ''}`, p);
    if (L) { const T = el('dl', 'four', '', p), row = (n, ok, w) => { el('dt', '', n, T); const d = el('dd', ok ? '' : 'off', '', T); d.textContent = w; }; row('Power', L.power.on, !L.power.on ? 'Dark' : L.power.line ? L.power.gen === 'dead' ? 'From the line only. The generator is out' : 'From the line. The generator takes over in ten seconds' : 'From the generator'); row('Outside line', L.fibre.on, L.fibre.on ? 'They can call trucks, and what they learn about you leaves the valley' : 'Cut. No trucks, no memory'); row('Mast', L.mast.on, L.mast.on ? L.power.on ? 'Every man and machine sees what one of them sees' : `On its battery, ${lasting(L.mast.battery / 3600).replace(/^1 minutes/, '1 minute')} left` : 'Quiet. Everybody is on his own'); row('The drive', !M.drive && L.server.drive, M.drive ? 'In your pocket' : L.server.drive ? 'In the rack, inside the steel box by the mast' : 'Burned'); }
    const J = M?.jobs?.known?.() || []; if (J.length) { el('h3', '', 'Pencilled on your map', p); const u = el('ul', 'plain', '', p); for (const j of J) { const li = el('li', j.done ? 'done' : '', '', u); li.textContent = j.done ? `${j.rumour}: done` : j.rumour; } } { const H = (M?.story?.heard?.() || []).slice(-5); if (H.length) { el('h3', '', 'What you overheard', p); const u = el('ul', 'plain', '', p); for (const t of H) el('li', '', '', u).textContent = t; } } if (M?.seed) el('p', 'small', `This evening is number ${M.seed}.`, p); void o;
  }

  // ---- why it went the way it did, in plain sentences
  C.explain = (r = {}) => {
    const log = H.log, out = [], W = (r.why || [])[0]; if (!W && log.alert < 2 && !log.first) { out.push(r.win ? 'Nobody ever knew you were there.' : 'They never knew who it was.'); if (log.near > .6) out.push('It was close once. Somebody was a second from being sure.'); } else if (W) out.push(`They first noticed you at ${clockText(W.hour)}. ${W.text}`); else { const F = log.first; out.push(F ? { radio: 'Your own radio gave you away.', heat: 'A thermal camera saw you as a warm shape.', eyes: `${F.who || 'A guard'} saw you with his own eyes.`, sound: 'They heard you.', dark: 'Somebody stopped answering, and they noticed the silence before they noticed you.' }[F.cause] || 'They knew something was wrong.' : 'They knew something was wrong. They never worked out what.'); }
    if (log.bestFix) out.push(`Your radios put you inside a circle ${Math.max(20, Math.round(log.bestFix.r / 5) * 10)} metres wide. The rings are where they thought you were.`); const K = { flares: 'your flares', lures: 'the noisemaker', loops: 'looped cameras', sniper: 'the long shots', spot: 'the place you kept shooting from' }, k = [...new Set(log.learned)].map(q => K[q]).filter(Boolean); if (k.length) out.push(`By the end they were wise to ${k.length > 1 ? k.slice(0, -1).join(', ') + ' and ' + k[k.length - 1] : k[0]}.`); return out;
  };
  // ---- the end: what happened, where, when. result {win, how, time, story, why, saves, seed, wrote, news, items}
  C.end = (r = {}, o = {}) => {
    listen(null); H.asking = false;                                       // a question may still have been open
    H.setMode({ scope: null, binos: false, drone: false, map: false, digital: false }); H.prompt(''); const log = H.log, c = sheet('end' + (r.win ? ' won' : ' lost')), l = el('div', 'left', '', c), m = el('canvas', 'track', undefined, c), S = o.saves || []; el('h2', '', r.title || (r.win ? 'You drove home' : r.how === 'left' ? 'You left it standing' : r.how === 'held' ? 'They kept you' : 'They got you'), l); let first = null;
    if (!r.win && S.length) { const B = el('div', 'back', '', l); S.forEach((s, i) => { const b = button(B, s.name, () => { C.close(); o.onBack(s.c); }, i ? 'plain' : 'lo-go', s.note); first ||= b; }); }
    for (const q of r.text ? [r.text, ...C.explain(r)] : C.explain(r)) el('p', '', undefined, l).textContent = q;
    /* BODY: an evening bent to your own rules says so */ if (r.rules?.length) { const q = el('p', 'rules', '', l); q.textContent = `Under your own rules. ${r.rules.join('. ')}.`; }
    const story = r.story || [], notes = []; if (story.length) { const u = el('ol', 'told', '', l); story.forEach((e, i) => { const li = el('li', e.big ? 'big' : '', '', u); li.textContent = e.text; const t = el('time', '', undefined, li); t.textContent = clockText(e.hour); notes.push({ x: e.x, z: e.z, n: i + 1 }); }); }
    if (r.news) { const B = el('div', 'wrote', '', l); el('h3', '', r.pending ? 'What they will write down, unless you go back' : 'What they wrote down', B); if (!r.wrote) el('p', '', undefined, B).textContent = r.newsWhy || 'Nothing.'; else if (!r.news.length) el('p', '', 'Nothing new.', B); else for (const n of r.news) el('p', '', undefined, B).textContent = n.text; }
    const T = el('dl', '', '', l); for (const [a, b] of [['On the hill', mins(r.time ?? log.t)], ['Shots', r.shots ?? log.shots], ['Men down', r.kills ?? log.kills], ['Machines down', r.machines ?? log.machines], ...(r.seed ? [['Evening number', r.seed]] : [])]) { el('dt', '', a, T); el('dd', '', String(b), T); }
    const B = el('div', 'row', '', l); if (o.onSame) button(B, 'Same evening again', () => { C.close(); o.onSame(); }, r.win || !S.length ? 'lo-go' : 'plain'); if (o.onNew) button(B, 'A new day', () => { C.close(); o.onNew(); }, 'plain'); if (o.onAgain && !o.onSame) button(B, 'Try again', () => { C.close(); o.onAgain(); }, 'lo-go'); if (o.onLoadout && !o.onSame) button(B, 'Back to the van', () => { C.close(); o.onLoadout(); }); if (o.onTitle) button(B, 'To the title', () => { C.close(); o.onTitle(); }, 'plain'); first ||= B.querySelector('button');
    const draw = () => { const R = Math.min(2, devicePixelRatio || 1), px = Math.round(m.clientWidth * R) || 900; m.width = m.height = px; drawMap(m, { ctx, path: log.path, fixes: log.fixes, notes, ...frame(log.path, notes), onReady: draw }); }; paperMap(ctx).then(draw); draw(); first?.focus({ preventScroll: true }); if (!r.quiet) ctx.audio?.sting?.(r.win ? 'done' : 'lost');
  };
  // Zoom so that the whole walk fits, with some air.
  function frame(path, notes) { const P = [...path, ...notes]; if (!P.length) return { zoom: 1.3, centre: { x: 0, z: 0 } }; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const p of P) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); } const s = Math.max(500, x1 - x0 + 160, z1 - z0 + 160); return { zoom: Math.min(3.4, Math.max(1, 2230 / s)), centre: { x: (x0 + x1) / 2, z: (z0 + z1) / 2 } }; }

  // ---- a short choice while you play: numbers, arrows and Enter, or the mouse
  C.choose = (title, list, o = {}) => {
    const input = ctx.input; input?.enable?.(false); input?.unlock?.(); const c = sheet('ask'), l = el('div', '', '', c); H.asking = true; el('h2', '', undefined, l).textContent = title; if (o.text) el('p', '', undefined, l).textContent = o.text; const done = f => { C.close(); input?.enable?.(true); input?.flush?.(); input?.lock?.(); f?.(); }, B = list.map((q, i) => { const b = button(l, q.name, () => { if (q.ok === false) return; done(q.run); }, 'pick' + (q.ok === false ? ' no' : ''), q.ok === false ? q.why : q.note); b.dataset.n = i + 1; return b; }), out = button(l, o.leave || 'Leave it', () => done(o.onClose), 'pick last'); B.push(out); B[0].focus({ preventScroll: true });
    listen(e => { const n = /^Digit(\d)$/.exec(e.code), i = B.indexOf(document.activeElement); if (n && B[n[1] - 1]) B[n[1] - 1].click(); else if (e.code === 'Escape') out.click(); else if (/^(ArrowDown|KeyS)$/.test(e.code)) B[(i + 1) % B.length].focus(); else if (/^(ArrowUp|KeyW)$/.test(e.code)) B[(i + B.length - 1) % B.length].focus(); else if (e.code !== 'Enter' && e.code !== 'Space' && e.code !== 'Tab') return; else return; e.preventDefault(); e.stopPropagation(); });
  };

  // ---- time runs: the hour in words, nothing else over the moving light
  let run = null; C.leap = d => { if (!run) return; const w = spoken(Math.round(d.hour * 4) / 4); if (run.w !== w) { run.w = w; run.t.textContent = w[0].toUpperCase() + w.slice(1); } };
  C.skip = d => { const b = dom.skip; if (d.on) { b.innerHTML = '<p></p>'; run = { t: b.firstChild }; C.leap({ hour: ctx.clock?.hour ?? 0 }); b.classList.add('on'); } else { run = null; b.classList.remove('on'); const w = { near: 'Somebody is close', seen: 'They have seen you', hurt: 'The pain wakes you', cold: 'The cold wakes you. The van is warm.' }[d.woke]; if (w) H.note(w, 4); } };
  return C;
}
