// What cannot be seen need not be drawn: the tests every culling shader shares. The depth pyramid (tabD.z, R32F) holds the FARTHEST depth of the last picture: a texel of step m covers exactly 2^(m+1) x 2^(m+1) pixels, so texel = pixel >> (m+1), whatever the inner size is.
#ifndef CULL_HLSLI
#define CULL_HLSLI
#include "frame.hlsli"
#define PYRAMID_STEPS 8
bool ballInside(float4 planes[6], float3 p, float r) { for (uint i = 0; i < 6; i++) if (dot(planes[i].xyz, p) + planes[i].w < -r) return false; return true; }
// true only if the box was surely behind something in the last picture. Never true for what crosses the plane of the eye, and never when there is no last picture (more.w = 0).
bool boxHidden(float3 lo, float3 hi) {
    if (more.w == 0) return false; float2 a = 1e9, b = -1e9; float z = 0;
    for (uint i = 0; i < 8; i++) { float4 p = mul(prevViewProj, float4(i & 1 ? hi.x : lo.x, i & 2 ? hi.y : lo.y, i & 4 ? hi.z : lo.z, 1)); if (p.w <= lens.x * 1.5) return false; float2 u = toUv(p); a = min(a, u); b = max(b, u); z = max(z, p.z / p.w); }
    float2 was = fullPrev.xy * fullPrev.zw; a = clamp(a * was - 1, 0, was - 1); b = clamp(b * was + 1, 0, was - 1); if (any(b <= a)) return false;           // outside the last picture: nothing is known
    float n = max(b.x - a.x, b.y - a.y); uint m = clamp(int(ceil(log2(max(n, 1)))) - 1, 0, PYRAMID_STEPS); if (m >= PYRAMID_STEPS) return false; Texture2D<float4> t = T2[tabD.z]; uint2 i0 = uint2(a) >> (m + 1), i1 = uint2(b) >> (m + 1);
    float f = min(min(t.Load(int3(i0, m)).x, t.Load(int3(i1, m)).x), min(t.Load(int3(i0.x, i1.y, m)).x, t.Load(int3(i1.x, i0.y, m)).x)); return z < f;
}
bool ballHidden(float3 p, float r) { return boxHidden(p - r, p + r); }
#endif
