#include "bind.hlsli"
// A sheet of small triangles, bent: 512 x 256 fields per instance or draw, made from the number of the vertex
cbuffer K : register(b0) { uint first; uint across, down; float depth; };
struct O { float4 pos : SV_Position; float3 n : N; float2 uv : UV; float4 was : WAS; float4 now : NOW; };
[RootSignature(ROOT)] O main(uint v : SV_VertexID, uint inst : SV_InstanceID) { O o; uint n = first + inst; float2 g = float2(v % (across + 1), v / (across + 1)) / float2(across, down); uint2 cell = uint2(n % 4, n / 4 % 4); o.uv = g * 8; float2 p = (g + cell) / 4; float h = sin(g.x * 40 + n) * cos(g.y * 31); o.pos = float4(p * float2(2, -2) + float2(-1, 1) + h * .002, .1 + .02 * h + .0005 * n, 1); o.n = normalize(float3(h, 1, -h)); o.now = o.pos; o.was = o.pos + float4(.001, 0, 0, 0); return o; }
