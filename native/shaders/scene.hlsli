// Objects, models and lists on the chip (src/render/rows.h). An instance brings one number, ROW = object | part row << 15; b0 = table numbers; b2 = matrices of this view.
#ifndef SCENE_HLSLI
#define SCENE_HLSLI
#include "mesh.hlsli"
#define OBJ_HANDS 2
#define OBJ_OUTLINE 32
#define OBJ_LIVE 0x80000000u
#define OBJ_SKINNED 0x40000000u
#define OBJ_PIECES 0x20000000u
#ifndef SCENE_COMPUTE
cbuffer Draw : register(b0) { uint dModels, dParts, dSwaps, dFree; };
cbuffer ViewCB : register(b2) { float4x4 vNow /* with jitter */, vClean, vPrev; };
struct PartRow { uint first, count, material, piece, instBase, skinDelta, kind, model; };
PartRow partAt(uint i) { ByteAddressBuffer b = BB[dParts]; uint4 x = b.Load4(i * 32), y = b.Load4(i * 32 + 16); PartRow p; p.first = x.x; p.count = x.y; p.material = x.z; p.piece = x.w; p.instBase = y.x; p.skinDelta = y.y; p.kind = y.z; p.model = y.w; return p; }
struct Obj { float4 now[3], prev[3]; uint model, flags, boneNow, bonePrev, tint, look, swap, seed; };
Obj objAt(uint i) { ByteAddressBuffer b = BB[tabA.x]; uint a = i * 128; Obj o; o.now[0] = asfloat(b.Load4(a)); o.now[1] = asfloat(b.Load4(a + 16)); o.now[2] = asfloat(b.Load4(a + 32)); o.prev[0] = asfloat(b.Load4(a + 48)); o.prev[1] = asfloat(b.Load4(a + 64)); o.prev[2] = asfloat(b.Load4(a + 80)); uint4 x = b.Load4(a + 96), y = b.Load4(a + 112); o.model = x.x; o.flags = x.y; o.boneNow = x.z; o.bonePrev = x.w; o.tint = y.x; o.look = y.y; o.swap = y.z; o.seed = y.w; return o; }
struct M34 { float4 r[3]; };
M34 boneAt(uint i) { ByteAddressBuffer b = BB[tabA.y]; uint a = i * 48; M34 m; m.r[0] = asfloat(b.Load4(a)); m.r[1] = asfloat(b.Load4(a + 16)); m.r[2] = asfloat(b.Load4(a + 32)); return m; }
float3 mulP(M34 m, float3 p) { float4 q = float4(p, 1); return float3(dot(m.r[0], q), dot(m.r[1], q), dot(m.r[2], q)); } float3 mulN(M34 m, float3 n) { return float3(dot(m.r[0].xyz, n), dot(m.r[1].xyz, n), dot(m.r[2].xyz, n)); }
M34 blend(uint at, uint4 ids, float4 w) { M34 m = boneAt(at + ids.x); [unroll] for (int k = 0; k < 3; k++) m.r[k] *= w.x; [unroll] for (int j = 1; j < 4; j++) if (w[j] > 0) { M34 q = boneAt(at + ids[j]); [unroll] for (int l = 0; l < 3; l++) m.r[l] += q.r[l] * w[j]; } return m; }
void skinOf(uint vertex, uint delta, out uint4 ids, out float4 w) { uint2 s = BB[mesh.w].Load2((vertex + delta) * 8); ids = uint4(s.x & 255, (s.x >> 8) & 255, (s.x >> 16) & 255, s.x >> 24); w = rgba8(s.y); }
struct Pix { float4 pos : SV_Position; float4 nrm : A /* w: occlusion */; float4 tan : B; float4 uv : C /* z wear, w dirt */; nointerpolation float pale : H /* lightness of this board */; float3 local : D; float3 now : E; float3 prev : F; nointerpolation uint3 id : G /* object, material, bits */;
#ifdef TORN
    float3 rest : I /* place on the piece before anything moves it: wounds stick there */; nointerpolation uint piece : J;
#endif
};
#endif
#endif
