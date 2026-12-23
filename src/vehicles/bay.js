// The armoury behind the seats of the van (racks, tray, map board, the things lying about, the insides of the back doors): cut from the first van model by tools/vehicles/bay.mjs.
import * as THREE from 'three';
import { loadGlb } from '../guns.js'; import { SAFE } from './shade.js';
const V3 = THREE.Vector3, v3 = (x, y, z) => new V3(x, y, z);
export function createBay(ctx) {
  const loaded = {}, gfxSun = ctx.scene.userData.gfx?.sunDir || ctx.gfx?.sunDir || v3(-.65, .22, .72), grab = (f, k) => loaded[k] ||= loadGlb(f).then(m => loaded[k] = m).catch(e => console.warn('vehicles:', f, e.message));
  function glass(color, opacity, film) {
    const m = new THREE.MeshStandardMaterial({ color, roughness: .035, metalness: 0, transparent: true, opacity, depthWrite: false, envMapIntensity: 1 }); m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.name = 'glass';
    m.onBeforeCompile = s => {
      s.uniforms.uSunDir = { value: gfxSun }; s.uniforms.uFilm = { value: film };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOwn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOwn = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vOwn; uniform vec3 uSunDir; uniform float uFilm;\nfloat gh(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*45758.5);}\nfloat gn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(gh(i),gh(i+vec2(1,0)),f.x),mix(gh(i+vec2(0,1)),gh(i+1.),f.x),f.y);}')
        .replace('#include <opaque_fragment>', `vec2 gp = vOwn.xy * vec2(1., 1.) + vOwn.z * vec2(.37, .61); float dirt = uFilm * (.25 + .75 * gn(gp * 2.3)) * (.55 + .45 * gn(gp * 41.)) * (.8 + .4 * gn(gp * vec2(160., 9.)));
vec3 vdw = inverseTransformDirection(-normalize(vViewPosition), viewMatrix); float into = pow(clamp(dot(vdw, uSunDir), 0., 1.), 5.);
vec3 filmCol = vec3(.42, .37, .30) * (reflectedLight.indirectDiffuse / max(diffuseColor.rgb, vec3(.02)) * .9 + directionalLights[0].color * .318 * (.10 + .55 * into));
gl_FragColor = vec4(totalDiffuse * diffuseColor.a + totalSpecular + filmCol * dirt, clamp(diffuseColor.a + dirt * .75 + dot(totalSpecular, vec3(.02)), 0., 1.));`);
      s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', SAFE + '#include <dithering_fragment>');
    }; m.customProgramCacheKey = () => 'bayglass'; return m;
  }
  // The van's inside: daylight only reaches so far in from the back doors and the windscreen, and two LED strips can be on.
  const cabin = { inv: { value: new THREE.Matrix4() }, open: { value: 0 }, led: { value: 0 } };
  function inside(mat) {
    mat.onBeforeCompile = s => {
      s.uniforms.uInv = cabin.inv; s.uniforms.uOpen = cabin.open; s.uniforms.uLed = cabin.led;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vVan; uniform mat4 uInv;').replace('#include <project_vertex>', '#include <project_vertex>\nvVan = (uInv * modelMatrix * vec4(transformed, 1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vVan; uniform mat4 uInv; uniform float uOpen, uLed;').replace('#include <aomap_fragment>', `// the contact shade was baked with the doors shut; near the doorway it lifts as they open
#ifdef USE_AOMAP
float ambientOcclusion = mix((texture2D(aoMap, vAoMapUv).r - 1.) * aoMapIntensity + 1., 1., uOpen * smoothstep(2.25, 2.55, vVan.z) * .8); reflectedLight.indirectDiffuse *= ambientOcclusion; reflectedLight.indirectSpecular *= ambientOcclusion;
#endif
{ /* FILM: light from an opening dies with the square of the way and falls on what faces it; the same line is in loadout/make.js */ float dz = max(2.75 - vVan.z, 0.), back = (.24 * exp(-dz * .45) + .76 / (1. + 1.5 * dz * dz)) * mix(.16, .95, uOpen), front = vVan.z < .15 ? .72 : .42 * exp(-(vVan.z - .15) * 1.1), day = clamp((max(back, front) + .045) * (1. + .5 * (uInv * vec4(inverseTransformDirection(normal, viewMatrix), 0.)).z * (back - front) / (back + front + .02)), 0., 1.); if (vVan.z > 2.8 || vVan.y > 1.99) day = 1.;
reflectedLight.indirectDiffuse *= day; reflectedLight.indirectSpecular *= day * day;
if (uLed > .001 && vVan.z > .12) { vec3 nw = (uInv * vec4(inverseTransformDirection(normal, viewMatrix), 0.)).xyz; for (int i = 0; i < 2; i++) { vec3 lp = vec3(i == 0 ? -.34 : .42, 1.93, clamp(vVan.z, .78, 2.22)), L = lp - vVan; float d2 = dot(L, L); L /= sqrt(d2); reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1., .93, .80) * uLed * max(dot(nw, L), 0.) * clamp(L.y + .15, 0., 1.) / (d2 + .06); } } }`);
      s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', SAFE + '#include <dithering_fragment>');
    }; mat.customProgramCacheKey = () => 'bayinside'; return mat;
  }
  const mirror = new THREE.MeshStandardMaterial({ color: 0xc8ccd0, metalness: 1, roughness: .09 });
  const PLAIN = {
    glass: glass(0x10140f, .07, .16), lampglass: glass(0xc8ccc8, .10, .10), glass_tint: glass(0x07090a, .82, .05), tint: glass(0x040506, .985, .05), mirror, map: null,
    reflector: new THREE.MeshStandardMaterial({ color: 0xdadde0, metalness: 1, roughness: .16 }), amber: new THREE.MeshPhysicalMaterial({ color: 0xb0560c, roughness: .24, clearcoat: 1, clearcoatRoughness: .06 }), beacon: new THREE.MeshPhysicalMaterial({ color: 0xa8420a, roughness: .2, clearcoat: 1, emissive: 0xff7a10, emissiveIntensity: 0 }),
  };
  const lampSet = () => ({ headlamp: new THREE.MeshStandardMaterial({ color: 0xd8dcdc, roughness: .2, emissive: 0xffe2b8, emissiveIntensity: 0 }), drl: new THREE.MeshStandardMaterial({ color: 0xd0d6dc, roughness: .2, emissive: 0xdfeaff, emissiveIntensity: 0 }), taillamp: new THREE.MeshPhysicalMaterial({ color: 0x5e0705, roughness: .2, clearcoat: 1, clearcoatRoughness: .08, emissive: 0xff1406, emissiveIntensity: .05 }), reverse: new THREE.MeshPhysicalMaterial({ color: 0xb9bab4, roughness: .22, clearcoat: 1, emissive: 0xfff2dc, emissiveIntensity: 0 }), ledstrip: new THREE.MeshStandardMaterial({ color: 0xe8e4da, roughness: .4, emissive: 0xffeccb, emissiveIntensity: 0 }), screen_on: new THREE.MeshStandardMaterial({ color: 0x0a0604, roughness: .25, emissive: 0xff7a22, emissiveIntensity: .8 }) });
  // The armoury behind the seats of the van: cut from this first model (tools/vehicles/bay.mjs) and used by the new one.
  async function bay(v) {
    const src = await grab('vehicles/van_bay.glb', 'bay'); if (!src?.isObject3D) return null; const m = src.clone(true), leds = lampSet(), N = n => m.getObjectByName(n); m.name = 'bay';
    m.traverse(o => { if (!o.isMesh) return; const n = o.material.name; if (o.name === 'wallmap' || n === 'map') { o.material = o.material.clone(); o.material.roughness = .9; } else if (leds[n]) o.material = leds[n]; else if (PLAIN[n]) o.material = PLAIN[n]; else if (!o.material.userData.done) { inside(o.material); o.material.userData.done = true; } o.castShadow = o.name === 'body_in'; o.receiveShadow = true; }); v.root.add(m);
    let away = false; const decor = N('decor'), hinge = { backL: N('doorL_hinge'), backR: N('doorR_hinge') }; return { group: m, dispose() { for (const k in leds) leds[k].dispose(); }, update(d, by) { m.visible = d < 60; /* SPEED: its pictures are gone when you are far away and back before you can see them */ if (d > 130 ? !away : d < 100 && away) { away = !away; ctx.gfx?.textures?.[away ? 'rest' : 'wake']?.(m); } cabin.inv.value.copy(v.root.matrixWorld).invert(); cabin.open.value = v.open; cabin.led.value = v.ledOn ? .85 : 0; leds.ledstrip.emissiveIntensity = v.ledOn ? 30 : 0; if (decor) decor.visible = v.open > .01 ? d < 80 : d < 9 + (decor.visible ? 1 : 0); for (const k in hinge) if (by[k]) { hinge[k].quaternion.copy(by[k].quaternion); hinge[k].visible = by[k].scale.x > .5; } } };
  }
  return { bay, load: () => grab('vehicles/van_bay.glb', 'bay') };
}
