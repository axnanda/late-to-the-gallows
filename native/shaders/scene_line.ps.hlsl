#include "frame.hlsli"
cbuffer K : register(b0) { uint src, at, depthTex, pad; float w, h; };
struct Ln { float4 pos : SV_Position; float4 col : A; float z : B; };
[RootSignature(ROOT)] float4 main(Ln i) : SV_Target { float a = i.col.a; if (depthTex) { float d = T2[depthTex].Load(int3(i.pos.xy / float2(w, h) * size.xy, 0)).x; if (viewZ(d) < i.z * .99) a *= .2; } return float4(i.col.rgb, a); }   // behind things: faint
