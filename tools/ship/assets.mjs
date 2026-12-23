// What goes into the package, and in what size. One line per rule, the first that fits counts; a file without a rule goes in as it is (packed when that saves something), so nothing new is ever lost.
// Nothing here changes a file of the game: the smaller versions live in the cache (DIR/cache), named after the content they were made from.
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { createHash } from 'node:crypto'; import { fileURLToPath, pathToFileURL } from 'node:url'; import { execFile } from 'node:child_process'; import { promisify } from 'node:util'; import { smaller } from './glb.mjs'; import { rows, unrows } from './rows.mjs';
export const group = f => /^js\//.test(f) ? 'code' : /^css\/|^index|^licen/.test(f) ? 'page' : /rapier/.test(f) ? 'physics' : (f.match(/^assets\/models\/(vehicles|robots|you)\//)?.[1] ?? f.match(/^assets\/models\/([a-z]+)/)?.[1] ?? f.match(/^assets\/([a-z]+)/i)?.[1] ?? 'rest');

// 1. Never asked for by any code. Checked in the log of a whole evening AND in the source (SHIP.md says how). true = left out only while no code writes this name (for files whose names are always written in full).
const OUT = [
  [/\.(md|txt)$/, 'words: they are in licences.txt'],
  [/\/models\/vehicle_\w+\.glb$/, 'the first cars; vehicles/*.glb and van_bay.glb took their place'],
  [/\/models\/site(-props)?\.glb$/, 'the first farm; farm/farm.bin took its place'],
  [/\/models\/robots\/(robots\.bin|robots\d_[cnm]\.\w+|detail\.jpg)$/, 'the first machines; machines.bin and grain*.webp took their place'],
  [/\/models\/gear_(at20|bolt|m4|pistol)\.glb$/, 'the first guns; guns-*.glb took their place'],
  [/\/sky\/(sky(_4k)?\.jpg|sky\.json)$/, 'the first sky; light-sky.js computes it'],
  [/\/sky\/clouds\.jpg$/, 'the first clouds; light.js reads evening.jpg'],
  [/\/(tex|models)\/forest-[^/]*$/, 'an older forest: no code names it', true],
];
// 2. Pictures, as AVIF inside a packed file (open.js hands them to fetch and to <img> alike). avif = quality, full = no halving of colour (normals and masks need it), a = how coarse the alpha may be (0 exact, 63 worst).
//    q was chosen by looking at 1:1 pieces side by side (tools/ship/compare.py), not by numbers alone.
const PIC = [
  [/\/tex\/g\d_c\.jpg$/, { avif: 64 }], [/\/tex\/g\d_n\.jpg$/, { avif: 64, full: true }], [/\/tex\/rough_\d\.jpg$/, { avif: 64 }],
  [/\/tex\/forest-.*-n\.webp$/, { avif: 62, full: true }], [/\/tex\/forest-far\d\.webp$/, { avif: 60, a: 40 }], [/\/tex\/forest-\w+\.webp$/, { avif: 62, a: 30 }], [/\/tex\/land-stone-n\.webp$/, { avif: 62, full: true }], [/\/tex\/land-stone\.webp$/, { avif: 60, a: 42 }],
  [/\/matter\/colour\d\.webp$/, { avif: 63 }], [/\/matter\/(normal|surface)\.webp$/, { avif: 63, full: true }], [/\/matter\/smoke_\w\.webp$/, { avif: 66, full: true, a: 16 }],
  [/\/models\/guns-(detail|use)\.webp$/, { avif: 66, full: true }], [/\/models\/people-\w+_c\.webp$/, { avif: 62 }], [/\/models\/people-\w+_n\.jpg$/, { avif: 64, full: true }], [/\/models\/people-ghillie\.webp$/, { avif: 62, a: 20 }],
  [/\/robots\/grain\d\.webp$/, { avif: 66, full: true }], [/\/robots\/labels\.webp$/, { avif: 68, full: true }], [/\/vehicles\/detail\.webp$/, { avif: 65, full: true }],
  [/\/sky\/evening\.jpg$/, { avif: 66, full: true }], [/\/models\/site-mud(-n)?\.webp$/, { avif: 62, full: true }],
];
// 3. Shapes: grid in metres, nor = bits of a normal
const GLB = [
  [/\/vehicles\/van_bay\.glb$/, { grid: 6e-5, nor: 11, webp: { '_col$|^map$': 78, '_nrm$|_orm$': 80 } }], [/\/vehicles\//, { grid: 1.2e-4, nor: 11 }],
  [/\/guns-lite\.glb$/, { grid: 1.2e-4, nor: 10 }], [/./, { grid: 6e-5, nor: 12 }],
];
// 4. Tables of 16-bit heights: neighbours are alike
const GRID = { 'assets/terrain/height.bin': 1025, 'assets/terrain/far.bin': 769 };

const packs = b => zlib.deflateRawSync(b, { level: 9, memLevel: 9 }), gz = b => b[0] === 0x1f && b[1] === 0x8b;
export async function prepare({ ROOT, KIT, req, files, words = '', plain, quick, hurry }) {
  const dir = KIT + '/cache'; fs.mkdirSync(dir, { recursive: true }); let E = null, D = null, made = 0; const L = [], hash = (...x) => { const h = createHash('sha256'); x.forEach(q => h.update(q)); return h.digest('hex').slice(0, 24); };
  const cached = async (key, make) => { const p = `${dir}/${key}`; if (fs.existsSync(p)) return fs.readFileSync(p); if (hurry) return null; const b = await make(); const q = `${p}.${process.pid}`; fs.writeFileSync(q, b); fs.renameSync(q, p); if (++made % 10 === 0) console.log(`  ${made} new pictures and shapes`); return b; };
  const zopfli = async b => { const p = packs(b); if (p.length > b.length * .97) return p; const c = Buffer.from(await req('@gfx/zopfli').deflateAsync(b, { numiterations: b.length > 2e6 ? 5 : 10 })); return c.length < p.length ? c : p; };
  const tools = async () => { if (!E) { E = (await import(pathToFileURL(KIT + '/node_modules/meshoptimizer/meshopt_encoder.js').href)).MeshoptEncoder; D = (await import(pathToFileURL(ROOT + '/vendor/three/addons/libs/meshopt_decoder.module.js').href)).MeshoptDecoder; } };
  for (const f of files) {
    const raw = fs.readFileSync(`${ROOT}/${f}`), out = OUT.find(([r, , ask]) => r.test(f) && !(ask && words.includes(path.basename(f)))), t = { from: f, was: raw.length }; L.push(t); if (out) { t.why = out[1]; continue; } if (plain) { t.body = raw; continue; }
    let b = raw, ext = path.extname(f), pic = PIC.find(([r]) => r.test(f))?.[1], shape = ext === '.glb' && (GLB.find(([r]) => r.test(f))?.[1] || {});
    if (pic) { await tools(); b = await cached(hash('p1', JSON.stringify(pic), raw) + ext, () => picture(raw, pic, dir)) || raw; if (b.length > raw.length * .95) b = raw; else if (pic.avif) t.type = 'avif'; t.why = JSON.stringify(pic); }
    if (shape) { await tools(); b = await cached(hash('g2', JSON.stringify(shape), raw) + ext, async () => { const c = await smaller(raw, { E, D, ...shape, pic: shape.webp && (async (name, im) => { const k = Object.entries(shape.webp).find(([r]) => new RegExp(r).test(name))?.[1]; if (!k) return im; const c = await picture(im, typeof k === 'number' ? { webp: k } : k, dir); return c.length < im.length * .95 ? c : im; }) }); return c; }) || raw; }
    if (/\.bin$/.test(f) && gz(raw)) b = zlib.gunzipSync(raw);                        // unpacked once on the way in, not twice
    if (GRID[f]) { b = planes(b, GRID[f]); t.flag = 'w' + GRID[f]; }
    else if (/\.bin$/.test(f)) { const c = await cached(hash('r1', b) + '.rows', async () => { const c = rows(b); if (Buffer.compare(Buffer.from(unrows(c)), b)) throw new Error('rows: ' + f); return packs(c).length < packs(b).length * .97 ? c : Buffer.alloc(0); }); if (c?.length) { b = c; t.flag = 'r'; } }
    const z = await cached(hash('z2', quick ? 'quick' : '', b) + '.z', async () => quick ? packs(b) : zopfli(b)) || packs(b); if (z.length < b.length * .97 || t.flag || ext === '.avif' || t.type || b !== raw && ext === '.bin') { t.body = z; t.packed = true; } else t.body = b;
  }
  return L;
}
async function picture(raw, o, dir) { const a = `${dir}/in-${process.pid}`, b = `${dir}/out-${process.pid}`; fs.writeFileSync(a, raw); await promisify(execFile)('python3', ['-I', fileURLToPath(new URL('pic.py', import.meta.url)), a, b, JSON.stringify(o)]); const r = fs.readFileSync(b); fs.unlinkSync(a); fs.unlinkSync(b); return r; }
// what differs from left + above - corner, low bytes first, then high bytes
function planes(b, w) { const a = new Uint16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), n = a.length, o = Buffer.alloc(n * 2); for (let i = 0; i < n; i++) { const x = i % w, y = i >= w, p = x && y ? a[i - 1] + a[i - w] - a[i - w - 1] : x ? a[i - 1] : y ? a[i - w] : 0, d = (a[i] - p) << 16 >> 16, z = (d << 1 ^ d >> 15) & 65535; o[i] = z & 255; o[n + i] = z >> 8; } return o; }
