// The farm in numbers: every building's size, floors, walls with their openings, stairs, rooms, hiding places.
// The plan (AI, map, tests), the carpenter (tools/farm) and the game all read this one table. Pure data, no three.js.
// A building's own frame: x to the right when you look at its back, -z its front, y = 0 the ground at its highest corner. Metres.
// Walls run clockwise seen from above, so the outside is on their left hand: [x0, z0] -> [x1, z1]. Holes are measured along the wall from its start (u0..u1).
// hole.kind: open | door | slide | window ; hole.id names the door. face: 'nw' stands on the north-west side of the road and looks at it, 'se' the other side.
// The plan frame: a = metres along the road to the north-east, b = metres to the north-west of it, (0, 0) = the middle of the farm. toWorld and toPlan are the same turn.
export const SITE = { x: -80, z: 400, y: 298.9 };
export const toWorld = (a, b) => [SITE.x + a * .72 - b * .694, SITE.z - a * .694 - b * .72], toPlan = (x, z) => { x -= SITE.x; z -= SITE.z; return [x * .72 - z * .694, -x * .694 - z * .72]; };
export const YAW = { nw: Math.atan2(-.694, -.72), se: Math.atan2(-.694, -.72) + Math.PI };
const door = (id, u0, u1, y0, y1, o = {}) => ({ id, u0, u1, y0, y1, kind: 'door', ...o }), slide = (id, u0, u1, y0, y1, o = {}) => ({ id, u0, u1, y0, y1, kind: 'slide', ...o }), win = (u, y, w, h, o = {}) => ({ u0: u - w / 2, u1: u + w / 2, y0: y - h / 2, y1: y + h / 2, kind: 'window', ...o }), open = (u0, u1, y0, y1, o = {}) => ({ u0, u1, y0, y1, kind: 'open', ...o });

