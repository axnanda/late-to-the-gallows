// Where things sit in the van when the back doors stand open. Guns hang on the pegboard (it leans 11 degrees); small items lie on the foam tray.
import * as THREE from 'three';
export function armory(v) {
  const S = {}, add = (n, x, y, z, yaw = 0, pitch = 0, roll = 0) => { const o = new THREE.Object3D(); o.name = 'slot_' + n; o.position.set(x, y, z); o.rotation.set(pitch, yaw, roll, 'YXZ'); v.root.add(o); S[n] = o; return o; }, wall = y => -.842 + (y - 1.405) * .195, lean = .192;
  add('bolt', wall(1.655) + .062, 1.655, 1.72, 0, 0, -lean); add('m4', wall(1.50) + .075, 1.485, 2.02, 0, 0, -lean); add('smart', wall(1.50) + .075, 1.485, 1.22, 0, 0, -lean); add('at20', wall(1.195) + .085, 1.215, 1.70, 0, 0, -lean); S.rifle = S.m4;
  const top = .99; add('sidearm', .0, top + .016, 2.47, 1.0, 0, Math.PI / 2); [[-.22, 2.18], [0, 2.15], [.22, 2.15], [.44, 2.18], [-.22, 2.47], [.42, 2.47]].forEach((p, i) => add('kit' + (i + 1), p[0], top, p[1])); add('person', 1.45, 0, 3.55, .55);
  const cam = new THREE.Object3D(), tgt = new THREE.Object3D(); cam.name = 'armory camera'; cam.position.set(.52, 1.64, 4.05); tgt.position.set(-.26, 1.22, 1.7); v.root.add(cam, tgt); v.armory = { cam: { pos: cam, target: tgt }, slots: S };
}
