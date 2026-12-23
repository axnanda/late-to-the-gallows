// Light that eye and lens spread, step by step wider: the first step takes 4x4 pixels with four reads and holds single glints back by their own brightness (Karis 2014); each further one halves with 13 reads (Jimenez, "Next Generation Post Processing in Call of Duty: Advanced Warfare", 2014).
#include "post.hlsli"
cbuffer K : register(b0) { uint src, dst, first, pad; float2 px, size; };
#define S(x, y) s.SampleLevel(sClamp, uv + float2(x, y) * px, 0).rgb
[RootSignature(ROOT)][numthreads(8, 8, 1)] void main(uint3 id : SV_DispatchThreadID) { if (any(id.xy >= uint2(size))) return; Texture2D<float4> s = T2[src]; float2 uv = (id.xy + .5) / size; float3 r = 0;
    if (first) { float t = 0; [unroll] for (int i = 0; i < 4; i++) { float3 c = unsquash(s.SampleLevel(sClamp, uv + (float2(i & 1, i >> 1) * 2 - 1) * px, 0).rgb); float w = 1 / (1 + lum(c) * .08); r += c * w; t += w; } r /= t; }
    else {
        r = S(0, 0) * .125 + (S(-1, -1) + S(1, -1) + S(-1, 1) + S(1, 1)) * .125 + (S(-2, 0) + S(2, 0) + S(0, -2) + S(0, 2)) * .0625 + (S(-2, -2) + S(2, -2) + S(-2, 2) + S(2, 2)) * .03125; }
    W2[dst][id.xy] = float4(near11(min(max(r, 0), 60000)), 1); }
