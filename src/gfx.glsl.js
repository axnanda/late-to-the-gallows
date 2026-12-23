// Shaders for src/gfx.js.

export const HEAD = `
precision highp float; precision highp int;
#define PI 3.14159265
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
float lumi(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }
`;
export const FULL = `out vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`;

// ---- light and weather, shared by everything (values come from src/light.js) ----
// lField, 1024 x 512: left half the map (4 m cells): R crown cover, G share of conifers, B height of the ground, A sunlight the clouds let through.
//                     right half the country around (28 km): R sun reaches the hill, G sky the hill sees, B height, A as before.
export const FIELD = `
uniform highp sampler2D lField;
vec4 fieldAt(vec2 xz) { return max(abs(xz.x), abs(xz.y)) < 1022. ? textureLod(lField, vec2((xz.x + 1024.) / 4096., (xz.y + 1024.) / 2048.), 0.) : vec4(0., 0., textureLod(lField, vec2(clamp(.5 + (xz.x + 14000.) / 56000., .5006, .9994), (xz.y + 14000.) / 28000.), 0.).ba); }
vec4 farField(vec2 xz) { return textureLod(lField, vec2(clamp(.5 + (xz.x + 14000.) / 56000., .5006, .9994), (xz.y + 14000.) / 28000.), 0.); }
// How much sky a point sees, and how much of its light comes off the wood. h: metres above the ground.
vec2 canopyField(vec2 c, float h) { float up = smoothstep(4., 20., h); return vec2(mix(1., mix(mix(.62, .36, c.y), .95, up), c.x), c.x * (1. - .7 * up)); }
`;
// Haze: thickness of air along a ray that starts at height y0 and climbs dy over t metres. lAir: x clear air at 300 m (1/m), y mist among the trees, z mist in the valley, w its upper edge. lFog: x even fog (1/m), y its scale height, z the thin layer over the grass (1/m, drawn at Console only).
export const HAZE = `
uniform vec4 lAir, lFog;
float hazeTau1(float a, float H, float y0, float dy, float t) { float k = dy / max(t, .001) / H, x = k * t; a *= exp(-(y0 - 300.) / H); return a * (abs(x) < 1e-3 ? t : (1. - exp(-x)) / k); }
float hazeTau(float y0, float dy, float t) { return hazeTau1(lAir.x, 420., y0, dy, t) + (lFog.x > 0. ? hazeTau1(lFog.x, lFog.y, y0, dy, t) : 0.); }
`;

// ---- pieces of three.js that this game replaces, for every built-in material ----
const LIT_PARS = FIELD + `
uniform vec3 lAmb[ 12 ]; uniform vec4 lWet, lCars[ 8 ]; uniform int lCarN; uniform float lampsOff;                       // light from +x -x +y -y +z -z: in the open, and in the wood; lWet: wet, rain, frost, standing water
#if ! defined( LEAF ) && ! defined( NO_AO )
uniform highp sampler2D lAo; uniform mat4 lAoVP; uniform vec4 lAoCam;
#endif
vec3 ltP = vec3( 0. ), ltPud = vec3( 0. ); vec4 ltF = vec4( 0., 0., 0., 1. ); vec2 ltV = vec2( 1., 0. ); float ltAo = 1., ltCon = 1., ltSun = 0., ltWet = 0.;
float ltOpen = 1.; vec4 ltNear = vec4( 0. );                                                 // FILM: ltOpen: share of all directions that near things leave open; ltNear: the light that comes from them (xyz); w 1 = a puddle's mirror picture instead (Console)
vec3 ambSet( vec3 n, float w ) { vec3 q = n * n; int x = n.x > 0. ? 0 : 1, y = n.y > 0. ? 2 : 3, z = n.z > 0. ? 4 : 5; return mix( lAmb[ x ], lAmb[ x + 6 ], w ) * q.x + mix( lAmb[ y ], lAmb[ y + 6 ], w ) * q.y + mix( lAmb[ z ], lAmb[ z + 6 ], w ) * q.z; }
void litPlace( vec3 viewPos ) {
  ltP = cameraPosition - viewPos * mat3( viewMatrix ); ltF = fieldAt( ltP.xz ); ltV = canopyField( ltF.rg, ltP.y - ltF.b );
  #if ! defined( LEAF ) && ! defined( NO_AO )
  if ( lAoCam.w > .5 ) { // last frame's contact shadows, where they still fit
    vec4 q = lAoVP * vec4( ltP - lAoCam.xyz, 1. ); vec2 uv = q.xy / q.w * .5 + .5; vec4 a = textureLod( lAo, uv, 0. ), b; vec2 e = abs( uv - .5 ); float tol = q.w * min( .008 + .0015 * q.w, .05 ), da = abs( a.y - q.w ), db;
    if ( da > tol ) { // FILM: this one belongs to something before or behind (the rim of a stone): of its three neighbours on this side take the one that fits best
      vec2 ts = vec2( textureSize( lAo, 0 ) ), o = ( step( .5, fract( uv * ts ) ) * 2. - 1. ) / ts; b = textureLod( lAo, uv + vec2( o.x, 0. ), 0. ); db = abs( b.y - q.w ); if ( db < da ) { a = b; da = db; }
      b = textureLod( lAo, uv + vec2( 0., o.y ), 0. ); db = abs( b.y - q.w ); if ( db < da ) { a = b; da = db; } b = textureLod( lAo, uv + o, 0. ); db = abs( b.y - q.w ); if ( db < da ) { a = b; da = db; }
    }
    float fit = step( da, .06 * q.w ) * step( max( e.x, e.y ), .5 ), k = floor( a.x ); ltOpen = mix( 1., k / 63., fit ); ltCon = mix( 1., min( ( a.x - k ) / .9375, 1. ), fit * smoothstep( 4. * tol, 1.5 * tol, da ) );      // FILM: two numbers in one: before the point how much sky (63 steps), behind it how much of the sun the small things close by let through
    { float r1 = floor( a.w ) / 63., b1 = ( a.w - r1 * 63. ) / .9375; vec3 c1 = max( vec3( r1, 1. - r1 - b1, b1 ), 0. ); ltNear = vec4( c1 * ( abs( a.z ) * fit / max( dot( c1, vec3( .2126, .7152, .0722 ) ), .01 ) ), step( a.z, - 1e-5 ) * fit ); }
  }
  #endif
  for ( int i = 0; i < lCarN; i ++ ) { // CARS: under a car there is little sky: a box with soft edges, softer the further below its belly (y); w how far it is turned as cos, sin in the second four
    vec4 a = lCars[ i * 2 ]; vec3 d = ltP - a.xyz; float h = - d.y; if ( h < - .25 || h > 2.4 || abs( d.x ) + abs( d.z ) > 5. ) continue; vec4 b = lCars[ i * 2 + 1 ]; vec2 e = abs( vec2( d.x * b.z - d.z * b.w, d.x * b.w + d.z * b.z ) ) - b.xy;
    float o = ( 1. - smoothstep( - .50, .30 + max( h, 0. ) * 1.1, length( max( e, 0. ) ) + min( max( e.x, e.y ), 0. ) ) ) * smoothstep( - .25, .12, h ) * smoothstep( 2.4, .8, h ) * a.w; ltV.x *= 1. - .92 * o; ltAo *= 1. - .5 * o;
  }
}
#ifdef ROOMS
  LIT_ROOMS
#endif
`;
// Rain and frost on things that do not do it themselves. Wants: diffuseColor, roughnessFactor, metalnessFactor, normal.
const LIT_WET = `
#if defined( STANDARD ) && ! defined( LIT_DONE )
#define LIT_DONE
litPlace( vViewPosition );
#ifdef ROOMS
{ vec3 rn = inverseTransformDirection( normal, viewMatrix ); float r = roomSky( ltP, rn ); ltV.x *= r; ltRoom = r; }
#endif
#ifndef OWN_WET
if ( lWet.x + lWet.z > .01 ) {
  vec3 wn = inverseTransformDirection( normal, viewMatrix ); float under = ltF.r * ( 1. - .5 * smoothstep( 6., 18., ltP.y - ltF.b ) ), up = smoothstep( -.3, .7, wn.y ), run = .5 + .5 * sin( ( ltP.x + ltP.z ) * 34. + sin( ltP.y * 3. + ltP.x * 9. ) * 2. );
  ltWet = lWet.x * mix( .55 + .35 * run, 1., up ) * ( 1. - .35 * under )
  #ifdef ROOMS
  * smoothstep( .55, .9, ltRoom )
  #endif
  ; float por = saturate( ( roughnessFactor - .42 ) / .4 ) * ( 1. - metalnessFactor );
  #ifndef SKIN
  diffuseColor.rgb *= mix( 1., .52, por * ltWet );
  #endif
  roughnessFactor = mix( roughnessFactor, mix( .10, .34, por ), ltWet * .85 );
  float fr = min( lWet.z, 1. ) * smoothstep( .45, .85, wn.y ) * ( 1. - under ) * ( 1. - ltWet ) * ( .55 + .9 * fract( sin( dot( floor( ltP * 260. ), vec3( 12.99, 78.2, 37.7 ) ) ) * 43758.5 ) );
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .62, .66, .72 ), saturate( fr * .7 ) ); roughnessFactor = mix( roughnessFactor, .8, saturate( fr ) );
  if ( lWet.z > 1. ) { float sn = saturate( ( lWet.z - 1. ) * 2.2 * smoothstep( .35, .8, wn.y ) * ( 1. - .6 * under ) - .25 * fract( sin( dot( floor( ltP * 60. ), vec3( 12.99, 78.2, 37.7 ) ) ) * 43758.5 ) )
    #ifdef ROOMS
    * smoothstep( .55, .9, ltRoom )
    #endif
    ; diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .74, .77, .82 ), sn ); roughnessFactor = mix( roughnessFactor, .85, sn ); }
}
#endif
#endif
`;
// FILM: of the light from all sides, near things first take what the ground would send (it is replaced by what is really there: ltNear), then the sky
const LIT_AMBIENT = `
#if defined( RE_IndirectDiffuse )
{ vec3 an = inverseTransformDirection( geometryNormal, viewMatrix ), am = max( ambSet( an, ltV.y ) - mix( lAmb[ 3 ], lAmb[ 9 ], ltV.y ) * min( 1. - ltOpen, .5 - .5 * an.y ), vec3( 0. ) ) * ltV.x * ltAo;
  am = PI * ( am + ltNear.xyz * ( 1. - ltNear.w ) );
  #if defined( LIT_ROUGH ) || ! defined( RE_IndirectSpecular )
  irradiance += am;
  #else
  iblIrradiance += am;
  #endif
}
#endif
#if defined( RE_IndirectSpecular ) && ! defined( LIT_ROUGH )
{ float rg = material.roughness; vec3 rv = inverseTransformDirection( normalize( mix( reflect( - geometryViewDir, geometryNormal ), geometryNormal, pow4( rg ) ) ), viewMatrix );
  float woodIn = ltF.r * mix( 1., .5, smoothstep( .25, .9, rv.y ) ), so = saturate( ltAo * ltAo + .15 );                                  // trees stand in front of most of the sky
  #ifdef USE_ENVMAP
  vec3 ro = rg > .7 ? ambSet( rv, 0. ) : getIBLRadiance( geometryViewDir, geometryNormal, rg );
  #else
  vec3 ro = ambSet( rv, 0. );
  #endif
  radiance += mix( ro, ambSet( rv, 1. ) * mix( 1., .75, ltF.g ), woodIn ) * so
  #ifdef ROOMS
  * ltRoom
  #endif
  ;
  #if defined( USE_CLEARCOAT ) && defined( USE_ENVMAP )
  clearcoatRadiance += mix( getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness ), ambSet( rv, 1. ), woodIn ) * so;
  #endif
}
#endif
`;
// Called once by gfx.js after its own patches. C is THREE.ShaderChunk.
export function patchChunks(C, rooms = null) {
  C.lights_pars_begin += rooms ? '#define ROOMS\nfloat ltRoom = 1.;\n' + LIT_PARS.replace('LIT_ROOMS', rooms) : LIT_PARS;
  C.lights_physical_fragment = LIT_WET + C.lights_physical_fragment;
  C.lights_fragment_begin = '#ifndef LIT_DONE\n#define LIT_DONE\nlitPlace( vViewPosition );\n#endif\n' + C.lights_fragment_begin;
  const m = C.lights_fragment_maps, a = m.indexOf('#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )'); C.lights_fragment_maps = m.slice(0, a).replace('iblIrradiance += getIBLIrradiance( geometryNormal );', '') + LIT_AMBIENT;
  // SPEED: light thrown about inside the roughness matters for bare metal; on earth, bark, cloth and paint it is less than one part in a hundred.
  { const A = 'vec3 singleScatter = BRDF_GGX( lightDir, viewDir, normal, material );', c = C.lights_physical_pars_fragment; if (c.split(A).length === 2) C.lights_physical_pars_fragment = c.replace(A, A + '\n#ifdef LIT_ROUGH\nreturn singleScatter;\n#else\nif ( max3( material.specularColorBlended ) < .09 ) return singleScatter;\n#endif'); }
  C.lights_physical_pars_fragment += '\n#ifdef LIT_ROUGH\n#undef RE_IndirectSpecular\n#endif\n';
  // Rough things work their share of mirrored light out by formula instead of reading three.js's table: the ground needs every one of the 16 textures a shader may have on a Mac.
  { const A = 'uniform sampler2D dfgLUT;', c = C.lights_physical_pars_fragment; if (c.includes(A)) C.lights_physical_pars_fragment = c.replace(/texture2D\( dfgLUT, (vec2\( [^()]+ \)) \)\.rg/g, 'ltDfg( $1 )').replace(A, `
#ifdef LIT_ROUGH
vec2 ltDfg( vec2 u ) { vec4 r = u.x * vec4( - 1., - .0275, - .572, .022 ) + vec4( 1., .0425, 1.04, - .04 ); float a = min( r.x * r.x, exp2( - 9.28 * u.y ) ) * r.x + r.y; return vec2( - 1.04, 1.04 ) * a + r.zw; }
#else
uniform sampler2D dfgLUT;
vec2 ltDfg( vec2 u ) { return texture2D( dfgLUT, u ).rg; }
#endif`); }
  // Opaque things get their haze from the depth pass; see-through things (smoke, glass, dust) get the same haze here.
  C.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vFogRay;\n#endif';
  C.fog_vertex = '#ifdef USE_FOG\nvFogRay = transpose( mat3( viewMatrix ) ) * mvPosition.xyz;\n#endif';
  C.fog_pars_fragment = '#ifdef USE_FOG\nuniform vec3 fogColor; uniform float fogDensity; varying vec3 vFogRay;\n' + HAZE + '\n#endif';
  C.fog_fragment = '#if defined( USE_FOG ) && ! defined( OPAQUE ) && ! defined( ALPHA_TO_COVERAGE )\nfloat fogT = exp( - hazeTau( cameraPosition.y, vFogRay.y, length( vFogRay ) ) );\ngl_FragColor.rgb = mix( fogColor, gl_FragColor.rgb, fogT );\n#endif';
}

