// One set of actions, four ways to press them: gamepad, keyboard, mouse, touch.
const keys = new Set(), hits = new Set();
export const input = {
  device:matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys', x:0, y:0, roll:0, thr:0, fire:false, lasso:false, boost:false, drift:false,
  mx:0, my:0, mouseActive:false, touch:{ on:false, x:0, y:0, b:{} }, prev:{}, now:{}, bot:null,
};
const MAP = { KeyW:'thrUp', KeyS:'thrDn', KeyA:'rollL', KeyD:'rollR', ArrowUp:'up', ArrowDown:'down', ArrowLeft:'left', ArrowRight:'right',
  ShiftLeft:'boost', ShiftRight:'boost', Space:'drift', KeyE:'use', Enter:'ok', KeyF:'lasso', KeyZ:'fire', KeyR:'next', Tab:'next', KeyC:'cam',
  Digit1:'pip1', Digit2:'pip2', Digit3:'pip3', Escape:'pause', KeyP:'pause', Backspace:'back', KeyM:'log' };
const PAD = ['ok','back','next','cam','lasso','boost','driftB','fireB','log','pause','','','dup','ddown','dleft','dright'];

addEventListener('keydown', e => {
  const a = MAP[e.code]; if (!a) return;
  if (['Tab','Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Backspace'].includes(e.code)) e.preventDefault();
  if (!e.repeat) hits.add(a); keys.add(a); input.device = 'keys';
});
addEventListener('keyup', e => { const a = MAP[e.code]; if (a) keys.delete(a); });
addEventListener('blur', () => { keys.clear(); mouse.l = mouse.r = false; });
const mouse = { l:false, r:false };
addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return;
  const w = innerWidth, h = innerHeight, k = Math.min(w,h) * .42;
  input.mx = Math.max(-1, Math.min(1, (e.clientX - w/2) / k)); input.my = Math.max(-1, Math.min(1, (e.clientY - h/2) / k));
  if (Math.abs(e.movementX) + Math.abs(e.movementY) > 1) { input.mouseActive = true; if (input.device === 'pad') input.device = 'keys'; } });
addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') { if (e.button === 0) mouse.l = true; if (e.button === 2) mouse.r = true; input.mouseActive = true; } else { input.touch.on = true; input.device = 'touch'; } });
addEventListener('pointerup', e => { if (e.pointerType === 'mouse') { if (e.button === 0) mouse.l = false; if (e.button === 2) mouse.r = false; } });
addEventListener('contextmenu', e => e.preventDefault());

const dz = v => Math.abs(v) < .16 ? 0 : Math.sign(v) * (Math.abs(v) - .16) / .84;
const curve = v => v * (.55 + .45 * Math.abs(v));
function readPad(){ try { for (const p of navigator.getGamepads?.() || []) if (p && p.connected && p.buttons.length >= 12) return p; } catch {} return null; }

let rep = 0, held = '';
export function poll(dt){
  const n = {}, p = readPad();
  for (const a of keys) n[a] = true;
  let x = 0, y = 0, roll = 0, thr = 0;
  if (keys.has('left')) x -= 1; if (keys.has('right')) x += 1; if (keys.has('up')) y -= 1; if (keys.has('down')) y += 1;
  if (!x && !y && input.mouseActive && input.device === 'keys') { const d = Math.hypot(input.mx, input.my); if (d > .06) { x = curve(input.mx); y = curve(input.my); } }
  if (keys.has('rollL')) roll -= 1; if (keys.has('rollR')) roll += 1; if (keys.has('thrUp')) thr += 1; if (keys.has('thrDn')) thr -= 1;
  let sx = 0, sy = 0;
  if (p) {
    const b = i => p.buttons[i] && (p.buttons[i].pressed || p.buttons[i].value > .35);
    PAD.forEach((a,i) => { if (a && b(i)) n[a] = true; });
    if (b(0)) n.use = true; if (n.driftB) n.drift = true; if (n.fireB) n.fire = true;
    if (n.dleft) n.pip1 = true; if (n.dup) n.pip2 = true; if (n.dright) n.pip3 = true;
    sx = dz(p.axes[0] || 0); sy = dz(p.axes[1] || 0);
    if (sx || sy) { x = curve(sx); y = curve(sy); }
    const rx = dz(p.axes[2] || 0), ry = dz(p.axes[3] || 0); if (rx) roll = rx; if (ry) thr = -ry;
    if (sx || sy || rx || ry || p.buttons.some(q => q.pressed)) input.device = 'pad';
  }
  const t = input.touch; if (t.on && input.device === 'touch') { x = curve(t.x); y = curve(t.y); for (const k in t.b) if (t.b[k]) n[k] = true; }
  if (mouse.l) n.fire = true; if (mouse.r) n.lasso = true;
  // menu direction, with repeat
  let dir = ''; if (n.up || n.dup || sy < -.5) dir = 'up'; else if (n.down || n.ddown || sy > .5) dir = 'down'; else if (n.left || n.dleft || sx < -.5) dir = 'left'; else if (n.right || n.dright || sx > .5) dir = 'right';
  input.nav = ''; if (dir !== held) { held = dir; rep = .38; input.nav = dir; } else if (dir) { rep -= dt; if (rep <= 0) { rep = .12; input.nav = dir; } }
  for (const a of hits) n[a] = true; hits.clear();
  input.prev = input.now; input.now = n;
  Object.assign(input, { x, y, roll, thr, fire:!!n.fire, lasso:!!n.lasso, boost:!!n.boost, drift:!!n.drift });
  if (input.bot) input.bot(input);
}
export const pressed = a => !!input.now[a] && !input.prev[a];
export const down = a => !!input.now[a];
export function rumble(s = .5, w = .5, ms = 120){ try { readPad()?.vibrationActuator?.playEffect?.('dual-rumble', { duration:ms, strongMagnitude:s, weakMagnitude:w }); } catch {} }
const NAMES = {
  pad:{ use:'A', ok:'A', back:'B', next:'X', cam:'Y', lasso:'LB', boost:'RB', drift:'LT', fire:'RT', pause:'Menu', log:'View', pips:'D-pad', steer:'Left stick', thr:'Right stick' },
  keys:{ use:'E', ok:'Enter', back:'Backspace', next:'R', cam:'C', lasso:'F or right mouse', boost:'Shift', drift:'Space', fire:'Z or left mouse', pause:'Esc', log:'M', pips:'1 2 3', steer:'Mouse or arrows', thr:'W and S' },
  touch:{ use:'Use', ok:'Tap', back:'Back', next:'Next', cam:'View', lasso:'Line', boost:'Boost', drift:'Drift', fire:'Fire', pause:'Pause', log:'Log', pips:'', steer:'Left thumb', thr:'' },
};
export const label = a => NAMES[input.device][a] || a;
