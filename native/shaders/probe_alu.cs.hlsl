#include "bind.hlsli"
// Pure arithmetic: 64 rounds of 4 x (float4 multiply-add) = 2048 operations per lane
cbuffer K : register(b0) { uint dst; float a, b; };
[RootSignature(ROOT)][numthreads(64, 1, 1)] void main(uint3 i : SV_DispatchThreadID) { float4 x = float4(i.xyz, 1) * a, y = x.yzwx + b, z = x.zwxy * b, w = x.wxyz - a; [unroll(64)] for (uint k = 0; k < 64; k++) { x = mad(x, a, y); y = mad(y, b, z); z = mad(z, a, w); w = mad(w, b, x); } float4 s = x + y + z + w; if (s.x == 12345.678) WB[dst].Store4((i.x & 1023) * 16, asuint(s)); }
