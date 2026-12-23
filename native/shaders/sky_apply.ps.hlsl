// The sky where nothing stands in front of it, and the haze over everything. Drawn with "colour + a share of what was there": one full triangle, blending, one depth read.
#include "ambient.hlsli"
#include "full.hlsli"
cbuffer K : register(b0) { uint depthTex; uint sharp; };
[RootSignature(ROOT)] float4 main(Full i) : SV_Target {
    float z = T2[depthTex].Load(int3(i.pos.xy, 0)).x; float4 h = hazeAt(i.uv, z); if (z > 0) return float4(h.rgb, 1 - h.a);
    SkyInfo s = skyInfo(); float3 d = normalize(worldAt(i.uv, lens.x / 1000) - eye.xyz); float3 L = T2[tabC.x].SampleLevel(sWrapSoft, skyUv(d), 0).rgb;
    float c = dot(d, s.sunDir.xyz); if (c > .9999) { float a = acos(min(c, 1)) / .00465, e = saturate((1 - a) * 12); if (e > 0 && sun.y > 0) { float mu = sqrt(max(1 - a * a, 0)); L += e * min(sunColor.rgb * light.x / (PI * sq(.00465)), 600) * (1 - .6 * (1 - mu)) * (dot(sun.xyz, s.sunDir.xyz) > .999 ? 1 : 0); } }
    c = dot(d, s.moonDir.xyz); if (c > .9999) { float3 m = s.moonDir.xyz, x = normalize(cross(float3(0, 1, 0), m)), y = cross(m, x); float2 q = float2(dot(d, x), dot(d, y)) / .0047; float r2 = dot(q, q); if (r2 < 1) { float3 n = x * q.x + y * q.y - m * sqrt(1 - r2); float l = saturate(dot(n, s.sunDir.xyz) * 1.6), sea = smoothstep(.35, .65, vnoise(q * 2.3 + 9)) * .45 + .1 * vnoise(q * 9); L += min(float3(1, .97, .9) * 4200 * l * (1 - sea) * light.x, 40) * saturate((1 - sqrt(r2)) * 6) * smoothstep(-.01, .03, d.y); } }
    float4 k = cloudsIn(s, d); L = L * k.a + k.rgb; return float4(L * h.a + h.rgb, 1);
}
