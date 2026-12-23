// How matter looks: one shader for every solid part, fed by scanned surfaces (assets/matter) and by what has happened to
// the part: its age, dirt, wetness, burns, rust, blood, dents and torn ends. Glass has a small one of its own.
import * as THREE from 'three';
import { ROWS } from './materials.js'; /* CONSOLE: */ import { bigSize } from '../gfx/big.js';
export const LAYERS = ['oldwood', 'pine', 'endgrain', 'logend', 'bark', 'plywood', 'galv', 'rust', 'paint', 'steel', 'smooth', 'brick', 'granite', 'concrete', 'soil', 'cloth', 'burlap', 'leather', 'leaves', 'hay'], NL = LAYERS.length, HALF = Math.ceil(NL / 2);
const ALIAS = { rubber: 'leather', plastic: 'smooth' }, layer = n => Math.max(0, LAYERS.indexOf(ALIAS[n] || n));
// What the table in materials.js leaves to the painter: bevel m, how much parts differ, class (0 plain 1 wood 2 metal 3 soft 4 stone), size in metres of a tile
const EXTRA = { wood: [.003, 1, 1, .62], pine: [.002, .5, 1, .8], greenwood: [.004, .6, 1, .9], plywood: [.0012, .4, 1, .7], steel: [.0015, .3, 2, .9], sheetmetal: [.0008, .7, 2, 1.6], iron: [.002, .7, 2, .8], painted: [.002, .3, 2, .9], aluminium: [.001, .2, 2, .8], copper: [.001, .3, 2, .8], glass: [.001, 0, 5, 1], brick: [.006, 1, 4, .5], stone: [.02, .8, 4, 1.1], concrete: [.008, .3, 4, 1.2], cloth: [.004, .2, 3, .25], canvas: [.004, .3, 3, .35], burlap: [.01, .3, 3, .3], wool: [.006, .3, 3, .16], leather: [.003, .3, 3, .3], rubber: [.006, .2, 0, .25], plastic: [.003, .15, 0, .5], hay: [.03, .4, 3, .5], leaf: [.03, .4, 3, .7], rope: [.002, .3, 3, .1] };
/* SPEED: the first row of the picture of numbers all parts lie in (pool.js), four texels to a material */ export const tableRow = () => {
  const d = new Float32Array(ROWS.length * 16); ROWS.forEach((m, i) => { const [a, b, tile, tint, rough, metal, nrm] = m.look, e = EXTRA[m.id] || [.003, .3, 0, tile]; d.set([layer(a), layer(b), 1 / e[3], nrm, ...tint, rough, metal, e[0], e[1], e[2], m.soak > 0 ? 1 : 0, m.burn ? 1 : 0, 0, 0], i * 16); }); return d;
};
const VERT = /* glsl */`
attribute vec3 aB; attribute vec2 aU; attribute float aE; uniform sampler2D uTable; uniform float uTime;
// SPEED: what is known of this part. Many lots of parts go in one draw: gl_DrawID says which lot, a table where it begins (pool.js).
#ifndef GL_ANGLE_multi_draw
uniform int uDrawNo;
#define gl_DrawID uDrawNo
#endif
uniform float uFrom; vec4 iP, iQ, iS, iM, iT, iD;
void part() { int k = int( uFrom ) + gl_DrawID, j = k >> 2, i = int( texelFetch( uTable, ivec2( j % 768, j / 768 ), 0 )[ k & 3 ] + .5 ) + gl_InstanceID; ivec2 t = ivec2( ( i & 127 ) * 6, 4 + ( i >> 7 ) ); iP = texelFetch( uTable, t, 0 ); iQ = texelFetch( uTable, t + ivec2( 1, 0 ), 0 ); iS = texelFetch( uTable, t + ivec2( 2, 0 ), 0 ); iM = texelFetch( uTable, t + ivec2( 3, 0 ), 0 ); iT = texelFetch( uTable, t + ivec2( 4, 0 ), 0 ); iD = texelFetch( uTable, t + ivec2( 5, 0 ), 0 ); }
float h1( vec2 p ) { p = fract( p * vec2( 123.34, 345.45 ) ); p += dot( p, p + 34.345 ); return fract( p.x * p.y ); }
vec3 qr( vec4 q, vec3 v ) { return v + 2. * cross( q.xyz, cross( q.xyz, v ) + q.w * v ); }
float wav( vec3 p, float s ) { return sin( p.x * 5.1 + s * 40. ) * sin( p.y * 4.3 + s * 70. ) * sin( p.z * 4.7 + s * 20. ); }
// the solid in its own frame, in metres; n is turned with it
void shapeIt( inout vec3 p, inout vec3 n ) {
  vec3 s = iS.xyz; float bits = iS.w, sd = iM.y, bev = texelFetch( uTable, ivec2( int( iM.x ) * 4 + 2, 0 ), 0 ).y; vec3 u = p; bev = min( bev * ( .6 + .8 * sd ), min( s.x, min( s.y, s.z ) ) * .28 );
  p = p * s - aB * bev;
  #ifdef TORN
    float lo = mod( bits, 2. ), hi = mod( floor( bits / 2. ), 2. ); if ( ( aE < -.5 && lo > .5 ) || ( aE > .5 && hi > .5 ) ) { vec2 c = floor( u.xz * vec2( 9., 3. ) * 2. + .5 ); float w = max( s.x, s.z ), a = min( min( w * .9, s.y * .3 ), .16 ); float h = h1( c + sd * 17. + aE * 3. ), g = h1( floor( c * .34 ) + sd * 7. + aE ); p.y -= sign( aE ) * a * ( h * h * .75 + g * .7 ); p.xz *= 1. - .10 * ( 1. - h ); }
  #endif
  #ifdef LOG
    float t = atan( u.z, u.x ), k = 1. + .035 * sin( t * 2. + sd * 30. ) + .025 * sin( t * 5. + sd * 9. + u.y * 3. ) - .03 * u.y; p.xz *= k; p.x += sin( u.y * 2.6 + sd * 6. ) * s.y * .006; p.z += cos( u.y * 2.1 + sd * 9. ) * s.y * .005;
  #endif
  #ifdef STICK
    p.xz *= 1. - .22 * ( u.y + .5 ); float a = min( s.y * .03, max( s.x, s.z ) * 1.4 ); p.x += ( sin( u.y * 7. + sd * 60. ) + .5 * sin( u.y * 17. + sd * 31. ) ) * a; p.z += ( cos( u.y * 6. + sd * 44. ) + .5 * sin( u.y * 13. + sd * 90. ) ) * a;
  #endif
  #ifdef ROCKY
    vec3 d = normalize( u ); float r = 1e3; vec3 nn = d; for ( int i = 0; i < CUTS; i ++ ) { float f = float( i ) + floor( sd * 997. ); vec3 q = normalize( vec3( h1( vec2( f, 1.3 ) ), h1( vec2( f, 7.7 ) ), h1( vec2( f, 3.1 ) ) ) * 2. - 1. ); if ( i < 6 ) { q = i < 2 ? vec3( 1., 0., 0. ) : i < 4 ? vec3( 0., 1., 0. ) : vec3( 0., 0., 1. ); q *= mod( float( i ), 2. ) * 2. - 1.; q = normalize( q + ( vec3( h1( vec2( f, 2.3 ) ), h1( vec2( f, 5.7 ) ), h1( vec2( f, 9.1 ) ) ) - .5 ) * SKEW ); } float c = dot( d, q ), e = i < 6 ? .5 : .47 + .15 * h1( vec2( f, 4.9 ) ); if ( c > .02 && e / c < r ) { r = e / c; nn = q; } }
    r = min( r, .74 ); p = d * mix( r, .5, ROUNDED ) * s; p *= 1. + ROUGH * wav( d * 2.2, sd ); n = normalize( mix( nn, d, ROUNDED ) / s );
  #endif
  #ifdef BAG
    vec3 d = normalize( u ), a = abs( d ); float r = pow( pow( a.x, 4. ) + pow( a.y, 3.2 ) + pow( a.z, 4. ), -.27 ) * .5; p = d * r * s; float wr = wav( d * 2.5, sd ) + .5 * wav( d.yzx * 5., sd ); p *= 1. + .05 * wr; p.y -= max( 0., -p.y ) * .1; n = normalize( pow( a, vec3( 2.6 ) ) * sign( d ) / s + n * .1 );
  #endif
  #ifdef SHARD
    if ( abs( n.z ) > .5 || true ) { float c = floor( aU.x * 3. + .5 ); p.xy += ( vec2( h1( vec2( c, sd * 31. ) ), h1( vec2( c + 5., sd * 17. ) ) ) - .5 ) * s.xy * .5; }
  #endif
  #ifdef SHEET
    if ( mod( floor( bits / 4. ), 2. ) > .5 ) { float w = 82.67; p.z += .0085 * cos( p.x * w ); n = normalize( n + vec3( .70 * sin( p.x * w ) * sign( n.z ), 0., 0. ) * step( .5, abs( n.z ) ) ); }
  #endif
  if ( iD.w > .001 ) { vec3 d = p - iD.xyz; float R = max( .06, min( .45, max( s.x, max( s.y, s.z ) ) * .4 ) ), f = exp( -dot( d, d ) / ( R * R ) ) * iD.w; vec3 inw = -normalize( iD.xyz / s + 1e-4 );
    #if defined( SHEET ) || defined( CAN )
      #ifdef SHEET
        inw = vec3( 0., 0., -sign( iD.z + 1e-5 ) );
      #endif
      float cr = wav( p * 6., sd ) + .6 * wav( p.yzx * 13., sd ); p += inw * f * R * ( .75 + .5 * cr ); p += vec3( cr, 0., -cr ) * f * .02; n = normalize( n + ( normalize( d + 1e-4 ) - inw * .3 ) * f * 1.1 );
    #endif
  }
}`;
const VARY = `varying vec3 vO, vN0; varying vec4 vU; flat varying vec4 vQ, vS, vA, vTn, vB;`;
const FRAG = /* glsl */`
precision highp sampler2DArray; uniform sampler2DArray uCol, uNor, uSur; uniform float uTime, uEmber; uniform sampler2D uTable; ${VARY}
float mxRough, mxMetal, mxOcc; vec3 mxN, mxGlow;
float hh( vec2 p ) { p = fract( p * vec2( 123.34, 345.45 ) ); p += dot( p, p + 34.345 ); return fract( p.x * p.y ); }
float vn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f ); return mix( mix( hh( i ), hh( i + vec2( 1., 0. ) ), f.x ), mix( hh( i + vec2( 0., 1. ) ), hh( i + 1. ), f.x ), f.y ); }
float fb( vec2 p ) { return vn( p ) * .5 + vn( p * 2.03 + 7. ) * .3 + vn( p * 4.1 + 3. ) * .2; }
vec3 qr( vec4 q, vec3 v ) { return v + 2. * cross( q.xyz, cross( q.xyz, v ) + q.w * v ); }
vec3 matter() {
  int id = int( vA.x + .5 ) * 4; vec4 t0 = texelFetch( uTable, ivec2( id, 0 ), 0 ), t1 = texelFetch( uTable, ivec2( id + 1, 0 ), 0 ), t2 = texelFetch( uTable, ivec2( id + 2, 0 ), 0 ), t3 = texelFetch( uTable, ivec2( id + 3, 0 ), 0 );
  float sd = vA.y, k = t0.z, lay = t0.x, cls = t2.w, var = t2.z, ed = 1.; vec3 ox = dFdx( vO ), oy = dFdy( vO ), n0 = normalize( vN0 ), T, B = vec3( 0., 1., 0. ), h = vS.xyz * .5, d3 = h - abs( vO );
  #if defined( ROCKY ) || defined( TORN )
    vec3 fn = normalize( cross( ox, oy ) ); if ( dot( fn, qr( vec4( -vQ.xyz, vQ.w ), cameraPosition - vWpos ) ) < 0. ) fn = -fn;
    #ifdef TORN
      if ( vB.w > .001 ) n0 = fn;
    #else
      n0 = normalize( mix( fn, n0, SOFTN ) );
    #endif
  #endif
  vec3 an = abs( n0 ); vec2 uv, gx, gy; bool end = false, oneSide = mod( floor( vTn.w * .5 ), 2. ) > .5, painted = mod( vTn.w, 2. ) > .5 && ( ! oneSide || n0.z < -.5 ), dry = vTn.w > 3.5 || oneSide && n0.z > .5;   // tags 'face' = painted on the outside (local -Z) only, 'dry' = never saw rain: brown, not grey
  #ifdef ROUND
    if ( an.y > .72 ) end = true; else { float m = max( 1., floor( 3.1416 * vS.x * k + .5 ) ); vec2 r = vO.xz; float r2 = max( dot( r, r ), 1e-6 ) * 6.2832 / m; uv = vec2( vU.x * m, vO.y * k ); gx = vec2( ( r.x * ox.z - r.y * ox.x ) / r2, ox.y * k ); gy = vec2( ( r.x * oy.z - r.y * oy.x ) / r2, oy.y * k ); T = normalize( vec3( -vO.z, 0., vO.x ) + 1e-5 ); ed = d3.y; }
  #else
    if ( an.y > max( an.x, an.z ) ) end = true; else { bool sx = an.x > an.z; T = sx ? vec3( 0., 0., n0.x > 0. ? -1. : 1. ) : vec3( n0.z > 0. ? 1. : -1., 0., 0. ); uv = vec2( dot( vO, T ), vO.y ) * k; gx = vec2( dot( ox, T ), ox.y ) * k; gy = vec2( dot( oy, T ), oy.y ) * k; ed = min( d3.y, sx ? d3.z : d3.x ); }
  #endif
  if ( end ) { lay = t0.y; T = vec3( 1., 0., 0. ); B = vec3( 0., 0., n0.y > 0. ? -1. : 1. ); if ( lay == 3. ) k = .95 / max( vS.x, vS.z ); else if ( lay == 2. ) k = 1.9; uv = vec2( vO.x, dot( vO, B ) ) * k; gx = vec2( ox.x, dot( ox, B ) ) * k; gy = vec2( oy.x, dot( oy, B ) ) * k;
    #ifndef ROUND
      ed = min( d3.x, d3.z );
    #endif
  }
  #ifdef METALRIM
    if ( vU.y > .5 ) { lay = 6.; k = .6; }
  #endif
  if ( end && lay == 3. ) uv += .5; else uv += vec2( hh( vec2( sd, .37 ) ), hh( vec2( sd, .71 ) ) ) * vec2( 7., 5. );
  vec2 st = vec2( 1., cls == 1. && ! end ? .45 : 1. ), ug = uv * st, hx = gx * st, hy = gy * st;   // long boards: the photograph is drawn out along the grain so that its marks do not come back every 60 cm
  vec3 tx = textureGrad( uCol, vec3( ug, lay ), hx, hy ).rgb, nt = textureGrad( uNor, vec3( ug, lay ), hx, hy ).xyz * 2. - 1., su = textureGrad( uSur, vec3( ug, lay ), hx, hy ).rgb; float mpp = max( length( ox ), length( oy ) );   // metres per pixel
  vec2 wv = uv / k; vec3 col = tx * mix( vec3( 1. ), t1.rgb * ( cls == 1. ? vec3( 1. ) : vTn.rgb ), su.b ); mxRough = clamp( su.r * t1.w, .05, 1. ); mxMetal = t2.x * mix( 1., su.b, .5 ); mxOcc = mix( 1., su.g, .8 ); mxGlow = vec3( 0. ); nt.xy *= t0.w;
  // SURFACE: weather lies over a whole wall or roof, not board by board. ws: metres along the wall (or the ridge), upG: metres above the ground. Rust, bare wood, dirt and moss all come from these.
  float upG = vU.z, home = step( -8., upG ), wF = 0., wS = 0., wM = 0., north = 0., sunny = 0.; vec3 nw = qr( vQ, n0 ); vec2 wt = vec2( 0. ); if ( home > .5 ) { vec2 al = abs( nw.y ) > .96 ? vec2( 1., 0. ) : normalize( vec2( -nw.z, nw.x ) + 1e-4 ); wt = vec2( dot( vWpos.xz, al ), dot( vWpos.xz, vec2( -al.y, al.x ) ) * .31 + upG ); float far_ = smoothstep( .16, .03, mpp ); wF = vn( wt * vec2( .47, .40 ) + 3.1 ) * .62 + vn( wt * vec2( 1.25, .8 ) + 11. ) * .38 - .5; wS = mix( 0., vn( wt * vec2( 7.3, .42 ) + 5. ) - .5, far_ ); wM = vn( wt * vec2( 2.6, 2.1 ) + 23. ) - .5; north = smoothstep( .15, .8, -nw.z ); sunny = smoothstep( .0, .9, nw.z ); var *= .22; }
  float n1 = fb( wv * 5. + sd * 9. ), n2 = fb( wv * 23. + sd * 5. ); vec3 rnd = vec3( hh( vec2( sd, 1.7 ) ), hh( vec2( sd, 2.9 ) ), hh( vec2( sd, 4.3 ) ) );
  col *= mix( 1., .66 + .62 * rnd.x, var ) * mix( vec3( 1. ), mix( vec3( 1.08, 1., .88 ), vec3( .93, 1., 1.06 ), rnd.y ), var ) * ( .86 + .28 * n1 );
  if ( cls == 1. ) {                                                             // wood up close: fibres finer than the photograph, darker ends, worn edges
    float near = smoothstep( .0009, .00018, mpp ); vec2 g = end ? wv * 900. : wv * vec2( 1500., 22. ); float f = vn( g ) * .6 + vn( g * vec2( 2.3, 1.7 ) + 5. ) * .4 - .5; col *= 1. + f * .36 * near; nt.x += f * .5 * near; if ( end ) col *= vec3( .74, .70, .66 ); col *= 1. + .16 * smoothstep( .006, 0., ed + ( n2 - .5 ) * .006 ); mxRough = clamp( mix( mxRough, 1., .3 ) + .1, .5, 1. );
    if ( dry ) { float g = dot( col, vec3( .3, .59, .11 ) ); col = mix( vec3( g ), col, .3 ) * mix( vec3( 1.02, .70, .43 ), vec3( .92, .66, .45 ), rnd.z ) * ( .72 + .3 * n1 ); }
    if ( home > .5 && ! dry ) { float g = dot( col, vec3( .3, .59, .11 ) ); col = mix( col, g * vec3( 1.06, 1.02, .95 ), .55 ) * ( 1. + .20 * wF + .24 * wS + .10 * sunny ); }      // silver grey
    if ( painted && ! end ) { vec2 pu = uv * .75; float p = textureGrad( uCol, vec3( pu, 8. ), gx * .75, gy * .75 ).r, mk = textureGrad( uSur, vec3( pu, 8. ), gx * .75, gy * .75 ).b, whole = smoothstep( .88, 1., vB.x ), hold = home > .5 ? 0. : smoothstep( .25, .6, mk + ( .5 - fb( uv * 1.3 ) ) * .5 + vB.x * .6 ); vec3 pc = vTn.rgb * mix( p * 1.25, .86 + .1 * p, whole ) * mix( .8 + .4 * n1, .94 + .12 * n1, whole );
      if ( home > .5 && whole < .5 ) {      // SURFACE: kept under the eaves, lost at the foot and where the sun and the rain drive; flakes only decide the edge of a bare patch
        float K = mix( .55, .80, smoothstep( .02, .28, vB.x ) ) + .24 * smoothstep( vU.w - 1.3, vU.w - .2, upG ) * step( upG, vU.w + .15 ) - .30 * smoothstep( 1.3, .1, upG ) - .08 * sunny + .07 * north + wF * .66 + wS * .36 + wM * .20 + ( rnd.z - .5 ) * .09;
        hold = smoothstep( .33, .62, K + ( mk - .62 ) * .55 + ( n1 - .5 ) * .30 ); pc = vTn.rgb * ( .90 + .16 * p + .22 * ( n1 - .5 ) + .16 * wF ); float pg = dot( pc, vec3( .3, .59, .11 ) ); pc = mix( pc, vec3( pg ) * 1.25, .10 + .16 * sunny + .2 * clamp( .62 - K, 0., 1. ) ); }
      float keep = max( whole, hold ) * smoothstep( 0., .006, ed + ( vn( wv * 60. ) - .6 + whole * .5 ) * .008 + home * .004 ); col = mix( col, pc, keep ); nt.xy *= 1. - .75 * whole * keep; mxRough = mix( mxRough, .62, keep ); }   // old paint, peeling
  } else if ( cls == 5. ) {                                                      // glass that is not a pane: dark where it is seen edge on, its colour where one looks through, a paper label on most
    float nv = abs( dot( qr( vQ, n0 ), normalize( cameraPosition - vWpos ) ) ); col = t1.rgb * vTn.rgb * mix( .07, .40, smoothstep( .12, .85, nv ) ) * ( .75 + .35 * n1 ) * mix( .7, 1., smoothstep( 0., .03, vO.y + h.y ) ); mxRough = .05 + .10 * n2 * vS.w; mxMetal = 0.; mxOcc = 1.; nt = vec3( ( n1 - .5 ) * .03, ( n2 - .5 ) * .02, 1. );
    #ifdef ROUND
      if ( ! end && rnd.z > .3 && vS.y > .16 && vS.x < .13 ) { float lb = smoothstep( 0., .0015, min( vO.y + vS.y * .30, vS.y * .06 - vO.y ) - ( vn( wv * 130. ) * .5 + vn( wv * 34. ) - .55 ) * .008 * rnd.x ); col = mix( col, mix( vec3( .50, .44, .32 ), vec3( .36, .12, .08 ), step( .72, rnd.y ) ) * ( .62 + .4 * n1 + .1 * n2 ), lb ); mxRough = mix( mxRough, .9, lb ); }
    #endif
  } else if ( cls == 2. ) {
    if ( lay == 6. ) { float fz = smoothstep( .004, .0007, mpp ), b1 = 9.; vec2 sp = wv * vec2( 74., 58. ), ip = floor( sp ), fp = fract( sp ), bi = ip; for ( int y = -1; y < 2; y ++ ) for ( int x = -1; x < 2; x ++ ) { vec2 g = vec2( float( x ), float( y ) ), o = g + vec2( hh( ip + g ), hh( ip + g + 17. ) ) - fp; float d = dot( o, o ); if ( d < b1 ) { b1 = d; bi = ip + g; } } float s1 = hh( bi + 3. ), s2 = hh( bi + 11. ); col *= .84 * mix( 1., .86 + .28 * s1, fz ); nt.xy = nt.xy * .5 + ( vec2( s1, s2 ) - .5 ) * .20 * fz; mxRough = clamp( mxRough * mix( .72, .5 + .5 * s2, fz ), .18, 1. ); mxMetal = max( mxMetal, .82 * su.b ); }   // zinc has crystals
    float kept = lay == 8. ? step( .01, vB.x ) * ( 1. - smoothstep( .05, .25, vB.x ) ) : 0.; if ( kept > 0. ) { col = mix( col, t1.rgb * vTn.rgb * ( .84 + .10 * n1 + .05 * tx.r ), kept ); nt.xy *= 1. - .85 * kept; mxRough = mix( mxRough, .38 + .16 * n2, kept ); mxMetal *= 1. - kept; mxOcc = mix( mxOcc, 1., kept ); }
    float w = smoothstep( .004, 0., ed + ( n2 - .55 ) * .008 ), rq = home > .5 && kept < .01 ? clamp( mix( vB.x, .32 + ( vB.x - .5 ) * .07 + wF * 1.05 + wS * .60 + wM * .25, smoothstep( .22, .40, vB.x ) ), .0, .95 ) : vB.x, ru = smoothstep( .66 - rq * .75, .82 - rq * .6, n1 * .7 + n2 * .3 + w * .15 + ( 1. - su.b ) * .15 * ( 1. - kept ) - kept * .06 ) * step( .01, vB.x ); if ( home > .5 && kept < .01 ) col *= .74 + .16 * n1; vec3 rc = textureGrad( uCol, vec3( uv * .7, 7. ), gx * .7, gy * .7 ).rgb; mxRough *= .8 + .5 * n2; col = mix( col, mix( col * 1.3, vec3( .5 ), mxMetal * .3 ), w * .5 ); col = mix( col, rc, ru ); mxRough = mix( mxRough, .92, ru ); mxMetal = mix( mxMetal, .1, ru ); if ( home > .5 && nw.y < .5 ) { float run = smoothstep( -.02, .40, wS + wF * .55 + wM * .2 ); col = mix( col, col * vec3( .62, .60, .52 ), run * .62 ); mxRough = mix( mxRough, .8, run * .4 ); }      // SURFACE: what the rain washes down a tin wall stays on it in runs
  } else if ( cls == 4. ) {
    if ( lay == 13. && vB.x > .5 && ! end ) { float ck = smoothstep( .009, .0, abs( fb( wv * 2.3 + sd * 7. ) - .5 ) ) * smoothstep( .56, .74, n1 ); col = vTn.rgb * ( .80 + .16 * n1 + .05 * tx.g ) * ( 1. - .45 * ck ); nt.xy *= .25; mxRough = .82 + .1 * n2; }       // plaster: smooth, with a few cracks
    col *= 1. - .18 * smoothstep( .01, 0., ed + ( n2 - .5 ) * .012 ) + .1 * ( n2 - .5 );
    #if ! defined( ROUND ) && ! defined( ROCKY )
      if ( lay == 11. && max( vS.x, max( vS.y, vS.z ) ) > .34 ) {               // a piece of wall: courses of bricks, 203 x 57 mm and a finger of mortar
        vec2 c = ( end ? vec2( vO.x + h.x, dot( vO, B ) + h.z ) : vec2( dot( vO, T ) + 7.1, vO.y + h.y ) ) / vec2( .213, .067 ); float row = floor( c.y ); c.x += .5 * mod( row, 2. ) + .04 * ( hh( vec2( row, sd ) ) - .5 ); vec2 ic = floor( c ), f = fract( c ), e = min( f, 1. - f ) * vec2( .213, .067 ); float r1 = hh( ic + sd * 91. ), r2 = hh( ic.yx + sd * 53. + 5. ), far = smoothstep( .0025, .014, mpp ), d = .011 - length( max( vec2( .011 ) - e, 0. ) ) + ( vn( wv * 90. + sd ) - .5 ) * .0045 - step( .72, r2 ) * .004 * vn( wv * 31. ), j = mix( smoothstep( .0032 - mpp * .5, .0062 + mpp * .5, d ), .80, far );
        vec3 br = col * mix( 1., .52 + .85 * r1, 1. - far * .5 ) * mix( vec3( 1. ), r2 > .86 ? vec3( .42, .38, .42 ) : r2 < .2 ? vec3( 1.12, 1.04, .88 ) : vec3( 1. ), 1. - far * .6 ), mo = vec3( .33, .30, .255 ) * ( .42 + .55 * n1 + .35 * vn( wv * 140. ) ); col = mix( mo, br, j ); mxOcc *= mix( .62, 1., j ); vec2 out2 = step( .5, f ) * 2. - 1.; vec2 cv = max( vec2( .009 ) - e, 0. ) / .009; nt.xy += out2 * cv * cv * 1.1 * ( 1. - far ) + ( vec2( r1, r2 ) - .5 ) * .12 * ( 1. - far );
      }
    #endif
  }
  // SURFACE: rain throws earth at the foot of a wall, damp climbs behind it, the north side goes green; seams between boards lie in shadow; a nail bleeds rust
  float drt = vS.w; if ( home > .5 && ! dry ) { drt = vS.w * .35 + .08 + .3 * clamp( wF + wM, 0., 1. ); if ( nw.y < .5 ) {
    float ft = upG + wM * .45 + wS * .30; col = mix( col, vec3( .112, .088, .060 ) * ( .72 + .55 * n2 ), smoothstep( .75, .03, ft ) * .62 ); col *= 1. - .36 * smoothstep( .32, .0, ft ); mxRough = mix( mxRough, .95, smoothstep( .7, .1, ft ) );
    if ( cls == 1. ) { col *= 1. - .46 * smoothstep( .006 + mpp * .7, 0., ed ) * smoothstep( .07, .02, mpp );
      if ( mpp < .004 && ! end && vS.x > .09 ) { float nx = abs( dot( vO, T ) ) - vS.x * .31, ny = mod( upG - .42, .94 ), d = length( vec2( nx, ny ) ), nn_ = smoothstep( .004, .0015, mpp ); col = mix( col, vec3( .045, .028, .020 ), smoothstep( .0042, .0030, d ) * nn_ ); float run = smoothstep( .006, .001, abs( nx ) + ( vn( wv * 260. ) - .5 ) * .004 ) * smoothstep( .94 - .05 - .16 * rnd.x, .94, ny ) ; col = mix( col, col * vec3( .62, .44, .34 ), run * nn_ * .8 ); } }
    float gr = north * smoothstep( 2.3, .2, upG + wF * 1.8 ) * smoothstep( -.12, .30, wM + wF ); col = mix( col, vec3( .060, .070, .034 ) * ( .7 + .6 * n2 ), gr * .5 ); }
    else if ( cls == 0. ) { col *= 1. + .55 * wF + .5 * wS; col = mix( col, vec3( .055, .064, .026 ) * ( .7 + .7 * n2 ), north * smoothstep( .10, .34, wF + wM * .8 ) * .75 ); } }
  float q = smoothstep( .80 - drt * .7, 1.08 - drt * .35, n1 * .75 + n2 * .35 + ( 1. - su.g ) * .4 ) * step( .01, drt ); col = mix( col, vec3( .052, .037, .024 ) * ( .7 + n2 * .8 ), q * .7 ); mxRough = mix( mxRough, .96, q * .8 ); mxMetal *= 1. - q * .8;
  if ( vB.y > .01 ) { float b = smoothstep( .9 - vB.y, 1. - vB.y, n1 * .8 + n2 * .2 ); col = mix( col, vec3( .045, .004, .003 ), b * .92 ); mxRough = mix( mxRough, .28, b * .8 ); mxMetal *= 1. - b; }
  if ( vA.z > .002 || vB.z > .002 ) {                                            // burnt: brown, then black scales with ash on them and embers between
    float c = vA.z, a = smoothstep( .0, .20, c * 1.25 - n1 * .15 ); vec2 cp = wv * vec2( 34., 21. ) + ( vn( wv * 30. ) - .5 ) * .9, ip = floor( cp ), fp = fract( cp ); float e1 = 9., e2 = 9.; vec2 mid = vec2( 0. ); for ( int y = -1; y < 2; y ++ ) for ( int x = -1; x < 2; x ++ ) { vec2 g = vec2( float( x ), float( y ) ), o = g + vec2( hh( ip + g ), hh( ip + g + 31. ) ) * .8 + .1 - fp; float d = dot( o, o ); if ( d < e1 ) { e2 = e1; e1 = d; mid = o; } else if ( d < e2 ) e2 = d; }
    float cr = smoothstep( .28, .02, sqrt( e2 ) - sqrt( e1 ) ), ash = smoothstep( .66, 1.02, n2 * .55 + c * .45 + qr( vQ, n0 ).y * .16 ) * ( 1. - cr ); vec3 bl = mix( vec3( .014, .012, .011 ), vec3( .17, .166, .163 ), ash * .7 ) * ( 1. - cr * .6 ); if ( t3.y > .5 ) { col *= mix( vec3( 1. ), vec3( .42, .28, .19 ), smoothstep( 0., .12, c ) ); col = mix( col, bl, a ); nt.xy = mix( nt.xy, nt.xy * .5 - mid * smoothstep( .75, .1, sqrt( e2 ) - sqrt( e1 ) ) * .9 + ( vec2( vn( wv * 70. ), vn( wv * 70. + 9. ) ) - .5 ) * .5, a * smoothstep( .08, .4, c ) ); mxRough = mix( mxRough, .96 - .14 * ( 1. - ash ) * ( 1. - cr ) * n1, a ); mxOcc *= ( 1. - cr * a * .6 ) * ( 1. - .5 * a * ( 1. - ash ) ); } else { col = mix( col, col * .12 + .008, a * .85 ); mxRough = mix( mxRough, .9, a ); }
    // embers: light of their own of one strength, seen by an eye that is set for the day or the night (uEmber): by day a dull red edge in the cracks, at night they glow; where it is less hot it is a deeper red
    float bed = smoothstep( .30, .66, fb( wv * 2.7 + 11. + uTime * .03 ) ), em = vB.z * ( t3.y > .5 ? mix( .05, 1., cr * cr ) * mix( .30, 1.15, bed ) : .6 ) * ( .45 + 1.1 * fb( wv * 14. + vec2( uTime * .35, -uTime * .22 ) ) ); mxGlow = mix( vec3( 1., .045, .004 ), vec3( 1., .24, .028 ), smoothstep( .25, .95, em ) ) * em * ( .3 + .7 * em ) * uEmber;
  }
  if ( vA.w > .01 ) { float w = clamp( vA.w * 1.35 - n1 * .35, 0., 1. ), por = t3.x; col *= mix( 1., .48, w * por ); mxRough = mix( mxRough, mix( .22, .38, por ), w * .85 ); nt.xy *= 1. - w * .35; }
  mxN = normalize( T * nt.x + B * nt.y + n0 * max( nt.z, .25 ) ); return max( col, 0. );
}`;
const PANE = /* glsl */`
uniform float uTime; ${VARY} float mxRough, mxMetal, mxOcc; vec3 mxN, mxGlow; float hh( vec2 p ) { p = fract( p * vec2( 123.34, 345.45 ) ); p += dot( p, p + 34.345 ); return fract( p.x * p.y ); }
float vn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f ); return mix( mix( hh( i ), hh( i + vec2( 1., 0. ) ), f.x ), mix( hh( i + vec2( 0., 1. ) ), hh( i + 1. ), f.x ), f.y ); }
vec3 qr( vec4 q, vec3 v ) { return v + 2. * cross( q.xyz, cross( q.xyz, v ) + q.w * v ); }
vec4 pane() {
  vec3 n0 = normalize( vN0 ); vec2 p = vO.xy; float g = vn( p * 6. + vA.y * 40. ) * .6 + vn( p * 31. ) * .4, a = .10 + g * .16 * ( .4 + vS.w ), ed = min( vS.x * .5 - abs( p.x ), vS.y * .5 - abs( p.y ) ); a += .5 * smoothstep( .05, 0., ed ) * vS.w * g; vec3 c = mix( vec3( .10, .12, .115 ), vec3( .20, .19, .17 ), g ) * vTn.rgb; mxRough = .04 + g * .10 * vS.w; mxMetal = 0.; mxOcc = 1.; mxGlow = vec3( 0. );
  if ( vD.w > .01 ) { vec2 d = p - vD.xy; float r = length( d ), t = atan( d.y, d.x ), k = 11. + floor( vA.y * 5. ), f = abs( fract( ( t + ( vn( vec2( t * 3., r * 14. ) ) - .5 ) * .35 ) / 6.2832 * k ) - .5 ) * 6.2832 / k * r, ring = abs( fract( r * 19. - vn( vec2( t * 4., 1. ) ) ) - .5 ) / 19.; float l = smoothstep( .0016, .0004, f ) * step( r, .12 + vD.w * .9 ) + smoothstep( .0012, .0003, ring ) * step( r, vD.w * .22 ) * .8 + smoothstep( .02, .004, r ); a = max( a, min( l, 1. ) * .85 ); c = mix( c, vec3( .75, .8, .8 ), min( l, 1. ) ); mxRough = mix( mxRough, .5, min( l, 1. ) ); }
  if ( abs( n0.z ) < .5 ) { a = .8; c = vec3( .10, .22, .18 ); } a = mix( a, 1., vA.z ); c = mix( c, vec3( .02 ), vA.z ); mxN = normalize( n0 + vec3( vn( p * 3. + 9. ) - .5, vn( p * 3. ) - .5, 0. ) * .02 ); return vec4( c, a );
}`;
export const DEFS = { box: {}, torn: { TORN: 1 }, cyl: { ROUND: 1 }, log: { ROUND: 1, LOG: 1, TORN: 1 }, stick: { ROUND: 1, STICK: 1, TORN: 1 }, sheet: { SHEET: 1 }, can: { ROUND: 1, CAN: 1 }, bottle: { ROUND: 1 }, bucket: { ROUND: 1, CAN: 1 }, wheel: { ROUND: 1, METALRIM: 1 }, ring: { ROUND: 1 }, cone: { ROUND: 1 }, wedge: {}, ball: {}, rock: { ROCKY: 1, CUTS: 18, SKEW: '1.1', ROUNDED: '.45', ROUGH: '.05', SOFTN: '.55' }, chunk: { ROCKY: 1, CUTS: 11, SKEW: '.55', ROUNDED: '0.', ROUGH: '.02', SOFTN: '.05' }, bag: { BAG: 1 }, shard: { SHARD: 1 }, pane: {} };
// uniforms shared by everything
export const U = { uTable: { value: null }, uTime: { value: 0 }, uEmber: { value: .3 }, uCol: { value: null }, uNor: { value: null }, uSur: { value: null }, uMove: { value: 0 } /* WOODS: 1 while a felled tree is on its way down */ };
const kept = {};
export function materialsOf(family) {                                             // [what the camera sees, what the sun sees]
  if (kept[family]) return kept[family]; const clear = family === 'pane' || family === 'shard', defines = { ...DEFS[family] }; const m = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: clear, depthWrite: !clear, side: family === 'bucket' || clear ? THREE.DoubleSide : THREE.FrontSide, envMapIntensity: 1 }), from = m.userData.from = { value: 0 };
  const place = /* glsl */`
    part(); vec3 mP = position, mN = normal; shapeIt( mP, mN ); vO = mP; vN0 = mN; vU = vec4( aU, -9., 0. ); vQ = iQ; float mk = iT.w; vS = vec4( iS.xyz, mod( floor( mk / 32. ), 32. ) / 31. ); vA = iM; vTn = vec4( iT.rgb < vec3( 0. ) ? vec3( 1. ) : iT.rgb, mod( floor( iS.w / 8. ), 8. ) ); vB = vec4( mod( mk, 32. ) / 31., floor( mk / 1024. ) / 7., iP.w, abs( aE ) ); vD = iD; vec3 wN = qr( iQ, mN ), wP = qr( iQ, mP ) + iP.xyz; vWpos = wP; { float hb = floor( iS.w / 64. ); if ( hb > .5 ) { vU.z = ( mod( hb, 512. ) - 40. ) * .05 + wP.y - iP.y; vU.w = floor( hb / 512. ) * .25; } }`;      // SURFACE: metres above the ground and height of the eaves, for what stands in a wall or lies on a roof
  const pars = (clear ? '' : '') + 'varying vec3 vWpos; flat varying vec4 vD;\n' + VARY + VERT, frag = s => 'varying vec3 vWpos; flat varying vec4 vD;\n' + s;
  m.defines = { ...m.defines, ...defines }; m.extensions = { multiDraw: true }; m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, { uFrom: from }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + pars).replace('#include <beginnormal_vertex>', place.replace('iT.rgb < vec3( 0. ) ? vec3( 1. ) : iT.rgb', 'iT.r < 0. ? vec3( 1. ) : iT.rgb') + '\nvec3 objectNormal = wN;').replace('#include <begin_vertex>', 'vec3 transformed = wP;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + frag(clear ? PANE : FRAG)).replace('#include <map_fragment>', clear ? 'vec4 mxC = pane(); diffuseColor = mxC;' : 'diffuseColor.rgb = matter();').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mxRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mxMetal;').replace('#include <normal_fragment_maps>', 'normal = normalize( ( viewMatrix * vec4( qr( vQ, mxN ), 0. ) ).xyz ) * ( gl_FrontFacing ? 1. : ' + (clear || family === 'bucket' ? '-1.' : '1.') + ' );').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += mxGlow;').replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= mxOcc; reflectedLight.indirectSpecular *= mxOcc;'); if (family === 'log') s.fragmentShader = 'uniform float uMove;\n' + s.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a = uMove > .5 ? .375 : 1.;');      // WOODS: .375 in alpha: gfx shows it at once instead of averaging it with where it was
  }; m.customProgramCacheKey = () => 'matter-' + family;
  const d = new THREE.MeshDepthMaterial({ side: family === 'sheet' || family === 'bucket' ? THREE.DoubleSide : THREE.FrontSide }); d.defines = { ...d.defines, ...defines }; d.extensions = { multiDraw: true }; d.onBeforeCompile = s => { Object.assign(s.uniforms, U, { uFrom: from }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT).replace('#include <begin_vertex>', 'part(); vec3 mP = position, mN = normal; shapeIt( mP, mN ); vec3 transformed = qr( iQ, mP ) + iP.xyz;'); }; d.customProgramCacheKey = () => 'matter-shade-' + family;
  return kept[family] = [m, clear ? null : d];
}
// Fetch the scanned surfaces. level 2 keeps them at full size, less than that at half.
export async function loadLook(renderer, level = 2, gfx = null) {
  const at = p => new URL('../../assets/matter/' + p, import.meta.url).href, aniso = Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() || 4);
  const whole = [], cut = async files => (await Promise.all(files.map(async ([f, n]) => { const im = await createImageBitmap(await (await fetch(at(f))).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), w = im.width; whole.push(im); return Array.from({ length: n }, (_, i) => () => createImageBitmap(im, 0, i * w, w, w, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' })); }))).flat();
  const strip = async (files, s, srgb) => {
    if (gfx?.textureStack) { const t = gfx.textureStack(await cut(files), { kind: srgb ? 'colour' : 'mask', size: s, aniso, name: 'matter ' + files[0][0] }); await t.ready; return t; }      // packed on the chip: a quarter of the memory
    const d = new Uint8Array(s * s * 4 * NL); let k = 0; for (const [f, n] of files) { const im = await createImageBitmap(await (await fetch(at(f))).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), c = new OffscreenCanvas(s, s), g = c.getContext('2d', { willReadFrequently: true }), w = im.width; for (let i = 0; i < n; i++, k++) { g.drawImage(im, 0, i * w, w, w, 0, 0, s, s); const px = g.getImageData(0, 0, s, s).data, row = s * 4; for (let y = 0; y < s; y++) d.set(px.subarray((s - 1 - y) * row, (s - y) * row), (k * s + y) * row); await 0; } im.close?.(); }
    const t = new THREE.DataArrayTexture(d, s, s, NL); t.format = THREE.RGBAFormat; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; t.onUpdate = () => { t.source.data.data = null; t.onUpdate = null; }; return t;
  };
  const [c, n, s] = await Promise.all([strip([['colour0.webp', HALF], ['colour1.webp', NL - HALF]], /* CONSOLE: */ bigSize('matter/colour0.webp') || (level > 1 ? 1024 : 512), true), strip([['normal.webp', NL]], bigSize('matter/normal.webp') || (level > 0 ? 512 : 256), false), strip([['surface.webp', NL]], bigSize('matter/surface.webp') || (level > 0 ? 512 : 256), false)]); U.uCol.value = c; U.uNor.value = n; U.uSur.value = s; for (const im of whole) im.close?.();
}
