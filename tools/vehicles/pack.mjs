// Thins and packs the vehicles written by kit.py. NODE_PATH=<npm tools> node tools/vehicles/pack.mjs in.glb out.glb [error in mm, near 1]
import { createRequire } from 'node:module'; import fs from 'node:fs';
const require = createRequire(process.env.NODE_PATH + '/x.js'), { NodeIO } = require('@gltf-transform/core'), { ALL_EXTENSIONS, EXTMeshoptCompression } = require('@gltf-transform/extensions'), { prune, reorder, quantize } = require('@gltf-transform/functions'), { MeshoptEncoder, MeshoptSimplifier: S } = require('meshoptimizer');
const [, , src, dst, mm = 1] = process.argv; await MeshoptEncoder.ready; await S.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }), doc = await io.read(src), root = doc.getRoot(), n = {};
const ERR = [mm / 1000, .004, .015], WERR = [mm / 1000 * .8, .003, .010];
for (const m of root.listMeshes()) for (const p of m.listPrimitives()) {
  const [part, kind] = m.getName().split(':'), l = +part.at(-1), P = p.getAttribute('POSITION'), N = p.getAttribute('NORMAL'), J = p.getAttribute('JOINTS_0'), C = p.getAttribute('COLOR_0'), I = new Uint32Array(p.getIndices().getArray()), c = P.getCount(), before = I.length / 3; let out = I;
  if (kind === 'car' || kind === 'lamp') { const A = new Float32Array(c * 5), e = [0, 0, 0, 0]; for (let i = 0; i < c; i++) { N.getElement(i, e); A[i * 5] = e[0]; A[i * 5 + 1] = e[1]; A[i * 5 + 2] = e[2]; if (C) { C.getElement(i, e); A[i * 5 + 3] = e[0]; A[i * 5 + 4] = e[1]; } }
    const k = [.012, .02, .05][l], err = (part[0] === 'w' ? WERR : ERR)[l]; out = S.simplifyWithAttributes(I, new Float32Array(P.getArray()), 3, A, 5, [k, k, k, k * .6, k * .4], null, 0, err, ['ErrorAbsolute', ...(l ? ['Prune'] : [])])[0]; }
  // drop the vertices nobody uses any more
  const map = new Int32Array(c).fill(-1); let q = 0; const keep = []; for (const i of out) if (map[i] < 0) { map[i] = q++; keep.push(i); } p.setIndices(doc.createAccessor().setType('SCALAR').setBuffer(root.listBuffers()[0]).setArray(q < 65536 ? Uint16Array.from(out, i => map[i]) : Uint32Array.from(out, i => map[i])));
  for (const s of p.listSemantics()) { const a = p.getAttribute(s), z = a.getElementSize(), from = a.getArray(), to = new from.constructor(q * z); keep.forEach((i, o) => { for (let e = 0; e < z; e++) to[o * z + e] = from[i * z + e]; }); p.setAttribute(s, a.clone().setArray(to)); }
  n[part] = (n[part] || 0) + out.length / 3; console.log(' ', m.getName(), before, '->', out.length / 3, 'triangles', q, 'points');
}
await doc.transform(prune({ keepLeaves: true, keepAttributes: true, keepExtras: true }), reorder({ encoder: MeshoptEncoder }), quantize({ pattern: /^NORMAL/, quantizeNormal: 10 })); doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(dst, doc); console.log(dst, (fs.statSync(dst).size / 1024 | 0) + ' KB', n);
