// the exact processor time of this thread, through WASI
import { WASI } from 'node:wasi';
const str = s => [s.length, ...Buffer.from(s)], sec = (id, b) => [id, b.length, ...b];
const bytes = new Uint8Array([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0, ...sec(1, [3, 0x60, 3, 0x7f, 0x7e, 0x7f, 1, 0x7f, 0x60, 0, 0, 0x60, 0, 1, 0x7c]), ...sec(2, [1, ...str('wasi_snapshot_preview1'), ...str('clock_time_get'), 0, 0]), ...sec(3, [2, 1, 2]), ...sec(5, [1, 0, 1]), ...sec(7, [3, ...str('memory'), 2, 0, ...str('_start'), 0, 1, ...str('t'), 0, 2]), ...sec(10, [2, 2, 0, 0x0b, 17, 0, 0x41, 3, 0x42, 0, 0x41, 0, 0x10, 0, 0x1a, 0x41, 0, 0x29, 3, 0, 0xba, 0x0b])]);
const w = new WASI({ version: 'preview1' }), i = new WebAssembly.Instance(new WebAssembly.Module(bytes), w.getImportObject()); w.start(i); export const threadMs = () => i.exports.t() / 1e6;