// ---------------------------------------------------------------- the bank barn, 40 by 60 feet, across the road from the house
export const BARN = {
  id: 'barn', y: 299.2, name: 'Barn', a: 0, b: 21, face: 'nw', w: 12, l: 18, floor: .3, loft: 3.22, eave: 5.4, ridge: 10.4, ridgeAxis: 'z', bents: [-9, -4.5, 0, 4.5, 9], sound: 'barn',
  walls: [
    { id: 'front', p: [[-6, -9], [6, -9]], y0: -.1, y1: 5.4, gable: 10.4, holes: [slide('barnfront', 4.1, 7.9, .3, 2.94), win(1.7, 1.75, .74, .92), win(10.3, 1.75, .74, .92), door('haydoor', 5.2, 6.8, 3.3, 5.35), win(2.4, 4.35, .7, .8), win(9.6, 4.35, .7, .8), win(6, 8.0, .74, .92)] },
    { id: 'west', p: [[6, -9], [6, 9]], y0: -.1, y1: 5.4, holes: [door('milkdoor', 1.55, 2.5, .3, 2.25), win(6.4, 1.75, .74, .92), win(11.2, 1.75, .74, .92), win(15.7, 1.75, .74, .92)] },
    { id: 'back', p: [[6, 9], [-6, 9]], y0: -.1, y1: 5.4, gable: 10.4, holes: [door('barnback', 1.25, 2.3, .3, 2.35), slide('highdrive', 4.2, 7.8, 3.22, 6.1), win(6, 8.3, .74, .92)] },
    { id: 'east', p: [[-6, 9], [-6, -9]], y0: -.1, y1: 5.4, holes: [door('barnside', 6.3, 7.5, .3, 2.35), win(2.2, 1.75, .74, .92), win(11.4, 1.75, .74, .92)] },
  ],
  // partitions and stalls: [x0, z0, x1, z1, y0, y1, kind, thickness]
  inner: [[-5.9, 3.2, -2.3, 3.2, .3, 1.75], [-2.3, 3.2, -2.3, 5.0, .3, 1.75], [-5.9, 6.1, -2.3, 6.1, .3, 1.75], [-2.3, 7.3, -2.3, 8.8, .3, 1.75]],
  posts: [[-2.4, -4.5], [2.4, -4.5], [-2.4, 0], [2.4, 0], [-2.4, 4.5], [2.4, 4.5]],
  floors: [{ y: .3 }, { y: 3.22, holes: [[-5.75, -8.6, -4.65, -5.5], [2.9, .5, 4.3, 1.9]] }],
  stairs: [{ kind: 'stair', a: [-5.2, .3, -5.45], b: [-5.2, 3.22, -8.35], w: .95 }, { kind: 'ladder', a: [3.0, .3, 1.2], b: [3.0, 3.22, 1.2], w: .5, yaw: 90 }, { kind: 'ramp', a: [0, 0, 22.4], b: [0, 2.95, 11.75], w: 4.2 }, { kind: 'bridge', a: [0, 2.95, 11.75], b: [0, 3.22, 9.05], w: 4.2 }],
  rooms: [{ id: 'barnfloor', x: 0, z: 0, hx: 5.9, hz: 8.9, y0: .3, y1: 3.1, doors: ['barnfront', 'barnback', 'barnside', 'milkdoor'] }, { id: 'loft', x: 0, z: 0, hx: 5.9, hz: 8.9, y0: 3.22, y1: 9.8, doors: ['haydoor', 'highdrive'] }],
  hides: [{ kind: 'hay', x: -4.4, y: 3.22, z: 6.6, r: .9, k: .95, bodies: 2 }, { kind: 'hay', x: 4.5, y: 3.22, z: -2.4, r: .9, k: .9, bodies: 1 }, { kind: 'stall', x: -4.6, y: .3, z: 7.6, r: .8, k: .7, bodies: 2 }, { kind: 'under', x: -5.2, y: .3, z: -7.6, r: .6, k: .75 }],
  light: [.13, .55],
};
// ---------------------------------------------------------------- the rest, built by the same table: rect() gives the four walls of a w x l house
// places on a wall are given as x or z in the house's frame: F front (-z), K back (+z), R right (+x), G left (-x)
const rect = (w, l, H, y0, e, r, axis) => { const a = w / 2, b = l / 2, u = { front: v => v + a, right: v => v + b, back: v => a - v, left: v => b - v }, P = { front: [[-a, -b], [a, -b]], right: [[a, -b], [a, b]], back: [[a, b], [-a, b]], left: [[-a, b], [-a, -b]] };
  return Object.keys(P).map(id => ({ id, p: P[id], y0, y1: e, ...((axis === 'x' ? id === 'left' || id === 'right' : id === 'front' || id === 'back') && r > e ? { gable: r } : {}), holes: (H[id] || []).map(h => { const p = u[id](h.u0), q = u[id](h.u1); return { ...h, u0: Math.min(p, q), u1: Math.max(p, q) }; }) })); };
