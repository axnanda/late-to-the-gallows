#include "bind.hlsli"
#include "full.hlsli"
[RootSignature(ROOT)] Full main(uint i : SV_VertexID) { Full o; o.uv = float2((i << 1) & 2, i & 2); o.pos = float4(o.uv * float2(2, -2) + float2(-1, 1), 0, 1); return o; }
