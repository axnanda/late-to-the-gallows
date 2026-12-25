// The sky where nothing stands in front of it, and the haze over everything. Drawn with "colour + a share of what was there": one full triangle, blending, one depth read.
#include "ambient.hlsli"
#include "full.hlsli"
cbuffer K : register(b0) { uint depthTex; uint sharp; };
// One point of the clouds' picture covers three or four of the screen's: read with a smooth curve (four reads for sixteen points).
float4 smooth4(uint t, float2 uv, float n) {
    float2 p = uv * n - .5, f = frac(p), i = p - f, f2 = f * f, f3 = f2 * f, w0 = (1 - f) * (1 - f) * (1 - f) / 6, w1 = (4 - 6 * f2 + 3 * f3) / 6, w3 = f3 / 6, w2 = 1 - w0 - w1 - w3, a = w0 + w1, b = w2 + w3, u = (i - .5 + w1 / a) / n, v = (i + 1.5 + w3 / b) / n;
    return (T2[t].SampleLevel(sClamp, float2(u.x, u.y), 0) * a.x + T2[t].SampleLevel(sClamp, float2(v.x, u.y), 0) * b.x) * a.y + (T2[t].SampleLevel(sClamp, float2(u.x, v.y), 0) * a.x + T2[t].SampleLevel(sClamp, float2(v.x, v.y), 0) * b.x) * b.y; }
// What is finer than the clouds' picture (at 4K one of its points covers five of the screen's) is made here: the place is stirred and the edge eaten by small round lumps, as far as two thirds of such a point. The lumps are laid over the
// DIRECTION one looks in, not over the flat base of the clouds: laid out flat they were drawn out into streaks on every side and head of a cloud. They go with the drift, two patterns taking turns.
float2 lumps(SkyInfo s, float3 q) {
    float3 a = normalize(q - float3(s.rag.x, 0, s.rag.y)), b = normalize(q - float3(s.rag.z, 0, s.rag.w)); float k = s.high.z;
    float2 n = lerp(T3[s.tab2.z].SampleLevel(sWrapSoft, a * 21, 0).yx, T3[s.tab2.z].SampleLevel(sWrapSoft, b * 21 + .37, 0).yx, k) - .5; return n / sqrt(k * k + (1 - k) * (1 - k)); }
// the smooth curve is a little too soft: its edge is drawn together again, so it is crisp and still without squares or steps
float4 crisp(uint t, float3 q, float2 n, float w) {
    float4 k = smooth4(t, domeUv(normalize(q)) + n * (.9 / w), w /* the curve only fits the picture's own points: read as if it had fewer of them by night, the clouds were hatched with upright and level streaks */); float e = 4 * k.a * (1 - k.a), a = saturate((k.a - .5) * lerp(1.12, 1, light.w) + .5 + n.x * e * .55 * (1 - .6 * light.w)); return float4(k.rgb * ((1 - a) / max(1 - k.a, .04)), a); }
float4 cloudsSmooth(SkyInfo s, float3 d) {
    float4 a = float4(0, 0, 0, 1), b = a; if (d.y < .004) return a; float h = s.cloud.y; float3 q = float3(d.x * h / d.y, h, d.z * h / d.y); float w, l; T2[s.domeB.w > 0 ? s.tab2.y : s.tab2.x].GetDimensions(w, l);
    if (fineness() < 2) return cloudsIn(s, d);           // the chip is short of time: 2 reads in place of 10
    float2 n = lumps(s, q);
    if (s.domeA.w > 0) { a = crisp(s.tab2.x, q - float3(s.domeA.x, 0, s.domeA.y), n, w); a.rgb *= light.x / s.domeA.z; }
    if (s.domeB.w > 0) { b = crisp(s.tab2.y, q - float3(s.domeB.x, 0, s.domeB.y), n, w); b.rgb *= light.x / s.domeB.z; }
    return lerp(a, b, s.drift.w); }
[RootSignature(ROOT)] float4 main(Full i) : SV_Target {
    float z = T2[depthTex].Load(int3(i.pos.xy, 0)).x; float4 h = hazeAt(i.uv, z);
    // The numbers of the tables are read BEFORE the way parts. Windows' software chip works on several points at once and takes the number of the first one, also when that one has left already: read after the return it was no number at all, and the chip was lost in every picture that shows both sky and things. The first test keeps the compiler from moving the reading down again.
    SkyInfo s = skyInfo(); if (s.tab2.x + s.tab2.y + s.tab2.z + tabC.x == 0) return 0;
    if (z > 0) return float4(h.rgb, 1 - h.a);
    float3 d = normalize(worldAt(i.uv, lens.x / 1000) - eye.xyz); float3 L = T2[tabC.x].SampleLevel(sWrapSoft, skyUv(d), 0).rgb;
    float4 k = cloudsSmooth(s, d); float veil = k.a * k.a;   /* the sun's own disc does not come through a closed cloud: what is left of 1 % of it was a white dot in a sky of rain */
    float c = dot(d, s.sunDir.xyz); if (c > .9999) { float a = acos(min(c, 1)) / .00465, e = saturate((1 - a) * 12); if (e > 0 && sun.y > 0) { float mu = sqrt(max(1 - a * a, 0)); L += veil * e * min(sunColor.rgb * light.x / (PI * sq(.00465)), 600) * (1 - .6 * (1 - mu)) * (dot(sun.xyz, s.sunDir.xyz) > .999 ? 1 : 0); } }
    c = dot(d, s.moonDir.xyz); if (c > .9999) { float3 m = s.moonDir.xyz, x = normalize(cross(float3(0, 1, 0), m)), y = cross(m, x); float2 q = float2(dot(d, x), dot(d, y)) / .0047; float r2 = dot(q, q); if (r2 < 1) { float3 n = x * q.x + y * q.y - m * sqrt(1 - r2); float l = saturate(dot(n, s.sunDir.xyz) * 1.6), sea = smoothstep(.35, .65, vnoise(q * 2.3 + 9)) * .45 + .1 * vnoise(q * 9); L += veil * min(float3(1, .97, .9) * 4200 * l * (1 - sea) * light.x, 40) * saturate((1 - sqrt(r2)) * 6) * smoothstep(-.01, .03, d.y); } }
    L = (L * k.a + k.rgb) * (dot(s.sh[0].rgb, 1) > 0 ? 1 : 0);   /* in the halls under the farm no crack between two rocks lets a sky through */ return float4(L * h.a + h.rgb, 1);
}
