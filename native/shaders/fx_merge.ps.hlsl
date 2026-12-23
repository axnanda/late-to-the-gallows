// Brings the half-size smoke back: smooth where the depth is smooth, at edges only from the neighbour that lies at the same depth.
#include "fx.hlsli"
#include "full.hlsli"
[RootSignature(ROOT)] float4 main(Full i) : SV_Target {
    float2 uv = i.pos.xy * size.zw, h = uv * fxHalf.xy - .5; float4 mid = T2[fxTex.w].SampleLevel(sClamp, clamp(uv * fxHalf.xy, .5, fxHalf.xy - .5) * fxHalf.zw, 0);   // the picture fills only a part of the texture
    int2 b = int2(floor(h)); float2 f = h - b; float z = viewZ(T2[fxTex.x].Load(int3(i.pos.xy, 0)).x); int2 m = int2(fxHalf.xy) - 1; float4 dz; float4 w = float4((1 - f.x) * (1 - f.y), f.x * (1 - f.y), (1 - f.x) * f.y, f.x * f.y); float4 s = 0; float sum = 0; bool edge = false;
    float4 d; for (uint k = 0; k < 4; k++) { int2 q = clamp(b + int2(k & 1, k >> 1), 0, m); d[k] = viewZ(T2[fxTex.z].Load(int3(q, 0)).x); } dz = abs(d - z) / z; if (all(dz < .06)) { if (mid.a <= 0 && !any(mid.rgb > 0)) discard; return mid; }
    for (uint j = 0; j < 4; j++) { int2 q = clamp(b + int2(j & 1, j >> 1), 0, m); float e = (w[j] + .02) / (1e-3 + dz[j] * dz[j]); s += T2[fxTex.w].Load(int3(q, 0)) * e; sum += e; } s /= sum; if (s.a <= 0 && !any(s.rgb > 0)) discard; return s;
}
