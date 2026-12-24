// The light on everything solid: sun or moon, sky and bounce, lamps by tile. Reads the g-buffer, writes the hdr picture (a = 0: "the last pictures can be trusted here", for post).
#include "light.hlsli"
#include "lamps.hlsli"
#include "mirror.hlsli"
#if __has_include("ambient.hlsli")
#include "ambient.hlsli"
#define HAVE_SKY 1
#endif
cbuffer K : register(b0) { uint color, normal, misc, depth, glow, ao, mask, dst; uint tiles, tilesAt, tilesX, binsAt; uint free0, free1, free2, showLight; float binScale; uint nearLit, mirrors /* half size: what rays saw in smooth surfaces (rays_hw.cs), else light_mirror.cs; 0 = none */, traced /* nearLit holds ALL light from around: rays (rays_gi.cs) */; float sharp /* rougher than this: only the mirror of half size from light_mirror.cs; smoother: the picture first. < 0: `mirrors` comes from rays */; };
// Lamps of this pixel: lamps that touch its tile of 32 x 32 AND its slice of depth (M. Drobot 2017: two small bit masks instead of a grid of lists)
uint2 lampsHere(uint2 px, float z) { uint2 t = px >> 5; uint2 a = BB[tiles].Load2(tilesAt + (t.y * tilesX + t.x) * 8); uint b = min(uint(max(log2(z * 4) * binScale, 0)), 63); return a & BB[tiles].Load2(binsAt + b * 8); }
// The world as a thermal sight sees it: 0 = as cold as the clear sky, 1 = skin. Ground and walls differ a little: what the sun warms, what looks at the cold sky. post makes grey or colours of it
float3 warmth(uint2 px, float d, float3 v) { if (d <= 0) return .02; Surf s = unpackG(T2[color][px], T2[normal][px], T2[misc][px]); float base = .2 + .05 * T2[mask][px].x * saturate(dot(s.n, sun.xyz)) * (1 - light.w) - .035 * saturate(s.n.y) * T2[ao][px].x + .05 * (lum(s.color) - .1) - .04 * s.wet - .05 * s.metal; float edge = .85 + .15 * abs(dot(s.n, v)); return lerp(base, .3 + .7 * s.heat, saturate(s.heat * 3)) * edge; }
// light_near is half as large: the four texels round this pixel, those at its own distance
float3 nearLight(uint2 px, float z, uint from) { if (z > 240) return 0; float2 h = px * .5 - .25; int2 b = int2(floor(h)); float2 f = h - b; float3 s = 0; float w = 1e-5; for (uint i = 0; i < 4; i++) { int2 o = int2(i & 1, i >> 1); float4 q = T2[from].Load(int3(clamp(b + o, 0, int2(size.xy + 1) / 2 - 1), 0)); float k = (o.x ? f.x : 1 - f.x) * (o.y ? f.y : 1 - f.y) + .02; k /= 1 + 60 * abs(q.a - z) / z; s += q.rgb * k; w += k; } return s / w; }
// Smooth and wet things only: first what the picture itself shows, then a ray through the box model of the world, then the sky. What is a little rough takes the picture from the quarter one.
float3 mirrorOf(float3 p, float3 n, float3 d, float rough, uint2 px, float3 sky) {
    float most = tabG.z & 1 ? .16f : traced ? .5f : .34f; if (rough > most) return sky; float z = viewZ(T2[depth][px].x), share = saturate((most - rough) * 10); if (z > 160) return sky; if (mirrors && sharp < 0 && z < 150) return lerp(sky, nearLight(px, z, mirrors), share);
    // Sharp mirrors: the picture itself pixel by pixel; what it does not hold comes from the half size one, which walks through the box model. That walk (with its lamps) stood in here a second time and made this program so large that a driver took minutes to build it
    float4 m = 0; if (!mirrors || rough < sharp || sharp < 0) { m = z < 160 ? screenMirror(p + n * (.01 + z * .0006), d, ign(px), z < 45 ? 14 : 7, 60) : 0; if (m.a >= 1) return lerp(sky, m.rgb, share); }
    if (!mirrors || sharp < 0) return lerp(sky, m.rgb, m.a * share);
    float2 h = px * .5 - .25; int2 b = int2(floor(h)); float2 f = h - b; float3 s = 0; float w = 0; for (uint i = 0; i < 4; i++) { int2 o = int2(i & 1, i >> 1); float4 q = T2[mirrors].Load(int3(clamp(b + o, 0, int2(size.xy + 1) / 2 - 1), 0)); float k = ((o.x ? f.x : 1 - f.x) * (o.y ? f.y : 1 - f.y) + .02) * (q.a > 0) / (1 + 60 * abs(q.a - z) / z); s += q.rgb * k; w += k; }
    float3 r = w > 1e-4 ? s / w : sky; return lerp(sky, lerp(r, m.rgb, m.a), share);
}
// Contact: what stands close to the surface towards a lamp, read from the depth picture. For the strongest lamp of a pixel only: 8 reads. Lamps have coarse maps or none, and a cup under a lamp floated without this
float touching(float3 p, float3 n, float3 L, float z, float noise) {
    if (z > 30 || (tabG.z & 1)) return 0; float reach = .10 + z * .012; float4 h0 = mul(viewProj, float4(p + n * (.003 + z * .001), 1)), h1 = mul(viewProj, float4(p + n * (.003 + z * .001) + L * reach, 1)); if (h0.w <= lens.x || h1.w <= lens.x) return 0;
    float3 a = float3(toUv(h0), h0.z / h0.w), b = float3(toUv(h1), h1.z / h1.w); float tol = z * (.0015 + 1.5 * lens.y * size.w / max(dot(n, normalize(eye.xyz - p)), .06));
    for (uint i = 0; i < 8; i++) { float3 s = lerp(a, b, (i + noise) / 8); if (any(s.xy < 0) || any(s.xy >= 1)) return 0; float zs = viewZ(T2[depth][uint2(s.xy * size.xy)].x), zr = viewZ(s.z); if (zs < zr - tol && zs > zr - tol - (.04 + reach * .5)) return (1 - i / 16.) * saturate((30 - z) / 8); }
    return 0; }
