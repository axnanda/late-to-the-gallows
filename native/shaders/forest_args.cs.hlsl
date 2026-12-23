// Rows of indirect draws of all views. step 0: write them empty from the pattern; step 1: no list is longer than its room, and the leaves get the count of their trunks.
#include "bind.hlsli"
cbuffer K : register(b0) { uint rows, pattern, at, count, stride, step_, caps; };
[RootSignature(ROOT)] [numthreads(64, 1, 1)] void main(uint3 id : SV_DispatchThreadID) { uint i = id.x; if (i >= count) return; uint o = i * 24;
    if (step_ == 0) { WB[rows].Store4(o, BB[pattern].Load4(at + o)); WB[rows].Store2(o + 16, BB[pattern].Load2(at + o + 16)); return; }
    uint v = i / stride, r = i % stride; if (r >= 175) return; uint n = min(WB[rows].Load(o + 8), BB[caps].Load(r * 8 + 4)); WB[rows].Store(o + 8, n); if (r < 174) WB[rows].Store((v * stride + 175 + r) * 24 + 8, n); }
