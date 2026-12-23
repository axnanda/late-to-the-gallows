// The fastest motion in and round every 32 x 32 inner pixels, for the streaks of the open shutter: 144 reads a tile, 3,600 tiles.
#include "post.hlsli"
cbuffer K : register(b0) { uint dst; };
[RootSignature(ROOT)][numthreads(8, 8, 1)] void main(uint3 id : SV_DispatchThreadID) { int2 S = int2(inS.xy); if (any(int2(id.xy) * 32 >= S)) return; float2 m = 0; float l = 0; [loop] for (int y = -4; y < 8; y++) [loop] for (int x = -4; x < 8; x++) { float2 v = T2[tC.x].Load(int3(clamp(int2(id.xy) * 32 + int2(x, y) * 8 + 4, 0, S - 1), 0)).xy; float2 a = v * float2(cam.w, 1); float q = dot(a, a); if (q > l) { l = q; m = v; } } W2[dst][id.xy] = float4(m, 0, 0); }
