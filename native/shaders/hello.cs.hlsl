// The first picture of the native engine: a test for the table, waves and writes. Kept as a test.
#include "bind.hlsli"
cbuffer K : register(b0) { uint dst, w, h; float t; };
[RootSignature(ROOT)][numthreads(8, 8, 1)] void main(uint3 i : SV_DispatchThreadID) { float2 u = (i.xy + .5) / float2(w, h); float2 q = (u - float2(.5, .55)) * float2(float(w) / h, 1); float sun = smoothstep(.19, .185, length(q - float2(.25, -.2))); float hill = smoothstep(0, .004, u.y - .62 - .06 * sin(u.x * 5 + 1) - .02 * sin(u.x * 17)); float3 c = lerp(float3(.95, .55, .25), float3(.25, .35, .55), saturate(1.1 - u.y * 1.3)); c = lerp(c, float3(1, .85, .6), sun); c = lerp(c, float3(.05, .06, .035), hill); W2[dst][i.xy] = float4(c, 1); }
