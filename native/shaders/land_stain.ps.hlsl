// r blood, g soot, b pressed ground (tyres, feet), a wet and oily
#include "bind.hlsli"
cbuffer Draw : register(b0) { uint tList, at, tNoise, pad; };
[RootSignature(ROOT)] float4 main(float4 pos : SV_Position, float2 q : Q, nointerpolation float2 how : H) : SV_Target0 {
    float r = length(q), n = T2[tNoise].SampleLevel(sWrapSoft, pos.xy / 160 + how.y, 0).g, m = T2[tNoise].SampleLevel(sWrapSoft, pos.xy / 47 + how.y, 0).b; float e = r + (n - .5) * .9 + (m - .5) * .5, v = smoothstep(1.05, .55, e);
    if (how.x < .5) return float4(v, 0, 0, v * .35); if (how.x < 1.5) return float4(0, 0, 0, v); if (how.x < 2.5) return float4(0, smoothstep(1.35, .2, e) * .9, 0, 0); if (how.x < 3.5) return float4(0, 0, smoothstep(1.1, .8, abs(q.x)) * smoothstep(1.4, .9, abs(q.y)) * (.6 + .4 * m), 0); return float4(0, 0, smoothstep(1.1, .75, r) * .8, 0);
}
