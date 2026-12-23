// Half size picture with, in alpha, how far out of focus each point is, in pixels of 1080: above 0 nearer than the focus (gun, hands, frame of the sights), below 0 behind it (photographs only). Runs only while something is held near the eye, or for a photograph.
#include "post.hlsli"
cbuffer K : register(b0) { uint dst; float behind; float2 size; };
[RootSignature(ROOT)][numthreads(8, 8, 1)] void main(uint3 id : SV_DispatchThreadID) { if (any(id.xy >= uint2(size))) return; float2 uv = (id.xy + .5) / size; float4 g = T2[tA.y].GatherRed(sClamp, inUv(uv + jit.xy)); float d = max(max(g.x, g.y), max(g.z, g.w)), r = 1 / zOf(d) - blur.w; r = r > 0 ? min(r * blur.z, 16) : max(r * behind, -16); W2[dst][id.xy] = float4(unsquash(T2[tC.w].SampleLevel(sClamp, uv, 0).rgb), abs(r) > .4 ? r : 0); }
