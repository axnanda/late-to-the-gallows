// Writes rows that changed into their places: numbers at b0.y, rows at b0.z of this picture's passing memory.
#include "bind.hlsli"
cbuffer K : register(b0) { uint src, at, data, count, dst, stride /* bytes, a multiple of 16 */; };
[RootSignature(ROOT)][numthreads(64, 1, 1)] void main(uint i : SV_DispatchThreadID) { if (i >= count) return; uint to = BB[src].Load(at + i * 4) * stride; for (uint k = 0; k < stride; k += 16) WB[dst].Store4(to + k, BB[src].Load4(data + i * stride + k)); }
