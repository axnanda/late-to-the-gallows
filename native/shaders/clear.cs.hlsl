#include "bind.hlsli"
cbuffer K : register(b0) { uint uav, words, value, pad; };
[RootSignature(ROOT)][numthreads(256, 1, 1)] void main(uint3 i : SV_DispatchThreadID, uint3 g : SV_GroupID) { if (i.x < words) WB[uav].Store(i.x * 4, value); }
