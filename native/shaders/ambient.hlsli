// Light that does not come straight from sun or lamps. For everybody who shades something. All results are PRE-EXPOSED (lux * light.x, nits * light.x).
//   ambient(p, n)      light from sky and one bounce that arrives at a place on a surface with normal n (lux). A matte surface sends back  albedo / PI * ambient * occlusion
//   ambientDir(p, n, dir, open)   the same, and the direction most of it comes from
//   ambientAir(p)      the same from all sides, for dust, smoke, leaves: mean brightness (nits)
//   skyRadiance(dir)   brightness of sky and clouds in a direction (nits), without the sun's disc: for mirrors
//   skyThrough(p, dir) 0..1 how much of the sky is seen from p in that direction, for mirrors under trees and roofs
//   mirrorFar(p, d, noise)   nits (exposed) that arrive from direction d: trees, walls and hills out of the box model of the world, sky behind them. For mirrors where the picture itself knows nothing (shaders/mirror.hlsli)
//   cloudShadow(p)     share of sun or moon that the clouds let through
//   hazeAt(uv, depth)  rgb to add, a = share of the light behind that arrives:  color = color * h.a + h.rgb
//   gustAt(p)          strength of the gust there (1 = mean wind); the same as sky::gust on the processor
#ifndef AMBIENT_HLSLI
#define AMBIENT_HLSLI
#include "frame.hlsli"
#include "sky_info.h"
SkyInfo skyInfo() { return BB[tabF.w].Load<SkyInfo>(0); }
float2 skyUv(float3 d) { float el = asin(clamp(d.y, -1, 1)); return float2(atan2(d.x, -d.z) / (2 * PI) + .5, clamp(.5 + .5 * sign(el) * sqrt(abs(el) / (PI / 2)), .5 / 128, 1 - .5 / 128)); }
float3 shLight(SkyInfo s, float3 n) { return max(s.sh[0].rgb * .886227 + (s.sh[1].rgb * n.y + s.sh[2].rgb * n.z + s.sh[3].rgb * n.x) * 1.023328 + (s.sh[4].rgb * (n.x * n.y) + s.sh[5].rgb * (n.y * n.z) + s.sh[7].rgb * (n.x * n.z)) * .858086 + s.sh[6].rgb * (.743125 * n.z * n.z - .247708) + s.sh[8].rgb * (.429043 * (n.x * n.x - n.y * n.y)), 0); }
float2 domeUv(float3 d) { float2 q = d.xz / (abs(d.x) + abs(d.z) + max(d.y, 0)); return float2(q.x + q.y, q.x - q.y) * .5 + .5; }
float3 domeDir(float2 uv) { uv = uv * 2 - 1; float2 q = float2(uv.x + uv.y, uv.x - uv.y) * .5; return normalize(float3(q.x, 1 - abs(q.x) - abs(q.y), q.y)); }
float cloudMap(SkyInfo s, float2 xz, float lod) { return T2[s.tab.z].SampleLevel(sWrapSoft, (xz - s.drift.xy) / s.cloud.w, lod).x; }
float cloudThick(SkyInfo s, float m) { return saturate((m - (1 - s.cloud.x) * .92 + .35 * saturate((s.cloud.x - .85) * 6.7)) * 3.2); }
float cloudShadow(float3 p) { SkyInfo s = skyInfo(); float2 q = p.xz + sun.xz * ((s.cloud.y + 150 - p.y) / max(sun.y, .05)); return lerp(exp(-3.6 * cloudThick(s, cloudMap(s, q, 1))), 0, smoothstep(.8, 1, s.cloud.x) * .9); }
// clouds over a direction: rgb light (exposed), a = share of the sky behind that is seen
float4 cloudsIn(SkyInfo s, float3 d) {
    float4 a = float4(0, 0, 0, 1), b = a; if (d.y < .004) return a; float h = s.cloud.y;
    if (s.domeA.w > 0) { float3 q = float3(d.x * h / d.y - s.domeA.x, h, d.z * h / d.y - s.domeA.y); a = T2[s.tab2.x].SampleLevel(sClamp, domeUv(normalize(q)), 0); a.rgb *= light.x / s.domeA.z; }
    if (s.domeB.w > 0) { float3 q = float3(d.x * h / d.y - s.domeB.x, h, d.z * h / d.y - s.domeB.y); b = T2[s.tab2.y].SampleLevel(sClamp, domeUv(normalize(q)), 0); b.rgb *= light.x / s.domeB.z; }
    return lerp(a, b, s.drift.w);
}
float3 skyRadiance(float3 d) { SkyInfo s = skyInfo(); float3 c = T2[tabC.x].SampleLevel(sWrapSoft, skyUv(d), 0).rgb; float4 k = cloudsIn(s, d); c = c * k.a + k.rgb; return d.y < 0 ? lerp(c, skyDown.rgb * light.x, saturate(-d.y * 12)) : c; }
float2 lowLand(SkyInfo s, float2 xz) { return T2[s.tab.w].SampleLevel(sClamp, (xz + 1024) / 2048, 0).xy; }   // height of the ground, how much mist gathers
// ---- the light grid (shaders/sky_grid.cs.hlsl): m = where the seen sky lies, v = how much of it, bounce = nits, pass = share of the sun that comes through
struct Open { float3 m; float v; float3 bounce; float pass; };
Open openAt(SkyInfo s, float3 p) {
    Open o; o.m = float3(0, .5, 0); o.v = 1; o.bounce = skyDown.rgb * .5; o.pass = 1; float near = 0;
    if (s.gridOn.x > 0) { float3 q = (p - s.nearAt.xyz) / float3(64, 16, 64), e = min(q, 1 - q) * float3(64, 16, 64); near = saturate(min(e.x, min(e.y * 2, e.z)) / 4) * s.gridOn.x; if (near > 0) { float4 a = T3[s.tab3.x].SampleLevel(sClamp, q, 0), b = T3[s.tab3.y].SampleLevel(sClamp, q, 0); o.m = a.xyz; o.v = a.w; o.bounce = b.rgb; o.pass = b.w; if (near >= 1) return o; } }
    if (s.gridOn.y > 0) { float3 q = float3((p.x + 1024) / 2048, (p.y - lowLand(s, p.xz).x) / 64, (p.z + 1024) / 2048); float far = 1 - saturate(max(q.y * 4 - 3, max(abs(q.x - .5), abs(q.z - .5)) * 32 - 15)); if (far > 0) { float4 a = T3[s.tab3.z].SampleLevel(sClamp, q, 0), b = T3[s.tab3.w].SampleLevel(sClamp, q, 0); Open f; f.m = lerp(float3(0, .5, 0), a.xyz, far); f.v = lerp(1, a.w, far); f.bounce = lerp(skyDown.rgb * .5, b.rgb, far); f.pass = lerp(1, b.w, far); o.m = lerp(f.m, o.m, near); o.v = lerp(f.v, o.v, near); o.bounce = lerp(f.bounce, o.bounce, near); o.pass = lerp(f.pass, o.pass, near); } }
    return o;
}
float3 ambientDir(float3 p, float3 n, out float3 dir, out float open) {
    SkyInfo s = skyInfo(); float cell = lerp(1.6, .55, s.gridOn.x * (length(p - eye.xyz) < 26)); Open o = openAt(s, p + n * cell); dir = normalize(o.m + float3(0, .02, 0)); open = o.v;
    float part = saturate((.5 * o.v + dot(o.m, n)) / (.56 + .5 * n.y)); float3 side = normalize(lerp(n, dir, .35));   // the light comes from where the holes are
    return (shLight(s, side) * part + o.bounce * PI) * light.x;
}
float3 ambient(float3 p, float3 n) { float3 d; float o; return ambientDir(p, n, d, o); }
float3 ambientAir(float3 p) { SkyInfo s = skyInfo(); Open o = openAt(s, p); return (skyUp.rgb * .5 * o.v + o.bounce) * light.x; }
float skyThrough(float3 p, float3 d) { Open o = openAt(skyInfo(), p); return saturate((.5 * o.v + dot(o.m, d) * 1.5) / max(.5 + .75 * d.y, .2)); }
// ---- a ray through the box model that the light grid is made from (src/sky/sky_grid.cpp): half a metre fine round the player, 8 x 4 x 8 m elsewhere, hills from the coarse ground. At most 12 + 9 steps of 1 to 2 reads, and 4 reads of light at 6 of them.
float4 lumpAt(SkyInfo s, float3 p) {                                     // rgb colour, a = swallowed per metre
    if (s.tab4.x) { float3 q = (p - float3(s.gridOn.zw, s.nearAt.w)) / float3(64, 16, 64); if (all(q > .004) && all(q < .996)) { float4 m = T3[s.tab4.x].SampleLevel(sClamp, q, 0); return float4(m.rgb * m.rgb, m.a >= .8 ? 8 : m.a * m.a * 2); } }
    float h = p.y - lowLand(s, p.xz).x; if (h < 0) return float4(.135, .108, .075, 8); if (!s.tab4.y || h > 64) return 0; float4 m = T3[s.tab4.y].SampleLevel(sClamp, float3((p.x + 1024) / 2048, h / 64, (p.z + 1024) / 2048), 0); return float4(m.rgb * m.rgb, m.a * m.a * 2);
}
float3 mirrorFar(float3 p, float3 d, float noise) {
    SkyInfo s = skyInfo(); float3 sky = skyRadiance(d); if (!s.tab4.y || s.gridOn.y <= 0) return lerp(skyDown.rgb * light.x * .5, sky, skyThrough(p, d));
    float T = 1, t = .35 + noise * .4, dt = .5; float3 L = 0, up = shLight(s, float3(0, 1, 0)); uint lit = 0; float3 on = 0;
    for (uint i = 0; i < 21 && T > .03; i++) { if (i == 12) dt = max(dt, 3); float3 q = p + d * (t + dt * noise); if (q.y > 600 || any(abs(q.xz) > 1020)) break; float4 a = lumpAt(s, q); if (a.a > .01) { if (lit < 6) { Open o = openAt(s, q); on = o.bounce + (sunColor.rgb * sunColor.w * saturate(sun.y + .25) * o.pass * .5 + up * o.v * .5) / PI; lit++; } float st = exp(-a.a * dt); L += T * (1 - st) * a.rgb * on; T *= st; } t += dt; dt *= i < 12 ? 1.13 : 1.42; }
    return L * light.x + sky * T;
}
// ---- haze
float hazeSlice(SkyInfo s, float z) { return saturate(log(max(z, s.haze.z) / s.haze.z) / s.haze.w); }
float airDensity(SkyInfo s, float3 p) { float2 l = lowLand(s, p.xz); float h = max(p.y - l.x, 0); return fog.x * exp(-h * fog.y) + s.haze.x * l.y * exp(-h / s.haze.y); }
float hg(float c, float g) { return (1 - g * g) / (4 * PI * pow(max(1 + g * g - 2 * g * c, 1e-4), 1.5)); }
float4 hazeAt(float2 uv, float depth) {
    SkyInfo s = skyInfo(); float3 p = worldAt(uv, max(depth, lens.x / 60000)), v = p - eye.xyz; float far = length(v), z = viewZ(max(depth, lens.x / 60000)); float3 d = v / far; float4 h = T3[tabC.y].SampleLevel(sClamp, float3(uv, hazeSlice(s, z)), 0);
    float past = far * saturate(1 - fog.z / z); if (past > 0) {      // behind the volume: haze that thins out with height, and the clean air itself
        // two layers: what lies in the valley (270 m = its floor; never thicker than down there, else the hills behind a slope vanish) and the common haze of a clear day, .06 per km (sight about 50 km)
        float wide = min(fog.x, .00006), low = fog.x - wide, y0 = eye.y + d.y * (far - past) - 270, k = d.y * fog.y, od = low * min(exp(-max(y0, 0) * fog.y) * (abs(k) < 1e-5 ? past : (1 - exp(-clamp(k * past, -30, 60))) / k), past); od = max(od, 0) + (depth > 0 ? wide * past : 0);
        float3 clean = float3(.0068, .0136, .0296) * .001 * min(past, 30000), T = exp(-od - (depth > 0 ? clean + .0000075 * past : 0));
        float3 q = normalize(float3(d.x, max(d.y, .02), d.z)), c = T2[tabC.x].SampleLevel(sWrapSoft, skyUv(q), 0).rgb; c = lerp(c, s.cloudLit.rgb * light.x, s.drift.z * .9);
        h.rgb += h.a * c * (1 - T); h.a *= dot(T, 1 / 3.0); }
    return h;
}
// ---- wind
float gustAt(float3 p) { float2 w = wind.xy / max(length(wind.xy), 1e-3); float a = dot(p.xz, w) - wind.z, b = p.z * w.x - p.x * w.y, n = vnoise(float2(a / 45 + 512, b / 90 + 512)) * .65 + vnoise(float2(a / 17 + 700, b / 31 + 700)) * .35; return .35 + 2.6 * n * n; }
#endif
