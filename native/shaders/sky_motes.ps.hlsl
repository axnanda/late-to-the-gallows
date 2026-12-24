#include "bind.hlsli"
struct V { float4 pos : SV_Position; float2 q : Q; nointerpolation float3 c : C; };
[RootSignature(ROOT)] float4 main(V i) : SV_Target { float r2 = dot(i.q, i.q); return float4(i.c * exp(-r2 * 2.6), 0); }
