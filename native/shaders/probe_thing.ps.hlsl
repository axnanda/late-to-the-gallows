#include "bind.hlsli"
// What a leaf costs: a picture with holes, four targets
cbuffer K : register(b0) { uint tex; float aspect; float big; uint mode; };
struct O { float4 pos : SV_Position; float3 n : N; float2 uv : UV; float4 was : WAS; float4 now : NOW; };
struct T { float4 color : SV_Target0, normal : SV_Target1, misc : SV_Target2; float2 motion : SV_Target3; };
[RootSignature(ROOT)] T main(O i) { T t; float4 c = tex ? T2[tex].Sample(sWrap, i.uv) : float4(.3, .3, .25, 1); if (mode) clip(c.a - .5); float3 n = normalize(i.n); t.color = float4(sqrt(c.rgb), 1); t.normal = float4(n.xz * .5 + .5, .7, .33); t.misc = float4(0, .4, 0, .1); t.motion = (i.was.xy / i.was.w - i.now.xy / i.now.w) * float2(.5, -.5); return t; }
