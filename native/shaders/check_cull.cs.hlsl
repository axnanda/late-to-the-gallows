#include "cull.hlsli"
[RootSignature(ROOT)][numthreads(64, 1, 1)] void main(uint3 i : SV_DispatchThreadID) { W2[count.y][i.xy] = ballHidden(float3(i), 1) ? 1 : 0; }
