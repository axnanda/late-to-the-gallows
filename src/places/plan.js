// Where the places are and what belongs to them. Plain data: no three.js, runs in node (tools/places/pack.mjs builds from it, src/places.js reads it).
// yaw in degrees (0 = the place's front, its local +z, looks south); clear: circles [dx, dz, r] in local metres without trees and stones; show: metres at which the real thing appears.
export const PLACES = [
  { id: 'tow', name: 'Rope-tow engine shed', x: -22, z: -322, r: 9, yaw: 0, clear: [[0, 0, 6.5], [1, 6, 3]], sound: 'shed', floor: 0 },
  { id: 'register', name: 'Trail register', x: 7.5, z: -329, r: 3, yaw: -35, clear: [[0, 0, 1.6], [0, 2, 1.4]] },
  { id: 'shelf', name: 'The Shelf', x: -162, z: -186, r: 8, yaw: 0, clear: [[0, 0, 4.5]] },
  { id: 'split', name: 'Split Rock', x: -70, z: 120, r: 8, yaw: 0, clear: [[0, 0, 5]] },
  { id: 'blowdown', name: 'The Blowdown', x: -30, z: 250, r: 38, yaw: 0, clear: [[-14, 9, 3]] },
  { id: 'camp', name: 'Hunting camp', x: -429, z: -9, r: 14, yaw: 20, clear: [[0, 0, 7], [0, 7, 5], [-9, 6, 2.4], [8, 6, 3]], sound: 'cabin', floor: .36 },
  { id: 'sugar', name: 'Sugarhouse', x: -392, z: 172, r: 17, yaw: 0, lift: .31, clear: [[0, 0, 7.5], [0, 9, 7], [8, 4, 5], [-8, 4, 5]], sound: 'cabin', floor: .4 },
  { id: 'burying', name: 'Burying ground', x: 134, z: 360, r: 12, yaw: 0, clear: [[-3.5, -2.5, 4.6], [3.5, -2.5, 4.6], [-3.5, 2.5, 4.6], [3.5, 2.5, 4.6]] },
  { id: 'landing', name: 'Log landing', x: 160, z: 250, r: 24, yaw: 0, clear: [[-12, 0, 11], [0, 0, 12], [12, 0, 11]] },
  { id: 'cellar', name: 'Cellar hole', x: 74, z: 464, r: 9, yaw: 0, clear: [[0, 0, 7]] },
  { id: 'well', name: 'Old well', x: 96, z: 452, r: 3, yaw: 20, clear: [[0, 0, 2.6]] },
  { id: 'tower', name: 'Fire tower', x: 542, z: -188, r: 12, yaw: 12, clear: [[0, 0, 7], [6, 5, 4]], sound: 'tower', floor: 12 },
  { id: 'bridge', name: 'Covered bridge', x: -808, z: 420, r: 16, yaw: -62.9, clear: [[0, 0, 6], [0, -8, 6], [0, 8, 6]], sound: 'barn', floor: .7 },
  { id: 'narrows', name: 'The Narrows', x: -505, z: 347, r: 10, yaw: 70, clear: [[0, 0, 4], [0, -6, 4], [0, 6, 4]] },
  { id: 'stand1', name: 'Deer stand', x: -22, z: 306, r: 3, yaw: 180, clear: [[0, 0, 1.6]], small: true },
  { id: 'stand2', name: 'Deer stand', x: -196, z: 356, r: 3, yaw: 90, clear: [[0, 0, 1.6]], small: true },
  { id: 'stand3', name: 'Old tree platform', x: 118, z: 446, r: 3, yaw: -60, clear: [[0, 0, 2.2]], small: true },
  { id: 'truck', name: 'The old truck', x: -30, z: 524, r: 6, yaw: 35, clear: [[0, 0, 3.4]] },
  { id: 'canoe', name: 'Pond landing', x: -260.9, z: 265, r: 5, yaw: -70, clear: [[0, 0, 2.4]] },
  { id: 'culvert1', name: 'Stone culvert', x: 82, z: 14, r: 6, yaw: 0, clear: [[0, 0, 4]] },
  { id: 'culvert2', name: 'Steel culvert', x: 79, z: 73, r: 6, yaw: 0, clear: [[0, 0, 4]] },
  // MAP: marks. No boards, no build in tools/places/build: the hill's own stones and trees, laid by src/places/marks.js (the pine by src/forest-place.js). mark: what lies there comes from MARKS.
  { id: 'cairn', name: 'Summit cairn', x: -5, z: -311, r: 5, yaw: 0, clear: [[0, 0, 3.2]], mark: true },                  // 25 m from the van, on the bare top: walk past it to the tow slope and the trail
  { id: 'spring', name: 'Stone spring', x: 19.4, z: 178.6, r: 6, yaw: -40, clear: [[0, 0, 3.4]], mark: true },            // on the bank of Gully Brook, 8 m from where the gully trail fords it
  { id: 'lonepine', name: 'Lone pine', x: -122, z: 341, r: 8, yaw: 0, clear: [], mark: true },                             // stands by itself in the north field, 18 m out from the mouth of the tow trail, half way to the wall by the barn
  { id: 'barway', name: 'The bars', x: -112.8, z: 283.3, r: 7, yaw: 0, clear: [[0, 0, 3]], mark: true },                   // two granite posts and their poles, where the tow trail goes through the long wall
  { id: 'outlook', name: 'The stone heap', x: -61, z: 465, r: 8, yaw: 0, clear: [[0, 0, 5]], mark: true },                 // field stones tipped at the brow south of the farm: behind it one lies unseen, over it one looks into the yard
];
// The six leaning poles of the rope tow, down the old slope. lean in degrees [tip, roll]; the third carries the first trail camera; the fifth lies on the ground.
export const TOW = [[-20, -290, 3, -2], [-20, -244, -4, 5], [-20, -198, 5, 3], [-20, -152, -3, -9], [-20, -106, 0, 86], [-20, -60, 7, -5]];
// The high line: H-frames 18 m tall, x, z of the middle; the line runs from one to the next.
export const HLINE = [[572, -1024], [541, -854], [510, -684], [479, -514], [448, -345], [415, -175], [381, -6], [347, 164], [325, 334], [315, 507], [306, 679], [296, 852], [286, 1024]];
// The farm's own line along the west road. The seventh is the fuse pole. It carries electricity on top and fibre below.
export const LINE = [[-133, 437], [-181, 435], [-226, 422], [-270, 406], [-312, 389], [-354, 371], [-397, 363], [-443, 366], [-490, 359], [-533, 343], [-575, 338], [-618, 350], [-661, 366], [-705, 381], [-747, 398], [-788, 417], [-829, 438], [-867, 463], [-904, 490], [-942, 516]];
export const FUSE = 6;
// Spots without a building.
export const SPOTS = [{ id: 'ammoTruck', place: 'roadend', x: 99, z: 318, yaw: 0, alt: 'narrows' }, { id: 'patrol', place: 'hairpin', x: 40, z: 20, yaw: 0, alt: 'split' }];
// Trail cameras: 14 places on trunks at 1.6 m, MISSION uses six of them each run (the first always). near: what it watches.
export const CAMS = [
  { id: 'dogleg', x: 155, z: 495, always: true, near: 'the dog-leg of the Old Post Road' }, { id: 'tow', x: -20, z: -198, near: 'the third tow pole' }, { id: 'shelf', x: -150, z: -170, near: 'the path to the Shelf' }, { id: 'hairpin', x: 40, z: 27, near: 'the hairpin' }, { id: 'split', x: -60, z: 132, near: 'Split Rock' }, { id: 'landing', x: 141, z: 239, near: 'the log landing' }, { id: 'burying', x: 121, z: 361, near: 'the burying ground lane' },
  { id: 'bar1', x: -116, z: 280, near: 'the west bar-way' }, { id: 'bar2', x: -10, z: 288, near: 'the east bar-way' }, { id: 'camp', x: -426, z: 3, near: 'the hunting camp' }, { id: 'sugar', x: -379, z: 184, near: 'the sugarhouse yard' }, { id: 'dam', x: -338, z: 262, near: 'the beaver dam' }, { id: 'cellar', x: 84, z: 458, near: 'the cellar hole' }, { id: 'fuse', x: -404, z: 352, near: 'the pole line' },
  // MAP: two more camera slots, one at the ford by the spring, one on the bank path below the stone heap
  { id: 'spring', x: 32.5, z: 171.5, near: 'the ford by the spring' }, { id: 'outlook', x: -69, z: 474.5, near: 'the bank path' },
];
export const rot = (yaw, x, z) => { const c = Math.cos(yaw * Math.PI / 180), s = Math.sin(yaw * Math.PI / 180); return [x * c + z * s, -x * s + z * c]; };          // local to world offset for a turn of `yaw` degrees
export const world = (p, x, z) => { const [a, b] = rot(p.yaw || 0, x, z); return [p.x + a, p.z + b]; };
// Every circle that has to stay free of trees and stones, before the forest is planted.
export function clearings() { const out = []; for (const p of PLACES) for (const [x, z, r] of p.clear) { const [a, b] = world(p, x, z); out.push({ x: a, z: b, r, place: p.id }); } for (const [x, z] of TOW) out.push({ x, z, r: 1.2, place: 'tow poles' }); for (const [x, z] of LINE) out.push({ x, z, r: 2.6, place: 'line' }); for (const [x, z] of HLINE) for (const d of [-4, 0, 4]) out.push({ x: x + d, z, r: 3, place: 'hline' }); return out; }
