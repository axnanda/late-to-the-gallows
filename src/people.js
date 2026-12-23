// People: bodies, clothes, skin and the hands on their rifles. The moving skeleton lives in people-rig.js.
// Bodies: Microsoft Rocketbox (MIT), re-dressed by tools/people. One atlas and one draw call per person.
import * as THREE from 'three';
import { createRig, newPose, rigData, reshape, GAITS, clamp, HAND_POSES, handInfo, HANDS, gripSet, PALM } from './people-rig.js';
import { createWardrobe, OUTFIT, PRESETS, ZONES, ZONE_SETS, STAINS, operatorSlots, shapes, carry, carried, suit, mix } from './people-outfit.js';
import { SHAPE, tidy, plain, measure } from './people-shape.js';
import { createHeads } from './people-heads.js';
import { whoIs, CAST } from './people-cast.js';

const at = f => new URL('../assets/models/' + f, import.meta.url).href;
const LOOKS = { guard: 'guard', guard2: 'guard2', guard3: 'guard3', officer: 'officer' };
const HATTED = { beanie: 1, helmet: 1, rig: 1, boonie: 1 }, HANDTONE = { you: [.48, .255, .16], guard: [.36, .165, .09], officer: [.48, .216, .13] }; // skin as painted on hands and arms, linear
const PARAM = 57 * 16; // one extra "bone" carries mud, hidden head, wetness and a random number to the shader

// ---- geometry ----
function geometry(pack, buf, d) {
  const g = i => { const b = new THREE.BufferGeometry(); for (const k in at0) b.setAttribute(k, at0[k]); const [o, c] = d.index[i]; b.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, pack.base + o, c), 1)); b.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .9, 0), 1.3); return b; };
  const v = d.verts, P = new Int16Array(buf, pack.base + d.pos, v * 3), p = new Float32Array(v * 3), s = pack.scale / 32767; for (let i = 0; i < v * 3; i++) p[i] = P[i] * s + (i % 3 === 1 ? 1 : 0);
  const at0 = { position: new THREE.BufferAttribute(p, 3), normal: new THREE.BufferAttribute(new Int8Array(buf, pack.base + d.nor, v * 4), 4, true), uv: new THREE.BufferAttribute(new Uint16Array(buf, pack.base + d.uv, v * 2), 2, true), skinIndex: new THREE.BufferAttribute(new Uint8Array(buf, pack.base + d.si, v * 4), 4), skinWeight: new THREE.BufferAttribute(new Uint8Array(buf, pack.base + d.sw, v * 4), 4, true), part: new THREE.BufferAttribute(new Uint8Array(buf, pack.base + d.mask, v * 4), 4, true) };
  return [g(0), g(1), g(2)];
}
// Marks the loose pieces that lie wholly behind nose and lips: mouth, teeth, tongue, nostrils. A strap or a night glass is longer than that and stays.
function inside(geo, gone) { // what is left when the skin (gone) is taken off
  const P = geo.attributes.position.array, I = geo.index.array, n = P.length / 3, up = new Int32Array(n), f = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, at = new Map(), box = new Map(), out = new Uint8Array(n), near = i => P[i * 3 + 1] > 1.5; for (let i = 0; i < n; i++) { up[i] = i; if (!near(i)) continue; const k = Math.round(P[i * 3] * 1e4) + '_' + Math.round(P[i * 3 + 1] * 1e4) + '_' + Math.round(P[i * 3 + 2] * 1e4), r = at.get(k); if (r === undefined) at.set(k, i); else up[i] = f(r); }
  const left = new Uint8Array(n); for (let t = 0; t < I.length; t += 3) if (near(I[t]) && near(I[t + 1]) && near(I[t + 2]) && !(gone(I[t]) && gone(I[t + 1]) && gone(I[t + 2]))) { left[I[t]] = left[I[t + 1]] = left[I[t + 2]] = 1; const a = f(I[t]); up[f(I[t + 1])] = a; up[f(I[t + 2])] = a; }
  for (let i = 0; i < n; i++) if (left[i]) { const r = f(i); let b = box.get(r); if (!b) box.set(r, b = [9, 9, 9, -9, -9, -9]); for (let c = 0; c < 3; c++) { const v = P[i * 3 + c]; if (v < b[c]) b[c] = v; if (v > b[c + 3]) b[c + 3] = v; } }
  for (let i = 0; i < n; i++) if (left[i]) { const b = box.get(f(i)); if (b[0] > -.045 && b[3] < .045 && b[1] > 1.59 && b[4] < 1.652 && b[5] < -.045) out[i] = 1; } return out;
}
// The same shape without the bare skin of head and neck: another face goes there
function faceless(geo) {
  const A = geo.attributes, si = A.skinIndex.array, sw = A.skinWeight.array, pt = A.part.array, P = A.position.array, I = geo.index.array, gone = i => { let h = 0; for (let k = 0; k < 4; k++) { const b = si[i * 4 + k]; if (b === 4 || b === 5 || b > 21 && b < 27) h += sw[i * 4 + k]; } return h > 90 && P[i * 3 + 1] > 1.47 && (pt[i * 4] > 120 || pt[i * 4 + 1] > 200); }, out = [], old = inside(geo, gone); /* what lies inside the old face goes too: its teeth and tongue came out between the new lips */ for (let i = 0; i < I.length; i += 3) if (!old[I[i]] && !(gone(I[i]) && gone(I[i + 1]) && gone(I[i + 2]))) out.push(I[i], I[i + 1], I[i + 2]);
  const g = new THREE.BufferGeometry(); for (const k in A) g.setAttribute(k, A[k]); g.setIndex(new THREE.BufferAttribute(new Uint16Array(out), 1)); g.boundingSphere = geo.boundingSphere; return g;
}
// One round of curved subdivision, so fingers, shoulders and the wool cap lose their corners up close.
function smooth(geo) {
  const A = geo.attributes, v = A.position.count, I = geo.index.array, P = A.position.array, N = A.normal.array, key = new Map(), wn = new Float32Array(v * 3), rep = new Uint32Array(v);
  for (let i = 0; i < v; i++) { const k = Math.round(P[i * 3] * 2e4) + '_' + Math.round(P[i * 3 + 1] * 2e4) + '_' + Math.round(P[i * 3 + 2] * 2e4); let r = key.get(k); if (r === undefined) key.set(k, r = i); rep[i] = r; for (let c = 0; c < 3; c++) wn[r * 3 + c] += N[i * 4 + c] / 127; }
  for (let i = 0; i < v; i++) { const l = Math.hypot(wn[i * 3], wn[i * 3 + 1], wn[i * 3 + 2]) || 1; wn[i * 3] /= l; wn[i * 3 + 1] /= l; wn[i * 3 + 2] /= l; }
  const mid = new Map(), max = v + I.length, p = new Float32Array(max * 3), n = new Int8Array(max * 4), uv = new Uint16Array(max * 2), si = new Uint8Array(max * 4), sw = new Uint8Array(max * 4), pt = new Uint8Array(max * 4); p.set(P); n.set(N); uv.set(A.uv.array); si.set(A.skinIndex.array); sw.set(A.skinWeight.array); pt.set(A.part.array); let c = v; const out = [];
  const half = (a, b) => { if (a > b) { const t = a; a = b; b = t; } const k = a * 65536 + b; let m = mid.get(k); if (m !== undefined) return m; mid.set(k, m = c++); const ra = rep[a] * 3, rb = rep[b] * 3; let da = 0, db = 0; for (let j = 0; j < 3; j++) { const e = P[b * 3 + j] - P[a * 3 + j]; da += e * wn[ra + j]; db -= e * wn[rb + j]; }
    for (let j = 0; j < 3; j++) p[m * 3 + j] = (P[a * 3 + j] + P[b * 3 + j]) / 2 - (da * wn[ra + j] + db * wn[rb + j]) / 8; for (let j = 0; j < 4; j++) { n[m * 4 + j] = (N[a * 4 + j] + N[b * 4 + j]) / 2; pt[m * 4 + j] = (pt[a * 4 + j] + pt[b * 4 + j]) / 2; } for (let j = 0; j < 2; j++) uv[m * 2 + j] = (uv[a * 2 + j] + uv[b * 2 + j]) / 2;
    const w = {}; for (const q of [a, b]) for (let j = 0; j < 4; j++) if (sw[q * 4 + j]) w[si[q * 4 + j]] = (w[si[q * 4 + j]] || 0) + sw[q * 4 + j]; const e = Object.entries(w).sort((x, y) => y[1] - x[1]).slice(0, 4), t = e.reduce((x, y) => x + y[1], 0); let left = 255; for (let j = e.length - 1; j >= 0; j--) { const u = j ? Math.round(e[j][1] / t * 255) : left; left -= u; si[m * 4 + j] = +e[j][0]; sw[m * 4 + j] = u; } return m; };
  for (let i = 0; i < I.length; i += 3) { const a = I[i], b = I[i + 1], d = I[i + 2], x = half(a, b), y = half(b, d), z = half(d, a); out.push(a, x, z, x, b, y, z, y, d, x, y, z); }
  const g = new THREE.BufferGeometry(), S = (k, a, s, norm) => g.setAttribute(k, new THREE.BufferAttribute(a.slice(0, c * s), s, norm)); S('position', p, 3); S('normal', n, 4, true); S('uv', uv, 2, true); S('skinIndex', si, 4); S('skinWeight', sw, 4, true); S('part', pt, 4, true); g.setIndex(out); g.boundingSphere = geo.boundingSphere; return g;
}
// How many cloth-weave tiles fit across the atlas, so a thread is about the same size on everybody
function weave(geo) {
  const P = geo.attributes.position.array, U = geo.attributes.uv.array, I = geo.index.array; let a = 0, b = 0;
  for (let i = 0; i < I.length; i += 3) { const [x, y, z] = [I[i], I[i + 1], I[i + 2]], e = [0, 1, 2].map(k => P[y * 3 + k] - P[x * 3 + k]), f = [0, 1, 2].map(k => P[z * 3 + k] - P[x * 3 + k]); a += Math.hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]); b += Math.abs((U[y * 2] - U[x * 2]) * (U[z * 2 + 1] - U[x * 2 + 1]) - (U[y * 2 + 1] - U[x * 2 + 1]) * (U[z * 2] - U[x * 2])) / 65535 ** 2; }
  return Math.sqrt(a / b) / .075;
}

