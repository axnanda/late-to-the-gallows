// Trees far away: a picture out of eight directions and two heights, turned to the eye (or the sun), cut to an eight-sided outline, lit like leaves.
#include "forest.hlsli"
struct FarOut { nointerpolation float2 keep : TEXCOORD7 /* share of leaves that still hang, own number */; float4 pos : SV_Position; float4 uv : TEXCOORD0; float3 mix_ : TEXCOORD1 /* share of the second direction, how much of it has come, place across the picture */;
#ifndef SUN
    nointerpolation float3 tint : TEXCOORD2; nointerpolation float3 r : TEXCOORD3; nointerpolation float3 f : TEXCOORD4; float3 before : TEXCOORD5; float ao : TEXCOORD6;
#endif
};
static const float2 EDGE[8] = {float2(-1, -1), float2(0, -1), float2(1, -1), float2(1, 0), float2(1, 1), float2(0, 1), float2(-1, 1), float2(-1, 0)};
#define ELO .087
static const float farFill = .95;
#define EHI .66
FarOut farVertex(uint vid, uint inst) { const uint N = mode.x == 3 ? 6 : 18; inst += vid / N; vid %= N;   /* one long list of triangles, not 60,000 instances of six: chips and test machines both like that better */
    uint entry = BB[bufA.z].Load((listAt + inst) * 4), id = entry & 0xfffff; Plant t = plantAt(id); FarOut o = (FarOut)0; uint k = min(t.kind, 31); float4 v = farVar[k], T = farTile[k]; float3 ctr = t.p + float3(0, v.y * t.s, 0), e = mode.x ? toEye.xyz : eye.xyz - ctr; float len = length(e); float3 f = e / len;
    float el = clamp(asin(clamp(f.y, -1, 1)), ELO, EHI), az = atan2(f.x, f.z), up_ = step(.5, (el - ELO) / (EHI - ELO)); el = lerp(el, lerp(ELO, EHI, up_), .5); float3 fh = float3(sin(az), 0, cos(az)), r = float3(fh.z, 0, -fh.x), fw = fh * cos(el) + float3(0, sin(el), 0), up = cross(fw, r); float hh = lerp(v.z, v.w, up_);
    uint c = vid % 3, i = c == 0 ? 0 : vid / 3 + c; if (mode.x == 3) i = i * 2 + 1; float2 q = EDGE[i] * (i < 4 ? farShape[k * 2][i] : farShape[k * 2 + 1][i - 4]); float3 p = (r * q.x * v.x + up * q.y * hh) * t.s; if (mode.x == 3) p *= farFill;   /* the widest sun map, texels of a metre: a solid diamond of two triangles, as large as the shade of a crown with holes */ float H = v.y * 2 * t.s, y = saturate((p.y + v.y * t.s) / H); Own own = ownOf(id, t.kind < 8); { float2 sd = normalize(r.xz) * (q.x < 0 ? -1 : 1); float one = dot(sd, own.a), two = dot(sd, own.b); p.xz *= 1 + (.22 * one + .16 * (2 * two * two - 1)) * (t.kind < 8 ? .8 : 1); p.y += abs(q.x) * v.x * t.s * own.lift * .6; p.xz += wander(own, y, H); } float2 ld = float2(cos(t.dir), sin(t.dir)); p.xz += ld * (sin(t.lean * .6109) * y + t.bow * .33 * y * y) * H;
    float3 b = p; float grow = ((entry >> 20) & 63) / 63.0; if (!((entry >> 26) & 1)) grow = 1;
#ifndef SUN
    p += fw * .3; b += fw * .3; if (len < 420) { float speed = length(wind.xy); float2 w = wind.xy / max(speed, 1e-3); float ph = float(id % 97), fr = 1.9 + 14 / max(H, 5); for (uint n = 0; n < 2; n++) { float time = n ? before.x : eye.w, st = min(speed * woodGust(t.p.xz, n ? before.y : wind.z) * .25, 2.4), sw = sin(time * fr + ph) + .35 * sin(time * fr * 1.73 + ph * 1.7); float2 d = (w * (1 + .55 * sw) + float2(-w.y, w.x) * .30 * sin(time * fr * .83 + ph * 2.3)) * st * H * .016 * y * y * (1.35 - .35 * y); if (n) b.xz += d; else p.xz += d; } }
    o.tint = ownTint(t.tint, id, t.kind < 8) * lerp(1, .16, t.burnt); o.r = r; o.f = fw; float4 cb = mul(prevViewProj, float4(ctr + b, 1)); o.before = cb.xyw; o.ao = lerp(.45, 1, smoothstep(0, .75, y)) * t.sky;
#endif
    o.keep = float2(t.kind < 8 ? 2 + h01(id * 7907u + 29u) : T.w > 2 ? t.keep * 1.7 : t.keep * 1.3 / max(T.w, .05), t.own);   /* what hangs here of what the picture shows */
    o.pos = mul(vp, float4(ctr + p, 1)); if (t.flags & 3 || t.cutAt < 99) o.pos = AWAY; float s = (az - t.yaw) / (2 * PI) * 8 + 32; s -= 8 * floor(s / 8); float s0 = floor(s), s1 = s0 + 1 >= 8 ? 0 : s0 + 1; float2 in_ = q * .5 + .5, A = float2(T.x + (s0 + up_ * 8) * T.y, T.z), B = float2(T.x + (s1 + up_ * 8) * T.y, T.z); A.y += floor(A.x / 32); A.x -= 32 * floor(A.x / 32); B.y += floor(B.x / 32); B.x -= 32 * floor(B.x / 32);
    o.uv = float4((A.x + in_.x * T.y) / 32, (A.y + 1 - in_.y) / 16, (B.x + in_.x * T.y) / 32, (B.y + 1 - in_.y) / 16); o.mix_ = float3(smoothstep(.12, .88, frac(s)), grow, in_.x * T.y); return o; }
float farCut(float grow) { return lerp(1.01, .45, grow); }                 // a picture that takes over from a tree comes in from its thickest parts
