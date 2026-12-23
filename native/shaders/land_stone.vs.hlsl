#include "frame.hlsli"
cbuffer Draw : register(b0) { uint tList, atList, tStones, tPoints; float3 off; float scale;
#ifdef SUN
    float4x4 sunVP; };
#else
    uint tH, spare, tSkin, tSkinN; };
#endif
#ifdef SUN
struct Out { float4 pos : SV_Position; };
#else
struct Out { float4 pos : SV_Position; float3 p : P; float3 n : N; float3 own : O; float2 uv : U; nointerpolation float4 how : H /* moss tone water layer+kind*16 */; float2 bake : B; float2 lift : L; };
float hAt(int2 i) { return T2[tH].Load(int3(clamp(i, 0, 2048), 0)).r; }
float ground(float2 p) { p = clamp(p + 1024, 0, 2047.99); int2 i = int2(p); float2 f = p - i; return lerp(lerp(hAt(i), hAt(i + int2(1, 0)), f.x), lerp(hAt(i + int2(0, 1)), hAt(i + 1), f.x), f.y); }
#endif
float3 turn(float4 q, float3 v) { float3 t = cross(q.xyz, v) * 2; return v + t * q.w + cross(q.xyz, t); }
[RootSignature(ROOT)] Out main(uint id : SV_VertexID, uint inst : SV_InstanceID) {
    uint k = BB[tList].Load(atList + inst * 4); ByteAddressBuffer S = BB[tStones]; float4 a = asfloat(S.Load4(k * 64)), q = asfloat(S.Load4(k * 64 + 16)), s = asfloat(S.Load4(k * 64 + 32)), w = asfloat(S.Load4(k * 64 + 48)); uint4 v = BB[tPoints].Load4(id * 16);
    int3 qp = int3(int(v.x << 16) >> 16, int(v.x) >> 16, int(v.y << 16) >> 16); float3 p = (float3(qp) * scale + off) * s.xyz, n = octDec(float2(int(v.y << 8) >> 24, int(v.y) >> 24) / 127.0);
#ifdef SUN
    Out o; o.pos = mul(sunVP, float4(turn(q, p) + a.xyz, 1)); return o;
#else
    Out o; o.p = turn(q, p) + a.xyz; o.n = normalize(turn(q, n / s.xyz)); o.own = p + frac(a.xzx * .37) * 7; o.uv = float2(int(v.z << 16) >> 16, int(v.z) >> 16) / 4096.0; o.how = float4(w.x, w.y, w.z, float((v.w & 15) + (v.w >> 24) * 16)); o.bake = float2((v.w >> 8) & 255, (v.w >> 16) & 255) / 255.0; o.lift = float2(o.p.y - ground(o.p.xz), w.z > .001 ? o.p.y - a.y - w.z * 2 : 9);
    o.pos = mul(viewProj, float4(o.p, 1)); return o;
#endif
}
