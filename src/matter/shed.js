// The worked example of structure.js: a small board shed, 3.2 x 2.4 m, one slope of tin, a door that swings and a window with four panes.
// Use it as a pattern: posts, rails on their outside, boards on the rails, rafters on the plates, battens, tin.
import { structure } from './structure.js';
export function shed(id = 'board_shed', { w = 3.2, d = 2.4, front = 2.3, back = 1.85, color, tin = .55 } = {}) {
  const S = structure(id, { name: 'Board shed', tags: ['building', 'shed'] }), X = w / 2, Z = d / 2, R = .07, B = .101, hy = [.16, .95, 1.74], x0 = -.52, x1 = .34;      // R rails, B boards, x0..x1 the doorway
  for (const x of [-X, X]) for (const z of [-Z, Z]) S.post(x, z, -.35, z > 0 ? front : back, .1); const jamb = S.post(x0 - .05, Z, -.35, front, .1); S.post(x1 + .05, Z, -.35, front, .1); S.post(0, -Z, -.35, back, .1);
  for (const y of hy) { S.beam([-X - .09, y, -Z - R], [X + .09, y, -Z - R], [.04, .09]); for (const s of [-1, 1]) S.beam([s * (X + R), y, -Z - .05], [s * (X + R), y, Z + .05], [.04, .09]); S.beam([-X - .09, y, Z + R], [x0 - .01, y, Z + R], [.04, .09]); S.beam([x1 + .01, y, Z + R], [X + .09, y, Z + R], [.04, .09]); }
  S.beam([-X - .1, front + .045, Z], [X + .1, front + .045, Z], [.1, .09]); S.beam([-X - .1, back + .045, -Z], [X + .1, back + .045, -Z], [.1, .09]);                      // plates on the posts
  const slope = (front - back) / d, up = z => back + .09 + (z + Z) * slope; for (let i = 0; i < 5; i++) { const x = -X + i * w / 4; S.beam([x, up(-Z - .3) + .045, -Z - .3], [x, up(Z + .3) + .045, Z + .3], [.05, .095]); }
  for (let i = 0; i < 4; i++) { const z = -Z - .22 + i * (d + .44) / 3; S.beam([-X - .2, up(z) + .108, z], [X + .2, up(z) + .108, z], [.08, .025], { shape: 'plank' }); }
  const o = { out: -B, width: .16, color }, top = z => up(z) - .01; S.boards([-X - .1, -Z], [X + .1, -Z], .04, back + .08, { ...o, out: B }); S.boards([-X - .1, Z], [X + .1, Z], .04, front + .08, { ...o, holes: [{ u0: x0 + X + .1, u1: x1 + X + .1, y0: 0, y1: 1.98 }] });
  S.boards([-X, Z + .09], [-X, -Z - .09], .04, 2, { ...o, out: B, top: u => top(Z + .09 - u) }); S.boards([X, Z + .09], [X, -Z - .09], .04, 2, { ...o, top: u => top(Z + .09 - u), holes: [{ u0: .85, u1: 1.55, y0: hy[1] + .045, y1: hy[2] - .045 }] });
  S.window([X + R, (hy[1] + hy[2]) / 2, Z + .09 - 1.2], .7, hy[2] - hy[1] - .09, 90); S.door(jamb.id, [x0 + .02, Z + B], 0, x1 - x0 - .04, .07, 1.95, { color });
  S.roof([-X - .24, up(-Z - .34) + .12, -Z - .34], [w + .48, 0, 0], [0, slope * (d + .68), d + .68], { lift: .004, rust: tin }); return S.blueprint();
}
