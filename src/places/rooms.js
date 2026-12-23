// Light inside the places in the woods: placeSky(P, N) = how much sky a point in a shed or cabin still gets through its doors, windows and cracks (1 outside).
// No textures: the two rooms nearest to the eye are sent as boxes with up to six openings each. Text and uniforms only, no three.js.
// For whoever builds the ambient light: `withPlaces(ROOM_GLSL)` gives the same text with roomSky = farm rooms x place rooms; uniforms in `placeUniforms`.
const MAX = 2, OPEN = 6, vec = n => new Float32Array(n * 4), put = (a, i, x, y, z, w) => { a[i * 4] = x; a[i * 4 + 1] = y; a[i * 4 + 2] = z; a[i * 4 + 3] = w; };
export const placeUniforms = { plRoomC: { value: vec(MAX) }, plRoomH: { value: vec(MAX) }, plRoomE: { value: vec(MAX) }, plRoomO: { value: vec(MAX * OPEN) }, plRoomN: { value: vec(MAX * OPEN) } };
export const PLACE_GLSL = /* glsl */`
uniform vec4 plRoomC[ ${MAX} ], plRoomH[ ${MAX} ], plRoomE[ ${MAX} ], plRoomO[ ${MAX * OPEN} ], plRoomN[ ${MAX * OPEN} ];
float placeSky( vec3 P, vec3 N ) {
  float r = 1.; for ( int i = 0; i < ${MAX}; i ++ ) { vec4 H = plRoomH[ i ]; vec3 d = P - plRoomC[ i ].xyz; if ( dot( d, d ) > dot( H.xyz, H.xyz ) ) continue; float c = cos( plRoomC[ i ].w ), s = sin( plRoomC[ i ].w ); vec3 n = vec3( N.x * c - N.z * s, N.y, N.x * s + N.z * c ), q = vec3( d.x * c - d.z * s, d.y, d.x * s + d.z * c ) + n * .12;
    vec2 E = plRoomE[ i ].xy; if ( any( greaterThan( abs( q ), H.xyz ) ) || q.y > mix( E.y, E.x, abs( q.x ) / H.x ) ) continue; float v = H.w; for ( int j = i * ${OPEN}; j < i * ${OPEN} + ${OPEN}; j ++ ) { vec4 o = plRoomO[ j ], m = plRoomN[ j ]; if ( o.w <= 0. ) break; vec3 e = o.xyz - q; float l = dot( e, e ); e *= inversesqrt( max( l, 1e-4 ) ); v += o.w * ( .12 + max( dot( e, m.xyz ), 0. ) ) * clamp( dot( n, e ) * .62 + .38, .05, 1. ) / ( 3.6 * l + o.w ); }
    r = min( r, pow( clamp( v, 0., 1. ), .72 ) ); } return r;      // FILM: .72 instead of a root: the root made every corner nearly as light as the door
}`;
export const withPlaces = glsl => glsl.includes('placeSky(') ? glsl : PLACE_GLSL + '\n' + glsl.replace('float roomSky(', 'float farmSky(') + '\nfloat roomSky( vec3 P, vec3 N ) { return ' + (glsl.includes('float roomSky(') ? 'farmSky( P, N ) * ' : '') + 'placeSky( P, N ); }';
// Until the ambient light calls it itself: multiply it into every built-in lit material. Only before the first material is built.
export function installPlaceRooms(THREE, gfx) {
  const C = THREE.ShaderChunk; if (C.__placeRooms || C.lights_pars_begin.includes('placeSky(')) return; C.__placeRooms = true; C.lights_pars_begin = PLACE_GLSL + '\n' + C.lights_pars_begin;
  C.lights_fragment_maps += '\n#if defined( RE_IndirectDiffuse )\n{ float plS = placeSky( cameraPosition + ( vec4( - vViewPosition, 0. ) * viewMatrix ).xyz, normalize( ( vec4( geometryNormal, 0. ) * viewMatrix ).xyz ) ); irradiance *= plS;\n#if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_CUBE_UV ) && ( defined( STANDARD ) || defined( LAMBERT ) || defined( PHONG ) )\niblIrradiance *= plS;\n#endif\n#if defined( RE_IndirectSpecular )\nradiance *= plS;\n#endif\n}\n#endif';
  if (gfx?.globals) Object.assign(gfx.globals, placeUniforms); else { const U = THREE.UniformsUtils, clone = U.clone; U.clone = s => { const o = clone(s); if (o.ambientLightColor || s.ambientLightColor) Object.assign(o, placeUniforms); return o; }; }
}
// rooms: [{x, y, z (middle), yaw, hx, hy, hz, k, eave, ridge (from the middle), open: [[x,y,z (from the middle, own frame), nx,ny,nz, area]], hurt}]
export function sendRooms(rooms, e) {
  const best = [null, null], bd = [1e9, 1e9]; for (const r of rooms) { const d = (r.x - e.x) ** 2 + (r.z - e.z) ** 2; if (d > 8100) continue; if (d < bd[0]) { bd[1] = bd[0]; best[1] = best[0]; bd[0] = d; best[0] = r; } else if (d < bd[1]) { bd[1] = d; best[1] = r; } }
  const U = placeUniforms; for (let i = 0; i < MAX; i++) { const r = best[i]; if (!r) { put(U.plRoomH.value, i, 0, 0, 0, 1); continue; } put(U.plRoomC.value, i, r.x, r.y, r.z, r.yaw); put(U.plRoomH.value, i, r.hx, r.hy, r.hz, Math.min(1, r.k + (r.hurt || 0))); put(U.plRoomE.value, i, r.eave ?? r.hy, r.ridge ?? r.hy, 0, 0); for (let j = 0; j < OPEN; j++) { const o = r.open[j], k = i * OPEN + j; if (!o) put(U.plRoomO.value, k, 0, 0, 0, 0); else { put(U.plRoomO.value, k, o[0], o[1], o[2], o[6]); put(U.plRoomN.value, k, o[3], o[4], o[5], 0); } } }
}
// The same for eyes and cameras, on the processor.
export function skyAt(rooms, x, y, z) { let r = 1; for (const R of rooms) { const dx = x - R.x, dy = y - R.y, dz = z - R.z, c = Math.cos(R.yaw), s = Math.sin(R.yaw), a = dx * c - dz * s, b = dx * s + dz * c; if (Math.abs(a) > R.hx || Math.abs(dy) > R.hy || Math.abs(b) > R.hz || dy > (R.ridge ?? R.hy) + ((R.eave ?? R.hy) - (R.ridge ?? R.hy)) * Math.abs(a) / R.hx) continue; let v = R.k + (R.hurt || 0); for (const o of R.open) { const ex = o[0] - a, ey = o[1] - dy, ez = o[2] - b, l = ex * ex + ey * ey + ez * ez, k = Math.max(0, (ex * o[3] + ey * o[4] + ez * o[5]) / Math.sqrt(l + 1e-6)); v += o[6] * (.12 + k) * .7 / (3.6 * l + o[6]); } r = Math.min(r, Math.sqrt(Math.min(1, v))); } return r; }
