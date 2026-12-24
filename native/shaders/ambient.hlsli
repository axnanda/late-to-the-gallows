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
#include "lamps.hlsli"
SkyInfo skyInfo() { return BB[tabF.w].Load<SkyInfo>(0); }
float2 skyUv(float3 d) { float el = asin(clamp(d.y, -1, 1)); return float2(atan2(d.x, -d.z) / (2 * PI) + .5, clamp(.5 + .5 * sign(el) * sqrt(abs(el) / (PI / 2)), .5 / 128, 1 - .5 / 128)); }
float3 shLight(SkyInfo s, float3 n) { return max(s.sh[0].rgb * .886227 + (s.sh[1].rgb * n.y + s.sh[2].rgb * n.z + s.sh[3].rgb * n.x) * 1.023328 + (s.sh[4].rgb * (n.x * n.y) + s.sh[5].rgb * (n.y * n.z) + s.sh[7].rgb * (n.x * n.z)) * .858086 + s.sh[6].rgb * (.743125 * n.z * n.z - .247708) + s.sh[8].rgb * (.429043 * (n.x * n.x - n.y * n.y)), 0); }
float2 domeUv(float3 d) { float2 q = d.xz / (abs(d.x) + abs(d.z) + max(d.y, 0)); return float2(q.x + q.y, q.x - q.y) * .5 + .5; }
float3 domeDir(float2 uv) { uv = uv * 2 - 1; float2 q = float2(uv.x + uv.y, uv.x - uv.y) * .5; return normalize(float3(q.x, 1 - abs(q.x) - abs(q.y), q.y)); }
float cloudMap(SkyInfo s, float2 xz, float lod) { return T2[s.tab.z].SampleLevel(sWrapSoft, (xz - s.drift.xy) / s.cloud.w, lod).x; }
float cloudThick(SkyInfo s, float m) { return saturate((m - (1 - s.cloud.x) * .92 + .35 * saturate((s.cloud.x - .85) * 6.7)) * 3.2); }
float cloudShadow(float3 p) { SkyInfo s = skyInfo(); float2 q = p.xz + sun.xz * ((s.cloud.y + 150 - p.y) / max(sun.y, .05)); return lerp(1, .55, s.high.y) * lerp(exp(-3.6 * cloudThick(s, cloudMap(s, q, 1))), 0, smoothstep(.8, 1, s.cloud.x) * .9); }
// clouds over a direction: rgb light (exposed), a = share of the sky behind that is seen
float4 cloudsIn(SkyInfo s, float3 d) {
    float4 a = float4(0, 0, 0, 1), b = a; if (d.y < .004) return a; float h = s.cloud.y;
    if (s.domeA.w > 0) { float3 q = float3(d.x * h / d.y - s.domeA.x, h, d.z * h / d.y - s.domeA.y); a = T2[s.tab2.x].SampleLevel(sClamp, domeUv(normalize(q)), 0); a.rgb *= light.x / s.domeA.z; }
    if (s.domeB.w > 0) { float3 q = float3(d.x * h / d.y - s.domeB.x, h, d.z * h / d.y - s.domeB.y); b = T2[s.tab2.y].SampleLevel(sClamp, domeUv(normalize(q)), 0); b.rgb *= light.x / s.domeB.z; }
    return lerp(a, b, s.drift.w);
}
float3 skyRadiance(float3 d) { SkyInfo s = skyInfo(); float3 c = T2[tabC.x].SampleLevel(sWrapSoft, skyUv(d), 0).rgb; float4 k = cloudsIn(s, d); c = c * k.a + k.rgb; if (skyUp.g <= 0) c = 0; /* the halls below: no sky in any mirror */ return d.y < 0 ? lerp(c, skyDown.rgb * light.x, saturate(-d.y * 12)) : c; }
float skyGives() { return lerp(1, 8.3, light.w); }   // the night sky is painted darker than the light it gives (NIGHT_SKY = .12 in sky_draw.cpp): for rays that gather light, not for mirrors
float2 lowLand(SkyInfo s, float2 xz) { return T2[s.tab.w].SampleLevel(sClamp, (xz + 1024) / 2048, 0).xy; }   // height of the ground, how much mist gathers
// ---- the light grid (shaders/sky_grid.cs.hlsl): m = where the seen sky lies, v = how much of it, bounce = nits, pass = share of the sun that comes through
struct Open { float3 m; float v; float3 bounce; float pass; float3 from /* where the bounce comes from: 0 = from all sides alike */; };
float bounceTo(Open o, float3 n) { return clamp(1 + 2 * dot(o.from, n), .10, 3); }   // share of the bounce that reaches a side n: the lit floor lights the ceiling and the undersides, the bright door the near side of a post, not everything alike
Open openAt(SkyInfo s, float3 p) {
    Open o; o.m = float3(0, .5, 0); o.v = 1; o.bounce = skyDown.rgb * .5; o.pass = 1; o.from = 0; float near = 0;
    if (s.gridOn.x > 0) { float3 q = (p - s.nearAt.xyz) / float3(64, 16, 64), e = min(q, 1 - q) * float3(64, 16, 64); near = saturate(min(e.x, min(e.y * 2, e.z)) / 4) * s.gridOn.x; if (near > 0) { float4 a = T3[s.tab3.x].SampleLevel(sClamp, q, 0), b = T3[s.tab3.y].SampleLevel(sClamp, q, 0); o.m = a.xyz; o.v = a.w; o.bounce = b.rgb * s.nearScale.rgb; o.pass = b.w; if (s.tab5.z) o.from = T3[s.tab5.z].SampleLevel(sClamp, q, 0).xyz * near; if (near >= 1) return o; } }
    if (s.gridOn.y > 0) { float3 q = float3((p.x + 1024) / 2048, (p.y - lowLand(s, p.xz).x) / 64, (p.z + 1024) / 2048); float far = 1 - saturate(max(q.y * 4 - 3, max(abs(q.x - .5), abs(q.z - .5)) * 32 - 15)); if (far > 0) { float4 a = T3[s.tab3.z].SampleLevel(sClamp, q, 0), b = T3[s.tab3.w].SampleLevel(sClamp, q, 0); Open f; f.from = 0; f.m = lerp(float3(0, .5, 0), a.xyz, far); f.v = lerp(1, a.w, far); f.bounce = lerp(skyDown.rgb * .5, b.rgb * (q.z < .5 ? q.z < .25 ? s.farScale[0].rgb : s.farScale[1].rgb : q.z < .75 ? s.farScale[2].rgb : s.farScale[3].rgb), far); f.pass = lerp(1, b.w, far); o.m = lerp(f.m, o.m, near); o.v = lerp(f.v, o.v, near); o.bounce = lerp(f.bounce, o.bounce, near); o.pass = lerp(f.pass, o.pass, near); } }
    if (tabH.w & 1) { float day = 1 - saturate((landOver(p) - 1.2) * .8) * (1 - near); o.m *= day; o.v *= day; o.bounce *= day; o.pass *= day; }   // halls under the ground: the grid of the whole land knows only what lies on top. No sky down there; the near box knows the rooms
    return o;
}
float3 ambientDir(float3 p, float3 n, out float3 dir, out float open) {
    SkyInfo s = skyInfo(); float cell = lerp(1.6, .55, s.gridOn.x * (length(p - eye.xyz) < 26)); Open o = openAt(s, p + n * cell); dir = normalize(o.m + float3(0, .02, 0)); open = o.v;
    float part = saturate((.5 * o.v + dot(o.m, n)) / (.56 + .5 * n.y)); float3 side = normalize(lerp(n, dir, .35));   // the light comes from where the holes are
    return (shLight(s, side) * part + o.bounce * (PI * bounceTo(o, n))) * light.x;
}
float3 ambient(float3 p, float3 n) { float3 d; float o; return ambientDir(p, n, d, o); }
float3 ambientAir(float3 p) { SkyInfo s = skyInfo(); Open o = openAt(s, p); return (skyUp.rgb * .5 * o.v + o.bounce) * light.x; }
float skyThrough(float3 p, float3 d) { Open o = openAt(skyInfo(), p); return saturate((.5 * o.v + dot(o.m, d) * 1.5) / max(.5 + .75 * d.y, .2)); }
// ---- the box model that the light grid is made from (src/sky/sky_grid.cpp): half a metre fine round the player, 8 x 4 x 8 m elsewhere, hills from the coarse ground
// ---- the same box model walked cell by cell, for single rays (rays_gi.cs), mirrors and the light grid. Three things make it better than a cloud of grey boxes:
//   the distance to the next thing that stands (sky_grid.cpp: tab hazeN.w) lets a ray jump over empty air, so 5 to 15 steps do for 60 m;
//   the PAINT (tabG.w; light_paint.cs): the true colour of every side of every cell that was ever seen, so the red barn gives red light;
//   the sun maps say whether the sun shines where the ray arrives. The bounce at that place comes out of the light grid, so light goes round many corners.
uint paintTag(int3 c) { int3 k = c >> int3(7, 5, 7); return uint(k.x & 7) | uint(k.z & 7) << 3 | uint(k.y & 3) << 6; }          // the buffer is a ring: this says whether the colour belongs to here or to a place 64 m away
uint paintPlace(int3 c, uint face) { uint3 i = uint3(c & int3(127, 31, 127)); return (((i.z * 32 + i.y) * 128 + i.x) * 6 + face) * 4; } // face: axis * 2, + 1 when the side looks towards minus
float3 paintOf(float3 world, uint face, float3 other) { if (!tabG.w) return other; int3 c = int3(floor(world * 2)); uint v = BB[tabG.w].Load(paintPlace(c, face)); return v && v >> 24 == paintTag(c) ? toLin(rgba8(v).rgb) : other; }
float sunMapAt(float3 p) { if (!tabB.x) return 1; for (uint i = 0; i < 4; i++) { float3 q = mul(sunMat[i], float4(p, 1)).xyz; if (all(abs(q.xy - .5) < .485) && q.z > 0) return TA[tabB.x].SampleCmpLevelZero(sShadow, float3(q.xy, i), q.z + .0003); } return 1; }   // one read: hard edges, fine where many rays are averaged
// Lamps on the things that send light on (light grid, traced light, mirrors): lux on a side n at p. The strongest dozen for this eye; no flashes, and what a hand moves (torches) only for rays, not for the grid, which is a quarter of a second old
static bool torchesToo = true;
float3 lampsOn(float3 p, float3 n) {
#ifdef NO_LAMPS_ON   // for big programs where a mirror is a small part (panes): what a ray meets there shows sky, sun and bounce only
    return 0;
#endif
    float3 e = 0; if (!tabA.z) return 0; bool leaf = dot(n, n) < .5; for (uint k = 0; k < min(count.z, 12); k++) { Lamp l = lampAt(k); if (l.id == 0 || (!torchesToo && (l.kind & 3))) continue; float3 L, a = lampLight(l, p, L); float nl = leaf ? .3 : dot(n, L); if (nl <= 0 || max(a.r, a.b) <= 0) continue; e += a * (nl * lampLit(l.shadow, p + n * .06)); } return e; }
