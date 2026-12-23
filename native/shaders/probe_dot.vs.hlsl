#include "bind.hlsli"
cbuffer K : register(b0) { uint k; uint w; };
struct O { float4 pos : SV_Position; nointerpolation uint k : K; };
[RootSignature(ROOT)] O main(uint v : SV_VertexID) { O o; o.k = k; float2 c = float2(v % 513, v / 513);   // the sheet's index buffer: 513 points in a row
    float2 p = (float2(k % 64, k / 64) + c * float2(1, 1)) / 64; o.pos = float4(p * float2(2, -2) + float2(-1, 1), .5, 1); return o; }
