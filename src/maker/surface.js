// Real page content lying exactly on a rectangle of a 3D object: the four corners are projected, and the browser gets the matching matrix3d.
// The element is laid out about as large as it appears, so letters stay sharp, buttons stay buttons, and text can be typed and selected.
import * as THREE from 'three';
// corners: [top left, top right, bottom right, bottom left] in the object's own space. aspect: width / height of that rectangle.
export function createSurface(el, corners, aspect) {
  const P = corners.map(c => new THREE.Vector3(...c)), S = [0, 1, 2, 3].map(() => new THREE.Vector3()), A = [0, 1, 2, 3].map(() => [0, 0]), sf = { el, h: 0, w: 0, visible: false, quad: A, tall: 0, steady: false }; let last = '', shown = null;
  el.style.position = 'absolute'; el.style.left = el.style.top = '0'; el.style.transformOrigin = '0 0';
  // u,v in the unit square -> screen: [x, y, 1] ~ H [u, v, 1]
  function solve(q) {
    const [p0, p1, p2, p3] = q, dx1 = p1[0] - p2[0], dx2 = p3[0] - p2[0], dx3 = p0[0] - p1[0] + p2[0] - p3[0], dy1 = p1[1] - p2[1], dy2 = p3[1] - p2[1], dy3 = p0[1] - p1[1] + p2[1] - p3[1], D = dx1 * dy2 - dx2 * dy1; if (Math.abs(D) < 1e-9) return null;
    const g = (dx3 * dy2 - dx2 * dy3) / D, h = (dx1 * dy3 - dx3 * dy1) / D; return [p1[0] - p0[0] + g * p1[0], p3[0] - p0[0] + h * p3[0], p0[0], p1[1] - p0[1] + g * p1[1], p3[1] - p0[1] + h * p3[1], p0[1], g, h];
  }
  const show = v => { if (v !== shown) { shown = v; el.style.visibility = v ? 'visible' : 'hidden'; } sf.visible = v; };
  // layout size: only when it is really different, because everything on the page is laid out again
  sf.fit = (tall, force) => { tall = Math.round(tall); if (tall < 40 || !force && sf.h && Math.abs(tall - sf.h) / sf.h < .04) return false; sf.h = tall; sf.w = Math.round(tall * aspect); el.style.width = sf.w + 'px'; el.style.height = sf.h + 'px'; el.style.setProperty('--h', sf.h + 'px'); last = ''; return true; };
  sf.place = (object, camera, W, H) => {
    let ok = true; for (let i = 0; i < 4; i++) { const v = S[i].copy(P[i]).applyMatrix4(object.matrixWorld).applyMatrix4(camera.matrixWorldInverse); if (v.z > -.02) ok = false; v.applyMatrix4(camera.projectionMatrix); camera.userData.bent?.(v); /* EYES */ A[i][0] = (v.x * .5 + .5) * W; A[i][1] = (.5 - v.y * .5) * H; } if (!ok) return show(false), false;
    const tall = sf.tall = (Math.hypot(A[3][0] - A[0][0], A[3][1] - A[0][1]) + Math.hypot(A[2][0] - A[1][0], A[2][1] - A[1][1])) / 2; if (!sf.h) sf.fit(tall, true); const m = solve(A); if (!m) return show(false), false; const w = sf.w, h = sf.h, f = v => Math.abs(v) < 1e-9 ? '0' : v.toPrecision(9);
    const t = `matrix3d(${f(m[0] / w)},${f(m[3] / w)},0,${f(m[6] / w)},${f(m[1] / h)},${f(m[4] / h)},0,${f(m[7] / h)},0,0,1,0,${m[2].toFixed(2)},${m[5].toFixed(2)},0,1)`; if (t !== last) el.style.transform = last = t; show(true); return true;
  };
  sf.flat = (x, y, tall) => { sf.fit(tall, Math.abs(tall - sf.h) > 1); const t = `translate(${Math.round(x)}px,${Math.round(y)}px)`; if (t !== last) el.style.transform = last = t; show(true); };
  sf.hide = () => show(false); return sf;
}
