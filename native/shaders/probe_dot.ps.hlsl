#include "bind.hlsli"
struct O { float4 pos : SV_Position; nointerpolation uint k : K; };
[RootSignature(ROOT)] float4 main(O i) : SV_Target { return float4((i.k & 255) / 255., (i.k >> 8) / 255., 1, 1); }
