// One plant, one vertex of it, where the wind has it now and in the last picture. Used by the picture and the sun maps, so shadows fit the trees.
#ifndef FOREST_HLSLI
#define FOREST_HLSLI
#include "frame.hlsli"
#include "forest_cb.h"
cbuffer ForestDraw : register(b0) { uint number0, number1; };          // one number says it all, so that a row of an indirect draw can carry it: first place in the list, and the level in the top four bits
#define listAt (number0 & 0xfffffff)
#define levelNow (number0 >> 28)
#define AWAY float4(-2, -2, -2, 1)     // outside the picture: all corners of a leaf that is not there go to this one point (no NaN: not every chip throws such triangles away)
struct Plant { float3 p; float s, yaw, girth, lean, dir, bow, keep; uint kind; float burnt; float3 tint; float sky, own, cutAt; uint flags; };
Plant plantAt(uint i) { ByteAddressBuffer b = BB[bufA.x]; uint4 x = b.Load4(i * 32), y = b.Load4(i * 32 + 16); Plant t; t.p = asfloat(x.xyz); t.s = asfloat(x.w); t.yaw = (y.x & 255) * (PI / 128); t.girth = ((y.x >> 8) & 255) * .01; t.lean = ((y.x >> 16) & 255) / 255.0; t.dir = (y.x >> 24) * (PI / 128); t.bow = (y.y & 255) / 255.0; t.keep = ((y.y >> 8) & 255) / 255.0; t.kind = (y.y >> 16) & 255; t.burnt = (y.y >> 24) / 255.0; t.tint = float3(y.z & 255, (y.z >> 8) & 255, (y.z >> 16) & 255) / 127.5; t.sky = (y.z >> 24) / 255.0; t.own = (y.w & 255) / 255.0; uint h = (y.w >> 8) & 255; t.cutAt = h == 255 ? 1e9 : h * .1; t.flags = (y.w >> 16) & 255; return t; }
struct WoodV { float3 p; float rad; float3 n; float ao; uint kind; bool leaf; float2 uv; float bend, rnd; };
WoodV woodVertex(uint i) { ByteAddressBuffer b = BB[bufA.y]; uint4 x = b.Load4(i * 20); uint y = b.Load(i * 20 + 16); WoodV v; v.p = float3(int(x.x << 16) >> 16, int(x.x) >> 16, int(x.y << 16) >> 16) / float3(2048, 1024, 2048); v.rad = (x.y >> 16) / 16384.0; v.n = octDec(clamp(float2(int(x.z << 24) >> 24, int(x.z << 16) >> 24) / 127.0, -1, 1)); v.ao = ((x.z >> 16) & 255) / 255.0; uint k = x.z >> 24; v.kind = k & 15; v.leaf = (k & 16) != 0; v.uv = float2(x.w & 65535, x.w >> 16) / 65535.0; if (v.kind >= 1 && v.kind <= 8) v.uv = v.uv * float2(8, 34) - float2(4, 2); else v.uv.y = 1 - v.uv.y; v.bend = (y & 255) / 255.0; v.rnd = ((y >> 8) & 255) / 255.0; return v; }
// strength of the gust there, 1 = mean wind: the same lines as sky::gust and shaders/ambient.hlsli
float woodGust(float2 p, float phase) { float2 w = wind.xy / max(length(wind.xy), 1e-3); float a = dot(p, w) - phase, b = p.y * w.x - p.x * w.y, n = vnoise(float2(a / 45 + 512, b / 90 + 512)) * .65 + vnoise(float2(a / 17 + 700, b / 31 + 700)) * .35; return .35 + 2.6 * n * n; }
float3 rubbed(float3 at, float height, float bend, float rnd, float time) { float3 o = 0; for (uint i = 0; i < mode.y; i++) { float3 d = at - rubs[i].xyz; float l = length(d.xz), r = rubs[i].w, k = saturate(1 - l / r) * saturate(1.4 - abs(d.y) * .6) * rubV[i].w; if (k <= 0) continue; float2 away = d.xz / max(l, .05); o.xz += (away * .28 + rubV[i].xz * .35) * k * bend * (1 + .25 * sin(time * 23 + rnd * 40)); o.y -= .12 * k * bend; } return o; }
// trunk, bough, leaf: three swings on top of each other, as in the first version of the game
float3 sway(Plant t, WoodV v, float3 p, float H, uint id, float time, float phase, bool full) {
    float speed = length(wind.xy); float2 w = wind.xy / max(speed, 1e-3); float g = woodGust(t.p.xz, phase), st = min(speed * g * .25, 2.4), ph = float(id % 97), fr = 1.9 + 14 / max(H, 5), k = saturate(p.y / H);
    float sw = sin(time * fr + ph) + .35 * sin(time * fr * 1.73 + ph * 1.7); float2 across = float2(-w.y, w.x); p.xz += (w * (1 + .55 * sw) + across * .30 * sin(time * fr * .83 + ph * 2.3)) * st * H * .016 * k * k * (1.35 - .35 * k); if (!full) return p;
    float q = dot(p, float3(.42, .55, .33)) + ph * 2.1, bf = (3.9 + frac(ph * .37) * 2.2) * (H < 7 ? 1.5 : 1), rn = v.rnd; float3 br = float3(sin(time * bf + q), sin(time * bf * 1.13 + q * 1.4) * .6, cos(time * bf * .87 + q * 1.2)) + .38 * float3(sin(time * bf * 2.3 + q * 2.6), cos(time * bf * 2.7 + q * 2.2), sin(time * bf * 2.1 - q * 2.4));
    p += ((br * .115 + float3(w.x, -.25, w.y) * .16) * (.35 + .65 * st) + float3(sin(time * 7 + rn * 39), cos(time * 8.3 + rn * 71), sin(time * 7.6 + rn * 57)) * .022) * v.bend * v.bend * st; return p; }
