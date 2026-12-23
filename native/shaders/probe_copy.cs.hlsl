#include "bind.hlsli"
// Memory: read and written by the chip, 4 x 16 bytes per lane
cbuffer K : register(b0) { uint src, dst, bytes; };
[RootSignature(ROOT)][numthreads(64, 1, 1)] void main(uint3 i : SV_DispatchThreadID) { uint a = (i.y * 65536 + i.x) * 64; if (a + 64 > bytes) return; for (uint k = 0; k < 64; k += 16) WB[dst].Store4(a + k, BB[src].Load4(a + k)); }
