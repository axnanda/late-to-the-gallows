// Your light: F. A small lamp on the brow, or the torch taped to the gun when one is fitted and the gun is up. You see them, they see you (the brain reads P.lamp.on; care.js asks ctx.lampOn).
import * as THREE from 'three';
export function createLamp(P, ctx) {
  const dir = new THREE.Vector3(0, 0, -1), at = new THREE.Vector3(), a = new THREE.Vector3(), L = { on: false, gun: false, k: 0 }; let light = null; P.lamp = L; ctx.lampOn = false;
  const set = on => { L.on = !!on; ctx.lampOn = L.on; }, put = () => { if (light) { light.free(); light = null; } };
  L.set = on => { if (on !== L.on) { set(on); ctx.audio?.play?.('click', { gain: .5 }); ctx.events?.emit?.('lamp', { on: L.on }); } };
  L.reset = () => { set(false); L.k = 0; put(); };
  L.step = (dt, pressed) => {
    if (pressed && P.alive) L.set(!L.on); L.k += ((L.on ? 1 : 0) - L.k) * (1 - Math.exp(-30 * dt)); if (L.k < .02) { put(); return; }
    const c = ctx.eyes || ctx.camera, torch = P.gun?.userData?.lampAt || P.gun?.userData?.sockets?.torch; L.gun = !!(torch && P.aim > .3 && !P.vehicle); a.copy(P.camDir); if (dir.dot(a) < .3) dir.copy(a); else dir.lerp(a, 1 - Math.exp(-13 * dt)).normalize();            // the beam comes after the eyes
    if (L.gun) torch.getWorldPosition(at); else { at.copy(P.eyeAt || c.position); at.y += .09; at.addScaledVector(dir, .1); }
    const o = { x: at.x, y: at.y, z: at.z, dir, power: 420 * L.k, angle: L.gun ? .3 : .52, soft: .85, reach: 60 }; if (light) light.set(o); else light = ctx.gfx?.light?.({ kind: 'spot', colour: 0xfff0dc, shadow: false, ...o }) || null;
  };
  return L;
}
