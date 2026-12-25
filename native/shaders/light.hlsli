// How surfaces answer to light. For the lighting pass, and for whoever lights something himself (water, glass, smoke, hands in the haze). All radiance here is in nits, illuminance in lux; multiply by light.x at the very end.
//   E. Heitz 2014 (height-correlated Smith), E. Hammon 2017 (its quick form), B. Karis 2014 (split sum fit), E. Turquin 2019 (what many bounces give back), J. Portsmouth et al. 2025 (EON: rough diffuse that keeps its energy)
#ifndef LIGHT_HLSLI
#define LIGHT_HLSLI
#include "frame.hlsli"
float2 envAB(float rough, float nv) { const float4 c0 = float4(-1, -.0275, -.572, .022), c1 = float4(1, .0425, 1.04, -.04); float4 r = rough * c0 + c1; float a = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y; return float2(-1.04, 1.04) * a + r.zw; }   // f0 * x + y = share of light from all sides that is mirrored
float ggx(float a2, float nh) { float d = (nh * a2 - nh) * nh + 1; return a2 / (PI * d * d + 1e-7); } float visSmith(float a, float nl, float nv) { return .5 / max(lerp(2 * nl * nv, nl + nv, a), 1e-4); }
float3 fres(float3 f0, float vh) { float f = pow(saturate(1 - vh), 5); return f + (1 - f) * f0; }
static const float E1 = .5 - 2 / (3 * PI), E2 = 2.0 / 3 - 28 / (15 * PI);
float eonE(float mu, float r) { float m = 1 - mu; return (1 + r * m * (.0571085289 + m * (.491881867 + m * (-.332181442 + m * .0714429953)))) / (1 + E1 * r); }
float3 eon(float3 c, float r, float nl, float nv, float lv) { float af = 1 / (1 + E1 * r), s = lv - nl * nv; s = s > 0 ? s / max(max(nl, nv), 1e-3) : s; float ea = af * (1 + E2 * r); float3 ms = c * c * ea / (1 - c * (1 - ea)); return (c * af * (1 + r * s) + ms * max(1e-7, 1 - eonE(nv, r)) * max(1e-7, 1 - eonE(nl, r)) / max(1e-7, 1 - ea)) / PI; }
// Skin, hair and cloth: shaders/light_people.hlsli
// A surface made ready once per pixel, then used for every light
struct Lit { float3 n, v, diff /* what is scattered, without mirror and metal */, f0, thruColor, comp; float nv, rough, a, a2, thru, soft, mir; uint kind; float3 bounce; /* light from what is near (light_near.cs), nits like the other light of lightAround; x < 0: not known, then bright corners are guessed */ };
#include "light_people.hlsli"
// How rough a surface is under its film of water. Rain fills pores first and only then lies as a skin: what is smooth (paint, glass, a puddle) gets one that mirrors, what is rough (bark, boards, earth, leaves, cloth) stays a heap of threads and crumbs with drops between them: darker, a little smoother, never a mirror
float filmRough(float rough, float wet, float metal) { float porous = smoothstep(.40, .72, rough) * (1 - metal); return lerp(rough, min(rough, lerp(.16, .56, porous)), max(saturate(wet * 1.5 - .5), wet * wet * .35)); }
Lit ready(Surf s, float3 v) {
    Lit o; o.n = s.n; o.v = v; o.kind = s.kind; o.thru = s.thru; o.bounce = -1; float w = s.wet, film = saturate(w * 1.5 - .5); float3 c = s.color * lerp(1, .5 + .25 * s.color, w * (1 - s.metal));   // water in the pores darkens and deepens the colour (J. Lekner, M. Dorf 1988)
    o.rough = filmRough(s.rough, w, s.metal); o.a = max(sq(o.rough), .002); o.a2 = o.a * o.a; o.nv = abs(dot(s.n, v)) + 1e-4; o.f0 = lerp(lerp(.04, .022, film).xxx, s.color, s.metal); o.diff = c * (1 - s.metal);
    float2 ab = envAB(o.rough, min(o.nv, 1)); o.comp = 1 + o.f0 * (1 / max(ab.x + ab.y, .05) - 1); o.diff *= 1 - (o.f0 * ab.x + ab.y) * .8; o.thruColor = pow(max(c, 1e-4), 1.3) * (c.b > c.g ? float3(.80, 1.1, 1.25) /* ice: what comes through is blue */ : float3(1.42, 1.22, .72));   /* light that has gone through a leaf has passed its dye twice as long: deeper red and gold than the leaf in front light */ o.soft = 0;
    o.mir = lerp(1, lerp(.12, .30, film), smoothstep(.5, .85, s.rough) * (1 - s.metal)); if (s.kind == 1) o.mir *= .22; if (s.kind == 2) readyPeople(o, s); return o;   // a spray of leaves is drawn as one plane but stands at all angles: as one mirror towards a low sun it went white
      // earth, litter, bark and cloth are heaps of grains and threads, not one rough skin: they swallow nearly all of the mirror. Without this, dry grass towards a low sun mirrors 9 times what it scatters and looks like wet clay
}
// light of e lux from L (towards the light); shade = share that arrives
float3 lightFrom(Lit s, float3 L, float3 e, float shade) {
    if (s.kind == 2) return lightPeople(s, L, e, shade);
    float nl0 = dot(s.n, L), nl = saturate(nl0); float3 r = 0; float lv = dot(L, s.v);
    if (s.kind == 1) r += s.thruColor * (s.thru * (saturate(-nl0) * .8 + .2) * (.75 + 1.9 * pow(saturate(-lv), 3)) / PI);   // through the leaf: a spray or a tuft stands at all angles, so some light always comes through; strongest with the light behind it
    if (nl > 0) r += eon(s.diff, sq(s.rough), nl, s.nv, lv) * nl;
    if (nl > 0) { float3 h = normalize(L + s.v); float nh = saturate(dot(s.n, h)), vh = saturate(dot(s.v, h)); r += s.mir * fres(s.f0, vh) * s.comp * (ggx(s.a2, nh) * visSmith(s.a, nl, s.nv) * nl); }
    return min(r, 200) * e * shade;
}
float3 skyFrom(float3 d) { float t = d.y * .5 + .5; return lerp(skyDown.rgb, skyUp.rgb, smoothstep(0, 1, t)); }   // cheap stand-in for light from everywhere: nits from direction d, very blurred
float3 aoColor(float ao, float3 c) { float3 a = 2.0404 * c - .3324, b = -4.7951 * c + .6417, d = 2.7552 * c + .6903; return max(ao, ((ao * a + b) * ao + d) * ao); }   // J. Jimenez et al. 2016: light bounces about in bright corners
float specOccl(float nv, float ao, float rough) { return saturate(pow(nv + ao, exp2(-16 * rough - 1)) - 1 + ao); }   // S. Lagarde 2014
float3 lightAround(Lit s, float ao, float3 irr /* nits, mean from the side of n */, float3 irrBack, float3 mirror /* nits from the mirror direction */) {
    float2 ab = envAB(s.rough, min(s.nv, 1)); float3 r = s.bounce.x < 0 ? s.diff * irr * aoColor(ao, s.diff) : s.diff * (irr * ao + s.bounce); if (s.kind == 1) r += s.thruColor * s.thru * irrBack * ao; if (s.kind == 2) r += aroundPeople(s, ao, irr); return r + s.mir * mirror * (s.f0 * ab.x + ab.y) * s.comp * specOccl(min(s.nv, 1), ao, s.rough);
}
#endif
