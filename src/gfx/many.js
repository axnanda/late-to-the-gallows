// Many shapes, many copies of each, one draw (WEBGL_multi_draw). For the wood: 46 kinds of trees in two sizes were up to 180 draws for the picture and 60 for a sun map, each with its own list; a draw costs the processor as much as working out thirty matrices.
//   const S = new Shapes(['position', 'aN', ...]);  a = S.add({ position: [array, size, normalized], ... });  range = S.index(a, triangles);  S.done()
//   const sheet = { data, width, at, send(from, n) }     the picture of numbers the shader reads anyway; its last rows (from number `at` on) hold the lists
//   const L = new List(sheet, first, cap);  const m = new Many({ renderer, shapes: S, list: L, draws: 92, material, depth, order })
// Shapes that stand still (the far roof of the wood) need no list: new Many({ shapes, draws, material, see: camera => { m.begin(); m.add(range, 0, 1); ... } })
//   each time:  L.begin(); m.begin(); m.add(range, L.put(run.data, run.n), run.n); ... m.end(); L.send()
// The shader (needs MANY in its defines and uData): manyId() is the number of this copy. WebGL cannot begin a draw at copy 500, so the shader looks it up: gl_DrawID says which shape, a small table where its list begins.
// Without the extension (Firefox) the same lists are drawn one shape at a time.
import * as THREE from 'three';

export const manyGLSL = `
#ifndef GL_ANGLE_multi_draw
uniform int uDrawNo;
#define gl_DrawID uDrawNo
#endif
attribute float aFrom; uniform highp sampler2D uData;
float manyAt(int i){ ivec2 s=textureSize(uData,0); int r=s.x*4; return texelFetch(uData,ivec2((i%r)>>2,s.y-MANY+i/r),0)[i&3]; }
float manyId(){ return manyAt(int(manyAt(int(aFrom)+gl_DrawID))+gl_InstanceID); }`;

let now = null; const known = new WeakSet();                                    // now: what the next draw really is
export const next = m => { now = m; };                                             // for whoever keeps lists of his own (matter/pool.js): { n, counts, offsets, copies }; call it in onBeforeRender, and next(null) in onAfterRender: glass is drawn twice in between, its backs first
export function teach(renderer) {
  const gl = renderer?.getContext?.(); if (!gl || known.has(gl)) return; known.add(gl); const ext = renderer.extensions.has('WEBGL_multi_draw') ? renderer.extensions.get('WEBGL_multi_draw') : null, plain = gl.drawElementsInstanced, at = new WeakMap();
  gl.drawElementsInstanced = function (mode, count, type, offset, copies) {
    const m = now; if (!m) return plain.call(gl, mode, count, type, offset, copies);
    if (ext) return ext.multiDrawElementsInstancedWEBGL(mode, m.counts, 0, type, m.offsets, 0, m.copies, 0, m.n);
    const p = gl.getParameter(gl.CURRENT_PROGRAM); let u = at.get(p); if (u === undefined) at.set(p, u = gl.getUniformLocation(p, 'uDrawNo'));
    for (let i = 0; i < m.n; i++) { if (!m.copies[i]) continue; gl.uniform1i(u, i); plain.call(gl, mode, m.counts[i], type, m.offsets[i], m.copies[i]); }
  };
}

// Shapes with the same columns, laid one behind the other
export class Shapes {
  constructor(columns) { this.columns = columns; this.parts = []; this.lists = []; this.corners = this.n = 0; this.had = new Map(); this.attributes = {}; }
  add(c) { const first = this.corners; this.parts.push(c); this.corners += c[this.columns[0]][0].length / c[this.columns[0]][1]; return first; }
  index(first, list) { const h = this.had.get(list); if (h && h.first === first) return h; const r = { first, at: this.n, n: list.length, tris: list.length / 3 }; this.lists.push([first, list]); this.had.set(list, r); this.n += list.length; return r; }
  done() {
    for (const k of this.columns) {
      const P = this.parts.map(p => p[k]), size = P[0][1], same = P.every(p => p[0].constructor === P[0][0].constructor && !p[2] === !P[0][2]), C = same ? P[0][0].constructor : Float32Array, a = new C(this.corners * size); let o = 0;
      for (const [d, , norm] of P) { if (same) a.set(d, o); else { const f = norm ? 1 / ({ Uint16Array: 65535, Uint8Array: 255, Int8Array: 127, Int16Array: 32767 }[d.constructor.name] || 1) : 1; for (let i = 0; i < d.length; i++) a[o + i] = d[i] * f; } o += d.length; }
      this.attributes[k] = new THREE.BufferAttribute(a, size, same && !!P[0][2]);
    }
    const I = new Uint32Array(this.n); let o = 0; for (const [first, l] of this.lists) for (let i = 0; i < l.length; i++) I[o++] = l[i] + first; this.elements = new THREE.BufferAttribute(I, 1);
    // on the chip now: the page need not keep a second copy (nobody asks these for hits; a lost picture loads the game again)
    for (const b of [...Object.values(this.attributes), this.elements]) b.onUpload(function () { this.array = new this.array.constructor(0); });
    this.parts = this.lists = null; this.had.clear(); return this;
  }
}

