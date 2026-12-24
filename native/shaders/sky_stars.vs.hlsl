// Every star is a small square of 3 pixels where it really stands. The catalogue lies in a buffer: direction among the stars, w = brightness (whole part, in 1/1000 of magnitude 0) + colour (rest).
// With lamps = 1 the same for the lamps of this picture (shaders/lamps.hlsli): a point as bright as its light that reaches the eye, and a glow round it that lens and eye make. What stands before a lamp hides it (depth).
#include "ambient.hlsli"
#include "lamps.hlsli"
cbuffer K : register(b0) { uint stars, lamps; };
struct V { float4 pos : SV_Position; float2 q : Q; nointerpolation float3 c : C; nointerpolation float2 glow : G; };
[RootSignature(ROOT)] V main(uint v : SV_VertexID, uint i : SV_InstanceID) {
    V o; o.pos = float4(2, 2, 0, 1); o.q = 0; o.c = 0; o.glow = float2(0, 2.25); SkyInfo s = skyInfo(); float2 q = float2(v == 1 || v == 2 || v == 4 ? 1 : -1, v == 2 || v == 4 || v == 5 ? 1 : -1); float pixel = sq(2 * lens.y * size.w);
    if (lamps) {
        Lamp l = lampAt(i); float3 d = eye.xyz - l.p; float r = length(d); if (l.id == 0 || r < 1.2 || (l.fog > 0 && l.fog < .02) /* light that only stands for a bounce or a screen: no glass to be seen */) return o; d /= r;
        float cone = l.kind & 1 ? .012 + torchShape(l, d) : l.kind & 2 ? .006 + headShape(l, d) : l.cosOut < -.99 ? 1 : .012 + sq(saturate((dot(d, l.dir) - l.cosOut) / max(l.cosIn - l.cosOut, 1e-3)));                     // from the side one still sees the glass
        float4 c = mul(viewProj, float4(l.p + d * min(.22 + l.radius, r * .4), 1)); if (c.w <= lens.x) return o; float2 xy = c.xy / c.w; if (any(abs(xy) > 1.05)) return o;
        float air = hazeAt(toUv(c), c.z / c.w).a, lux = max(l.color.r, max(l.color.g, l.color.b)) * cone / (r * r) * air; float3 tone = l.color / max(max(l.color.r, max(l.color.g, l.color.b)), 1e-6);
        float wide = clamp(2.2 * pow(lux * light.x / pixel, .22), 3, 46);                                                                      // pixels: a stronger light has a larger glow
        float peak = min(lux * light.x / pixel / 3.1 /* spread over the three pixels of the point */, 90) * saturate(2 - l.radius / (r * sqrt(pixel)) * .5) /* near by the bulb itself is drawn */; if (peak < .003) return o;
        o.c = tone * peak; o.q = q; o.glow = float2(min(.03, .8 / peak), 2.25 * sq(wide / 1.5) * .5); o.pos = float4(xy + q * wide * 2 * size.zw, c.z / c.w, 1); return o;
    }
    float4 a = BB[stars].Load<float4>(i * 16); float3 d = s.star[0].xyz * a.x + s.star[1].xyz * a.y + s.star[2].xyz * a.z; if (d.y < .01) return o;
    float4 c = mul(viewProj, float4(d, 0)); if (c.w <= 0) return o; c.xyz /= c.w; if (any(abs(c.xy) > 1.02)) return o;
    float flux = floor(a.w) * .001 * 2.5e-6, warm = frac(a.w); float air = exp(-.22 / max(d.y, .05)) * cloudsIn(s, d).a; float twinkle = 1 + .5 * (1 - d.y) * sin(eye.w * (7 + 9 * h01(i)) + i * 2.4) * exp(-3 * d.y);
    o.c = lerp(float3(.75, .88, 1.3), float3(1.35, .92, .55), warm) * min(flux * 1.8 / pixel / 3.1 * air * twinkle * light.x, 6); if (max(o.c.r, o.c.b) < .0015) return o; o.q = q; o.pos = float4(c.xy + q * 1.5 * 2 * size.zw, 0, 1); return o;
}
