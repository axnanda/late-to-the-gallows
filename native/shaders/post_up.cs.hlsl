// The way back up: each finer step is mixed with the wider one below it, never added, so no light is made.
#include "post.hlsli"
cbuffer K : register(b0) { uint fine, wide, dst; float share; float2 px, size; };
[RootSignature(ROOT)][numthreads(8, 8, 1)] void main(uint3 id : SV_DispatchThreadID) { if (any(id.xy >= uint2(size))) return; Texture2D<float4> s = T2[wide]; float2 uv = (id.xy + .5) / size; float3 r = s.SampleLevel(sClamp, uv, 0).rgb * 4;
    [unroll] for (int i = 0; i < 4; i++) { float2 d = float2(i & 1, i >> 1) * 2 - 1; r += s.SampleLevel(sClamp, uv + d * px, 0).rgb + 2 * s.SampleLevel(sClamp, uv + (i < 2 ? float2(d.x, 0) : float2(0, d.x)) * px, 0).rgb; }
    W2[dst][id.xy] = float4(near11(lerp(T2[fine].Load(int3(id.xy, 0)).rgb, r / 16, share)), 1); }
