#include "bind.hlsli"
#include "full.hlsli"
cbuffer K : register(b0) { float4 color; };
[RootSignature(ROOT)] float4 main(Full i) : SV_Target { return color * (.5 + .5 * i.uv.x); }
