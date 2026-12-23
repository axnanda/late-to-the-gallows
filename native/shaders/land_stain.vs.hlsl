#include "bind.hlsli"
cbuffer Draw : register(b0) { uint tList, at, tNoise, pad; };
struct Out { float4 pos : SV_Position; float2 q : Q; nointerpolation float2 how : H; };
[RootSignature(ROOT)] Out main(uint id : SV_VertexID, uint n : SV_InstanceID) {
    float4 a = asfloat(BB[tList].Load4(at + n * 32)), b = asfloat(BB[tList].Load4(at + n * 32 + 16)); static const float2 C[6] = {{-1, -1}, {1, -1}, {-1, 1}, {-1, 1}, {1, -1}, {1, 1}}; float2 q = C[id] * 1.5; float s, c; sincos(a.w, s, c); float2 stretch = b.x == 4 ? float2(.42, 1) : b.x == 3 ? float2(.8, 1.2) : 1, w = q * stretch * a.z; w = float2(w.x * c + w.y * s, -w.x * s + w.y * c) + a.xy;
    Out o; o.pos = float4(w * float2(2, -2) + float2(-1, 1), .5, 1); o.q = q; o.how = b.xy; return o;
}
