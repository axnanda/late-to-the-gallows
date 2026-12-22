// Keyboard, mouse, trackpad and gamepad, read once per frame as named actions. Every action can be bound anew; bindings live in the browser.
//   is(a) held   hit(a) pressed this frame   up(a) let go   held(a) seconds down   tapped(a) let go again within .3 s
//   bindings {action: [codes]}  bind(action, code, {add})  capture(fn)  reset()  label(action)  actions [{id, name, group}]
const TABLE = [
  // id, name, group, keys, pad button
  ['fwd', 'Forward', 'Moving', ['KeyW', 'ArrowUp']], ['back', 'Back', 'Moving', ['KeyS', 'ArrowDown']], ['left', 'Left', 'Moving', ['KeyA', 'ArrowLeft']], ['right', 'Right', 'Moving', ['KeyD', 'ArrowRight']],
  ['sprint', 'Run, hold your breath when aiming', 'Moving', ['ShiftLeft', 'ShiftRight'], 10], ['crouch', 'Crouch, slide when running', 'Moving', ['KeyC'], 1], ['prone', 'Lie down', 'Moving', ['KeyZ']], ['jump', 'Jump, climb over', 'Moving', ['Space'], 0], ['leanL', 'Lean left', 'Moving', ['KeyQ']], ['leanR', 'Lean right', 'Moving', ['KeyG']],
  ['use', 'Use. Hold: choices', 'Hands', ['KeyE'], 2], ['drop', 'Put down, throw when held', 'Hands', ['Backspace']], ['self', 'Look at yourself. Hold: see to it', 'Hands', ['KeyV'], 13], ['lamp', 'Lamp', 'Hands', ['KeyF']], ['holster', 'Holster', 'Hands', ['KeyH']],
  ['aim', 'Aim', 'Weapon', ['Mouse2', 'KeyM'], 6], ['fire', 'Fire', 'Weapon', ['Mouse0', 'KeyJ'], 7], ['reload', 'Reload', 'Weapon', ['KeyR'], 2], ['primary', 'First weapon', 'Weapon', ['Digit1']], ['sidearm', 'Second weapon', 'Weapon', ['Digit2']], ['heavy', 'Third weapon', 'Weapon', ['Digit3']], ['next', 'Next weapon', 'Weapon', [], 3], ['thermal', 'Sight: next picture', 'Weapon', ['KeyK']], ['breath', 'Hold your breath', 'Weapon', ['ControlLeft'], 11],
  ['kit1', 'Kit 1', 'Kit', ['Digit4'], 12], ['kit2', 'Kit 2', 'Kit', ['Digit5'], 14], ['kit3', 'Kit 3', 'Kit', ['Digit6'], 15], ['kit4', 'Kit 4', 'Kit', ['Digit7']], ['kit5', 'Kit 5', 'Kit', ['Digit8']], ['kit6', 'Kit 6', 'Kit', ['Digit9']], ['wheel', 'Everything you carry', 'Kit', ['Tab'], 4], ['tag', 'Mark what you look at', 'Kit', ['Mouse1'], 5], ['binos', 'Glasses. Turn what you are placing', 'Kit', ['KeyB']], ['map', 'Map', 'Kit', ['KeyN'], 8], ['phone', 'Phone or notebook', 'Kit', ['KeyP']], ['ask', 'Ask', 'Kit', ['KeyT']], ['dark', 'Go dark', 'Kit', ['KeyX']],
  ['lights', 'Head lamps of a car', 'Driving', ['KeyL']], ['horn', 'Horn', 'Driving', ['KeyH']], ['pause', 'Stop', 'Game', ['Escape'], 9], ['ok', 'Yes', 'Game', ['Enter']],
];
const PADNAME = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'L3', 'R3', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right'], KEYNAME = { Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Right Shift', ControlLeft: 'Ctrl', AltLeft: 'Alt', MetaLeft: 'Cmd', Escape: 'Esc', Backspace: 'Backspace', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Mouse0: 'Left mouse', Mouse1: 'Middle mouse', Mouse2: 'Right mouse', Mouse3: 'Mouse 4', Mouse4: 'Mouse 5', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\' };
const TOGGLES = new Set(['KeyM']), STORE = 'livefree.keys', clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const keyName = c => KEYNAME[c] || c.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ');

