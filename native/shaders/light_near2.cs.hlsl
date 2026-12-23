// Calms light_near: 12 neighbours on the same surface, then the mean of some 16 pictures, moved along with things; what was hidden starts anew. Half size. a = distance along the view, for the next picture and for enlarging (light_shade).
#include "frame.hlsli"
cbuffer K : register(b0) { uint src, metres, normal, motion, old, dst; float2 n; };
[RootSignature(ROOT)][numthreads(8, 8, 1)] void main(uint3 id : SV_DispatchThreadID) {
    if (any(id.xy >= uint2(n))) return; int2 p = id.xy, top = int2(n) - 1; uint2 at = min(id.xy * 2 + uint2(count.x & 1, count.x >> 1 & 1), uint2(size.xy) - 1); Texture2D<float4> t = T2[metres], a = T2[src]; float z = t[at].x; float3 c = a[p].rgb; if (z > 250) { W2[dst][p] = float4(0, 0, 0, min(z, 60000)); return; }
    float3 nn = octDec(T2[normal][at].xy * 2 - 1); float turn = ign(id.xy) * 6.2832, w = 1, sn, cs; sincos(turn, sn, cs); float3 sum = c / (1 + lum(c)); float3 lo = c, hi = c;
    static const float2 o[12] = { float2(.9, .3), float2(-.4, 1), float2(-1, -.5), float2(.5, -1.1), float2(2.2, -.6), float2(1.1, 2), float2(-1.6, 1.7), float2(-2.3, -.9), float2(-.3, -2.4), float2(2.1, -2.2), float2(3.4, 1), float2(-3.2, 1.2) };
    for (uint i = 0; i < 12; i++) { int2 q = clamp(p + int2(round(float2(o[i].x * cs - o[i].y * sn, o[i].x * sn + o[i].y * cs) * 1.4)), 0, top); uint2 f = min(uint2(q) * 2 + uint2(count.x & 1, count.x >> 1 & 1), uint2(size.xy) - 1); float zq = t[f].x; float3 x = a[q].rgb; float k = saturate(1.2 - abs(zq - z) / (.02 * z + .06)) * pow(saturate(dot(nn, octDec(T2[normal][f].xy * 2 - 1))), 4); sum += x * k / (1 + lum(x)); w += k; lo = min(lo, x); hi = max(hi, x); }
    sum /= w; sum /= max(1 - lum(sum), .02); float2 uv = (at + .5) * size.zw, m = T2[motion][at].xy, was = uv - jitter.xy + m; float keep = 0; float3 h = 0;
    if (more.w > 0 && all(was > 0) && all(was < 1)) { float4 q = mul(prevViewProj, float4(worldAt(uv, lens.x / z), 1)); float4 b = T2[old].SampleLevel(sPoint, texUvPrev(was), 0); if (abs(b.a - q.w) < .06 * q.w + .1) { h = clamp(T2[old].SampleLevel(sClamp, texUvPrev(was), 0).rgb * (light.x / max(light.y, 1e-9)), 0, max(hi * 1.5 + .02, sum * 2)); keep = .94; } }
    float3 r = lerp(sum, h, keep); if (any((asuint(r) & 0x7f800000) == 0x7f800000)) r = 0; W2[dst][p] = float4(asfloat((asuint(r) + uint3(blue(id.xy).rgb * 8191.99)) & 0xffffe000u), min(z, 60000));
}
