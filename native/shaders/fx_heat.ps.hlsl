// Hot air over a barrel that has fired much: what lies behind is drawn a little beside itself, in waves that climb. First into the half-size picture of the smoke (free by then), bent; then back over the picture. So nothing is read that was bent before, and nothing bright stays standing. The gun and the hands are never bent.
#include "fx.hlsli"
#include "full.hlsli"
cbuffer K : register(b0) { float4 at; /* the muzzle, w how hot 0..1 */ uint back, hdr; };
[RootSignature(ROOT)] float4 main(Full i) : SV_Target {
    if (back) { if (T2[fxTex.x].Load(int3(i.pos.xy, 0)).x > .9) discard; float4 s = T2[fxTex.w].SampleLevel(sClamp, clamp(i.pos.xy * size.zw * fxHalf.xy, .5, fxHalf.xy - .5) * fxHalf.zw, 0); if (s.a <= .004) discard; return s; }
    float2 uv = i.pos.xy / fxHalf.xy; float4 c = mul(viewProjClean, float4(at.xyz, 1)), t = mul(viewProjClean, float4(at.xyz + float3(wind.x * .02, .34, wind.y * .02), 1)); if (at.w <= 0 || c.w < .05 || t.w < .05) return 0;
    float2 k = float2(lens.z, 1), a = toUv(c) * k, b = toUv(t) * k, p = uv * k, ab = b - a; float l = max(length(ab), 1e-3), s = dot(p - a, ab) / (l * l), side = abs(dot(p - a, float2(-ab.y, ab.x) / l)) / l; float m = at.w * smoothstep(-.12, .10, s) * smoothstep(1.05, .35, s) * smoothstep(.16 + .16 * s, .02, side); if (m <= .01) return 0;
    float2 q = float2(dot(p - a, float2(-ab.y, ab.x) / l) / l, s); float h = eye.w; float2 bend = float2(vnoise(q * float2(26, 15) - float2(0, h * 7.5)) - .5, vnoise(q * float2(21, 18) - float2(9, h * 6.1)) - .5); float2 u = uv + bend * float2(1, .6) * m * l * .085 / k; if (any(u <= 0) || any(u >= 1) || T2[fxTex.x].Load(int3(u * size.xy, 0)).x > .9) return 0;   // hands and gun lie in .9..1
    float3 col = T2[hdr].SampleLevel(sClamp, texUv(u), 0).rgb; if (any(!(col < 60000))) return 0; float o = saturate(m * 2.6) * .92; return float4(col * o, o); }