// The numbers of the copies of one shape, gathered anew each time
export class Run {
  constructor(cap = 32) { this.data = new Float32Array(cap); this.n = 0; }
  room(k) { if (this.n + k > this.data.length) { const o = this.data; this.data = new Float32Array(Math.max(o.length * 2, this.n + k)); this.data.set(o); } }
  id(i) { if (this.n >= this.data.length) this.room(1); this.data[this.n++] = i; }
}

// A stretch of the sheet's list rows: first the tables of the draws, behind them the numbers
export class List {
  constructor(sheet, first, cap) { this.sheet = sheet; this.first = first; this.cap = cap; this.head = this.n = 0; this.lost = 0; }
  table(k) { const a = this.head; this.head += k; this.n = this.head; return a; }
  begin() { this.n = this.head; }
  put(run) { const S = this.sheet, D = S.data, from = this.first + this.n, n = Math.min(run.n, this.cap - this.n), d = run.data; this.lost += run.n - n; run.n = n; for (let i = 0, o = S.at + from; i < n; i++) D[o++] = d[i]; this.n += n; return from; }
  send() { const S = this.sheet, w = S.width * 4; for (let a = this.first, e = a + this.n; a < e;) { const b = Math.min(e, (Math.floor(a / w) + 1) * w); S.send(S.at + a, b - a); a = b; } }
}

export class Many {
  constructor({ renderer = null, shapes, list = null, draws, see = null, material, depth = null, order = 0, name = 'many', shadow = false, alone = false }) {      // shadow: only for a sun map; alone: it hangs in the scene all the same (no lists for each map: test stands)
    teach(renderer); this.list = list; this.draws = draws; this.table = list ? list.table(draws) : 0; this.n = this.tris = 0; this.counts = new Int32Array(draws); this.offsets = new Int32Array(draws); this.copies = new Int32Array(draws);
    const g = this.g = new THREE.InstancedBufferGeometry(); for (const k in shapes.attributes) g.setAttribute(k, shapes.attributes[k]); if (!g.attributes.normal) g.setAttribute('normal', g.attributes.aN || g.attributes.position); g.setIndex(shapes.elements);
    if (list) g.setAttribute('aFrom', new THREE.InstancedBufferAttribute(new Float32Array([list.first + this.table]), 1, false, 1e6)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); g.instanceCount = 1; g.setDrawRange(0, 3);      // three.js believes it draws one triangle; teach() puts the real draw in its place
    const m = this.mesh = new THREE.Mesh(g, material); m.frustumCulled = false; m.matrixAutoUpdate = false; m.receiveShadow = true; m.castShadow = shadow; m.renderOrder = order; m.name = name; m.visible = false; if (depth) m.customDepthMaterial = depth;
    const go = see ? (r, s, camera) => { see(camera); g.instanceCount = this.n ? 1 : 0; now = this.n ? this : null; } : () => { if (alone) g.instanceCount = 1; now = this; }, count = r => { now = null; if (this.n) r.info.render.triangles += this.tris - 1; }; m.onBeforeRender = alone ? () => { g.instanceCount = 0; } : go; m.onBeforeShadow = go; m.onAfterRender = alone ? () => {} : count; m.onAfterShadow = count;
  }
  begin() { this.n = this.tris = 0; }
  add(range, from, copies) { if (!(copies > 0) || this.n >= this.draws) return; const i = this.n++, S = this.list?.sheet; if (S) S.data[S.at + this.list.first + this.table + i] = from; this.counts[i] = range.n; this.offsets[i] = range.at * 4; this.copies[i] = copies; this.tris += range.tris * copies; }
  end() { this.mesh.visible = this.n > 0; }
}
