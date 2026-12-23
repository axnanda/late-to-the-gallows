// Pictures for the graphics chip. They travel as WebP or JPEG and are packed on the chip itself while loading:
// colour as BC7, normals as BC5 (x and y; the shaders rebuild z), single channels as BC4. A quarter to an eighth of the memory.
// gfx.texture(url, { kind }) gives a texture at once; its picture arrives later. Where a chip cannot do this, plain pictures at half size are used.
import * as THREE from 'three';

// kind -> how it is stored. bpp = bytes per pixel packed / plain
const KIND = {
  colour: { srgb: true, mode: 7, bpp: 1, plain: 4 },                 // what things look like; alpha is ignored unless { alpha: true }
  mask: { srgb: false, mode: 7, bpp: 1, plain: 4 },                  // roughness, metal, occlusion and the like, up to four channels
  normal: { srgb: false, mode: 5, bpp: 1, plain: 2 },                // x, y
  two: { srgb: false, mode: 5, bpp: 1, plain: 2 },                   // any two channels, red and green
  grey: { srgb: false, mode: 4, bpp: .5, plain: 1 },                 // one channel (red, or { from: 'a' })
  data: { srgb: false, mode: 0, bpp: 4, plain: 4 },                  // exact values, never packed
};
KIND.color = KIND.colour; KIND.alpha = KIND.grey;
const VS = `#version 300 es
void main(){ gl_Position=vec4(vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.),0.,1.); }`;
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp usampler2D; uniform highp sampler2D src; uniform int lod; uniform bool srgb; uniform int from;
vec3 enc(vec3 c){ return mix(c*12.92, 1.055*pow(max(c,0.),vec3(1./2.4))-.055, step(.0031308,c)); }
`;
const BC7 = HEAD + `uniform bool opaque; out uvec4 o;
void main(){ ivec2 b=ivec2(gl_FragCoord.xy)*4, S=textureSize(src,lod)-1; vec4 p[16]; vec4 m=vec4(0.), lo=vec4(255.), hi=vec4(0.);
  for(int i=0;i<16;i++){ vec4 t=texelFetch(src,min(b+ivec2(i&3,i>>2),S),lod); if(srgb) t.rgb=enc(t.rgb); if(opaque) t.a=1.; p[i]=t*255.; m+=p[i]; lo=min(lo,p[i]); hi=max(hi,p[i]); } m/=16.;
  mat4 C=mat4(0.); for(int i=0;i<16;i++){ vec4 d=p[i]-m; C+=outerProduct(d,d); } vec4 ax=hi-lo; { vec4 d=C*vec4(1.); if(dot(d,d)>0.) { ax=C[0]; float q=C[0][0]; for(int k=1;k<4;k++) if(C[k][k]>q){ q=C[k][k]; ax=C[k]; } } } for(int k=0;k<4;k++){ float l=length(ax); if(l<1e-4) break; ax=C*(ax/l); } float L=length(ax); ax=L>1e-4?ax/L:vec4(.5);
  float t0=1e9,t1=-1e9; for(int i=0;i<16;i++){ float t=dot(p[i]-m,ax); t0=min(t0,t); t1=max(t1,t); } vec4 e0=clamp(m+ax*t0,0.,255.), e1=clamp(m+ax*t1,0.,255.);
  for(int r=0;r<2;r++){ vec4 d=e1-e0; float dd=max(dot(d,d),1e-3), aa=0.,ab=0.,bb=0.; vec4 A=vec4(0.),B=vec4(0.); for(int i=0;i<16;i++){ float w=floor(clamp(dot(p[i]-e0,d)/dd,0.,1.)*15.+.5)/15., v=1.-w; aa+=v*v; ab+=v*w; bb+=w*w; A+=p[i]*v; B+=p[i]*w; } float det=aa*bb-ab*ab; if(abs(det)>1e-3){ e0=clamp((A*bb-B*ab)/det,0.,255.); e1=clamp((B*aa-A*ab)/det,0.,255.); } }
  uvec4 q0,q1; uint P0,P1; vec4 r0,r1; bool op=lo.a>254.5;
  { vec4 a=clamp(floor(e0*.5+.5),0.,127.), z=clamp(floor((e0-1.)*.5+.5),0.,127.); vec4 da=a*2.-e0, dz=z*2.+1.-e0; bool one=op||dot(dz,dz)<dot(da,da); P0=one?1u:0u; q0=uvec4(one?z:a); r0=vec4(q0)*2.+float(P0); }
  { vec4 a=clamp(floor(e1*.5+.5),0.,127.), z=clamp(floor((e1-1.)*.5+.5),0.,127.); vec4 da=a*2.-e1, dz=z*2.+1.-e1; bool one=op||dot(dz,dz)<dot(da,da); P1=one?1u:0u; q1=uvec4(one?z:a); r1=vec4(q1)*2.+float(P1); }
  uint ix[16]; vec4 d=r1-r0; float dd=max(dot(d,d),1e-3); for(int i=0;i<16;i++) ix[i]=uint(clamp(dot(p[i]-r0,d)/dd,0.,1.)*15.+.5);
  if(ix[0]>7u){ uvec4 s=q0; q0=q1; q1=s; uint u=P0; P0=P1; P1=u; for(int i=0;i<16;i++) ix[i]=15u-ix[i]; }
  // mode 6: 1000000, R0 R1 G0 G1 B0 B1 A0 A1 (7 bits each), p0 p1, 3 + 15 x 4 bits
  uvec4 w=uvec4(0u); w.x=64u|(q0.r<<7)|(q1.r<<14)|(q0.g<<21)|(q1.g<<28); w.y=(q1.g>>4)|(q0.b<<3)|(q1.b<<10)|(q0.a<<17)|(q1.a<<24)|(P0<<31); w.z=P1|(ix[0]<<1);
  for(int i=1;i<8;i++) w.z|=ix[i]<<uint(i*4); for(int i=8;i<16;i++) w.w|=ix[i]<<uint((i-8)*4); o=w; }`;
const BC4 = `
uvec2 bc4(float v[16]){ float lo=255.,hi=0.; for(int i=0;i<16;i++){ lo=min(lo,v[i]); hi=max(hi,v[i]); }
  if(hi-lo>4.){ float aa=0.,ab=0.,bb=0.,A=0.,B=0.,d=hi-lo; for(int i=0;i<16;i++){ float w=floor((v[i]-lo)/d*7.+.5)/7.,u=1.-w; aa+=u*u; ab+=u*w; bb+=w*w; A+=v[i]*u; B+=v[i]*w; } float det=aa*bb-ab*ab; if(abs(det)>1e-3){ float l=(A*bb-B*ab)/det,h=(B*aa-A*ab)/det; if(h>l){ lo=clamp(l,0.,255.); hi=clamp(h,0.,255.); } } }
  lo=floor(lo+.5); hi=floor(hi+.5); uint a=uint(hi),z=uint(lo); uvec2 o=uvec2(a|(z<<8),0u); if(a==z) return o; float d=hi-lo;
  for(int i=0;i<16;i++){ uint t=uint(clamp((hi-v[i])/d,0.,1.)*7.+.5), c=t==0u?0u:t==7u?1u:t+1u; int k=16+3*i; if(k<32){ o.x|=c<<uint(k); if(k>29) o.y|=c>>uint(32-k); } else o.y|=c<<uint(k-32); } return o; }