// The ground without the small slopes of its picture, from the depths round a pixel: four reads, of each pair the neighbour that lies on the same thing
float3 broad(int2 px, float3 p, float z) {
    float3 e[4]; float far_[4]; static const int2 O[4] = {int2(1, 0), int2(-1, 0), int2(0, 1), int2(0, -1)}; [unroll] for (uint i = 0; i < 4; i++) { int2 q = clamp(px + O[i], 0, int2(size.xy) - 1); float d = T2[depth][q].x; e[i] = worldAt((q + .5) * size.zw, max(d, 1e-6)) - p; far_[i] = any(q != px + O[i]) ? 1e9 : abs(viewZ(max(d, 1e-6)) - z); }
    float3 x = far_[0] < far_[1] ? e[0] : -e[1], y = far_[2] < far_[3] ? e[2] : -e[3], n = cross(y, x); float l = dot(n, n); if (!(l > 1e-20)) return 0; n *= rsqrt(l); return dot(n, eye.xyz - p) < 0 ? -n : n; }
#ifdef HAVE_SKY
float3 aroundFrom(SkyInfo s, Open o, float3 n) { float part = saturate((.5 * o.v + dot(o.m, n)) / (.56 + .5 * n.y)); return (shLight(s, normalize(lerp(n, normalize(o.m + float3(0, .02, 0)), .35))) * part + o.bounce * (PI * bounceTo(o, n))) * (light.x / PI); }   // as ambientDir (ambient.hlsli), nits
#endif
[RootSignature(ROOT)][numthreads(8, 8, 1)] void main(uint3 id : SV_DispatchThreadID) {
    if (any(id.xy >= uint2(size.xy))) return; float d = T2[depth][id.xy].x; float2 uv = (id.xy + .5) * size.zw; float3 w = worldAt(uv, max(d, 1e-6)); float3 v = normalize(eye.xyz - w), own = T2[glow][id.xy].rgb;
    if (showLight == 1) { W2[dst][id.xy] = float4(warmth(id.xy, d, v), 0); return; }
    if (d <= 0) {
#ifdef HAVE_SKY
        W2[dst][id.xy] = 0; return;                                                                      // sky::apply draws it
#else
        float3 r = -v; float s = saturate(dot(r, sun.xyz)); float3 k = lerp(skyUp.rgb * 1.5, skyUp.rgb * .8, saturate(r.y * 2)) + sunColor.rgb * (.012 * pow(s, 8) + .06 * pow(s, 200)); W2[dst][id.xy] = float4(k * light.x + own, 0); return;
#endif
    }
    Surf s = unpackG(T2[color][id.xy], T2[normal][id.xy], T2[misc][id.xy]); if (count.w == 7) { s.color = .18; s.metal = 0; s.wet = 0; }
    Lit l = ready(s, v); float cut = T2[mask][id.xy].x, corner = T2[ao][id.xy].x * s.occl; float3 mir = reflect(-v, s.n), c; if (nearLit) l.bounce = nearLight(id.xy, viewZ(d), nearLit) * s.occl;
#ifdef HAVE_SKY
    if (cut > 0) cut *= cloudShadow(w); c = lightFrom(l, sun.xyz, sunColor.rgb, cut) * light.x;
    // One look into the light grid serves the light from this side, the light from behind (leaves) and the share of sky in the mirror: 2 to 5 reads in place of up to 15. The sky itself is only read where it is seen as a picture (rough under .62)
    SkyInfo si = skyInfo(); float cell = lerp(1.6, .55, si.gridOn.x * (length(w - eye.xyz) < 26)); Open o = openAt(si, w + s.n * (cell + .1)); float3 around = aroundFrom(si, o, s.n), back = 0; if (s.kind == 1) back = aroundFrom(si, o, -s.n);
    if (traced && s.kind != 1 && trueDepth(d) == d) { float z = viewZ(d), all_ = 1 - smoothstep(150, 230, z); l.bounce *= all_ * lerp(1, corner, .45); around *= 1 - all_; } else if (traced) l.bounce = -1;   // rays know the corners larger than half a pixel; what is finer still comes from there. Leaves and the hands: the light grid
    { float roof = saturate(-s.n.y * 2 - .6) * saturate(1.6 - o.v * 2) * .8; around = lerp(around, lum(around).xxx, roof); if (l.bounce.x >= 0) l.bounce = lerp(l.bounce, lum(l.bounce).xxx, roof); }   // a ceiling is lit by the floor alone, and in the picture white lime came out ochre: an eye that has got used to the room takes the floor's colour off again
    float3 far = skyFrom(mir) * light.x; [branch] if (s.rough < .625) far = lerp(skyRadiance(mir), far, saturate(s.rough * 1.6)); far *= saturate((.5 * o.v + dot(o.m, mir) * 1.5) / max(.5 + .75 * mir.y, .2));
    c += lightAround(l, corner, around, back, mirrorOf(w, s.n, mir, l.rough, id.xy, far));
#else
    c = (lightFrom(l, sun.xyz, sunColor.rgb, cut) + lightAround(l, corner, skyFrom(s.n), skyFrom(-s.n), mirrorOf(w, s.n, mir, l.rough, id.xy, skyFrom(mir) * light.x) / light.x)) * light.x;
#endif
    if (count.z > 0) { float z = viewZ(d), noise = ign(id.xy), deep = tabH.w & 1 ? landOver(w) : -1; uint2 m = lampsHere(id.xy, z); float3 add = 0, top = 0, topL = 0, G = 0; bool lasts = false; if (s.kind == 0 && s.rough > .7 && z < 90 && any(m)) G = broad(id.xy, w, z); Lit full_ = l; for (uint k = 0; k < 2; k++) { uint bits = m[k]; while (bits) { uint i = firstbitlow(bits); bits &= bits - 1; Lamp p = lampAt(k * 32 + i); float3 L; if (deep > 1.2 && !(p.kind & 4) && p.shadow >= LAMP_SLOTS) continue;   /* the lamps of the yard do not shine through the earth */ float3 e = lampLight(p, w, L); if (dot(e, 1) * light.x < 1e-4) continue; float sh = lampShadow(p.shadow, w, s.n, L, noise, fineness() > 1 ? 6 : 4); if (p.shadow >= LAMP_SLOTS && z < 45 && lum(e) * light.x > .01 && (traced || fineness() > 2)) sh = boxClear(w + s.n * .12, p.p, frac(noise + float3(0, .381966, .618034)), 14); if (sh > 0) { l = full_; float ng = dot(G, L); if (ng > 0) l.n = normalize(lerp(l.n, G, .88 * (1 - saturate(ng * 1.7))));   /* a fire or a lamp near the ground strikes it so flat that every slope of a finger's height turned black, in stripes: light of a flame comes from all its height, and leaves and earth hand it on */ float3 q = lightFrom(l, L, e, sh); add += q; if (lum(q) > lum(top)) { top = q; topL = L; lasts = p.id != 0 && p.radius < .15 /* a fire is too wide for it */; } } } } if (lasts /* a flash lives for one or two pictures: the grain of this search never gets calm in it */ && lum(top) > lum(add) * .3 && dot(topL, s.n) > 0) add -= top * (touching(w, s.n, topL, z, noise) * .9); l = full_; c += add * light.x; }
    c += own; if (any((asuint(c) & 0x7f800000) == 0x7f800000)) c = 0; W2[dst][id.xy] = float4(clamp(c, 0, 60000), 0);   // a broken normal of somebody must not spread through the averaging of pictures
}
