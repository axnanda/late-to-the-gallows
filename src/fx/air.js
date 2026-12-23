// EFFECTS: what is always in the air and is seen only when the light is right: dust, seeds and silk in a low sun, and rain where it lands. No JavaScript for each bit: its place is a formula of its number and the time.
//   air = createAir(ctx, E); air.update(dt) once a picture (gfx.first). air.kick(k): something has stirred the dust (a shot, a door, feet): ten times as much for five seconds
import * as THREE from 'three'; import { LEAF_C } from './recipes.js'; import { FIELD, HAZE } from '../gfx.glsl.js';
const SUN = /* glsl */`
uniform float hasSh; uniform mat4 shM[ 4 ]; uniform vec4 sunRect[ 2 ]; uniform highp sampler2DShadow sh0, sh1;
float sunAt( vec3 w ) { vec3 c = ( shM[ 0 ] * vec4( w, 1. ) ).xyz; if ( all( greaterThan( c.xy, sunRect[ 0 ].xy ) ) && all( lessThan( c.xy, sunRect[ 0 ].zw ) ) ) return textureLod( sh0, c, 0. ); c = ( shM[ 1 ] * vec4( w, 1. ) ).xyz; if ( all( greaterThan( c.xy, sunRect[ 1 ].xy ) ) && all( lessThan( c.xy, sunRect[ 1 ].zw ) ) ) return textureLod( sh1, c, 0. ); return 0.; }
`, LAMPS = /* glsl */`
uniform vec4 lLampP[ 6 ], lLampC[ 6 ], lLampD[ 6 ]; uniform float lLampN;
vec3 lampsAt( vec3 w, vec3 V, float side, float fwd ) { vec3 s = vec3( 0. ); for ( int i = 0; i < 6; i ++ ) { if ( float( i ) >= lLampN ) break; vec3 l = lLampP[ i ].xyz - w; float r2 = dot( l, l ), d = sqrt( r2 ); l /= max( d, 1e-3 ); float cone = lLampC[ i ].w > - 1.5 ? smoothstep( lLampC[ i ].w, lLampD[ i ].w, dot( - l, lLampD[ i ].xyz ) ) : 1.; s += lLampC[ i ].rgb * cone / max( r2, .2 ) * ( side + fwd * pow( max( dot( V, l ), 0. ), 16. ) ) * smoothstep( lLampP[ i ].w, lLampP[ i ].w * .6, d ); } return s; }
`;
// ---- motes. 1 to 3 cm/s, within 3.5 m. Light: the beam (sun and its shadows) x dot(view, sun) to the 24th; every fortieth is a seed or a hair of silk, larger, lit from any side a little
const MOTE_V = /* glsl */`
attribute vec4 aR; varying vec3 vC; varying vec3 vQ; uniform vec3 eye, drift, sunDir, sunCol; uniform float now, px, more; uniform vec4 lWet;
` + FIELD + SUN + LAMPS + /* glsl */`
void main() {
  gl_Position = vec4( 2., 2., 2., 1. ); vC = vec3( 0. ); vQ = vec3( position.xy, 0. ); float n = fract( aR.w * 47.3 ); if ( n > more ) return; bool seed = aR.w > .975; const float B = 7.;
  vec3 v = vec3( sin( aR.x * 40. ), cos( aR.y * 50. ) - ( seed ? 9. : .5 ), sin( aR.z * 60. ) ) * .012, p = mod( aR.xyz * B + v * now + drift * ( .6 + .4 * aR.y ) - eye, B ) - B * .5; p += .05 * sin( now * vec3( .31, .23, .27 ) + aR.zxy * 30. );
  float d = length( p ); if ( d < .3 || d > 3.5 ) return; vec3 V = p / d, w = eye + p; float c = max( dot( V, sunDir ), 0. ), f = pow( c, 24. ) * 1.25 + ( seed ? .06 : .0025 ); vec3 L = lampsAt( w, V, .004, .5 );
  if ( hasSh > .5 && f > .004 ) { vec4 q = fieldAt( w.xz ); if ( w.y > q.b ) L += sunCol * q.a * f * sunAt( w ); } if ( max( L.r, L.g ) < .01 ) return;
  float r = seed ? mix( .0016, .004, n ) : mix( .0003, .0009, fract( aR.w * 91.7 ) ), m = max( r, d * px * .62 ); vC = L * min( r * r / ( m * m ) * 6., 1. ) * smoothstep( .3, .8, d ) * smoothstep( 3.5, 2.4, d ) * ( seed ? .6 : 1. ); vQ.z = seed ? 1. : 0.;
  vec3 rx = vec3( viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0] ), ry = vec3( viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1] ); float a = aR.x * 6.28 + now * .4 * ( aR.y - .5 ); vec2 o = mat2( cos( a ), sin( a ), - sin( a ), cos( a ) ) * position.xy; gl_Position = projectionMatrix * viewMatrix * vec4( w + ( rx * o.x + ry * o.y ) * m * ( seed ? 1.8 : 1.3 ), 1. );
}`, MOTE_F = /* glsl */`
varying vec3 vC; varying vec3 vQ; void main() { float r = length( vQ.xy ); if ( r > 1. ) discard; float g = exp( - r * r * 3.5 ); if ( vQ.z > .5 ) { float t = atan( vQ.y, vQ.x ); g = g * .5 + .7 * pow( abs( cos( t * 3.5 ) ), 14. ) * ( 1. - r ); } vec3 c = vC * g; gl_FragColor = vec4( c, max( c.r, c.g ) > .08 ? .375 : 1. ); }`;      // .375: the smoothing lets it live (gfx.glsl.js, TAA)
// ---- rain that lands. A splash is there for one or two pictures (4 mm drops: the crown is highest after 12 ms, arXiv 2302.02728), 1 to 3 cm. Its place is looked up in the picture's own depth, so it falls on earth, roofs, cars, stones and shoulders alike
const RAIN_V = /* glsl */`
attribute vec4 aR; varying vec3 vC; varying vec2 vQ; varying float vA; uniform float tick, rain, px, open; uniform vec3 sunDir, sunCol, lAmb[ 12 ]; uniform highp sampler2D depthT; uniform vec2 zp;
` + FIELD + LAMPS + /* glsl */`
float lin_( float d ) {
#ifdef USE_REVERSED_DEPTH_BUFFER
  return zp.y / ( d + zp.x );
#else
  return zp.y / ( d * 2. - 1. + zp.x );
#endif
}
vec3 at_( vec2 uv ) { ivec2 S = textureSize( depthT, 0 ); float z = lin_( texelFetch( depthT, clamp( ivec2( uv * vec2( S ) ), ivec2( 0 ), S - 1 ), 0 ).r ); vec2 n = uv * 2. - 1.; vec3 v = vec3( ( n.x + projectionMatrix[2][0] ) * z / projectionMatrix[0][0], ( n.y + projectionMatrix[2][1] ) * z / projectionMatrix[1][1], - z ); return transpose( mat3( viewMatrix ) ) * v; }
void main() {
  gl_Position = vec4( 2., 2., 2., 1. ); vC = vec3( 0. ); vQ = position.xy; vA = 0.; vec4 r = fract( aR * vec4( 1., 1., 1., 1. ) + fract( floor( ( tick + aR.w * 2. ) * .5 ) * vec4( .7548777, .5698403, .8191725, .6710436 ) ) ); float old = mod( floor( tick + aR.w * 2. ), 2. );
  vec2 uv = r.xy; vec3 p = at_( uv ); float d = length( p ); if ( d < .5 || d > 16. ) return; vec2 e = vec2( 2.5 * px * 1.7, 0. ); vec3 a = at_( uv + e.xy ) - p, b = at_( uv + e.yx ) - p, N = cross( a, b ); float l = length( N ); if ( l < 1e-9 || max( length( a ), length( b ) ) > d * .12 ) return; N /= l; if ( dot( N, p ) > 0. ) N = - N; float up = N.y; if ( up < .25 ) return;
  // how many drops fell on the bit of ground that this number stands for: level metres x drops
  float area = 4. * d * d / ( projectionMatrix[0][0] * projectionMatrix[1][1] ) / COUNT * up / max( abs( dot( N, p / d ) ), .06 ); vec3 w = cameraPosition + p; vec4 f = fieldAt( w.xz ); float cover = f.r * ( 1. - smoothstep( 10., 20., w.y - f.b ) ); if ( r.z > area * 26. * rain * mix( 1., .45, cover ) * open ) return;
  float s = mix( .007, .020, aR.z * aR.z ) * ( old > .5 ? 1.5 : 1. ), m = max( s, d * px * .8 ); vA = min( s / m, 1. ) * ( old > .5 ? .15 : .28 ) * smoothstep( 16., 9., d ); vec2 cf = canopyField( f.rg, max( w.y - f.b, 0. ) ); vC = mix( lAmb[ 2 ], lAmb[ 8 ], cf.y ) * cf.x * .75 + lampsAt( w, p / d, .10, .5 ) + sunCol * f.a * ( 1. - cover ) * ( .03 + .4 * pow( max( dot( p / d, sunDir ), 0. ), 6. ) );
  vec3 rx = vec3( viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0] ); gl_Position = projectionMatrix * viewMatrix * vec4( w + rx * position.x * m * 1.3 + vec3( 0., 1., 0. ) * ( position.y * .5 + .42 ) * m * ( old > .5 ? .9 : 1.5 ), 1. ); vQ.x *= old > .5 ? 1. : 1.15; vA *= sign( vA ); vC *= 1.; vQ.y += old * 4.;
}`, RAIN_F = /* glsl */`
varying vec3 vC; varying vec2 vQ; varying float vA; void main() { bool old = vQ.y > 2.; float y = ( old ? vQ.y - 4. : vQ.y ) * .5 + .5, x = vQ.x, g; float wall = abs( abs( x ) - ( .30 + .45 * y ) ); g = old ? smoothstep( .35, .0, length( vec2( x * .45, ( y - .1 ) * 1.6 ) ) ) * .8 : smoothstep( .22, .03, wall ) * smoothstep( 1., .5, y ) + smoothstep( .5, .1, y ) * smoothstep( .6, .2, abs( x ) ) * .7; g += old ? smoothstep( .16, .05, length( vec2( abs( x ) - .55, y - .7 ) ) ) : smoothstep( .13, .04, length( vec2( abs( x ) - .85, y - .85 ) ) ); g = min( g, 1. ) * vA; if ( g < .02 ) discard; gl_FragColor = vec4( vC * g, g > .15 ? .25 : 1. ); }`;
export function createAir(ctx, E) {
  if (E.air) return E.air; const gfx = ctx.gfx, scene = ctx.scene || gfx.scene, S = gfx.shared, lod = ctx.quality?.level ?? 2, U = E.uniforms, v = q => ({ value: q }); let seed = 7; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const N = [0, 900, 2000, 5000][lod], M = [0, 700, 1300, 2600][lod], card = n => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aR', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 4 }, rnd), 4)); g.instanceCount = n; return g; };
  const own = { eye: v(new THREE.Vector3()), drift: v(new THREE.Vector3()), now: v(0), more: v(.1), tick: v(0), rain: v(0), open: v(1), px: v(.001) }, mk = (n, name, vs, fs, order, extra) => { const m = new THREE.ShaderMaterial({ name, uniforms: { ...U, ...S, ...own }, vertexShader: vs, fragmentShader: fs, defines: extra || {}, transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.ZeroFactor }); m.toneMapped = false; const o = new THREE.Mesh(card(n), m); o.name = name; o.frustumCulled = false; o.matrixAutoUpdate = false; o.renderOrder = order; o.visible = false; o.userData.noAO = true; scene.add(o); return o; };
  const motes = N ? mk(N, 'fx motes', MOTE_V, MOTE_F, 68) : null, drops = M ? mk(M, 'fx splashes', RAIN_V, RAIN_F, 69, { COUNT: M.toFixed(1) }) : null; if (motes) motes.onBeforeRender = E.matter.onBeforeRender; if (drops) drops.onBeforeRender = E.matter.onBeforeRender;
  let stirred = 0, blown = 0; const e = ctx.camera || gfx.camera, sun = gfx.sunDir, fwd = new THREE.Vector3(); for (const k of ['shot', 'explosion', 'step']) ctx.events?.on?.(k, q => { const p = q?.pos || q; if (p && Math.hypot((p.x ?? 1e9) - e.position.x, (p.z ?? 1e9) - e.position.z) < (k === 'explosion' ? 40 : 7)) A.kick(k === 'step' ? .12 : 1); });
  const A = E.air = { motes, drops, kick(k = 1) { stirred = Math.min(1, stirred + k); }, off: false,
    // leaves that a gust picks up: a few, low, where leaves lie, in front of the eye
    leaves(dt, wet) { const v = Math.hypot(E.wind.x, E.wind.z), k = v * (1 - .85 * wet); if (k < .7 || !E.leaf) return; blown += dt * Math.min(5, k * 1.5) * (.35 + .65 * Math.max(0, Math.sin(own.now.value * .37) + Math.sin(own.now.value * .83 + 2)) ** 2); while (blown > 1) { blown--; e.getWorldDirection(fwd); const a = Math.atan2(fwd.x, fwd.z) + (Math.random() - .5) * 1.5, d = 3 + 15 * Math.random(), x = e.position.x + Math.sin(a) * d, z = e.position.z + Math.cos(a) * d; if ((ctx.terrain?.surface?.(x, z) ?? '') !== 'leaves') continue; const y = ctx.terrain.height(x, z); if (Math.abs(y - e.position.y) > 9) continue; for (let i = 0; i < 1 + Math.random() * 2; i++) E.put(E.LEAF, x + (Math.random() - .5) * .8, y + .03, z + (Math.random() - .5) * .8, { r: .019 + Math.random() * .021, life: 1.6 + Math.random() * 2.2, c: LEAF_C[Math.random() * LEAF_C.length | 0], vary: .4, vx: E.wind.x * (.8 + Math.random()), vy: .5 + Math.random() * 1.1, vz: E.wind.z * (.8 + Math.random()), g: 1.5, drag: 1.2, spin: 8, wind: 1.5, in: 0 }); } },
    update(dt) {
      const w = gfx.light_?.weather || {}, rain = w.rain || 0; own.now.value = (own.now.value + dt) % 1e4; own.eye.value.copy(e.position); own.drift.value.x += E.wind.x * dt * .35; own.drift.value.z += E.wind.z * dt * .35; stirred = Math.max(0, stirred - dt / 5); own.more.value = .10 + .90 * stirred + .15 * (w.wind || 0) * (1 - (S.lWet?.value?.x ?? 0)); own.rain.value = rain; if (dt > 0 && (gfx.view.shut || 1) < 1.7) A.leaves(dt, S.lWet?.value?.x ?? .3); own.tick.value = (own.tick.value + (dt > 0 ? 1 : 0)) % 4096;
      own.open.value = (gfx.view.shut || 1) > 1.7 ? .15 : 1; const L = gfx.renderer?.getDrawingBufferSize ? (gfx.stats().height || 700) : 700; own.px.value = 2 * Math.tan(e.fov * Math.PI / 360) / L; if (drops) drops.visible = !A.off && rain > .05 && !gfx.fast; if (motes) { e.getWorldDirection(fwd); const s = gfx.sunCol; motes.visible = !A.off && rain < .1 && (sun.y > -.01 && s.r + s.g > .6 && fwd.dot(sun) > .25 || (S.lLampN?.value || 0) > 0); }
    },
    dispose() { for (const o of [motes, drops]) if (o) { o.removeFromParent(); o.geometry.dispose(); o.material.dispose(); } E.air = null; } };
  return A;
}
