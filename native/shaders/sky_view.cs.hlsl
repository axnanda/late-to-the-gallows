// Brightness of the clear sky for every direction, 256 x 128: all the way round, rows crowded at the horizon. 24 steps, sun and moon together: about 5 million reads a picture.
#include "sky_air.hlsli"
cbuffer K : register(b0) { uint to; };
[RootSignature(ROOT)][numthreads(8, 8, 1)] void main(uint3 id : SV_DispatchThreadID) {
    SkyInfo s = skyInfo(); float2 uv = (id.xy + .5) / float2(256, 128); float az = (uv.x - .5) * 2 * PI, v = uv.y * 2 - 1, el = sign(v) * v * v * PI / 2; float3 d = float3(sin(az) * cos(el), sin(el), -cos(az) * cos(el));
    float r = EYE, g = toSphere(r, d.y, BOTTOM), len = g > 0 ? g : toTop(r, d.y), before = 0; bool ground = g > 0; float3 T = 1, L = 0; uint N = 24;
    bool day = s.sunDir.y > -.33, moon = s.moonDir.y > -.1 && s.sunDir.y < .02; float2 c = float2(dot(d, s.sunDir.xyz), dot(d, s.moonDir.xyz)); float pr0 = phaseRay(c.x), pm0 = phaseMie(c.x), pr1 = phaseRay(c.y), pm1 = phaseMie(c.y);
    for (uint i = 0; i < N; i++) {
        float k = (i + 1.0) / N, end = k * k * len, t = lerp(before, end, .4), dt = end - before; before = end; float3 p = float3(0, r, 0) + d * t; float q = length(p), h = max(q - BOTTOM, 0), ra = exp(-h / 8), mi = exp(-h / 1.2), oz = max(0, h < 25 ? h / 15 - 2 / 3.0 : 8 / 3.0 - h / 15);
        float3 e = RAY * ra + MIE_E * mi + OZONE * oz, sr = RAY * ra, S = 0; float sm = MIE_S * mi;
        if (day) { float mu = dot(p, s.sunDir.xyz) / q; S += s.sunOut.rgb * ((sr * pr0 + sm * pm0) * through(s.tab.x, q, mu) + (sr + sm) * manyAt(s.tab.y, q, mu)); }
        if (moon) { float mu = dot(p, s.moonDir.xyz) / q; S += s.moonOut.rgb * ((sr * pr1 + sm * pm1) * through(s.tab.x, q, mu) + (sr + sm) * manyAt(s.tab.y, q, mu)); }
        float3 st = exp(-e * dt); L += T * S * (1 - st) / e; T *= st; }
    L = trueColor(L) + float3(.00025, .0003, .00042); if (light.w > 0 && !ground) {   // towns behind the hills after dark: one larger to the south east, two small ones; warm, low, they fade within some twenty degrees
        float up = max(d.y, 0), low = exp(-up * 7.5) * .7 + exp(-up * 26) * .6; float3 q = float3(cos(az - 2.45), cos(az + 1.9), cos(az - .55)); float3 w = float3(pow(saturate(q.x * .5 + .5), 7), pow(saturate(q.y * .5 + .5), 22) * .5, pow(saturate(q.z * .5 + .5), 30) * .35);
        L += float3(.0052, .0036, .0021) * (dot(w, 1) * low * light.w * (1 + 2 * s.cloud.x)); }
    if (ground) L += T * skyDown.rgb;
    { float lid = saturate((s.cloud.x - .78) * 5); L = lerp(L, s.cloudLit.rgb * (ground ? .35 : .9 + .25 * d.y), lid * .94); }   // under a closed lid of rain nobody sees the clear sky, not over the horizon either: there stood an orange strip at four in the afternoon
    W2[to][id.xy] = float4(min(L * light.x, 60000), 1);
}
