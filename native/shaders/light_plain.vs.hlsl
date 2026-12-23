// Test ground and grey boxes, until the land and the farm draw themselves (and with --plain).
#include "frame.hlsli"
cbuffer K : register(b0) { float4x4 m; float ground; uint shadowPass; };
struct V { float4 pos : SV_Position; float3 w : W; nointerpolation float3 n : N; nointerpolation uint id : I; };
[RootSignature(ROOT)] V main(uint vid : SV_VertexID, uint inst : SV_InstanceID) {
    static const float2 q[6] = { float2(-1, -1), float2(-1, 1), float2(1, 1), float2(-1, -1), float2(1, 1), float2(1, -1) }; V o; float2 a = q[vid % 6]; float3 p, n;
    if (inst == 0) { p = float3(a.x * 1024, ground, a.y * 1024); n = float3(0, 1, 0); if (vid >= 6) p = 0; }
    else { uint f = vid / 6; float s = f & 1 ? 1 : -1; uint ax = f >> 1; float3 l; if (ax == 0) l = float3(s, a.x * s, -a.y); else if (ax == 1) l = float3(a.x * s, s, a.y); else l = float3(a.x * s, -a.y, s); n = ax == 0 ? float3(s, 0, 0) : ax == 1 ? float3(0, s, 0) : float3(0, 0, s);
        uint k = inst * 77; float2 c = floor(eye.xz / 60) * 60 + float2(h01(k), h01(k + 1)) * 160 - 80; float3 h = float3(.3 + 2 * sq(h01(k + 2)), .4 + 5 * sq(sq(h01(k + 3))), .3 + 2 * sq(h01(k + 4))); if (inst % 3 == 0) h = float3(.12, 4 + 5 * h01(k + 5), .12); float t = h01(k + 6) * 6.28; float2 r; sincos(t, r.x, r.y); p = l * h; p.xz = float2(p.x * r.y - p.z * r.x, p.x * r.x + p.z * r.y); n.xz = float2(n.x * r.y - n.z * r.x, n.x * r.x + n.z * r.y); p += float3(c.x, ground + h.y, c.y); }
    o.w = p; o.n = n; o.id = inst; o.pos = mul(m, float4(p, 1)); return o; }