// ---- sun shadow for every built-in material: first cascade that covers the point, then the whole-map one ----
export const SUN_SHADOW = `
#if defined( USE_SHADOWMAP ) && defined( SHADOWMAP_TYPE_PCF ) && NUM_DIR_LIGHT_SHADOWS == 4
#ifdef USE_REVERSED_DEPTH_BUFFER
  #define SUNZ( z, b ) ( ( z ) + ( b ) )
#else
  #define SUNZ( z, b ) ( ( z ) - ( b ) )
#endif
// SPEED: the places of the taps are fixed (a sunflower), only their turn changes from pixel to pixel. Written out: no sine, cosine or root for each tap.
mat2 sunTurn( vec2 t, vec2 px ) { return mat2( t.x * px.x, t.y * px.y, - t.y * px.x, t.x * px.y ); }
// FILM: softness in metres. The sun is .0047 of the way wide to each side: what stands 1 m before the wall has an edge of 1 cm, a crown 50 m along the ray one of half a metre.
// t: metres a texel. Four questions first. Straight toward the sun: is what stands in the way more than 2.5, 16 m off (a thin twig high up then nearly loses its shadow, as it does)? And round about, as wide as such a thing would blur: 6, 24 m?
// The wide kernel looks from a little nearer to the sun, or a slope would shade itself.
float sunTaps( sampler2DShadow m, vec3 c, vec2 px, float t, vec2 turn, float zunit ) {
  mat2 W = sunTurn( turn, px / t );
  float D = 40.25 - 3. * texture( m, vec3( c.xy, SUNZ( c.z, 2.5 * zunit ) ) ) - 14. * texture( m, vec3( c.xy + W * vec2( .4 * t, 0. ), SUNZ( c.z, 16. * zunit ) ) ) - 6. * texture( m, vec3( c.xy + W * vec2( -0.0310, 0.0284 ), SUNZ( c.z, 6. * zunit ) ) ) - 17. * texture( m, vec3( c.xy + W * vec2( 0.0128, -0.1400 ), SUNZ( c.z, 24. * zunit ) ) );
  float r = max( .0047 * D, 1.35 * t ); mat2 M = W * r; c.z = SUNZ( c.z, max( .0047 * D - 1.35 * t, 0. ) * 3.2 * zunit );
  float s = texture( m, vec3( c.xy + M * vec2( 0.15597, 0.24291 ), c.z ) )
    + texture( m, vec3( c.xy + M * vec2( -0.48340, -0.12775 ), c.z ) )
    + texture( m, vec3( c.xy + M * vec2( 0.57158, -0.29994 ), c.z ) )
    + texture( m, vec3( c.xy + M * vec2( -0.25895, 0.71852 ), c.z ) )
    + texture( m, vec3( c.xy + M * vec2( -0.33383, -0.79910 ), c.z ) )
    + texture( m, vec3( c.xy + M * vec2( 0.86889, 0.40212 ), c.z ) );
#ifdef RICH
  if ( rich > .5 && D > 3. ) { // CONSOLE: twice the looks where the edge is wide
    s += texture( m, vec3( c.xy + M * vec2( -0.0412, -0.4263 ), c.z ) ) + texture( m, vec3( c.xy + M * vec2( 0.4275, 0.3466 ), c.z ) ) + texture( m, vec3( c.xy + M * vec2( -0.6990, 0.2680 ), c.z ) )
      + texture( m, vec3( c.xy + M * vec2( 0.2571, -0.7540 ), c.z ) ) + texture( m, vec3( c.xy + M * vec2( 0.3105, 0.8820 ), c.z ) ) + texture( m, vec3( c.xy + M * vec2( -0.8940, -0.3230 ), c.z ) ); return s / 12.;
  }
#endif
  return s / 6.;
}
#define SUNT( i ) ( ( directionalLightShadows[ i ].shadowNormalBias - .004 ) / 1.1 )
// SPEED: only a part of maps 0 and 1 is drawn, the part the view can see (gfx/shadows.js); sunRect says which. Outside it the next map answers.
uniform vec4 sunRect[ 2 ];
bool sunPart( vec3 c, vec4 r, float e ) { vec2 a = min( c.xy - r.xy, r.zw - c.xy ); return min( a.x, a.y ) > e && c.z > 0. && c.z < 1.; }
bool sunIn( vec3 c, float e ) { vec2 a = abs( c.xy - .5 ); return max( a.x, a.y ) < e && c.z > 0. && c.z < 1.; }
float sunShadow() {
  float n = interleavedGradientNoise( gl_FragCoord.xy + 5.588238 * directionalLightShadows[ 0 ].shadowRadius ), phi = n * PI2, e = .492 - n * .03, e1 = .006 + n * .016; vec2 turn = vec2( cos( phi ), sin( phi ) );
  vec3 c = vDirectionalShadowCoord[ 0 ].xyz;
  if ( sunPart( c, sunRect[ 0 ], e1 ) ) { c.z = SUNZ( c.z, directionalLightShadows[ 0 ].shadowBias ); return sunTaps( directionalShadowMap[ 0 ], c, 1. / directionalLightShadows[ 0 ].shadowMapSize, SUNT( 0 ), turn, directionalLightShadows[ 0 ].shadowIntensity ); }
  c = vDirectionalShadowCoord[ 1 ].xyz;
  if ( sunPart( c, sunRect[ 1 ], e1 ) ) { c.z = SUNZ( c.z, directionalLightShadows[ 1 ].shadowBias ); return sunTaps( directionalShadowMap[ 1 ], c, 1. / directionalLightShadows[ 1 ].shadowMapSize, SUNT( 1 ), turn, directionalLightShadows[ 1 ].shadowIntensity ); }
  c = vDirectionalShadowCoord[ 2 ].xyz; vec2 px;
  if ( sunIn( c, e ) ) { c.z = SUNZ( c.z, directionalLightShadows[ 2 ].shadowBias ); px = directionalLightShadows[ 2 ].shadowRadius / directionalLightShadows[ 2 ].shadowMapSize; mat2 M = sunTurn( turn, px ); return ( texture( directionalShadowMap[ 2 ], vec3( c.xy + M * vec2( 0.31623, 0.00000 ), c.z ) ) + texture( directionalShadowMap[ 2 ], vec3( c.xy + M * vec2( -0.40387, 0.36998 ), c.z ) ) + texture( directionalShadowMap[ 2 ], vec3( c.xy + M * vec2( 0.06182, -0.70440 ), c.z ) ) + texture( directionalShadowMap[ 2 ], vec3( c.xy + M * vec2( 0.50906, 0.66397 ), c.z ) ) + texture( directionalShadowMap[ 2 ], vec3( c.xy + M * vec2( -0.93418, -0.16524 ), c.z ) ) ) / 5.; }
  c = vDirectionalShadowCoord[ 3 ].xyz;
  if ( sunIn( c, .499 ) ) { c.z = SUNZ( c.z, directionalLightShadows[ 3 ].shadowBias ); px = directionalLightShadows[ 3 ].shadowRadius / directionalLightShadows[ 3 ].shadowMapSize; mat2 M = sunTurn( turn, px ); return ( texture( directionalShadowMap[ 3 ], vec3( c.xy + M * vec2( 0.35355, 0.00000 ), c.z ) ) + texture( directionalShadowMap[ 3 ], vec3( c.xy + M * vec2( -0.45154, 0.41365 ), c.z ) ) + texture( directionalShadowMap[ 3 ], vec3( c.xy + M * vec2( 0.06912, -0.78754 ), c.z ) ) + texture( directionalShadowMap[ 3 ], vec3( c.xy + M * vec2( 0.56914, 0.74235 ), c.z ) ) ) / 4.; }
  return 1.;
}
#endif
`;
// SUN_BACK: how far past the edge of its light side a thing still takes sun (minus the cosine). 0 for all that is solid; skin and thin flesh say their own number.
export const SUN_LIGHT = `
#ifndef SUN_BACK
#define SUN_BACK 0.
#endif
{ // the sun (at night the moon): light 0 lights, lights 1..3 only carry its wider shadow maps
  getDirectionalLightInfo( directionalLights[ 0 ], directLight ); directLight.color *= ltF.a;
  #ifdef SUN_EXTRA
  directLight.color *= SUN_EXTRA;
  #endif
  if ( directLight.color.r + directLight.color.g > .002 ) {
    #ifdef USE_SHADOWMAP
    #ifndef LEAF
    if ( dot( geometryNormal, directLight.direction ) <= SUN_BACK ) directLight.color = vec3( 0. ); else                 // SPEED: turned away from the sun: nothing to ask the shadow maps
    #endif
    if ( receiveShadow ) { ltSun = sunShadow() * ltCon; directLight.color *= ltSun; }
    #endif
    if ( directLight.color.r + directLight.color.g > 0. ) RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  }
}`;

