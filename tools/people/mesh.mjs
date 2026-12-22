// Step 4. Welds and simplifies the bodies, quantises them, and writes assets/models/people.bin
// (u32 json length, json, data) with every body, the skeleton and the clips.
// Usage: node mesh.mjs <node_modules> <raw dir> <atlas dir> <clips dir> <out file>
import fs from 'fs'; import path from 'path';
const [,, NM, RAW, TEX, CL, OUT] = process.argv;
const { MeshoptSimplifier: Simp, MeshoptEncoder: Enc } = await import(NM + '/meshoptimizer/index.js'); await Simp.ready; await Enc.ready;
const SRC = { you: 'Delivery_Male_01', guard: 'Military_Male_04', guard2: 'Military_Male_03', guard3: 'Police_Male_02', officer: 'Police_Male_04' };
const clips = JSON.parse(fs.readFileSync(path.join(CL, 'clips.json')));
const read = f => { const b = fs.readFileSync(f), n = b.readUInt32LE(0), h = JSON.parse(b.slice(4, 4 + n)), r = { h }; for (const [k, [t, o, c]] of Object.entries(h.arrays || {})) { const s = 4 + n + o, C = globalThis[t]; r[k] = new C(b.buffer.slice(b.byteOffset + s, b.byteOffset + s + c * C.BYTES_PER_ELEMENT)); } r.rest = b.subarray(4 + n); return r; };
// runtime bones: the 22 body bones of the clips, then face and fingers
const RB = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'L_Clavicle', 'L_UpperArm', 'L_Forearm', 'L_Hand', 'R_Clavicle', 'R_UpperArm', 'R_Forearm', 'R_Hand', 'L_Thigh', 'L_Calf', 'L_Foot', 'L_Toe0', 'R_Thigh', 'R_Calf', 'R_Foot', 'R_Toe0'];
const names = [...clips.bones, 'jaw', 'eyeL', 'eyeR', 'lidL', 'lidR'], par = [...clips.parents, 5, 5, 5, 5, 5], rb = [...RB, 'MJaw', 'LEye', 'REye', 'LEyeBlinkTop', 'REyeBlinkTop'];
for (const s of 'LR') for (let f = 0; f < 5; f++) for (let k = 0; k < 3; k++) { names.push('f' + s + f + k); par.push(k ? names.length - 2 : s === 'L' ? 9 : 13); rb.push(`${s}_Finger${f}${k || ''}`); }
const jaw = ['MBottomLip', 'MTongue', 'LMouthBottom', 'RMouthBottom'];
const base = read(path.join(RAW, 'Delivery_Male_01.raw')), bind = rb.map(n => { const b = base.h.bones.find(x => x.name === 'Bip01_' + n); return [-b.node[0] / 100, b.node[1] / 100, -b.node[2] / 100].map(x => +x.toFixed(5)); });
const chunks = []; let off = 0; const put = a => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), o = off; chunks.push(b); off += b.length; const p = (4 - off % 4) % 4; if (p) { chunks.push(Buffer.alloc(p)); off += p; } return o; };
const PS = 1.3; const looks = {};
for (const [look, src] of Object.entries(SRC)) {
  if (!fs.existsSync(path.join(TEX, look + '.pack'))) continue;
  const m = read(path.join(RAW, src + '.raw')), pk = read(path.join(TEX, look + '.pack')), T = pk.h.tris, buf = pk.rest, uv = new Float32Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + T * 24)), mask = buf.subarray(T * 24, T * 36), keep = buf.subarray(T * 36, T * 37);
  const map = m.h.bones.map(b => { const n = b.name.replace('Bip01_', ''), i = rb.indexOf(n); return i >= 0 ? i : jaw.includes(n) ? 22 : 5; });
  const P = [], Nn = [], U = [], SI = [], SW = [], M = [], idx = [], seen = new Map();
  for (let t = 0; t < T; t++) { if (!keep[t]) continue; for (let c = 0; c < 3; c++) { const v = t * 3 + c, w = {};
    for (let k = 0; k < 4; k++) { const x = m.sw[v * 4 + k]; if (x > 0) { const b = map[m.si[v * 4 + k]]; w[b] = (w[b] || 0) + x; } }
    let e = Object.entries(w).map(([b, x]) => [+b, x]).sort((a, b) => b[1] - a[1]).slice(0, 4); const s = e.reduce((a, x) => a + x[1], 0); e = e.map(x => [x[0], Math.round(x[1] / s * 255)]); e[0][1] += 255 - e.reduce((a, x) => a + x[1], 0); while (e.length < 4) e.push([0, 0]);
    const r = [Math.round(-m.pos[v * 3] / 100 / PS * 32767), Math.round((m.pos[v * 3 + 1] / 100 - 1) / PS * 32767), Math.round(-m.pos[v * 3 + 2] / 100 / PS * 32767), Math.round(-m.nor[v * 3] * 127), Math.round(m.nor[v * 3 + 1] * 127), Math.round(-m.nor[v * 3 + 2] * 127), Math.round(Math.min(1, Math.max(0, uv[v * 2])) * 65535), Math.round(Math.min(1, Math.max(0, uv[v * 2 + 1])) * 65535), ...e.flat(), ...mask.subarray(v * 4, v * 4 + 4)], key = r.join();
    let i = seen.get(key); if (i === undefined) { i = P.length / 3; seen.set(key, i); P.push(r[0], r[1], r[2]); Nn.push(r[3], r[4], r[5], 0); U.push(r[6], r[7]); for (let k = 0; k < 4; k++) { SI.push(e[k][0]); SW.push(e[k][1]); } M.push(r[16], r[17], r[18], r[19]); } idx.push(i); } }
  let I = new Uint32Array(idx); const nv = P.length / 3; const [remap] = Enc.reorderMesh(I, true, true); // I is rewritten in place
  const re = (a, n, C) => { const o = new C(nv * n); for (let i = 0; i < nv; i++) { const d = remap[i]; if (d !== 0xffffffff) for (let k = 0; k < n; k++) o[d * n + k] = a[i * n + k]; } return o; };
  const p = re(P, 3, Int16Array), n = re(Nn, 4, Int8Array), u = re(U, 2, Uint16Array), si = re(SI, 4, Uint8Array), sw = re(SW, 4, Uint8Array), mk = re(M, 4, Uint8Array);
  const fp = Float32Array.from(p, x => x / 32767 * PS), at = new Float32Array(nv * 5); for (let i = 0; i < nv; i++) { for (let k = 0; k < 3; k++) at[i * 5 + k] = n[i * 4 + k] / 127; at[i * 5 + 3] = u[i * 2] / 65535; at[i * 5 + 4] = u[i * 2 + 1] / 65535; }
  // one attribute space, so the far body is just a second index list
  const far = Simp.simplifyWithAttributes(I, fp, 3, at, 5, [.35, .35, .35, 1.2, 1.2], null, 3900 * 3, .06, [])[0];
  const mid = I.length / 3 > 9000 ? Simp.simplifyWithAttributes(I, fp, 3, at, 5, [.5, .5, .5, 1.5, 1.5], null, 8000 * 3, .02, [])[0] : I;
  const far2 = new Uint32Array(far); Enc.reorderMesh(new Uint32Array(far2), true, false);
  looks[look] = { verts: nv, pos: put(p), nor: put(n), uv: put(u), si: put(si), sw: put(sw), mask: put(mk), index: [I, mid, far].map(a => [put(Uint16Array.from(a)), a.length]) };
  console.log(look, nv, 'verts', I.length / 3, mid.length / 3, far.length / 3);
}
const cb = fs.readFileSync(path.join(CL, 'clips.bin')), co = put(new Uint8Array(cb));
let j = Buffer.from(JSON.stringify({ scale: PS, bones: names, parents: par, bind, hip: clips.hip, clipBones: 22, clips: clips.clips, clipBase: co, looks })); j = Buffer.concat([j, Buffer.alloc((4 - j.length % 4) % 4, 32)]);
const h = Buffer.alloc(4); h.writeUInt32LE(j.length); fs.writeFileSync(OUT, Buffer.concat([h, j, ...chunks])); console.log('people.bin', 4 + j.length + off);