struct Placed { float3 p, before, n; float3 out_; float high; bool gone; };
Placed placed(Plant t, WoodV v, uint id, uint entry, uint level) {
    Placed o; float cs = cos(t.yaw), sn = sin(t.yaw), H = kinds[t.kind].x * t.s; float3 p = (v.p + v.n * v.rad * (t.girth - 1)) * t.s; p = float3(cs * p.x + sn * p.z, p.y, -sn * p.x + cs * p.z); o.n = float3(cs * v.n.x + sn * v.n.z, v.n.y, -sn * v.n.x + cs * v.n.z); o.high = p.y; bool lying = t.kind >= 46; o.out_ = normalize(float3(p.x, p.y - H * .62, p.z) + 1e-4);
    // a change of level: the leaves of one go while those of the other come, card by card, always the same ones; bark changes once in the middle
    float f = ((entry >> 18) & 63) / 63.0; bool coming = (entry >> 24) & 1; o.gone = v.kind == 0 || v.kind >= 9 ? (coming ? v.rnd >= f : v.rnd < f) && f > 0 : f > 0 && (coming ? f < .5 : f >= .5); if (coming && f == 0) o.gone = true;
    if (v.leaf && v.kind == 0 && !lying && frac(v.rnd * 6.9998 + float(id) * .6180) > t.keep) o.gone = true;                          // this one has let go
    if ((t.flags & 2) && v.kind == 0) o.gone = true; if (p.y > t.cutAt) { if (v.kind == 0 || v.kind >= 9) o.gone = true; p = float3(0, t.cutAt, 0); } if (t.flags & 1) o.gone = true;
    float3 b = p; if (!lying) { float a = t.lean * .6109, ca = cos(a), sa = sin(a); float2 l2 = float2(cos(t.dir), sin(t.dir)); bool full = level < 2; b = sway(t, v, p, H, id, before.x, before.y, full); p = sway(t, v, p, H, id, eye.w, wind.z, full); float k = saturate(p.y / H); if (level == 0 && mode.y) { float3 d = rubbed(t.p + p, p.y, .03 + v.bend, v.rnd, eye.w); p += d; b += d; }
        float2 off = l2 * (sa * p.y + t.bow * H * .33 * k * k); float dy = -t.bow * H * .06 * k * k * k; p.xz += off; b.xz += off; p.y = p.y * ca + dy; b.y = b.y * ca + dy; }
    o.p = t.p + p; o.before = t.p + b; return o; }
