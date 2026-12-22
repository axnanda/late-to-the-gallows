// Runs in the page before anything else, only inside the Xbox app. window.livefreeHost is what the app knows about the console.
// Page to app: { t: 'log' | 'pad' | 'broken' | 'keyboard' | 'rumble' | 'check' | 'game' | 'leave', ... }     App to page: { sleep: true | false } and { pad: { b: [16], a: [4] } }
(() => {
  const line = window.chrome?.webview, H = window.livefreeHost; if (!line || !H || window.top !== window) return;
  H.say = (t, more) => { try { line.postMessage({ t, ...more }); } catch { /* the app is closing */ } };
  const log = (...a) => H.say('log', { text: a.map(x => x?.stack || (typeof x === 'object' ? JSON.stringify(x) : String(x))).join(' ').slice(0, 1500) });
  addEventListener('error', e => { if (e.target?.tagName === 'SCRIPT') H.say('broken', { text: e.target.src }); }, true);
  addEventListener('error', e => log('error', e.message || e.target?.src || e.target?.href || 'a file', e.filename ? e.filename + ':' + e.lineno : ''), true);
  addEventListener('unhandledrejection', e => log('promise', e.reason)); for (const k of ['warn', 'error']) { const f = console[k]; console[k] = (...a) => { f.apply(console, a); log(k, ...a); }; }

  // The controller: the page's own reading first; only if it stays empty, what the app reads.
  const own = navigator.getGamepads.bind(navigator); let sees = false, pad = null;
  const real = () => { try { return [...own()].filter(p => p?.connected && p.buttons.length >= 12); } catch { return []; } };
  const rumble = { playEffect: (kind, o = {}) => { H.say('rumble', { strong: o.strongMagnitude || 0, weak: o.weakMagnitude || 0, ms: o.duration || 0 }); return Promise.resolve('complete'); }, reset: () => Promise.resolve('complete') };
  Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => { const L = real(); if (L.length) { if (!sees && L.some(p => p.buttons.some(b => b.pressed) || p.axes.some(a => Math.abs(a) > .5))) { sees = true; pad = null; H.say('pad'); } if (sees || !pad) return own(); } return pad ? [pad] : own(); } });
  line.addEventListener('message', e => {
    const m = e.data; if (!m || typeof m !== 'object') return;
    if (m.pad && !sees) { const first = !pad; pad = { id: 'Xbox controller, read by the app', index: 0, connected: true, mapping: 'standard', timestamp: performance.now(), axes: m.pad.a, buttons: m.pad.b.map(v => ({ value: v, pressed: v > .1, touched: v > 0 })), vibrationActuator: rumble }; if (first) log('the controller comes through the app'); }
    if ('sleep' in m) { H.asleep = m.sleep; if (m.sleep && pad) pad = { ...pad, axes: [0, 0, 0, 0], buttons: pad.buttons.map(() => ({ value: 0, pressed: false, touched: false })) }; dispatchEvent(new CustomEvent('livefree:sleep', { detail: m.sleep })); }
  });
  addEventListener('DOMContentLoaded', () => {
    log('page', location.pathname, innerWidth + 'x' + innerHeight, 'at', devicePixelRatio, navigator.userAgent); if (!/\/check\//.test(location.pathname)) return;
    // On the check page: one line with what only the app knows, and the way back to the game.
    const p = document.createElement('p'), base = [H.device, H.type && `runs as ${H.type}`, H.memory && `up to ${(H.memory / 1024).toFixed(1)} GB`, H.cores && `${H.cores} cores`, H.tv && `TV ${H.tv}`, H.window && `picture ${H.window}`].filter(Boolean).join(', ');
    p.style.cssText = 'position:fixed;left:0;right:0;bottom:0;margin:0;padding:.5vh 3vw .8vh;z-index:99;background:rgba(0,0,0,.72);color:#efe9dc;font:500 1.15vw/1.4 system-ui,sans-serif;text-align:left'; const show = t => { p.textContent = `App: ${base}${t}. Hold Y: the game`; }; show(''); document.body.append(p);
    // Does this app hand over every kind of file under its right name? One of each kind that the game is made of.
    (async () => { try { const html = await (await fetch('../game/index.html')).text(), want = { js: /javascript/, css: /css/, woff2: /font|octet/, bin: /octet|^$/, webp: /webp/, jpg: /jpeg/ }, bad = [], seen = new Set(['html']), all = [...new Set(html.match(/[\w./-]+\.(?:js|css|bin|webp|jpg|woff2)\b/g) || [])]; for (const f of all) { const k = f.split('.').pop(); if (seen.has(k)) continue; seen.add(k); const r = await fetch(new URL(f, new URL('../game/', location.href)), { method: 'GET' }), t = r.headers.get('content-type') || ''; r.body?.cancel(); if (!r.ok || !want[k].test(t)) bad.push(`${k} ${r.status} ${t || 'no kind'}`); } const s = bad.length ? `, FILES WRONG: ${bad.join(', ')}` : `, files right (${[...seen].join(' ')})`; show(s); log(s); } catch (e) { show(', FILES: ' + e.message); log('files', e); } })();
    let t = -1; setInterval(() => { const y = [...navigator.getGamepads()].some(g => g?.buttons[3]?.pressed); t = !y ? 0 : t < 0 ? t : t + 1; if (t === 12) H.say('game'); }, 100);   // the press that opened this page does not count
  });
})();
