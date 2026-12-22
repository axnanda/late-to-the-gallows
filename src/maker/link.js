// The line to Claude. The page may ask Claude through its host (`await claude.use('sample')`); outside of claude.ai there is no line and the maker works from its own catalogue.
// One rule above all: nothing is ever sent unless the player just pressed something, and one press sends at most `max` messages (the question and its repairs).
const SAY = {                                                          // what the player reads, by error code
  cancelled: '', not_granted: ['Claude is not allowed on this page, so I can only look things up. You can change that in the page\'s permissions.', 'off'], sampling_disabled: ['Claude is not available for your account here. I can still look things up.', 'off'], not_declared: ['This copy of the game has no line to Claude. I can still look things up.', 'off'], capability_disabled: ['The line to Claude is closed in this view. I can still look things up.', 'off'], capability_removed: ['This app is too old to reach Claude. I can still look things up.', 'off'],
  rate_limited: ['Too many questions for now. Give it a while, or look through what you already know.', 'wait'], session_expired: ['You have been signed out of Claude. Sign in again, then ask once more.', 'wait'], refused: ['Not that one. Ask for something else.', 'stay'], empty_completion: ['Nothing came back. Say it more simply.', 'again'], invalid_json: ['The answer came out garbled. Ask again.', 'again'], prompt_too_large: ['Too much at once. Start a new page and ask again.', 'fresh'],
  images_unavailable: ['It cannot look at pictures here. Describe it in words.', 'pics'], image_rejected: ['That picture did not go through. Take another one.', 'again'], tools_unavailable: ['The line broke. Try again.', 'tools'], upstream_error: ['The line broke. Try again.', 'again'], radio: ['The radio is off. This is what the phone knows by itself.', 'radio'], missing: ['There is no line to Claude here. I can still look things up, and what is under Make works without it.', 'off'], limit: ['That is enough back and forth for one question.', 'again'],
};
export const explain = code => { const s = SAY[code]; return s === '' ? { say: '', how: 'stop' } : s ? { say: s[0], how: s[1] } : { say: SAY.upstream_error[0], how: 'again' }; };

export function createLink({ claude = globalThis.claude, max = 4 } = {}) {
  const L = { state: claude?.use ? 'opening' : 'missing', why: claude?.use ? '' : 'missing', limits: null, busy: false, calls: 0, ready: null, last: null }; let sample = null, ticket = null;
  L.ready = (async () => { if (!claude?.use) return false; try { sample = await claude.use('sample'); } catch { sample = null; } if (!sample) { L.state = 'missing'; L.why = 'missing'; return false; } L.state = 'open'; try { L.limits = await sample.limits?.() || null; } catch { L.limits = null; } return true; })();
  Object.defineProperty(L, 'can', { get: () => L.state === 'open' || L.state === 'opening' });
  Object.defineProperty(L, 'images', { get: () => !!L.limits?.images && !L.noPics });
  // One press of a button buys one ticket; every message of that request is paid from it.
  L.begin = () => { if (L.busy) return null; L.busy = true; return ticket = { left: max, ctl: new AbortController(), done() { if (ticket === this) { ticket = null; L.busy = false; } }, stop() { this.ctl.abort(); } }; };
  // turns: [{role, content}]. Resolves {text, truncated}; rejects {code, message, text?, say, how}.
  L.send = async (t, turns, how = {}) => {
    const { onText, tools, tier = 'default', images } = how;
    const no = (code, message = '') => Promise.reject({ code, message, ...explain(code) }); if (!t || t !== ticket) return no('cancelled'); if (t.left <= 0) return no('limit'); if (L.state === 'opening') { let halt; const stop = new Promise((_, r) => t.ctl.signal.addEventListener('abort', halt = () => r({ code: 'cancelled', message: '', ...explain('cancelled') }), { once: true })); await Promise.race([L.ready, stop]); t.ctl.signal.removeEventListener('abort', halt); } if (L.state !== 'open') return no(L.why || 'missing'); if (t.ctl.signal.aborted) return no('cancelled'); t.left--; L.calls++;
    const o = { signal: t.ctl.signal, cache: false, modelTier: tier }; if (onText) o.onText = u => { if (!t.ctl.signal.aborted) onText(String(u?.text ?? '')); }; if (tools?.length && L.limits?.tools && !L.noTools) o.tools = tools.slice(0, L.limits.tools.maxCount || 4); if (images?.length) { if (!L.images) return no('images_unavailable'); o.images = images.slice(0, L.limits.images.maxCount || 1); } if (o.tools) delete o.cache;
    try { const r = await sample(turns, o); return { text: String(r?.text ?? ''), truncated: !!r?.truncated, tier: r?.modelTierApplied }; }
    catch (e) { const code = typeof e?.code === 'string' ? e.code : 'upstream_error', x = explain(code); L.last = { code, message: String(e?.message || e).slice(0, 300) }; if (x.how === 'off') { L.state = 'closed'; L.why = code; } if (x.how === 'pics') L.noPics = true; if (x.how === 'tools' && !L.noTools && t.left > 0) { L.noTools = true; return L.send(t, turns, how); } return Promise.reject({ code, message: L.last.message, text: e?.text, ...x, ...(code === 'rate_limited' && e?.reason === 'usage_limit' ? { say: 'You have used up your Claude messages for now. They come back later; what you know still works.' } : null) }); }
  };
  L.stop = () => ticket?.stop(); return L;
}

// Speaking instead of typing, where the host offers it. start() must run straight from the click.
export function createEar({ claude = globalThis.claude } = {}) {
  const E = { can: false, on: false, why: '', onText: null, onState: null }; let d = null, base = '', off = false;
  (async () => { if (!claude?.use) return; try { d = await claude.use('dictation'); } catch { d = null; } if (!d) return; E.can = true; d.onPartial(({ text }) => { if (E.on) E.onText?.(base + (text ? join(base, text) : ''), false); }); d.onFinal(({ text }) => { base += join(base, text); E.onText?.(base, true); }); d.onState(({ state, reason }) => { E.on = state !== 'idle'; if (reason === 'unavailable' || reason === 'not_granted') { E.can = false; off = true; } E.onState?.(state, reason); }); E.onState?.('idle'); })();
  const join = (a, b) => { b = String(b || ''); return !a ? b.trimStart() : /\s$/.test(a) || /^\s/.test(b) ? b : ' ' + b; };
  E.start = text => { if (!d || off) return false; base = text || ''; let p; try { p = d.start(); } catch { return false; } E.on = true; p?.catch?.(e => { E.on = false; if (e?.code === 'not_granted' || e?.code === 'unavailable') { E.can = false; E.why = 'The microphone is off for this page. Typing works.'; } else if (e?.code !== 'dismissed' && e?.code !== 'stopped') E.why = 'I could not hear you. Typing works.'; E.onState?.('idle', e?.code); }); return true; };
  E.stop = () => { E.on = false; return d?.stop?.().catch?.(() => {}); }; return E;
}
