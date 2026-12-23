// The lamps of this picture (src/render/scene.h LampRow, 64 bytes): Lamp l = lampAt(i), i < count.z.
#ifndef LAMPS_HLSLI
#define LAMPS_HLSLI
#include "frame.hlsli"
struct Lamp { float3 p; float range; float3 color; float radius; float3 dir; float cosOut; float cosIn; uint shadow; float fog; uint id; };
Lamp lampAt(uint i) { ByteAddressBuffer b = BB[tabA.z]; uint a = i * 64; float4 x = asfloat(b.Load4(a)), y = asfloat(b.Load4(a + 16)), z = asfloat(b.Load4(a + 32)); uint4 w = b.Load4(a + 48); Lamp l; l.p = x.xyz; l.range = x.w; l.color = y.xyz; l.radius = y.w; l.dir = z.xyz; l.cosOut = z.w; l.cosIn = asfloat(w.x); l.shadow = w.y; l.fog = asfloat(w.z); l.id = w.w; return l; }
// light that arrives at p from l, in lux, before the cosine; L = direction towards the lamp
float3 lampLight(Lamp l, float3 p, out float3 L) { float3 d = l.p - p; float r2 = max(dot(d, d), sq(max(l.radius, .01))); float r = sqrt(r2); L = d / r; float w = sq(saturate(1 - sq(r2 / sq(l.range)))); float c = l.cosOut < -.99 ? 1 : sq(saturate((dot(-L, l.dir) - l.cosOut) / max(l.cosIn - l.cosOut, 1e-3))); return l.color * (w * c / r2); }
#endif
