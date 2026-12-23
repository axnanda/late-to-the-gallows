#include "ui.hlsli"
float4 col(uint c) { return float4(c & 255, (c >> 8) & 255, (c >> 16) & 255, c >> 24) / 255.0; }
[RootSignature(ROOT)] QV main(uint v : SV_VertexID) {
    static const float2 corner[6] = {float2(0, 0), float2(1, 0), float2(0, 1), float2(0, 1), float2(1, 0), float2(1, 1)}; uint a = at + v / 6 * 64; float2 k = corner[v % 6]; ByteAddressBuffer b = BB[list]; QV o; Q q;
    q.box = asfloat(b.Load4(a)); q.uv = asfloat(b.Load4(a + 16)); uint4 e = b.Load4(a + 32), f = b.Load4(a + 48); q.c0 = col(e.x); q.c1 = col(e.y); q.kt = e.z; q.p = asfloat(uint3(e.w, f.xy)); uint kind = e.z >> 24; float2 p;
    if (kind == 4) { float2 d = q.box.zw - q.box.xy; float l = max(length(d), 1e-4); d /= l; float2 s = float2(-d.y, d.x); float w = q.p.x + 1; p = lerp(q.box.xy - d * w, q.box.zw + d * w, k.x) + s * w * (k.y * 2 - 1); }
    else { float g = kind == 6 ? q.p.y * 2.5 : 1; p = lerp(q.box.xy - g, q.box.xy + q.box.zw + g, k); }
    q.pos = float4(p * toClip * float2(1, -1) + float2(-1, 1), 0, 1); float4 cl = float4(f.z & 0xffff, f.z >> 16, f.w & 0xffff, f.w >> 16); o.cut = float4(p - cl.xy, cl.zw - p); o.q = q; return o;
}
