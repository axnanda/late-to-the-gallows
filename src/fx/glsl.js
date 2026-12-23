// The two shaders of src/fx/engine.js. MATTER: what covers and is lit (smoke, dust, chips, leaves, drops, thrown earth, flames). LIGHT: what only shines (sparks, tracers, burning gas).
// Every quad carries four rows of four numbers: iA place, half size | iB kind, picture of the film, turn, cover | iC colour, heat | iD by kind.
import { FIELD, HAZE } from '../gfx.glsl.js';
const HEAD = /* glsl */`
attribute vec4 iA, iB, iC, iD; varying vec2 vU; varying vec4 vC; flat varying vec4 vK; varying vec4 vR; uniform vec3 sunDir; uniform float px;
vec3 rx, ry, rz, toC; float dist;
void eyeAxes() { rx = vec3( viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0] ); ry = vec3( viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1] ); rz = vec3( viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2] ); toC = cameraPosition - iA.xyz; dist = length( toC ); }
void out_( vec3 w ) { vec4 v = viewMatrix * vec4( w, 1. ); vR = vec4( w - cameraPosition, - v.z ); gl_Position = projectionMatrix * v; }
// a streak: a line along v, never thinner than a point of the screen; what is thinner gives less light instead
vec3 streak( vec3 c, vec3 v, float s, vec2 q, float k ) { vec3 r = normalize( cross( v, toC ) + 1e-6 ); return c + r * q.x * s + v * q.y * k + normalize( v + 1e-5 ) * q.y * s; }
`, SOFT = /* glsl */`
uniform highp sampler2D depthT, lowT; uniform vec2 zp; uniform float soft, low;
#ifdef USE_REVERSED_DEPTH_BUFFER
float solid() { return zp.y / ( texelFetch( depthT, ivec2( gl_FragCoord.xy ), 0 ).r + zp.x ); }
#else
float solid() { return zp.y / ( texelFetch( depthT, ivec2( gl_FragCoord.xy ), 0 ).r * 2. - 1. + zp.x ); }
#endif
float melt( float z, float wide ) { float d; if ( low > .5 ) { d = texelFetch( lowT, ivec2( gl_FragCoord.xy ), 0 ).g; if ( d < z ) discard; } else { if ( soft < .5 ) return 1.; d = solid(); } return clamp( ( d - z ) / wide, 0., 1. ); }
`, GLOWT = /* glsl */`
// what a thing of this heat (kelvin) sends out: colour and strength against 1900 K, a flame's soot (Wien at 600 nm)
vec3 glowT( float T ) { return vec3( 1., clamp( .10 + .000227 * ( T - 1300. ), .02, 1. ), clamp( ( T - 2100. ) * .00017, 0., 1. ) ) * exp( 24000. * ( .000526316 - 1. / T ) ); }
`;
export const MATTER_V = HEAD + FIELD + /* glsl */`
varying vec3 vL, vP, vSun, vSky, vLow, vLamp; varying float vG;
uniform vec3 sunCol, lAmb[ 12 ]; uniform vec4 lLampP[ 6 ], lLampC[ 6 ], lLampD[ 6 ]; uniform float lLampN, hasSh; uniform mat4 shM[ 4 ]; uniform vec4 sunRect[ 2 ]; uniform highp sampler2DShadow sh0, sh1, sh2, sh3;
bool part( vec3 c, vec4 r ) { return all( greaterThan( c.xy, r.xy ) ) && all( lessThan( c.xy, r.zw ) ); }
bool inside( vec3 c ) { vec2 a = abs( c.xy - .5 ); return max( a.x, a.y ) < .495; }
float sunAt( vec3 w ) { vec3 c = ( shM[ 0 ] * vec4( w, 1. ) ).xyz; if ( part( c, sunRect[ 0 ] ) ) return textureLod( sh0, c, 0. ); c = ( shM[ 1 ] * vec4( w, 1. ) ).xyz; if ( part( c, sunRect[ 1 ] ) ) return textureLod( sh1, c, 0. ); c = ( shM[ 2 ] * vec4( w, 1. ) ).xyz; if ( inside( c ) ) return textureLod( sh2, c, 0. ); c = ( shM[ 3 ] * vec4( w, 1. ) ).xyz; return inside( c ) ? textureLod( sh3, c, 0. ) : 1.; }
void main() {
  eyeAxes(); float t = iB.x, s = iA.w; vec3 c = iA.xyz, w, ax = rx, ay = ry, az = rz; vec2 q = position.xy; vU = q; vC = iC; vK = vec4( t, iB.y, iB.w, iD.x ); vG = 1.;
  if ( t == 1. ) { vec3 up = normalize( vec3( iD.x, 1., iD.z ) ), r = normalize( cross( up, toC ) + 1e-5 ); up = normalize( mix( up, ry, .35 * abs( dot( normalize( toC ), up ) ) ) ); w = c + r * q.x * s * sign( iB.z ) + up * ( q.y * .5 + .46 ) * iD.w; vK.w = s; }                                                          // flame
  else if ( t == 2. ) { float m = max( s, dist * px * .7 ); vK.z *= s / m; w = streak( c, iD.xyz, m, q, .5 ); }                      // drop, ash
  else if ( t == 6. || t == 9. ) { // thrown earth, dust, water: a picture that stands on its foot and opens along an axis. 9: a thread of smoke
    vec3 up = normalize( iD.xyz ), r = normalize( cross( up, toC ) + 1e-5 ); if ( t == 6. ) vK.z *= smoothstep( .12, .5, length( cross( toC / dist, up ) ) ); float sg = t == 9. || dot( sunDir, r ) >= 0. ? 1. : - 1.; w = c + r * q.x * s * ( t == 6. ? 1.35 : 1. ) * sg + up * ( q.y * .5 + ( t == 9. ? .5 : .485 ) ) * ( t == 9. ? iD.w : 2. * s ); if ( t == 6. ) w.y -= iD.w; ax = r * sg; ay = up; az = normalize( cross( ax, ay ) ); if ( dot( az, toC ) < 0. ) az = - az; vK.w = t == 9. ? iB.z : 0.; }
  else if ( t == 7. ) { vec3 v = iD.xyz, r = normalize( cross( v, toC ) + 1e-5 ); w = c + v * ( q.y * .5 + .5 ) + r * q.x * s; ax = r; ay = normalize( v ); az = normalize( cross( ax, ay ) ); if ( dot( az, toC ) < 0. ) az = - az; vK.w = iB.z; vG = iD.w; }                             // a jet: steam, gas, thick at the end
  else { float a = iB.z, cs = cos( a ), sn = sin( a ); vec2 e = q; if ( t == 5. ) e.y *= .25 + .75 * abs( cos( a * 2.7 + iD.x * 9. ) ); if ( t == 3. ) { e.y *= iD.z; s = max( s, dist * px * .7 ); vK.z *= iA.w / s; } vec2 o = mat2( cs, sn, - sn, cs ) * e; w = c + ( rx * o.x + ry * o.y ) * s; ax = cs * rx + sn * ry; ay = - sn * rx + cs * ry; if ( t == 0. ) { vG = clamp( ( w.y - iD.w ) / ( s * .45 ) + .1, 0., 1. ); vP = vec3( fract( iD.y ), iD.z, s ); } }
  if ( t != 0. ) vP = vec3( 0., 0., s );
  vL = vec3( dot( sunDir, ax ), dot( sunDir, ay ), dot( sunDir, az ) ); vG *= smoothstep( .10, .22 + min( s, .6 ), dist ); out_( w );
  // ---- the light at this corner: sun with its shadows, sky as the wood lets it through, and the lamps, with the side they come from
  vSun = vSky = vLow = vLamp = vec3( 0. ); vec3 dirL = vec3( 0. ); if ( t == 1. ) return;
  vec3 p = mix( c, w, .7 ); vec4 f = fieldAt( p.xz ); float h = max( p.y - f.b, 0. ); vec2 cf = canopyField( f.rg, h ); vec3 up = mix( lAmb[ 2 ], lAmb[ 8 ], cf.y ), low = mix( lAmb[ 3 ], lAmb[ 9 ], cf.y ), sd = ( mix( lAmb[ 0 ], lAmb[ 6 ], cf.y ) + mix( lAmb[ 1 ], lAmb[ 7 ], cf.y ) + mix( lAmb[ 4 ], lAmb[ 10 ], cf.y ) + mix( lAmb[ 5 ], lAmb[ 11 ], cf.y ) ) * .25;
  vSky = ( up * .7 + sd * .3 ) * cf.x; vLow = ( low * .5 + sd * .5 ) * cf.x; if ( t == 0. ) { float open = floor( iD.y ) / 63.; vSky *= open; vLow *= .5 + .5 * open; } vSun = sunCol * f.a * ( hasSh > .5 ? sunAt( p ) : 1. - .85 * f.r * ( 1. - smoothstep( 10., 20., h ) ) );
  for ( int i = 0; i < 6; i ++ ) { if ( float( i ) >= lLampN ) break; vec3 l = lLampP[ i ].xyz - p; float r2 = dot( l, l ), d = sqrt( r2 ); l /= max( d, 1e-3 ); float cone = lLampC[ i ].w > - 1.5 ? smoothstep( lLampC[ i ].w, lLampD[ i ].w, dot( - l, lLampD[ i ].xyz ) ) : 1.; vec3 e = lLampC[ i ].rgb * cone / max( r2, .12 + s * s * .5 ) * smoothstep( lLampP[ i ].w, lLampP[ i ].w * .6, d ); vLamp += e; dirL += l * dot( e, vec3( .3, .6, .1 ) ); }
  float k = dot( vLamp, vec3( .3, .6, .1 ) ) + 1e-5; vLow += vLamp * .06; vC.a = iC.a; vLmp = vec3( dot( dirL, ax ), dot( dirL, ay ), dot( dirL, az ) ) / k;
}`.replace('varying float vG;', 'varying float vG; varying vec3 vLmp;');
export const MATTER_F = /* glsl */`
uniform sampler2D tA, tB, tF, tD, noiseTex; uniform vec3 fogColor, sunDir; varying vec2 vU; varying vec4 vC; flat varying vec4 vK; varying vec4 vR; varying vec3 vL, vP, vSun, vSky, vLow, vLamp, vLmp; varying float vG;
` + HAZE + SOFT + GLOWT + /* glsl */`
vec2 at( vec2 u, float f, vec2 n, float px ) { f = floor( f ); vec2 c = vec2( mod( f, n.x ), floor( f / n.x ) ), e = .5 * n / px; u = clamp( u, e, 1. - e ); return vec2( ( c.x + u.x ) / n.x, 1. - ( c.y + 1. - u.y ) / n.y ); }
// light through a film that knows six sides: right, up, eye | left, down, behind
float six( vec3 l, vec4 A, vec4 B ) { vec3 w = l * l; return ( l.x > 0. ? A.r : B.r ) * w.x + ( l.y > 0. ? A.g : B.g ) * w.y + ( l.z > 0. ? A.b : B.b ) * w.z; }
void main() {
  vec2 u = vU * .5 + .5; vec3 col = vec3( 0. ); float a = 0., k = vK.x; vec3 L = vL; float toSun = max( dot( normalize( vR.xyz ), sunDir ), 0. ), fwd = toSun * toSun; fwd *= fwd; fwd *= fwd;
  if ( k == 1. ) {                                                          // flame: the sheet of burning gas, soot in it that hides a little
    float f = fract( vK.y / 32. ) * 32., e; vec3 x = mix( texture2D( tF, at( u, f, vec2( 8., 4. ), 1024. ) ).rgb, texture2D( tF, at( u, mod( f + 1., 32. ), vec2( 8., 4. ), 1024. ) ).rgb, fract( f ) );
    e = x.r * x.r * 4.; e *= smoothstep( 0., .05, u.y ); float T = 1430. + 640. * x.g + 60. * e; vec3 g = glowT( T ); col = vec3( 1., g.g / g.r * 1.18, g.b / g.r + .012 ) * ( .35 + .65 * x.g ) * e * vC.w * vK.z * vC.rgb; a = clamp( x.b * .4 + e * .35, 0., .88 ) * vK.z; float m = melt( vR.w, .12 + .25 * vK.w ); col *= m; a *= m;
  } else if ( k == 0. ) {                                                   // smoke, dust, steam, fire ball
    float rr = dot( vU, vU ); if ( rr > 1. ) discard; vec4 n = texture2D( noiseTex, vU * ( .07 + .05 * min( vP.z, 4. ) ) + vK.w * 7.31 ); vec2 v = clamp( u + ( n.rg - .5 ) * .07, 0., 1. );
    float f = clamp( vK.y, 0., 62.99 ), t = vP.y; vec2 p = at( v, f, vec2( 8. ), 1024. ), q = at( v, f + 1., vec2( 8. ), 1024. ); vec4 A = mix( texture2D( tA, p ), texture2D( tA, q ), fract( f ) ), B = mix( texture2D( tB, p ), texture2D( tB, q ), fract( f ) );
    a = A.a * smoothstep( 1., .62, rr ); a = mix( a, smoothstep( t * .8, t * .8 + mix( .8, .22, t ), a * ( .55 + .9 * n.b ) ), min( t * 3., 1. ) ); a = ( vK.z > 1. ? 1. - pow( 1. - a * .98, vK.z ) : a * vK.z ) * vG; if ( a < .003 ) discard; a *= melt( vR.w, clamp( vP.z * .55, .04, 1.6 ) ); if ( a < .003 ) discard;
    float lit = six( L, A, B ), thin = 1. - .75 * a; lit = mix( lit, lit * lit * 1.3, .75 ); vec3 lm = vLmp; float al = ( A.r + B.r + A.g + B.g + A.b + B.b ) / 6.;
    col = vC.rgb * ( vSun * lit * .36 * vP.x * ( 1. + 2.4 * fwd * thin ) + vSky * ( .30 + .62 * A.g ) + vLow * ( .16 + .22 * B.g ) + vLamp * .21 * ( al * ( 1. - min( dot( lm, lm ), 1. ) ) + six( lm, A, B ) ) );
    if ( vC.w > 0. ) { float T = min( 2250., 880. + 1150. * pow( vC.w * ( .06 + .94 * B.a ), .35 ) ); col += glowT( T ) * 5.2; }
    col *= a;
  } else if ( k == 6. ) {                                                   // thrown up: earth 0, dust 1, water 2. The picture lies in the space of the speeds: between two of them nothing moves
    float row = floor( vK.y / 4. ), f = clamp( vK.y - row * 4., 0., 2.999 ), t = vC.w; vec2 p = at( u, row * 4. + f, vec2( 4. ), 512. ), q = at( u, row * 4. + floor( f ) + 1., vec2( 4. ), 512. ); vec4 A = mix( texture2D( tD, p ), texture2D( tD, q ), fract( f ) );
    float n = row == 1. ? texture2D( noiseTex, u * .23 + vC.r * 3. ).b : .5; a = row == 1. ? smoothstep( 1.02, .45, length( vec2( vU.x, u.y ) ) + .30 * t ) /* no tongues: late dust is a low round heap */ * smoothstep( t * .55, t * .55 + .85, A.a * ( .5 + n ) ) * pow( 1. - t, 1.4 ) * 1.25 : smoothstep( t * .9, t * .9 + mix( .5, .15, t ), A.a * smoothstep( .44, .54, texture2D( noiseTex, u * ( ( row == 0. ? 7. : 10. ) + 4. * min( vP.z, 4. ) ) + vC.r * 9. ).r + .06 * u.y ) ) * ( 1. - t * t * t ); a = min( a, 1. ) * vK.z * vG; if ( a < .004 ) discard; a *= melt( vR.w, row == 1. ? clamp( vP.z * .35, .03, .8 ) : .03 ); if ( a < .004 ) discard;
    vec3 l = vL, lm = vLmp; float s = max( l.x, 0. ) * A.r + max( l.y, 0. ) * A.g + max( - l.z, 0. ) * A.b * .8 + max( l.z, 0. ) * .55 * ( A.r + A.g ), g = abs( lm.x ) * A.r + max( lm.y, 0. ) * A.g + max( - lm.z, 0. ) * A.b * .8 + max( lm.z, 0. ) * .55 * ( A.r + A.g ); if ( row == 2. ) s = s * .28 + ( .08 + 2.6 * fwd ) * A.b + pow( A.r, 8. ) * 2.5;
    col = vC.rgb * ( vSun * s * .26 * ( 1. + ( row == 1. ? 1.6 * fwd : 0. ) ) + vSky * ( .18 + .72 * A.g ) + vLow * .30 + vLamp * .32 * ( g + .12 ) ) * a;
  } else if ( k == 7. ) {                                                   // a jet out of a hole: smooth at the mouth, torn at the end, driven through a noise
    float x = u.y, w = mix( vK.w, 1., pow( x, .85 ) ), y = vU.x / w; if ( abs( y ) > 1. ) discard; vec4 n = texture2D( noiseTex, vec2( y * w * .22 + vC.r, x * .55 - vK.y ) ), m = texture2D( noiseTex, vec2( y * w * .7 + .3, x * 1.7 - vK.y * 1.7 ) ); float d = abs( y ) + ( n.r - .5 ) * 1.5 * x + ( m.b - .5 ) * .9 * x; a = smoothstep( 1., .25, d ) * pow( 1. - x, 1.1 ) * ( .5 + .5 * smoothstep( 0., .1, x ) ) * vK.z * smoothstep( .10, .4, vR.w ); if ( a < .004 ) discard; a *= melt( vR.w, clamp( vP.z * .5, .02, .6 ) );
    vec3 N = normalize( vec3( y, ( n.g - .5 ) * .8, sqrt( max( 0., 1. - y * y ) ) + .2 ) ); float s = clamp( dot( N, vL ) * .5 + .5, 0., 1. ), g = clamp( dot( N, vLmp ) * .5 + .5, 0., 1. ); col = vC.rgb * ( vSun * ( s * s * .34 + fwd * .7 * ( 1. - a ) ) + vSky * .62 + vLow * .30 + vLamp * .3 * g );
    if ( vC.w > 0. ) { float T = min( 2500., 900. + vC.w * 1500. * smoothstep( 1.15, .1, d * .7 + x * ( 1.1 + n.b * .6 ) ) ); col += glowT( T ) * 5.; } col *= a;
  } else if ( k == 9. ) {                                                   // a thread of smoke, drawn endlessly upward
    vec4 n = texture2D( noiseTex, vec2( u.y * .33 - vK.y * .4, vK.w * .37 ) ); float x = ( u.x - .5 + ( n.r - .5 ) * .5 * u.y ) / mix( .28, 1., u.y ) + .5; if ( x < .01 || x > .99 ) discard; vec2 p = vec2( x, fract( u.y * .8 - vK.y ) ); vec2 c = vec2( ( mod( floor( vK.w ), 4. ) + x ) * .25, p.y * .248 + .001 ); vec4 A = textureLod( tD, c, 0. );
    a = A.a * smoothstep( 0., .06, u.y ) * pow( 1. - u.y, 1.3 ) * vK.z * smoothstep( .12, .5, vR.w ); if ( a < .003 ) discard; a *= melt( vR.w, .03 ); float s = mix( 1. - A.r, A.r, step( 0., vL.x ) ); col = vC.rgb * ( vSun * ( .10 + .16 * s + .9 * fwd ) + vSky * .7 + vLow * .3 + vLamp * .22 ) * a;
  } else if ( k == 2. ) { float r = length( vec2( vU.x, vU.y * vU.y * vU.y ) ), g = exp( - r * r * 3.5 ) * smoothstep( 1., .6, max( abs( vU.x ), abs( vU.y ) ) ); a = g * vK.z * vG; if ( a < .004 ) discard; col = vC.rgb * ( vSun * ( .10 + .9 * fwd ) + vSky * .8 + vLow * .3 + vLamp * .2 ) * a; }
  else {
    float r = length( vU ), seed = vK.w, e; if ( r > 1. ) discard; vec3 N;
    if ( k == 3. ) {                                                        // chips and clods: a lump with a few flat broken sides
      e = texture2D( noiseTex, vU * .06 + seed ).r; float q = r; for ( int i = 0; i < 4; i ++ ) { float t = seed * 40. + float( i ) * 1.7 + sin( seed * 90. + float( i ) ) * .5; q = max( q, dot( vU, vec2( cos( t ), sin( t ) ) ) * ( 1.25 + .5 * fract( seed * ( 17. + float( i ) * 7. ) ) ) ); } a = smoothstep( .90, .74, q ) * vK.z * vG; N = normalize( vec3( vU.x + e - .5, vU.y, .55 ) ); e = .55 + .9 * e;
      if ( vC.w > 0. ) col += glowT( 1000. + 1000. * vC.w ) * 5.; }
    else {                                                                  // leaves: lobed or oval, thin enough for the sun to come through
      float t = atan( vU.y, vU.x ), lobe = seed < .55 ? .50 + .34 * pow( abs( cos( t * 2.5 ) ), .7 ) + .10 * cos( t ) : .92 / sqrt( 1. + 5. * sin( t ) * sin( t ) ) * ( 1. - .25 * step( 2.9, abs( t ) ) ), n = texture2D( noiseTex, vU * .15 + seed ).b; a = smoothstep( lobe, lobe - .07, r + n * .05 ) * vK.z * vG; e = .7 + .5 * n + smoothstep( .05, 0., abs( vU.y ) ) * .25; N = normalize( vec3( .5 - fract( seed * 7. ), vU.y * .6 + seed - .5, .7 ) ); }
    if ( a < .02 ) discard; float nl = dot( N, vL ), gl = dot( N, vLmp ); col = ( col + vC.rgb * e * ( vSun * .318 * ( max( nl, 0. ) + ( k == 5. ? .7 * max( - nl, 0. ) : 0. ) ) + mix( vLow, vSky, N.y * .5 + .5 ) + vLamp * .318 * ( max( gl, 0. ) + ( k == 5. ? .5 : .1 ) ) ) ) * a;
  }
  float T = exp( - hazeTau( cameraPosition.y, vR.y, length( vR.xyz ) ) ); col = col * T + fogColor * ( 1. - T ) * a; gl_FragColor = vec4( col, a );
}`;
export const LIGHT_V = HEAD + /* glsl */`
void main() {
  eyeAxes(); float t = iB.x, s = iA.w; vec3 c = iA.xyz, w; vec2 q = position.xy; vU = q; vC = iC; vK = vec4( t, iB.y, iB.w, iD.w );
  if ( t == 2. ) { float m = max( s, dist * px * 1.1 ); vK.z *= pow( s / m, .7 ); w = streak( c, iD.xyz, m * 1.35, q, 1. ); vK.w = m * 1.35 / ( length( iD.xyz ) + m * 1.35 ); }
  else if ( t == 8. ) { vec3 v = iD.xyz, n = toC / max( dist, 1e-3 ), r = normalize( cross( v, toC ) + 1e-5 ); float end = abs( dot( normalize( v + 1e-6 ), n ) ); w = c + v * ( q.y * .5 + .5 ) + r * q.x * s + ( q.y * normalize( cross( n, r ) ) ) * s * end * end * .8; vK.w = end; }                    // burning gas: a tongue from the side, a torn star from the front
  else { float cs = cos( iB.z ), sn = sin( iB.z ); vec2 o = mat2( cs, sn, - sn, cs ) * q; w = c + ( rx * o.x + ry * o.y ) * s; vK.w = iD.x; }
  vK.z *= smoothstep( .06, .25, dist ); out_( w );
}`;
export const LIGHT_F = /* glsl */`
uniform sampler2D noiseTex; varying vec2 vU; varying vec4 vC; flat varying vec4 vK; varying vec4 vR; ` + HAZE + SOFT + /* glsl */`
void main() {
  vec3 col; float r = length( vU );
  if ( vK.x == 2. ) { float y = max( 0., ( abs( vU.y ) - 1. + vK.w ) / vK.w ), head = smoothstep( - 1., .75, vU.y ), x = vU.x / mix( .30, 1., head ), d = x * x + y * y; if ( d > 1. ) discard; col = vC.rgb * exp( - d * 4.2 ) * ( .10 + .90 * head * head ); }                     // a spark is brightest at its head
  else if ( vK.x == 8. ) { // burning gas: narrow at the mouth, torn at the far end, white only at the heart
    float end = vK.w, sd = vK.y, e = smoothstep( .55, .85, end ); vec2 p = mix( vec2( vU.x, vU.y * .5 + .5 ), vec2( atan( vU.x, vU.y ) * .5, r ), e ), nf = mix( vec2( .15, .46 ), vec2( .6366, .22 ), e ), mf = mix( vec2( .80, 1.9 ), vec2( .6366, .75 ), e );      /* from the front it breaks into spikes, whole turns of the noise so that no seam shows */ float x = clamp( p.y, 0., 1. ), w = end > .7 ? r * .8 : abs( p.x ) / mix( .20, .92, pow( x, .8 ) );
    float n = texture2D( noiseTex, p * nf + vec2( sd * 3., - sd ) ).r, m = texture2D( noiseTex, p * mf + vec2( sd, sd * 5. ) ).b, f = smoothstep( 1., .15, w + ( n - .5 ) * mix( 2., 2.7, e ) * x + ( m - .38 ) * 1.7 * ( .2 + x ) ) * smoothstep( 1., .40, x + ( m - .5 ) * .6 ) * smoothstep( 1., .82, x ) * ( end > .7 ? 1. : smoothstep( 0., .06, x ) ), heart = f * f * f * smoothstep( .8, .05, x ); f *= f;      /* torn and thin at the rim: at this strength a soft slope looks like an egg */
    col = ( vec3( 1., .235, .02 ) * f * .30 + vec3( 1., .52, .19 ) * heart ) * vC.rgb; col *= melt( vR.w, .12 ); }
  else { if ( vK.w > 0. ) r += ( texture2D( noiseTex, vU * .09 + vK.w ).r - .5 ) * 1.5 * r; if ( r > 1. ) discard; float g = ( 1. - r ) * ( 1. - r ) * .055 / ( r * r + .045 ) * smoothstep( 1., .6, length( vU ) );      /* like the glare of a lens: a small white heart, then ever thinner; a plain slope showed as a disc */ col = vC.rgb * g * melt( vR.w, .25 ); }                                                                                    // a glow in the air
  col *= vC.w * vK.z * exp( - hazeTau( cameraPosition.y, vR.y, length( vR.xyz ) ) ); float m = max( col.r, col.g ); if ( m < .004 ) discard; gl_FragColor = vec4( col, m > .12 ? .25 : 1. );      // .25: the smoothing shows this point at once (gfx.glsl.js, TAA)
}`;
