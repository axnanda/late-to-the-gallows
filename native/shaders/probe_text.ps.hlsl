#include "bind.hlsli"
#include "full.hlsli"
// Letters of 8 x 8 points for the measuring screen: needs nothing from the packs.
cbuffer K : register(b0) { uint grid, font, cols, rows; float2 size; uint start, spare; };
[RootSignature(ROOT)] float4 main(Full i) : SV_Target {
    float2 p = i.uv * float2(cols, rows); uint2 c = uint2(p); if (any(c >= uint2(cols, rows))) return 0; uint at = c.y * cols + c.x, w = BB[grid].Load(start + (at & ~3u)) >> (at & 3) * 8 & 255; if (w < 33 || w > 126) return 0;
    uint2 q = uint2(frac(p) * 8); uint row = BB[font].Load((w - 32) * 8 + (q.y & 4)) >> (q.y & 3) * 8; return row >> q.x & 1 ? float4(.75, .76, .72, 1) : 0;
}