// ---- sky ----
export const SKY_V = `out vec3 vDir; void main() { gl_Position = vec4(position.xy, 0., 1.);
  vec4 v = vec4((position.x + projectionMatrix[2][0]) / projectionMatrix[0][0], (position.y + projectionMatrix[2][1]) / projectionMatrix[1][1], -1., 0.); vDir = transpose(mat3(viewMatrix)) * v.xyz; gl_Position.z = ZFAR; }`;
// The sky's own light comes from a small table (half a turn of azimuth away from the sun x elevation), clouds from photographs of real ones, lit anew.
export const SKYLIB = `
uniform sampler2D skyTex, cloudTex; uniform vec3 sunDir, sunCol, lSunUp, lMoon, lCloudSun, lCloudSky; uniform vec4 lCloud, lSky;
vec3 skyTap(vec2 p) { return textureLod(skyTex, p / vec2(48., 32.), 0.).rgb; }
vec3 skyAir(vec3 d) { float da = abs(mod(atan(d.x, -d.z) - lSky.x + 9.42477796, 6.28318531) - PI) / PI, v = sqrt(asin(clamp(d.y, 0., 1.)) / (.5 * PI)); vec2 p = vec2(da * 47. + .5, v * 31. + .5), f = fract(p - .5), c = p - f;   // smooth (B-spline) read in four
  vec2 a = f * f, b = a * f, w0 = (1. - 3. * f + 3. * a - b) / 6., w1 = (4. - 6. * a + 3. * b) / 6., w3 = b / 6., w2 = 1. - w0 - w1 - w3, s0 = w0 + w1, s1 = w2 + w3, o0 = c - 1. + w1 / s0, o1 = c + 1. + w3 / s1;
  return (skyTap(vec2(o0.x, o0.y)) * s0.x + skyTap(vec2(o1.x, o0.y)) * s1.x) * s0.y + (skyTap(vec2(o0.x, o1.y)) * s0.x + skyTap(vec2(o1.x, o1.y)) * s1.x) * s1.y; }
// FILM: cloudTex holds the clouds of photographed evening skies, all turned until the sun of the photograph stands in the middle (light.js turns them with ours).
// Upper half: R heaped cloud (thin rims low, cores high), G its light against the light of the whole sky in stops, B broken high cloud. Lower half: R light of the high cloud, G a closed grey sky, B ice cloud and the trails of airliners.
// lCloud has the amounts of heaped, high and grey cloud and the turn, lHigh.x the amount of ice.
uniform vec4 lHigh;
vec2 cloudUv(vec3 d) { return vec2(atan(d.x, -d.z) / 6.28318531 + lCloud.w, 1. - asin(clamp(d.y, 0., 1.)) / (.5 * PI)); }
float heap(float a, float k) { float t = .86 - .86 * k; return smoothstep(t, t + .34, a) * step(.004, k); }
float high(float a, float k) { float t = .5 - .5 * k; return smoothstep(t, t + .55, a) * step(.004, k); }
float deck(float a, float z) { return smoothstep(1.02 - 1.70 * z, 1.70 - 1.70 * z, a); }                                                                                  // the grey layer: first in banks with gaps, then closed
float cloudThick(vec3 d) { vec2 u = cloudUv(d); vec2 c = textureLod(cloudTex, vec2(u.x, u.y * .4985 + .0005), 0.).rb, e = textureLod(cloudTex, vec2(u.x, .5005 + u.y * .4985), 0.).gb; return max(max(heap(c.x, lCloud.x), max(high(c.y, lCloud.y) * .72, e.y * lHigh.x * .30)), deck(e.x, lCloud.z)); }
float cloudPass(vec3 d) { float a = cloudThick(d); return 1. - .94 * a; }                                                                       // share of the sun that gets through
// Light of a cloud: g = its stops from the photograph, more toward the sun and a little more opposite to it. Dim parts carry the colour of the sky, bright ones that of the sun.
vec3 cloudLight(float g, float fw) { float v = exp2(g * 5.4 - 3.) * fw; return lCloudSky * (.86 * (1. - exp(-1.9 * v))) + lCloudSun * (max(v - .42, 0.) * .43); }
`;
export const SKY_F = `
in vec3 vDir; layout(location = 0) out vec4 o; uniform float disc; uniform vec3 lGal; uniform sampler2D noiseTex;
` + SKYLIB + `
void main() {
  vec3 d = normalize(vDir); float c = clamp(dot(d, sunDir), -1., 1.), up = max(d.y, 0.), fr = max(c, 0.), bk = max(-c, 0.); vec3 air = skyAir(d), col = air;
  #ifndef ENV
  col *= 1. - .27 * clamp(lSky.w * 1.5, 0., 1.) * smoothstep(0., .22, up); // the open night sky stands darker than the glow at its foot
  #endif
  float cu = clamp(dot(d, lSunUp), -1., 1.), ad = degrees(acos(cu)); vec3 glow = vec3(0.);
  #ifndef ENV
  if (lSky.w > .01) { // the Milky Way: a band with dark lanes, only a breath brighter than the sky
    float b = dot(d, lGal); vec3 e1 = normalize(cross(lGal, vec3(.31, .2, .93))), e2 = cross(lGal, e1); float l = atan(dot(d, e2), dot(d, e1)); vec2 p = vec2(l * .9, b * 1.6); float n = textureLod(noiseTex, p, 0.).r * .6 + textureLod(noiseTex, p * 3.1 + .3, 0.).b * .4, lane = textureLod(noiseTex, vec2(l * .55 + .2, b * 2.2), 0.).g;
    glow += lSky.w * vec3(.052, .058, .072) * exp(-b * b * 34.) * (.35 + 1.1 * n) * (1. - .75 * exp(-b * b * 300.) * smoothstep(.35, .7, lane)) * smoothstep(.05, .5, up) * (1. - .7 * smoothstep(0., .5, lSky.y)); }
  { float a = degrees(acos(clamp(dot(d, lMoon), -1., 1.))); if (lSky.y > 0. && a < 12.) { // the moon, lit by the real sun, a little larger than life
      float r = .36; vec3 p = (d - lMoon * dot(d, lMoon)) / sin(radians(r)); float q = dot(p, p); vec3 n = p - lMoon * sqrt(max(1. - q, 0.)); float sea = .72 + .28 * smoothstep(-.35, .3, sin(p.x * 2.3 + p.y * 4.1 + 1.) * sin(p.y * 3.1 - p.x * 1.7) + .3 * sin(p.x * 9. + p.z * 7.));
      glow += lSky.y * vec3(1., .96, .88) * (smoothstep(1.06, .94, sqrt(q)) * (sea * smoothstep(-.08, .25, dot(n, lSunUp)) * 5. + .02) + .10 * exp(-a * 1.1) + .035 * exp(-a * .35)); } }
  #endif
  glow += disc * lSky.z * sunCol * (120. * smoothstep(.40, .24, ad) + 2.6 * exp(-ad * .9) + .22 * exp(-ad * .2));
  // clouds, from far to near: ice and airliners' trails, broken high cloud, heaps, the grey deck
  vec2 u = cloudUv(d); vec3 A = textureLod(cloudTex, vec2(u.x, u.y * .4985 + .0005), 0.).rgb, B = textureLod(cloudTex, vec2(u.x, .5005 + u.y * .4985), 0.).rgb;
  float k = heap(A.r, lCloud.x), hi = high(A.b, lCloud.y), ice = B.b * lHigh.x, dk = deck(B.g, lCloud.z), fw = 1.12 + .42 * bk * bk + 2.3 * fr * fr * fr + 3. * pow(fr, 40.), far_ = 1. - exp(-up * 20.); col += glow * exp(-6. * max(k, dk) - 2.2 * hi - .7 * ice);
  col = mix(col, lCloudSky * .85 + lCloudSun * (.26 + .7 * fr * fr * fr + 1.6 * pow(fr, 24.)), ice * .72 * far_); col = mix(col, cloudLight(B.r, fw), hi * .94 * far_); col = mix(col, cloudLight(A.g, fw), k * mix(.3, 1., far_));
  float banks = smoothstep(.95, .45, lCloud.z); vec3 grey = lCloudSky * mix(.55 + .8 * B.g, 1.32 - .72 * dk + .25 * (B.g - .5), banks) * (1. + .22 * up + .25 * pow(max(cu, 0.), 3.)) + lSky.z * sunCol * .10 * pow(max(cu, 0.), 24.); { grey += lCloudSun * (1. - dk) * (1. - dk) * (.5 + .63 * pow(fr, 6.) + 1.5 * pow(fr, 40.)); col = mix(col, grey, dk * mix(1., .35 + .65 * (1. - exp(-up * 9.)), smoothstep(1., .5, lCloud.z))); }
  col = mix(col, air * mix(vec3(1.), lCloudSky / max(air, 1e-4), lCloud.z), exp(-up * 34.) * .8);                                                                             // everything sinks into the haze at the horizon
  #ifdef ENV
    col = min(col, 8.); vec3 ground = lAmbG; col = mix(ground, col, smoothstep(-.05, .035, d.y));
  #endif
  o = vec4(min(col, 900.), 1.);
}`;
// lField is laid out anew when the crowns, the ground, the sun or the clouds have changed.
export const FIELD_F = `
in vec2 vUv; layout(location = 0) out vec4 o; uniform sampler2D canopyT; uniform highp sampler2D heightT, farT, farSunT; uniform float farN, farY;
` + SKYLIB + `
void main() {
  bool far = vUv.x > .5; vec2 p = vec2(fract(vUv.x * 2.), vUv.y), xz = far ? p * 28000. - 14000. : p * 2048. - 1024.; vec4 f = vec4(0.);
  if (far) { vec2 q = clamp((xz + 14000.) / (28000. / (farN - 1.)), 0., farN - 1.001); ivec2 i = ivec2(q); vec2 g = fract(q); f.b = mix(mix(texelFetch(farT, i, 0).r, texelFetch(farT, i + ivec2(1, 0), 0).r, g.x), mix(texelFetch(farT, i + ivec2(0, 1), 0).r, texelFetch(farT, i + ivec2(1), 0).r, g.x), g.y); f.rg = texture(farSunT, p).rg; }
  else { vec2 t = vec2(.5) / vec2(textureSize(canopyT, 0)); f = (texture(canopyT, p + t) + texture(canopyT, p - t) + texture(canopyT, p + vec2(t.x, -t.y)) + texture(canopyT, p + vec2(-t.x, t.y))) * .25; f.g /= max(f.r, .02); f.b = texelFetch(heightT, ivec2(clamp(xz + 1024., 0., 2047.)), 0).r; }
  // Where does the ray to the sun cross the cloud deck, and what of it do we see there? (the photographs are a dome over the camera's country)
  vec3 s = sunDir; float deck = 1300., t = deck / max(s.y, .06); f.a = 1.;
  if (lCloud.x + lCloud.y + lCloud.z > .01) { vec3 q = vec3(xz.x, f.b - 300., xz.y) + s * t; vec3 n = normalize(vec3(q.x, max(deck, 1.), q.z)), e = normalize(vec3(-n.z, 0., n.x)) * .006, h = cross(e, n); f.a = (cloudPass(n + e) + cloudPass(n - e) + cloudPass(n + h) + cloudPass(n - h)) * .25; }
  o = f;
}`;
export const FARSUN_F = `
in vec2 vUv; layout(location = 0) out vec4 o; uniform highp sampler2D farT; uniform sampler2D farS; uniform float farN; uniform vec3 sunDir;
float ht(vec2 xz) { vec2 q = clamp((xz + 14000.) / (28000. / (farN - 1.)), 0., farN - 1.001); ivec2 i = ivec2(q); vec2 g = fract(q); return mix(mix(texelFetch(farT, i, 0).r, texelFetch(farT, i + ivec2(1, 0), 0).r, g.x), mix(texelFetch(farT, i + ivec2(0, 1), 0).r, texelFetch(farT, i + ivec2(1), 0).r, g.x), g.y); }
void main() { vec2 xz = vUv * 28000. - 14000.; float y = ht(xz) + 6., l = length(sunDir.xz), k = sunDir.y / max(l, 1e-3), v = 1.; vec2 d = sunDir.xz / max(l, 1e-3);
  for (float t = 40., i = 0.; i < 40.; i++, t = t * 1.09 + 22.) v = min(v, .5 + (y + k * t - ht(xz + d * t)) / (t * .03 + 6.)); o = vec4(clamp(v, 0., 1.), texture(farS, vUv).g, 0., 1.); }`;

