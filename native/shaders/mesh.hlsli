// Reading models: vertices, materials (src/render/res.h). A vertex shader gets SV_VertexID = the number out of the big index buffer.
#ifndef MESH_HLSLI
#define MESH_HLSLI
#include "frame.hlsli"
struct Vtx { float3 p; float3 n; float4 t; float2 uv; float4 col; };
Vtx vertexAt(uint i) { ByteAddressBuffer b = BB[mesh.x]; uint a = i * 28; uint4 x = b.Load4(a); uint3 y = b.Load3(a + 16); Vtx v; v.p = asfloat(x.xyz); v.n = decN(x.w); v.t = decT(y.x); v.uv = float2(f16tof32(y.y), f16tof32(y.y >> 16)); v.col = rgba8(y.z); return v; }
struct Mat { uint color, normal, surf, glow, tint; float rough, metal, spec; uint flags; float detailScale; uint detail; float bump, glowPower, uvScale, cut, wrap; };
Mat materialAt(uint i) { ByteAddressBuffer b = BB[mesh.z]; uint a = i * 64; uint4 x = b.Load4(a), y = b.Load4(a + 16), z = b.Load4(a + 32), w = b.Load4(a + 48); Mat m; m.color = x.x; m.normal = x.y; m.surf = x.z; m.glow = x.w; m.tint = y.x; m.rough = asfloat(y.y); m.metal = asfloat(y.z); m.spec = asfloat(y.w); m.flags = z.x; m.detailScale = asfloat(z.y); m.detail = z.z; m.bump = asfloat(z.w); m.glowPower = asfloat(w.x); m.uvScale = asfloat(w.y); m.cut = asfloat(w.z); m.wrap = asfloat(w.w); return m; }
#define MAT_CUT 1
#define MAT_TWOSIDED 2
#define MAT_LEAF 4
#define MAT_SKIN 8
#define MAT_HAIR 16
#define MAT_CLOTH 32
#define MAT_GLASS 64
#define MAT_GLOW 128
#define MAT_DETAIL 512
float3 unpackNormal(float2 rg) { float2 n = rg * 2 - 1; return float3(n, sqrt(saturate(1 - dot(n, n)))); }                          // BC5: x right, y up (OpenGL way)
#endif
