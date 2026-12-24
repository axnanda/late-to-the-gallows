// Particles and marks: what fx_*.hlsl share. src/fx/fx.cpp fills the same structures (keep both sides alike).
#ifndef FX_HLSLI
#define FX_HLSLI
#include "frame.hlsli"
cbuffer Fx : register(b2) {
    uint4 fxBuf;       // particles, instances (soft), keys, arguments : UAV numbers
    uint4 fxBuf2;      // instances (hard) UAV; looks, block list, emit list : SRV numbers
    uint4 fxRead;      // SRV: instances soft, keys, instances hard, books (T2D array)
    uint4 fxTex;       // SRV: last depth, last normal, half depth, soft picture
    float4 fxTime;     // dt, seconds, shutter s, number of own lights
    float4 fxCam;      // xyz right, w = tan(fov/2) * 2 / inner height: metres per pixel at 1 m
    float4 fxUp;       // xyz up, w = 1 if last depth may be used
    float4 fxFwd;      // xyz forward, w rain
    float4 fxHalf;     // xy half size as drawn, zw 1 / size of the textures (they may be larger)
    float4 fxLights[32]; // pairs: xyz range | candela rgb, radius
    uint4 fxAt;        // where the block list and the emit list begin in their buffers; the numbers of things to draw : SRV
    float4 fxSpots[30]; // threes: the ten strongest steady lamps near by (floods, headlamps, hand lamps): xyz range | candela, cos of the outer edge | direction, cos of the inner edge
    float4 fxPush[36];  // threes: what drives the air: xyz radius | m/s, m/s outwards | m/s round the upright axis, strength 0..1, spare
    float4 fxBugs[16];  // pairs: a swarm: xyz radius | kind (0 moths, 1 gnats), how many, size, seed
    uint4 fxN;          // spots, pushes, swarms, spare
    float4 fxAir;       // x 0..1 the eye is under a roof, y how much dust hangs in its air, z spare, w wet 0..1
    float4 fxRoofs[24]; // pairs: what keeps the rain off (rooms, the cab): middle x z, cos, sin | half width, half length, top, bottom
};
#define SOFT 8192
#define QUADS 24576
struct Look { float drag, gravity, windShare, bounce, size0, size1, grow, alpha, fadeIn, fadeOut; uint book, flags; float3 color; float glow; float speed, speedVar, spread, life, lifeVar, spin, jitter, stretch, turb, turbScale, frames, thick; uint shape; float cool, lift, sink; };
Look lookAt(uint i) { ByteAddressBuffer b = BB[fxBuf2.y]; uint a = i * 128; uint4 r0 = b.Load4(a), r1 = b.Load4(a + 16), r2 = b.Load4(a + 32), r3 = b.Load4(a + 48), r4 = b.Load4(a + 64), r5 = b.Load4(a + 80), r6 = b.Load4(a + 96), r7 = b.Load4(a + 112);
    Look l; l.drag = asfloat(r0.x); l.gravity = asfloat(r0.y); l.windShare = asfloat(r0.z); l.bounce = asfloat(r0.w); l.size0 = asfloat(r1.x); l.size1 = asfloat(r1.y); l.grow = asfloat(r1.z); l.alpha = asfloat(r1.w); l.fadeIn = asfloat(r2.x); l.fadeOut = asfloat(r2.y); l.book = r2.z; l.flags = r2.w; l.color = asfloat(r3.xyz); l.glow = asfloat(r3.w);
    l.speed = asfloat(r4.x); l.speedVar = asfloat(r4.y); l.spread = asfloat(r4.z); l.life = asfloat(r4.w); l.lifeVar = asfloat(r5.x); l.spin = asfloat(r5.y); l.jitter = asfloat(r5.z); l.stretch = asfloat(r5.w); l.turb = asfloat(r6.x); l.turbScale = asfloat(r6.y); l.frames = asfloat(r6.z); l.thick = asfloat(r6.w); l.shape = r7.x; l.cool = asfloat(r7.y); l.lift = asfloat(r7.z); l.sink = asfloat(r7.w); return l; }
#define F_UPRIGHT 1   // the picture stands up (flames, fireballs)
#define F_HARD 2      // small and sharp: drawn at full size
#define F_GLOW 4      // colour comes from its own light
#define F_FLAT 8      // thrown along the ground (dust rings)
#define F_ONCE 16     // the book runs once over the life; otherwise it loops
#define F_LEAF 32     // light shines through; sways while falling
#define F_REST 64     // may lie down and stay
#define F_COARSE 256  // big: its tears are half a metre wide, not a hand
#define F_MIST 512    // lies: wide and low, with tears of metres
#define F_SHAFT 1024  // the sun is looked for in every pixel: beams through doors and between trunks stand in it
#define F_SHRED 128   // gas, spouts: long in the way it flies (stretch), torn by noise as it gets older
struct P { float3 p; float age; float3 v; float life; float rot, spin, size; uint look; float4 tint; };   // 64 bytes. look: bits 0-7 look, 8-15 state, 16-31 seed
float2 h2(uint s) { return float2(h01(s), h01(s ^ 0x9e3779b9u)); }
float3 onSphere(uint s) { float2 u = h2(s); float z = u.x * 2 - 1, r = sqrt(saturate(1 - z * z)); float a = u.y * 6.2831853; return float3(r * cos(a), z, r * sin(a)); }
float3 heatColor(float t) { return float3(1, .40 * pow(saturate(t), .75) + .06 * saturate(t - .6), .16 * t * t); }   // glowing soot, 1300 to 2200 K, red = 1
#define BOOK_FLAMES 2
#define BOOK_THROWN 3
// what the steady lamps give at p, in lux, before the cosine. i < fxN.x
float3 spotAt(uint i, float3 p, out float3 L) { float4 a = fxSpots[i * 3], b = fxSpots[i * 3 + 1], c = fxSpots[i * 3 + 2]; float3 d = a.xyz - p; float r2 = max(dot(d, d), .02), r = sqrt(r2); L = d / r; float w = sq(saturate(1 - sq(r2 / sq(a.w)))), q = b.w < -.99 ? 1 : sq(saturate((dot(-L, c.xyz) - b.w) / max(c.w - b.w, 1e-3))); return b.rgb * (w * q / r2); }
// wind made by things: cars that pass, rotors, a blast, a door in the draught. m/s
float3 pushAt(float3 p) { float3 v = 0; for (uint i = 0; i < fxN.y; i++) { float4 a = fxPush[i * 3], b = fxPush[i * 3 + 1], c = fxPush[i * 3 + 2]; float3 d = p - a.xyz; float q = dot(d, d) / (a.w * a.w); if (q >= 1) continue; float w = sq(1 - q) * c.y, l = max(length(d.xz), .05); v += (b.xyz + d / max(sqrt(dot(d, d)), .05) * b.w + float3(-d.z, 0, d.x) / l * c.x) * w; } return v; }
float sunAt(float3 p) { if (tabB.x == 0) return 1; for (uint i = 0; i < 4; i++) { float3 q = mul(sunMat[i], float4(p, 1)).xyz; if (all(abs(q.xy - .5) < .49)) return TA[tabB.x].SampleCmpLevelZero(sShadow, float3(q.xy, i), saturate(q.z)); } return 1; }
#endif
