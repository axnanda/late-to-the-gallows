// What a wet or smooth surface shows of the picture itself: a cheap march through the depth in metres, colour from the last lit picture. For the lighting pass, water and puddles.
//   float3 c = mirrorAll(p, n, d, ign(px));    the whole answer, with trees, walls and hills that are not in the picture. Or only the picture:
//   float4 m = screenMirror(p, d, ign(px), 16, 80);  colour = lerp(skyRadiance(d), m.rgb, m.a)          p: world (a little above the surface), d: direction, rgb pre-exposed, a = how sure
#ifndef MIRROR_HLSLI
#define MIRROR_HLSLI
#include "ambient.hlsli"
float4 screenHit(float3 p, float3 d, float noise, uint steps, float reach, out float far /* metres to what it met */) {
    far = 0; if (tabD.w == 0) return 0; if (fineness() < 2) steps = (steps + 1) >> 1; float4 h0 = mul(viewProj, float4(p, 1)), h1 = mul(viewProj, float4(p + d * reach, 1)); if (h0.w <= lens.x) return 0; float nearW = lens.x * 1.5; if (h1.w < nearW) { reach *= (h0.w - nearW) / (h0.w - h1.w); h1 = mul(viewProj, float4(p + d * reach, 1)); }
    float3 a = float3(toUv(h0), h0.z / h0.w), b = float3(toUv(h1), h1.z / h1.w), s = b - a; float2 e = select(s.xy > 0, 1 - a.xy, -a.xy) / select(abs(s.xy) < 1e-6, 1e-6, s.xy); float end = saturate(min(e.x, e.y)); s *= end; if (length(s.xy * size.xy) < 3) return 0;   // z/w is straight on the screen, so the ray is too
    Texture2D<float4> t = T2[tabG.x]; uint2 top = uint2(size.xy) - 1; float before = 0, zBefore = lens.x / a.z;
    for (uint i = 0; i < steps; i++) {
        float k = (i + noise + .15) / steps; k *= lerp(k, 1, .35); float3 q = a + s * k; float zr = lens.x / max(q.z, 1e-7); uint m = i < steps / 4 ? 0 : i < steps / 2 ? 1 : 2; float z = t.Load(int3(min(uint2(q.xy * size.xy), top) >> m, m)).x;
        if (z < zr && z > min(zr, zBefore) - (.12 + .04 * zr)) {
            float lo = before, hi = k; for (uint j = 0; j < 4; j++) { float c = (lo + hi) * .5; float3 r = a + s * c; if (t.Load(int3(min(uint2(r.xy * size.xy), top), 0)).x < lens.x / max(r.z, 1e-7)) hi = c; else lo = c; }
            q = a + s * hi; float3 w = worldAt(q.xy, q.z); far = length(w - p); float4 o = mul(prevViewProj, float4(w, 1)); float2 u = toUv(o); if (o.w <= 0 || any(u <= 0) || any(u >= 1)) return 0; float2 edge = saturate(min(u, 1 - u) * 12);
            return float4(T2[tabD.w].SampleLevel(sClamp, texUvPrev(u), 0).rgb * (light.x / max(light.y, 1e-9)), edge.x * edge.y);
        }
        before = k; zBefore = zr;
    }
    return 0;
}
float4 screenMirror(float3 p, float3 d, float noise, uint steps, float reach) { float far; return screenHit(p, d, noise, steps, reach, far); }
// Everything a mirror can show, nits exposed: the picture itself, then the box model of the world, then the sky. p: on the surface, n: its normal, d: mirror direction. Up to 14 + 4 reads of depth, 21 steps through the boxes: call it for what is smooth only
float3 mirrorAll(float3 p, float3 n, float3 d, float noise) { float z = max(dot(p - eye.xyz, -view[2].xyz), .1); float4 m = z < 160 ? screenMirror(p + n * (.01 + z * .0006), d, noise, z < 45 ? 14 : 7 /* wet ground far away: the same length in half the reads */, 60) : 0; return m.a >= 1 ? m.rgb : lerp(mirrorFar(p + n * .05, d, noise), m.rgb, m.a); }
#endif
