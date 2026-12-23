// Four steps of the depth pyramid at once: the farthest (smallest, reversed depth) of what lies under a texel. Sizes are whole multiples of 256 pixels, so every texel covers exactly its four.
#include "bind.hlsli"
cbuffer K : register(b0) { uint src, d0, d1, d2, d3; uint2 srcSize; };
groupshared float g[64];
[RootSignature(ROOT)][numthreads(8, 8, 1)] void main(uint3 i : SV_DispatchThreadID, uint3 l : SV_GroupThreadID) {
    Texture2D<float4> t = T2[src]; uint2 p = i.xy * 2; float d = 0; if (all(p < srcSize)) d = min(min(t[p].x, t[p + uint2(1, 0)].x), min(t[p + uint2(0, 1)].x, t[p + 1].x));   // reading outside gives 0: endless
    W2[d0][i.xy] = d; uint k = l.y * 8 + l.x; g[k] = d; GroupMemoryBarrierWithGroupSync(); if (((l.x | l.y) & 1) == 0) { d = min(min(d, g[k + 1]), min(g[k + 8], g[k + 9])); if (d1) W2[d1][i.xy >> 1] = d; g[k] = d; }
    GroupMemoryBarrierWithGroupSync(); if (((l.x | l.y) & 3) == 0) { d = min(min(g[k], g[k + 2]), min(g[k + 16], g[k + 18])); if (d2) W2[d2][i.xy >> 2] = d; g[k] = d; }
    GroupMemoryBarrierWithGroupSync(); if (k == 0) { d = min(min(g[0], g[4]), min(g[32], g[36])); if (d3) W2[d3][i.xy >> 3] = d; }
}
