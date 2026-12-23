// Every star is a small square of 3 pixels where it really stands. The catalogue lies in a buffer: direction among the stars, w = brightness (whole part, in 1/1000 of magnitude 0) + colour (rest).
#include "ambient.hlsli"
cbuffer K : register(b0) { uint stars; };
struct V { float4 pos : SV_Position; float2 q : Q; nointerpolation float3 c : C; };
[RootSignature(ROOT)] V main(uint v : SV_VertexID, uint i : SV_InstanceID) {
    V o; o.pos = float4(2, 2, 0, 1); o.q = 0; o.c = 0; SkyInfo s = skyInfo(); float4 a = BB[stars].Load<float4>(i * 16); float3 d = s.star[0].xyz * a.x + s.star[1].xyz * a.y + s.star[2].xyz * a.z; if (d.y < .01) return o;
    float4 c = mul(viewProj, float4(d, 0)); if (c.w <= 0) return o; c.xyz /= c.w; if (any(abs(c.xy) > 1.02)) return o; float2 q = float2(v == 1 || v == 2 || v == 4 ? 1 : -1, v == 2 || v == 4 || v == 5 ? 1 : -1);
    float flux = floor(a.w) * .001 * 2.5e-6, warm = frac(a.w), pixel = sq(2 * lens.y * size.w); float air = exp(-.22 / max(d.y, .05)) * cloudsIn(s, d).a; float twinkle = 1 + .5 * (1 - d.y) * sin(eye.w * (7 + 9 * h01(i)) + i * 2.4) * exp(-3 * d.y);
    o.c = lerp(float3(.75, .88, 1.3), float3(1.35, .92, .55), warm) * min(flux / pixel / 3.1 * air * twinkle * light.x, 6); if (max(o.c.r, o.c.b) < .0015) return o; o.q = q; o.pos = float4(c.xy + q * 1.5 * 2 * size.zw, 0, 1); return o;
}
