#include "fx.hlsli"
#include "fx_hard.hlsli"
[RootSignature(ROOT)] HardV main(uint v : SV_VertexID) { uint o = (v >> 2) * 64; ByteAddressBuffer b = BB[fxRead.z]; float4 a = asfloat(b.Load4(o)), x = asfloat(b.Load4(o + 16)), y = asfloat(b.Load4(o + 32)), c = asfloat(b.Load4(o + 48)); float2 q = float2(v & 1, (v >> 1) & 1) * 2 - 1; HardV h; h.pos = mul(viewProj, float4(a.xyz + x.xyz * q.x + y.xyz * q.y, 1)); h.uv = q; h.c = float4(c.rgb, x.w); h.s = uint2(asuint(a.w) & 255, asuint(a.w) >> 16); return h; }
