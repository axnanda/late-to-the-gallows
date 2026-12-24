#include "fx.hlsli"
#include "fx_soft.hlsli"
[RootSignature(ROOT)] SoftV main(uint v : SV_VertexID) {
    if ((v >> 2) >= BB[fxAt.z].Load(0) / 6) { SoftV no = (SoftV)0; no.pos = float4(0, 0, -1, 1); return no; }   // see fx_hard.vs
    uint idx = BB[fxRead.y].Load((v >> 2) * 4) & 8191, o = idx * 128; ByteAddressBuffer b = BB[fxRead.x]; float4 r0 = asfloat(b.Load4(o)), r1 = asfloat(b.Load4(o + 16)), r2 = asfloat(b.Load4(o + 32)); uint4 c0 = b.Load4(o + 48), c1 = b.Load4(o + 64), c2 = b.Load4(o + 80);
    float2 q = float2(v & 1, (v >> 1) & 1); SoftV s; float2 e = q * 2 - 1; float3 p = r0.xyz + (r1.xyz * e.x + r2.xyz * e.y) * r0.w * .5; if (c2.z & 512) p += ((c2.z & 255) == BOOK_THROWN ? r2.xyz : float3(0, 1, 0)) * r0.w * .455; s.pos = mul(viewProj, float4(p, 1)); s.at = float4(p, r0.w);
    if (c2.z & 256 && c2.z & 512) q.x = 1 - q.x; s.uvl = float3(q.x, 1 - q.y, f16tof32(c2.y >> 16)); s.k = float4(r1.w, r2.w, f16tof32(c2.y), asfloat(c2.w) * r0.w); s.b = uint2(c2.z & 255, c2.z & 1024 ? 1 + (c2.z >> 16) : 0);
    float4 a = f16tof32(c0), a2 = f16tof32(c0 >> 16), d = f16tof32(c1), d2 = f16tof32(c1 >> 16); float2 x = float2(f16tof32(c2.x), f16tof32(c2.x >> 16));
    s.c0 = float3(a.x, a2.x, a.y); s.c1 = float3(a2.y, a.z, a2.z); s.c2 = float3(a.w, a2.w, d.x); s.c3 = float3(d2.x, d.y, d2.y); s.c4 = float3(d.z, d2.z, d.w); s.c5 = float3(d2.w, x.x, x.y); if (c2.z & 256 && c2.z & 512) { float3 m = s.c0; s.c0 = s.c3; s.c3 = m; } s.hz = asfloat(b.Load3(o + 96)); s.sc = asfloat(b.Load4(o + 112)); return s;
}