// ---- how a stick feels: round dead zone, slow and exact near the middle, quick at the rim. Pure, so it can be drawn as a curve.
export const stick = (x, y, { dead = .12, rim = .96, bend = 1.9, mix = .72 } = {}, out = { x: 0, y: 0, m: 0 }) => { const l = Math.hypot(x, y); if (l <= dead) { out.x = out.y = out.m = 0; return out; } const m = clamp((l - dead) / (rim - dead), 0, 1), k = (1 - mix) * m + mix * m ** (1 + bend); out.x = x / l * k; out.y = y / l * k; out.m = m; return out; };
// The turning speed of the right stick in rad/s. boost grows while the stick is held at the rim (fast turns), assist (0..1) slows the view on a target.
export const padTurn = (st, s, dt, { speed = 1, zoom = 1, assist = 0, aiming = 0 } = {}, out = { x: 0, y: 0 }) => { s.rim = st.m > .97 && !aiming ? Math.min(1, (s.rim || 0) + dt / .45) : Math.max(0, (s.rim || 0) - dt / .12); const z = zoom, f = (1 - .55 * assist) * speed; out.x = st.x * (2.5 + 2.3 * s.rim * s.rim) * (aiming ? .62 : 1) * z * f; out.y = st.y * 1.75 * (aiming ? .62 : 1) * z * f; return out; };

