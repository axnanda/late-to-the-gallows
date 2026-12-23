// The sky where nothing stands in front of it, and the haze over everything. Drawn with "colour + a share of what was there": one full triangle, blending, one depth read.
#include "ambient.hlsli"
#include "full.hlsli"
cbuffer K : register(b0) { uint depthTex; uint sharp; };
// One point of the clouds' picture covers three or four of the screen's: read with a smooth curve (four reads for sixteen points) and stirred a little by the noise the clouds are made of, so that no squares show at their edges.
float4 smooth4(uint t, float2 uv, float n) {
    float2 p = uv * n - .5, f = frac(p), i = p - f, f2 = f * f, f3 = f2 * f, w0 = (1 - f) * (1 - f) * (1 - f) / 6, w1 = (4 - 6 * f2 + 3 * f3) / 6, w3 = f3 / 6, w2 = 1 - w0 - w1 - w3, a = w0 + w1, b = w2 + w3, u = (i - .5 + w1 / a) / n, v = (i + 1.5 + w3 / b) / n;
    return (T2[t].SampleLevel(sClamp, float2(u.x, u.y), 0) * a.x + T2[t].SampleLevel(sClamp, float2(v.x, u.y), 0) * b.x) * a.y + (T2[t].SampleLevel(sClamp, float2(u.x, v.y), 0) * a.x + T2[t].SampleLevel(sClamp, float2(v.x, v.y), 0) * b.x) * b.y; }
float2 stirred(SkyInfo s, float2 uv, float n) { float2 o = 0; [unroll] for (uint k = 0; k < 2; k++) o += (T3[s.tab2.z].SampleLevel(sWrapSoft, float3(uv * n / 64 * (k ? 1.9 : .6), .3 + .4 * k), 0).xy - .5) * (k ? .8 : 1.6); return uv + o * 1.6 / n; }
float4 cloudsSmooth(SkyInfo s, float3 d) {
    float4 a = float4(0, 0, 0, 1), b = a; if (d.y < .004) return a; float h = s.cloud.y; float3 q = float3(d.x * h / d.y, h, d.z * h / d.y); float w, l; T2[s.domeB.w > 0 ? s.tab2.y : s.tab2.x].GetDimensions(w, l);
    if (s.domeA.w > 0) { a = smooth4(s.tab2.x, stirred(s, domeUv(normalize(q - float3(s.domeA.x, 0, s.domeA.y))), w), w); a.rgb *= light.x / s.domeA.z; }
    if (s.domeB.w > 0) { b = smooth4(s.tab2.y, stirred(s, domeUv(normalize(q - float3(s.domeB.x, 0, s.domeB.y))), w), w); b.rgb *= light.x / s.domeB.z; }
    return lerp(a, b, s.drift.w); }
[RootSignature(ROOT)] float4 main(Full i) : SV_Target {
    float z = T2[depthTex].Load(int3(i.pos.xy, 0)).x; float4 h = hazeAt(i.uv, z); if (z > 0) return float4(h.rgb, 1 - h.a);
    SkyInfo s = skyInfo(); float3 d = normalize(worldAt(i.uv, lens.x / 1000) - eye.xyz); float3 L = T2[tabC.x].SampleLevel(sWrapSoft, skyUv(d), 0).rgb;
    float4 k = cloudsSmooth(s, d); float veil = k.a * k.a;   /* the sun's own disc does not come through a closed cloud: what is left of 1 % of it was a white dot in a sky of rain */
    float c = dot(d, s.sunDir.xyz); if (c > .9999) { float a = acos(min(c, 1)) / .00465, e = saturate((1 - a) * 12); if (e > 0 && sun.y > 0) { float mu = sqrt(max(1 - a * a, 0)); L += veil * e * min(sunColor.rgb * light.x / (PI * sq(.00465)), 600) * (1 - .6 * (1 - mu)) * (dot(sun.xyz, s.sunDir.xyz) > .999 ? 1 : 0); } }
    c = dot(d, s.moonDir.xyz); if (c > .9999) { float3 m = s.moonDir.xyz, x = normalize(cross(float3(0, 1, 0), m)), y = cross(m, x); float2 q = float2(dot(d, x), dot(d, y)) / .0047; float r2 = dot(q, q); if (r2 < 1) { float3 n = x * q.x + y * q.y - m * sqrt(1 - r2); float l = saturate(dot(n, s.sunDir.xyz) * 1.6), sea = smoothstep(.35, .65, vnoise(q * 2.3 + 9)) * .45 + .1 * vnoise(q * 9); L += veil * min(float3(1, .97, .9) * 4200 * l * (1 - sea) * light.x, 40) * saturate((1 - sqrt(r2)) * 6) * smoothstep(-.01, .03, d.y); } }
    L = L * k.a + k.rgb; return float4(L * h.a + h.rgb, 1);
}
