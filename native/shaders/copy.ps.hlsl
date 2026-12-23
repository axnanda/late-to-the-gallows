#include "bind.hlsli"
#include "full.hlsli"
cbuffer K : register(b0) { uint src; };
[RootSignature(ROOT)] float4 main(Full i) : SV_Target { return float4(T2[src].SampleLevel(sClamp, i.uv, 0).rgb, 1); }