export function createInput(canvas) {
  const down = new Map(), hit = new Set(), let_ = new Set(), taps = new Set(), S = {}, padS = {}, stL = {}, stR = {}, turn = {}; let mx = 0, my = 0, wheel = 0, wheelAcc = 0, wheelT = 0, padOld = {}, on = true, clock = 0, grab = null, codes = new Map(), pad = {}; const arrow = {}, ar = { x: 0, y: 0 };
  const now = () => clock * 1000, refused = () => { inp.free = true; };   // no mouse capture here: then the mouse looks around without it
  let latch = false, aimAt = 0;                                                // a toggle key (M): tap to keep aiming, tap again to stop, or hold it
  const inp = {
    move: { x: 0, y: 0 }, look: { x: 0, y: 0 }, fire: false, aim: false, throttle: 0, steer: 0, pad: false, locked: false, free: false, wheel: 0, now: {}, sensitivity: 1, invert: false, nearUse: false,
    settings: S, assist: 0, zoom: 1, trigger: 0,                               // assist, zoom: written by player.js. settings: padSpeed, padAssist, trackpad, holdAim
    actions: TABLE.map(([id, name, group, , p]) => ({ id, name, group, pad: p === undefined ? '' : PADNAME[p] })), bindings: {},
    is: a => !!inp.now[a], hit: a => hit.has(a), up: a => let_.has(a), tapped: a => taps.has(a), held: a => { const t = down.get(a) ?? (padOld[a] ? padS['t' + a] : undefined); return t === undefined ? 0 : (now() - t) / 1000; },
    use(a) { hit.delete(a); }, press: a => press(a), release: a => rel(a),    // use: somebody has dealt with it, the others should not see it any more
    lock() { try { const p = canvas.requestPointerLock?.({ unadjustedMovement: !S.trackpad }); p?.catch?.(() => canvas.requestPointerLock?.()?.catch?.(refused)); } catch { refused(); } },
    unlock() { document.exitPointerLock?.(); }, enable(v) { on = v; if (!v) { latch = false; down.clear(); hit.clear(); taps.clear(); } },
    bind(action, code, { add = false } = {}) { const b = inp.bindings; if (!(action in b)) return false; if (code) for (const a in b) if (a !== action && group(a) === group(action) || code.startsWith('Mouse')) b[a] = b[a].filter(c => c !== code); b[action] = code ? add ? [...new Set([...b[action], code])] : [code, ...b[action].slice(1).filter(c => c !== code)] : []; index(); save(); return true; },
    capture(f) { grab = f; }, reset() { for (const [id, , , k] of TABLE) inp.bindings[id] = k.slice(); index(); save(); },
    label: a => { if (inp.pad) { const t = TABLE.find(r => r[0] === a); return t?.[4] === undefined ? '' : PADNAME[t[4]]; } const c = inp.bindings[a]?.[0]; return c ? keyName(c) : ''; },
  };
  const group = a => { const g = TABLE.find(r => r[0] === a)?.[2]; return g === 'Driving' ? 'd' : 'f'; };
  const index = () => { codes = new Map(); for (const a in inp.bindings) for (const c of inp.bindings[a]) { const l = codes.get(c); if (l) l.push(a); else codes.set(c, [a]); } pad = {}; for (const [id, , , , p] of TABLE) if (p !== undefined) (pad[p] ||= []).push(id); };
  const save = () => { try { const d = {}; for (const [id, , , k] of TABLE) if (String(k) !== String(inp.bindings[id])) d[id] = inp.bindings[id]; localStorage.setItem(STORE, JSON.stringify(d)); } catch { /* private window */ } };
  for (const [id, , , k] of TABLE) inp.bindings[id] = k.slice(); try { const d = JSON.parse(localStorage.getItem(STORE) || '{}'); for (const a in d) if (inp.bindings[a] && Array.isArray(d[a])) inp.bindings[a] = d[a].filter(c => typeof c === 'string').slice(0, 4); } catch { /* old or broken */ } index();
  const press = a => { if (!down.has(a)) { hit.add(a); down.set(a, now()); } }, rel = a => { const t = down.get(a); if (t !== undefined) { down.delete(a); let_.add(a); if (now() - t < 300) taps.add(a); } };
  const code = (c, d) => { if (S.trackpad && c.startsWith('Arrow')) { arrow[c] = d ? 1 : 0; return true; } const l = codes.get(c); if (l) for (const a of l) { if (a === 'aim' && TOGGLES.has(c) && !S.holdAim) { if (d) { if (latch) { latch = false; rel('aim'); } else { latch = true; aimAt = now(); press('aim'); } } else if (latch && now() - aimAt > 320) { latch = false; rel('aim'); } continue; } if (d) { if (latch && (a === 'use' || a === 'map' || a === 'binos')) { latch = false; rel('aim'); } press(a); } else rel(a); } return !!l; };
  const typing = e => /^(TEXTAREA|INPUT|SELECT)$/.test(e.target?.tagName || '');
  addEventListener('keydown', e => { if (grab) { e.preventDefault(); e.stopImmediatePropagation(); const f = grab; grab = null; f(e.code === 'Escape' ? null : e.code); return; } if (!on || typing(e) || !codes.has(e.code)) return; if (!e.metaKey && (e.code !== 'Escape')) e.preventDefault(); if (e.repeat || e.metaKey) return; code(e.code, true); });
  addEventListener('keyup', e => { if (e.key === 'Meta') { for (const a of [...down.keys()]) rel(a); return; } code(e.code, false); });          // macOS never tells of keys let go while Command is down
  addEventListener('blur', () => { latch = false; for (const a of [...down.keys()]) rel(a); });
  let drag = false;
  canvas.addEventListener('pointerdown', e => { if (grab) { e.preventDefault(); const f = grab; grab = null; f('Mouse' + e.button); return; } if (!on) return; if (e.pointerType === 'mouse' && !inp.locked) inp.lock(); drag = true; if (e.button === 1) e.preventDefault(); if (e.button === 0 && !(inp.locked || inp.free || e.pointerType !== 'mouse')) return; if (e.button === 2) latch = false; code('Mouse' + e.button, true); });
  addEventListener('pointerup', e => { drag = false; code('Mouse' + e.button, false); });
  addEventListener('pointermove', e => { if (on && (inp.locked || inp.free || drag)) { let x = e.movementX || 0, y = e.movementY || 0; if (Math.abs(x) > 400 || Math.abs(y) > 400) return; mx += x; my += y; } });      // some browsers send one wild jump after the capture
  // A wheel sends one big step, a trackpad a long tail of tiny ones: both come out as single clicks.
  addEventListener('wheel', e => { if (!on) return; if (e.ctrlKey) { e.preventDefault(); return; } const t = performance.now(), d = e.deltaMode ? e.deltaY * 30 : e.deltaY; if (t - wheelT > 220 || Math.sign(d) !== Math.sign(wheelAcc)) wheelAcc = 0; wheelT = t; if (Math.abs(d) >= 80) { wheel += Math.sign(d); wheelAcc = 0; return; } const was = wheelAcc; wheelAcc += d; const st = S.trackpad ? 90 : 60; if (Math.floor(Math.abs(wheelAcc) / st) > Math.floor(Math.abs(was) / st)) wheel += Math.sign(d); }, { passive: false });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('pointerlockchange', () => { inp.locked = document.pointerLockElement === canvas; if (inp.locked) inp.free = false; if (!inp.locked) inp.onUnlock?.(); });

  inp.poll = dt => {
    clock += dt; const N = inp.now = {}; for (const a of down.keys()) N[a] = true; const own = a => N[a] ? 1 : 0;
    let x = own('right') - own('left'), y = own('fwd') - own('back'), lx = mx * .0021, ly = my * .0021, thr = y, st = x; mx = my = 0; inp.wheel = wheel; wheel = 0; inp.trigger = 0;
    // Trackpads go quiet while keys are held (the palm guard): with `trackpad` on, the arrow keys turn the view as well, slowly at first.
    if (S.trackpad) { const ax = (arrow.ArrowRight || 0) - (arrow.ArrowLeft || 0), ay = (arrow.ArrowDown || 0) - (arrow.ArrowUp || 0), f = (v, o) => v ? clamp(o + v * dt * 3.2, -1, 1) * (v * o < 0 ? 0 : 1) : 0; ar.x = f(ax, ar.x); ar.y = f(ay, ar.y); lx += ar.x * Math.abs(ar.x) * 2.6 * dt * (inp.aim ? .4 : 1) * inp.zoom; ly += ar.y * Math.abs(ar.y) * 1.7 * dt * (inp.aim ? .4 : 1) * inp.zoom; }
    let p = null; try { for (const g of navigator.getGamepads?.() || []) if (g?.connected && g.buttons.length >= 12) { p = g; break; } } catch { /* blocked in some frames */ }
    if (p) {
      const b = i => (p.buttons[i]?.value || 0) > .35 || p.buttons[i]?.pressed; stick(p.axes[0] || 0, p.axes[1] || 0, { dead: .16, bend: .3, mix: .4 }, stL); stick(p.axes[2] || 0, p.axes[3] || 0, undefined, stR);
      if (stL.m) { x = stL.x; y = -stL.y; st = stL.x; } padTurn(stR, padS, dt, { speed: S.padSpeed ?? 1, zoom: inp.zoom, assist: inp.assist * (S.padAssist ?? 1), aiming: b(6) ? 1 : 0 }, turn); lx += turn.x * dt / (inp.sensitivity || 1); ly += turn.y * dt / (inp.sensitivity || 1);
      const n = {}; for (const i in pad) if (b(+i)) for (const a of pad[i]) n[a] = true; for (const a in n) { N[a] = true; if (!padOld[a]) { hit.add(a); padS['t' + a] = now(); } } for (const a in padOld) if (!n[a]) { let_.add(a); if (now() - padS['t' + a] < 300) taps.add(a); }
      if (b(6) || b(7)) thr = (p.buttons[7]?.value || 0) - (p.buttons[6]?.value || 0); inp.trigger = p.buttons[7]?.value || 0; if (stL.m || stR.m || Object.keys(n).length) inp.pad = true; padOld = n;
    }
    if (down.size && !p) inp.pad = false;
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    inp.move.x = x; inp.move.y = y; inp.look.x = lx * inp.sensitivity; inp.look.y = ly * inp.sensitivity * (inp.invert ? -1 : 1); inp.throttle = thr; inp.steer = st; inp.fire = !!N.fire; inp.aim = !!N.aim;
  };
  inp.rumble = (k = .5, ms = 90) => { try { for (const g of navigator.getGamepads?.() || []) if (g?.connected) g.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: clamp(k, 0, 1), weakMagnitude: clamp(k * .7, 0, 1) }); } catch { /* not there */ } };
  inp.flush = () => { hit.clear(); let_.clear(); taps.clear(); };
  return inp;
}
