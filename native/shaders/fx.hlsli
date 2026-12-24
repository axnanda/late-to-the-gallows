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
#define F_SHRED 128   // gas, spouts: long in the way it flies (stretch), torn by noise as it gets older
struct P { float3 p; float age; float3 v; float life; float rot, spin, size; uint look; float4 tint; };   // 64 bytes. look: bits 0-7 look, 8-15 state, 16-31 seed
float2 h2(uint s) { return float2(h01(s), h01(s ^ 0x9e3779b9u)); }
float3 onSphere(uint s) { float2 u = h2(s); float z = u.x * 2 - 1, r = sqrt(saturate(1 - z * z)); float a = u.y * 6.2831853; return float3(r * cos(a), z, r * sin(a)); }
float3 heatColor(float t) { return float3(1, .40 * pow(saturate(t), .75) + .06 * saturate(t - .6), .16 * t * t); }   // glowing soot, 1300 to 2200 K, red = 1
#define BOOK_FLAMES 2
float sunAt(float3 p) { if (tabB.x == 0) return 1; for (uint i = 0; i < 4; i++) { float3 q = mul(sunMat[i], float4(p, 1)).xyz; if (all(abs(q.xy - .5) < .49)) return TA[tabB.x].SampleCmpLevelZero(sShadow, float3(q.xy, i), saturate(q.z)); } return 1; }
#endif
