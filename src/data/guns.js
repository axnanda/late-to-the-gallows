// Every gun of the game as a thing: what it is when it is in nobody's hands. MENDER: guns were rows in the player's belt and nothing else, so no wish could put one on a post, pull one
// out of somebody's hands, hide one in the hay or hand one over. gun_<id> lies about, weighs what it weighs, burns, falls, hangs on a rope and is fitted like anything else;
// src/matter/firearms.js takes it out of a hand and back into one. Drawn as the real model of the gun; these few parts are its weight and its outline.
import { DEFS, HOLD } from '../guns/specs.js';
const STEEL = 7850, WOOD = 640;
const item = id => {
  const D = DEFS[id], len = Math.max(.18, D.len || .9), kg = Math.max(.2, D.kg || 3), hand = !!HOLD[id].hand || len < .4, back = hand ? .02 : Math.min(.36, len * .32), front = len - back, tool = !!D.tool;
  const thin = hand ? .016 : .02, raw = [['pipe', 'steel', thin, thin, front * .62, [0, .02, -front * .69]], ['box', 'steel', thin * 1.3, .05, front * .4, [0, 0, -front * .2]], ...(hand ? [['box', 'wood', .024, .09, .035, [0, -.05, 0]]] : [['plank', 'wood', .034, .09, back, [0, -.02, back / 2]]])];
  const m = raw.map(([s, mat, x, y, z]) => (mat === 'steel' ? STEEL : WOOD) * x * y * z * (s === 'pipe' ? .55 : 1)), wood = m[2], k = Math.sqrt(Math.max(.02, (kg * 1.12 - wood) / (m[0] + m[1])));
  return { id: 'gun_' + id, name: D.name, tags: [...(tool ? ['tool'] : ['weapon', 'gun', 'kind_gun']), 'metal', id, ...(len > .6 ? ['long'] : [])], carry: hand ? 'hand' : 'two', state: { gun: id, rounds: 0, spare: 0 }, rest: hand ? [0, 0, 0] : [0, -.03, -front * .28],
    parts: raw.map(([shape, mat, x, y, z, at], i) => ({ id: ['barrel', 'lock', 'stock'][i], shape, mat, size: i < 2 ? [Math.min(x * k, .09), Math.min(y * k, .16), z] : [x, y, z], at })) };
};
export default { items: Object.keys(HOLD).filter(id => DEFS[id] && id !== 'sling').map(item) };
