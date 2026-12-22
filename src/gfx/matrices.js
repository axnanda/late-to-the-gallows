// Where everything stands is worked out for each picture. three.js multiplies the matrices of all 2,900 things anew every time,
// also of a tree that has stood there for the whole mission. Here a thing that did not move since the last picture is only looked at.
import * as THREE from 'three';
const P = THREE.Object3D.prototype;
if (!P.lazyMatrices) {
  P.lazyMatrices = true; const add = P.add;
  P.add = function () { const r = add.apply(this, arguments); for (const o of arguments) if (o?.isObject3D) o.matrixWorldNeedsUpdate = true; return r; };       // hung somewhere else: its place in the world is a new one
  const moved = o => {
    const p = o.position, q = o.quaternion, s = o.scale, m = o._was ||= new Float64Array(10).fill(NaN);
    if (m[0] !== p.x || m[1] !== p.y || m[2] !== p.z || m[3] !== q._x || m[4] !== q._y || m[5] !== q._z || m[6] !== q._w || m[7] !== s.x || m[8] !== s.y || m[9] !== s.z) {
      m[0] = p.x; m[1] = p.y; m[2] = p.z; m[3] = q._x; m[4] = q._y; m[5] = q._z; m[6] = q._w; m[7] = s.x; m[8] = s.y; m[9] = s.z; o.updateMatrix();
    }
  }, place = o => { if (o.parent === null) o.matrixWorld.copy(o.matrix); else o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix); };
  P.updateMatrixWorld = function (force) {
    if (this.matrixAutoUpdate) moved(this);
    if (this.matrixWorldNeedsUpdate || force) {
      if (this.matrixWorldAutoUpdate === true) place(this);
      this.matrixWorldNeedsUpdate = false; force = true;
    }
    const c = this.children; for (let i = 0, l = c.length; i < l; i++) c[i].updateMatrixWorld(force);
  };
  // Asked for in the middle of a step (getWorldPosition and its like): worked out at once, and only what moved is marked for the picture.
  P.updateWorldMatrix = function (parents, children) {
    const up = this.parent; if (parents === true && up !== null) up.updateWorldMatrix(true, false);
    if (this.matrixAutoUpdate) moved(this); if (this.matrixWorldAutoUpdate === true) place(this);
    if (children === true) { const c = this.children; for (let i = 0, l = c.length; i < l; i++) c[i].updateWorldMatrix(false, true); }
  };
}