// nits that leave a thing at p towards the ray; n = 0: leaves and twigs, they stand at all angles
float3 glowOf(SkyInfo s, float3 p, float3 n, float3 color) {
    Open o = openAt(s, p + n * .25); bool leaf = dot(n, n) < .5; float nl = leaf ? .3 : saturate(dot(n, sun.xyz)); float3 e = shLight(s, leaf ? float3(0, 1, 0) : n) * (leaf ? .5 * o.v : saturate((.5 * o.v + dot(o.m, n)) / (.56 + .5 * n.y)));
    if (nl > 0 && sun.y > -.06) e += sunColor.rgb * (sunColor.w * nl * sunMapAt(p + n * .06)); e += lampsOn(p, n); return color * (e / PI + o.bounce * (leaf ? 1 : bounceTo(o, n)));
}
float3 noNull(float3 d) { return select(abs(d) < 1e-5, select(d < 0, (float3)-1e-5f, (float3)1e-5f), d); }
// What a ray from p in direction d brings, nits exposed; far = metres to what it met (1e4: the sky). r: three numbers by chance; the ray starts a little beside p, so the edges of the cells melt in the mean. steps: at most this many cells
// upTo: no farther than this many metres (then far = -1); walls: false when somebody else looks for what is solid near by (rays_hw.cs), then only leaves and twigs, and the far world, stop the ray
float3 tracePart(float3 p, float3 d, float3 r, uint steps, float upTo, bool walls, out float far) {
    SkyInfo s = skyInfo(); float3 corner = float3(s.gridOn.zw, s.nearAt.w), inv = 1 / noNull(d), q = (p - corner) * 2 + (r - .5) * .7; float t = 0, left = -log(max(1 - frac(r.x * 7 + r.y), 1e-3)); bool free = false; float3 N = 0; far = 1e4; Texture3D<float4> gap = T3[s.hazeN.w], box = T3[s.tab4.x]; float most = max(abs(d.x), max(abs(d.y), abs(d.z)));
    if (s.hazeN.w && s.tab4.x) for (uint i = 0; i < steps; i++) {
        if (t * .5 > upTo) { far = -1; return 0; } float3 x = q + d * t; int3 c = int3(floor(x)); if (any(c < 0) || any(c >= int3(128, 32, 128))) break;
        float3 b = max((select(d > 0, float3(c + 1), float3(c)) - x) * inv, 0); uint ax = b.x < b.y ? (b.x < b.z ? 0 : 2) : (b.y < b.z ? 1 : 2); float go = b[ax], D = round(gap.Load(int4(c, 0)).x * 255);
        if (D < .5) { float4 m = box.Load(int4(c, 0)); if (m.a >= .9) { if (walls && (free || t > 3)) { float3 at = corner + x * .5; if (!any(N)) N[ax] = -sign(d[ax]); uint a = abs(N.x) > .5 ? 0 : abs(N.y) > .5 ? 1 : 2; far = t * .5; return glowOf(s, at, N, paintOf(corner + (c + .5) * .5, a * 2 + (N[a] < 0), m.rgb * m.rgb)) * light.x; } }
            else { free = true; if (t > 1.6) left -= m.a * m.a * go; /* not the trunk or twig the ray starts from */ if (left < 0) { far = t * .5; return glowOf(s, corner + x * .5, 0, m.rgb * m.rgb) * light.x; } } }
        else free = true;
        if (D > 1.5) go = max(go, (D - 1) / most); t += go + 2e-3; N = 0; N[ax] = -sign(d[ax]);
    }
    p = corner + q * .5; t *= .5; float dt = 2.5; if (!walls && t < 24) { if (upTo < 1e4) { far = -1; return 0; } }   // real shapes near by: the coarse boxes of 8 m only where the fine ones end
    if (s.tab4.y && s.gridOn.y > 0) for (uint k = 0; k < 9; k++) { if (t + dt * r.z > upTo) { far = -1; return 0; } float3 x = p + d * (t + dt * r.z); if (x.y > 600 || any(abs(x.xz) > 1020)) break; float h = x.y - lowLand(s, x.xz).x; if (h < 0 && (walls || t > 45)) { far = t; return glowOf(s, x + float3(0, .5 - h, 0), float3(0, 1, 0), float3(.135, .108, .075)) * light.x; }
        if (h < 64) { float4 m = T3[s.tab4.y].SampleLevel(sClamp, float3((x.x + 1024) / 2048, h / 64, (x.z + 1024) / 2048), 0); left -= m.a * m.a * 2 * dt; if (left < 0) { far = t; return glowOf(s, x, 0, m.rgb * m.rgb) * light.x; } } t += dt; dt *= 1.5; }
    if (upTo < 1e4) { far = -1; return 0; } return skyRadiance(d);
}
// Does light get from a to b? 1 = nothing solid between, as the box model knows it: for lamps that have no shadow map, so that they do not shine through walls. r: three numbers by chance, they melt the edges of the cells
float boxClear(float3 a, float3 b, float3 r, uint steps) {
    SkyInfo s = skyInfo(); if (!s.hazeN.w || !s.tab4.x) return 1; float3 corner = float3(s.gridOn.zw, s.nearAt.w), d = b - a; float all_ = length(d); if (all_ < 1.6) return 1; d /= all_; float most = max(abs(d.x), max(abs(d.y), abs(d.z))), t = 1.3, end = (all_ - .65) * 2; float3 q = (a - corner) * 2 + (r - .5) * .8, inv = 1 / noNull(d); Texture3D<float4> gap = T3[s.hazeN.w], box = T3[s.tab4.x];
    for (uint i = 0; i < steps && t < end; i++) { float3 x = q + d * t; int3 c = int3(floor(x)); if (any(c < 0) || any(c >= int3(128, 32, 128))) return 1; float D = round(gap.Load(int4(c, 0)).x * 255); if (D < .5 && box.Load(int4(c, 0)).a >= .9) return 0; float3 e = max((select(d > 0, float3(c + 1), float3(c)) - x) * inv, 0); t += max(min(e.x, min(e.y, e.z)), D > 1.5 ? (D - 1) / most : 0) + 2e-3; } return 1; }
float3 traceWorld(float3 p, float3 d, float3 r, uint steps, out float far) { return tracePart(p, d, r, steps, 1e6, true, far); }
float3 mirrorFar(float3 p, float3 d, float noise) { float3 sky = skyRadiance(d); SkyInfo s = skyInfo(); if (!s.tab4.y || s.gridOn.y <= 0) return lerp(skyDown.rgb * light.x * .5, sky, skyThrough(p, d)); float far; return traceWorld(p, d, frac(noise + float3(0, .381966, .618034)), tabG.z & 1 ? 16 : 32, far); }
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