// ---- shared by the depth-based passes ----
export const DEPTH = `
uniform highp sampler2D depth; uniform vec4 view4; uniform mat3 viewM; uniform vec3 camPos; uniform vec2 zp;
#ifdef REV
  #define ISSKY(d) (d <= 0.)
  float lin(float d) { return zp.y / (d + zp.x); }
#else
  #define ISSKY(d) (d >= 1.)
  float lin(float d) { return zp.y / (d * 2. - 1. + zp.x); }
#endif
vec3 vpos(vec2 uv, float z) { vec2 n = uv * 2. - 1.; return vec3((n + view4.zw) * view4.xy * z, -z); }
`;

// FILM: a short look from a point toward the sun, over the depth picture: grass at its foot, stones in a wall, fingers on a stock, all that is finer than the shadow maps. It takes away sun only, never the light of the sky.
// q: the point (metres, camera space), n its face, px: metres a pixel there. 1 = nothing in the way.
const CONTACT = `
uniform vec3 sunDir, sunCol; float dl(ivec2 p) { return lin(texelFetch(depth, p, 0).r); }
float contact(vec3 q, float z, vec3 n, float px, float j) {
  vec3 l = sunDir * viewM; float nl = dot(n, l); if (sunCol.r + sunCol.g < .002 || z > 130. || nl <= 0.) return 1.; ivec2 S = textureSize(depth, 0); float R = clamp(.09 + .032 * z, .1, 2.2) * smoothstep(130., 90., z), see = 1.; q += n * (px * (.9 + 1.4 * (1. - nl)) + .0015); float e = .002 + .35 * px / clamp(-dot(n, normalize(q)) * 2., .2, 1.);
  for (int i = 0; i < CON_STEPS; i++) { float t = (float(i) + j) / float(CON_STEPS); t = R * t * (.35 + .65 * t); vec3 p = q + l * t; if (p.z > -.06) break; vec2 u = (p.xy / (-p.z * view4.xy) - view4.zw) * .5 + .5; if (min(u.x, u.y) < 0. || max(u.x, u.y) > 1.) break;
    float d = -p.z - dl(ivec2(u * vec2(S))); if (d > e && d < .025 + .008 * z + .3 * t) see *= mix(.38, 1., smoothstep(.75, 1., t / R)); }      /* one step behind something: a blade of grass, half shade. Two and three: a stone, dark */
  return mix(1., see, smoothstep(0., .02 + .008 * z, nl)); }      // where the sun only grazes far ground, each bump of the mesh would throw a shadow: rows of dark patches
vec2 cPack(vec3 c, float r) { float y = lumi(c), t = c.r + c.g + c.b + 1e-7; return vec2(y, floor(clamp(c.r / t, 0., 1.) * 62.999 + r) + clamp(c.b / t + (r - .5) * .034, 0., 1.) * .9375); }      // r: a dot of noise, so that what is averaged over many pictures does not stick on a step
vec3 cOpen(vec2 q) { float r = floor(q.y) / 63., b = (q.y - floor(q.y)) / .9375; vec3 c = max(vec3(r, 1. - r - b, b), 0.); return c * (abs(q.x) / max(lumi(c), .01)); }
float pack2(float ao, float con) { return floor(clamp(ao, 0., 1.) * 63. + .5) + clamp(con, 0., 1.) * .9375; }
`;

// FILM: what the last picture knew about the same spot. Read at a point thrown a little to and fro, which over some pictures is a soft read; nothing where another thing stood there.
// Gives back three numbers (open share, contact, whether it fits at all) and the light thrown over by near things.
const OLDER = `
uniform highp sampler2D lAo; uniform mat4 lAoVP; uniform vec4 lAoCam; uniform float step60;
vec3 older(vec3 P, vec2 r, out vec3 sent) { sent = vec3(0.); if (lAoCam.w < .5) return vec3(0.); vec4 q = lAoVP * vec4(viewM * P + camPos - lAoCam.xyz, 1.); vec2 u = q.xy / q.w * .5 + .5; if (q.w < .02 || min(u.x, u.y) < 0. || max(u.x, u.y) > 1.) return vec3(0.);
  ivec2 S = textureSize(lAo, 0); vec4 a = texelFetch(lAo, clamp(ivec2(u * vec2(S) + r), ivec2(0), S - 1), 0); if (a.z < 0. || abs(a.y - q.w) > .006 + .025 * q.w) return vec3(0.); float k = floor(a.x); sent = cOpen(a.zw); return vec3(k / 63., (a.x - k) / .9375, 1.); }
vec4 packAll(float open_, float con, vec3 sent, float z, vec2 r) { vec2 c = cPack(sent, r.y); return vec4(floor(clamp(open_, 0., 1.) * 62.999 + r.x) + clamp(con + (r.y - .5) * .034, 0., 1.) * .9375, z, c); }
`;
// How much of all directions near things take away, and what light comes from them instead. FILM: after "Screen Space Indirect Lighting with Visibility Bitmask" (Therrien, Levesque, Gilet 2023): half a circle in 32 parts, each look shuts the parts
// between the front of a thing and its back, so a blade of grass or a twig is thin and light passes behind it. The parts are cut so that each counts the same for a matt surface. What a look finds gives the parts it shuts first the colour the last picture showed there:
// a sunlit wall lights the man before it, his boots darken the ground they stand on. Reach: a metre and a half close by, nine metres far away.
export const AO = DEPTH + CONTACT + OLDER + `
#ifdef FULLNEAR
#define SLICES 2
#else
#define SLICES 1    // one cut through the half ball for each picture; what the last pictures found fills in the rest
#endif
in vec2 vUv; layout(location = 0) out vec4 o; uniform float frame; uniform sampler2D past; uniform mat4 prevVP; uniform vec3 camMove; uniform float bounce;
int bits(uint v) { v = v - ((v >> 1) & 0x55555555u); v = (v & 0x33333333u) + ((v >> 2) & 0x33333333u); return int((((v + (v >> 4)) & 0x0F0F0F0Fu) * 0x01010101u) >> 24); }
void main() {
  ivec2 S = textureSize(depth, 0), p = min(ivec2(gl_FragCoord.xy) * 2, S - 1); vec2 px = 1. / vec2(S), uv = (vec2(p) + .5) * px; float d = texelFetch(depth, p, 0).r, z = lin(d);
  if (ISSKY(d) || z > 400.) { o = vec4(63.9375, ISSKY(d) ? 6e4 : z, 0., 1.); return; }
  vec3 P = vpos(uv, z), V = normalize(-P);
  float l = dl(max(p - ivec2(1, 0), ivec2(0))), r = dl(min(p + ivec2(1, 0), S - 1)), b = dl(max(p - ivec2(0, 1), ivec2(0))), t = dl(min(p + ivec2(0, 1), S - 1));
  vec3 dx = abs(l - z) < abs(r - z) ? P - vpos(uv - vec2(px.x, 0.), l) : vpos(uv + vec2(px.x, 0.), r) - P, dy = abs(b - z) < abs(t - z) ? P - vpos(uv - vec2(0., px.y), b) : vpos(uv + vec2(0., px.y), t) - P, N = normalize(cross(dx, dy));
  float g0 = ign(gl_FragCoord.xy), g1 = ign(gl_FragCoord.yx + 31.), n1 = fract(g0 + frame * .61803399), n2 = fract(g1 + frame * .75487767), n3 = fract(g0 * 5.13 + frame * .56984029), vis = 0., wsum = 1e-4; vec2 PS = vec2(textureSize(past, 0)), asp = vec2(px.x / px.y, 1.);
  float Rb = clamp(z * .25, 2., 9.), rs = min(Rb / (z * view4.y) * .5, .48); vec3 sent = vec3(0.); vec4 pq = prevVP * vec4(viewM * P + camMove, 1.); vec2 slip = pq.xy / pq.w * .5 + .5 - uv; if (dot(slip, slip) > .09) slip = vec2(0.);
  float con = 1.;
#if CON_STEPS > 0
  con = contact(P, z, N, z * view4.y * 2. * px.y, n3);
#endif
  if (rs < px.y * 1.5) { o = vec4(pack2(1., con), z, 0., 1.); return; }
  for (int s = 0; s < SLICES; s++) {
    float ph = (float(s) + n1) * PI / float(SLICES); vec2 om = vec2(cos(ph), sin(ph)); vec3 D = vec3(om, 0.), O = D - dot(D, V) * V, A = normalize(cross(D, V)), pN = N - A * dot(N, A); float lN = length(pN), cN = clamp(dot(pN, V) / max(lN, 1e-4), 0., 1.), sN = sign(dot(O, pN)) * sqrt(1. - cN * cN); uint shut = 0u;
    for (int k = 0; k < 2; k++) { float sd = float(k) * 2. - 1.;
      for (int i = 0; i < AO_STEPS; i++) { float q = (float(i) + n2) / float(AO_STEPS); q = q * q * (.25 + .75 * q); vec2 su = uv + om * asp * sd * max(rs * q, px.y * (1. + float(i))); vec3 e = vpos(su, dl(clamp(ivec2(su * vec2(S)), ivec2(0), S - 1))) - P; float L2 = dot(e, e), L = sqrt(L2); if (L > Rb * (.7 + .3 * n3)) continue;
        float th = .16 + 1.2 * L, ev = dot(e, V); vec2 c = vec2(ev / L, (ev - th) / sqrt(max(L2 - 2. * th * ev + th * th, 1e-6))), sn = sd * sqrt(max(1. - c * c, 0.));      // cosine and sine, against the eye, of the front and of the back
        vec2 up = c * cN + sn * sN, x = mix(vec2(sd * .5 + .5), .5 + .5 * (sn * cN - c * sN), step(0., up)); float x0 = min(x.x, x.y), x1 = max(x.x, x.y); uint a = uint(clamp(x0 * 32. + n2 * .98, 0., 32.)), m = uint(clamp(x1 * 32. + n2 * .98, 0., 32.)); if (m <= a) continue;
        uint w = (m - a >= 32u ? 0xFFFFFFFFu : ((1u << (m - a)) - 1u) << a) & ~shut; if (w == 0u) continue; shut |= w; vec2 hu = su + slip; if (min(hu.x, hu.y) > 0. && max(hu.x, hu.y) < 1.) sent += min(texelFetch(past, ivec2(hu * PS), 0).rgb, vec3(40.)) * (float(bits(w)) * lN); }
    }
    vis += lN * float(32 - bits(shut)); wsum += lN * 32.;
  }
  vis /= wsum; sent *= bounce / wsum;
#ifndef FULLNEAR
  { vec3 h; vec3 q = older(P, (vec2(n3, fract(n1 * 7.7)) - .5) * 1.3, h); if (q.z > .5) { float al = 1. - pow(.84, step60); vis = mix(q.x, vis, al); con = mix(q.y, con, max(al, .22)); sent = mix(h, sent, al); } }
#endif
  o = packAll(vis, con, sent, z, vec2(fract(g1 * 3.7 + frame * .61803399), fract(g0 * 9.1 + frame * .75487767)));
}`;
// CONSOLE: the same look at every pixel, and the half-size answers (sky, thrown light) laid out over them by depth. A puddle (the ground writes .75 into alpha) gets what it mirrors instead.
export const CON = DEPTH + CONTACT + OLDER + `
in vec2 vUv; layout(location = 0) out vec4 o; uniform sampler2D aoTex, cur; uniform float frame, mirror;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), S = textureSize(depth, 0), H = textureSize(aoTex, 0) - 1; float d = texelFetch(depth, p, 0).r, z = lin(d); if (ISSKY(d) || z > 400.) { o = vec4(63.9375, ISSKY(d) ? 6e4 : z, 0., 0.); return; }
  vec2 q = gl_FragCoord.xy * .5 - .25, f = fract(q - .25); ivec2 b = ivec2(floor(q - .25)); float ws = 1e-4, ao = 1e-4; vec3 sent = vec3(0.);
  for (int k = 0; k < 4; k++) { ivec2 c = ivec2(k & 1, k >> 1); vec4 a = texelFetch(aoTex, clamp(b + c, ivec2(0), H), 0); vec2 bw = mix(1. - f, f, vec2(c)); float w = (bw.x * bw.y + .02) * max(0., 1. - abs(a.y - z) / (.06 * z)); ws += w; ao += floor(a.x) / 63. * w; sent += cOpen(a.zw) * w; }
  vec2 px = 1. / vec2(S), uv = (vec2(p) + .5) * px; vec3 P = vpos(uv, z); float l = dl(max(p - ivec2(1, 0), ivec2(0))), r = dl(min(p + ivec2(1, 0), S - 1)), e = dl(max(p - ivec2(0, 1), ivec2(0))), t = dl(min(p + ivec2(0, 1), S - 1)), j = fract(ign(gl_FragCoord.xy) + frame * .61803399);
  vec3 dx = abs(l - z) < abs(r - z) ? P - vpos(uv - vec2(px.x, 0.), l) : vpos(uv + vec2(px.x, 0.), r) - P, dy = abs(e - z) < abs(t - z) ? P - vpos(uv - vec2(0., px.y), e) : vpos(uv + vec2(0., px.y), t) - P;
  { float n3 = fract(ign(gl_FragCoord.yx + 31.) + frame * .75487767), vis = ao / ws, con = contact(P, z, normalize(cross(dx, dy)), z * view4.y * 2. * px.y, j); vec3 h, q = older(P, (vec2(j, n3) - .5) * 1.6, h); sent /= ws; if (q.z > .5) { float al = 1. - pow(.84, step60); vis = mix(q.x, vis, al); con = mix(q.y, con, max(al, .3)); sent = mix(h, sent, al); } o = packAll(vis, con, sent, z, vec2(n3, fract(j * 9.1))); }
  if (mirror > .5 && abs(texelFetch(cur, p, 0).a - .75) < .02) { // still water lies level: its mirror ray is the ray of the eye with the height turned over
    vec3 n = vec3(0., 1., 0.) * viewM, R = reflect(normalize(P), n); float s0 = 0., s1 = .06 + .02 * z * (1. + j); o.zw = vec2(0.);
    for (int i = 0; i < 18; i++) { vec3 a = P + R * s1; if (a.z > -.1) break; vec2 u = (a.xy / (-a.z * view4.xy) - view4.zw) * .5 + .5; if (min(u.x, u.y) < 0. || max(u.x, u.y) > 1.) break; float g = dl(ivec2(u * vec2(S))), over = -a.z - g;
      if (over > 0. && over < (s1 - s0) * 1.6 + .1) { for (int k = 0; k < 4; k++) { float m = (s0 + s1) * .5; a = P + R * m; u = (a.xy / (-a.z * view4.xy) - view4.zw) * .5 + .5; if (-a.z > dl(ivec2(u * vec2(S)))) s1 = m; else s0 = m; } vec2 v = smoothstep(vec2(0.), vec2(.06), min(u, 1. - u)); o.zw = cPack(min(texelFetch(cur, ivec2(u * vec2(S)), 0).rgb, vec3(40.)) + 1e-4, .5); o.z *= -1.; if (min(v.x, v.y) < j) o.z = 0.; break; }
      s0 = s1; s1 = s1 * 1.32 + .05; }
  }
}`;