`;
const BC5 = HEAD + BC4 + `out uvec4 o; void main(){ ivec2 b=ivec2(gl_FragCoord.xy)*4, S=textureSize(src,lod)-1; float x[16],y[16]; for(int i=0;i<16;i++){ vec4 t=texelFetch(src,min(b+ivec2(i&3,i>>2),S),lod); vec2 q=from==0?t.rg:from==1?t.gb:t.ba; x[i]=q.x*255.; y[i]=q.y*255.; } o=uvec4(bc4(x),bc4(y)); }`;
// Eight bytes a block, two blocks to a written pixel, laid out as one long row: that is how the upload wants to read them.
const BC4F = HEAD + BC4 + `out uvec4 o; uniform ivec2 grid; uvec2 at(int k,ivec2 S){ ivec2 b=ivec2(k%grid.x,k/grid.x)*4; float x[16]; for(int i=0;i<16;i++) x[i]=texelFetch(src,min(b+ivec2(i&3,i>>2),S),lod)[from]*255.; return bc4(x); }
void main(){ ivec2 S=textureSize(src,lod)-1; int k=(int(gl_FragCoord.y)*grid.y+int(gl_FragCoord.x))*2; o=uvec4(at(k,S),at(k+1,S)); }`;
const COPY = HEAD + `out vec4 o; uniform vec2 to; void main(){ vec2 uv=gl_FragCoord.xy/to; vec4 t=textureLod(src,uv,float(lod)); if(srgb) t.rgb=enc(t.rgb); o=from<0?t:from==9?vec4(t.gb,0.,1.):vec4(t[from]); }`;

let latest = null; export const textures = () => latest;                                                         // for modules that are not handed gfx
export function createTextures(renderer, { level = 1, half = false } = {}) {
  const gl = renderer.getContext(), X7 = gl.getExtension('EXT_texture_compression_bptc'), X5 = gl.getExtension('EXT_texture_compression_rgtc'), T2 = gl.TEXTURE_2D, TA = gl.TEXTURE_2D_ARRAY;
  const maxAniso = gl.getExtension('EXT_texture_filter_anisotropic') ? gl.getParameter(0x84FF) : 1, dry = /^(off|count)$/.test(globalThis.__rig?.gfx || '');
  // A computer without a graphics chip (the test rig) packs far too slowly: plain pictures there, unless the address says ?pack.
  const di = gl.getExtension('WEBGL_debug_renderer_info'), soft = /swiftshader|llvmpipe|softpipe|software/i.test(di ? gl.getParameter(di.UNMASKED_RENDERER_WEBGL) : '') && !new URLSearchParams(globalThis.location?.search || '').has('pack');
  const list = [], byKey = new Map(), queue = []; let packs = !!(X7 && X5) && !soft, fb = null, va = null, scratch = null, pbo = null, progs = {}, busy = null, limitK = level === 0 ? .5 : 1, bias = 0;
  const FORMAT = { 7: s => s ? X7.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT : X7.COMPRESSED_RGBA_BPTC_UNORM_EXT, 5: () => X5.COMPRESSED_RED_GREEN_RGTC2_EXT, 4: () => X5.COMPRESSED_RED_RGTC1_EXT }, PLAIN = { 7: s => s ? gl.SRGB8_ALPHA8 : gl.RGBA8, 5: () => gl.RG8, 4: () => gl.R8, 0: s => s ? gl.SRGB8_ALPHA8 : gl.RGBA8 };
  function prog(name, f) { if (progs[name]) return progs[name]; const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, f]]) { const q = gl.createShader(t); gl.shaderSource(q, s); gl.compileShader(q); gl.attachShader(p, q); gl.deleteShader(q); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('texture packer: ' + gl.getProgramInfoLog(p)); const u = {}; for (const k of ['src', 'lod', 'srgb', 'from', 'opaque', 'to', 'grid']) u[k] = gl.getUniformLocation(p, k); return progs[name] = { p, u }; }
  const levels = (w, h) => Math.floor(Math.log2(Math.max(w, h))) + 1, sizeOf = (w, h, n, bpp, d = 1) => { let b = 0; for (let l = 0; l < n; l++) { let a = Math.max(1, w >> l), c = Math.max(1, h >> l); if (bpp <= 1) { a = Math.ceil(a / 4) * 4; c = Math.ceil(c / 4) * 4; } b += a * c * bpp * d; } return b; };
  // Every raw step runs between these two, so three.js never sees a changed state.
  function enter() { fb ||= gl.createFramebuffer(); va ||= gl.createVertexArray(); gl.bindVertexArray(va); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.STENCIL_TEST); gl.colorMask(true, true, true, true); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null); gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.activeTexture(gl.TEXTURE0); }
  function leave() { gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); const rt = renderer.getRenderTarget(), f = renderer.getActiveCubeFace(), m = renderer.getActiveMipmapLevel(); renderer.resetState(); if (renderer.capabilities.reversedDepthBuffer) { const z = renderer.state.buffers.depth; z.setReversed(true); z.setClear(1); } if (rt) renderer.setRenderTarget(rt, f, m); }
  function params(t, n, o) { gl.texParameteri(t, gl.TEXTURE_MIN_FILTER, n > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(t, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(t, gl.TEXTURE_WRAP_S, o.wrapS); gl.texParameteri(t, gl.TEXTURE_WRAP_T, o.wrapT); gl.texParameteri(t, gl.TEXTURE_MAX_LEVEL, n - 1); if (maxAniso > 1) gl.texParameterf(t, 0x84FE, Math.min(maxAniso, o.aniso)); }
  // The picture as it came, with its smaller versions, as a working copy.
  function source(im, srgb, flip) {
    const w = im.width, h = im.height, n = levels(w, h), t = gl.createTexture(); gl.bindTexture(T2, t); gl.texStorage2D(T2, n, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, w, h);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, !!flip); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    if (im.data) gl.texSubImage2D(T2, 0, 0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, im.data); else gl.texSubImage2D(T2, 0, 0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, im);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.generateMipmap(T2); gl.texParameteri(T2, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_NEAREST); gl.texParameteri(T2, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(T2, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(T2, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return { t, w, h, n };
  }
  // one picture (all its levels) into dst; layer >= 0 for stacks. k0 = first level of the source that is used
  function pack(s, dst, K, w, h, n, o, layer = -1, k0 = 0, X = 0, Y = 0) {
    const target = layer < 0 ? T2 : TA, F = FORMAT[K.mode](K.srgb), bytes = K.mode === 4 ? 8 : 16, P = prog('m' + K.mode, K.mode === 7 ? BC7 : K.mode === 5 ? BC5 : BC4F), bw = Math.ceil(w / 4), bh = Math.ceil(h / 4);
    if (!scratch || scratch.w < bw || scratch.h < bh) { if (scratch) gl.deleteTexture(scratch.t); scratch = { t: gl.createTexture(), w: Math.max(bw, scratch?.w || 0), h: Math.max(bh, scratch?.h || 0) }; gl.bindTexture(T2, scratch.t); gl.texStorage2D(T2, 1, gl.RGBA32UI, scratch.w, scratch.h); }
    if (!pbo || pbo.n < bw * bh * 16) { if (pbo) gl.deleteBuffer(pbo.b); pbo = { b: gl.createBuffer(), n: bw * bh * 16 }; gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo.b); gl.bufferData(gl.PIXEL_PACK_BUFFER, pbo.n, gl.STREAM_COPY); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, T2, scratch.t, 0); gl.useProgram(P.p); gl.uniform1i(P.u.src, 0); gl.uniform1i(P.u.srgb, K.srgb ? 1 : 0); gl.uniform1i(P.u.from, o.from | 0); if (P.u.opaque) gl.uniform1i(P.u.opaque, o.alpha ? 0 : 1);
    for (let l = 0; l < n; l++) {
      const mw = Math.max(1, w >> l), mh = Math.max(1, h >> l), x = Math.ceil(mw / 4), y = Math.ceil(mh / 4), N = Math.ceil(x * y / 2), vx = K.mode === 4 ? Math.min(N, bw) : x, vy = K.mode === 4 ? Math.ceil(N / vx) : y;
      gl.bindTexture(T2, s.t); gl.uniform1i(P.u.lod, l + k0); if (P.u.grid) gl.uniform2i(P.u.grid, x, vx); gl.viewport(0, 0, vx, vy); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo.b); gl.readPixels(0, 0, vx, vy, gl.RGBA_INTEGER, gl.UNSIGNED_INT, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, pbo.b); gl.bindTexture(target, dst); if (layer < 0) gl.compressedTexSubImage2D(T2, l, X >> l, Y >> l, mw, mh, F, x * y * bytes, 0); else gl.compressedTexSubImage3D(TA, l, 0, 0, layer, mw, mh, 1, F, x * y * bytes, 0); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
    }
  }
  // The same without packing: draws the wanted level and channels into a plain picture, layer by layer.
  function plain(s, dst, K, w, h, n, o, layer = -1, k0 = 0) {
    const P = prog('copy', COPY); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.useProgram(P.p); gl.uniform1i(P.u.src, 0); gl.uniform1i(P.u.srgb, 0); gl.uniform1i(P.u.from, K.mode === 4 ? o.from | 0 : K.mode === 5 && o.from ? 9 : -1); gl.uniform1i(P.u.lod, k0); gl.uniform2f(P.u.to, w, h);
    if (layer < 0) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, T2, dst, 0); else gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, dst, 0, layer); gl.viewport(0, 0, w, h); gl.bindTexture(T2, s.t); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  const usable = K => K.mode && packs, wraps = r => r === 'mirror' ? gl.MIRRORED_REPEAT : r ? gl.REPEAT : gl.CLAMP_TO_EDGE, glWrap = w => w === THREE.RepeatWrapping ? gl.REPEAT : w === THREE.MirroredRepeatWrapping ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE;
  // First try the packer on a small picture we know and look at the result. Any chip that gets it wrong gets plain pictures.
  function test() {
    if (!packs || dry) return; try {
      const n = 16, d = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { const x = i % n, y = i / n | 0; d.set([40 + (x + y) * 5, 30 + (x + y) * 6, 200 - (x + y) * 5, 255], i * 4); } enter(); while (gl.getError()); const s = source({ width: n, height: n, data: d }, false, false), P = prog('copy', COPY); let bad = 0;
      for (const [K, ch] of [[KIND.mask, 3], [KIND.normal, 2], [KIND.grey, 1]]) {
        const t = gl.createTexture(); gl.bindTexture(T2, t); gl.texStorage2D(T2, 1, FORMAT[K.mode](false), n, n); pack(s, t, K, n, n, 1, {}); gl.bindTexture(T2, t); gl.texParameteri(T2, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(T2, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        const r = gl.createTexture(), out = new Uint8Array(n * n * 4); gl.bindTexture(T2, r); gl.texStorage2D(T2, 1, gl.RGBA8, n, n); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, T2, r, 0); gl.useProgram(P.p); gl.uniform1i(P.u.src, 0); gl.uniform1i(P.u.srgb, 0); gl.uniform1i(P.u.from, -1); gl.uniform1i(P.u.lod, 0); gl.uniform2f(P.u.to, n, n); gl.viewport(0, 0, n, n); gl.bindTexture(T2, t); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, 0, n, n, gl.RGBA, gl.UNSIGNED_BYTE, out);
        for (let i = 0; i < n * n; i++) for (let c = 0; c < ch; c++) if (Math.abs(out[i * 4 + c] - d[i * 4 + c]) > 14) bad++; gl.deleteTexture(t); gl.deleteTexture(r);
      }
      gl.deleteTexture(s.t); if (bad > 8 || gl.getError()) { packs = false; console.warn('texture packing does not work here (' + bad + '); using plain pictures'); }
    } catch (e) { packs = false; console.warn('texture packing is off:', e.message); } leave();
  }

  // PEOPLE: one large picture whose pieces change while the game runs (clothes). atlas(w, h, { kind, from, grid, name }) -> texture with put([[image, x, y], ...]),
  // or null where nothing is packed. Pieces have sides and places that are multiples of `grid`, so that every level holds whole blocks.
  function atlas(w, h, opts = {}) {
    const o = settings({ aniso: 8, ...opts }), K = KIND[o.kind]; if (!usable(K)) return null; const n = Math.max(1, Math.floor(Math.log2((opts.grid || 256) / 4)) + 1), t = dress(new THREE.ExternalTexture(null), o), e = { url: opts.name || 'atlas', kind: o.kind, bytes: 0, t }; t.name = e.url; list.push(e); t.addEventListener('dispose', () => drop(e));
    let id = null; const open = () => { id = gl.createTexture(); gl.bindTexture(T2, id); gl.texStorage2D(T2, n, FORMAT[K.mode](K.srgb), w, h); params(T2, n, o); note(t, e, { t: id, w, h, bytes: sizeOf(w, h, n, K.bpp), packed: true }); }; // costs nothing until something is put in
    t.put = items => { enter(); try { if (!id) open(); for (const [im, x, y] of items) { const s = source(im, K.srgb, false); pack(s, id, K, s.w, s.h, n, o, -1, 0, x, y); gl.deleteTexture(s.t); } } finally { leave(); } }; return t;
  }

  // Which level to start from so that the longer side is at most `size` (and the sides stay whole blocks).
  function fit(w, h, size) { let k = 0; while (Math.max(w, h) >> k > size && (w >> k + 1) % 4 === 0 && (h >> k + 1) % 4 === 0) k++; return k; }
  // { model: true } = one thing's own picture (a gun, a car, a guard, what lies in the van), 2048 as a rule: at levels 0 and 1 the longer side is 1024. 73 of these were 330 MB there.
  const cap = o => Math.max(4, Math.min(o.size || 4096, o.model && level < 2 ? 1024 / limitK : 4096) * limitK * (packs || o.kind === 'data' || o.hold || soft ? 1 : .5));
  function make(im, o) { // picture -> finished texture on the chip
    const K = KIND[o.kind] || KIND.colour, C = o.srgb === undefined ? K : { ...K, srgb: o.srgb }, s = source(im, C.srgb, o.flip); return bake(s, C, o, o.kind === 'data' ? 0 : fit(s.w, s.h, cap(o))); }
  function bake(s, C, o, k, keep) { // from level k of a picture that is on the chip
    const ok = usable(C) && s.w % 4 === 0 && s.h % 4 === 0, w = s.w >> k, h = s.h >> k, n = o.mips === false ? 1 : levels(w, h); let t;
    if (!C.mode && !k) { t = s.t; gl.bindTexture(T2, t); params(T2, o.mips === false ? 1 : s.n, o); }
    else { t = gl.createTexture(); gl.bindTexture(T2, t); gl.texStorage2D(T2, n, ok ? FORMAT[C.mode](C.srgb) : PLAIN[C.mode](C.srgb), w, h); if (ok) pack(s, t, C, w, h, n, o, -1, k); else { plain(s, t, C, w, h, n, o, -1, k); gl.bindTexture(T2, t); gl.generateMipmap(T2); } gl.bindTexture(T2, t); params(T2, n, o); if (!keep) gl.deleteTexture(s.t); }
    return { t, w, h, n, packed: ok, bytes: sizeOf(w, h, n, ok ? C.bpp : C.plain) };
  }

  // ---- the queue: a few pictures a frame, so the page stays alive ----
  const tick = () => new Promise(r => { let done = false; const f = () => { if (!done) { done = true; r(); } }; requestAnimationFrame(f); setTimeout(f, 40); });
  async function run() { while (queue.length) { if (gl.isContextLost?.()) { queue.length = 0; break; } const t0 = performance.now(); let px = 0; while (queue.length && px < 4.5e6 && performance.now() - t0 < 9) { const j = queue.shift(); try { px += j(); } catch (e) { console.warn('texture:', e); } } if (queue.length) await tick(); } busy = null; }
  const later = f => { queue.push(f); busy ||= Promise.resolve().then(run); };

  // SHIP: the same picture is often asked for twice (normals, and roughness out of its third channel): one download, kept for half a minute
  const kept = new Map(), blob = url => { let p = kept.get(url); if (!p) { kept.set(url, p = fetch(url).then(r => { if (!r.ok) throw new Error(url + ' ' + r.status); return r.blob(); })); p.catch(() => 0).then(() => setTimeout(() => kept.delete(url), 30e3)); } return p; };
  // SPEED: at most six pictures are open at a time (a 2048 picture is 17 MB while it waits for its turn; 36 of them stood there in the van, 240 MB). The files themselves still come side by side.
  let openNow = 0; const line = [], turn = () => openNow < 6 ? (openNow++, undefined) : new Promise(r => line.push(r)), done = () => { const r = line.shift(); if (r) r(); else openNow--; };
  const fetchPic = async (url, flip) => { return createImageBitmap(await blob(url), { imageOrientation: flip ? 'flipY' : 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); };
  const settings = (o = {}) => ({ ...o, kind: KIND[o.kind] ? o.kind : 'colour', wrapS: wraps(o.repeat), wrapT: wraps(o.repeat), aniso: o.aniso ?? 4, from: o.from === undefined ? 0 : typeof o.from === 'number' ? o.from : Math.max(0, 'rgba'.indexOf(o.from)) });
  const dress = (t, o) => { const K = KIND[o.kind]; t.colorSpace = (o.srgb ?? K.srgb) ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.format = K.mode === 5 ? THREE.RED_GREEN_RGTC2_Format : K.mode === 4 ? THREE.RED_RGTC1_Format : THREE.RGBAFormat; t.flipY = false; t.generateMipmaps = false; t.anisotropy = o.aniso; t.wrapS = t.wrapT = o.repeat === 'mirror' ? THREE.MirroredRepeatWrapping : o.repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; return t; };
  const note = (t, e, r) => { Object.assign(e, { w: r.w, h: r.h, bytes: r.bytes, packed: r.packed, id: r.t }); t.sourceTexture = r.t; t.image = { width: r.w, height: r.h, depth: r.d || 1 }; };
  const drop = e => { const i = list.indexOf(e); if (i >= 0) list.splice(i, 1); if (e.key) byKey.delete(e.key); if (e.id) gl.deleteTexture(e.id); e.gone = true; };

  // ---- pictures that go to sleep: { again: blob } keeps the small file, so that the picture can leave the chip and come back.
  // rest(root): everything under it that can, shrinks to 64 pixels (5 KB) at once and gives its meshes' memory on the chip back (three.js sends them again when they are drawn). wake(root): back again, one after the other, in a tenth of a second or two.
  const back = new WeakMap(), each = (root, f) => { const saw = new Set(), look = t => { const e = t?.isTexture && back.get(t); if (e && !saw.has(e)) { saw.add(e); f(t, e); } }; root.traverse(q => { for (const m of [].concat(q.material || [])) { if (!m || saw.has(m)) continue; saw.add(m); for (const k in m) if (m[k]?.isTexture) look(m[k]); const u = m.userData; for (const k in u.pics || {}) look(u.pics[k]); look(u.gMap?.value); } }); };
  function rest(root) { let n = 0; each(root, (t, e) => { if (e.asleep || !e.id || Math.max(e.w, e.h) <= 64) return; const was = e.id, b = e.bytes, K = KIND[e.kind]; enter(); try { note(t, e, bake({ t: was, w: e.w, h: e.h, n: levels(e.w, e.h) }, e.o.srgb === undefined ? K : { ...K, srgb: e.o.srgb }, { ...e.o, from: 0 }, fit(e.w, e.h, 64), true)); gl.deleteTexture(was); e.asleep = true; n += b - e.bytes; } finally { leave(); } }); if (n) root.traverse(q => { if (q.isMesh && !q.isSkinnedMesh) q.geometry?.dispose(); }); return n; }
  function wake(root) { const L = []; each(root, (t, e) => { if (!e.asleep) return; e.asleep = false; L.push(createImageBitmap(e.again, { imageOrientation: e.o.flip ? 'flipY' : 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }).then(im => new Promise((ok, no) => later(() => { const px = im.width * im.height; try { if (e.gone || e.asleep) return 0; enter(); let r; try { r = make(im, { ...e.o, flip: false }); } finally { leave(); } const was = e.id; note(t, e, r); gl.deleteTexture(was); return px; } catch (x) { no(x); return 0; } finally { im.close?.(); ok(t); } }))).catch(x => { e.asleep = true; console.warn('texture did not come back:', x.message); })); }); return Promise.all(L); }

  // Painted pictures (canvas) of things that are put away: the phone, the book, the map, what lay in the van. The canvas stays, only the copy on the chip goes (3 to 13 MB each); three.js sends it again by itself when the thing is drawn. hidden = true: only what is under something invisible.
  function nap(root, hidden = false) { let n = 0; const saw = new Set(), go = (o, shown) => { shown = shown && o.visible; if (!shown) for (const m of [].concat(o.material || [])) for (const k in m) { const t = m[k]; if (t?.isCanvasTexture && !saw.has(t)) { saw.add(t); if (renderer.properties.get(t).__webglTexture) { t.dispose(); n++; } } } for (const c of o.children) go(c, shown); }; if (root) go(root, hidden); return n; }

  // gfx.texture(url, { kind: 'colour|normal|mask|grey|data|two', size: longest side, repeat: true|'mirror', alpha: true keeps alpha in the colour, from: 'a' which channel for grey, flip, aniso })
  function texture(url, opts) {
    const o = settings(opts), key = url + JSON.stringify(opts || {}); if (byKey.has(key)) return byKey.get(key); const t = dress(new THREE.ExternalTexture(null), o), e = { url, kind: o.kind, bytes: 0, key, t }; t.name = o.name || String(url).split('/').pop(); byKey.set(key, t); list.push(e);
    if (o.again) { e.again = o.again; e.o = o; back.set(t, e); }
    const bring = then => blob(url).catch(() => 0).then(turn).then(() => fetchPic(url, o.flip).then(im => new Promise((ok, no) => later(() => { try { enter(); const r = make(im, { ...o, flip: false }); leave(); note(t, e, r); then?.(); const px = im.width * im.height; ok(t); return px; } catch (x) { leave(); no(x); return 0; } finally { im.close?.(); } }))).finally(done));
    // SHIP: { late: [r, g, b] } = nobody sees it in the first minute. One plain colour (0 to 255) stands in and `ready` is true at once; the picture comes when gfx.later gets to it.
    if (o.late && latest?.after) { const d = new Uint8Array(64).fill(255); for (let i = 0; i < 16; i++) d.set(o.late, i * 4); enter(); let p; try { p = make({ width: 4, height: 4, data: d }, { ...o, flip: false }); } finally { leave(); } note(t, e, p); t.ready = Promise.resolve(t); latest.after(() => bring(() => gl.deleteTexture(p.t)).then(() => null), { name: t.name }).catch(() => {}); }
    else t.ready = bring();
    t.ready.catch(x => console.warn('texture did not load:', url, x.message)); t.addEventListener('dispose', () => drop(e)); return t;
  }
  // A cut-out needs its alpha apart from its colour: { colour, alpha, ready }. The alpha is one small channel, cheap to test first.
  function cutout(url, opts = {}) {
    const a = settings({ ...opts, kind: 'colour' }), b = settings({ ...opts, kind: 'grey', from: 'a' }), T = [a, b].map((o, i) => { const t = dress(new THREE.ExternalTexture(null), o), e = { url: url + (i ? '#alpha' : ''), kind: o.kind, bytes: 0, t }; t.name = String(url).split('/').pop() + (i ? ' alpha' : ''); t.addEventListener('dispose', () => drop(e)); list.push(e); return [t, e, o]; });
    const ready = fetchPic(url, opts.flip).then(im => new Promise((ok, no) => later(() => { try { enter(); for (const [t, e, o] of T) note(t, e, make(im, { ...o, flip: false })); leave(); const px = im.width * im.height * 2; im.close?.(); ok(T[0][0]); return px; } catch (x) { leave(); no(x); return 0; } }))); T[0][0].ready = T[1][0].ready = ready; return { colour: T[0][0], alpha: T[1][0], ready };
  }
  // Stacks of equal pictures (sampler2DArray). items: urls, bitmaps, { width, height, data } in rgba, or functions that give one of these; three are open at a time; all are brought to `size`.
  function stack(items, opts = {}) {
    const o = settings({ repeat: true, ...opts }), K = KIND[o.kind], t = dress(new THREE.ExternalTexture(null), o), e = { url: opts.name || 'stack of ' + items.length, kind: o.kind, bytes: 0, t }; t.isDataArrayTexture = true; t.name = e.url; list.push(e); t.addEventListener('dispose', () => drop(e)); let S = 0, n = 0, id = null;
    let next = 0; const one = async () => { while (next < items.length) { const i = next++, it = items[i], im = typeof it === 'string' ? await fetchPic(it, o.flip) : await (typeof it === 'function' ? it() : it); await new Promise((ok, no) => later(() => { try { enter();
      if (!id) { S = Math.min(cap(o), Math.max(im.width, im.height)); if (o.kind === 'data') S = o.size || S; if (S >= 1024) S *= { half: .5, quarter: .25 }[globalThis.__rig?.tex] || 1; n = levels(S, S); id = gl.createTexture(); gl.bindTexture(TA, id); gl.texStorage3D(TA, n, usable(K) ? FORMAT[K.mode](o.srgb ?? K.srgb) : PLAIN[K.mode](o.srgb ?? K.srgb), S, S, items.length); e.bytes = sizeOf(S, S, n, usable(K) ? K.bpp : K.plain, items.length); }
      const C = { ...K, srgb: o.srgb ?? K.srgb }; let s = source(im, C.srgb, false); if (s.w !== s.h || Math.log2(s.w / S) % 1) s = resize(s, S, C.srgb); let k = Math.max(0, Math.log2(s.w / S)); if (s.w < S) { s = resize(s, S, C.srgb); k = 0; }
      if (usable(K)) pack(s, id, C, S, S, n, o, i, k); else plain(s, id, C, S, S, n, o, i, k); gl.deleteTexture(s.t); leave(); const px = im.width * im.height; im.close?.(); ok(); return px; } catch (x) { leave(); no(x); return 0; } })); } };
    t.ready = Promise.all([one(), one(), one()]).then(() => { enter(); gl.bindTexture(TA, id); if (!usable(K)) gl.generateMipmap(TA); params(TA, n, o); leave(); note(t, e, { t: id, w: S, h: S, d: items.length, bytes: e.bytes, packed: usable(K) }); return t; }); return t;
  }
  function resize(s, S, srgb) { const n = levels(S, S), t = gl.createTexture(), P = prog('copy', COPY); gl.bindTexture(T2, t); gl.texStorage2D(T2, n, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, S, S); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, T2, t, 0); gl.useProgram(P.p); gl.uniform1i(P.u.src, 0); gl.uniform1i(P.u.srgb, 0); gl.uniform1i(P.u.from, -1); gl.uniform1i(P.u.lod, Math.max(0, Math.floor(Math.log2(Math.max(s.w, s.h) / S)))); gl.uniform2f(P.u.to, S, S); gl.viewport(0, 0, S, S); gl.bindTexture(T2, s.t); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.deleteTexture(s.t); gl.bindTexture(T2, t); gl.generateMipmap(T2); gl.texParameteri(T2, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_NEAREST); gl.texParameteri(T2, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(T2, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return { t, w: S, h: S, n }; }

  // ---- pictures that came in some other way (a GLB, a TextureLoader): packed in place, the first time a material that uses them is seen ----
  const SLOT = { map: 'colour', emissiveMap: 'colour', specularColorMap: 'colour', sheenColorMap: 'colour', normalMap: 'normal', clearcoatNormalMap: 'data', roughnessMap: 'mask', metalnessMap: 'mask', aoMap: 'mask', bumpMap: 'grey', lightMap: 'data' }, bySource = new Map(); let adopted = 0;
  function adopt(m) {
    if (!m || !m.isMaterial || m.isShaderMaterial || soft) return; const seeThrough = m.transparent || m.alphaTest > 0 || m.alphaHash;
    const own = String(m.onBeforeCompile); let hit = false;
    for (const slot in SLOT) { const t = m[slot]; if (!t || t.isExternalTexture || t.userData.keep || (slot === 'normalMap' && own.includes('normalMap'))) continue; if (pull(t, SLOT[slot], seeThrough && slot === 'map')) hit = true; }   // a shader of its own may use the third channel of its normals
    if (hit) m.needsUpdate = true;
  }
  function pull(t, kind, alpha) {
    const im = t.image; if (im?.gone && !bySource.size) return false; if (!im || t.isRenderTargetTexture || t.isVideoTexture || t.isCanvasTexture || t.isDataTexture || t.isCompressedTexture || t.isDataArrayTexture || t.isCubeTexture) return false; const w = im.width, h = im.height; if (!(w >= 64 && h >= 64) || w % 4 || h % 4 || kind === 'data') return false; if (im.complete === false) return false;
    if (!im.gone && !(typeof ImageBitmap !== 'undefined' && im instanceof ImageBitmap) && !(typeof HTMLImageElement !== 'undefined' && im instanceof HTMLImageElement)) return false; const srgb = t.colorSpace === THREE.SRGBColorSpace, K = kind === 'colour' && !srgb ? 'mask' : kind; t.userData.packed = true;
    const o = { kind: K, wrapS: glWrap(t.wrapS), wrapT: glWrap(t.wrapT), aniso: Math.max(4, t.anisotropy), from: 0, alpha, flip: t.flipY && !(im instanceof ImageBitmap), size: t.userData.size || 2048, model: !t.userData.size, mips: t.generateMipmaps }, key = [t.source.uuid, K, o.wrapS, o.wrapT, !!alpha, o.flip].join(); let e = bySource.get(key); if (!e && t.source.data?.gone) { for (const [k, v] of bySource) if (k.startsWith(t.source.uuid)) { e = v; break; } if (!e) return false; }
    if (!e) { enter(); let r; try { r = make(im, o); } finally { leave(); } e = { url: t.name || t.source.uuid.slice(0, 8), kind: K, bytes: r.bytes, w: r.w, h: r.h, packed: r.packed, id: r.t, uses: 0 }; bySource.set(key, e); list.push(e); adopted++; }
    e.uses++; t.dispose(); t.isExternalTexture = true; t.sourceTexture = e.id; if (K === 'normal') t.format = THREE.RED_GREEN_RGTC2_Format; else if (K === 'grey') t.format = THREE.RED_RGTC1_Format; t.addEventListener('dispose', () => { if (--e.uses <= 0) { bySource.delete(key); drop(e); } }); return true;
  }
  // After everything that shares a picture is on the chip, the decoded original can go. SPEED: not only the packed ones: every picture that three.js has sent (a 2048 picture is 16 MB, 77 of them were 297 MB).
  // Nobody may set needsUpdate on such a texture afterwards, nor clone it with other settings; userData.hold = true keeps the picture.
  const letGo = t => { const im = t?.isTexture && t.source?.data; if (!im || im.gone || t.userData.hold || t.isCanvasTexture || t.isVideoTexture || t.isDataTexture || !((typeof ImageBitmap !== 'undefined' && im instanceof ImageBitmap) || (typeof HTMLImageElement !== 'undefined' && im instanceof HTMLImageElement))) return 0;
    if (!(t.userData.packed && t.isExternalTexture)) { const p = renderer.properties.get(t); if (!(t.version > 0) || !p.__webglTexture || p.__version !== t.version) return 0; } const n = im.width * im.height * 4; t.source.data = { width: im.width, height: im.height, gone: true }; im.close?.(); return n; };
  function forget(root) { const saw = new Set(); let n = 0; root.traverse(o => { for (const m of [].concat(o.material || [])) { if (saw.has(m)) continue; saw.add(m); for (const k in m) if (m[k]?.isTexture) n += letGo(m[k]); const u = renderer.properties.get(m).uniforms; for (const k in u) { const v = u[k]?.value; if (v?.isTexture) n += letGo(v); } } }); return n; }

  const report = () => { const by = {}; let sum = 0; for (const e of list) { const k = /forest/.test(e.url) ? 'forest' : (String(e.url).match(/(\w+)[-_/]/) || [0, 'other'])[1]; by[k] = (by[k] || 0) + e.bytes / 1e6; sum += e.bytes / 1e6; } return { MB: +sum.toFixed(1), packing: soft ? 'off, no chip' : packs, pictures: list.length, by: Object.fromEntries(Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, +v.toFixed(1)])), largest: [...list].sort((a, b) => b.bytes - a.bytes).slice(0, 24).map(e => `${e.url} ${e.w}x${e.h} ${e.kind}${e.packed ? '' : ' plain'} ${(e.bytes / 1e6).toFixed(1)} MB`) }; };
  test();
  return latest = { after: null, texture, cutout, stack, atlas, get chip() { return !soft; }, adopt, pack: (t, kind, alpha) => { const p = pull(t, kind, alpha); if (p) letGo(t); return p; }, forget, report, list, get packs() { return packs; }, get waiting() { return queue.length; }, idle: async () => { while (busy || queue.length) await tick(); }, rest, wake, nap, get level() { return level; }, tidy() { if (scratch) gl.deleteTexture(scratch.t); if (pbo) gl.deleteBuffer(pbo.b); scratch = pbo = null; }, set level(l) { level = l; limitK = l === 0 ? .5 : 1; }, get bytes() { return list.reduce((a, e) => a + e.bytes, 0); } };
}
