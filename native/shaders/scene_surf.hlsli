// From the material's pictures to the surface that goes into the g-buffer. Up to four pictures: colour, normal, surface, detail.
#ifndef SCENE_SURF_HLSLI
#define SCENE_SURF_HLSLI
#include "scene.hlsli"
#include "farm_weather.hlsli"
#include "scene_paint.hlsli"
#define MAT_BUILT 2048u   /* what people built: weather over whole walls and roofs, shaders/farm_weather.hlsli */
float noise3(float3 p) { float3 i = floor(p), f = frac(p); f = f * f * (3 - 2 * f); uint3 k = uint3(int3(i)); uint a = k.x * 73856093u, b = a + 73856093u, c = k.y * 19349663u, d = c + 19349663u, e = k.z * 83492791u, g = e + 83492791u;
    return lerp(lerp(lerp(h01(a ^ c ^ e), h01(b ^ c ^ e), f.x), lerp(h01(a ^ d ^ e), h01(b ^ d ^ e), f.x), f.y), lerp(lerp(h01(a ^ c ^ g), h01(b ^ c ^ g), f.x), lerp(h01(a ^ d ^ g), h01(b ^ d ^ g), f.x), f.y), f.z); }
// alpha of the colour picture -> is this pixel there. The edge is spread over one pixel and dithered in time, so the picture put together over time shows a soft edge and far leaves keep their share
bool holeAt(float a, float cut, float2 pix) { float w = max(fwidth(a), 1e-3); return saturate((a - cut) / w + .5) <= ign(pix); }
// The inside of what was broken while playing (src/matter/mesh.h, Core): not paint and not weather, but torn fibres, clay, plaster, bright steel, rust, wool. at: own frame, uv: metres, along the fibres first
void brokenCore(uint core, float3 at, float2 uv, float dist, float3 t, float3 b, inout float3 col, inout float rough, inout float metal, inout float3 n, inout float occl) {
    float k = saturate(1.35 - dist * .06), big = noise3(at * 9 + 3.7), mid = noise3(at * 41), fine = noise3(at * 170), grey = lerp(.5, fine, k); metal = 0; rough = .93;
    if (core == 1 || core == 8) { float s1 = noise3(float3(uv.x * 5, uv.y * 210, 1.7)), s2 = noise3(float3(uv.x * 9, uv.y * 620, 5.1)), f = lerp(.5, s1 * .6 + s2 * .4, k); col = lerp(float3(.34, .205, .095), float3(.72, .55, .335), saturate(f * 1.1 + big * .35 - .12)); if (core == 8) col = lerp(float3(.30, .21, .07), float3(.66, .52, .22), f); n = normalize(n + b * (s1 - .5) * 1.3 * k + t * (s2 - .5) * .3 * k); occl *= .62 + .5 * f; rough = .82; }
    else if (core == 2) { col = lerp(float3(.30, .095, .048), float3(.56, .225, .125), big * .6 + grey * .4) * (mid > .78 ? .55 : 1); n = normalize(n + (float3(mid, fine, big) - .5) * .7 * k); }
    else if (core == 3) { float stone = smoothstep(.62, .70, noise3(at * 58 + 11)); col = lerp(float3(.52, .50, .46), float3(.70, .68, .63), big * .5 + grey * .5); col = lerp(col, lerp(float3(.20, .19, .18), float3(.40, .33, .26), mid), stone * .8); n = normalize(n + (float3(mid, fine, big) - .5) * .8 * k); rough = lerp(.96, .8, stone); }
    else if (core == 4) { col = lerp(.38, .62, grey); metal = 1; rough = .30 + .25 * mid; n = normalize(n + (float3(mid, fine, big) - .5) * .35 * k); }
    else if (core == 5) { col = lerp(float3(.10, .042, .020), float3(.30, .125, .050), big * .5 + grey * .5); rough = .88; n = normalize(n + (float3(mid, fine, big) - .5) * .5 * k); }
    else if (core == 6) { float w = noise3(at * float3(30, 95, 30)); col = lerp(float3(.42, .26, .20), float3(.80, .60, .50), saturate(w * .7 + grey * .5)); occl *= .55 + .5 * w; n = normalize(n + (float3(w, fine, mid) - .5) * 1.4 * k); rough = 1; }
    else if (core == 7) { col = lerp(float3(.16, .155, .15), float3(.44, .43, .41), big * .45 + grey * .55) * (mid > .8 ? 1.35 : 1); n = normalize(n + (float3(mid, fine, big) - .5) * .7 * k); rough = lerp(.85, .5, mid > .82); }
    else col = .012; occl *= lerp(1, .75 + .4 * mid, k);
}
Surf surfaceAt(Pix i, bool front, bool cutOut) {
    const uint core = i.pale > .002 && i.pale < .037 ? (uint)(i.pale * 255 + .5) : 0; if (core) i.pale = 1;
    Mat m = materialAt(i.id.y); Surf s = (Surf)0; float2 uv = i.uv.xy * m.uvScale; float4 c = 1; if (m.color) c = T2[NU(m.color)].Sample(sWrap, uv); c *= float4(sq(rgba8(m.tint).x), sq(rgba8(m.tint).y), sq(rgba8(m.tint).z), rgba8(m.tint).w);
    if (cutOut && (m.flags & MAT_CUT) && holeAt(c.a, m.cut, i.pos.xy)) discard;
    uint2 own = BB[tabA.x].Load2(i.id.x * 128 + 112); float4 tint = rgba8(own.x), look = rgba8(own.y);   // look: wet, mud, heat, burnt
    float3 g = normalize(i.nrm.xyz); if (!front) g = -g; float3 n = g; float rough = m.rough, metal = m.metal, occl = i.nrm.w, thick = 1, fold = 0; float dist = i.pos.w;
    if (m.surf) { float4 f = T2[NU(m.surf)].Sample(sWrap, uv); occl *= f.r; fold = 1 - f.r; rough *= f.g; metal *= f.b; thick = f.a; }
    float3 t = i.tan.xyz - g * dot(i.tan.xyz, g); float tl = dot(t, t); t = tl > 1e-8 ? t * rsqrt(tl) : normalize(cross(g, float3(.31, .77, .55))); float3 b = cross(g, t) * (i.tan.w < 0 ? -1 : 1); float2 bend = 0; float bumpLeft = 1;
    if (m.normal) { float2 r = T2[NU(m.normal)].Sample(sWrap, uv).rg * 2 - 1; bend = r * m.bump; }
    // close by a second, fine grain of the material's own kind; on painted and tinned things (built, fresh) its picture stands in glow, because detail is the skin of paint or rust. Moved for every board, so that it never repeats
    bool isBuilt = (m.flags & MAT_BUILT) != 0, skinned = isBuilt && (m.wrap == 1 || m.wrap == 3 || m.wrap == 4 || m.wrap >= 8), fresh = isBuilt && m.spec != 1; uint fine = !skinned ? m.detail : fresh ? m.glow : m.wrap == 3 ? m.detail : 0; float seed = frac(i.pale * 157.31);
    if (fine && dist < 12) { float k = saturate(1.2 - dist * .1); float4 d = T2[NU(fine)].Sample(sWrap, uv * m.detailScale + (isBuilt ? seed * float2(7.3, 3.1) : 0)); bend += (d.rg * 2 - 1) * k * m.bump; rough *= lerp(1, d.b * 2, k * .6); c.rgb *= lerp(1, d.a * 2, k * .6); }
    if ((m.flags & MAT_CLOTH) && !isBuilt && m.glow && m.glowPower <= 0 && dist < 14) { float4 d = T2[NU(m.glow)].Sample(sWrap, uv * m.wrap); float k = (.10 + 1.15 * saturate(abs(i.tan.w) - 1)) * saturate(1.4 - dist * .1); bend += (d.rg * 2 - 1) * k; float q = lerp(1, d.b * 1.75, min(k, .8)); c.rgb *= lerp(1, q, .45); occl *= min(1, lerp(1, q, .7)); }   // cloth lies in creases where a joint bends: one read
    n = normalize(t * bend.x - b * bend.y /* v runs down, the picture's green points up */ + g * sqrt(saturate(1 - min(dot(bend, bend), .96))));
    float3 col = c.rgb * i.pale; float up = saturate(n.y);
    bool built = isBuilt; if (built) { Weather w; float3 own = float3(sq(rgba8(m.tint).x), sq(rgba8(m.tint).y), sq(rgba8(m.tint).z)); uint kind = (uint)(m.wrap + .5); w.col = kind == 1 ? c.rgb / max(own, 1e-3) : col; w.rough = rough; w.metal = metal; w.occl = occl; w.n = n; builtWeather(w, kind, own * i.pale, m.detail, uv, g, t, b, i.local, i.uv.z, i.uv.w, seed, fresh, fresh ? m.spec : 1, thick); col = w.col; rough = w.rough; metal = w.metal; n = w.n; occl = w.occl; }
    if ((m.flags & MAT_EATEN) && m.glow) eatenPaint(col, rough, metal, n, m.glow, i.local, t, b, uv, c.a, thick);
    // use: edges lose paint and turn pale, or shine where there is metal under it
    if (!built && i.uv.z > .01) { float k = saturate(i.uv.z * 1.6 - .55 * noise3(i.local * 23)) * .75; col = lerp(col, lerp(lum(col) * 1.25 + .035, .42, metal), k * lerp(.45, .8, metal)); rough = lerp(rough, lerp(min(rough + .08, .95), .38, metal), k); }
    col *= lerp(1, tint.rgb * tint.rgb, tint.a); if (core) { n = g; occl = i.nrm.w; brokenCore(core, i.local, i.uv.xy, dist, t, b, col, rough, metal, n, occl); }
    if (!built && i.uv.w > .01) { float3 at = i.local + i.id.x * .37; float k = saturate((i.uv.w * 1.6 - noise3(at * 3.1) * .55 - noise3(at * 14) * .45) * 3) * .34; col = lerp(col, lerp(float3(.085, .070, .048), float3(.050, .056, .026), smoothstep(.35, .8, n.y) * smoothstep(.45, .7, noise3(at * 5.7))), k); rough = lerp(rough, .92, k); metal *= 1 - k; }   // dust and splashed earth, here and there moss on what looks up
    const bool worn = (i.id.z & OBJ_SKINNED) && (m.flags & (MAT_SKIN | MAT_CLOTH)); if (worn && (m.flags & MAT_SKIN) && look.y > .004) {   // earth on skin: first in the creases and round the nails, then as a thin smear, last in crusts; wet it is dark and shines
        float h = noise3(i.local * 31) * .55 + noise3(i.local * 118) * .45, in_ = saturate(fold * 2.2 * saturate(look.y * 5)), film = saturate((look.y * 1.25 - h * .9) * 1.9 + .12) * .62, crust = saturate((look.y * 1.12 - .38 - h * .62) * 7) * .85; float k = saturate(max(in_ * .85, max(film * saturate(look.y * 3), crust))); float3 mud = lerp(float3(.075, .050, .030), float3(.135, .100, .064), noise3(i.local * 57)); col = lerp(col, lerp(col * mud * 5, mud, .55 + .45 * crust), k); rough = lerp(rough, lerp(.86, .34, look.x), k); thick *= 1 - .8 * k; }
    else if (look.y > .004) { float h = noise3(i.local * 5.3) * .6 + noise3(i.local * 21) * .4; h = lerp(h, noise3(i.local * 83), .16); float k = saturate((look.y * (1 + .3 * saturate(1 - i.local.y * .9)) - .1 - h) * 3.2) * (.55 + .4 * look.y) * saturate(1.15 - .25 * i.local.y);   /* patches, most of them low down; all over only near 1 */ float3 mud = lerp(float3(.082, .058, .036), float3(.15, .112, .072), noise3(i.local * 3.1)); col = lerp(col, mud, k); rough = lerp(rough, .92 - .5 * look.x, k); metal *= 1 - k; n = normalize(lerp(n, g, k * .5)); }
    if (worn && (m.flags & MAT_SKIN) && look.w > .004) {   // scratches: a cell of 26 mm holds one fine line or none; red in the middle, a pink swollen edge, broken where the thorn jumped
        float2 at = float2(i.local.x + i.local.y * .6, i.local.z + i.local.y * .35) / .026; float cut = 0, sore = 0; const float amount = saturate(look.w * 5) * .55, wide = .011 + dist * .012;
        for (int c = 0; c < 4; c++) { float2 cell = floor(at - .5) + float2(c & 1, c >> 1); uint h = (uint(int(cell.x)) * 73856093u ^ uint(int(cell.y)) * 19349663u) * 2654435761u; h ^= h >> 15; float4 r = float4(h & 255u, (h >> 8) & 255u, (h >> 16) & 255u, h >> 24) / 255; if (r.x > amount) continue;
            float2 q = at - cell - .5 - (r.yz - .5) * .4; float2 d = float2(cos(r.w * 2.2 - 1.1), sin(r.w * 2.2 - 1.1)); float u = dot(q, d), v = abs(dot(q, float2(-d.y, d.x)) + u * u * (r.y - .5) * .5), end = saturate((.42 + .25 * r.z - abs(u)) * 7); cut = max(cut, end * saturate(1.5 - v / wide) * saturate(noise3(float3(u * 9, r.w * 40, 3)) * 2.6 - .35)); sore = max(sore, end * saturate(1 - v / .11)); }
        col = lerp(col, col * float3(1.08, .62, .58), sore * .7); col = lerp(col, float3(.16, .018, .014), cut * .8); rough = lerp(rough, .42, cut); thick *= 1 - .5 * cut; }
    if (worn && look.w > .004) {   // for people the fourth number is blood, not fire: bright and wet where it is thick, brown and dull where it has dried thin
        float h = noise3(i.local * 13) * .5 + noise3(i.local * 49) * .3 + noise3(i.local * 160) * .2, k = saturate((look.w * 1.25 - h + fold * .8 * saturate(look.w * 4)) * 4.5), wetter = saturate((look.w * 1.1 - h) * 3 - .3); float3 blood = lerp(float3(.090, .022, .014), float3(.105, .006, .005), wetter); col = lerp(col, lerp(col * blood * 6, blood, .45 + .5 * wetter), k * (.72 + .28 * wetter)); rough = lerp(rough, lerp(.62, .20, wetter), k); thick *= 1 - .7 * k; }
    else if (look.w > .004) { float h = noise3(i.local * 3.7) * .65 + noise3(i.local * 17) * .35; float k = saturate((look.w * 1.5 - h) * 4); float ash = saturate(noise3(i.local * 9.1) * 3 - 2.1) * k; col = lerp(col, lerp(float3(.012, .011, .010), .19, ash), k); rough = lerp(rough, .93, k); metal *= 1 - k * .8; }
    float w = saturate(max(look.x, wet.x * up * .9 * saturate(occl * 1.4 - .3) * ((i.id.z & OBJ_HANDS) ? .3 : 1)));   // the light darkens and smooths what is wet
    // what the bends of the surface hide inside one pixel makes it rougher instead of glittering
    float3 dx = ddx(n), dy = ddy(n); float var = .25 * (dot(dx, dx) + dot(dy, dy)); rough = sqrt(sqrt(saturate(sq(rough * rough) + min(2 * var, .18))));
    s.color = saturate(col); s.n = n; s.rough = clamp(rough, .045, 1); s.metal = saturate(metal); s.occl = saturate(occl); s.wet = w; s.heat = look.z; s.kind = 0;
    if (m.flags & MAT_LEAF) { s.kind = 1; s.thru = saturate(m.wrap > 0 ? m.wrap : .6) * thick; } else if (m.flags & MAT_SKIN) { s.kind = 2; s.thru = lerp(.7, 1, thick); } else if (m.flags & MAT_HAIR) { s.kind = 2; s.thru = .5; } else if (m.flags & MAT_CLOTH) { s.kind = 2; s.thru = .35 * saturate(m.spec) * (1 - saturate(metal * 2)); }   // kind 2: thru says skin, hair or how fuzzy the cloth is (shaders/light_people.hlsli)
    if (m.glowPower > 0) { float3 e = m.glowPower; if (m.glow) e *= T2[NU(m.glow)].Sample(sWrap, uv).rgb; else e *= c.rgb; s.glow = e; }
    if (i.id.z & OBJ_OUTLINE) { float3 q = normalize(eye.xyz - worldAt(i.pos.xy * size.zw, i.pos.z)); s.glow += float3(.75, .85, 1) * light.z * .35 * pow(1 - saturate(dot(q, g)), 3); }
    float2 a1 = i.now.xy / i.now.z, a0 = i.prev.xy / i.prev.z; s.motion = (a0 - a1) * float2(.5, -.5); return s;
}
#endif