// ---- shading ----
// THIRD: vState.y below 0 = seen through: -share of the pixels that are left out (P.fade), and 2 more off = whoever stands right before the lens melts away (.75 to .45 m): the player's own body in the view from behind
const FADE = `
  float pDots = 0., pTick = floor( mod( vState.z * 60., 64. ) );      /* FILM: the dots move with every picture, also when he himself is only worked out every few pictures; else they stand still and he is a sieve */
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  pTick = directionalLightShadows[ 0 ].shadowRadius;
#endif
  if ( vState.y < 0. ) { float nr = step( 1.5, - vState.y ), fd = pDots = max( - vState.y - 2. * nr, nr * ( 1. - smoothstep( .42, .75, length( vViewPosition ) ) ) ); if ( fd > .004 && fract( 52.9829189 * fract( dot( gl_FragCoord.xy + 5.588238 * pTick, vec2( .06711056, .00583715 ) ) ) ) < fd ) discard; }
`;
function dress(m, detail, tiles, aspect, hand) {
  m.onBeforeCompile = s => {
    s.uniforms.detailTex = { value: detail }; s.uniforms.weave = { value: new THREE.Vector2(tiles * aspect, tiles) }; s.uniforms.handTone = { value: new THREE.Vector3(...hand) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 part; varying vec4 vPart; varying vec3 vRest; varying vec3 vRestN; varying vec4 vState; varying vec3 vTone;')
      .replace('#include <skinbase_vertex>', '#include <skinbase_vertex>\nvPart = part; vRest = position; vRestN = objectNormal; vState = getBoneMatrix( 57.0 )[ 0 ]; vTone = texelFetch( boneTexture, ivec2( 7, 14 ), 0 ).rgb;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        if ( vState.y > .5 ) { float hd = 0.; for ( int i = 0; i < 4; i ++ ) { float b = skinIndex[ i ]; if ( b == 5. || ( b > 21.5 && b < 26.5 ) ) hd += skinWeight[ i ]; } if ( hd > .3 || ( position.y > 1.545 ) ) transformed = vec3( 0., 1.5, .02 ); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_fragment>', FADE + '#include <clipping_planes_fragment>').replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  if ( pDots > .004 ) gl_FragColor.a = .625;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n#define SUN_BACK ( - pSss.r )\nvarying vec4 vPart; varying vec3 vRest; varying vec3 vRestN; varying vec4 vState; varying vec3 vTone; uniform sampler2D detailTex; uniform vec2 weave; uniform vec3 handTone; vec3 pSss; float pEye; float pSkin; vec3 pMudN; float pMud;')
      // skin scatters light: red reaches round into the shade first
      .replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;', 'vec3 irradiance = dotNL * directLight.color;\n\tfloat rawNL = dot( geometryNormal, directLight.direction );\n\tvec3 softNL = saturate( ( vec3( rawNL ) + pSss ) / ( ( 1. + pSss ) * ( 1. + pSss ) ) );')
        .replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseContribution );', 'reflectedLight.directDiffuse += softNL * directLight.color * BRDF_Lambert( material.diffuseContribution );'))
      .replace('#include <roughnessmap_fragment>', `vec4 pnt = texture2D( normalMap, vNormalMapUv );
#ifdef USE_ROUGHNESSMAP
	pnt.b = texture2D( roughnessMap, vRoughnessMapUv ).r;
#endif
        float roughnessFactor = pnt.b;
        pSkin = vPart.x; pEye = step( .9, vPart.y ); diffuseColor.rgb *= mix( vec3( 1. ), vTone, step( .5, pSkin ) * ( 1. - pEye ) );
        // under another face the old neck gives up its own paint: the colour of the new skin, with only a little of the old light and dark
        { float nk = step( .5, pSkin ) * smoothstep( 1.36, 1.42, vRest.y ) * ( 1. - smoothstep( .11, .15, abs( vRest.x ) ) ) * step( .004, abs( vTone.r - 1. ) + abs( vTone.g - 1. ) ); vec3 own = handTone * vTone; diffuseColor.rgb = mix( diffuseColor.rgb, own * ( .62 + .38 * clamp( dot( diffuseColor.rgb, vec3( .3, .59, .11 ) ) / dot( own, vec3( .3, .59, .11 ) ), .3, 1.5 ) ), nk * .85 ); }
        vec3 rn = abs( normalize( vRestN ) ); rn = rn * rn * rn; rn /= rn.x + rn.y + rn.z;
        vec3 q = vRest * 1.9 + vState.w * 7.; vec3 m1 = texture2D( detailTex, q.zy ).rgb * rn.x + texture2D( detailTex, q.xz ).rgb * rn.y + texture2D( detailTex, q.xy ).rgb * rn.z; vec3 r = vRest * 7.3 + vState.w; vec3 m2 = texture2D( detailTex, r.zy ).rgb * rn.x + texture2D( detailTex, r.xz ).rgb * rn.y + texture2D( detailTex, r.xy ).rgb * rn.z;
        float mh = m1.b * .62 + m2.b * .38, cloth = 1. - max( pSkin, pEye );
        // road dust on the boots and shins, a little everywhere
        float dust = cloth * ( .5 * smoothstep( .55, .0, vRest.y ) + .10 ) * smoothstep( .34, .66, mh ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .215, .172, .125 ), dust * .5 ); if ( vState.w > 1.5 ) diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .045, .042, .026 ) * ( .6 + mh * .8 ), cloth * .85 ); roughnessFactor = mix( roughnessFactor, .95, dust );
        // mud: smeared on by hand, thick in patches, thin at the edges, never in the eyes
        float amount = vState.x * ( 1. - pEye ), cover = smoothstep( .0, .13, mh - ( 1. - pow( amount, 1.35 ) * 1.12 ) * .78 - .02 + .1 * amount ), thin = smoothstep( -.16, .05, mh - ( 1. - pow( amount, 1.35 ) * 1.12 ) * .78 ); pMud = cover * amount;
        vec3 wetMud = mix( vec3( .016, .0115, .0075 ), vec3( .056, .041, .027 ), smoothstep( .35, .75, m2.b ) ); diffuseColor.rgb *= mix( vec3( 1. ), vec3( .52, .47, .41 ), thin * amount ); diffuseColor.rgb = mix( diffuseColor.rgb, wetMud, cover * .93 ); roughnessFactor = mix( roughnessFactor, mix( .8, .42, smoothstep( .45, .7, mh ) ), max( cover, thin * amount * .4 ) );
        pSss = mix( vec3( .05, .04, .035 ), vec3( .27, .115, .065 ), pSkin * ( 1. - pMud * .8 ) ) ;`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = cloth * smoothstep( .42, .3, pnt.b ) * step( .5, 1. - vPart.z * 255. / 5. + .1 ) * .75 * ( 1. - pMud );\n if ( pEye > .5 ) { roughnessFactor = .09; }')
      .replace('#include <normal_fragment_maps>', `vec3 mapN = vec3( pnt.xy * 2. - 1., 0. ); mapN.y = - mapN.y; mapN.xy *= 1. - pMud * .55;
        vec2 wv = texture2D( detailTex, vNormalMapUv * weave ).rg * 2. - 1.; mapN.xy += vec2( wv.x, - wv.y ) * cloth * ( 1. - pMud ) * .34 * step( vPart.z * 255., 1.5 ) ;
        mapN.z = sqrt( max( .04, 1. - dot( mapN.xy, mapN.xy ) ) ); normal = normalize( tbn * mapN );
        if ( pMud > .01 ) { vec3 dx = dFdx( vViewPosition ), dy = dFdy( vViewPosition ), a = cross( dy, normal ), b = cross( normal, dx ); float hh = ( m1.b * .5 + m2.b ) * .006 * pMud, det = dot( dx, a ); normal = normalize( abs( det ) * normal + sign( det ) * ( dFdx( hh ) * a + dFdy( hh ) * b ) ); }
        // loose fibres catch the light at the edge of wool and cotton
        { float rim = 1. - saturate( dot( normal, normalize( vViewPosition ) ) ); diffuseColor.rgb *= ( 1. + cloth * ( 1. - pMud ) * .4 * rim * rim * rim ) * mix( 1., .74, cloth * ( 1. - pMud ) ) * mix( 1., .72, pEye ) * mix( vec3( 1. ), vec3( .9, .84, .8 ), pSkin * ( 1. - pMud ) ); }`)
      // dry cloth hardly shines, and the lashes keep most of the sky out of the eyes
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n{ float sp = mix( 1., .38, cloth * ( 1. - pMud ) * ( 1. - metalnessFactor ) ) * mix( 1., .5, pEye ); material.specularColor *= sp; material.specularColorBlended *= sp; material.specularF90 *= sp; }');
  };
  m.customProgramCacheKey = () => 'people'; return m;
}

// The player's cloth and skin: the same mud, dust and skin light as everybody, plus a real weave per fabric (an array of small tiles) and stains by zone.
const HERO_VERT = `
  attribute vec4 part; varying vec4 vPart; varying vec3 vRest; varying vec3 vRestN; varying vec4 vState; varying vec4 vStain;
  vec4 stainAt( int i ) { int j = 232 + i; return texelFetch( boneTexture, ivec2( j % 16, j / 16 ), 0 ); }
  vec4 stains( vec3 p ) {
    float ax = abs( p.x ), s = step( 0., p.x ); int k = int( s + .5 );
    vec4 body = mix( stainAt( 2 ), stainAt( 1 ), smoothstep( 1.14, 1.22, p.y ) ); body = mix( body, stainAt( 3 ), smoothstep( .0, .05, p.z ) ); body = mix( body, stainAt( 0 ), smoothstep( 1.49, 1.54, p.y ) );
    vec4 leg = mix( stainAt( 12 + k ), stainAt( 10 + k ), smoothstep( .42, .52, p.y ) ); body = mix( leg, body, smoothstep( .84, .94, p.y ) );
    vec4 arm = mix( stainAt( 4 + k ), stainAt( 6 + k ), smoothstep( .38, .44, ax ) ); arm = mix( arm, stainAt( 8 + k ), smoothstep( .555, .585, ax ) );
    return mix( body, arm, smoothstep( .19, .25, ax ) * smoothstep( .8, .9, p.y ) );
  }`;
// head: the same for faces, with hair in layers, strand planes, eyes and thin flesh; its picture place comes with the bones (texels 229 and 230)
const FACE = {
  uv: `#include <uv_vertex>
  { vec4 cell = texelFetch( boneTexture, ivec2( part.y > .86 && part.y < .9 ? 6 : 5, 14 ), 0 ); vFace = uv; vec2 cu = cell.xy + uv * cell.zw; vMapUv = cu; vNormalMapUv = cu;
#ifdef USE_ROUGHNESSMAP
  vRoughnessMapUv = cu;
#endif
  }`,
  map: `#include <map_fragment>
  { float up = diffuseColor.a, kind = vPart.y * 255.; diffuseColor.a = 1.; pHair = 0.; pGlass = 0.;
    if ( kind > 45. && kind < 190. ) { float lift = ( kind - 40. ) / 140., st = texture2D( detailTex, vFace * vec2( 21., 24. ) + vState.w ).b * .6 + texture2D( detailTex, vFace * vec2( 47., 51. ) ).b * .4; if ( up * ( .62 + .8 * st ) < lift * .93 + .05 ) discard; pHair = 1.; diffuseColor.rgb *= mix( .62, 1.16, lift ) * ( .8 + .4 * st ); }
    else if ( kind > 203. && kind < 219. ) { pHair = 1.; pGlass = kind < 210. ? .34 : .05; diffuseColor.rgb = vec3( kind < 210. ? .016 : .006 ); }
    else if ( kind > 190. && kind < 229. ) { if ( up < .36 ) discard; pHair = 1.; } }`,
};
function hero(m, detail, env, isHead) {
  m.onBeforeCompile = s => {
    s.uniforms.detailTex = env; s.uniforms.weaveTex = detail; const old = THREE.ShaderChunk.lights_physical_pars_fragment;
    s.vertexShader = s.vertexShader.replace('#include <skinning_pars_vertex>', '#include <skinning_pars_vertex>' + HERO_VERT)
      .replace('#include <skinbase_vertex>', '#include <skinbase_vertex>\nvPart = part; vRest = position; vRestN = objectNormal; vState = getBoneMatrix( 57.0 )[ 0 ]; vStain = stains( position );' + (isHead ? '' : ' vTone = texelFetch( boneTexture, ivec2( 7, 14 ), 0 );'));
    if (isHead) s.vertexShader = s.vertexShader.replace('#include <uv_vertex>', FACE.uv).replace('#include <common>', '#include <common>\nvarying vec2 vFace;'); else s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec4 vTone;');
    if (isHead) s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', FACE.map).replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ?', '( gl_FrontFacing || pHair > .5 ) ?')); // strands are lit like a round head from both sides
    s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_fragment>', FADE + '#include <clipping_planes_fragment>').replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  if ( pDots > .004 ) gl_FragColor.a = .625;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n#define SUN_BACK ( pThin > .01 ? - 1. : - pSss.r )\nfloat pThin = 0.;\nprecision highp sampler2DArray;\nvarying vec4 vPart; varying vec3 vRest; varying vec3 vRestN; varying vec4 vState; varying vec4 vStain; uniform sampler2D detailTex; uniform sampler2DArray weaveTex;' + (isHead ? ' varying vec2 vFace;' : ' varying vec4 vTone;') + ' float pHair, pGlass; vec3 pSss; float pEye; float pSkin; float pMud; float pBlood; vec3 pWeave;')
      .replace('#include <lights_physical_pars_fragment>', old.replace('vec3 irradiance = dotNL * directLight.color;', 'vec3 irradiance = dotNL * directLight.color;\n\tfloat rawNL = dot( geometryNormal, directLight.direction );\n\tvec3 softNL = saturate( ( vec3( rawNL ) + pSss ) / ( ( 1. + pSss ) * ( 1. + pSss ) ) );\n\tsoftNL += pThin * saturate( - rawNL ) * vec3( .50, .10, .035 );      /* FILM: ears, nostrils and fingers against the sun: it comes through them, red */')
        .replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseContribution );', 'reflectedLight.directDiffuse += softNL * directLight.color * BRDF_Lambert( material.diffuseContribution );'))
      .replace('#include <roughnessmap_fragment>', `vec4 pnt = texture2D( normalMap, vNormalMapUv );
#ifdef USE_ROUGHNESSMAP
	pnt.b = texture2D( roughnessMap, vRoughnessMapUv ).r;
#endif
        float roughnessFactor = pnt.b; pSkin = vPart.x; pEye = step( .9, vPart.y );${ isHead ? ' pSkin *= 1. - pHair;' : ' pHair = 0.; if ( pSkin > .5 ) { float palm = smoothstep( .53, .44, diffuseColor.g / max( diffuseColor.r, .02 ) ); diffuseColor.rgb *= mix( vTone.rgb, max( vTone.rgb, vec3( .62, .52, .46 ) ), palm * .7 ); }' } vec3 rn = abs( normalize( vRestN ) ); rn = rn * rn * rn; rn /= rn.x + rn.y + rn.z;
        // one weave tile is 13.5 cm of cloth; part.w is how many texels a metre has here
        ${ isHead ? 'pWeave = texture( weaveTex, vec3( vFace * vec2( 3.1, 3.6 ), 7. ) ).rgb; pWeave = mix( pWeave, vec3( .5 ), pHair );' : 'pWeave = texture( weaveTex, vec3( vNormalMapUv * ( 4096. / max( vPart.w * 5100., 20. ) / .135 ), floor( vPart.z * 255. + .5 ) ) ).rgb;' } pWeave.xy = pWeave.xy * 2. - 1.; diffuseColor.rgb *= mix( 1., pWeave.z * 2., ( 1. - pEye ) * mix( .55, .3, pSkin ) );
        vec3 q = vRest * 1.9 + vState.w * 7.; vec3 m1 = texture2D( detailTex, q.zy ).rgb * rn.x + texture2D( detailTex, q.xz ).rgb * rn.y + texture2D( detailTex, q.xy ).rgb * rn.z; vec3 r = vRest * 7.3 + vState.w; vec3 m2 = texture2D( detailTex, r.zy ).rgb * rn.x + texture2D( detailTex, r.xz ).rgb * rn.y + texture2D( detailTex, r.xy ).rgb * rn.z;
        float mh = m1.b * .62 + m2.b * .38, cloth = 1. - max( max( pSkin, pEye ), pHair );${ isHead ? '' : ' if ( pSkin > .5 && vTone.w > .01 ) { float spot = smoothstep( .60, .70, m2.b ) * smoothstep( .42, .6, m1.b ); diffuseColor.rgb *= mix( vec3( 1. ), vec3( .80, .72, .66 ), spot * vTone.w ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( dot( diffuseColor.rgb, vec3( .3, .59, .11 ) ) ) * vec3( 1.12, .97, .90 ), .30 * vTone.w ); }' }
        // where a sleeve was torn off (part.y about .24; a collar is .39): grey undershirt, a dark frayed edge
        if ( ${ isHead ? 'false' : 'vPart.y > .02 && vPart.y < .3' } ) { float ty = vPart.y + ( m2.b - .5 ) * .16, torn = smoothstep( .125, .14, ty ); diffuseColor.rgb = mix( diffuseColor.rgb * ( 1. - .5 * smoothstep( .06, .12, ty ) ), vec3( .155, .152, .142 ) * ( .55 + .9 * pWeave.z ), torn ); roughnessFactor = mix( roughnessFactor, .92, torn ); }
        ${ isHead ? '' : '{ float lum = dot( diffuseColor.rgb, vec3( .25, .62, .13 ) ); diffuseColor.rgb = mix( diffuseColor.rgb, mix( vec3( lum ), diffuseColor.rgb, .64 ) * vec3( .72, .72, .73 ), cloth ); }' } // real work clothes are darker and greyer than their pictures
        float dust = cloth * ( .42 * smoothstep( .5, .0, vRest.y ) + .05 ) * smoothstep( .34, .66, mh ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .215, .172, .125 ), dust * .5 ); if ( vState.w > 1.5 ) diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .045, .042, .026 ) * ( .6 + mh * .8 ), cloth * .85 ); roughnessFactor = mix( roughnessFactor, .95, dust );
        // wet cloth is dark and a little shiny
        float wet = saturate( vStain.z ) * ( 1. - pEye ); diffuseColor.rgb *= mix( 1., mix( .55, .85, pSkin ), wet ); roughnessFactor = mix( roughnessFactor, mix( .5, .3, pSkin ), wet * .8 );
        float soot = saturate( vStain.w ) * smoothstep( .75 - vStain.w * .7, 1.05 - vStain.w * .6, mh + m2.b * .3 ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .018, .017, .016 ), soot * .8 * ( 1. - pEye ) );
        float amount = max( vState.x, saturate( vStain.y ) ) * ( 1. - pEye ), cover = smoothstep( .0, .13, mh - ( 1. - pow( amount, 1.35 ) * 1.12 ) * .78 - .02 + .1 * amount ), thin = smoothstep( -.16, .05, mh - ( 1. - pow( amount, 1.35 ) * 1.12 ) * .78 ); pMud = cover * amount;
        vec3 wetMud = mix( vec3( .016, .0115, .0075 ), vec3( .056, .041, .027 ), smoothstep( .35, .75, m2.b ) ); diffuseColor.rgb *= mix( vec3( 1. ), vec3( .52, .47, .41 ), thin * amount ); diffuseColor.rgb = mix( diffuseColor.rgb, wetMud, cover * .93 ); roughnessFactor = mix( roughnessFactor, mix( .8, .42, smoothstep( .45, .7, mh ) ), max( cover, thin * amount * .4 ) );
        // blood soaks into cloth in blots with a darker rim, and lies wet on skin and leather
        { float b = saturate( vStain.x ) * ( 1. - pEye ), bh = m1.r * .22 + m1.b * .48 + m2.b * .30, e = bh - ( .72 - .43 * pow( b + .001, .8 ) ); float core = smoothstep( .0, .06, e ), rim = core * ( 1. - smoothstep( .05, .16, e ) ), smear = smoothstep( -.14, .02, e ) * .35; pBlood = max( core, smear ) * step( .004, b ); vec3 bc = mix( vec3( .105, .0065, .0045 ), vec3( .022, .0034, .0028 ), cloth * .9 ); bc *= 1. - .45 * rim; float thick = smoothstep( .02, .34, e + m2.r * .10 - .05 ); bc = mix( diffuseColor.rgb * mix( vec3( .30, .028, .021 ), vec3( .28, .080, .066 ), cloth ), bc, mix( .25, .55, cloth ) + mix( .70, .40, cloth ) * thick ); diffuseColor.rgb = mix( diffuseColor.rgb, bc, pBlood * mix( .96, .92, cloth ) ); roughnessFactor = mix( roughnessFactor, mix( .46 - .20 * thick, .66, cloth ), pBlood * .85 ); }
        // light under the skin: red goes a little way round into the shade, and through ears and the wings of the nose
        pSss = mix( vec3( .05, .04, .035 ), vec3( .27, .115, .065 ), pSkin * ( 1. - pMud * .8 ) );${ isHead ? ' pThin = vPart.w * pSkin * ( 1. - pMud ); pSss += vec3( .30, .08, .03 ) * pThin; pSss = mix( pSss, vec3( .22, .20, .18 ), pHair );' : ' pThin = .34 * smoothstep( .990, .955, vRest.y ) * step( .5, abs( vRest.x ) ) * pSkin * ( 1. - pMud );' }
        ${ isHead ? 'if ( pEye > .5 ) { vec2 e = ( vFace - vec2( .064, .938 ) ) / .12; diffuseColor.rgb *= mix( .34, 1., smoothstep( -.40, -.10, e.y + .25 * e.x * e.x ) ) * mix( .55, 1., smoothstep( .47, .30, length( e ) ) ); }' : '' }`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = cloth * smoothstep( .42, .3, pnt.b ) * .75 * ( 1. - pMud ) * ( 1. - pBlood );\n if ( pEye > .5 ) { roughnessFactor = .06; }' + (isHead ? ' if ( pGlass > 0. ) roughnessFactor = pGlass;' : ''))
      .replace('#include <normal_fragment_maps>', `vec3 mapN = vec3( pnt.xy * 2. - 1., 0. ); mapN.xy *= 1. - pMud * .55; mapN.xy += pWeave.xy * ( 1. - pEye ) * ( 1. - pMud * .9 ) * mix( .85, .6, pSkin );
        ${ isHead ? '' : 'mapN.xy *= 1. + pSkin * vTone.w * .9;' } mapN.z = sqrt( max( .04, 1. - dot( mapN.xy, mapN.xy ) ) ); ${ isHead ? 'if ( pEye > .5 ) { vec2 e = ( vFace - vec2( .064, .938 ) ) / .12; float er = length( e ); mapN = vec3( e * 1.15 * ( 1. - smoothstep( .28, .36, er ) ), 1. ); }' : '' } normal = normalize( tbn * mapN );
        if ( pMud > .01 ) { vec3 dx = dFdx( vViewPosition ), dy = dFdy( vViewPosition ), a = cross( dy, normal ), b = cross( normal, dx ); float hh = ( m1.b * .5 + m2.b ) * .006 * pMud, det = dot( dx, a ); normal = normalize( abs( det ) * normal + sign( det ) * ( dFdx( hh ) * a + dFdy( hh ) * b ) ); }
        { float rim = 1. - saturate( dot( normal, normalize( vViewPosition ) ) ); diffuseColor.rgb *= ( 1. + cloth * ( 1. - pMud ) * .4 * rim * rim * rim ) * ${ isHead ? '1.' : 'mix( 1., .72, pEye ) * mix( vec3( 1. ), vec3( .95, .9, .87 ), pSkin * ( 1. - pMud ) )' }; }`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n{ float sp = mix( 1., .42, cloth * ( 1. - pMud ) * ( 1. - metalnessFactor ) * ( 1. - pBlood ) * smoothstep( .5, .8, roughnessFactor ) ) * mix( 1., ${ isHead ? '.9' : '.5' }, pEye ) * mix( 1., .72, pSkin ) * mix( 1., .55, pHair${ isHead ? ' * step( pGlass, 0. )' : '' } ); material.specularColor *= sp; material.specularColorBlended *= sp; material.specularF90 *= sp; }`);
  };
  m.customProgramCacheKey = () => isHead ? 'people-head' : 'people-hero'; return m;
}

// Stands in until the clothes are there: the same kinds of data, or the shader would be built a second time when they come
const none = []; function nobody(k = 0) { if (none[k]) return none[k]; const g = none[k] = new THREE.BufferGeometry(); for (const [n, s, T, u] of [['position', 3, Float32Array], ['normal', k ? 3 : 4, k ? Float32Array : Int8Array, !k], ['uv', 2, k ? Float32Array : Uint16Array, !k], ['skinIndex', 4, Uint8Array], ['skinWeight', 4, Uint8Array, true], k ? ['tint', 4, Float32Array] : ['part', 4, Uint8Array, true], ...k ? [['root', 3, Float32Array]] : []]) g.setAttribute(n, new THREE.BufferAttribute(new T(s * 3), s, !!u)); g.setIndex([0, 1, 2]); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .9, 0), 1.35); return g; }
// two shapes as one, just what the strips need
function both(a, b) { const g = new THREE.BufferGeometry(), n = a.attributes.position.count; for (const [k, s] of [['position', 3], ['normal', 4], ['skinIndex', 4], ['skinWeight', 4]]) { const x = a.attributes[k].array, y = b.attributes[k].array, o = new x.constructor(x.length + y.length); o.set(x); o.set(y, x.length); g.setAttribute(k, new THREE.BufferAttribute(o, s, k === 'normal' || k === 'skinWeight')); } const I = a.index.array, J = b.index.array, o = new Uint32Array(I.length + J.length); o.set(I); for (let i = 0; i < J.length; i++) o[I.length + i] = J[i] + n; g.setIndex(new THREE.BufferAttribute(o, 1)); g.boundingSphere = a.boundingSphere; return g; }
// ---- ghillie: strips of burlap and leaves sewn over the clothes ----
function ghillieGeometry(geo) {
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, A = geo.attributes, P = A.position.array, N = A.normal.array, I = geo.index.array, cum = []; let total = 0;
  const keep = (x, y, z) => !(y > 1.56 && z < -.03) && !(y > 1.74) ? (y > 1.0 ? 1 : y > .35 ? .55 : .15) * (Math.abs(x) > .56 ? 0 : 1) * (z > 0 ? 1.25 : .8) : y > 1.70 ? 1.4 : 0;
  for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3], e = [0, 1, 2].map(k => P[b + k] - P[a + k]), f = [0, 1, 2].map(k => P[c + k] - P[a + k]); total += Math.hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]) * keep((P[a] + P[b] + P[c]) / 3, (P[a + 1] + P[b + 1] + P[c + 1]) / 3, (P[a + 2] + P[b + 2] + P[c + 2]) / 3); cum.push(total); }
  const p = [], n = [], uv = [], si = [], sw = [], tint = [], root = [], idx = [];
  for (let k = 0; k < 1500; k++) { const r = rnd() * total; let lo = 0, hi = cum.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < r) lo = m + 1; else hi = m; }
    let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const vs = [I[lo * 3], I[lo * 3 + 1], I[lo * 3 + 2]], w = [1 - u - v, u, v], pos = [0, 0, 0], nor = [0, 0, 0]; for (let q = 0; q < 3; q++) for (let j = 0; j < 3; j++) { pos[j] += P[vs[q] * 3 + j] * w[q]; nor[j] += N[vs[q] * 4 + j] / 127 * w[q]; }
    const near = vs[w.indexOf(Math.max(...w))], leaf = rnd() < .3, L = (leaf ? .07 + rnd() * .06 : .12 + rnd() * .2) * (Math.abs(pos[0]) > .40 ? .6 : 1), wd = leaf ? L * .5 : .016 + rnd() * .022, l = Math.hypot(...nor) || 1; nor.forEach((x, j) => nor[j] = x / l);
    const down = [nor[0] * .35 + (rnd() - .5) * .7, -1, nor[2] * .35 + (rnd() - .5) * .7], dl = Math.hypot(...down); down.forEach((x, j) => down[j] = x / dl); const side = [down[1] * nor[2] - down[2] * nor[1], down[2] * nor[0] - down[0] * nor[2], down[0] * nor[1] - down[1] * nor[0]], sl = Math.hypot(...side) || 1, tw = (rnd() - .5) * 1.6; for (let j = 0; j < 3; j++) side[j] = side[j] / sl * Math.cos(tw) + nor[j] * Math.sin(tw);
    const own = pos[1] > 1.44 || pos[1] > 1.02 && pos[2] < -.02 && Math.abs(pos[0]) < .27 ? 2 : 0, cell = leaf ? 4 + Math.floor(rnd() * 4) : Math.floor(rnd() * 4), u0 = (cell % 4) / 4 + .004, v0 = cell > 3 ? .5 : 0, b0 = p.length / 3, segs = leaf ? 1 : 3, t = .65 + rnd() * .55, bow = .012 + rnd() * .03;
    for (let s = 0; s <= segs; s++) { const f = s / segs, out = .006 + bow * Math.sin(f * 2.4) + (leaf ? f * .03 : 0); for (const m of [-1, 1]) { for (let j = 0; j < 3; j++) p.push(pos[j] + down[j] * L * f + nor[j] * out + side[j] * m * wd); n.push(nor[0] * .8 + side[0] * m * .3, nor[1] * .8 + .25, nor[2] * .8 + side[2] * m * .3); uv.push(u0 + (m > 0 ? .242 : 0), v0 + f * .49 + .005); for (let j = 0; j < 4; j++) { si.push(A.skinIndex.array[near * 4 + j]); sw.push(A.skinWeight.array[near * 4 + j]); } tint.push(t, leaf ? 1 : 0, f, rnd() + own); root.push(...pos); } if (s) { const b = b0 + s * 2; idx.push(b - 2, b - 1, b, b, b - 1, b + 1); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2)); g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(si), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(sw), 4, true)); g.setAttribute('tint', new THREE.BufferAttribute(new Float32Array(tint), 4)); g.setAttribute('root', new THREE.BufferAttribute(new Float32Array(root), 3)); g.setIndex(idx); g.boundingSphere = geo.boundingSphere; return g;
}

export function createPeople(ctx) {
  const lib = {}, made = new Set(), env = { /* JOINS (PLAYER 12:36): feet stand on boards, lofts and towers too, not on the soil under them */ ground: (x, z, y) => { const g = ctx.terrain ? ctx.terrain.height(x, z) : 0; return y === undefined ? g : Math.max(g, ctx.site?.floor?.(x, z, y + .5) ?? -1e9, ctx.places?.floor?.(x, z, y + .5) ?? -1e9); } }; let pack = null, D = null, buf = null, detailTex = null, ghillie = null; const detailU = { value: null }, high = !(ctx.quality?.level < 1 || ctx.quality === 'low'), wardrobe = createWardrobe(ctx, { hero: (m, weave) => hero(m, weave, detailU) }), closets = {}, heads = createHeads(ctx, { hero: m => hero(m, wardrobe.weave, detailU, true), carry, carried, shapes }), unseen = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false }); unseen.name = 'people-shadow';
  const V = () => new THREE.Vector3(), a = V(), b = V(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), m3 = new THREE.Matrix4(), ONE = new THREE.Vector3(1, 1, 1);
  const loader = new THREE.TextureLoader(), tex = (f, srgb, wrap) => loader.loadAsync(at(f)).then(t => { t.flipY = false; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; return t; });

  const packed = ctx.gfx?.texture ? (f, kind, o) => ctx.gfx.texture(at(f), { kind, aniso: 8, model: true /* SPEED: 1024 at levels 0 and 1 */, ...o }) : null; // small pictures on the chip, where the engine has them
  const start = (async () => {
    const [bin, dt] = await Promise.all([fetch(at('people.bin')).then(r => { if (!r.ok) throw new Error('people.bin ' + r.status); return r.arrayBuffer(); }), tex('people-detail.jpg', false, true)]); buf = bin; detailTex = dt; detailU.value = dt; const n = new DataView(buf).getUint32(0, true); pack = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))); pack.base = 4 + n;
    for (const c of Object.values(pack.clips)) { c.Q = new Int16Array(buf, pack.base + pack.clipBase + c.q, c.frames * 88); c.P = new Float32Array(buf, pack.base + pack.clipBase + c.p, c.frames * 3); } D = rigData(pack);
    await Promise.all(Object.keys(pack.looks).filter(k => k !== 'you').map(async k => { const [c, nm, rm] = await Promise.all(packed ? [packed(`people-${k}_c.webp`, 'colour', { late: [64, 58, 50] /* SHIP: nobody is near in the first minute */ }), packed(`people-${k}_n.jpg`, 'normal', { late: [128, 128, 200] }), packed(`people-${k}_n.jpg`, 'grey', { from: 'b', size: 1024, late: [128, 128, 200] })].map(async t => { await t.ready; return t; }) : [tex(`people-${k}_c.webp`, true), tex(`people-${k}_n.jpg`, false)]); const lods = geometry(pack, buf, pack.looks[k]); lods.push(...(k === 'guard3' ? [] : [faceless(lods[0]), faceless(lods[1])])); for (const g of lods) g.userData.shade = lods[2]; const asp = c.image.width / c.image.height, m = new THREE.MeshStandardMaterial({ map: c, normalMap: nm, roughnessMap: rm || null, roughness: 1, metalness: 0 }); m.name = 'people-' + k;
      const L0 = lods[0], v = L0.attributes.position.count, A0 = L0.attributes, one = { id: k, verts: v, pos: A0.position.array, si: A0.skinIndex.array, sw: A0.skinWeight.array, lods: lods.map(g => g.index.array) };
      lib[k] = { lods, base: { pos: one.pos, nor: A0.normal.array, nv: v, lods: one.lods, got: [{ p: one, o: 0 }] }, fits: () => !!shapes.now() && carried(one), measureUp: () => carry(one), mat: dress(m, detailTex, weave(lods[0]), asp, HANDTONE[k] || HANDTONE.guard) }; }));
    const gt = await tex('people-ghillie.webp', true).catch(() => null); if (gt) { /* SPEED: packed */ ctx.gfx?.textures?.pack?.(gt, 'colour', true); const m = new THREE.MeshStandardMaterial({ map: gt, alphaTest: .42, side: THREE.DoubleSide, roughness: .95 }); m.name = 'people-ghillie'; m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 tint; attribute vec3 root; varying vec4 vTint; varying float vMud;').replace('#include <skinnormal_vertex>', '#include <skinnormal_vertex>\nvec3 gN = normalize( objectNormal ); objectNormal = normalize( gN + vec3( 0., .8, 0. ) );').replace('#include <skinning_vertex>', `#include <skinning_vertex>
#ifdef USE_SKINNING
{ // the strips hang down whatever the arm or the leg does, and lie on what is under them
  vec4 rv = bindMatrix * vec4( root, 1. ); vec3 r0 = ( bindMatrixInverse * ( boneMatX * rv * skinWeight.x + boneMatY * rv * skinWeight.y + boneMatZ * rv * skinWeight.z + boneMatW * rv * skinWeight.w ) ).xyz, v = transformed - r0, G = vec3( 0., -1., 0. ); float L = length( v );
  G -= gN * min( 0., dot( G, gN ) ); transformed = r0 + normalize( v / max( L, 1e-4 ) + G * 1.7 * tint.z ) * L; if ( st.y > .5 && tint.w > 1.5 ) transformed = vec3( 0., 1.5, .02 );
}
#endif`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvTint = tint; vec4 st = getBoneMatrix( 57.0 )[ 0 ]; vMud = st.x; transformed.xz += tint.z * tint.z * .012 * vec2( sin( st.z * 2.1 + tint.w * 40. ), cos( st.z * 1.7 + tint.w * 31. ) );'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vTint; varying float vMud;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= vTint.x * mix( .55, 1.08, vTint.z ) * mix( vec3( 1. ), vec3( .55, .5, .43 ), vMud ); diffuseColor.rgb = mix( diffuseColor.rgb, dot( diffuseColor.rgb, vec3( .4, .5, .1 ) ) * vec3( 1.12, .98, .72 ), .45 );').replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')); }; ghillie = { mat: m }; }
    for (const p of made) p._build(); await Promise.all([...made].map(p => p.dressed));
  })();
  const ready = start.then(() => api);

  // make('guard') and friends, make('you', { head, top, legs, feet, hands, vest, pack }) or make('operator', { seed })
  function make(look = 'guard', wear = {}) {
    if (typeof look === 'object') { wear = look; look = 'you'; } const who = whoIs(look, wear); if (who) wear = { ...who.wear, gait: who.gait, looks: who.looks, shape: who.shape, ...wear }; const dressy = !!PRESETS[look] || look === 'operator', kind = look === 'operator' ? Math.abs(Math.floor(wear.seed ?? made.size)) % 3 : -1; let closet = null, laces = null; const spots = new Float32Array(96);
    let own = null, body = null, M = null, settle = 0, tries = 0, face = null, skull = null, faceMesh = null; // own skeleton sizes, own drawn shape (null: the middle man's, shared), what the field says
    const root = new THREE.Group(); root.name = 'person-' + look; /* SPEED: how far a man reaches, weapon and all, lying too (gfx/matrices.js) */ root.roomy = 3.6; root.userData.heat = 1; const holder = new THREE.Object3D(), pose0 = newPose();
    let rig = null, mesh = null, extra = null, lod = -1, wait = 0, tick = Math.floor(Math.random() * 8), hidden = false, shade = null, age = Math.random() * 20, dyingT = 0, gun = null, magO = null, magFix = null; const mats = new Float32Array(1024).fill(1, PARAM + 12, PARAM + 15) /* skin of hands and arms, and [PARAM + 15] how old they are */, hung = []; let boneTex = null;
    const inv = new THREE.Matrix4(), R = { x: 0, y: 0, z: 0, yaw: 0 };
    const P = { root, look, who: who?.id ?? null, gun: null, looks: wear.looks === false || look === 'guard3' || !dressy && !wear.looks ? null : heads.tidyLooks(wear.looks || {}), shape: tidy(wear.shape), measure: measure(wear.shape), style: { ...GAITS.plain, ...typeof wear.gait === 'string' ? GAITS[wear.gait] : wear.gait }, pose: pose0, mud: 0, alive: true, ready: false, skipped: 0,
      _build() {
        const L = dressy ? null : lib[LOOKS[look] || 'guard'] || Object.values(lib)[0]; from = () => closet || L; own = rigData(pack); rig = P.rig = createRig(own, env, pose0, P.style); boneTex = new THREE.DataTexture(mats, 16, 16, THREE.RGBAFormat, THREE.FloatType); boneTex.needsUpdate = true;
        const skel = { bones: [], boneInverses: [], boneMatrices: mats, boneTexture: boneTex, frame: -1, update() {}, dispose() { boneTex.dispose(); }, computeBoneTexture() { return this; }, pose() {}, calculateInverses() {} };
        const skin = (g, m) => { const s = new THREE.SkinnedMesh(g, m); s.bindMode = 'detached'; s.bind(skel, new THREE.Matrix4()); s.castShadow = s.receiveShadow = true; s.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .9, 0), 1.35); s.matrixAutoUpdate = false; root.add(s); return s; };
        if (dressy) { // operators of the same kind share one set of clothes
          closet = kind >= 0 ? closets[kind] ||= wardrobe.person(.5, .25) : wardrobe.person(high ? 1 : .5, (ctx.quality?.level ?? ctx.quality ?? 2) >= 2 ? 1 : .5); mesh = skin(nobody(), closet.material); mesh.visible = mesh.castShadow = false; shade = skin(nobody(), unseen); shade.name = 'shadow'; shade.visible = shade.receiveShadow = false; shade.renderOrder = 999; shade.raycast = () => {}; if (ghillie) { extra = skin(nobody(1), ghillie.mat); extra.visible = false; extra.userData.heat = .4; }
          (closet.watch ||= new Set()).add(laces = () => { mesh.visible = shade.visible = true; P.outfit = { ...closet.slots }; if (face?.lods && face.hat !== hatOf()) face.wear(P.looks, hatOf()).catch(() => 0); cut(true); sew(); }); closet.changed = () => { for (const f of closet.watch) f(); };
          if (closet.lods) laces(); else if (kind >= 0) { const put = () => closet.dress({ ...PRESETS.you, ...operatorSlots(kind), ...wear }); /* SHIP: the operators sit in their trailer a mile away: 2.3 MB of clothes that can come after the title */ P._wish = () => closet.first ||= put(); if (!ctx.gfx?.later) { P.dressed = P._wish(); P._wish = null; } } else if (look === 'you' || Object.keys(P._wear || wear).length) P.dressed = closet.dress({ ...PRESETS[look], ...wear, ...P._wear }); // other presets wait until somebody looks at them
        } else mesh = skin(L.lods[2], L.mat); P.mesh = mesh; P.ready = true;
        // the head: his own, on the material all heads share. looks: false leaves a guard the head he came with
        if (P.looks) { faceMesh = P.head = skin(nobody(), (face = heads.person(dressy && kind < 0 && !wear.far)).material); faceMesh.name = 'head'; faceMesh.visible = false; face.changed = () => { faceMesh.visible = true; lod = -1; cut(true); if (face.write) { face.write(mats, PARAM + 4); for (let i = 0; i < 3; i++) mats[PARAM + 12 + i] = face.tone[i] / (HANDTONE[dressy ? 'you' : look] || HANDTONE.guard)[i]; mats[PARAM + 15] = clamp((Math.max(P.shape.age || 0, face.age || 30) - 38) / 32, 0, 1); } sew(); }; face.shapely = !plain(P.shape); const put = () => face.wear(P.looks, hatOf()).catch(e => console.warn('head', e?.message || e)); P.faced = dressy ? put() : P._face = put; }
        if (!plain(P.shape)) reform(true); holder.userData.heat = .14; root.add(holder); if (P._late) { P.hold(...P._late); P._late = null; } for (const [f, ...x] of late.splice(0)) P.hands[f](...x); rig.hands.work.set = grips; step(1e-3, true);
      },
      // Change clothes, all slots or a few: dress({ top: 'canvas' }). Resolves when the new things are on; the old ones stay until then.
      dress(slots = {}) { if (!dressy) return Promise.resolve(false); if (!closet) { P._wear = { ...P._wear, ...slots }; return ready; } return P.dressed = closet.dress(closet.slots ? slots : { ...PRESETS[look], ...wear, ...slots }); },
      // Another body: setShape({ height: 1.72, weight: .4 }) moves skeleton, skin and all he wears; what is left out goes back to the middle. Cheap enough for every move of a slider. Returns measure(shape); see people-shape.js
      setShape(s) { const was = P.shape; P.shape = tidy(s); P.measure = measure(P.shape); if (rig && !(plain(was) && plain(P.shape))) reform(false); return P.measure; },
      // Another face, hair, beard, eyes, skin, scars, paint, glasses: see people.LOOKS for what there is. Only what is named changes. Resolves when it is on.
      setLooks(l = {}) { if (!P.looks) return Promise.resolve(false); const n = { ...P.looks, ...l }; if (l.face && l.face !== P.looks.face) { for (const k of ['hair', 'hairColour', 'beard', 'beardColour', 'eyes', 'freckles']) if (!(k in l)) delete n[k]; } else if (l.hairColour && !l.beardColour) n.beardColour = l.hairColour; P.looks = heads.tidyLooks(n); return P.faced = face?.lods || dressy && face ? face.wear(P.looks, hatOf()) : Promise.resolve(true); },
      // How he walks: a name from people.GAITS, or a few numbers of one
      setGait(g) { Object.assign(P.style, typeof g === 'string' ? GAITS[g] || GAITS.plain : g); return P.style; },
      // Dirt and blood by place: stain('sleeveL', 'blood', .7). Places: see api.ZONES, or 'hands', 'legs', 'all'. Kinds: blood, mud, water, soot. Without a number it tells how much is there.
      stain(zone, kind = 'blood', k) { const z = ZONE_SETS[zone] || [zone], c = STAINS[kind] ?? 0; if (k === undefined) return spots[Math.max(0, ZONES.indexOf(z[0])) * 4 + c]; for (const n of z) { const i = ZONES.indexOf(n); if (i >= 0) spots[i * 4 + c] = clamp(k, 0, 1); } return k; },
      dressMs: () => closet?.ms, wash() { spots.fill(0); P.mud = 0; },
      // Put a gun in both hands (null for empty hands). Sockets are found by name, or given in fit.
      hold(g, fit = {}) {
        if (!rig) { P._late = [g, fit]; P.gun = g; return; } if (gun && gun.parent === holder) holder.remove(gun); gun = P.gun = g; magO = magFix = null; if (!g) { rig.gun.on = false; return; }
        const old = [g.position.clone(), g.quaternion.clone()]; g.removeFromParent(); g.position.set(0, 0, 0); g.quaternion.identity(); g.updateMatrixWorld(true); const S = g.userData.sockets || {}, find = (k, d) => { const o = fit[k] || S[k] || g.getObjectByName(k); if (!o) return d ? d.clone() : null; return o.isVector3 ? o.clone() : o.getWorldPosition(V()); };
        const box = new THREE.Box3().setFromObject(g), size = box.getSize(V()), grip = find('grip', box.getCenter(V())), muzzle = find('muzzle', V().set(0, box.max.y - size.y * .3, box.min.z)), fw = muzzle.clone().sub(grip).setY(0), fore = find('fore', grip.clone().lerp(muzzle, .45)); // which way the barrel points in the model
        const dir = Math.abs(fw.x) > Math.abs(fw.z) ? V().set(Math.sign(fw.x), 0, 0) : V().set(0, 0, Math.sign(fw.z) || -1), turn = new THREE.Quaternion().setFromAxisAngle(b.set(0, 1, 0), Math.atan2(dir.x, -dir.z)); const rel = p => p.clone().sub(grip).applyQuaternion(turn);
        const set = (o, p) => { o[0] = p.x; o[1] = p.y; o[2] = p.z; }, G = rig.gun, mz = rel(muzzle), back = Math.max(...[box.min, box.max].map(c => rel(V().set(dir.x ? c.x : grip.x, grip.y, dir.z ? c.z : grip.z)).z)); set(G.fore, rel(fore)); set(G.muzzle, mz); set(G.mag, rel(find('mag', grip.clone().lerp(fore, .4).setY(grip.y)))); set(G.sight, rel(find('sight', V().set(grip.x, box.max.y, grip.z)))); G.len = back - mz.z; G.pistol = fit.pistol ?? (G.len < .36 || G.len < .62 && back < .13); G.heavy = G.len > 1.25; G.butt = Math.max(back, 0); G.on = true;
        g.quaternion.copy(turn); g.position.copy(grip).applyQuaternion(turn).negate(); holder.add(g); magO = g.userData.magMesh || g.getObjectByName('magazine') || g.getObjectByName('Magazine') || null; if (magO && !magO.isObject3D) magO = null;
      },
      // Hang something on a bone: 'back', 'hip', 'chest' or any bone name. Used for the big rifle when it is not in the hands.
      attach(obj, where = 'back', pos, quat) { P.detach(obj); const h = new THREE.Object3D(); h.add(obj); root.add(h); const W = { back: [3, [-.02, -.02, .2], [0, 0, .6]], hip: [0, [.17, -.05, .02], [0, 0, 0]], chest: [3, [0, -.02, -.17], [0, 0, 0]] }[where] || [pack ? pack.bones.indexOf(where) : 5, [0, 0, 0], [0, 0, 0]]; hung.push({ obj, h, bone: W[0], pos: pos ? pos.clone() : V().fromArray(W[1]), q: quat ? quat.clone() : new THREE.Quaternion().setFromEuler(new THREE.Euler(...W[2])) }); return h; },
      detach(obj) { const i = hung.findIndex(x => x.obj === obj); if (i >= 0) { hung[i].h.removeFromParent(); hung.splice(i, 1); } },
      sling(g) { if (P._slung) { P.detach(P._slung); P._slung = null; } P._sling = g; if (!g) return; /* THIRD: its file is still on the way: hang it up when it is there */ if (!g.children.length) { g.userData.filled = () => { if (P._sling === g && g.children.length) P.sling(g); }; return; } const S = g.userData.sockets || {}; g.position.set(0, 0, 0); g.quaternion.identity(); g.updateMatrixWorld(true); const bx = new THREE.Box3().setFromObject(g), c = bx.getCenter(V()), s = bx.getSize(V()), w = new THREE.Group(); g.position.copy(c).negate(); w.add(g); const e = s.x > s.z ? new THREE.Euler(0, 0, Math.PI / 2 - .5) : new THREE.Euler(-Math.PI / 2, 0, 0); const q = new THREE.Quaternion().setFromEuler(e); if (s.x <= s.z) q.premultiply(q1.setFromAxisAngle(a.set(0, 0, 1), .42)); P._slung = w; /* THIRD: with a pack on, it hangs barrel up at the right side of the pack; it was inside the pack */ if (s.x <= s.z && (P.outfit?.pack || 'none') !== 'none') { q.setFromEuler(new THREE.Euler(Math.PI / 2 - .06, 0, 0)).premultiply(q1.setFromAxisAngle(a.set(0, 0, 1), .07)); P.attach(w, 'back', V().set(.255, .02, .19), q); return; } P.attach(w, 'back', V().set(.0, -.06, .21), q); },
      wheel(o) { if (rig) Object.assign(rig.wheel, o); else P._wheel = o; }, // {x,y,z,r,tilt} of the steering wheel from the hip point, or {on:false} for a passenger
      firstPerson(on) { hidden = !!on; }, kick(k = 1) { rig?.kick(k); }, flinch(dir, k = 1) { if (rig && dir) { const c = Math.cos(R.yaw), s = Math.sin(R.yaw); rig.flinch(dir.x * c - dir.z * s, dir.x * s + dir.z * c, k); } },
      die(dir) { P.alive = false; if (!rig || rig.isDead()) return; where(); rig.die(dir?.x || 0, dir?.y || 0, dir?.z || 0, R); step(1 / 60, true); }, revive() { P.alive = true; rig?.revive(); },
      update(dt) {
        if (!rig) return; if (closet && !closet.lods && !P.dressed && !P._wish && root.visible) P.dress(); age += dt; wait += Math.min(dt, .1); tick++; if (P._wheel) { P.wheel(P._wheel); P._wheel = null; } if (rig.asleep()) { if (tick % 30) return; } let every = 1; const cam = ctx.camera; where();
        if (cam) { a.setFromMatrixPosition(cam.matrixWorld); root.getWorldPosition(b); const d = b.distanceTo(a), z = Math.tan((cam.fov || 60) * Math.PI / 360) / .6, e = d * z; const l = closet && hidden && !rig.isDead() ? 3 : e < 16 ? 0 : e < 42 ? 1 : 2; if (P._wish && d < 200) { const f = P._wish; P._wish = null; P.dressed = f(); }
          if (P._face && d < 45) { const f = P._face; P._face = null; P.faced = f(); }
          if (lod !== l) { const on = !!face?.lods, L = (body || from())?.lods, g = !closet && on && l < 2 && L?.[l + 3] || L?.[l]; if (g) { lod = l; mesh.geometry = g; if (extra) extra.visible = e < 90 && (!closet || closet.slots.top === 'ghillie'); } if (faceMesh) { faceMesh.visible = on && (closet ? !!closet.lods : l < 2); if (on) { const own1 = l === 3; faceMesh.material = own1 ? unseen : face.material; faceMesh.geometry = (skull || face).lods[own1 ? 2 : l]; faceMesh.receiveShadow = !own1; } } } if (closet?.lods && lod >= 0) { const s = pose0.sit > .5; mesh.geometry.setDrawRange(0, s ? closet.seat[lod] : Infinity); shade.geometry.setDrawRange(0, s ? closet.seat[4] : Infinity); } cam.getWorldDirection(m1V); const ahead = b.sub(a).dot(m1V); every = ahead < -3 && d > 12 ? 5 : e > 140 ? 4 : e > 70 ? 2 : 1; }
        if (tick % every) return; step(wait, false); wait = 0;
      },
      // Where the camera really is (world point, or null for the eyes in the head): gun and hands are laid out from there. headPos() stays the animated head.
      eyeAt(v) { if (!rig) return; if (!v) { rig.view = null; return; } root.updateWorldMatrix(true, false); inv.copy(root.matrixWorld).invert(); a.copy(v).applyMatrix4(inv); put(rig.view ||= [0, 0, 0], a); },
      headPos(o) { if (rig) o.set(rig.eye[0], rig.eye[1], rig.eye[2]); else o.set(0, 1.68, 0); root.updateWorldMatrix(true, false); return o.applyMatrix4(root.matrixWorld); },
      bone(name, o) { const w = rig?.wp[pack.bones.indexOf(name)]; if (w) o.set(w[0], w[1], w[2]); else o.set(0, 1, 0); root.updateWorldMatrix(true, false); return o.applyMatrix4(root.matrixWorld); },
      muzzle(op, od) { root.updateWorldMatrix(true, false); if (rig?.gun.on) { const G = rig.gun; q1.set(G.q[0], G.q[1], G.q[2], G.q[3]); op.set(G.muzzle[0], G.muzzle[1], G.muzzle[2]).applyQuaternion(q1); op.x += G.p[0]; op.y += G.p[1]; op.z += G.p[2]; od?.set(0, 0, -1).applyQuaternion(q1); } else { op.set(0, 1.4, -.4); od?.set(0, 0, -1); } op.applyMatrix4(root.matrixWorld); od?.transformDirection(root.matrixWorld); return op; },
      hit(ox, oy, oz, dx, dy, dz, max) { if (!rig || !root.visible) return null; const cx = root.position.x - ox, cy = root.position.y + .9 - oy, cz = root.position.z - oz, t = clamp(cx * dx + cy * dy + cz * dz, 0, max); if ((cx - dx * t) ** 2 + (cy - dy * t) ** 2 + (cz - dz * t) ** 2 > 3.2) return null; root.updateWorldMatrix(true, false); inv.copy(root.matrixWorld).invert(); a.set(ox, oy, oz).applyMatrix4(inv); b.set(dx, dy, dz).transformDirection(inv); ro[0] = a.x; ro[1] = a.y; ro[2] = a.z; rd[0] = b.x; rd[1] = b.y; rd[2] = b.z; return rig.hit(ro, rd, max); },
      dispose() { made.delete(P); clearTimeout(settle); body?.dispose(); skull?.dispose(); face?.dispose(); if (closet) { closet.watch.delete(laces); if (kind < 0) closet.dispose(); } boneTex?.dispose(); root.removeFromParent(); },
    };
    const m1V = V(), NOTHING = {}, rp = [0, 0, 0], rdir = [0, 0, 0], rn = [0, 0, 0], put = (o, v) => { o[0] = v.x; o[1] = v.y; o[2] = v.z; return o; }, dirIn = v => b.set(v.x ?? v[0], v.y ?? v[1], v.z ?? v[2]).transformDirection(inv), ro = [0, 0, 0], rd = [0, 0, 0], sides = { left: 0, right: 1, L: 0, R: 1, '-1': 0, 1: 1, 0: 0 }, sideOf = s => sides[s] ?? 1, late = [], held = [], grips = [null, null]; let palmAt = null;
    // Hands. pose(name, k, { side, t, rate }), reach(side, worldPoint, k, { d, n, fingers }), holder(side, style) gives an object that follows the hand, carry(obj, side, style) puts something in it.
    P.hands = {
      POSES: Object.keys(HAND_POSES), pose(name, k, o) { if (!rig) { late.push(['pose', name, k, o]); return true; } return rig.hands.pose(name, k, o); },
      // d, n: world directions (fingers, palm). fingers: a name or five rows of three angles; trigger: 0..1 bends the first finger; rate: 0 = in this very frame
      reach(side, point, k = 1, o = NOTHING) { if (!rig) return; const s = sideOf(side); if (!point) return rig.hands.reach(s, null, 0, o); root.updateWorldMatrix(true, false); inv.copy(root.matrixWorld).invert(); a.copy(point).applyMatrix4(inv); put(rp, a); rig.hands.reach(s, rp, k, o, o.d ? put(rdir, dirIn(o.d)) : null, o.n ? put(rn, dirIn(o.n)) : null); },
      clear(rate) { if (rig) rig.hands.clear(rate); else late.length = 0; },
      info: name => handInfo(name), // { side: -1 left only, 1 right only, 0 both; look: pitch at which you see it best; body: 'any' | 'crouch' | 'floor'; secs: one stroke }
      get now() { return rig ? rig.hands.now : []; },
      // styles: 'grip' (a handle of radius r: y comes out at the thumb, -z to the knuckles), 'screen' (a phone or book: z out of the palm, y up), 'pinch' (between thumb and first finger; y leaves the fingertips: match head, pen point)
      holder(side = 'right', style = 'grip') { const s = sideOf(side); let h = held.find(x => x.s === s && x.style === style); if (!h) { h = { s, style, o: new THREE.Object3D() }; h.o.name = `hand-${s ? 'right' : 'left'}-${style}`; root.add(h.o); held.push(h); if (rig) palms(); } return h.o; },
      carry(obj, side = 'right', style = 'grip', o = {}) { const h = P.hands.holder(side, style), it = held.find(x => x.o === h); it.r = o.r ?? .014; if (obj) h.add(obj); shape(it.s); if (rig) palms(); return h; },
      drop(obj) { for (const h of held) { if (obj && obj.parent !== h.o) continue; if (obj) h.o.remove(obj); else h.o.clear(); shape(h.s); } },
    };
    function shape(s) { const h = held.find(x => x.s === s && x.o.children.length), set = h ? h.style === 'grip' ? gripSet(h.r ?? .014) : h.style === 'screen' ? HANDS.slab : null : null; grips[s] = set; if (rig) rig.hands.work.set[s] = set; }
    const hx = V(), hy = V(), hz = V(), hp = V(), hi = V(), dirV = V(), palmV = V(), tipOf = (o, dir, i, l) => { const e = own.bind, t = rig.wp[i], r = rig.wq[i]; dir.set(e[i][0] - e[i - 1][0], e[i][1] - e[i - 1][1], e[i][2] - e[i - 1][2]).normalize().applyQuaternion(q2.set(r[0], r[1], r[2], r[3])); return o.set(t[0], t[1], t[2]).addScaledVector(dir, l); };
    // Where a held thing sits: fixed in the hand for grip and screen (worked out once), between the fingertips for pinch
    function seatOf(h) { const H = own.hand[h.s], sg = h.s ? -1 : 1, d = dirV.fromArray(H.dir), n = palmV.fromArray(H.palm); hi.crossVectors(hx.copy(d).negate(), hy.copy(n).multiplyScalar(sg)); h.at = V(); h.turn = new THREE.Quaternion();
      if (h.style === 'screen') { hz.copy(n); hy.copy(d).multiplyScalar(.78).addScaledVector(hi, .62).normalize(); hx.crossVectors(hy, hz); h.at.copy(d).multiplyScalar(.088).addScaledVector(n, .036); } else { hx.copy(n).multiplyScalar(sg); hy.copy(hi).addScaledVector(d, .35).normalize(); hz.crossVectors(hx, hy); h.at.copy(d).multiplyScalar(.086).addScaledVector(n, PALM + (h.r ?? .014)); }
      h.turn.setFromRotationMatrix(m1.makeBasis(hx, hy, hz)); h.for = h.r; }
    function palms() { for (const h of held) { const bone = h.s ? 13 : 9, q = rig.wq[bone], w = rig.wp[bone];
        if (h.style === 'pinch') { const f = h.s ? 42 : 27; tipOf(hp, a, f + 2, .016); tipOf(hi, b, f + 5, .014); hy.copy(a).add(b).normalize(); hz.copy(hi).sub(hp); hz.addScaledVector(hy, -hz.dot(hy)).normalize(); hx.crossVectors(hy, hz); h.o.quaternion.setFromRotationMatrix(m1.makeBasis(hx, hy, hz)); h.o.position.copy(hp).add(hi).multiplyScalar(.5); continue; }
        if (!h.turn || h.for !== h.r) seatOf(h); q1.set(q[0], q[1], q[2], q[3]); h.o.quaternion.copy(q1).multiply(h.turn); a.copy(h.at).applyQuaternion(q1); h.o.position.set(w[0] + a.x, w[1] + a.y, w[2] + a.z); } }
    // ---- his own body ----
    let from = () => null;
    const hatOf = () => { if (!dressy) return 'helmet'; const s = closet?.slots || { ...PRESETS[look], ...wear }, h = s.head || 'none'; return s.top === 'ghillie' || s.top === 'cold' && (h === 'none' || h === 'beanie') ? 'hood' : HATTED[h] ? h : 'none'; };
    function reform(all) {
      const F = shapes.now(); if (!F) { shapes().then(() => { if (made.has(P)) reform(true); }, e => console.warn('people-shape', e?.message || e)); return; }
      // clothes and head are measured once, before the bones move: nothing may hang in the air meanwhile
      if (closet) closet.shapely = true; if (face) face.shapely = !plain(P.shape); const late = plain(P.shape) || tries > 3 ? [] : [from(), face].filter(x => x?.lods && x.measureUp && !x.fits?.()); if (late.length) { tries++; Promise.all(late.map(x => x.measureUp())).then(() => { if (made.has(P)) reform(true); }, e => console.warn('people-shape', e?.message || e)); return; } tries = 0;
      M = mix(F, P.shape, M); const m = P.measure, mid = measure(); reshape(own, pack, M.bones, m.leg / mid.leg, { body: (m.chest / mid.chest + m.waist / mid.waist) / 2, limb: m.thigh / mid.thigh, head: 1 }); for (const h of held) h.turn = null;
      cut(all);
    }
    // The drawn shape. all: normals and the shape for shadows too; while a slider moves they follow a moment later
    function cut(all) {
      if (face?.lods) { skull = fitTo(face, skull, all); if (faceMesh.visible) faceMesh.geometry = (skull || face).lods[faceMesh.material === unseen ? 2 : 0]; } const w = from(); if (!w?.lods) return; if (plain(P.shape) && all) { body?.dispose(); body = null; } else if (M && w.fits?.()) { const t = performance.now(), b = suit(w, M, body, all); if (body && b !== body) body.dispose(); body = b; if (all && kind < 0) closet && (closet.sewn = null); P.shapeMs = performance.now() - t; } else if (M && !plain(P.shape) && w.measureUp) { w.measureUp().then(() => { if (made.has(P) && w.fits()) cut(true); }, () => 0); if (body && body.S.base !== w.base) { body.dispose(); body = null; } } else if (body && body.S.base !== w.base) { body.dispose(); body = null; }
      const L = (body || w).lods; mesh.geometry = L[lod < 0 ? closet ? 0 : 2 : lod] || L[0]; lod = -1; if (shade) shade.geometry = (body || w).shade; clearTimeout(settle); if (!all) settle = setTimeout(() => { if (made.has(P)) { cut(true); sew(); } }, 140);
    }
    function fitTo(w, old, all) { if (plain(P.shape) && all || old && old.S.base !== w.base) { old?.dispose(); old = null; } if (!plain(P.shape) && M) { if (w.fits()) { const b = suit(w, M, old, all); if (old && b !== old) old.dispose(); return b; } w.measureUp().then(() => { if (made.has(P) && w.fits()) { skull = fitTo(w, skull, true); if (faceMesh.visible) faceMesh.geometry = (skull || face).lods[faceMesh.material === unseen ? 2 : 0]; lod = -1; } }, () => 0); } return old; }
    function sew() { if (!closet?.slots) return; const L = body || closet, g = closet.slots.top === 'ghillie'; if (g && closet.sewn !== L.lods) { closet.sewn = L.lods; closet.strips?.dispose(); closet.strips = ghillieGeometry(face?.lods ? both(L.lods[1], (skull || face).lods[1]) : L.lods[1]); } if (extra) { extra.visible = g; if (g) extra.geometry = closet.strips; } }
    function where() { const p = root.position, q = root.quaternion; R.x = p.x; R.y = p.y; R.z = p.z; R.yaw = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x)); }
    function step(dt, first) {
      where(); rig.S.view = hidden; rig.update(dt, R, first || lod <= 0 || lod === 3 ? 2 : lod === 1 ? 1 : 0); rig.write(mats); mats[PARAM] = P.mud; mats[PARAM + 1] = hidden && !rig.isDead() ? 1 : -(P.fade || 0) - (P.melts ? 2 : 0); /* THIRD: fade 0..1 = seen through; melts: right before the lens */ mats[PARAM + 2] = age; mats[PARAM + 3] = (P.seed ??= Math.random()) + (extra?.visible ? 2 : 0); mats.set(spots, 928); boneTex.needsUpdate = true; root.userData.heat = clamp((rig.isDead() ? .8 : 1) - P.mud * .93, .04, 1);
      if (rig.isDead()) { const c = rig.wp[3]; for (const s of [mesh, extra, shade, faceMesh]) if (s) s.boundingSphere.center.set(c[0], c[1], c[2]); }
      const G = rig.gun; if (G.on) { holder.position.set(G.p[0], G.p[1], G.p[2]); holder.quaternion.set(G.q[0], G.q[1], G.q[2], G.q[3]); holder.visible = pose0.sit < .5 && rig.hands.work.stow < .93; magazine(); } if (held.length) palms();
      for (const h of hung) { const q = rig.wq[h.bone], w = rig.wp[h.bone]; h.h.quaternion.set(q[0], q[1], q[2], q[3]); h.h.position.copy(h.pos).applyQuaternion(h.h.quaternion); h.h.position.x += w[0]; h.h.position.y += w[1]; h.h.position.z += w[2]; h.h.quaternion.multiply(h.q); }
    }
    // the magazine travels in the left hand during a reload
    function magazine() {
      if (!magO) return; const r = pose0.reload, held = r > .2 && r < .64; if (!held) { if (magFix) { magO.position.copy(magFix.p); magO.quaternion.copy(magFix.q); magO.scale.copy(magFix.s); magFix = null; } return; }
      const q = rig.wq[9], w = rig.wp[9]; m1.compose(a.set(w[0], w[1], w[2]), q1.set(q[0], q[1], q[2], q[3]), ONE); // hand
      holder.updateMatrix(); gun.updateMatrix(); m2.copy(holder.matrix).multiply(gun.matrix); let p = magO.parent; const mid = []; while (p && p !== gun) { mid.unshift(p); p = p.parent; } for (const o of mid) { o.updateMatrix(); m2.multiply(o.matrix); }
      if (!magFix) { magO.updateMatrix(); magFix = { p: magO.position.clone(), q: magO.quaternion.clone(), s: magO.scale.clone(), rel: m1.clone().invert().multiply(m2).multiply(magO.matrix) }; }
      m3.copy(m2).invert().multiply(m1).multiply(magFix.rel); m3.decompose(magO.position, magO.quaternion, magO.scale);
    }
    made.add(P); if (D) P._build(); return P;
  }
  const api = { ready, make, all: made, lib, OUTFIT, PRESETS, SHAPE, GAITS, CAST, measure, tidy, LOOKS: heads.LOOKS, FACES: heads.FACES, HAIR: heads.HAIR, BEARDS: heads.BEARDS, tidyLooks: heads.tidyLooks, ZONES, HAND_POSES: Object.keys(HAND_POSES), piece: wardrobe.piece, item: wardrobe.lone, get pack() { return pack; } };
  return api;
}
