// The sun and its four shadow maps. Map 0 and 1 follow the view, map 2 lies round the player and is kept until something in it
// changes, map 3 is the whole valley, drawn once. Every map gets its own short list of things that can throw a shadow into it.
import * as THREE from 'three';

const V3 = THREE.Vector3, BACK = 1500, NONE = [], sph = new THREE.Sphere();
const SIZES = [ // width, height of maps 0, 1, 2 and the far one, by quality
  { near: [[1024, 1024], [1024, 1024], [1024, 512]], far: [2048, 1024] },
  { near: [[2048, 2048], [2048, 2048], [2048, 1024]], far: [4096, 2048] },
  { near: [[2048, 2048], [2048, 2048], [4096, 2048]], far: [4096, 2048] },
  /* CONSOLE: finer where it is coarse (map 1: 2 cm, map 2: 8 cm, the valley: 40 cm); 205 MB */ { near: [[2048, 2048], [3072, 3072], [6144, 3072]], far: [6144, 3072], soft: 1.5 /* maps 2 and 3 only: their edges stay as wide in metres as at Full. Maps 0 and 1 reckon in metres (sunTaps in gfx.glsl.js) */ },
];
const REACH2 = 240;                                                               // metres round the player in map 2

export function createSun({ renderer, scene, camera, sunDir, sunCol, REV, fast }) {
  const suns = [0, 1, 2, 3].map(i => { const l = new THREE.DirectionalLight(0xffffff, i ? 0 : 1); if (!i) l.color.copy(sunCol); l.name = i ? 'sunMap' + i : 'sun'; l.castShadow = true; l.shadow.camera._reversedDepth = !!REV; l.shadow.autoUpdate = false; l.shadow.needsUpdate = true; scene.add(l, l.target); return l; });
  const f3 = suns[3], ax = new V3(), ay = new V3(), sets = [0, 1, 2].map(i => { const g = new THREE.Group(); g.name = 'cast' + i; g.visible = false; scene.add(g); return g; }), fills = [];
  let farDirty = true, farScene = null, all = 4, dirty2 = true, slow2 = false, since2 = 0, sizes = SIZES[1];
  const stats = { redraws: [0, 0, 0], casters: [0, 0, 0] };

  // What map i covers, for whoever fills its list.
  class Box {
    constructor(i) { this.i = i; this.c = new V3(); this.r = 0; this.ax = ax; this.ay = ay; this.sun = sunDir; this.texel = .01; this.u0 = this.v0 = this.d0 = -1; this.u1 = this.v1 = this.d1 = 1; this.at = new V3(1e9, 0, 0); this.zoom = 0; }
    // Can a ball throw a shadow on something seen through this map? (Across, up, and not behind everything.)
    hits(x, y, z, r) { x -= this.c.x; y -= this.c.y; z -= this.c.z; const u = x * ax.x + z * ax.z; if (u + r < this.u0 || u - r > this.u1) return false; const v = x * ay.x + y * ay.y + z * ay.z; if (v + r < this.v0 || v - r > this.v1) return false; return x * sunDir.x + y * sunDir.y + z * sunDir.z + r > this.d0; }
    // The same for an upright thing (a tree): foot x, y, z, height H, half width w.
    casts(x, y, z, H, w) { x -= this.c.x; y -= this.c.y; z -= this.c.z; const u = x * ax.x + z * ax.z; if (u + w < this.u0 || u - w > this.u1) return false; const v = x * ay.x + y * ay.y + z * ay.z; if (v + H * ay.y + w * .25 < this.v0 || v - w * .25 > this.v1) return false; return x * sunDir.x + (y + H) * sunDir.y + z * sunDir.z + w > this.d0; }
    // A block standing straight in the world (centre, half sizes).
    brick(x, y, z, hx, hy, hz) { x -= this.c.x; y -= this.c.y; z -= this.c.z; const u = x * ax.x + z * ax.z, eu = hx * Math.abs(ax.x) + hz * Math.abs(ax.z); if (u + eu < this.u0 || u - eu > this.u1) return false; const v = x * ay.x + y * ay.y + z * ay.z, ev = hx * Math.abs(ay.x) + hy * Math.abs(ay.y) + hz * Math.abs(ay.z); if (v + ev < this.v0 || v - ev > this.v1) return false; return x * sunDir.x + y * sunDir.y + z * sunDir.z + hx * Math.abs(sunDir.x) + hy * Math.abs(sunDir.y) + hz * Math.abs(sunDir.z) > this.d0; }
    // For a cell of many things: a square of half side s whose heights run from lo to hi.
    square(x, z, s, lo, hi) { return this.brick(x, (lo + hi) / 2, z, s, (hi - lo) / 2, s); }
  }
  const box = [0, 1, 2].map(i => new Box(i));

  function axes() { ax.set(0, 1, 0).cross(sunDir).normalize(); ay.copy(sunDir).cross(ax).normalize(); const w = 1024 * (Math.abs(ax.x) + Math.abs(ax.z)) + 20, c = f3.shadow.camera, h = 1331 * sunDir.y + 184; f3.target.position.set(0, 380, 0); f3.position.copy(f3.target.position).addScaledVector(sunDir, 2200); c.left = -w; c.right = w; c.top = h; c.bottom = -h; c.near = 10; c.far = 4400; c.updateProjectionMatrix(); }
  // Maps 2 and 3 need no finer steps than 2 bytes give (3 cm against .39 m of play there, 7 cm against 5 m): 21 MB less at Medium, 34 at Full, 75 at Console.
  const target = (w, h, i = 0) => { // a map without the colour layer three.js would add: one byte a pixel instead of four
    const m = new THREE.WebGLRenderTarget(w, h, { format: THREE.RedFormat, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), d = m.depthTexture = new THREE.DepthTexture(w, h, i > 1 ? THREE.UnsignedShortType : THREE.UnsignedIntType); d.format = THREE.DepthFormat; d.compareFunction = REV ? THREE.GreaterEqualCompare : THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; return m; };
  // SPEED: the colour layer goes altogether once three.js has set the map up: depth only, the chip need not run a pixel shader for solid things nor store anything but depth. (Called while the map is bound.)
  const gl = renderer.getContext(), props = renderer.properties;
  function bare(map) { if (!gl.framebufferTexture2D || !gl.checkFramebufferStatus) return; const F = gl.FRAMEBUFFER, C = gl.COLOR_ATTACHMENT0, c = props.get(map.texture).__webglTexture; if (!c) return; gl.framebufferTexture2D(F, C, gl.TEXTURE_2D, null, 0); gl.drawBuffers([gl.NONE]); const ok = gl.checkFramebufferStatus(F); if (ok !== undefined && ok !== gl.FRAMEBUFFER_COMPLETE) { gl.framebufferTexture2D(F, C, gl.TEXTURE_2D, c, 0); gl.drawBuffers([C]); return; } renderer.clear(); gl.deleteTexture(c); }
  // SPEED: the ball round a piece of view is wide, the view itself is a wedge in it: about half of maps 0 and 1 can never be seen. Only the wedge's own box is drawn; its place goes to every shader.
  const rects = [new THREE.Vector4(0, 0, 1, 1), new THREE.Vector4(0, 0, 1, 1)];
  function setMaps(level) {
    sizes = SIZES[level]; for (let i = 0; i < 4; i++) { const s = suns[i].shadow; let [w, h] = i < 3 ? sizes.near[i] : sizes.far; if (fast) { w = Math.min(w, 1024) * (i === 3 ? 2 : 1); h = i > 1 ? w / 2 : w; } if (s.map) { s.map.depthTexture?.dispose(); s.map.dispose(); } s.mapSize.set(w, h); s.map = target(w, h, i); s.camera.updateProjectionMatrix(); s.needsUpdate = i < 3; const k = box[i]; if (k) k.r = 0; }
    const rt = renderer.getRenderTarget(); renderer.setClearColor(0, 1); for (const l of suns) { renderer.setRenderTarget(l.shadow.map); renderer.clear(); bare(l.shadow.map); } renderer.setRenderTarget(rt); farDirty = true; all = 4;      // empty = all sun. Every map must exist before anything is drawn: a map never drawn into is no shadow picture yet, and WebGL throws away each draw that reads it (the far one stays empty until its scene arrives)
  }

  // ---- where the maps lie this frame ----
  const cc = new V3(), fwd = new V3(), right = new V3(), top = new V3(), p = new V3(), range = s => s.camera.far - s.camera.near;
  function place(i, near, far, r, mid, half) {
    const l = suns[i], s = l.shadow, k = box[i], R = Math.ceil(r * 4) / 4, vR = half ? Math.ceil(half) : R, tx = 2 * R / s.mapSize.x, ty = 2 * vR / s.mapSize.y, c = s.camera;
    if (k.r !== R || k.vr !== vR) { k.r = R; k.vr = vR; c.left = -R; c.right = R; c.bottom = -vR; c.top = vR; c.near = 1; c.far = BACK + R * 2; c.updateProjectionMatrix(); }
    const x = Math.round(cc.dot(ax) / tx) * tx, y = Math.round(cc.dot(ay) / ty) * ty, z = Math.round(cc.dot(sunDir)), t = Math.max(tx, ty);
    k.c.set(0, 0, 0).addScaledVector(ax, x).addScaledVector(ay, y).addScaledVector(sunDir, z); k.texel = t; k.at.copy(camera.position); l.target.position.copy(k.c); l.position.copy(k.c).addScaledVector(sunDir, BACK);
    s.bias = (t * 1.6 + .012) / range(s); s.normalBias = t * 1.1 + .004; /* sunTaps reads the metres a texel from this */ s.intensity = 1 / range(s); if (i) s.radius = (i === 1 ? 2.2 : 1.9) * (sizes.soft || 1); s.needsUpdate = true;
    if (i === 2) { k.u0 = -R; k.u1 = R; k.v0 = -vR; k.v1 = vR; k.d0 = -R * 1.1; }
    else { // the corners of the piece of view this map serves, a little wider because the map may be a frame old
      const tn = Math.tan(camera.fov * Math.PI / 360), pad = R * .06 + .3; k.u0 = k.v0 = k.d0 = 1e9; k.u1 = k.v1 = -1e9;
      for (const d of [near, far]) for (let q = 0; q < 4; q++) { p.copy(camera.position).addScaledVector(fwd, d).addScaledVector(right, (q & 1 ? 1 : -1) * d * tn * camera.aspect).addScaledVector(top, (q & 2 ? 1 : -1) * d * tn).sub(k.c); const u = p.dot(ax), v = p.dot(ay), e = p.dot(sunDir); k.u0 = Math.min(k.u0, u); k.u1 = Math.max(k.u1, u); k.v0 = Math.min(k.v0, v); k.v1 = Math.max(k.v1, v); k.d0 = Math.min(k.d0, e); }
      k.u0 = Math.max(-R, k.u0 - pad); k.u1 = Math.min(R, k.u1 + pad); k.v0 = Math.max(-R, k.v0 - pad); k.v1 = Math.min(R, k.v1 + pad); k.d0 -= pad;
      const W = s.mapSize.x, H = s.mapSize.y, x0 = Math.floor((k.u0 / R + 1) / 2 * W), y0 = Math.floor((k.v0 / vR + 1) / 2 * H), x1 = Math.ceil((k.u1 / R + 1) / 2 * W), y1 = Math.ceil((k.v1 / vR + 1) / 2 * H); s.map?.scissor.set(x0, y0, x1 - x0, y1 - y0); rects[i].set(x0 / W, y0 / H, x1 / W, y1 / H);
    }
    stats.redraws[i]++; if (!api.quiet) for (const f of fills) f(i, k);
  }
  const api = { off: false, quiet: false, every: false };                                                                                      // off: for the speed test, the maps stay as they are. quiet: the lists are left alone (warm-up). every: nothing is left out, wherever it stands (warm-up)
  function update(frame) {
    if (api.off) return;
    const t = Math.tan(camera.fov * Math.PI / 360), zoom = Math.min(5, Math.max(1, .62 / t)), h2 = 1 + t * t * (1 + camera.aspect * camera.aspect), ends = [11 * zoom, 44 * zoom]; right.setFromMatrixColumn(camera.matrixWorld, 0); top.setFromMatrixColumn(camera.matrixWorld, 1); camera.getWorldDirection(fwd);
    for (let i = 0; i < 2; i++) {
      const k = box[i], near = i ? ends[0] * .92 : 0, far = ends[i]; if (i && !all && frame % 2 && k.r && Math.abs(k.zoom - zoom) < .02 && k.at.distanceToSquared(camera.position) < 4) continue;                                // map 1: every other frame
      const mid = Math.min((near + far) / 2 * h2, far), r = Math.max(Math.hypot(far - mid, far * Math.sqrt(h2 - 1)), Math.hypot(mid - near, near * Math.sqrt(h2 - 1))) * (i ? 1.06 : 1.02); k.zoom = zoom; cc.copy(camera.position).addScaledVector(fwd, mid); place(i, near, far, r, mid);
    }
    since2++; const k = box[2], moved = k.at.distanceTo(camera.position);
    if (all || !k.r || moved > 60 || (frame % 2 && (since2 > 3 && (dirty2 || moved > 12) || slow2 && since2 > 24))) { dirty2 = slow2 = false; since2 = 0; cc.copy(camera.position); cc.y -= 6; place(2, 0, REACH2, REACH2, 0, REACH2 * sunDir.y + 62); }
    if (all) all--;
    suns[0].shadow.radius = frame % 64;                                                                               // carries the frame number to every material's shadow noise
    f3.shadow.bias = 5 / 4390; f3.shadow.normalBias = .6; f3.shadow.intensity = 1 / 4390; f3.shadow.radius = 1.3 * (sizes.soft || 1);
  }

  // ---- drawing: one walk over the scene for all maps that are due, then a flat list for each ----
  const sm = renderer.shadowMap, base = sm.render, list = [], root = { visible: true, layers: new THREE.Layers(), isMesh: false, children: [] }, moving = new Map(); let n = 0, watch = 0;
  function gather(o, mask, camLayers) {
    if (!o.visible) return; mask = o.userData.cast || mask;
    if (o.castShadow && (o.isMesh || o.isLine || o.isPoints) && o.layers.test(camLayers)) {
      const e = list[n] ||= { o: null, x: 0, y: 0, z: 0, r: 0, mask: null }; n++; e.o = o; e.mask = mask; e.r = -1;
      if (o.frustumCulled || o.userData.reach) { const g = o.geometry, b = o.boundingSphere !== undefined ? (o.boundingSphere || (o.computeBoundingSphere(), o.boundingSphere)) : (g.boundingSphere || (g.computeBoundingSphere(), g.boundingSphere)); sph.copy(b).applyMatrix4(o.matrixWorld); e.x = sph.center.x; e.y = sph.center.y; e.z = sph.center.z; e.r = o.userData.reach || sph.radius; }
    }
    const c = o.children; for (let i = 0; i < c.length; i++) gather(c[i], mask, camLayers);
  }
  function fill(i, cam) {
    const k = box[i], out = root.children; out.length = 0; const least = k.texel * 2.5;
    for (let q = 0; q < n; q++) { const e = list[q]; if (e.mask && !e.mask[i]) continue; if (!api.every && e.r >= 0 && (e.r < least || !k.hits(e.x, e.y, e.z, e.r))) continue; out.push(e.o); }
    for (const o of sets[i].children) if (o.visible && !(o.isInstancedMesh && !o.count)) out.push(o);
    stats.casters[i] = out.length;
  }
  function drawList(light, cam, i) { const kept = [], fine = []; for (const o of root.children) { if (o.children.length) { kept.push(o, o.children); o.children = NONE; } const g = i && o.isMesh && !o.isSkinnedMesh && o.geometry.userData.far; if (g) { fine.push(o, o.geometry); o.geometry = g; } } root.layers.mask = cam.layers.mask; sm.needsUpdate = true; const map = light.shadow.map;
    const rt = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel(); if (i < 2 && map) { map.scissorTest = false; renderer.setRenderTarget(map); renderer.clear(); map.scissorTest = true; }                 // the whole map is emptied first; it stays bound, so the chip does it in one pass
    try { base.call(sm, [light], root, cam); } finally { if (map) map.scissorTest = false; if (renderer.getRenderTarget() !== rt) renderer.setRenderTarget(rt, face, mip); for (let q = 0; q < kept.length; q += 2) kept[q].children = kept[q + 1]; for (let q = 0; q < fine.length; q += 2) fine[q].geometry = fine[q + 1]; } }
  sm.render = function (lights, scn, cam) {
    if (scn !== scene || cam !== camera) return base.call(sm, lights, scn, cam); if (sm.autoUpdate === false && !sm.needsUpdate) return;
    const look = ++watch % 4 === 0; let due = false; for (let i = 0; i < 3; i++) if (suns[i].shadow.needsUpdate) due = true; if (!due && !look) return;
    n = 0; const c = scene.children; for (let i = 0; i < c.length; i++) gather(c[i], null, cam.layers);
    // something that moved out where only map 2 reaches? then that map is stale
    if (look) { const k = box[2]; for (let q = 0; q < n; q++) { const e = list[q]; if (e.r < k.texel * 2.5 || (e.mask && !e.mask[2])) continue; const s = moving.get(e.o); if (!s) { moving.set(e.o, [e.x, e.y, e.z]); if (k.hits(e.x, e.y, e.z, e.r)) dirty2 = true; continue; } const d = Math.abs(s[0] - e.x) + Math.abs(s[1] - e.y) + Math.abs(s[2] - e.z); if (d > .25) { const far = Math.hypot(e.x - camera.position.x, e.z - camera.position.z); if (k.hits(e.x, e.y, e.z, e.r) && far > 25 && d > far * .004) { slow2 = true; s[0] = e.x; s[1] = e.y; s[2] = e.z; } } } if (moving.size > n * 2 + 500) moving.clear(); }
    for (let i = 0; i < 3; i++) { if (!suns[i].shadow.needsUpdate) continue; fill(i, cam); drawList(suns[i], cam, i); }
    root.children.length = 0;
  };
  function bakeFar() { if (!farDirty || !farScene) return; farDirty = false; f3.updateMatrixWorld(); f3.target.updateMatrixWorld(); farScene.updateMatrixWorld(); f3.shadow.needsUpdate = true; const k = sm.needsUpdate; sm.needsUpdate = true; base.call(sm, [f3], farScene, camera); sm.needsUpdate = k; empty(farScene); }
  // SPEED: the far meshes are drawn once an hour or so: their 10 MB on the chip go again and are sent anew then
  const empty = s => s?.traverse(o => o.geometry?.dispose());

  axes();
  return Object.assign(api, {
    rects, suns, sun: suns[0], sets, box, ax, ay, stats, setMaps, update, bakeFar,
    casters(i, mesh) { mesh.castShadow = true; sets[i].add(mesh); return mesh; }, onCascade(f) { fills.push(f); all = Math.max(all, 1); return f; },
    touch(ball) { if (!ball || box[2].r === 0 || box[2].hits(ball.center.x, ball.center.y, ball.center.z, Math.max(ball.radius, 1))) dirty2 = true; }, refresh(k = 2) { all = Math.max(all, k); },
    setFar(s) { if (farScene !== s) empty(farScene); farScene = s; farDirty = true; }, addFar(o) { if (farScene) { o.castShadow = true; farScene.add(o); farDirty = true; } }, rebakeFar() { farDirty = true; },
    // SPEED: does a map that is drawn in this picture need what is in this ball? (every fourth picture map 2 looks for what has moved)
    wants(b) { const c = b.center; for (let i = 0; i < 3; i++) if ((suns[i].shadow.needsUpdate || i === 2 && (watch + 1) % 4 === 0) && box[i].hits(c.x, c.y, c.z, b.radius)) return true; return false; },
    turned() { axes(); all = Math.max(all, 1); farDirty = true; },
  });
}
