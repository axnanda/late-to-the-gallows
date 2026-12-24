// Shared by the post passes. The put-together picture is kept squashed: c / (1 + largest channel), 0..1, so that single glints do not flicker and filters behave.
#ifndef POST_HLSLI
#define POST_HLSLI
#include "bind.hlsli"
#include "post_cb.h"
static const float PI = 3.14159265;
float lum(float3 c) { return dot(c, float3(.2126, .7152, .0722)); } float max3(float3 c) { return max(c.r, max(c.g, c.b)); }
float3 squash(float3 c) { return c / (1 + max3(c)); } float3 unsquash(float3 c) { return c / max(1 - max3(c), 1 / 2048.); }
float3 toY(float3 c) { return float3(dot(c, float3(.25, .5, .25)), .5 * (c.r - c.b), dot(c, float3(-.25, .5, -.25))); } float3 fromY(float3 c) { float t = c.x - c.z; return float3(t + c.y, c.x + c.z, t - c.y); }
float2 inUv(float2 uv) { return clamp(uv * uvS.xy, 0, uvMax.xy); } float2 inUvPrev(float2 uv) { return clamp(uv * uvS.zw, 0, uvMax.zw); }                 // uv of the picture -> of a texture of inner size
float zOf(float d) { return cam.z / max(d, 1e-7); }                                                                                                    // metres along the view
float2 toClip(float2 uv) { return uv * float2(2, -2) + float2(-1, 1); } float2 fromClip(float2 c) { return c * float2(.5, -.5) + .5; }
uint hash(uint x) { x ^= x >> 16; x *= 0x7feb352du; x ^= x >> 15; x *= 0x846ca68bu; return x ^ x >> 16; } float h01(uint x) { return (hash(x) >> 8) / 16777216.0; }
uint pcg(uint3 v) { return hash(v.x * 1973u + v.y * 9277u + v.z * 26699u); }
float ign(float2 p) { p += 5.588238 * (uint(time.y) & 63); return frac(52.9829189 * frac(dot(p, float2(.06711056, .00583715)))); }
float vn(float2 p) { float2 i = floor(p), f = frac(p); f = f * f * (3 - 2 * f); uint2 k = uint2(int2(i)); return lerp(lerp(h01(k.x * 7919 ^ hash(k.y)), h01((k.x + 1) * 7919 ^ hash(k.y)), f.x), lerp(h01(k.x * 7919 ^ hash(k.y + 1)), h01((k.x + 1) * 7919 ^ hash(k.y + 1)), f.x), f.y); }
// Blue noise, 128 x 128, four independent channels, moved every picture. tpdf: two steps wide, hides the last bit without a pattern
float4 noiseAt(uint2 p) { uint i = uint(time.y); return T2[tE.w].Load(int3((p + uint2(i * 47, i * 71)) & 127, 0)); } float3 tpdf(float3 u) { float3 t = u * 2 - 1; return select(t < 0, -1.0, 1.0) * (1 - sqrt(max(1 - abs(t), 0))); }
// The chip cuts numbers off when it stores small floats, and a picture that remembers itself would get darker and darker. So we round before storing: half floats by chance (fair on average), glare to the nearest step.
float3 fair16(float3 c, uint3 pick) { return asfloat((asuint(c) + pick) & 0xffffe000u); } float3 near11(float3 c) { return asfloat((asuint(c) + uint3(0x10000, 0x10000, 0x20000)) & uint3(0xfffe0000u, 0xfffe0000u, 0xfffc0000u)); }
// ---- the eye's own notes, a small buffer (tD.z). In stops of absolute light (log2 nits).
#define EYE_NOW 0      /* log2 of nits -> picture */
#define EYE_SLOW 4     /* the part that takes long */
#define EYE_MEAN 8     /* log2 nits measured */
#define EYE_WIDE 12    /* how far bright and dark lie apart, stops */
#define EYE_SPEED 16   /* body camera: how fast it runs */
#define EYE_HUNT 20
#define EYE_BLEACH 24  /* the strongest afterimage */
#define EYE_SMOKE 28   /* share of the picture that says "smoke" (hdr.a) */
#define EYE_HIGH 32    /* log2 nits of the brightest part that counts */
#define EYE_OK 36
#define EYE_LAST_BLEACH 40 /* the two counters of the last picture, for the processor */
#define EYE_LAST_SMOKE 44
#define EYE_WHITE_N 48 /* counters: how much light was asked for its colour, and the sum of its log2 (red / green), log2 (blue / green) */
#define EYE_WHITE_R 52
#define EYE_WHITE_B 56
#define EYE_USED_R 60  /* the colour of the light the eye is used to: log2 red / green, blue / green */
#define EYE_USED_B 64
#define EYE_TINT 68    /* three numbers the picture is multiplied with for it */
#define EYE_SUN 80     /* share of the sun's disc that is seen in the picture */
#define HISTO 96       /* 128 counters */
#define BINS 128
static const float LOW = -14, STOPS = 32;        // the counters run from 2^-14 to 2^18 nits
static const float3 CELLS = float3(64, 36, 32);  // light grid: over the picture and one stop each
float binOf(float stops) { return clamp((stops - LOW) / STOPS, 0, .99999); }
#endif
