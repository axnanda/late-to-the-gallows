// Light inside buildings: one small 3D picture of how much sky every half metre of the farm sees, and from which side.
// roomSky(P, N) multiplies sky light in every material (1 outside). Baked by tools/farm/rooms.mjs from the real boards and
// gaps; when a wall falls, the cells round it are worked out again, a few per frame. Without three.js, so that node can use it.
import { SITE, toPlan, toWorld } from './layout.js';
export const VOX = { a0: -52, b0: -36, y0: SITE.y - 3, s: .5, na: 196, nb: 160, ny: 28 };                        // the grid, in the plan frame
const V = VOX, size = V.na * V.nb * V.ny, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const roomUniforms = { roomTex: { value: null }, roomOn: { value: 0 } };
const f = v => v.toFixed(4);
export const ROOM_GLSL = /* glsl */`
uniform highp sampler3D roomTex; uniform float roomOn;
float roomSky( vec3 P, vec3 N ) {
  if ( roomOn < .5 ) return 1.; vec2 d = P.xz - vec2( ${f(SITE.x)}, ${f(SITE.z)} ); vec3 n = vec3( .72 * N.x - .694 * N.z, -.694 * N.x - .72 * N.z, N.y ), q = vec3( .72 * d.x - .694 * d.y, -.694 * d.x - .72 * d.y, P.y ) + n * .3;
  q = ( q - vec3( ${f(V.a0)}, ${f(V.b0)}, ${f(V.y0)} ) ) / ( ${f(V.s)} * vec3( ${f(V.na)}, ${f(V.nb)}, ${f(V.ny)} ) ); if ( any( lessThan( q, vec3( 0. ) ) ) || any( greaterThan( q, vec3( 1. ) ) ) ) return 1.;
  vec4 t = textureLod( roomTex, q, 0. ); if ( t.x > .995 ) return 1.; float v = t.x * t.x; v = v * v * 1.022 / ( v + .022 ) + .003 * min( v * 200., 1. );      // FILM: the baked cells hand too much on from cell to cell: 4 of 100 in the middle of the barn, 14 behind the open door. This makes it 2.6 and 12
  return clamp( v * max( .35, 1. + 2. * dot( t.yzw * 2.008 - 1.008, n ) ), 0., 1. );       // (never less than .35: what faces away from the hole still gets what the floor and the ground throw back)
}`;
// ---- the cells: R = sqrt of openness, G B A = direction (a, b, up) of the opening
export const cells = new Uint8Array(size * 4); for (let i = 0; i < size; i++) { cells[i * 4] = 255; cells[i * 4 + 1] = cells[i * 4 + 2] = cells[i * 4 + 3] = 128; }
export const at = (i, j, k) => (k * V.nb + j) * V.na + i;
export function setCell(o, v, ma, mb, my) { const s = Math.max(v, .0004); cells[o * 4] = Math.round(Math.sqrt(clamp(v)) * 255); for (const [k, m] of [[1, ma], [2, mb], [3, my]]) cells[o * 4 + k] = Math.round(clamp(m / s, -1, 1) * 127 + 128); }
// openness at a place of the world, for eyes, cameras and sound: 1 outside, about .02 to .2 in a barn
export function openAt(x, y, z) { const [a, b] = toPlan(x, z), i = Math.floor((a - V.a0) / V.s), j = Math.floor((b - V.b0) / V.s), k = Math.floor((y - V.y0) / V.s); if (i < 0 || j < 0 || k < 0 || i >= V.na || j >= V.nb || k >= V.ny) return 1; const v = cells[at(i, j, k) * 4] / 255; return v * v; }
// packed boxes: 'ROOM' u32 count, then per box u16 x6 (from, size) and size x 4 bytes
export function unpackRooms(buf) { const d = new DataView(buf); let o = 8; for (let n = d.getUint32(4, true); n--;) { const h = []; for (let i = 0; i < 6; i++, o += 2) h.push(d.getUint16(o, true)); const [i0, j0, k0, ni, nj, nk] = h; for (let k = 0; k < nk; k++) for (let j = 0; j < nj; j++) { cells.set(new Uint8Array(buf, o, ni * 4), at(i0, j0 + j, k0 + k) * 4); o += ni * 4; } } }
// even directions on the ball
export const dirs = n => Array.from({ length: n }, (_, i) => { const y = 1 - (i + .5) * 2 / n, r = Math.sqrt(1 - y * y), t = i * 2.399963; return [Math.cos(t) * r, y, Math.sin(t) * r]; });
// The runtime part: cells near a change are looked at again with physics rays, close ones finely, the rest of that building
// roughly (a metre at a time) afterwards. ray(x, y, z, dx, dy, dz, max) -> metres or -1.
export function createRooms({ THREE, renderer, ray, boxes }) {
  const tex = new THREE.Data3DTexture(cells, V.na, V.nb, V.ny); tex.format = THREE.RGBAFormat; tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.unpackAlignment = 1; tex.needsUpdate = true; roomUniforms.roomTex.value = tex; roomUniforms.roomOn.value = 1;
  const D = dirs(26), flag = new Uint8Array(size), near = [], wide = [], R = [0, 0, 0, 0]; let sent = 0, dirty = false, in_ = 0, iw = 0;
  const inside = (a, b, y) => { for (const q of boxes) if (a > q.a0 && a < q.a1 && b > q.b0 && b < q.b1 && y > q.y0 && y < q.y1) return true; return false; };
  // light at a point: how much, and from where (left in R)
  function look(a, b, y, turn) {
    const out = !inside(a, b, y), wx = SITE.x + a * .72 - b * .694, wz = SITE.z - a * .694 - b * .72, c = Math.cos(turn), s = Math.sin(turn); let v = 0, ma = 0, mb = 0, my = 0;
    for (const d of D) { const x = d[0], u = d[1], z = d[2], dx = x * c - z * s, dz = x * s + z * c, t = ray(wx, y, wz, dx, u, dz, 24), da = dx * .72 - dz * .694, db = -dx * .694 - dz * .72; let l; if (t < 0) l = u < -.02 && !out ? .55 : 1; else { const pa = a + da * t, pb = b + db * t, h = y + u * t; if (!inside(pa, pb, h)) l = .35; else { const ia = clamp(Math.floor((pa - da * .3 - V.a0) / V.s), 0, V.na - 1), jb = clamp(Math.floor((pb - db * .3 - V.b0) / V.s), 0, V.nb - 1), ky = clamp(Math.floor((h - u * .3 - V.y0) / V.s), 0, V.ny - 1), q = cells[at(ia, jb, ky) * 4] / 255; l = q * q * .34; } } v += l; ma += da * l; mb += db * l; my += u * l; }
    const n = D.length; R[0] = v / n; R[1] = ma / n; R[2] = mb / n; R[3] = my / n;
  }
  const put = (o, m) => { const old = (cells[o * 4] / 255) ** 2; setCell(o, old + (R[0] - old) * m, R[1], R[2], R[3]); };
  function one(o) { const i = o % V.na, j = Math.floor(o / V.na) % V.nb, k = Math.floor(o / (V.na * V.nb)); look(V.a0 + (i + .5) * V.s, V.b0 + (j + .5) * V.s, V.y0 + (k + .5) * V.s, (i * 7 + j * 13 + k * 5) % 16 / 16 * 6.283); put(o, .8); }
  function eight(o) { const i = o % V.na, j = Math.floor(o / V.na) % V.nb, k = Math.floor(o / (V.na * V.nb)); look(V.a0 + (i + 1) * V.s, V.b0 + (j + 1) * V.s, V.y0 + (k + 1) * V.s, (i * 7 + j * 13 + k * 5) % 16 / 16 * 6.283); let m = 0; for (let n = 0; n < 8; n++) m += (cells[at(i + (n & 1), j + (n >> 1 & 1), k + (n >> 2)) * 4] / 255) ** 2 / 8; if (Math.abs(R[0] - m) < .012 + m * .3) return; for (let n = 0; n < 8; n++) put(at(i + (n & 1), j + (n >> 1 & 1), k + (n >> 2)), .7); }
  return {
    tex, openAt,
    // something solid came or went within r metres of (x, y, z)
    touch(x, z, r = 2, y) {
      const [a, b] = toPlan(x, z), Rn = Math.min(r + 1.2, 3.5), I = (v, o, n) => clamp(Math.floor((v - o) / V.s), 0, n - 2); for (const q of boxes) { if (a < q.a0 - 2 || a > q.a1 + 2 || b < q.b0 - 2 || b > q.b1 + 2) continue;
        const run = (Q, k, st) => { const i1 = I(Math.min(q.a1, a + Q), V.a0, V.na), j1 = I(Math.min(q.b1, b + Q), V.b0, V.nb), k0 = I(Math.max(q.y0, (y ?? q.y0) - Q), V.y0, V.ny), k1 = I(Math.min(q.y1, (y ?? q.y1) + Q), V.y0, V.ny); for (let kk = k0; kk <= k1; kk += st) for (let j = I(Math.max(q.b0, b - Q), V.b0, V.nb); j <= j1; j += st) for (let i = I(Math.max(q.a0, a - Q), V.a0, V.na); i <= i1; i += st) { const o = at(i, j, kk); if (!(flag[o] & k)) { flag[o] |= k; (k === 1 ? near : wide).push(o); } } };
        run(Rn, 1, 1); if (r > .9) run(r + 8, 2, 2); }
    },
    update(ms = .7) {
      if (in_ < near.length || iw < wide.length) { const t = performance.now(); do { if (in_ < near.length) { const o = near[in_++]; flag[o] &= 2; one(o); } else if (iw < wide.length) { const o = wide[iw++]; flag[o] &= 1; eight(o); } else break; dirty = true; } while (performance.now() - t < ms); if (in_ >= near.length) { near.length = in_ = 0; } if (iw >= wide.length) { wide.length = iw = 0; } }
      if (dirty && (++sent > 90 || !this.busy)) { sent = 0; dirty = false; tex.needsUpdate = true; }
    },
    get busy() { return near.length - in_ + wide.length - iw; },
  };
}
// Puts roomSky into every built-in lit material (before the first one is built). Whoever owns the ambient light may call roomSky himself and set THREE.ShaderChunk.__rooms = true.
export function installRooms(THREE, gfx) {
  const C = THREE.ShaderChunk; if (C.__rooms) return; C.__rooms = true;
  C.lights_pars_begin = ROOM_GLSL + '\n' + C.lights_pars_begin;
  C.lights_fragment_maps += '\n#if defined( RE_IndirectDiffuse )\n{ float rmS = roomSky( cameraPosition + ( vec4( - vViewPosition, 0. ) * viewMatrix ).xyz, normalize( ( vec4( geometryNormal, 0. ) * viewMatrix ).xyz ) ); irradiance *= rmS;\n#if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_CUBE_UV ) && ( defined( STANDARD ) || defined( LAMBERT ) || defined( PHONG ) )\niblIrradiance *= rmS;\n#endif\n#if defined( RE_IndirectSpecular )\nradiance *= rmS;\n#endif\n}\n#endif';
  if (gfx?.globals) Object.assign(gfx.globals, roomUniforms); else { const U = THREE.UniformsUtils, clone = U.clone; U.clone = s => { const o = clone(s); if (o.ambientLightColor || s.ambientLightColor) Object.assign(o, roomUniforms); return o; }; }
}