const AIRLIB = HAZE + FIELD + `
uniform sampler2D horizonTex, noiseTex; uniform vec3 sunDir, sunCol, lFogC; uniform float time;
vec3 hz(vec3 d) { return textureLod(horizonTex, vec2(atan(d.x, -d.z) / (2. * PI), .5), 0.).rgb; }
float phase(float c, float g) { float q = 1. + g * g - 2. * g * c; return (1. - g * g) / (4. * PI * q * sqrt(q)); }
// Damp air between the trees, and mist that fills the low ground up to a level, in slow drifting banks.
float mistAt(vec3 p, vec4 f) { float h = p.y - f.b, n = textureLod(noiseTex, p.xz * .0061 + vec2(time * .0011, h * .006), 0.).r, m = lAir.y * f.r * (.35 + 1.3 * n) * exp(-max(h - 6., 0.) / 9.);
  if (lAir.z > 0.) { float b = textureLod(noiseTex, p.xz * .0017 + vec2(time * .0004, 0.), 0.).g; m += lAir.z * smoothstep(0., 34., lAir.w + (b - .5) * 26. + (n - .5) * 9. - p.y) * (1. - .45 * f.r) * mix(1., n * 1.7, .6); } return m; }
`;

export const VOL = DEPTH + AIRLIB + `
#ifdef RICH
// CONSOLE: the breath of the ground: a layer a metre and a half deep over field and brook, when the air is still and cool. lFog.z: how thick at the grass, 1/m. Between two steps it is added up exactly, so a thin layer needs no more steps.
float breath(float h0, float h1, vec3 w, vec4 f) { float d = h1 - h0, H = 1.5, a = exp(-clamp(h0, -.5, 40.) / H), b = exp(-clamp(h1, -.5, 40.) / H), n = textureLod(noiseTex, w.xz * .013 + vec2(time * .0021, 0.), 0.).r, m = textureLod(noiseTex, w.xz * .0043 - vec2(0., time * .0008), 0.).g;
  return lFog.z * (1. - .8 * f.r) * smoothstep(22., -10., f.b - lAir.w) * smoothstep(.28, .72, m * .65 + n * .35) * (abs(d) < .01 ? a : H * (a - b) / d); }
#endif
in vec2 vUv; layout(location = 0) out vec4 o; uniform float frame; uniform mat4 shM[4]; uniform vec4 sunRect[2]; uniform highp sampler2DShadow sh0, sh1, sh2, sh3; uniform vec4 lLampP[6], lLampC[6], lLampD[6]; uniform float lLampN;
// Glow of a lamp in damp air. All round: a closed form. A beam: six samples, spaced by the angle they are seen under from the lamp.
vec3 lampAir(vec3 dir, float L, float j) { vec3 s = vec3(0.); for (int i = 0; i < 6; i++) { if (float(i) >= lLampN) break; vec3 o = lLampP[i].xyz - camPos; float R = lLampP[i].w, b = dot(o, dir), h2 = max(dot(o, o) - b * b, 1e-3), h = sqrt(h2); if (h > R || b < -R) continue; h = max(h, .35);
    float half1 = sqrt(R * R - min(h2, R * R)), a0 = atan((max(0., b - half1) - b) / h), a1 = atan((min(L, b + half1) - b) / h); if (a1 <= a0) continue; float k = fieldAt(lLampP[i].xz).r, d = lAir.x + lAir.y * (.08 + .30 * k) + lAir.z * .5 + lFog.x * .7;
    if (lLampC[i].w < -1.5) s += lLampC[i].rgb * d * (a1 - a0) / h * .08 * smoothstep(R, R * .5, h);
    else { float w = 0.; for (int q = 0; q < 6; q++) { float a = mix(a0, a1, (float(q) + j) / 6.); vec3 p = dir * (b + h * tan(a)) - o; float r = length(p); w += smoothstep(lLampC[i].w, lLampD[i].w, dot(p / r, lLampD[i].xyz)) * smoothstep(R, R * .4, r) * smoothstep(.2, 3., r); } s += lLampC[i].rgb * d * (a1 - a0) / h * w / 6. * .05; } } return s; }
bool part(vec3 c, vec4 r) { return all(greaterThan(c.xy, r.xy)) && all(lessThan(c.xy, r.zw)); }
bool inside(vec3 c) { vec2 a = abs(c.xy - .5); return max(a.x, a.y) < .495; }
float sunAt(vec3 w) { vec3 c = (shM[0] * vec4(w, 1.)).xyz; if (part(c, sunRect[0])) return texture(sh0, c); c = (shM[1] * vec4(w, 1.)).xyz; if (part(c, sunRect[1])) return texture(sh1, c); c = (shM[2] * vec4(w, 1.)).xyz; if (inside(c)) return texture(sh2, c); c = (shM[3] * vec4(w, 1.)).xyz; return inside(c) ? texture(sh3, c) : 1.; }
void main() {
  ivec2 S = textureSize(depth, 0), p = min(ivec2(gl_FragCoord.xy) * 2, S - 1); vec2 uv = (vec2(p) + .5) / vec2(S); float d = texelFetch(depth, p, 0).r; bool sky = ISSKY(d); float z = sky ? 9000. : lin(d);
  vec3 ray = viewM * vpos(uv, 1.), dir = normalize(ray); float L = z * length(ray), end = min(L, 140.), j = fract(ign(gl_FragCoord.xy) + frame * .618034), c = dot(dir, sunDir), T = 1., t0 = 0., ha = sky ? 0. : lAir.x; vec3 acc = vec3(0.), H = hz(dir), sun = sunCol * (phase(c, .76) * .75 + phase(c, .2) * .25); bool lit = sunCol.r > .001;
#ifdef RICH
  float bh = 1e3;
#endif
  for (int i = 0; i < VOL_STEPS; i++) {
    float t1 = end * pow((float(i) + 1.) / float(VOL_STEPS), 1.5), dt = t1 - t0, t = t0 + dt * j; t0 = t1; vec3 w = camPos + dir * t; vec4 f = fieldAt(w.xz); float s = lit ? sunAt(w) * f.a : 0., a = ha + lFog.x * exp(-(w.y - 300.) / lFog.y), m = mistAt(w, f);
#ifdef RICH
    if (rich > .5 && lFog.z > 0.) { if (bh > 9e2) bh = camPos.y - f.b; float h1 = w.y + dir.y * (t1 - t) - f.b; m += breath(bh, h1, w, f); bh = h1; }
#endif
    float k = a + m, e = exp(-k * dt);
    vec3 src = (a * (H * mix(.5, 1., s) + sun * s * .20) + m * (lFogC * mix(1., .55, f.r) + sun * s * .9)) / max(k, 1e-9); acc += T * (1. - e) * src; T *= e;
  }
  if (lAir.z > 0. && L > end) { float e1 = min(L, 3200.); t0 = end; for (int i = 0; i < 5; i++) { float t1 = end + (e1 - end) * pow((float(i) + 1.) / 5., 2.), dt = t1 - t0; vec3 w = camPos + dir * (t0 + dt * j); t0 = t1; vec4 f = fieldAt(w.xz); float m = mistAt(w, vec4(f.r * .3, f.gba)), e = exp(-m * dt); acc += T * (1. - e) * (lFogC + sun * f.a * .55); T *= e; } }
  if (L > end) { float y1 = camPos.y + dir.y * end, a = sky ? 0. : hazeTau1(lAir.x, 420., y1, dir.y * (L - end), L - end), b = lFog.x > 0. ? hazeTau1(lFog.x, lFog.y, y1, dir.y * (L - end), L - end) : 0.; vec3 e = exp(-a * vec3(.72, 1., 1.6) - b); float mist = b / max(a + b, 1e-9); acc += T * (1. - e) * (H * mix(vec3(.86, .98, 1.12), vec3(1.), mist) + sun * mix(.17, .05, mist));      /* FILM: seen across a valley clear air is blue; only the edge of the sky, tens of km of it, is pale */ T *= dot(e, vec3(.3, .5, .2)); }
  if (lLampN > .5) acc += lampAir(dir, L, j);
  o = vec4(acc, T);
}`;

