// Takes the grain out of the corners: 16 neighbours that lie on the same surface (4 + 4 gathers). The rest is averaged over time by post.
#include "frame.hlsli"
cbuffer K : register(b0) { uint src, metres, dst; };
[RootSignature(ROOT)][numthreads(8, 8, 1)] void main(uint3 id : SV_DispatchThreadID) {
    if (any(id.xy >= uint2(size.xy))) return; Texture2D<float4> a = T2[src], t = T2[metres]; int2 p = id.xy, m = int2(size.xy) - 1; float z = t[p].x, c = a[p].x; if (z > 900) { W2[dst][p] = c; return; }
    float l = t[max(p - int2(1, 0), 0)].x, r = t[min(p + int2(1, 0), m)].x, u = t[max(p - int2(0, 1), 0)].x, d = t[min(p + int2(0, 1), m)].x; float2 s = float2(abs(r - z) < abs(z - l) ? r - z : z - l, abs(d - z) < abs(z - u) ? d - z : z - u); s = clamp(s, -z * .1, z * .1); float k = 1 / (.006 * z + .5 * (abs(s.x) + abs(s.y)) + .004), sum = c * 1.5, n = 1.5;
    static const int2 o[4] = { int2(-1, -1), int2(1, -1), int2(-1, 1), int2(1, 1) }; int turn = count.x & 1;                                                              // 4 x 4 texels that change sides from picture to picture
    for (uint i = 0; i < 4; i++) { int2 b = p + o[i] - (turn ? 1 : 0); float2 uv = (float2(b) + 1) / full.xy; float4 za = t.GatherRed(sPoint, uv), va = a.GatherRed(sPoint, uv); float4 dx = float4(0, 1, 1, 0) + b.x - p.x, dy = float4(1, 1, 0, 0) + b.y - p.y; float4 w = saturate(1 - abs(za - (z + s.x * dx + s.y * dy)) * k); sum += dot(va, w); n += dot(w, 1); }
    W2[dst][p] = sum / n;
}
