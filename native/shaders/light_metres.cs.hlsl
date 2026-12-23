// Depth in metres along the view with four steps down, for corners, marches and blurs. A step keeps mostly the far half of its four texels, weighted, so thin near things do not grow (idea: XeGTAO, Intel, MIT).
#include "frame.hlsli"
cbuffer K : register(b0) { uint src, d0, d1, d2, d3; };
groupshared float g[64];
float four(float a, float b, float c, float d) { float m = max(max(a, b), max(c, d)), k = 1 / (.12 * m + .05); float4 z = float4(a, b, c, d), w = saturate(1 - (m - z) * k); return dot(z, w) / dot(w, 1); }
[RootSignature(ROOT)][numthreads(8, 8, 1)] void main(uint3 i : SV_DispatchThreadID, uint3 l : SV_GroupThreadID) {
    float d = T2[src][min(i.xy, uint2(size.xy) - 1)].x; float z = d > 0 ? min(viewZ(d), 60000) : 60000; W2[d0][i.xy] = z; uint k = l.y * 8 + l.x; g[k] = z; GroupMemoryBarrierWithGroupSync();
    if (((l.x | l.y) & 1) == 0) { z = four(g[k], g[k + 1], g[k + 8], g[k + 9]); W2[d1][i.xy >> 1] = z; g[k] = z; } GroupMemoryBarrierWithGroupSync();
    if (((l.x | l.y) & 3) == 0) { z = four(g[k], g[k + 2], g[k + 16], g[k + 18]); W2[d2][i.xy >> 2] = z; g[k] = z; } GroupMemoryBarrierWithGroupSync();
    if (k == 0) W2[d3][i.xy >> 3] = four(g[0], g[4], g[32], g[36]);
}
