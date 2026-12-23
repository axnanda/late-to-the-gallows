#include "bind.hlsli"
// Leaf cards: six points each, strewn in depth, so that most of them lie over each other as in a wood
cbuffer K : register(b0) { uint tex; float aspect; float big; uint mode; };
struct O { float4 pos : SV_Position; float3 n : N; float2 uv : UV; float4 was : WAS; float4 now : NOW; };
uint h(uint x) { x = (x ^ 61) ^ x >> 16; x *= 9; x ^= x >> 4; x *= 0x27d4eb2d; return x ^ x >> 15; }
[RootSignature(ROOT)] O main(uint v : SV_VertexID, uint i : SV_InstanceID) { O o; uint a = h(i * 4 + 1), b = h(i * 4 + 2), c = h(i * 4 + 3); float2 at = float2(a & 0xffff, a >> 16) / 65535 * 2 - 1; float z = (b & 0xffff) / 65535.; float s = big * lerp(.35, 1.6, z * z), r = (b >> 16) / 10430.; static const float2 q[6] = {float2(-1, -1), float2(1, -1), float2(-1, 1), float2(-1, 1), float2(1, -1), float2(1, 1)}; float2 p = q[v]; o.uv = p * .5 + .5; p = float2(p.x * cos(r) - p.y * sin(r), p.x * sin(r) + p.y * cos(r)); o.pos = float4(at + p * s * float2(1 / aspect, 1), .05 + z * .9, 1); o.n = normalize(float3(p.x, 1, (c & 255) / 255.)); o.now = o.pos; o.was = o.pos + float4(.002, .001, 0, 0); return o; }
