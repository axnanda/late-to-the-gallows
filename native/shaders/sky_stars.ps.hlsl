#include "bind.hlsli"
struct V { float4 pos : SV_Position; float2 q : Q; nointerpolation float3 c : C; nointerpolation float2 glow : G /* share of the light in the glow, edge of the point in q */; };
[RootSignature(ROOT)] float4 main(V i) : SV_Target { float r2 = dot(i.q, i.q); return float4(i.c * (exp(-r2 * i.glow.y) + i.glow.x * saturate(1 - r2) * saturate(1 - r2) / (r2 * 60 + 1)), 0); }