// Lays the air over the opaque picture: out = light in the air + picture * alpha.
export const AIR = DEPTH + AIRLIB + `
in vec2 vUv; layout(location = 0) out vec4 o; uniform sampler2D aoTex, volTex; uniform float half_;
void main() {
  float d = texelFetch(depth, ivec2(gl_FragCoord.xy), 0).r; bool sky = ISSKY(d); float z = sky ? 6e4 : lin(d);
  if (half_ > .5) { // four half-size neighbours, weighted by how close their depth is
    vec2 q = gl_FragCoord.xy * .5 - .25 ; ivec2 b = ivec2(floor(q - .25)), S = textureSize(aoTex, 0); vec2 f = fract(q - .25); float ws = 0., fit = 9.; vec4 v = vec4(0.);
    for (int k = 0; k < 4; k++) { ivec2 c = ivec2(k & 1, k >> 1), i = clamp(b + c, ivec2(0), S - 1); float az = texelFetch(aoTex, i, 0).g; vec2 bw = mix(1. - f, f, vec2(c)); float e = abs(az - z) / min(z, az), w = (bw.x * bw.y + .02) / (.02 + e); fit = min(fit, e); ws += w; v += texelFetch(volTex, i, 0) * w; }
    o = v / ws; if (fit < .25) return;                              // FILM: a twig or a gap finer than the half-size picture: none of the four knows its distance, their air would give it a pale or dark rim. It is worked out below for this point alone
  }
  vec3 ray = viewM * vpos(vUv, 1.), dir = normalize(ray); float L = min(z, 9000.) * length(ray), c = dot(dir, sunDir), tau = sky ? 0. : hazeTau1(lAir.x, 420., camPos.y, dir.y * L, L), end = min(L, 900.), m = lFog.x > 0. ? hazeTau1(lFog.x, lFog.y, camPos.y, dir.y * L, L) : 0., t0 = 0.;
  for (int i = 0; i < 5; i++) { float t1 = end * pow((float(i) + 1.) / 5., 1.8), dt = t1 - t0; vec3 w = camPos + dir * (t0 + dt * .5); m += mistAt(w, fieldAt(w.xz)) * dt; t0 = t1; }
  vec3 H = hz(dir), sun = sunCol * (phase(c, .76) * .75 + phase(c, .2) * .25); float T = exp(-tau - m); vec3 src = (tau * (H + sun * .15) + m * (lFogC + sun * .22)) / max(tau + m, 1e-6);
  o = vec4(src * (1. - T), T);
}`.replaceAll('half_', 'half1');

// ---- EFFECTS: smoke drawn in half size (gfx.js, halfDraw), laid over the picture. The same four neighbours and weights as the air above; the smoke has met the same depths (aoTex.g)
export const SMOKE = DEPTH + `
in vec2 vUv; layout(location = 0) out vec4 o; uniform sampler2D src, aoTex;
void main() {
  float d = texelFetch(depth, ivec2(gl_FragCoord.xy), 0).r, z = ISSKY(d) ? 6e4 : lin(d); vec2 q = gl_FragCoord.xy * .5 - .5; ivec2 b = ivec2(floor(q)), S = textureSize(aoTex, 0); vec2 f = fract(q); float ws = 0.; vec4 v = vec4(0.);
  for (int k = 0; k < 4; k++) { ivec2 c = ivec2(k & 1, k >> 1), i = clamp(b + c, ivec2(0), S - 1); float az = texelFetch(aoTex, i, 0).g; vec2 bw = mix(1. - f, f, vec2(c)); float w = (bw.x * bw.y + .02) / (.03 + abs(az - z) / min(z, az)); ws += w; v += texelFetch(src, i, 0) * w; }
  o = v / ws; if (o.a < .002 && o.r < .002) discard;
}`;

// ---- temporal antialiasing that also scales the picture up ----
export const TAA = DEPTH + `
in vec2 vUv; layout(location = 0) out vec4 o; uniform sampler2D cur, hist; uniform vec2 size, out_, jitter; uniform mat4 prevVP; uniform vec3 camMove; uniform float reset, step60, flash;
vec3 enc(vec3 c) { c = max(c, 0.); c /= 1. + lumi(c); return vec3(dot(c, vec3(.25, .5, .25)), dot(c, vec3(.5, 0., -.5)), dot(c, vec3(-.25, .5, -.25))); }
vec3 dec(vec3 y) { vec3 c = max(vec3(y.x + y.y - y.z, y.x + y.z, y.x - y.y - y.z), 0.); return c / max(1. - lumi(c), .0015); }
vec3 history(vec2 uv) { // sharp (Catmull-Rom) read of the last picture
  vec2 p = uv * out_, c = floor(p - .5) + .5, f = p - c, w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f), w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f), w12 = w1 + w2, u0 = (c - 1.) / out_, u12 = (c + w2 / w12) / out_, u3 = (c + 2.) / out_;
  vec4 r = vec4(texture(hist, vec2(u12.x, u0.y)).rgb, 1.) * w12.x * w0.y + vec4(texture(hist, vec2(u0.x, u12.y)).rgb, 1.) * w0.x * w12.y + vec4(texture(hist, u12).rgb, 1.) * w12.x * w12.y + vec4(texture(hist, vec2(u3.x, u12.y)).rgb, 1.) * w3.x * w12.y + vec4(texture(hist, vec2(u12.x, u3.y)).rgb, 1.) * w12.x * w3.y; return max(r.rgb / r.a, 0.); }
void main() {
  vec2 q = vUv * size; ivec2 b = ivec2(floor(q - jitter)), S = ivec2(size) - 1; vec3 sum = vec3(0.), m1 = vec3(0.), m2 = vec3(0.), lo = vec3(1e9), hi = vec3(-1e9); float ws = 0., conf = 0., live = 0., dots = 0., now = 0., zmin = 1e9; bool anySky = false;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { ivec2 i = clamp(b + ivec2(x, y), ivec2(0), S); vec2 e = vec2(b + ivec2(x, y)) + .5 + jitter - q; vec4 tx = texelFetch(cur, i, 0); vec3 c = enc(tx.rgb); float w = exp(-2.6 * dot(e, e)); if (abs(tx.a - .625) < .01) dots = 1.; if (abs(tx.a - .375) < .01) live = max(live, exp(-dot(e, e))); if (abs(tx.a - .25) < .01) now = max(now, w); /* EFFECTS: sparks, tracers, burning gas */                   /* WOODS: a wide, even weight; with the narrow one every second point stayed old and the edge of a falling trunk stood in dots */ sum += c * w; ws += w; conf = max(conf, w); m1 += c; m2 += c * c; lo = min(lo, c); hi = max(hi, c); if (x * y == 0) { float d = texelFetch(depth, i, 0).r; zmin = min(zmin, ISSKY(d) ? 3e4 : lin(d)); } }
  vec3 c = sum / ws; if (reset > .5) { o = vec4(dec(c), 1.); return; }
  m1 /= 9.; c = mix(c, m1, dots);      /* FILM: .625 in alpha: this surface is fading in dots just now (a tree changing its detail, a leaf right before the eye, a man). The mean of nine points instead of one: a veil, not a sieve */ vec3 sd = sqrt(max(m2 / 9. - m1 * m1, 0.)), rel = viewM * (vec3((vUv * 2. - 1. + view4.zw - jitter * 2. / size) * view4.xy, -1.) * zmin); vec4 pc = prevVP * vec4(rel + camMove, 1.); vec2 pu = pc.xy / pc.w * .5 + .5; float mv = length((pu - vUv) * out_);
  vec3 h; bool ok = all(greaterThan(pu, vec2(0.))) && all(lessThan(pu, vec2(1.))) && pc.w > 0.; if (ok) h = enc(history(pu)); else h = c;
  if (zmin < 9. && mv > 1.) { vec3 g = enc(texture(hist, vUv).rgb); if (dot(abs(g - m1), vec3(1.)) < dot(abs(h - m1), vec3(1.))) h = g; }   // things that travel with the camera: you, the gun, the dashboard
  float k = mix(1.5, 1., clamp(mv / 6., 0., 1.)); vec3 A = max(m1 - k * sd, lo), B = min(m1 + k * sd, hi), mid = (A + B) * .5, ex = (B - A) * .5 + 1e-4, dv = h - mid, a = abs(dv / ex); float mx = max(a.x, max(a.y, a.z)); if (mx > 1.) h = mid + dv / mx;
  float go = mv / step60, al = clamp(mix(.062, .125, smoothstep(0., 1.5, go)) * conf + .008 + .05 * clamp(go / 20., 0., 1.), .012, 1.); al = min(1. - pow(1. - al, step60), max(al, .15));      /* FILM: go = points of the screen in a sixtieth of a second. While nothing moves twice as much of the past is kept: at 30 pictures a second the dots of leaves and shadow edges settle as they did at 60, and walking keeps at least the last six pictures */
  al = max(al, max(reset, live * .7)); float jump = abs(c.x - h.x) / max(max(c.x, h.x), .02); al = max(al, max(min(now / max(conf, .2), 1.) * .92, flash * .85 * smoothstep(.12, .4, jump))); if (!ok) al = 1.;                   // WOODS: small quick things (a falling leaf) that write alpha .375 are shown at once; averaged over frames they would vanish
                                     // after a cut: a true average of all frames since, so dotted fades and shadow edges settle in a few frames
  o = vec4(dec(mix(h, c, al)), 1.);
}`;