const D = (id, m, w, y, h, o) => door(id, m - w / 2, m + w / 2, y, y + h, o);
export const HOUSE = {
  id: 'house', y: 298.2, name: 'Farmhouse', a: 13, b: -20, face: 'se', w: 9, l: 7.5, floor: .55, up: 3.0, eave: 5.1, ridge: 8.1, ridgeAxis: 'x', sound: 'house', cellar: -1.72, skin: 'clap', lined: 'plaster', cover: 'shingles',
  walls: rect(9, 7.5, {
    front: [D('housefront', 0, .94, .55, 2.05, { inward: true, look: 'panel' }), ...[-3.45, -1.95, 1.95, 3.45].map(x => win(x, 1.85, .8, 1.4)), ...[-3.45, -1.95, 0, 1.95, 3.45].map(x => win(x, 4.1, .8, 1.25))],
    back: [D('houseback', 2.65, .92, .55, 2.05, { inward: true, look: 'glazed' }), win(-3.3, 1.95, .8, 1.2), win(-2.0, 1.95, .8, 1.2), win(0.1, 2.0, .6, .9), ...[-2.9, .1, 2.9].map(x => win(x, 4.1, .8, 1.25))],
    right: [win(-2.1, 1.85, .8, 1.4), win(-.3, 1.85, .8, 1.4), win(2.5, 1.95, .7, 1.1), win(-1.6, 4.1, .8, 1.25), win(1.6, 4.1, .8, 1.25), win(0, 6.9, .6, .75)],
    left: [D('houseell', 1.6, .86, .55, 2.05, { look: 'panel' }), win(-2.75, 1.85, .8, 1.4), win(-2.75, 4.1, .8, 1.25), win(0, 6.9, .6, .75)] }, 0, 5.1, 8.1, 'x'),
  inner: [ // [x0, z0, x1, z1, y0, y1, holes in metres from the start]
    [-1.0, -3.7, -1.0, 3.7, .55, 2.8, [D('kitchendoor', 5.75, .86, .55, 2.02)]], [1.0, -3.7, 1.0, 3.7, .55, 2.8, [D('parlordoor', 1.55, .86, .55, 2.02), D('mudroomdoor', 6.3, .8, .55, 2.02)]], [1.0, 1.25, 4.45, 1.25, .55, 2.8, [D('parlorback', 1.4, .8, .55, 2.02)]],
    [-.06, -1.2, -.06, 1.0, .55, 2.8, []], [-1.0, 1.0, -.06, 1.0, .55, 2.8, [D('cellardoor', .48, .78, .55, 1.95, { inward: true })]],
    [-1.0, -3.7, -1.0, 3.7, 3.0, 5.3, [D('bed1door', 5.85, .8, 3.0, 1.95)]], [1.0, -3.7, 1.0, 3.7, 3.0, 5.3, [D('bed2door', 5.85, .8, 3.0, 1.95)]] ],
  floors: [{ y: .55, holes: [[-.98, -1.72, -.1, .92]] }, { y: 3.0, holes: [[-.98, -2.74, -.08, .72]] }, { y: -1.72, x0: -3.1, z0: -2.35, x1: .3, z1: 1.75 }],
  stairs: [{ kind: 'stair', a: [-.54, .55, -2.4], b: [-.54, 3.0, .7], w: .84 }, { kind: 'stair', a: [-.54, -1.72, -1.38], b: [-.54, .55, .92], w: .8 }, { kind: 'steps', a: [0, 0, -4.75], b: [0, .55, -3.85], w: 1.5 }, { kind: 'steps', a: [2.65, 0, 4.7], b: [2.65, .55, 3.85], w: 1.3 }],
  rooms: [{ id: 'kitchen', x: -2.75, z: 0, hx: 1.7, hz: 3.7, y0: .55, y1: 2.8, doors: ['kitchendoor', 'houseell'] }, { id: 'hall', x: 0, z: 0, hx: 1, hz: 3.7, y0: .55, y1: 2.8, doors: ['housefront', 'kitchendoor', 'parlordoor', 'mudroomdoor', 'cellardoor'] }, { id: 'parlor', x: 2.72, z: -1.22, hx: 1.7, hz: 2.45, y0: .55, y1: 2.8, doors: ['parlordoor', 'parlorback'] }, { id: 'mudroom', x: 2.72, z: 2.5, hx: 1.7, hz: 1.2, y0: .55, y1: 2.8, doors: ['parlorback', 'mudroomdoor', 'houseback'] }, { id: 'landing', x: 0, z: 0, hx: 1, hz: 3.7, y0: 3, y1: 5.6, doors: ['bed1door', 'bed2door'] }, { id: 'bed1', x: -2.75, z: 0, hx: 1.7, hz: 3.7, y0: 3, y1: 5.6, doors: ['bed1door'] }, { id: 'bed2', x: 2.75, z: 0, hx: 1.7, hz: 3.7, y0: 3, y1: 5.6, doors: ['bed2door'] }, { id: 'cellar', x: -1.4, z: -.3, hx: 1.7, hz: 2.05, y0: -1.72, y1: .35, doors: ['cellardoor'] }],
  hides: [{ kind: 'cellar', x: -2.7, y: -1.72, z: -1.9, r: .6, k: .85, bodies: 2 }, { kind: 'closet', x: 4.0, y: 3, z: 3.1, r: .5, k: .8, bodies: 1 }, { kind: 'under', x: -3.9, y: 3, z: -2.9, r: .6, k: .7 }],
};
export const ELL = {
  id: 'ell', y: 298.2, name: 'Kitchen ell', a: 4.5, b: -21, face: 'se', w: 8, l: 5, floor: .5, eave: 2.75, ridge: 4.85, ridgeAxis: 'x', sound: 'house', skin: 'clap', lined: 'boards', cover: 'shingles', skip: ['right'],
  walls: rect(8, 5, { front: [D('ellfront', -.6, .9, .5, 2.05, { inward: true, look: 'glazed' }), win(-2.6, 1.7, .8, 1.15), win(1.3, 1.7, .8, 1.15), win(2.9, 1.7, .8, 1.15)], back: [D('ellback', .4, .88, .5, 2.03, { inward: true }), win(-2.4, 1.75, .8, 1.05), win(2.4, 1.75, .8, 1.05)], left: [D('ellshed', 1.2, .86, .5, 2.03)], right: [open(.17, 1.03, .5, 2.6)] }, 0, 2.75, 4.85, 'x'),
  inner: [[-1.9, -2.45, -1.9, 2.45, .5, 2.7, [D('pantrydoor', 3.6, .8, .5, 2.0)]]], floors: [{ y: .5 }], stairs: [{ kind: 'steps', a: [-.6, 0, -4.5], b: [-.6, .5, -4.05], w: 1.4 }, { kind: 'steps', a: [.4, 0, 3.4], b: [.4, .5, 2.6], w: 1.2 }],
  porch: { x0: -3.6, x1: 3.8, z: -4.0, y: .42, top: 2.45 },
  rooms: [{ id: 'summerkitchen', x: 1.05, z: 0, hx: 2.9, hz: 2.45, y0: .5, y1: 2.7, doors: ['ellfront', 'ellback', 'pantrydoor', 'houseell'] }, { id: 'pantry', x: -2.95, z: 0, hx: 1.0, hz: 2.45, y0: .5, y1: 2.7, doors: ['pantrydoor', 'ellshed'] }], hides: [{ kind: 'closet', x: -3.4, y: .5, z: -1.9, r: .5, k: .7, bodies: 1 }],
};
export const WOODSHED = {
  id: 'woodshed', y: 298.2, name: 'Woodshed', a: -3.25, b: -21, face: 'se', w: 7.5, l: 5, floor: .08, eave: 2.6, ridge: 4.6, ridgeAxis: 'x', sound: 'shed', skin: 'boards', cover: 'tin', ground: true, skip: ['right'],
  walls: rect(7.5, 5, { front: [open(-1.4, 2.9, -.2, 2.35), win(-2.7, 1.6, .6, .7)], back: [D('woodback', -1.1, .95, .05, 2.05), win(2.2, 1.65, .7, .8)], left: [], right: [open(.75, 1.65, .0, 2.6)] }, -.05, 2.6, 4.6, 'x'),
  inner: [[-1.95, .9, -1.95, 2.45, .08, 2.4, []], [-3.7, .9, -1.95, .9, .08, 2.4, [D('privydoor', .95, .72, .1, 1.95)]]], floors: [{ y: .08 }],
  rooms: [{ id: 'woodshed', x: .4, z: 0, hx: 3.3, hz: 2.4, y0: .08, y1: 2.6, doors: ['woodback', 'ellshed', 'privydoor'] }, { id: 'privy', x: -2.85, z: 1.65, hx: .85, hz: .7, y0: .08, y1: 2.4, doors: ['privydoor'] }], hides: [{ kind: 'closet', x: -2.8, y: .08, z: 1.7, r: .5, k: .85, bodies: 1 }],
};
export const SHED = {
  id: 'shed', y: 298.1, name: 'Carriage shed', a: -15, b: -23, face: 'se', w: 16, l: 6, floor: .05, eave: 3.0, ridge: 4.7, ridgeAxis: 'x', sound: 'shed', skin: 'boards', cover: 'tin', ground: true,
  walls: rect(16, 6, { front: [open(-7.7, -4.1, -.2, 2.65), open(-3.8, -.1, -.2, 2.65), open(.2, 3.9, -.2, 2.65), slide('shopdoor', 4.45, 6.65, .05, 2.5)], back: [D('shedback', -6.6, 1.0, .05, 2.05), win(-3.5, 1.8, .7, .8), win(1, 1.8, .7, .8), win(5.8, 1.8, .9, .8)], left: [win(0, 1.8, .7, .8)], right: [] }, -.05, 3.0, 4.7, 'x'),
  inner: [[4.05, -2.95, 4.05, 2.95, .05, 2.9, [D('shopside', 4.7, .9, .05, 2.05)]]], floors: [{ y: .05 }], posts: [[-3.95, 0], [.05, 0]],
  rooms: [{ id: 'carriage', x: -2, z: 0, hx: 5.9, hz: 2.9, y0: .05, y1: 2.9, doors: ['shedback', 'shopside'] }, { id: 'workshop', x: 6, z: 0, hx: 1.9, hz: 2.9, y0: .05, y1: 2.9, doors: ['shopdoor', 'shopside'] }], hides: [{ kind: 'under', x: -5.9, y: .05, z: 1.4, r: .8, k: .8, bodies: 1 }],
};
export const MILK = {
  id: 'milk', y: 299.25, name: 'Milk house', a: -8, b: 14.75, face: 'nw', w: 3.5, l: 4.5, floor: .12, eave: 2.45, ridge: 3.7, ridgeAxis: 'x', sound: 'shed', skin: 'clap', lined: 'boards', cover: 'tin', slab: true, skip: ['left'],
  walls: rect(3.5, 4.5, { front: [D('milkfront', -.5, .9, .12, 2.02, { look: 'panel' }), win(.95, 1.55, .6, .7)], right: [win(0, 1.6, .8, .75)], back: [win(0, 1.6, .7, .7)], left: [open(-.95, .05, .12, 2.3)] }, -.05, 2.45, 3.7, 'x'),
  inner: [], floors: [{ y: .12 }], rooms: [{ id: 'milkhouse', x: 0, z: 0, hx: 1.7, hz: 2.2, y0: .12, y1: 2.4, doors: ['milkfront', 'milkdoor'] }], hides: [],
};
export const COOP = {
  id: 'coop', y: 298.08, name: 'Chicken house', a: 24.5, b: -28, face: 'se', w: 5, l: 3.5, floor: .4, eave: 2.05, ridge: 2.75, ridgeAxis: 'shed', sound: 'shed', skin: 'boards', cover: 'tin',
  walls: rect(5, 3.5, { front: [win(-1.4, 1.65, .9, .8), win(.1, 1.65, .9, .8), D('coopdoor', 1.75, .8, .4, 1.85), open(-.75, -.45, .42, .78)], right: [], back: [], left: [win(0, 1.4, .6, .5)] }, .1, 2.05, 2.75, 'shed'),
  inner: [], floors: [{ y: .4 }], rooms: [{ id: 'coop', x: 0, z: 0, hx: 2.4, hz: 1.65, y0: .4, y1: 2.1, doors: ['coopdoor'] }], hides: [{ kind: 'closet', x: -1.8, y: .4, z: .9, r: .5, k: .75, bodies: 1 }],
};
export const GENSHED = {
  id: 'genshed', y: 298.82, name: 'Generator shed', a: 18, b: 28, face: 'nw', w: 6.5, l: 4.5, floor: .05, eave: 2.5, ridge: 3.3, ridgeAxis: 'shed', sound: 'shed', skin: 'boards', cover: 'tin', slab: true,
  walls: rect(6.5, 4.5, { front: [open(-3.0, -.15, -.2, 2.4), open(.15, 3.0, -.2, 2.4)], right: [], back: [], left: [win(.2, 1.6, .7, .7)] }, -.05, 2.5, 3.3, 'shed'),
  inner: [], floors: [{ y: .05 }], rooms: [{ id: 'genshed', x: 0, z: 0, hx: 3.1, hz: 2.1, y0: .05, y1: 2.6, doors: [] }], hides: [],
};
export const MACHINE = {
  id: 'machine', y: 298.67, name: 'Machine shed', a: 36.5, b: 24, face: 'nw', turn: -90, w: 9, l: 7, floor: .05, eave: 3.3, ridge: 4.6, ridgeAxis: 'shed', sound: 'shed', skin: 'boards', cover: 'tin', ground: true,
  walls: rect(9, 7, { front: [open(-4.3, -1.6, -.2, 3.0), open(-1.35, 1.35, -.2, 3.0), open(1.6, 4.3, -.2, 3.0)], right: [], back: [], left: [D('machinedoor', -1.6, .95, .05, 2.05)] }, -.05, 3.3, 4.6, 'shed'),
  inner: [], floors: [{ y: .05 }], rooms: [{ id: 'machineshed', x: 0, z: 0, hx: 4.4, hz: 3.4, y0: .05, y1: 3.4, doors: ['machinedoor'] }], hides: [{ kind: 'under', x: 2.8, y: .05, z: .4, r: .8, k: .8, bodies: 1 }],
};
// ---------------------------------------------------------------- WARDEN's layer: steel boxes on the old farm
export const TRAILER = {
  id: 'trailer', y: 298.2, name: "Operators' trailer", a: 36, b: -27, face: 'se', w: 9, l: 3, floor: .78, eave: 3.02, ridge: 3.1, ridgeAxis: 'flat', sound: 'trailer', skin: 'metal', piers: true, cabin: true,
  walls: rect(9, 3, { front: [D('trailerdoor', -3.45, .88, .78, 2.0, { look: 'steel' }), win(-1.5, 2.15, .9, .62), win(2.6, 2.15, .9, .62)], back: [win(-3.2, 2.15, .9, .62)], left: [win(0, 2.15, .8, .62)], right: [D('trailerend', .75, .8, .78, 1.95, { look: 'steel' })] }, .62, 3.02, 3.02, 'x'),
  inner: [], floors: [{ y: .78 }], stairs: [{ kind: 'steps', a: [-3.45, 0, -2.6], b: [-3.45, .78, -1.62], w: 1.05 }, { kind: 'steps', a: [5.45, 0, .75], b: [4.62, .78, .75], w: 1.0 }],
  rooms: [{ id: 'rigs', x: 0, z: 0, hx: 4.4, hz: 1.4, y0: .78, y1: 2.95, doors: ['trailerdoor', 'trailerend'] }], hides: [{ kind: 'under', x: 1, y: 0, z: 0, r: .8, k: .85, bodies: 2 }],
  rigs: [{ op: 'Dale', x: -1.0, z: .22, yaw: 180 }, { op: 'Kay', x: 1.0, z: .22, yaw: 180 }, { op: 'Thibodeau', x: 3.0, z: .22, yaw: 180 }],
};
export const SERVER = {
  id: 'server', y: 299.93, name: 'Server container', a: -32, b: 22.5, face: 'nw', w: 6.06, l: 2.44, floor: .3, eave: 2.78, ridge: 2.8, ridgeAxis: 'flat', sound: 'steel', skin: 'metal', piers: true, cabin: true,
  walls: rect(6.06, 2.44, { front: [D('serverdoor', 1.9, .92, .3, 2.0, { look: 'steel', flip: true, inward: false /* SURFACE: opened inward it shut off the way to the double door */ })], back: [], left: [], right: [D('serverbayL', -.555, 1.1, .3, 2.3, { look: 'steel', blind: true, inward: false }), D('serverbayR', .555, 1.1, .3, 2.3, { look: 'steel', blind: true, flip: true, inward: false })] }, .14, 2.78, 2.78, 'x'),
  inner: [], floors: [{ y: .3 }], stairs: [{ kind: 'steps', a: [1.9, 0, -2.0], b: [1.9, .3, -1.35], w: 1.0 }], rooms: [{ id: 'servers', x: 0, z: 0, hx: 2.95, hz: 1.15, y0: .3, y1: 2.7, doors: ['serverdoor', 'serverbayL', 'serverbayR'] }], hides: [],
};
export const BOOTH = {
  id: 'booth', y: 298.6, name: 'Gate booth', a: 47.5, b: 7.2, face: 'nw', turn: -90, w: 2.1, l: 2.1, floor: .16, eave: 2.42, ridge: 2.5, ridgeAxis: 'flat', sound: 'steel', skin: 'metal', piers: true, cabin: true,
  walls: rect(2.1, 2.1, { front: [win(0, 1.62, 1.5, .9)], right: [D('boothdoor', -.35, .8, .16, 2.0, { look: 'steel', glass: true })], back: [win(0, 1.62, 1.5, .9)], left: [win(0, 1.62, 1.4, .9)] }, .04, 2.42, 2.42, 'x'),
  inner: [], floors: [{ y: .16 }], rooms: [{ id: 'booth', x: 0, z: 0, hx: .98, hz: .98, y0: .16, y1: 2.38, doors: ['boothdoor'] }], hides: [],
};
export const LATRINE = {
  id: 'latrine', y: 298.05, name: 'Latrine', a: 24, b: -36, face: 'se', w: 1.16, l: 1.2, floor: .14, eave: 2.2, ridge: 2.3, ridgeAxis: 'flat', sound: 'plastic', skin: 'plastic', piers: true, cabin: true,
  walls: rect(1.16, 1.2, { front: [D('latrinedoor', 0, .74, .14, 1.9, { look: 'steel' })], back: [], left: [], right: [] }, .04, 2.2, 2.2, 'x'),
  inner: [], floors: [{ y: .14 }], rooms: [{ id: 'latrine', x: 0, z: 0, hx: .5, hz: .5, y0: .14, y1: 2.15, doors: ['latrinedoor'] }], hides: [{ kind: 'closet', x: 0, y: .14, z: 0, r: .5, k: .95, bodies: 1 }],
};
export const HOUSES = [BARN, HOUSE, ELL, WOODSHED, SHED, MILK, COOP, GENSHED, MACHINE, TRAILER, SERVER, BOOTH, LATRINE];
// Things without rooms, each one its own thing in matter. bp: the packed file; y: undefined = on the ground.
export const ITEMS = [
  { id: 'crib', bp: 'crib', a: 4, b: -34.5, face: 'se', y: 297.97 }, { id: 'silo', bp: 'silo', a: -9.4, b: 24.6, face: 'nw', y: 299.5 }, { id: 'well', bp: 'well', a: 4.6, b: -13.4, face: 'se', y: 298.26 },
  { id: 'mast', bp: 'mast', a: -39, b: 33, face: 'nw', turn: 17 }, { id: 'genset', bp: 'genset', a: 18, b: 28, face: 'nw', y: 298.87 }, { id: 'fueltank', bp: 'fueltank', a: 29, b: 20.5, face: 'nw', turn: 90 },
  { id: 'dockbarn', bp: 'dockbarn', a: -2.4, b: 8.6, face: 'nw' }, { id: 'dockshed', bp: 'dockshed', a: -17, b: -17, face: 'se' }, { id: 'doghouse', bp: 'doghouse', a: 28.2, b: -21.5, face: 'se' }, { id: 'antennas', bp: 'antennas', a: 41.6, b: -29.2, face: 'se' },
];
// The wires in the air: power and fibre on the same posts. Each post stands on its own; what falls takes its wires along.
export const LINES = { posts: [['line0', -12, 10.6, 0], ['line1', -26.6, 16.6, 25], ['line2', 11.2, 10.9, 0], ['line3', 12.6, 25.6, 90], ['line4', 30.4, 9.4, 0], ['line5', 31.4, -12.4, 60], ['line6', -13.4, -9.2, 90]].map(([id, a, b, turn]) => ({ id, bp: id === 'line0' ? 'linehead' : 'linepost', a, b, face: 'nw', turn })),
  // [from, to, power, fibre]; a building is met where [x, y, z] in its own frame says
  runs: [['line0', 'line1', 1, 1], ['line1', ['server', -2.75, 2.8, -1.1], 1, 1], [['server', -2.9, 2.75, 1.1], ['mast', 0, 2.2, -.45], 1, 1], ['line0', ['barn', -5.7, 5.2, -9.1], 1, 0], ['line0', 'line2', 1, 1], ['line2', 'line3', 1, 0], ['line3', ['genset', 1.35, 1.6, -.5], 1, 0], ['line2', 'line4', 1, 1], ['line4', ['booth', .7, 3.0, .7], 1, 1], ['line4', 'line5', 1, 1], ['line5', ['trailer', 3.4, 3.1, -1.4], 1, 1], ['line2', ['house', -4.17, 4.6, -3.95], 1, 0], ['line0', 'line6', 1, 0], ['line6', ['shed', 2, 3.05, -3.1], 1, 0]] };
export const GUYS = [0, 1, 2].map(i => .5 + i * Math.PI * 2 / 3);        // directions of the mast's anchors in the world, 8 m out
// single things
export const SPOT = { silo: { a: -9.4, b: 24.6, r: 2.1, y: 299.5, face: 'nw' }, crib: { a: 4, b: -34.5, face: 'se', y: 297.97 }, well: { a: 4.6, b: -13.4, face: 'se', y: 298.26 }, trailer: { a: 36, b: -27, w: 9, l: 3, face: 'se', y: 298.2 }, ramp: { b0: 31.7, b1: 43.5, top: 3.1, half: 2.2 }, door: { b0: 7.6, b1: 12, half: 2.6 } };
export const place = h => { const [x, z] = toWorld(h.a, h.b); return { x, z, y: h.y ?? SITE.y, yaw: YAW[h.face] + (h.turn || 0) * Math.PI / 180 }; };
