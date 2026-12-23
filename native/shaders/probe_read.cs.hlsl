#include "bind.hlsli"
// The question that the driver answers both ways: can a compute shader read back what lies in a texture that it may write?
cbuffer K : register(b0) { uint tex, dst, at; };
[RootSignature(ROOT)][numthreads(1, 1, 1)] void main() { WB[dst].Store4(at, asuint(W2[tex][uint2(3, 3)])); }