export const DOWN = `
in vec2 vUv; layout(location = 0) out vec4 o; uniform sampler2D src; uniform vec2 px; uniform float first;
vec4 k(vec2 a, vec2 b, vec2 c, vec2 d) { vec3 A = texture(src, vUv + a * px).rgb, B = texture(src, vUv + b * px).rgb, C = texture(src, vUv + c * px).rgb, D = texture(src, vUv + d * px).rgb; if (first < .5) return vec4((A + B + C + D) * .25, 1.); vec4 w = 1. / (1. + vec4(lumi(A), lumi(B), lumi(C), lumi(D)) * .25); return vec4((A * w.x + B * w.y + C * w.z + D * w.w) / dot(w, vec4(1.)), 1.); }
void main() { vec3 r = k(vec2(-1, -1), vec2(1, -1), vec2(-1, 1), vec2(1, 1)).rgb * .5 + (k(vec2(-2, -2), vec2(0, -2), vec2(-2, 0), vec2(0, 0)).rgb + k(vec2(2, -2), vec2(0, -2), vec2(2, 0), vec2(0, 0)).rgb + k(vec2(-2, 2), vec2(0, 2), vec2(-2, 0), vec2(0, 0)).rgb + k(vec2(2, 2), vec2(0, 2), vec2(2, 0), vec2(0, 0)).rgb) * .125; o = vec4(r, 1.); }`;
export const UP = `
in vec2 vUv; layout(location = 0) out vec4 o; uniform sampler2D src; uniform vec2 px; uniform float amount;
void main() { vec3 r = texture(src, vUv).rgb * 4.; for (int i = 0; i < 4; i++) { vec2 d = vec2(i & 1, i >> 1) * 2. - 1.; r += texture(src, vUv + d * px).rgb; r += 2. * texture(src, vUv + (i < 2 ? vec2(d.x, 0.) : vec2(0., d.x)) * px).rgb; } o = vec4(r / 16. * amount, 0.); }`;
// EYES: light adaptation, the only place where it happens. r: exposure now, g: how bright it is, b: the slow part (stops), a: the camera's hunting.
// Eyes: into the light 63 % in .4 s. Into the dark the pupil gives 1.2 stops in a second and a half, the rest comes in twelve seconds, and one bright lamp takes it away again. shut: how much a roof takes (1 open sky .. 3.2).
// The body camera: strong, sure of itself and late: it waits until it is .35 stop wrong, then runs there and a little too far.
export const EXPOSE = `
in vec2 vUv; layout(location = 0) out vec4 o; uniform sampler2D src, prev; uniform float dt, shut, cam; uniform vec4 lEye;
void main() { float s = 0., w = 0., wide = cam > .5 ? 9. : 5.; for (int y = 0; y < 8; y++) for (int x = 0; x < 12; x++) { vec2 u = (vec2(x, y) + .5) / vec2(12., 8.); float a = exp(-dot(u - vec2(.5, .42), u - vec2(.5, .42)) * wide) * (u.y < .66 || cam > .5 ? 1. : .5); s += a * log(clamp(lumi(textureLod(src, u, 0.).rgb), .004, 3.)); w += a; }
  float L = exp(s / w), e = clamp(pow(lEye.x / L, .64), lEye.y, lEye.z) * shut, t = log2(e); vec4 p = texelFetch(prev, ivec2(0), 0); bool fresh = !(p.r > 0.) || dt < 0.;
  if (cam > .5) { t = log2(clamp(pow(lEye.x / L, .95), lEye.y * .7, e * 1.6)); if (fresh) { o = vec4(exp2(t), L, 0., 1.); return; }
    float x = log2(p.r), v = p.b, off = t - x, on = p.a > 1.5 ? (abs(off) < .06 && abs(v) < .2 ? 1. : 2.) : (abs(off) > .35 ? 2. : 1.); if (on > 1.5) v += (46. * off - 7. * v) * dt; else v *= exp(-9. * dt); v = clamp(v, -3.4, 3.4); o = vec4(exp2(x + v * dt), L, v, on); return; }
  if (fresh || p.a > 1.2) { o = vec4(e, L, t, 1.); return; }
  float a = p.b, f = log2(p.r) - a; a += (t - a) * (1. - exp(-dt * (t < a ? 2.5 : .083))); float g = clamp(t - a, 0., 1.2); f += (g - f) * (1. - exp(-dt * (g < f ? 2.5 : .67))); o = vec4(exp2(a + f), L, a, 1.); }`;
export const FOCUS = DEPTH + `
in vec2 vUv; layout(location = 0) out vec4 o; uniform sampler2D prev; uniform float k, focus;
void main() { ivec2 S = textureSize(depth, 0); float z = 3e4; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { float d = texelFetch(depth, S / 2 + ivec2(x, y) * S / 60, 0).r; float l = ISSKY(d) ? 3e4 : lin(d); if (l > 1.6 || focus < 0.) z = min(z, l); }
  if (focus > 0.) z = focus; float i = 1. / z, p = texelFetch(prev, ivec2(0), 0).r; if (!(p > 0.) || k > .99) p = i; o = vec4(mix(p, i, k), 0., 0., 1.); }`;

