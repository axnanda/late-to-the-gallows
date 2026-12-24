// Ray tracing in software, step 2: the rays of up to 40 pictures together (mirrors: 8). What was hidden or has moved starts anew: then the neighbours help more (wide search), later less.
// Reads per texel: 8 of the old, 10 x 3 of the neighbours. Writes 8 + 1 bytes.
#include "frame.hlsli"
cbuffer K : register(b0) { uint raw, metres, normal, motion, old, oldMany, dst, many; float2 n; uint most /* pictures that count together; few while somebody shoots: that light must not stay */; float spread /* 1 for light from around, less for mirrors */; uint mirror /* what is behind the surface moves otherwise than the surface: held between the neighbours of now */; };
[RootSignature(ROOT)][numthreads(8, 8, 1)] void main(uint3 id : SV_DispatchThreadID) {
    if (any(id.xy >= uint2(n))) return; int2 p = id.xy, top = int2(n) - 1; uint2 off = uint2(count.x & 1, count.x >> 1 & 1), at = min(id.xy * 2 + off, uint2(size.xy) - 1); Texture2D<float4> t = T2[metres], a = T2[raw]; float z = t[at].x; if (z > 250) { W2[dst][p] = float4(0, 0, 0, min(z, 60000)); W2[many][p] = 0; return; }
    float2 uv = (at + .5) * size.zw, was = uv - jitter.xy + T2[motion][at].xy; float3 h = 0; float w = 0, c = 0;
    if (more.w > 0 && all(was > 0) && all(was < 1)) {
        float zq = mul(prevViewProj, float4(worldAt(uv, lens.x / z), 1)).w; float2 f = was * fullPrev.xy * fullPrev.zw * .5 - .5; int2 b = int2(floor(f)), end = int2(fullPrev.xy * fullPrev.zw * .5 + .5) - 1; f -= b;
        for (uint i = 0; i < 4; i++) { int2 o = int2(i & 1, i >> 1), q = clamp(b + o, 0, end); float4 x = T2[old].Load(int3(q, 0)); float k = ((o.x ? f.x : 1 - f.x) * (o.y ? f.y : 1 - f.y) + .001) * (abs(x.a - zq) < .05 * zq + .08); h += x.rgb * k; c += T2[oldMany].Load(int3(q, 0)).x * k; w += k; }
        if (w > .02) { h *= light.x / max(light.y, 1e-9) / w; c /= w; } else { c = 0; h = 0; }
    }
    float3 nn = octDec(T2[normal][at].xy * 2 - 1); float young = 1 - c, wide = (1.5 + 7 * young * young) * spread, ws = 1, sn, cs; sincos(ign(id.xy) * 6.2832, sn, cs); float3 mid = a[p].rgb, sum = mid, lo = mid, hi = mid;
    for (uint i = 0; i < 10; i++) { float rr = sqrt((i + 1.0) / 10) * wide, th = i * 2.39996, s2, c2; sincos(th, s2, c2); float2 o = float2(c2, s2) * rr; int2 q = clamp(p + int2(round(float2(o.x * cs - o.y * sn, o.x * sn + o.y * cs))), 0, top); uint2 f = min(uint2(q) * 2 + off, uint2(size.xy) - 1); float zq = t[f].x; float k = saturate(1.2 - abs(zq - z) / (.02 * z + .06)) * pow(saturate(dot(nn, octDec(T2[normal][f].xy * 2 - 1))), 4); float3 x = a[q].rgb; sum += x * k; ws += k; lo = min(lo, x); hi = max(hi, x); }   // the plain mean: a window seen by one ray in fifty is most of the light in a barn, and every way of holding back what is bright made such rooms black
    sum /= ws; float all_ = min(c * 63 + 1, most); if (mirror) h = clamp(h, lo * .8, hi * 1.2 + .01); float3 r = lerp(h, sum, 1 / all_); if (any((asuint(r) & 0x7f800000) == 0x7f800000)) r = 0;
    W2[dst][p] = float4(asfloat((asuint(r) + uint3(blue(id.xy).rgb * 8191.99)) & 0xffffe000u), min(z, 60000)); W2[many][p] = all_ / 63;
}
