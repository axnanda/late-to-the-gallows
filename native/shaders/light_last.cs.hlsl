// The last lit picture, a quarter of its size, moved to where things stand now: what surfaces near by send to each other (light_near), and what rough mirrors show. Single glints are held back by their own brightness.
// Reads per texel: 1 motion, 4 colour, 1 depth, 1 normal. Writes 4 + 4 bytes. 166 thousand texels at 1224 lines.
#include "frame.hlsli"
cbuffer K : register(b0) { uint motion, depth, normal, oLight, oNormal; float2 n; };
float3 near11(float3 c) { return asfloat((asuint(max(c, 0)) + uint3(0x10000, 0x10000, 0x20000)) & uint3(0xfffe0000u, 0xfffe0000u, 0xfffc0000u)); }
[RootSignature(ROOT)][numthreads(8, 8, 1)] void main(uint3 id : SV_DispatchThreadID) {
    if (any(id.xy >= uint2(n))) return; uint2 q = min(id.xy * 4 + uint2(1 + (count.x & 1), 1 + (count.x >> 1 & 1)), uint2(size.xy) - 1); float d = T2[depth][q].x; float4 g = T2[normal][q]; W2[oNormal][id.xy] = float4(g.xy, 0, 0);
    float2 u = (id.xy * 4 + 2) * size.zw + T2[motion][q].xy; if (tabD.w == 0 || d <= 0 || trueDepth(d) != d || any(u <= 0) || any(u >= 1)) { W2[oLight][id.xy] = 0; return; }   // the hands and the gun light nothing: they are drawn with another lens
    float3 c = 0; float w = 0; for (uint i = 0; i < 4; i++) { float3 a = T2[tabD.w].SampleLevel(sClamp, texUvPrev(u + (float2(i & 1, i >> 1) * 2 - 1) * size.zw), 0).rgb; float k = 1 / (1 + lum(a)); c += a * k; w += k; }
    W2[oLight][id.xy] = float4(near11(min(c / w * (light.x / max(light.y, 1e-9)), 60)), 1);
}
