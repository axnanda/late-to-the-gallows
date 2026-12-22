// Step 1. Reads Microsoft Rocketbox FBX avatars and animation clips and writes plain
// binary dumps for the later steps. Usage: node extract.mjs <node_modules> <avatars dir> <anims dir> <out dir>
import fs from 'fs'; import path from 'path';
const [,, NM, AV, AN, OUT] = process.argv;
const THREE = await import(NM + '/three/build/three.module.js');
const el = () => ({ addEventListener() {}, removeEventListener() {}, set src(v) {}, get src() { return ''; }, style: {} });
globalThis.self = globalThis.window = globalThis; globalThis.document = { createElementNS: el, createElement: el };
const { FBXLoader } = await import(NM + '/three/examples/jsm/loaders/FBXLoader.js');
const warn = console.warn; console.warn = () => {};
const load = f => { const b = fs.readFileSync(f); return new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), ''); };
const write = (name, head, arrays) => { // u32 json length, json, then arrays back to back
  let off = 0; head.arrays = {}; const parts = [];
  for (const [k, a] of Object.entries(arrays)) { head.arrays[k] = [a.constructor.name, off, a.length]; const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength); parts.push(b); off += b.length; const pad = (4 - off % 4) % 4; if (pad) { parts.push(Buffer.alloc(pad)); off += pad; } }
  let j = Buffer.from(JSON.stringify(head)); j = Buffer.concat([j, Buffer.alloc((4 - j.length % 4) % 4, 32)]); const n = Buffer.alloc(4); n.writeUInt32LE(j.length);
  fs.writeFileSync(path.join(OUT, name), Buffer.concat([n, j, ...parts])); };

for (const n of fs.readdirSync(AV)) {
  const o = load(path.join(AV, n, n + '.fbx')); o.updateMatrixWorld(true); let m; o.traverse(x => { if (x.isSkinnedMesh) m = x; });
  const g = m.geometry, c = g.attributes.position.count, mat = new Uint8Array(c);
  for (const r of g.groups) mat.fill(r.materialIndex, r.start, r.start + r.count);
  // bake to world space (cm) with the bind pose
  const p = g.attributes.position, v = new THREE.Vector3(), pos = new Float32Array(c * 3), nor = new Float32Array(c * 3), nm = new THREE.Matrix3().getNormalMatrix(m.matrixWorld);
  for (let i = 0; i < c; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).toArray(pos, i * 3); v.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(nm).normalize().toArray(nor, i * 3); }
  const bones = m.skeleton.bones.map((b, i) => { const w = m.skeleton.boneInverses[i].clone().invert(), t = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); w.decompose(t, q, s); const t2 = new THREE.Vector3(), q2 = new THREE.Quaternion(); b.matrixWorld.decompose(t2, q2, s); return { name: b.name, parent: b.parent?.isBone ? b.parent.name : null, bind: t.toArray(), q: q.toArray(), node: t2.toArray(), nq: q2.toArray() }; });
  write(n + '.raw', { name: n, bones, materials: [].concat(m.material).map(x => x.name) }, { pos, nor, uv: new Float32Array(g.attributes.uv.array), si: new Uint16Array(g.attributes.skinIndex.array), sw: new Float32Array(g.attributes.skinWeight.array), mat });
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < c * 3; i++) { lo[i % 3] = Math.min(lo[i % 3], pos[i]); hi[i % 3] = Math.max(hi[i % 3], pos[i]); }
  console.log(n, c / 3, 'tris', bones.length, 'bones', lo.map(x => x.toFixed(1)), hi.map(x => x.toFixed(1)));
}
for (const f of fs.readdirSync(AN)) { if (!f.endsWith('.fbx')) continue;
  const o = load(path.join(AN, f)); const a = o.animations.sort((x, y) => y.duration - x.duration)[0], mix = new THREE.AnimationMixer(o); mix.clipAction(a).play();
  const names = []; const nodes = []; o.traverse(x => { if (x.isBone || /^Bip01$/.test(x.name)) { names.push(x.name); nodes.push(x); } });
  const N = Math.round(a.duration * 30) + 1, q = new Float32Array(N * nodes.length * 4), p = new Float32Array(N * nodes.length * 3), T = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3();
  for (let i = 0; i < N; i++) { mix.setTime(Math.min(i / 30, a.duration - 1e-4)); o.updateMatrixWorld(true); nodes.forEach((x, k) => { x.matrixWorld.decompose(T, Q, S); Q.toArray(q, (i * nodes.length + k) * 4); T.toArray(p, (i * nodes.length + k) * 3); }); }
  write(f.replace('.fbx', '.anim'), { names, frames: N, dur: a.duration }, { q, p });
  const k = names.indexOf('Bip01_Pelvis'), L = (N - 1) * nodes.length + k; console.log(f, a.duration.toFixed(2), N, nodes.length, 'pelvis', [0, 1, 2].map(i => p[k * 3 + i].toFixed(1)), '->', [0, 1, 2].map(i => p[L * 3 + i].toFixed(1)));
}