// Our test machines draw on a processor, which unpacks every texel by hand: the _lite shaders take one texel instead of eight to sixty-four. Never used on a real chip.
#ifdef LITE
float4 texel(Texture2D<float4> T, SamplerState s, float2 uv, float2 dx, float2 dy) { float2 z; T.GetDimensions(z.x, z.y); return T.SampleLevel(sPoint, frac(uv), max(0, .5 * log2(max(dot(dx * z, dx * z), dot(dy * z, dy * z))))); }
float4 texel(Texture2DArray<float4> T, SamplerState s, float3 uv, float2 dx, float2 dy) { float3 z; T.GetDimensions(z.x, z.y, z.z); return T.SampleLevel(sPoint, float3(frac(uv.xy), uv.z), max(0, .5 * log2(max(dot(dx * z.xy, dx * z.xy), dot(dy * z.xy, dy * z.xy))))); }
#else
float4 texel(Texture2D<float4> T, SamplerState s, float2 uv, float2 dx, float2 dy) { return T.SampleGrad(s, uv, dx, dy); }
float4 texel(Texture2DArray<float4> T, SamplerState s, float3 uv, float2 dx, float2 dy) { return T.SampleGrad(s, uv, dx, dy); }
#endif
// ---- colours. Photographs of leaves on white are too bright and too coloured for a crown (first version, measured against photographs)
// Far off a leaf is smaller than a pixel, and the small steps of the picture hold only smooth lumps of a metre: cut out hard they look like huge leaves. A grain of one to two pixels that sticks to the twig frays the lumps; pictures laid over each other turn it into air between leaves. No reads.
float fray(float2 uv, float2 pixels, float2 dx, float2 dy, float from, float to, out float grain) { float f = max(length(dx * pixels), length(dy * pixels)), l = log2(max(f, 1)); float2 c = floor(uv * pixels / exp2(floor(l))), c2 = floor(uv * pixels / exp2(floor(l) + 1)); grain = lerp(h01(uint(c.x) * 7919u + uint(c.y) * 104729u), h01(uint(c2.x) * 7919u + uint(c2.y) * 104729u + 77u), frac(l) * .6); return smoothstep(from, to, f); }
float needle(float3 c) { return smoothstep(0, .30, (c.g - c.r) / max(c.g, .01)); }
float3 leafAlbedo(float3 c) { float l = dot(c, float3(.2126, .7152, .0722)), g = needle(c); c = max(lerp(l.xxx, c, lerp(.94, .74, g)), 0); c *= lerp(float3(.440, .418, .392), float3(.240, .250, .205), g); float q = max(c.r / .50, max(c.g / .40, c.b / .30)); return c / pow(1 + q * q * q, .3333) + lerp(float3(.010, .012, .016), float3(.011, .016, .008), g); }
float3 faded(float3 c, float rnd, float g) { return lerp(c, dot(c, float3(.2126, .7152, .0722)) * float3(1.30, .95, .60) * (.62 + .4 * frac(rnd * 5.3)), (1 - g) * smoothstep(.25, 1, frac(rnd * 13.7)) * .85); }   // what still hangs at the end of October is half gone: brown, some of it dark, each spray for itself
float leafy(float3 c) { float h = max(c.r, max(c.g, c.b)); return smoothstep(.55, .74, (h - min(c.r, min(c.g, c.b))) / max(h, .01)); }                // 0 a grey twig: wood lets no light through
float3 bumped(float3 n, float3 p, float2 uv, float2 m, float k) { float3 q0 = ddx(p), q1 = ddy(p); float2 s0 = ddx(uv), s1 = ddy(uv); float3 a = cross(q1, n), b = cross(n, q0), T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y; float d = max(dot(T, T), dot(B, B)); if (d <= 1e-20) return n; float sc = rsqrt(d); m = (m * 2 - 1) * k; return normalize(T * sc * m.x - B * sc * m.y + n * sqrt(saturate(1 - dot(m, m)))); }   // the picture's normals have y up, v runs down
#endif
