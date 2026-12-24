// The sky where nothing stands in front of it, and the haze over everything. Drawn with "colour + a share of what was there": one full triangle, blending, one depth read.
#include "ambient.hlsli"
#include "full.hlsli"
cbuffer K : register(b0) { uint depthTex; uint sharp; };
// One point of the clouds' picture covers three or four of the screen's: read with a smooth curve (four reads for sixteen points) and stirred a little by the noise the clouds are made of, so that no squares show at their edges.
float4 smooth4(uint t, float2 uv, float n) {
    float2 p = uv * n - .5, f = frac(p), i = p - f, f2 = f * f, f3 = f2 * f, w0 = (1 - f) * (1 - f) * (1 - f) / 6, w1 = (4 - 6 * f2 + 3 * f3) / 6, w3 = f3 / 6, w2 = 1 - w0 - w1 - w3, a = w0 + w1, b = w2 + w3, u = (i - .5 + w1 / a) / n, v = (i + 1.5 + w3 / b) / n;
    return (T2[t].SampleLevel(sClamp, float2(u.x, u.y), 0) * a.x + T2[t].SampleLevel(sClamp, float2(v.x, u.y), 0) * b.x) * a.y + (T2[t].SampleLevel(sClamp, float2(u.x, v.y), 0) * a.x + T2[t].SampleLevel(sClamp, float2(v.x, v.y), 0) * b.x) * b.y; }
float2 stirred(SkyInfo s, float2 uv, float n) { float2 o = 0; [unroll] for (uint k = 0; k < 2; k++) o += (T3[s.tab2.z].SampleLevel(sWrapSoft, float3(uv * n / 64 * (k ? 1.9 : .6), .3 + .4 * k), 0).xy - .5) * (k ? .8 : 1.6); return uv + o * 1.6 / n; }
// between the smooth curve and the plain picture lies a sharp one: crisp edges, and still no squares
float4 crisp(uint t, float2 uv, float n) { float4 a = smooth4(t, uv, n), b = T2[t].SampleLevel(sClamp, uv, 0); b += (b - a) * .45; return float4(max(b.rgb, a.rgb * .5), saturate(b.a)); }
// the finest rags of an edge (30 to 3 m) are finer than the clouds' picture: they are eaten out of it here, where it is neither cloud nor sky, and drift with the cloud
float4 ragged(SkyInfo s, float3 d, float4 k) {
    float t = s.cloud.y / max(d.y, .02), e = 4 * k.a * (1 - k.a), w = e * .48 * saturate(1.35 - t / 14000) * (1 - .6 * light.w); if (w < .01) return k; float2 p = d.xz * t + eye.xz - s.drift.xy;
    float n = T3[s.tab2.z].SampleLevel(sWrapSoft, float3(p.x, t * .12, p.y) / 520, 0).y * .6 + T3[s.tab2.z].SampleLevel(sWrapSoft, float3(p.y, t * .2, p.x) / 170, 0).y * .4, a = saturate(k.a + (n - .47) * w * 1.6); return float4(k.rgb * ((1 - a) / max(1 - k.a, .02)), a); }
float4 cloudsSmooth(SkyInfo s, float3 d) {
    float4 a = float4(0, 0, 0, 1), b = a; if (d.y < .004) return a; float h = s.cloud.y; float3 q = float3(d.x * h / d.y, h, d.z * h / d.y); float w, l; T2[s.domeB.w > 0 ? s.tab2.y : s.tab2.x].GetDimensions(w, l);
    if (fineness() < 2) return cloudsIn(s, d);           // the chip is short of time: 2 reads in place of 16 to 20
    if (s.domeA.w > 0) { a = crisp(s.tab2.x, stirred(s, domeUv(normalize(q - float3(s.domeA.x, 0, s.domeA.y))), w), w); a.rgb *= light.x / s.domeA.z; }
    if (s.domeB.w > 0) { b = crisp(s.tab2.y, stirred(s, domeUv(normalize(q - float3(s.domeB.x, 0, s.domeB.y))), w), w); b.rgb *= light.x / s.domeB.z; }
    return ragged(s, d, lerp(a, b, s.drift.w)); }
[RootSignature(ROOT)] float4 main(Full i) : SV_Target {
#if TRYOUT == 1
    return float4(.1, .1, .1, 1);
#elif TRYOUT == 2
    return T2[depthTex].Load(int3(i.pos.xy, 0)).x > 0 ? 0 : float4(.1, .1, .1, 1);
#elif TRYOUT == 3
    { float zz = T2[depthTex].Load(int3(i.pos.xy, 0)).x; float4 hh = hazeAt(i.uv, zz); return float4(hh.rgb, 1 - hh.a); }
#elif TRYOUT == 4
    { float zz = T2[depthTex].Load(int3(i.pos.xy, 0)).x; if (zz > 0) return 0; }
#endif
    float z = T2[depthTex].Load(int3(i.pos.xy, 0)).x; float4 h = hazeAt(i.uv, z);
#if TRYOUT == 5
    SkyInfo s = skyInfo(); if (s.tab2.x + s.tab2.y + s.tab2.z + tabC.x == 0) return 0; if (z > 0) return float4(h.rgb, 1 - h.a);
#elif TRYOUT == 6
    SkyInfo s = skyInfo();
#else
    if (z > 0) return float4(h.rgb, 1 - h.a); SkyInfo s = skyInfo();
#endif
    float3 d = normalize(worldAt(i.uv, lens.x / 1000) - eye.xyz); float3 L = T2[tabC.x].SampleLevel(sWrapSoft, skyUv(d), 0).rgb;
    float4 k = cloudsSmooth(s, d); float veil = k.a * k.a;   /* the sun's own disc does not come through a closed cloud: what is left of 1 % of it was a white dot in a sky of rain */
    float c = dot(d, s.sunDir.xyz); if (c > .9999) { float a = acos(min(c, 1)) / .00465, e = saturate((1 - a) * 12); if (e > 0 && sun.y > 0) { float mu = sqrt(max(1 - a * a, 0)); L += veil * e * min(sunColor.rgb * light.x / (PI * sq(.00465)), 600) * (1 - .6 * (1 - mu)) * (dot(sun.xyz, s.sunDir.xyz) > .999 ? 1 : 0); } }
    c = dot(d, s.moonDir.xyz); if (c > .9999) { float3 m = s.moonDir.xyz, x = normalize(cross(float3(0, 1, 0), m)), y = cross(m, x); float2 q = float2(dot(d, x), dot(d, y)) / .0047; float r2 = dot(q, q); if (r2 < 1) { float3 n = x * q.x + y * q.y - m * sqrt(1 - r2); float l = saturate(dot(n, s.sunDir.xyz) * 1.6), sea = smoothstep(.35, .65, vnoise(q * 2.3 + 9)) * .45 + .1 * vnoise(q * 9); L += veil * min(float3(1, .97, .9) * 4200 * l * (1 - sea) * light.x, 40) * saturate((1 - sqrt(r2)) * 6) * smoothstep(-.01, .03, d.y); } }
    L = L * k.a + k.rgb;
#if TRYOUT == 6
    return z > 0 ? float4(h.rgb, 1 - h.a) : float4(L * h.a + h.rgb, 1);
#endif
    return float4(L * h.a + h.rgb, 1);
}
