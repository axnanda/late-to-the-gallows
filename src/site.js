// WARDEN's outpost at the old hill farm. The buildings are matter (src/farm): boards, beams, nails, tin. This file is the face to the rest
// of the game: the plan, what stands about, fences, cables and lamps, and what can be broken (relay mast, generator, server, cameras).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { sitePlan } from './site-plan.js'; import { fxFor } from './site-fx.js'; import { createFarm, installRooms } from './farm/index.js'; import { openAt } from './farm/rooms.js'; import { level } from './farm/ground.js'; import { farOf, simplifier } from './lod.js';
const url = p => new URL('../assets/models/' + p, import.meta.url).href, V3 = THREE.Vector3, M4 = THREE.Matrix4, rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// Call after terrain.ready and before createForest (it fills ctx.keepClear). Await site.ready for the models.
export function createSite(ctx) {
  level(ctx.terrain, THREE.DataUtils.toHalfFloat); const { scene, terrain } = ctx, H = terrain.height, plan = sitePlan(terrain.site, H), root = new THREE.Group(), fx = fxFor(ctx); root.name = 'site'; scene.add(root); plan.asMatter(); if (ctx.gfx) installRooms(THREE, ctx.gfx);
  (ctx.keepClear ||= []).push(...plan.keepClear); const targets = ctx.targets ||= []; let on = true, clock = 0, flick = 0;
  const lampMat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xffe2b0, emissiveIntensity: 60, roughness: .3 }), cams = [], anim = [], smokes = []; 

  // ---- materials: the shared photo textures, with a little weather painted on in world space, and sky light that
  // fades inside the buildings (nothing else in the scene would stop it there)
  const INDOOR = 'float indoorAt(vec3 p,vec3 n){ return 1.; }';   // the light inside the buildings comes from src/farm/rooms.js, for every material
  const VARY = 'varying vec3 vSite; varying vec3 vSiteN;', hook = (m, key, frag) => { const old = m.onBeforeCompile, ok = m.customProgramCacheKey?.bind(m); let k0 = ''; try { k0 = ok ? ok() : ''; } catch { } m.onBeforeCompile = (s, r) => { old?.call(m, s, r); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VARY).replace('#include <project_vertex>', '#include <project_vertex>\nvec4 siteP=vec4(transformed,1.); vec3 siteN=vec3(normal);\n#ifdef USE_INSTANCING\nsiteP=instanceMatrix*siteP; siteN=mat3(instanceMatrix)*siteN;\n#endif\nvSite=(modelMatrix*siteP).xyz; vSiteN=normalize(mat3(modelMatrix)*siteN);'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + VARY + '\n' + INDOOR).replace('#include <aomap_fragment>', key === 'scr' ? '#include <aomap_fragment>' : '#include <aomap_fragment>\nfloat inK=indoorAt(vSite,normalize(vSiteN)*(gl_FrontFacing?1.:-1.)); vec3 inC=mix(vec3(1.12,.98,.80),vec3(1.),inK)*inK; reflectedLight.indirectDiffuse*=inC; reflectedLight.indirectSpecular*=inC*inK;'); frag?.(s); }; m.customProgramCacheKey = () => k0 + 'site' + key; m.needsUpdate = true; return m; };
  const shade = m => { if (m && m.isMeshStandardMaterial && !m.userData.siteShade) { m.userData.siteShade = true; hook(m, 'in'); } return m; };
  const weather = (m, wet = .35, extra = '') => { m.userData.siteShade = true; return hook(m, wet + extra, s => { s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
float sh1(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); } float sn1(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(sh1(i),sh1(i+vec3(1,0,0)),f.x),mix(sh1(i+vec3(0,1,0)),sh1(i+vec3(1,1,0)),f.x),f.y),mix(mix(sh1(i+vec3(0,0,1)),sh1(i+vec3(1,0,1)),f.x),mix(sh1(i+vec3(0,1,1)),sh1(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
    .replace('#include <color_fragment>', `#include <color_fragment>
float wn=sn1(vSite*vec3(.9,.35,.9))*.6+sn1(vSite*vec3(3.1,1.1,3.1)+7.)*.4; diffuseColor.rgb*=mix(1.,.72+.5*wn,${wet.toFixed(2)}*1.4);
float north=clamp(vSiteN.x*.6-vSiteN.z*.5+max(vSiteN.y,0.)*.6,0.,1.), moss=smoothstep(.62,.86,wn+north*.16)*north*${wet.toFixed(2)}*step(.99,indoorAt(vSite,normalize(vSiteN))); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.052,.06,.026)*(.6+wn),moss);${extra}`); }); };
  const mats = {}, flat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .78, metalness: 0 }), line = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8 }), emit = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), glass = new THREE.MeshStandardMaterial({ color: 0x5d6a6c, roughness: .07, metalness: 0, transparent: true, opacity: .3, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.4 });
  // WARDEN's screens: a contour map of the valley with a slow sweep
  const screen = new THREE.MeshBasicMaterial({ color: 0xffffff }), scrU = { value: 0 }; hook(screen, 'scr', s => { s.uniforms.t = scrU; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float t; float sh(vec2 p){ return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5); } float sv(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(sh(i),sh(i+vec2(1,0)),f.x),mix(sh(i+vec2(0,1)),sh(i+vec2(1,1)),f.x),f.y); }').replace('#include <color_fragment>', 'vec2 q=vec2(vSite.x*.72-vSite.z*.694+abs(vSite.x*.694+vSite.z*.72)*.0,vSite.y); float h=sv(q*7.)+.5*sv(q*15.); float c=abs(fract(h*5.)-.5); float l=1.-smoothstep(0.,fwidth(h*5.)*.8,abs(c-.5)); float sw=fract(q.x*1.3-t*.07); vec2 b=fract(q*vec2(9.,11.)); float dot1=step(.93,sh(floor(q*vec2(9.,11.))))*(1.-smoothstep(.08,.12,length(b-.5)))*step(.4,fract(t*.8+sh(floor(q*9.)))); diffuseColor.rgb=vec3(.012,.028,.034)+vec3(.10,.42,.40)*l*.55+vec3(.05,.16,.16)*pow(sw,8.)+vec3(2.2,.5,.12)*dot1;'); });
  // wires in the air never get thinner than about a pixel, so they do not break into dots
  const lineU = { value: .001 }; line.onBeforeCompile = s => { s.uniforms.px = lineU; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float px;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed+=objectNormal*max(0.,distance((modelMatrix*vec4(position,1.)).xyz,cameraPosition)*px*.5-.011);'); };


  // One mesh per material for what is made here (cables).
  const bins = new Map();
  const cat = (a, T) => { let n = 0; for (const x of a) n += x.length; const o = new T(n); n = 0; for (const x of a) { o.set(x, n); n += x.length; } return o; };
  function empty(parent, origin) {                                  // turn the bins into meshes, relative to an origin when given
    for (const [k, b] of bins) { const g = new THREE.BufferGeometry(), p = cat(b.p, Float32Array); if (origin) for (let i = 0; i < p.length; i += 3) { p[i] -= origin.x; p[i + 1] -= origin.y; p[i + 2] -= origin.z; } g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(cat(b.n, Float32Array), 3)); g.setAttribute('uv', new THREE.BufferAttribute(cat(b.u, Float32Array), 2)); g.setAttribute('color', new THREE.BufferAttribute(cat(b.c, Float32Array), 3)); g.setIndex(new THREE.BufferAttribute(cat(b.i, Uint32Array), 1)); const m = new THREE.Mesh(g, mats[k]); m.name = 'site-' + k; m.castShadow = !['emit', 'screen', 'glass', 'decal', 'line'].includes(k) && !(k === 'flat' && !origin && parent === root); m.receiveShadow = k !== 'emit'; if (k === 'glass') m.renderOrder = 4; m.userData.heat = .1; parent.add(m); }
    bins.clear();
  }
  const mat = (x, y, z, yaw = 0, s = 1, pitch = 0, roll = 0) => new M4().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')), new V3(s, s, s));
  const small = [], ghost = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  // Repeated things: one instanced mesh per model part. list: matrices; tints optional.
  function many(node, list, tints, o = {}) {
    if (!list.length) return []; const out = []; node.updateMatrixWorld(true); node.traverse(q => { if (!q.isMesh) return; const i = new THREE.InstancedMesh(q.geometry, o.mat?.(q) || q.material, list.length), m = new M4(); list.forEach((w, k) => { i.setMatrixAt(k, m.multiplyMatrices(w, q.matrixWorld)); if (tints) i.setColorAt(k, tints[k]); }); i.castShadow = o.cast !== false && !o.proxy; i.receiveShadow = true; if (o.small) small.push(i); i.computeBoundingSphere(); i.name = 'site-' + node.name; i.userData.heat = .1; i.userData.local = q.matrixWorld.clone(); root.add(i); out.push(i); });
    if (o.proxy) {                                                 // a plain shape throws the shadow instead of thousands of triangles
      const b = new THREE.Box3().setFromObject(node), z = b.getSize(new V3()), c = b.getCenter(new V3()), g = o.proxy === 'cyl' ? new THREE.CylinderGeometry(z.x * .485, z.x * .485, z.y * .97, 14) : new THREE.BoxGeometry(z.x * .96, z.y * .96, z.z * .96), i = new THREE.InstancedMesh(g, ghost, list.length); g.translate(c.x, c.y, c.z); list.forEach((w, k) => i.setMatrixAt(k, w)); i.castShadow = true; i.computeBoundingSphere(); root.add(i); }
    return out;
  }
  // Cable lying on the ground or hanging between two points.
  function cable(pts, r, sides = 5, col = [.02, .02, .021], bin = 'flat') {
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), g = new THREE.TubeGeometry(curve, Math.max(4, pts.length * 4), r, sides), n = g.attributes.position.count, b = bins.get(bin) || { p: [], n: [], u: [], c: [], i: [], count: 0 }; bins.set(bin, b); const c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.set(col, i * 3);
    b.p.push(new Float32Array(g.attributes.position.array)); b.n.push(new Float32Array(g.attributes.normal.array)); b.u.push(new Float32Array(g.attributes.uv.array)); b.c.push(c); const ix = new Uint32Array(g.index.count); for (let i = 0; i < ix.length; i++) ix[i] = g.index.array[i] + b.count; b.i.push(ix); b.count += n; g.dispose();
  }
  const R = rng(5), lay = (x0, z0, x1, z1, wob = .5) => { const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 1.6)), p = []; for (let i = 0; i <= n; i++) { const t = i / n, e = Math.sin(t * Math.PI) * wob; const x = x0 + (x1 - x0) * t + (R() - .5) * e, z = z0 + (z1 - z0) * t + (R() - .5) * e; p.push(new V3(x, H(x, z) + .025, z)); } return p; };

  async function load() {
    const tl = new THREE.TextureLoader(), [mudD, mudN] = await Promise.all(['site-mud.webp', 'site-mud-n.webp'].map(f => tl.loadAsync(url(f))));
    const L = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), [A, B] = await Promise.all([L.loadAsync(url('../farm/yard.glb')), L.loadAsync(url('../farm/camera.glb'))]), N = {};
    for (const s of [A.scene, B.scene]) for (const o of s.children) N[o.name] = o;
    // collect the photo materials from the file and give them their settings
    for (const n of ['barn', 'house', 'shed', 'server', 'mast', 'fpanel', 'tarp', 'bale', 'booth']) N[n]?.traverse(o => { if (o.isMesh && !mats[o.material.name]) mats[o.material.name] = o.material; });
    const S = (n, f) => { const m = mats[n]; if (!m) return; m.vertexColors = true; m.side = THREE.FrontSide; f?.(m); };
    S('barn', m => { for (const k of ['normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) if (m[k]) { m[k] = m[k].clone(); m[k].repeat.set(2, 1); } m.metalnessMap = null; m.metalness = 0; m.normalScale.set(1.2, 1.2); weather(m, .3); }); S('clap', m => { m.metalness = 0; weather(m, .22); }); S('iron', m => { m.side = THREE.DoubleSide; weather(m, .25); }); S('shingle', m => { weather(m, .5); }); S('field', m => weather(m, .5)); S('granite', m => { m.color.setScalar(2.35); /* the picture is a wet stone's: .11 of the light, field stones give back .25 */ weather(m, .5, ' float li=smoothstep(.62,.72,sn1(vSite*8.))*smoothstep(.4,.7,sn1(vSite*2.3+3.)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.36,.39,.32),li*.5);'); }); S('timber', m => weather(m, .3)); S('hay', m => { m.side = THREE.DoubleSide; m.metalness = 0; weather(m, .2); }); S('paint', m => { m.side = THREE.DoubleSide; weather(m, .16); }); S('steel', m => weather(m, .2));
    S('decal', m => { m.transparent = true; m.alphaTest = .02; m.depthWrite = false; m.roughness = .6; m.polygonOffset = true; m.polygonOffsetFactor = -1; }); S('wire', m => { m.transparent = true; m.alphaTest = .05; m.depthWrite = false; m.side = THREE.DoubleSide; m.roughness = .55; m.metalness = .3; if (m.map) m.map.anisotropy = 8; });
    for (const o of B.scene.children) o.traverse(q => { if (q.isMesh) shade(q.material); }); shade(flat); mats.line = line; mats.flat = flat; mats.emit = emit; mats.screen = screen; mats.glass = glass; { const w = []; N.fpanel?.traverse(o => { if (o.isMesh && o.material.name === 'wire') w.push(o); }); if (w[0]) { const o = w[0], U = o.geometry.attributes.uv, P = o.geometry.attributes.position, a = [1e9, 1e9, -1e9, -1e9], b = new THREE.Box3(), k = new V3(); N.fpanel.updateMatrixWorld(true); for (let i = 0; i < U.count; i++) { a[0] = Math.min(a[0], U.getX(i)); a[1] = Math.min(a[1], U.getY(i)); a[2] = Math.max(a[2], U.getX(i)); a[3] = Math.max(a[3], U.getY(i)); b.expandByPoint(k.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld)); } b.getSize(k); netTile = [k.x / (a[2] - a[0]), k.y / (a[3] - a[1])]; net(); } }

    // ---- one-off things, one mesh per material (the line along the west road is PLACES')
    const O = plan.objectives, G0 = O.generator, S0 = O.server;
    // cable runs on the ground: generator to barn to server, server to mast, lamps to the generator
    const run = (a, b, r = .022, n = 1) => { for (let i = 0; i < n; i++) cable(lay(a[0] + (R() - .5) * .2, a[1] + (R() - .5) * .2, b[0] + (R() - .5) * .2, b[1] + (R() - .5) * .2, .9), r, 6); };
    for (const q of plan.lamps) if (!q.wall) run([q.x, q.z], Math.hypot(q.x - S0.x, q.z - S0.z) < 20 ? [S0.x, S0.z] : [G0.x, G0.z], .012);
    empty(root);

    // ---- lamps
    glow(plan.lamps.map(l => new V3(l.x - Math.sin(l.yaw) * .18, l.wall ? l.y + .25 : l.y + 2.38, l.z - Math.cos(l.yaw) * .18)), plan.lamps.map(l => l.yaw));

    // ---- fences, rails and walls
    const tint = (n, lo, hi) => Array.from({ length: n }, () => new THREE.Color().setScalar(lo + (hi - lo) * R()));
    const rp = [], rl = [], st = [[], [], [], [], [], []], sc = [[], [], [], [], [], []];
    const each = (p, step, f) => { for (let i = 0; i + 1 < p.length; i++) { const [x0, z0] = p[i], [x1, z1] = p[i + 1], L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / step)); f(x0, z0, x1, z1, L, n, i === p.length - 2); } };
    for (const w of plan.rails) each(w.p, 2.9, (x0, z0, x1, z1, L, n, last) => { const yaw = Math.atan2(-(z1 - z0), x1 - x0); for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; if (i < n || last) rp.push(mat(x, H(x, z), z, yaw + (R() - .5) * .2, 1, (R() - .5) * .09, (R() - .5) * .09)); if (i < n) for (const y of [.38, .74, 1.08]) { if (R() < .1) continue; const X = x0 + (x1 - x0) * (i + .5) / n, Z = z0 + (z1 - z0) * (i + .5) / n, ax = x0 + (x1 - x0) * (i + 1) / n, az = z0 + (z1 - z0) * (i + 1) / n, d = R() < .07 ? .22 : 0; rl.push(mat(X, (H(x, z) + H(ax, az)) / 2 + y - d * .5 + (R() - .5) * .04, Z, yaw + (R() - .5) * .03, 1, 0, Math.atan2(H(ax, az) - H(x, z), L / n) + (R() - .5) * .04 + d)); } } });
    many(N.railpost, rp, tint(rp.length, .7, 1.1)); many(N.rail, rl, tint(rl.length, .7, 1.1));
    // dry stone: big stones low, smaller and flatter ones on top, a few tumbled off
    const SW = [.62, .5, .42, .74, .36, .55], SH = [.3, .26, .34, .24, .22, .4], stone = (k, m) => { st[k].push(m); sc[k].push(((v, w) => new THREE.Color(v * (1 + .1 * w), v, v * (1 - .12 * w)))(.6 + R() * .6, R() * 1.5 - .5)); };
    for (const w of plan.walls) each(w.p, 1, (x0, z0, x1, z1, L) => { const ux = (x1 - x0) / L, uz = (z1 - z0) / L, yaw = Math.atan2(-uz, ux); for (const [y, off, big] of [[.1, .24, 1.3], [.1, -.24, 1.3], [.36, .19, 1.1], [.36, -.19, 1.1], [.6, .02, 1.25], [.82, 0, .95]]) { let t = -.1; while (t < L) { const k = Math.floor(R() * 6), s = big * (.85 + R() * .35), l = SW[k] * s * .84, X = x0 + ux * (t + l / 2) + -uz * (off + (R() - .5) * .1), Z = z0 + uz * (t + l / 2) + ux * (off + (R() - .5) * .1), dip = .12 * Math.sin((t + x0) * .7) + .08 * Math.sin(t * 1.9 + z0); if (y < .7 || R() > .18 + dip * 2) stone(k, mat(X, H(X, Z) + y + SH[k] * s * .12 + (y > .3 ? dip * y : 0), Z, yaw + (R() - .5) * .35 + (R() < .5 ? Math.PI : 0), s, (R() - .5) * .22, (R() - .5) * .2)); t += l; } } for (let t = 0; t < L; t += 3 + R() * 6) { const k = Math.floor(R() * 6), side = R() < .5 ? -1 : 1, X = x0 + ux * t - uz * side * (.6 + R() * .8), Z = z0 + uz * t + ux * side * (.6 + R() * .8); stone(k, mat(X, H(X, Z) + .06, Z, R() * 6, .7 + R() * .5, R() - .5, R() - .5)); } });
    /* SPEED: 2500 stones of 108 triangles were drawn whole from every place in the valley: now only those in sight, plain ones beyond 22 m */
    await simplifier; st.forEach((l, k) => { if (!l.length) return; const N1 = N['stone_' + k]; if (ctx.gfx?.renderer?.isWebGLRenderer !== true) return many(N1, l, sc[k], { mat: () => mats.granite, cast: false }); N1.updateMatrixWorld(true); N1.traverse(q => { if (!q.isMesh) return; const b = ctx.gfx.batch([q.geometry, farOf(q.geometry, .16, .2)], mats.granite || q.material, l.length, { at: [0, 22], cast: [0, 0, 0], name: 'site-stone_' + k, parent: root, least: .0006 }), m = new M4(); for (const o of b.main) o.userData.heat = .1; l.forEach((w, i) => b.add(m.multiplyMatrices(w, q.matrixWorld), sc[k][i])); }); });
    // a plain core inside the wall blocks light through the gaps and casts the shadow for all those stones
    { const P = [], I = []; for (const w of plan.walls) each(w.p, 2, (x0, z0, x1, z1, L, n) => { const ox = -(z1 - z0) / L * .24, oz = (x1 - x0) / L * .24; for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n, y = H(x, z), b = P.length / 3; P.push(x + ox, y - .2, z + oz, x + ox * .6, y + .64, z + oz * .6, x - ox * .6, y + .64, z - oz * .6, x - ox, y - .2, z - oz); if (i < n) for (let k = 0; k < 3; k++) I.push(b + k, b + k + 4, b + k + 1, b + k + 1, b + k + 4, b + k + 5); } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setIndex(I); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x0b0a09, roughness: 1, side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; m.name = 'site-core'; root.add(m); }

    // cameras follow the brain's units
    const camL = plan.cameras.map(c => mat(c.x, c.y, c.z, c.yaw)); const im = many(N.camera, camL, null, { cast: false }); plan.cameras.forEach((c, i) => cams.push({ ...c, i, im, alive: true, yaw: c.yaw, last: 9 }));
    mudPatch(mudD, mudN);
    site.loaded = true; site.models = N;
  }
  let netTile = null; const net = () => { const n = farm?.painter?.net; if (n && netTile && !n.mesh) { n.dress(mats.wire, netTile); } };
  const O_ = plan.objectives; for (const k in O_) O_[k].y0 = O_[k].y;

  // ---- soft halo around each lamp, facing the lens
  let glowMat = null; function glow(pos, yaws) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos.flatMap(p => p.toArray())), 3)); g.setAttribute('dir', new THREE.BufferAttribute(new Float32Array(yaws.flatMap(y => [-Math.sin(y), 0, -Math.cos(y)])), 3)); glowMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 1 }, h: { value: 540 } }, vertexShader: 'attribute vec3 dir; uniform float h; varying float f; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); vec3 d=normalize(mat3(viewMatrix)*dir); f=pow(max(0.,dot(d,normalize(-p.xyz))),3.); p.xyz+=normalize(-p.xyz)*.25; gl_Position=projectionMatrix*p; gl_PointSize=clamp(h*projectionMatrix[1][1]*1.5/-p.z,2.,260.); }', fragmentShader: 'uniform float k; varying float f; void main(){ float r=length(gl_PointCoord-.5)*2.; if(r>1.) discard; float a=pow(1.-r,3.)*.5+pow(1.-r,14.)*3.; gl_FragColor=vec4(vec3(1.,.82,.58)*a*f*k*2.6,1.); }' }); g.attributes.position.userData_y = pos.map(p => p.y); glowMat.userData.pos = g.attributes.position; const p = new THREE.Points(g, glowMat); p.frustumCulled = false; p.renderOrder = 9; root.add(p); }

  // ---- churned mud: from the road to the barn, the sheds and the gate, with wheel ruts, laid just over the ground
  function mudPatch(mudD, mudN) {
    const ab = (a, b) => [plan.x + a * .72 - b * .694, plan.z - a * .694 - b * .72], tracks = [[[8, 2], [3, 7], [0, 13]], [[-14, 2], [-20, 7], [-23, 14], [-25, 20]], [[14, 3], [15, 10], [18, 18], [20, 23]], [[-10, -3], [-14, -10], [-16, -18]], [[-6, 9], [-16, 12], [-21, 12]], [[0, 9], [10, 9], [16, 14]]].map(t => new THREE.CatmullRomCurve3(t.map(q => { const p = ab(...q); return new V3(p[0], 0, p[1]); })).getSpacedPoints(24));
    const X0 = plan.x - 34, Z0 = plan.z - 36, W = 66, D = 74, st = .5, nx = W / st, nz = D / st, idx = new Int32Array((nx + 1) * (nz + 1)).fill(-1), P = [], U = [], C = [], I = []; const nz2 = (x, z) => .5 + .5 * Math.sin(x * .9 + 1.3 * Math.sin(z * .7)) * Math.sin(z * 1.1 + Math.sin(x * .6));
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = X0 + i * st, z = Z0 + j * st; let d = 1e9; for (const t of tracks) for (let q = 0; q < t.length - 1; q++) { const a = t[q], b = t[q + 1], dx = b.x - a.x, dz = b.z - a.z, f = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz))); d = Math.min(d, Math.hypot(x - a.x - dx * f, z - a.z - dz * f)); } const k = Math.max(0, Math.min(1, (3.4 + nz2(x, z) * 1.6 - d) / 2.4)); if (k <= 0) continue; const rut = Math.exp(-(((d - .85) / .22) ** 2)), berm = Math.exp(-(((d - 1.25) / .2) ** 2)) + .6 * Math.exp(-((d / .35) ** 2)); idx[j * (nx + 1) + i] = P.length / 3; P.push(x, H(x, z) + .015 + .03 * k + (berm * .03 - rut * .015) * k, z); U.push(x / 2.1, z / 2.1); C.push(nz2(x * .6 + 4, z * .6), Math.min(1, d / 5), 0, k); }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = idx[j * (nx + 1) + i], b = idx[j * (nx + 1) + i + 1], c = idx[(j + 1) * (nx + 1) + i], d = idx[(j + 1) * (nx + 1) + i + 1]; if (a < 0 || b < 0 || c < 0 || d < 0) continue; I.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(U), 2)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(C), 4)); g.setIndex(I); g.computeVertexNormals();
    for (const t of [mudD, mudN]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; } mudD.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.MeshStandardMaterial({ map: mudD, normalMap: mudN, roughness: 1, vertexColors: true, normalScale: new THREE.Vector2(.75, .75), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    // soft ragged edge; colour g holds the distance from the wheel track, so ruts stay sharp whatever the mesh is
    m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `float ml=dot(diffuseColor.rgb,vec3(.33)); float dt=vColor.g*5.+(ml-.07)*1.6, cut=.5+.5*vColor.r; float rut=exp(-pow((dt-.85)/.24,2.))*cut, tread=.5+.5*sin(vMapUv.y*46.+vMapUv.x*20.); float wetk=clamp(rut*1.1+smoothstep(.62,.95,vColor.r)*smoothstep(.5,.95,vColor.a)*smoothstep(.075,.035,ml)*.8,0.,1.);
diffuseColor.rgb*=mix(.92,.42,wetk)*(1.-.18*rut*tread); diffuseColor.a=smoothstep(.12,.5,vColor.a+(ml-.07)*2.5);`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.95,.42,wetk*(.4+.6*vColor.r));'); };
    const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.name = 'site-mud'; o.userData.heat = .12; root.add(o); mats.mud = m;
  }

  // ---- what can be hit
  const prop = n => plan.props.find(p => p.m === n);
  for (const id in O_) Object.assign(O_[id], { id, alive: true, hp: 100, max: 100 });      // their parts are matter: src/farm/layer.js counts what still works
  plan.cameras.forEach(c => targets.push({ camera: c.id, hit(ox, oy, oz, dx, dy, dz, max) { const k = cams.find(q => q.id === c.id); if (!k?.alive) return null; const t = (c.x - ox) * dx + (c.y - oy) * dy + (c.z - oz) * dz; if (t < 0 || t > max) return null; return (ox + dx * t - c.x) ** 2 + (oy + dy * t - c.y) ** 2 + (oz + dz * t - c.z) ** 2 < .055 ? { t, part: 'body', kind: 'metal' } : null; }, onHit() { camDown(cams.find(q => q.id === c.id)); } }));
  // A camera is hit, or what it hangs on is gone. fell: it drops off as a thing of matter.
  function camDown(k, fell) {
    if (!k) return; const M = ctx.matter; if (k.alive) { k.alive = false; fx.sparks(k.x, k.y, k.z, 22, 0, 0, 0, 5); fx.puff(k.x, k.y, k.z, { r: .12, a: .5 }); const u = ctx.brain?.units.find(q => q.id === k.id); if (u) { ctx.brain.kill(u); ctx.brain.noise({ x: k.x, y: k.y, z: k.z, kind: 'glass', loud: 30 }); } }
    if (fell && !k.off) { k.off = true; k.last = 99; const bp = farm?.bp.camera; if (M && bp) { const t = M.spawn(bp, { x: k.x, y: k.y - .06, z: k.z, yaw: k.yaw, quiet: true, by: 'world' }); if (t) t.debris = true; } }
  }
  let camT = 0; const hung = k => { if (k.post) return !k.post.gone && k.post.parts.some(p => p.tags?.has('top') && p.body?.fixed); const P = ctx.matter.phys; for (let i = 0; i < 8; i++) { const a = i * .785; if (P.cast(k.x, k.y - .1, k.z, Math.cos(a), 0, Math.sin(a), 1.1, P.GROUPS.solids)) return true; } return false; };

  let farm = null, doorT = 0, eyes = 1, lampT = 0; const look = [], left = [];
  // Walls that are no longer there stop blocking ways; doors open for people and fall shut behind them.
  function walls(dt) {
    for (const e of farm.holes) for (const b of plan.all) if (b.farm && !b.door && !b.dead && !look.includes(b) && Math.hypot(b.x - e.x, b.z - e.z) < b.rad + (e.r || 1)) look.push(b); farm.holes.length = 0; const M = ctx.matter;
    for (let n = 0; n < 3 && look.length; n++) { const b = look.shift(), nx = b.s, nz = b.c, k = b.hz + .3; let open = 0, all = 0; const base = Math.max(b.y0, plan.floor(b.x, b.z, b.y1) === -Infinity ? H(b.x, b.z) : plan.floor(b.x, b.z)), tall = [.35, .9, 1.5].map(h => base + h).filter(y => y < b.y1 - .06); if (!tall.length) tall.push((b.y0 + b.y1) / 2);       // (the piece over a door is .35 m high: look through its middle)
      for (const f of [-.6, 0, .6]) for (const y of tall) { all++; const x = b.x + b.c * b.hx * f, z = b.z - b.s * b.hx * f; if (!M.phys.cast(x - nx * k, y, z - nz * k, nx, 0, nz, k * 2, M.phys.GROUPS.solids)) open++; } if (all && open / all > .72) { b.dead = b.gone = true; ctx.events?.emit('site:hole', { x: b.x, z: b.z, yaw: b.yaw, of: b.of }); } }
    if ((doorT -= dt) > 0) return; doorT = .2; for (const u of ctx.brain?.units || []) { if (!u.alive || !(u.K?.person || u.kind === 'guard' || u.kind === 'officer') || Math.abs(u.x - plan.x) > 75 || Math.abs(u.z - plan.z) > 75) continue; for (const d of farm.doors) { if (d.locked || d.link.cut || d.goal > .4 && d.open > .4 || Math.hypot(d.x - u.x, d.z - u.z) > 1.7 || Math.abs(d.y - u.y) > 1.3) continue; farm.door(d, 1, u); if (!left.some(q => q.d === d)) left.push({ d, t: 5, k: d.goal0 ?? 0 }); } }
    for (let i = left.length; i--;) { const q = left[i]; if ((q.t -= .2) > 0) continue; const near = (ctx.brain?.units || []).some(u => u.alive && Math.hypot(q.d.x - u.x, q.d.z - u.z) < 1.9), p = ctx.player?.pos; if (near || p && Math.hypot(q.d.x - p.x, q.d.z - p.z) < 1.6) { q.t = 1.5; continue; } farm.door(q.d, 0, null, true); left.splice(i, 1); }
  }
  const site = {
    plan, root, ready: null, loaded: false, cover: plan.cover, routes: plan.routes, posts: plan.posts, objectives: O_, cameras: cams, parking: plan.parking, keepClear: plan.keepClear, mats,
    solids: plan.solids, sight: plan.sight, blocked: plan.blocked, push: plan.push, floor: plan.floor, boxes: plan.all, doors: plan.doors, windows: plan.windows, openings: plan.openings, rooms: plan.rooms, rigs: plan.rigs, wells: plan.wells, stairs: plan.stairs, roomAt: plan.roomAt, climbs: plan.climbs, hides: plan.hiding, openAt, farm: null, door: (id, k, by) => farm?.door(id, k, by), doorAt: (...a) => farm?.doorAt(...a) || null,
    // Called by main.js once the matter engine runs: the buildings go up. Await it.
    async build() { if (!ctx.matter || farm) return; const f = createFarm(ctx, { yard: plan.yard }); await f.ready; farm = site.farm = f; f.site = site; f.hides = plan.hides; f.climb = plan.climb; f.rooms_ = plan.rooms; net();
      // For the sound: every room with its echo, its doors and how much of its walls is gone (F.rooms is the light in them).
      const ECHO = { house: 'house', ell: 'house', milk: 'house', barn: 'barn', trailer: 'trailer', server: 'trailer', booth: 'cabin', latrine: 'cabin' }, whole = {}; for (const id in f.things) whole[id] = f.things[id].parts.length;
      f.roomList = plan.rooms.map(m => ({ id: m.id, of: m.of, sound: m.y1 < (plan.buildings.find(b => b.id === m.of)?.y ?? -1e9) + .3 ? 'culvert' : ECHO[m.of] || 'shed', x: m.x, z: m.z, yaw: m.yaw, hx: m.hx, hz: m.hz, y0: m.y0, y1: m.y1, doors: m.doors.flatMap(d => f.byName[d] ? [d] : [d + 'L', d + 'R'].filter(q => f.byName[q])), get hurt() { const t = f.things[m.of]; return !t || t.gone ? 1 : Math.max(0, Math.min(1, (1 - t.parts.length / (whole[m.of] || t.parts.length)) * 2.5)); } })); f.seats = plan.rigs.map(q => ({ ...q, seat: 'trailer' })); f.docks = plan.docks; for (const c of plan.cameras) { const k = cams.find(q => q.id === c.id); if (k) k.post = c.post && f.things[c.post]; } },
    ray(ox, oy, oz, dx, dy, dz, max = 2000) { const h = plan.ray(ox, oy, oz, dx, dy, dz, max, true); return h ? { t: h.t, kind: h.kind, box: h.box } : null; },
    // 0 outside .. 1 deep inside a building: dim the sky light on people and guns by this.
    indoor(x, y, z) { return Math.max(0, Math.min(1, 1.08 - 1.15 * Math.sqrt(openAt(x, y, z)))); },
    // Give another module's material the same dim sky light indoors (people, guns): site.shade(material).
    shade: m => m,
    // The barrier on the road. arm: from the post to the tip; it blocks cars while open is false.
    gate: (() => { const q = plan.props.find(p => p.m === 'boom'); return { x: q.x, z: q.z, open: false, t: 0, arm: [q.x, q.z, q.x + Math.cos(q.yaw) * 6.4, q.z - Math.sin(q.yaw) * 6.4] }; })(), openGate(v = true) { site.gate.open = v; },
    get power() { return on; },
    setPower(v) { if (on === v) return; on = v; ctx.events?.emit('power', { on: v }); for (const c of plan.cameras) { const u = ctx.brain?.units.find(q => q.id === c.id); if (u) u.on = v; } },
    // Overload from the deck: lamps flare, then everything dies.
    overload() { if (!O_.generator.alive) return; flick = 1.6; setSoon(1.6, () => site.destroy('generator')); },
    // Break one of the three by force (charge, overload). What they are made of does the rest: it burns, falls, flies.
    destroy(id, dir) {
      const o = O_[id], M = ctx.matter; if (!o || !o.alive) return; const y = o.y0;
      if (id === 'relay') { fx.sparks(o.x, y + 1, o.z, 60, 0, .6, 0, 9); farm?.layer?.fell(dir ? dir.x : .67, dir ? dir.z : -.74, 'you'); }
      else { if (M) { M.explode({ x: o.x, y: y + 1, z: o.z, power: id === 'generator' ? .55 : .4, by: 'you' }); const t = farm?.things[id === 'generator' ? 'genset' : 'server']; if (t && !t.gone) M.ignite?.(t.parts.find(p => p.tags?.has('vital')) || t); } else { fx.burst(o.x, y + 1.2, o.z, 1.5); ctx.brain?.noise({ x: o.x, y: y + 1, z: o.z, kind: 'explosion', loud: 700 }); } }
      site.lost(id);
    },
    // One of the three has stopped for good, whatever did it.
    lost(id) {
      const o = O_[id]; if (!o || !o.alive) return; o.alive = false; o.hp = 0; for (const b of plan.all) if (id === 'relay' && b.of === 'mast') b.dead = b.gone = true;
      if (id === 'relay') { setSoon(2.6, () => { if (!ctx.mission?.loading) ctx.brain?.noise({ x: o.x, y: o.y0, z: o.z, kind: 'explosion', loud: 350 }); }); ctx.brain?.relayDown(); } else { smokes.push({ x: o.x, y: o.y0 + 1.4, z: o.z, t: 0, big: id === 'generator' ? 1 : .8 }); if (id === 'server') for (const c of plan.cameras) { const u = ctx.brain?.units.find(q => q.id === c.id); if (u) u.on = false; } else if (!ctx.mission?.layers) site.setPower(false); }
      ctx.events?.emit('objective', { id, destroyed: true });
    },
    // Put everything back for another go.
    reset() { farm?.reset(); for (const b of plan.all) if (b.farm && !b.door) b.dead = b.gone = false; while (undo.length) undo.pop()(); anim.length = smokes.length = soon.length = 0; flick = 0; for (const k in O_) { O_[k].alive = true; O_[k].hp = O_[k].max; } for (const b of plan.all) if (b.of === 'mast') b.dead = b.gone = false; for (const c of cams) { c.alive = true; c.off = false; c.last = 9; } on = true; site.gate.open = site.gate.was = false; site.gate.broken = false; site.gate.t = 0; },
    update(dt) {
      clock += dt; for (let i = soon.length - 1; i >= 0; i--) if ((soon[i].t -= dt) <= 0) { const f = soon[i].f; soon.splice(i, 1); f(); } for (let i = anim.length - 1; i >= 0; i--) if (anim[i].step(dt, anim[i])) anim.splice(i, 1);
      flick = Math.max(0, flick - dt); const k = on ? flick ? .4 + 2.4 * Math.abs(Math.sin(clock * 37) * Math.sin(clock * 23)) : 1 - .03 * Math.sin(clock * 47) : 0; lampMat.emissiveIntensity = 60 * k; if (glowMat) { glowMat.uniforms.k.value = k; glowMat.uniforms.h.value = ctx.renderer?.domElement?.height || 720; }
      if (site.light) site.light.intensity = on ? site.light.userData.power * k : 0;
      // generator exhaust, burning wrecks
      const G = O_.generator, runs = ctx.mission?.layers ? ctx.mission.layers.power?.gen === 'running' : on; if (G.alive && runs && (site.exh = (site.exh || 0) - dt) < 0) { site.exh = .16; const q = plan.local({ x: G.x, z: G.z, yaw: prop('genset').yaw }, .2, -.33); fx.puff(q[0], G.y0 + 2.5, q[1], { r: .07, grow: .5, a: .16, life: 1.7, vy: 1.7, c: [.09, .09, .095] }); }
      for (const s of smokes) { s.t += dt; s.n = (s.n || 0) - dt; if (s.n < 0 && s.t < 90) { s.n = .11 + s.t * .002; fx.puff(s.x + (Math.random() - .5) * .8, s.y, s.z + (Math.random() - .5) * .8, { r: .55 * s.big, grow: 1.25, a: .8, life: 5.5, vy: 2.4, c: [.03, .028, .027] }); if (s.t < 40) fx.puff(s.x + (Math.random() - .5) * .9, s.y - .4, s.z + (Math.random() - .5) * .6, { r: .2, grow: .4, a: .7, life: .5, vy: 1.8, c: [.5, .2, .05], hot: 1 }); } }
      { const g = site.gate, d = farm?.byName.boom?.[0]; if (d) { if (d.link.cut) g.broken = true; else if (g.broken) { ctx.matter.things.cutLink(d.link); d.link.a.body?.rb?.wakeUp(); } else { if (g.open !== !!g.was) { g.was = g.open; farm.door('boom', g.open ? 1 : 0); g.move = 4; } if (g.move > 0) g.move -= dt; g.t = d.open; } } else g.t += clamp1((g.open ? 1 : 0) - g.t, dt * .45); }
      // a floodlight that was shot out or knocked over has no halo
      if (farm && glowMat && (lampT -= dt) < 0) { lampT = .5; const P = glowMat.userData.pos; plan.lamps.forEach((l, i) => { const t = farm.things[l.id], v = t && !t.gone && t.anchored && t.parts.some(p => p.tags?.has('flood') && !p.gone && p.body?.fixed); if (v !== (l.alive ?? true)) { l.alive = v; P.setY(i, v ? P.userData_y[i] : -1e4); P.needsUpdate = true; } }); }
      if (farm && (camT -= dt) < 0) { camT = .7; for (const k of cams) if (!k.off && !hung(k)) camDown(k, true); }
      // cameras turn with the brain
      for (const c of cams) { const u = ctx.brain?.units.find(q => q.id === c.id); if (u) c.yaw = u.yaw; const y = c.alive ? c.yaw : c.yaw, p = c.alive ? -.32 : -1.1; if (Math.abs(y - c.last) + (p !== c.lp ? 1 : 0) < .004) continue; c.last = y; c.lp = p; for (const m of c.im) { tm.multiplyMatrices(mat(c.x, c.y, c.z, y + Math.PI, c.off ? 1e-4 : 1, -p), m.userData.local); m.setMatrixAt(c.i, tm); m.instanceMatrix.needsUpdate = true; } }
      scrU.value = clock; lineU.value = 2 * Math.tan(ctx.camera.fov * Math.PI / 360) / Math.max(400, ctx.renderer?.domElement?.height || 720); if (farm) {
        farm.update(dt, ctx.camera); walls(dt);
        // Eyes get used to the dark of a barn in a second or two; the renderer's own exposure alone does not go that far.
        if (ctx.gfx?.view) { const e = ctx.camera.position, open = openAt(e.x, e.y, e.z), want = Math.max(1, Math.min(3.2, (.45 / Math.max(open, .02)) ** .62)); eyes += (want - eyes) * (1 - Math.exp(-dt * (want > eyes ? .9 : 2.2))); ctx.gfx.view.exposure = eyes; }
      }
      if (ctx.enemyFxOwner === undefined) ctx.enemyFxOwner = site; if (ctx.enemyFxOwner === site) fx.update(dt, ctx.state?.wind);
    },
  };
  const undo = [], clamp1 = (d, m) => Math.max(-m, Math.min(m, d)), soon = [], setSoon = (t, f) => soon.push({ t, f }), tm = new M4();
  { const b = plan.buildings[0], q = plan.local(b, .4, .9); const l = new THREE.PointLight(0xffd9a0, 0, 11, 2); l.position.set(q[0], b.y + 2.9, q[1]); l.userData.power = 26; if (ctx.siteLight !== false && !ctx.gfx?.light) { root.add(l); site.light = l; } }
  site.ready = load(); return site;
}
