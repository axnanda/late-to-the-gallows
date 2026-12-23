#include "frame.hlsli"
cbuffer Draw : register(b0) { uint tPoints, tDepth; };
struct Out { float4 pos : SV_Position; float3 p : P; float2 flow : F; float3 how : H /* white, depth, across */; };
[RootSignature(ROOT)] Out main(uint id : SV_VertexID) { uint a = id * 32; float4 q = asfloat(BB[tPoints].Load4(a)), w = asfloat(BB[tPoints].Load4(a + 16)); Out o; o.p = q.xyz; o.flow = float2(q.w, w.x); o.how = w.yzw; o.pos = mul(viewProj, float4(q.xyz, 1)); return o; }
