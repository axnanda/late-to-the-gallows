// Last touch on every blueprint: which parts are indoors ('in'), dry brown wood ('dry'), boards grey outside and brown inside ('face'), small things ('fine'), and irons that are not all the same orange.
import { V, Q, qmul, qrot, qeuler } from '../../src/matter/math.js';
// Rooms in the place's own metres: box, k = light through the cracks, open = [x, y, z, nx, ny, nz, area] doors, windows, holes (normal points out). sound = word for AUDIO.
export const ROOMS = {
  tow: [{ box: [-1.9, 0, -2.4, 1.9, 3.15, 2.4], k: .05, roof: [2.12, 3.18], sound: 'shed', open: [[0, 1, 2.4, 0, 0, 1, 4.2], [1.2, 2.1, 0, .6, .8, 0, 4], [-.7, 1.4, -2.4, 0, 0, -1, .35], [-1.9, 1.3, .9, -1, 0, 0, .45], [1.8, .6, .9, 1, 0, 0, .9]] }],
  camp: [{ box: [-2.5, .34, -2, 2.5, 3.7, 2], k: .11, roof: [2.44, 3.78], sound: 'cabin', open: [[-1.2, 1.68, 2, 0, 0, 1, .42], [-2.5, 1.65, .1, -1, 0, 0, .55], [1.05, 1.73, -2, 0, 0, -1, .24], [.95, .36, 2, 0, 0, 1, .06]] }, { box: [-9.6, 0, 5.4, -8.4, 2.3, 6.6], k: .05, open: [] }],
  sugar: [{ box: [-2.75, .4, -3.9, 2.75, 4.55, 3.9], k: .045, roof: [2.77, 4.6], sound: 'house', open: [[-.6, 1.4, 3.9, 0, 0, 1, 2.6], [0, 4.7, 0, 0, 1, 0, 2.6], [0, 3.5, 3.9, 0, 0, 1, .3], [2.75, 1.8, -2.4, 1, 0, 0, .5], [-2.75, 1.8, 2, -1, 0, 0, .5], [-2.75, 1.8, -1.5, -1, 0, 0, .5]] }],
  landing: [{ thing: 'chip_van', box: [6.78, 1.18, -4.7, 9.22, 3.5, 4.7], k: .025, sound: 'trailer', open: [[8.55, 2.35, 4.7, 0, 0, 1, 2.2], [9.24, 2.4, 1.76, 1, 0, 0, 1.6]] }],
  tower: [{ box: [-1.45, 12.14, -1.45, 1.45, 14.1, 1.45], k: .1, sound: 'tower', open: [[0, 13.6, 1.45, 0, 0, 1, 2.2], [0, 13.6, -1.45, 0, 0, -1, 2.2], [1.45, 13.6, 0, 1, 0, 0, 2.2], [-1.45, 13.6, 0, -1, 0, 0, 2.2]] }],
  bridge: [{ box: [-2.55, 0, -8.1, 2.55, 5.3, 8.1], k: .05, roof: [3.72, 5.38], sound: 'barn', open: [[0, 1.8, 8.1, 0, 0, 1, 15], [0, 1.8, -8.1, 0, 0, -1, 15], [-2.55, 1.85, .2, -1, 0, 0, 1.9], [2.55, .6, -2.8, 1, 0, 0, 1.4], [-2.55, 3.4, 0, -1, 0, 0, 5], [2.55, 3.4, 0, 1, 0, 0, 5]] }],
  culvert1: [{ box: [-4.4, -2.6, -.6, 4.4, -.45, .6], k: .0, sound: 'culvert', open: [[4.4, -1.6, 0, 1, 0, 0, 1.6], [-4.4, -1.6, 0, -1, 0, 0, 1.6]] }], culvert2: [{ box: [-5, -2.6, -.9, 5, -.7, .9], k: 0, sound: 'culvert', open: [[5, -1.6, 0, 1, 0, 0, 1.8], [-5, -1.6, 0, -1, 0, 0, 1.8]] }] };
const STONE = ['#c4c1ba', '#b3b1ac', '#a8a49b', '#bdb8ad', '#9fa09f'];
const IRON = ['#a7a9ae', '#8f9298', '#9b968f', '#7f8288', '#b0aca4'], WOODS = new Set(['wood', 'pine', 'greenwood', 'plywood']);
export function style(bp, place, at, yaw) {
  const R = ROOMS[place] || [], q1 = qeuler(Q(), [0, yaw || 0, 0]), inn = (b, x, y, z, m = 0) => x > b[0] - m && x < b[3] + m && y > b[1] - m && y < b[4] + m && z > b[2] - m && z < b[5] + m; let n = 0;
  for (const p of bp.parts) {
    n++; const big = Math.max(...p.size), tags = new Set(p.tags || []), q = p.q ? Q(...p.q) : qeuler(Q(), p.rot || [0, 0, 0]), v = qrot(V(), q1, V(...p.at)); v.x += at[0]; v.y += at[1]; v.z += at[2];
    if (p.mat === 'painted' && p.rust) p.rust = +(p.rust < .35 ? p.rust * .35 : p.rust * .72).toFixed(3); if (p.mat === 'iron' && !p.color) p.color = IRON[(n * 7 + (big * 100 | 0)) % 5]; if (p.mat === 'stone' && !p.color) p.color = STONE[(n * 5 + (big * 90 | 0)) % 5]; if (p.mat === 'tar') p.color = '#82868c'; if (big < .17) tags.add('fine');
    for (const r of R) { const b = r.box; if (r.sound === 'culvert') continue; if (WOODS.has(p.mat) && !p.color) { const w = qrot(V(), qmul(Q(), q1, q), V(0, 0, .2)), thinZ = p.size[2] < .04 && p.size[0] > .05 && p.size[1] > .05, ahead = inn(b, v.x + w.x, v.y + w.y, v.z + w.z), here = inn(b, v.x, v.y, v.z, -.02); if (thinZ && ahead && !here) tags.add('face'); else if (inn(b, v.x, v.y, v.z, .1) && !(thinZ && !here)) tags.add('dry'); } else if (WOODS.has(p.mat) && p.color && p.size[2] < .04) { const w = qrot(V(), qmul(Q(), q1, q), V(0, 0, .2)); if (inn(b, v.x + w.x, v.y + w.y, v.z + w.z) && !inn(b, v.x, v.y, v.z, -.02)) tags.add('face'); } if (big < .7 && inn(b, v.x, v.y, v.z, -.02)) tags.add('in'); }
    if (tags.size) p.tags = [...tags].sort();
  } return bp;
}
