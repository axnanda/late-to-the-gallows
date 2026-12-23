#include "bind.hlsli"
cbuffer K : register(b0) { uint dst; };
[RootSignature(ROOT)][numthreads(8, 8, 1)] void main(uint3 i : SV_DispatchThreadID) { W2[dst][i.xy] = float4(.25, .5, .75, 1); }
