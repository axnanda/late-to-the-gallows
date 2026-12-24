// Smoke, dust, fire at half size. Four looks into the book, one at the depth, six multiply-adds: every light is already in the six colours.
#include "fx.hlsli"
#include "fx_soft.hlsli"
[RootSignature(ROOT)] float4 main(SoftV i) : SV_Target {
    float scene = viewZ(T2[fxTex.z].Load(int3(i.pos.xy, 0)).x), own = viewZ(i.pos.z), soft = saturate((scene - own) / max(i.k.w, .02)); if (soft <= 0) discard;
    if (i.k.y <= 0) { // burning powder: light only, no body, and no book either (a ball of fire begins at the foot of its picture): a white core, uneven tongues all round, yellow and then red at their ends. Costs no look into a picture
        float2 q = i.uvl.xy * 2 - 1; float r = length(q), an = atan2(q.y, q.x), se = i.k.x * 7.31; if (r >= 1) discard; float tongue = .34 + .22 * sin(an * 3 + se) + .18 * sin(an * 5 + se * 1.7) + .12 * sin(an * 9 + se * 2.3 + r * 5), edge = saturate(1 - r / max(tongue, .12)), core = exp(-r * r * 34), h = saturate(core * 1.4 + sq(edge) * .75 + .10 * exp(-r * r * 6) * (1 - r)); if (h <= .004) discard;
        float most = i.k.z * 2; most /= sqrt(1 + sq(most / 11));   // the whole flame is held down together: when only its brightest dots were, the dusk (an eye wide open) made a flat disc with a hard rim of it
        return float4(float3(1, .30 + .58 * saturate(h * 1.15), .05 + .62 * sq(saturate(h * 1.05))) * h * h * lerp(1, 1 / max(h, .05), saturate(2 - most * .25)) * most * soft, 0); }
    uint f0 = uint(i.k.x), f1 = (f0 + 1) & 63; float t = i.k.x - f0, m = .5 / 256 * exp2(i.uvl.z); float2 q = clamp(i.uvl.xy, m, 1 - m); float2 u0 = (q + float2(f0 & 7, f0 >> 3)) / 8, u1 = (q + float2(f1 & 7, f1 >> 3)) / 8; Texture2DArray<float4> B = TA[fxRead.w]; float s = i.b.x * 2;
    float4 a = lerp(B.SampleLevel(sClamp, float3(u0, s), i.uvl.z), B.SampleLevel(sClamp, float3(u1, s), i.uvl.z), t), b = lerp(B.SampleLevel(sClamp, float3(u0, s + 1), i.uvl.z), B.SampleLevel(sClamp, float3(u1, s + 1), i.uvl.z), t);
    float al = saturate(a.a * i.k.y) * soft; float3 c = a.r * i.c0 + a.g * i.c1 + a.b * i.c2 + b.r * i.c3 + b.g * i.c4 + b.b * i.c5; float h = b.a * b.a * 2; if (i.b.x == 1) h *= exp(-i.k.x * .019); /* a ball of fire goes out from its cool folds inwards: orange breaks through black */ float ht = min(h * 1.05, 1.3); float3 glow = float3(1, .17 + .58 * pow(ht, 1.1), .03 + .34 * pow(ht, 2.2)) * pow(h, 1.5); c /= sqrt(1 + dot(c, c) / 12); float3 o = (c + i.hz) * al + glow * i.k.z * soft; float top = max(o.r, max(o.g, o.b)) / 6;
    return float4(o / sqrt(1 + top * top), al);   // fire at night is a thousand times brighter than the wood: like film, it stops at a few times white and keeps its colour and its folds
}
