// Ray tracing in software, step 3: for the eye only (the sum of the pictures stays sharp): 12 neighbours on the same plane, near ones where something stands close by (its contact shadow stays), wider where the light comes from far or the picture is young.
#include "corners.hlsli"
cbuffer K : register(b0) { uint src, raw, metres, normal, many, dst; float2 n; };
[RootSignature(ROOT)][numthreads(8, 8, 1)] void main(uint3 id : SV_DispatchThreadID) {
    if (any(id.xy >= uint2(n))) return; int2 p = id.xy, top = int2(n) - 1; uint2 off = uint2(count.x & 1, count.x >> 1 & 1), at = min(id.xy * 2 + off, uint2(size.xy) - 1); float4 c = T2[src].Load(int3(p, 0)); if (c.a > 249) { W2[dst][p] = c; return; }
    float3 nn = mul((float3x3)view, octDec(T2[normal][at].xy * 2 - 1)), v0 = viewAt((at + .5) * size.zw, c.a); float old = T2[many].Load(int3(p, 0)).x * 63 / 40, near = 0; for (uint k = 0; k < 4; k++) near += min(T2[raw].Load(int3(clamp(p + int2(k & 1, k >> 1) * 2 - 1, 0, top), 0)).a, 4.0) * .0625;
    float wide = lerp(12, 2.5, saturate(old)) + 5 * near, ws = 1, sn, cs; sincos(ign(id.xy + 37) * 6.2832, sn, cs); float3 sum = c.rgb;
    for (uint i = 0; i < 12; i++) { float rr = sqrt((i + 1.0) / 12) * wide, s2, c2; sincos(i * 2.39996, s2, c2); float2 o = float2(c2, s2) * rr; int2 q = clamp(p + int2(round(float2(o.x * cs - o.y * sn, o.x * sn + o.y * cs))), 0, top); uint2 f = min(uint2(q) * 2 + off, uint2(size.xy) - 1); float4 x = T2[src].Load(int3(q, 0)); float3 nq = mul((float3x3)view, octDec(T2[normal][f].xy * 2 - 1)); float out_ = abs(dot(nn, viewAt((f + .5) * size.zw, x.a) - v0)); float w = saturate(1.3 - out_ / (.008 * c.a + .025)) * pow(saturate(dot(nn, nq)), 8) * (1 - .6 * i / 12.0); sum += x.rgb * w; ws += w; }
    W2[dst][p] = float4(sum / ws, c.a);
}
