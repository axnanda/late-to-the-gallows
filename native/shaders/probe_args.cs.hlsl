#include "bind.hlsli"
// Writes draws and their number, as culling does. mode 0: many draws of a small mesh. mode 1: a test with a known result: draw k lights pixel k.
cbuffer K : register(b0) { uint args, count, max, live, indices, mode; };
[RootSignature(ROOT)][numthreads(64, 1, 1)] void main(uint3 i : SV_DispatchThreadID) { uint k = i.x; if (k >= max) return; if (k == 0) WB[count].Store(0, live); WB[args].Store4(k * 24, uint4(k, indices, 1, 0)); WB[args].Store2(k * 24 + 16, uint2(0, 0)); }
