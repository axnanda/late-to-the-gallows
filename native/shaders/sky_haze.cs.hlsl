// Haze between the trees, step 1: how much light every cell of air sends to the eye and how much it swallows. 160 x 90 x 64 cells along the view, each thickness 9 % more than the one before.
// Averaged over about 12 pictures with a moving sample (Wronski 2014, Hillaire 2015). Cost: 0.92 million cells x (1 shadow + 4 small reads).
#include "ambient.hlsli"
#include "lamps.hlsli"
cbuffer K : register(b0) { uint to; uint old; uint fresh; };
float sunAt(float3 p) { if (tabB.x == 0) return 1; for (uint i = 0; i < 4; i++) { float3 q = mul(sunMat[i], float4(p, 1)).xyz; if (all(abs(q.xy - .5) < .48) && q.z > 0) return TA[tabB.x].SampleCmpLevelZero(sShadow, float3(q.xy, i), q.z + .0004); } return 1; }
[RootSignature(ROOT)][numthreads(4, 4, 4)] void main(uint3 id : SV_DispatchThreadID) {
    SkyInfo s = skyInfo(); uint i = count.x; bool now_ = fresh == 1 || (fresh == 2 && light.w > .02);   // 2: something flashed in this picture or the last one. Its light is thousands of times that of the night, and remembered air kept it as a glowing ball for half a second
    float3 j = now_ ? .5 : frac(float3(.7548776662, .5698402909, .8191725134) * (i & 255) + h01(id.x * 73 + id.y * 1217 + id.z * 7907)); float3 N = s.hazeN.xyz, uvw = (id + j) / N, mid = (id + .5) / N;
    float z = s.haze.z * exp(uvw.z * s.haze.w); float3 p = worldAt(uvw.xy, lens.x / z), v = normalize(p - eye.xyz);
    float d = airDensity(s, p); d *= .55 + .9 * vnoise(p.xz * .09 - wind.xy * .02 * eye.w + p.y * .13);   // it is never even
    Open o = openAt(s, p); float shut = saturate(1 - o.v * 1.6); d += (.008 * smoothstep(.72, .96, shut) * exp(-z / 40) + .0011 * shut * shut * exp(-z / 80)) * (1 - .8 * saturate(fog.x * 900));   // dust of hay in rooms (8 per km), a breath under crowns (1 per km): what makes the sun a beam between boards and trunks. None in the open, less when rain has washed the air
    float shade = sunAt(p) * cloudShadow(p); float3 L = sunColor.rgb * light.x * shade * lerp(hg(dot(v, sun.xyz), fog.w), 1 / (4 * PI), .35) + (skyUp.rgb * .5 * o.v + o.bounce) * light.x;
    if (tabA.z && light.w > .02) for (uint k = 0; k < min(count.z, 64); k++) { Lamp l = lampAt(k); float3 to2 = l.p - p; if (l.fog <= 0 || dot(to2, to2) > l.range * l.range) continue; float3 D, e = lampLight(l, p, D); if (l.id == 0) e *= .3; /* a flash: in one picture, not spread over twelve */ L += e * (l.fog * light.x * (.65 * hg(dot(v, D), .6) + .35 / (4 * PI))); }   // beams and halos after dark
    float4 now = float4(L * d, d);
    if (!now_) { float3 m = worldAt(mid.xy, lens.x / (s.haze.z * exp(mid.z * s.haze.w))); float4 c = mul(prevViewProj, float4(m, 1)); float3 h = float3(toUv(c), log(max(c.w, s.haze.z) / s.haze.z) / s.haze.w); if (c.w > 0 && all(h > 0) && all(h < 1)) { float4 b = T3[old].SampleLevel(sClamp, h, 0); b.rgb *= light.x / max(light.y, 1e-9); now = lerp(b, now, .08); } }
    W3[to][id] = all(now >= 0) ? min(now, 60000) : float4(0, 0, 0, d >= 0 ? d : 0);   // what is no number must not stay in the air: it would be handed on from picture to picture
}