// ---- lens, film and print ----
export const FILM = DEPTH + `
in vec2 vUv; layout(location = 0) out vec4 o; uniform sampler2D src, bloomTex, expTex, focTex, heatTex, noiseTex; uniform vec2 size; uniform float time, exposure, sharp, aspect; uniform vec4 lPrint, lEye; uniform vec3 lLift, lGain;
uniform vec4 eyeA, eyeB, eyeC, eyeD; uniform mat3 turn;      // EYES: A bend, softness of the edge (px), focus of near things (px for a dioptre), 1 / distance looked at. B lids 0..1, open time of the turn, white, dark. C smudge: x, y, strength, size. D camera: noise, seed of the blocks, fringe, dirt
#ifdef PLAIN
const float ads = 0., thermal = 0., night = 0., hurt = 0., wet = 0., zoomMask = 0., dim = 0.; const vec4 body = vec4(0.); const vec2 body2 = vec2(0.);            // SPEED: a healthy man with his bare eyes: nearly every frame. A third of the code
#else
uniform float ads, thermal, night, hurt, wet, zoomMask; uniform vec4 body; uniform vec2 body2; uniform float dim;   // BODY: dim = what your eyes are short of, in dioptres
#endif                              // body: pale, faint, daze, pain; body2: cold, pulse
const float FILM_GAIN = .80;                                                                                                   // FILM: with lPrint this is the measured fall and rise of a real camera (research/photo.md no. 4)
vec3 agx(vec3 c) {
  c = mat3(.6274, .0691, .0164, .3293, .9195, .0880, .0433, .0113, .8956) * c; c = mat3(.856627153315983, .137318972929847, .11189821299995, .0951212405381588, .761241990602591, .0767994186031903, .0482516061458583, .101439036467562, .811302368396859) * c;
  c = clamp((log2(max(c, 1e-10)) + 12.47393) / 16.5, 0., 1.); vec3 x = c * c, y = x * x; c = 15.5 * y * x - 40.14 * y * c + 31.96 * y - 6.868 * x * c + .4298 * x + .1191 * c - .00232;
  float l = lumi(c); c = pow(max(c, 0.), vec3(lPrint.x)) * lPrint.y; c = l + (c - l) * mix(lPrint.z, 1.15, lEye.w * smoothstep(.30, .58, l));                                        // the print: a little more contrast and colour than the flat curve
  c = mat3(1.1271005818144368, -.1413297634984383, -.14132976349843826, -.11060664309660323, 1.157823702216272, -.11060664309660294, -.016493938717834573, -.016493938717834257, 1.2519364065950405) * c;
  c = pow(max(c, 0.), vec3(2.2)); return clamp(mat3(1.6605, -.1246, -.0182, -.5876, 1.1329, -.1006, -.0728, -.0083, 1.1187) * c, 0., 1.);
}
vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
float coc(vec2 uv, float f) { float d = texelFetch(depth, ivec2(uv * vec2(textureSize(depth, 0))), 0).r, z = ISSKY(d) ? 3e4 : lin(d); return clamp((1. / z - f) * 9., -3., 14.); }   // blur radius in 1/1080 of the height; near things blur most
void main() {
  vec2 uv = vUv, px = 1. / size, c0 = uv - .5; float lens = 0.; vec2 asp = vec2(aspect, 1.); float rr = dot(c0 * asp, c0 * asp) * 4. / (aspect * aspect + 1.); c0 *= (1. + eyeA.x * rr) / (1. + eyeA.x); uv = .5 + c0;      // EYES: the bend: the corner stays, the middle comes nearer
  if (zoomMask > .001) { vec2 a = c0 * vec2(aspect, 1.); lens = length(a) / .46; uv = .5 + c0 * (1. - .03 * zoomMask * lens * lens); }
  if (wet > .01) { vec2 g = uv * vec2(aspect, 1.) * 9., id = floor(g); vec4 n = texture(noiseTex, id * .137 + .31); vec2 q = fract(g) - .5 - (n.xy - .5) * .8; float r = .05 + .22 * n.a * n.a, m = smoothstep(r, r * .6, length(q)) * step(1. - wet * .45, n.b * .5 + n.a * .5); uv -= q * m * .09; }
  float far_ = length(c0 * vec2(1., .8)), out_ = body.y * 1.15; vec2 seen2 = body.z > .01 ? vec2(sin(time * 1.7), cos(time * 1.3) * .6) * .012 * body.z : vec2(0.);
  vec3 c = texture(src, uv + seen2).rgb; if (body.z > .01) c = mix(c, texture(src, uv - seen2).rgb, .5);                  // a blow to the head: one sees double
#ifndef FAST
  if (body.y > .02) c = mix(c, texture(bloomTex, uv).rgb, clamp(out_ * smoothstep(.05, .5, far_ + out_ * .25) * .8, 0., .9));    // sight goes from the edge inward
  if (ads > .01) { float f = texelFetch(focTex, ivec2(0), 0).r, R = abs(coc(uv, f)) * ads, mx = max(R, 5. * ads); vec3 s = c; float w = 1., rot = ign(gl_FragCoord.xy) * 6.283;
    for (int i = 0; i < 28; i++) { float r = sqrt((float(i) + .5) / 28.) * mx * 2., t = float(i) * 2.39996 + rot; vec2 u = uv + vec2(cos(t), sin(t)) * r * vec2(size.y / size.x, 1.) / 1080.; float k = coc(u, f) * ads, q = abs(k); if (k < 0. && q > R) q = min(q, R); float a = smoothstep(r - 1., r + 1., q * 2.); s += texture(src, u).rgb * a; w += a; } c = s / w; }
  float keen = 1.;      // EYES: what has been softened here must not be sharpened against its hard neighbours afterwards: that drew a double line round the gun
  // EYES: you look far, so your hands and the gun are a little soft, and they are soft over what lies behind them
  if (eyeA.z > .01) { vec2 ds = vec2(textureSize(depth, 0)), q = vec2(size.y / size.x, 1.) * eyeA.z * 2.4 / 1080.; float zn = 0.; for (int i = 0; i < 5; i++) { vec2 e = i > 3 ? vec2(0.) : vec2(i & 1, i >> 1) * 2. - 1.; zn = max(zn, texelFetch(depth, clamp(ivec2((uv + e * q) * ds), ivec2(0), ivec2(ds) - 1), 0).r); }
#ifdef REV
    float z0 = lin(zn);
#else
    float z0 = 9.;
#endif
    if (z0 < 1.3) { vec3 a = c; float w = 1., rot = ign(gl_FragCoord.xy) * 6.283, R0 = min(6., eyeA.z * max(0., 1. / z0 - eyeA.w)); float here = lin(texelFetch(depth, ivec2(uv * ds), 0).r), mine = here < 1.3 ? eyeA.z * max(0., 1. / here - eyeA.w) : 0.;
      for (int i = 0; i < 10; i++) { float r = sqrt((float(i) + .5) / 10.) * R0, t = float(i) * 2.39996 + rot; vec2 u = uv + vec2(cos(t), sin(t)) * r * vec2(size.y / size.x, 1.) / 1080.; float zz = lin(texelFetch(depth, clamp(ivec2(u * ds), ivec2(0), ivec2(ds) - 1), 0).r), k = zz < 1.3 ? eyeA.z * max(0., 1. / zz - eyeA.w) : 0., g = smoothstep(r - .7, r + .7, max(k, zz > here ? mine : 0.)); a += mix(c, texture(src, u).rgb, g); w += g; } c = a / 11.; keen = clamp(2. - w, 0., 1.); } }
#if defined(TURN) || defined(CAM)
  // EYES: streaks, only in a fast turn, only what is far away, as long as a shutter is open
  if (eyeB.y > .001) { vec3 d = turn * vec3((c0 * 2. + view4.zw) * view4.xy, -1.); vec2 was = (d.xy / -d.z / view4.xy - view4.zw) * .5 + .5, m = (uv - was) * eyeB.y; float l = length(m * size) * 1080. / size.y, top = eyeB.y > .4 ? 40. : 24.; if (l > top) m *= top / l;
    if (l > .8) { vec2 ds = vec2(textureSize(depth, 0)); vec3 a = vec3(0.); float w = 0., j = ign(gl_FragCoord.xy + 7.) - .5; if (lin(texelFetch(depth, ivec2(uv * ds), 0).r) > 1.3) { for (int i = 0; i < 6; i++) { vec2 u = uv + m * ((float(i) + .5 + j) / 6. - .5); float g = lin(texelFetch(depth, clamp(ivec2(u * ds), ivec2(0), ivec2(ds) - 1), 0).r) > 1.3 ? 1. : .02; a += texture(src, u).rgb * g; w += g; } c = a / w; keen = 0.; } } }
#endif
  if (sharp > .01 && keen > .01) { vec3 n = texture(src, uv + vec2(0., px.y)).rgb, s = texture(src, uv - vec2(0., px.y)).rgb, e = texture(src, uv + vec2(px.x, 0.)).rgb, w = texture(src, uv - vec2(px.x, 0.)).rgb, lo = min(c, min(min(n, s), min(e, w))), hi = max(c, max(max(n, s), max(e, w))); float a = sqrt(clamp(min(lumi(lo), 2. - min(lumi(hi), 2.)) / max(lumi(hi), 1e-3), 0., 1.)); c = clamp(c + (c * 4. - n - s - e - w) * a * sharp * keen * .25 * (1. - ads * .5), lo * .8, hi * 1.2);
#ifdef CAM
    c += (c * 4. - n - s - e - w) * .16 * keen;                                                     // a cheap camera draws a line round everything
#endif
    float fade = eyeA.y * smoothstep(.45, 1.05, rr) * keen; if (fade > .01) c = mix(c, (n + s + e + w) * .2 + c * .2, min(fade, 1.)); }                       // EYES: the last third is a little softer
  vec3 bl = texture(bloomTex, uv).rgb * .26; c = mix(c, bl, .042 + .10 * smoothstep(.7, 1.3, lens) * zoomMask); float ex = texelFetch(expTex, ivec2(0), 0).r;
#else
  float ex = 1.;
#endif
#ifdef CAM
  { float f = eyeD.z * rr; if (f > .01) { c.r += texture(src, uv + c0 * f * px.y).r - texture(src, uv).r; c.b += texture(src, uv - c0 * f * px.y).b - texture(src, uv).b; }
    vec2 q = (floor(gl_FragCoord.xy * 270. / size.y) + .5) / (270. / size.y) / size; vec3 k = texture(src, .5 + (q - .5) * (1. + eyeA.x * rr) / (1. + eyeA.x)).rgb; float l = lumi(c); c = max(vec3(0.), l + (mix(c, k * l / max(lumi(k), 1e-4), .7) - l) * mix(.9, .72, eyeD.x)); }     // colour in coarse steps
#endif
  if (dim > .02) { float d0 = texelFetch(depth, ivec2(uv * vec2(textureSize(depth, 0))), 0).r, R = max(0., dim - (ISSKY(d0) ? 0. : 1. / lin(d0))) * 2.3 * (1. - zoomMask); if (R > .35) { vec3 s = c; float rot = ign(gl_FragCoord.xy) * 6.283; for (int i = 0; i < 16; i++) { float r = sqrt((float(i) + .5) / 16.) * R, t = float(i) * 2.39996 + rot; s += texture(src, uv + vec2(cos(t), sin(t)) * r * vec2(size.y / size.x, 1.) / 1080.).rgb; } c = s / 17.; } }   // BODY: near things stay sharp, a telescope is turned to your eye
  vec3 raw = c; float g0 = lumi(c) * ex;
#ifdef CAM
  c *= .62 * ex * exposure;                                                                                                     // EYES: the body camera's straight curve is set for this
#else
  c *= FILM_GAIN * ex * exposure;
#endif
  float v = dot(c0 * vec2(1., .85), c0 * vec2(1., .85)); c *= 1. - v * (lPrint.w + .5 * ads);                                      // lens falloff
  c *= 1. - clamp(smoothstep(.62 - out_ * .62, .80 - out_ * .45, far_ + body2.y * .02) * min(out_ * 1.6, 1.), 0., .97);
  c *= mix(lLift, lGain, smoothstep(.1, 1.6, lumi(c)));                                                                         // the weather's own tint, a few percent at most
#ifdef CAM
  c *= 1.22; c = mix(c, c * c * (3. - 2. * min(c, 1.)), .25 * step(c, vec3(1.))); c = min(mix(c, .86 + .14 * (1. - exp(-(c - .86) / .14)), step(.86, c)), 1.);                                    // a straight curve that ends: white is white
  {
#else
  c = agx(c); {
#endif
    float k = clamp(body.x * .75 + body.y * .4, 0., .9), g = lumi(c); c = mix(c, vec3(g), k); c *= mix(vec3(1.), vec3(.93, .98, 1.06), body2.x * .5); c = mix(c, c * vec3(1.12, .80, .76), body.w * (.10 + .25 * body2.y) * smoothstep(.2, .6, far_)); }     // bled out: grey; cold: a little blue; pain beats at the edge
  if (night > .001) { // image tube: one colour, starved of light, so it is made of sparks; lamps bloom into hard-edged discs; a round window with soft edges
#ifndef FAST
    float L0 = max(texelFetch(expTex, ivec2(0), 0).g, 1e-3); vec3 hb = texture(bloomTex, uv).rgb;
#else
    float L0 = .06; vec3 hb = raw;
#endif
    vec3 near_ = vec3(.62, .34, .04); float gain = min(.30 / L0, 42.); vec2 e = c0 * vec2(aspect, 1.); float rad = length(e), s = dot(raw, near_), blur = smoothstep(.30, .50, rad);
    s = mix(s, dot(texture(src, uv + px * vec2(2.2, 1.)).rgb + texture(src, uv - px * vec2(2.2, 1.)).rgb + texture(src, uv + px * vec2(-1., 2.2)).rgb, near_) / 3., .45 + .55 * blur);                  // tubes are soft, softer at the rim
    s = s * gain + dot(hb, near_) * gain * .02 + smoothstep(1.2, 5., dot(hb, near_) * gain * .1) * .8;
    vec2 g = gl_FragCoord.xy * 1080. / size.y / 256.; float n = texture(noiseTex, g * .62 + fract(time * vec2(17.3, 11.9))).a * .6 + texture(noiseTex, g * .31 + fract(time * vec2(7.1, 23.7))).a * .4 - .5, starve = clamp(gain / 42., 0., 1.);
    s += n * (.05 + .50 * starve) * sqrt(max(s, .015) + .03); s += step(.9965, texture(noiseTex, g * .5 + fract(time * vec2(3.7, 5.3))).a) * .5 * starve; float hex = .97 + .03 * sin(e.x * 520.) * sin(e.x * 260. + e.y * 450.);
    float y = 1. - exp(-max(s, 0.) * 1.5); y = (.035 + .93 * y) * hex * smoothstep(.495, .470, rad) * (1. - .35 * rad * rad * 4.); c = mix(c, vec3(.60, .92, .86) * y * y * .9 + vec3(.02, .05, .04) * y, night); }
  if (thermal > .001) { // uncooled heat camera, white hot. It sees no light: only the pattern of things is taken from the picture (each point against its surroundings), so lamps and sun do not show. Coarse, grainy, sky black, sunlit and rough things a shade warmer than wet ground, warm bodies glow with a dark rim
    vec2 tr = vec2(384. * aspect * .5625, 384. * .5625) * (1. + .6 * zoomMask), q = uv * tr - .5, f = fract(q), tu = (floor(q) + .5 + f * f * (3. - 2. * f)) / tr, tp = 1. / tr; vec2 ds = vec2(textureSize(depth, 0));
    float amb = 0., sk = 0.; for (int k = 0; k < 4; k++) { vec2 u = clamp(tu + (vec2(k & 1, k >> 1) - .5) * tp * .6, 0., .999); float d = texelFetch(depth, ivec2(u * ds), 0).r; bool sy = ISSKY(d); float z = sy ? 3e4 : lin(d), a = lumi(texture(src, u).rgb), g0 = lumi(texture(bloomTex, u).rgb); a = a / max(a + g0 * .26, 1e-5); amb += sy ? .03 + .05 * (1. - clamp(u.y * 1.4, 0., 1.)) : mix(.16 + .42 * a, .33, smoothstep(40., 700., z)); sk += sy ? 1. : 0.; } amb *= .25;
    float h = texture(heatTex, tu).r, rim = 0.; for (int k = 0; k < 6; k++) { float a = float(k) * 1.0472; rim += texture(heatTex, tu + vec2(cos(a), sin(a)) * tp * 2.2).r / 6.; }
    vec2 cell = floor(uv * tr); float n = texture(noiseTex, cell / 256. + fract(time * vec2(7.3, 3.1))).a - .5, fix_ = texture(noiseTex, cell / 256.).a - .5, col = texture(noiseTex, vec2(cell.x / 256., .5)).a - .5, roll = texture(noiseTex, vec2(.5, cell.y / 256. + fract(time * .9))).a - .5;
    float t = mix(amb, .52 + .48 * h, smoothstep(.05, .3, h)); t += (h - rim) * .28; t += n * .055 + fix_ * .018 + col * .020 + roll * .014; c = mix(c, vec3(pow(clamp(t, 0., 1.), 2.)), thermal); }
  float gr = texture(noiseTex, gl_FragCoord.xy / 256. + fract(time * vec2(13.7, 9.1))).a - .5, l = lumi(c); vec3 s = srgb(c); s += gr * (.018 + .03 * lEye.w) * (1. - smoothstep(.3, .7, l)) * (1. - max(thermal, night));
#ifdef CAM
  { vec2 g = gl_FragCoord.xy * 540. / size.y; float n = texture(noiseTex, floor(g) / 256. + fract(time * vec2(11.3, 5.7))).a - .5, dk = 1. - smoothstep(.05, .45, lumi(s)); s += n * mix(.02, .085, eyeD.x) * (.4 + .6 * dk); float b = texture(noiseTex, floor(g / 8.) / 256. + eyeD.y).a - .5; s += b * .035 * dk * (.4 + eyeD.x); s = max(s, 0.); s = floor(s * 220. + .5) / 220.; }
#endif
  // EYES: what light leaves in the eye, then the lids
  if (eyeC.z > .003) { vec2 q = (vUv - .5 - eyeC.xy) * asp; float m = exp(-dot(q, q) / (eyeC.w * eyeC.w)) * eyeC.z; s = mix(s, s * vec3(.52, .60, .56) + vec3(.03, .07, .055), m); }
  s = mix(s, vec3(1., .99, .96), eyeB.z); s *= 1. - eyeB.w; if (eyeB.x > .002) { float y = vUv.y - .46, h = mix(.62, -.06, eyeB.x), a = abs(y + .05 * (vUv.x - .5) * (vUv.x - .5)); s *= mix(vec3(.05, .028, .02), vec3(1.), smoothstep(h + .10, h - .12, a)); }
  if (hurt > .001) { float e = smoothstep(.30, .72, length(c0 * vec2(1., .9)) + hurt * .10 + (texture(noiseTex, c0 * .35 + .5).r - .5) * .12); float m = lumi(s); s = mix(s, vec3(m), hurt * .6); s = mix(s, s * vec3(.42, .045, .03), e * hurt * .9); }
  if (zoomMask > .001) { float m = smoothstep(1., .93, lens) * (1. - .5 * smoothstep(.62, 1., lens)); s *= mix(1., m, zoomMask); }
  o = vec4(s, 1.);
}`;
