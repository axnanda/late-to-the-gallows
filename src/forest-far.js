// The wood seen from across the valley: past 400 m a closed roof of crowns, one mesh over the whole hill, so that nobody looks between
// far trees at bare ground. The tallest trees stand out of it as pictures (forest.js). Nearer than that it sinks away.
import * as THREE from 'three'; import { Shapes, Many } from './gfx/many.js';

const HALF = 1024, N = 256, S = 8, B = 32;                       // 8 m grid, blocks of 32 x 32
export function createRoof({ terrain, crown, sums, tex, uniforms, hook, renderer = null, from = 330, to = 420 }) {
  const V = N + 1, y = new Float32Array(V * V), top = new Float32Array(V * V), { high, cover } = sums, blocks = [], group = new THREE.Group(); group.name = 'canopy'; group.matrixAutoUpdate = false; const shapes = new Shapes(['position', 'normal', 'aTop']);
  for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) { let h = 0, c = 0, n = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const q = Math.min(511, Math.max(0, i * 2 + a)) + 512 * Math.min(511, Math.max(0, j * 2 + b)); h += high[q]; c += cover[q]; n++; } h /= n; c /= n * 255; const k = j * V + i, x = -HALF + i * S, z = -HALF + j * S, open = c < .22 || terrain.open(x, z) > .45; y[k] = terrain.height(x, z); top[k] = open ? -4 : h * .84 * Math.min(1, .55 + c * .6); }
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }); mat.onBeforeCompile = s => {
    s.uniforms.uCam = uniforms.uCam; s.uniforms.uCrown = { value: tex }; s.uniforms.uWind = uniforms.uWind; s.uniforms.uAir = uniforms.uAir;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aTop; uniform vec3 uCam; varying vec3 vP; varying float vTop;').replace('#include <begin_vertex>', `vec3 transformed=position; float far=smoothstep(${from.toFixed(1)},${to.toFixed(1)},distance(position.xz,uCam.xz)); vTop=aTop; transformed.y+=mix(-6.,aTop,far); vP=transformed;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vP; varying float vTop; uniform sampler2D uCrown; float gCr=1.; vec2 gSl=vec2(0.);
vec2 h22(vec2 p){ vec3 a=fract(p.xyx*vec3(.1031,.1030,.0973)); a+=dot(a,a.yzx+33.33); return fract((a.xx+a.yz)*a.zy); }
// round crowns side by side: x height of the crown surface, y its number, zw slope
vec4 crowns(vec2 p){ vec2 i=floor(p),f=p-i; float b=9.,id=0.; vec2 s=vec2(0.); for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),o=h22(i+g),d=g+.15+.7*o-f; float r=dot(d,d)*(.75+.6*fract(o.x*7.3)); if(r<b){ b=r; id=fract(o.x*31.7+o.y*17.3); s=d; } } return vec4(1.-min(b,1.),id,s); }`)
      .replace('#include <map_fragment>', `
{ vec4 cr=texture2D(uCrown,vP.xz/2048.+.5); float con=cr.g/max(cr.r,.02),px=length(fwidth(vP.xz)); if(vTop<0.) discard;
  vec4 a=crowns(vP.xz/6.4),b=crowns(vP.xz/3.1+7.7); float w=1.-smoothstep(3.,9.,px),w2=1.-smoothstep(1.2,4.,px); bool ev=fract(a.y*5.7+.13)<con; float t=fract(a.y*3.1+.4),u=fract(a.y*9.7);
  vec3 green=mix(vec3(.029,.037,.013),vec3(.055,.063,.021),t),bare=mix(vec3(.125,.105,.092),vec3(.098,.078,.070),t),dull=mix(vec3(.170,.086,.036),vec3(.205,.120,.052),t),gold=mix(vec3(.34,.215,.062),vec3(.29,.165,.050),t);
  vec3 leaf=mix(dull,gold,smoothstep(.35,.9,cr.a+u*.5-.25)); vec3 hard=mix(bare,leaf,.30+.45*step(.45,u)*cr.a+.2*cr.a); vec3 c=ev?green:hard; vec3 avg=mix(mix(bare,mix(dull,gold,cr.a*.6),.5),vec3(.042,.050,.017),con);
  gCr=mix(.80,.42+.58*smoothstep(.15,.95,a.x),w)*mix(.93,.70+.42*b.x,w2); gSl=(a.zw*w*1.5+b.zw*w2*.5)*(ev?1.35:1.); diffuseColor.rgb=mix(avg,c,w)*(.86+.28*mix(.5,u,w)); }`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
{ vec3 wn=inverseTransformDirection(normal,viewMatrix); wn=normalize(wn+vec3(-gSl.x,.25,-gSl.y)); normal=normalize((viewMatrix*vec4(wn,0.)).xyz); }`)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=gCr; reflectedLight.directDiffuse*=mix(1.,gCr,.55); reflectedLight.indirectSpecular*=0.; reflectedLight.directSpecular*=0.;');
  }; mat.customProgramCacheKey = () => 'roof1'; hook(mat);
  for (let bj = 0; bj < N / B; bj++) for (let bi = 0; bi < N / B; bi++) {
    const p = new Float32Array((B + 1) ** 2 * 3), nr = new Float32Array((B + 1) ** 2 * 3), t = new Float32Array((B + 1) ** 2), idx = []; let any = 0; const T = (i, j) => { const k = Math.min(N, Math.max(0, j)) * V + Math.min(N, Math.max(0, i)); return y[k] + Math.max(0, top[k]); };
    for (let j = 0; j <= B; j++) for (let i = 0; i <= B; i++) { const I = bi * B + i, J = bj * B + j, k = J * V + I, q = j * (B + 1) + i; p[q * 3] = -HALF + I * S; p[q * 3 + 1] = y[k]; p[q * 3 + 2] = -HALF + J * S; t[q] = top[k]; const nx = T(I - 1, J) - T(I + 1, J), nz = T(I, J - 1) - T(I, J + 1), l = Math.hypot(nx, 2 * S, nz); nr[q * 3] = nx / l; nr[q * 3 + 1] = 2 * S / l; nr[q * 3 + 2] = nz / l; }
    for (let j = 0; j < B; j++) for (let i = 0; i < B; i++) { const a = j * (B + 1) + i, b = a + 1, c = a + B + 1, d = c + 1; if (t[a] < 0 && t[b] < 0 && t[c] < 0 && t[d] < 0) continue; idx.push(a, c, b, b, c, d); any++; } if (!any) continue;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.computeBoundingSphere(); g.boundingSphere.radius += 16; const r = shapes.index(shapes.add({ position: [p, 3], normal: [nr, 3], aTop: [t, 1] }), idx); blocks.push({ r, ball: g.boundingSphere, x: -HALF + (bi + .5) * B * S, z: -HALF + (bj + .5) * B * S, near: false });
  }
  // SPEED: sixty squares, one draw of those in sight (gfx/many.js)
  shapes.done(); const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), all = new Many({ renderer, shapes, draws: blocks.length, material: mat, order: 19, name: 'canopy', see: camera => { fr.setFromProjectionMatrix(pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth); all.begin(); for (const b of blocks) if (b.near && fr.intersectsSphere(b.ball)) all.add(b.r, 0, 1); } }); all.mesh.visible = true; group.add(all.mesh);
  return { mesh: group, mat, blocks, count: () => all.tris, update(cam) { for (const b of blocks) b.near = Math.hypot(b.x - cam.x, b.z - cam.z) + 182 > from; } };
}
