// Keeps the shared files honest: compiles if frame.hlsli and mesh.hlsli are sound. Never run.
#include "mesh.hlsli"
[RootSignature(ROOT)][numthreads(8, 8, 1)] void main(uint3 i : SV_DispatchThreadID) { Vtx v = vertexAt(i.x); Mat m = materialAt(i.y); float3 w = worldAt(i.xy * size.zw, T2[tabD.z][i.xy].x); W2[count.y][i.xy] = float4(v.n + unpackNormal(v.uv) + w + vnoise(v.uv) + blue(i.xy).x + ign(i.xy), m.rough + tabF.x + sunMat[1][0].x); }
