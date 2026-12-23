#include "frame.hlsli"
cbuffer K : register(b0) { uint src, at, depthTex, pad; float w, h; };
struct Ln { float4 pos : SV_Position; float4 col : A; float z : B; };
[RootSignature(ROOT)] Ln main(uint i : SV_VertexID) { float4 v = asfloat(BB[src].Load4(at + i * 16)); Ln o; o.pos = mul(viewProjClean, float4(v.xyz, 1)); o.col = rgba8(asuint(v.w)); o.z = o.pos.w; return o; }
