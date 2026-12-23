// Lamps. The scene holds four point lamps and two spot lamps, always, because their number is part of every shader.
// Everything that glows asks for a handle; the handles that matter most where the camera stands get the real lamps.
import * as THREE from 'three';

let last = null;
const V3 = THREE.Vector3, v = new V3(), w = new V3(), sph = new THREE.Sphere();
const colour = (c, out) => c?.isColor ? out.copy(c) : Array.isArray(c) ? out.setRGB(c[0], c[1], c[2]) : c && typeof c === 'object' ? out.setRGB(c.r, c.g, c.b) : out.set(c ?? 0xffffff);

export function createLamps(scene, camera, { points = 4, spots = 2, shadows = 0 } = {}) {
  const all = new Set(), P = [], S = [], fr = new THREE.Frustum(), pm = new THREE.Matrix4(), foreign = new Set(); let lit = 0;
  for (let i = 0; i < points; i++) { const l = new THREE.PointLight(0xffffff, 0, 10, 2); l.name = 'lamp' + i; l.userData.pool = true; P.push({ l, h: null }); scene.add(l); }
  for (let i = 0; i < spots; i++) { const l = new THREE.SpotLight(0xffffff, 0, 30, .5, .6, 2); l.name = 'spot' + i; l.userData.pool = true; if (i < shadows) { l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.autoUpdate = false; } S.push({ l, h: null }); scene.add(l, l.target); }

  class Lamp {
    constructor(o) { this.kind = 'point'; this.x = this.y = this.z = 0; this.colour = new THREE.Color(1, 1, 1); this.power = 0; this.reach = 10; this.decay = 2; this.dir = new V3(0, -1, 0); this.angle = .5; this.soft = .6; this.time = 0; this.left = 0; this.shadow = false; this.on = true; this.flicker = 0; this.rank = 0; this.real = null; this.src = null; this.set(o); this.left = this.time; }
    set(o) {
      for (const k in o) { const a = o[k]; if (a === undefined) continue; if (k === 'colour' || k === 'color') colour(a, this.colour); else if (k === 'dir') { if (Array.isArray(a)) this.dir.fromArray(a); else this.dir.copy(a); this.dir.normalize(); } else if (k === 'pos') { if (Array.isArray(a)) [this.x, this.y, this.z] = a; else { this.x = a.x; this.y = a.y; this.z = a.z; } } else if (k === 'time') { this.time = this.left = a; } else this[k] = a; }
      return this;
    }
    free() { all.delete(this); this.power = 0; }
    // candela now: what the caller asked for, faded over its life and made to dance when it is fire
    now(t) { let p = this.on ? this.power : 0; if (this.time > 0 && !this.once) p *= Math.max(0, this.left / this.time) ** 1.5; if (this.flicker && p) { const s = this.x * 7.1 + this.z * 3.3; p *= 1 + this.flicker * (.5 * Math.sin(t * 11.3 + s) + .3 * Math.sin(t * 23.7 + s * 2.1) + .2 * Math.sin(t * 41.1 + s * .7)); } return p; }
  }
  // Lamps other modules still make themselves: keep them out of the shaders and mirror them.
  function adopt(l) {
    if (l.userData.pool || foreign.has(l) || !(l.isPointLight || l.isSpotLight)) return; foreign.add(l); l.layers.mask = 0; l.castShadow = false;
    const h = new Lamp({ kind: l.isSpotLight ? 'spot' : 'point' }); h.src = l; all.add(h);
  }
  // A lamp added anywhere, at any time, is caught before it can change the shaders.
  for (const C of [THREE.PointLight, THREE.SpotLight]) { const base = THREE.Object3D.prototype.dispatchEvent; C.prototype.dispatchEvent = function (e) { if (e.type === 'added') last?.adopt(this); return base.call(this, e); }; }
  function mirror(h) {
    const l = h.src; let q = l, seen = true; while (q) { if (!q.visible) seen = false; if (!q.parent && q !== scene) seen = false; q = q.parent; }
    if (!seen || !(l.intensity > 0)) { h.power = 0; return; }
    l.updateWorldMatrix(true, false); v.setFromMatrixPosition(l.matrixWorld); h.x = v.x; h.y = v.y; h.z = v.z; h.colour.copy(l.color); h.power = l.intensity; h.reach = l.distance || 200; h.decay = l.decay;
    if (l.isSpotLight) { l.target.updateWorldMatrix(true, false); w.setFromMatrixPosition(l.target.matrixWorld).sub(v).normalize(); h.dir.copy(w); h.angle = l.angle; h.soft = l.penumbra; h.shadow = l.userData.shadow ?? true; }
  }
  // FILM: at night a lamp stands far above its true strength against the moon, because the picture's eye opens only so far. By day that made a torch three times as strong as the sun and burnt white patches into the grass. So a beam keeps its place among the light round it:
  // full strength in the dark (.045 and less on the scale of light.js: sun and sky at ten in the morning 2.9, sunset .5, a barn by day .08), and above that weaker by as much as it is lighter there. Looked up four times a second, where the beam falls.
  const beamK = h => { if (h.once || h.reach < 12 || !api.around) return 1; /* the small lamp in the van stays as it is */ if (!(h.look-- > 0)) { h.look = 14; const k = Math.min(1, .045 / Math.max(api.around(h.x + h.dir.x * 4, h.y + h.dir.y * 4 + .3, h.z + h.dir.z * 4), 1e-3)); h.dim = h.dim === undefined ? k : h.dim + (k - h.dim) * .5; } return h.dim; };
  const bright = (h, t) => { // how much this lamp adds to what the camera sees
    h.cd = h.now(t); if (h.cd > 0 && h.kind === 'spot') h.cd *= beamK(h); if (h.cd <= 0) return h.rank = 0; const d = Math.hypot(h.x - camera.position.x, h.y - camera.position.y, h.z - camera.position.z); sph.center.set(h.x, h.y, h.z); sph.radius = h.reach; if (!fr.intersectsSphere(sph)) return h.rank = 0;
    return h.rank = h.cd * (h.kind === 'spot' ? 1.6 : 1) * (.3 * h.colour.r + .6 * h.colour.g + .1 * h.colour.b + .15) / (1 + (Math.max(0, d - h.reach * .35)) ** 2 * .06) * (h.real ? 1.35 : 1); };
  const best = { point: [], spot: [] }, byRank = (a, b) => b.rank - a.rank;
  function give(slots, list) {
    list.sort(byRank); for (const s of slots) if (s.h && !(list.indexOf(s.h) >= 0 && list.indexOf(s.h) < slots.length)) { s.h.real = null; s.h = null; s.l.intensity = 0; }
    for (let i = 0; i < list.length && i < slots.length; i++) { const h = list[i]; if (h.real) continue; let s = null; for (const q of slots) if (!q.h && (!s || (h.shadow && q.l.castShadow))) s = q; if (s) { s.h = h; h.real = s; } }
    for (const s of slots) { const h = s.h, l = s.l; if (!h) continue; lit++; l.position.set(h.x, h.y, h.z); l.color.copy(h.colour); l.intensity = h.cd; l.distance = h.reach; l.decay = h.decay; if (l.isSpotLight) { l.angle = Math.min(1.5, h.angle); l.penumbra = h.soft; l.target.position.copy(l.position).add(h.dir); } }
  }
  const api = {
    points: P, spots: S, all, adopt, get lit() { return lit; },
    light(o) { const h = new Lamp(o); all.add(h); return h; },
    update(dt, t) {
      if (!all.size && !lit) return; /* one more round after the last lamp has gone: it empties the slots */ camera.updateMatrixWorld(); pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(pm, camera.coordinateSystem, camera.reversedDepth); best.point.length = best.spot.length = 0; lit = 0;
      for (const h of all) { if (h.src) mirror(h); if (api.off) continue; if (h.once) { /* EFFECTS: a flash: whole in one picture, then gone */ if (h.shown && (h.left -= dt) <= 0) { h.free(); continue; } h.shown = true; } else if (h.time > 0 && (h.left -= dt) <= 0) { h.free(); continue; } if (bright(h, t) > 0) (h.kind === 'spot' ? best.spot : best.point).push(h); }
      give(P, best.point); give(S, best.spot);
    },
    // How brightly the lamps light one place, in the same units as the sun (which is about 10): for eyes and cameras.
    at(x, y, z) { let s = 0; for (const h of all) { if (!(h.cd > 0)) continue; const dx = x - h.x, dy = y - h.y, dz = z - h.z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > h.reach * h.reach) continue; let k = 1; if (h.kind === 'spot') { const d = Math.sqrt(d2) || 1, c = (dx * h.dir.x + dy * h.dir.y + dz * h.dir.z) / d, a = Math.cos(h.angle); if (c < a) continue; k = Math.min(1, (c - a) / Math.max(1e-3, Math.cos(h.angle * (1 - h.soft)) - a)); } s += h.cd * k * (.2 * h.colour.r + .7 * h.colour.g + .1 * h.colour.b) / Math.max(.25, d2); } return s; },
  };
  last = api; return api;
}
