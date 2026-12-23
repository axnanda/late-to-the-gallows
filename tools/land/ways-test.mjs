// node tools/land/ways-test.mjs: can the roads be driven and the trails be walked? Every ledge or wall put into land.js or land-plan.js by hand has to pass here.
import { height, land, info } from '../places/ground.mjs'; import { TRAILS, segDist } from '../../src/biome.js'; import { PLACES, clearings } from '../../src/places/plan.js';
let bad = 0; const ok = (c, t, x = '') => { if (!c) bad++; console.log((c ? 'ok   ' : 'FAIL ') + t, x); };
const along = (P, off, fn) => { for (let i = 0; i + 1 < P.length; i++) { const [ax, az] = P[i], [bx, bz] = P[i + 1], L = Math.hypot(bx - ax, bz - az) || 1; for (let s = 0; s < L; s += .5) fn(ax + (bx - ax) * s / L - (bz - az) / L * off, az + (bz - az) * s / L + (bx - ax) / L * off); } };
// the steepest half metre lengthwise, at five places across the lane
const steep = (P, offs) => { let m = 0, at = ''; for (const o of offs) { let y = null; along(P, o, (x, z) => { const h = height(x, z); if (y !== null && Math.abs(h - y) > m) { m = Math.abs(h - y); at = x.toFixed(0) + ',' + z.toFixed(0); } y = h; }); } return [m, at]; };
info.roads.forEach((r, i) => { const [m, at] = steep(r, [-2, -1, 0, 1, 2]); ok(m < .5, 'road ' + i + ' has no step', m.toFixed(2) + ' m in half a metre at ' + at); });
const MAY = { tow: 1.3, gully: 2.3, ledge: .7, notch: .6 }; for (const t of TRAILS) { const [m, at] = steep(t.p, [-.5, 0, .5]); ok(m < (MAY[t.name] || .5), 'trail ' + t.name + ' can be walked', m.toFixed(2) + ' at ' + at); }
const road = (x, z) => Math.min(...info.roads.map(r => segDist(r, x, z))), near = land.ledges.filter(g => road(g.x, g.z) < 10.9); ok(!near.length, 'no ledge within 11 m of a road', near.map(g => g.x + ',' + g.z).join(' '));
for (const c of clearings()) if (PLACES.some(p => p.id === c.place) && !/culvert|bridge|narrows/.test(c.place) && road(c.x, c.z) < 3.5) ok(false, c.place + ' stands on the road', c.x + ',' + c.z);
console.log(bad ? bad + ' FAILED' : 'all can be used'); process.exit(bad ? 1 : 0);
