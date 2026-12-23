// Haze, step 2: added up from the eye outwards, so that one read gives the haze in front of any point. Energy is kept (Hillaire 2015: the light of a slice is integrated over its own swallowing).
#include "ambient.hlsli"
cbuffer K : register(b0) { uint to; uint from; };
[RootSignature(ROOT)][numthreads(8, 8, 1)] void main(uint3 id : SV_DispatchThreadID) {
    SkyInfo s = skyInfo(); float2 uv = (id.xy + .5) / s.hazeN.xy; float3 v = worldAt(uv, lens.x) - eye.xyz; float slant = length(v); /* v ends one metre in front */ float3 L = 0; float T = 1, z0 = 0;
    for (uint k = 0; k < s.hazeN.z; k++) { float z = s.haze.z * exp((k + 1.0) / s.hazeN.z * s.haze.w), dt = (z - z0) * slant; z0 = z; float4 c = T3[from].Load(int4(id.xy, k, 0)); float e = max(c.a, 1e-7), t = exp(-e * dt); L += T * c.rgb / e * (1 - t); T *= t; W3[to][uint3(id.xy, k)] = float4(L, T); }
}
