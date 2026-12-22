// Final packing of a baked glb: smaller textures as WebP, meshopt geometry. Positions stay float so every node keeps its pivot.
//   NODE_PATH=<npm tools> node tools/gear/pack.mjs in.glb out.glb '{"col":2048,"orm":1024,"nrm":2048}' [quality]
import { createRequire } from 'node:module';
const require = createRequire(process.env.NODE_PATH + '/x.js');
const { NodeIO } = require('@gltf-transform/core'), { ALL_EXTENSIONS, EXTMeshoptCompression, EXTTextureWebP } = require('@gltf-transform/extensions');
const { dedup, prune, weld, quantize, reorder, simplify } = require('@gltf-transform/functions'), { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } = require('meshoptimizer'), sharp = require('sharp');
const [, , src, dst, sizes, q = 84, ratio = 1] = process.argv, size = JSON.parse(sizes);
await MeshoptEncoder.ready; await MeshoptDecoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder }), doc = await io.read(src), root = doc.getRoot();
await doc.transform(dedup(), prune({ keepLeaves: true, keepAttributes: true }), weld());
if (+ratio < 1) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: +ratio, error: .0004 }));
const use = new Map(); for (const m of root.listMaterials()) { use.set(m.getBaseColorTexture(), 'col'); use.set(m.getMetallicRoughnessTexture(), 'orm'); use.set(m.getOcclusionTexture(), 'orm'); use.set(m.getNormalTexture(), 'nrm'); }
doc.createExtension(EXTTextureWebP).setRequired(true);
for (const t of root.listTextures()) { const k = use.get(t) || 'col', s = (size.small && t.getName().includes(size.small)) ? 1024 : size[k] || 1024, b = await sharp(t.getImage()).resize(s, s, { fit: 'inside', withoutEnlargement: true, kernel: 'lanczos3' }).webp({ quality: k === 'col' ? +q : k === 'nrm' ? Math.min(90, +q + 4) : +q - 6, effort: 5, smartSubsample: true }).toBuffer(); console.log(' ', k, t.getName(), s, b.length); t.setImage(b).setMimeType('image/webp'); }
await doc.transform(reorder({ encoder: MeshoptEncoder }), quantize({ pattern: /^(TEXCOORD|NORMAL)/, quantizeTexcoord: 14, quantizeNormal: 10 }));
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(dst, doc); let n = 0; for (const m of root.listMeshes()) for (const p of m.listPrimitives()) n += p.getIndices().getCount() / 3;
console.log(dst, (await import('node:fs')).statSync(dst).size, 'bytes', n, 'tris', root.listNodes().map(n => n.getName()).join(' '));
