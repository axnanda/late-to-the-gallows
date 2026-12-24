// Ray tracing in software, step 1: from every pixel of half size one ray goes out at random over its half ball, as light arrives (more often from straight above the surface). First a few metres through the depth picture, where the colour
// is known exactly, then cell by cell through the box model of the world (ambient.hlsli traceWorld), then the sky. What it meets is lit by the sun maps, the sky and the bounce already known there. rays_calm and rays_blur make a calm picture of it.
// Result: nits exposed that this one ray brings; the mean over many of them times the base colour is all the light that does not come straight from sun and lamps: corners, coloured bounce, blue shade, the glow of a sunlit floor under a roof.
// Per ray: 8 + 4 reads of depth, 1 of the last picture, 5 to 15 cells of 1 to 2 reads, up to 9 far steps of 2, then sun map 1, paint 1, grid 2 to 4, sky 3.
#include "mirror.hlsli"
cbuffer K : register(b0) { float2 n; uint metres, normal, dst; };
[RootSignature(ROOT)][numthreads(8, 8, 1)] void main(uint3 id : SV_DispatchThreadID) {
    if (any(id.xy >= uint2(n))) return; uint2 at = min(id.xy * 2 + uint2(count.x & 1, count.x >> 1 & 1), uint2(size.xy) - 1); float z = T2[metres].Load(int3(at, 0)).x; if (z > 250) { W2[dst][id.xy] = 0; return; }
    float2 uv = (at + .5) * size.zw; float3 p = worldAt(uv, lens.x / z), v = normalize(eye.xyz - p); float4 g = T2[normal][at], r = blue(id.xy); float3 nn = octDec(g.xy * 2 - 1); if (uint(g.a * 3 + .5) == 1 && dot(nn, v) < 0) nn = -nn;
    float y = r.x * 2 - 1, a = r.y * 2 * PI, sn, cs; sincos(a, sn, cs); float k = sqrt(saturate(1 - y * y)); float3 d = nn * 1.001 + float3(k * cs, y, k * sn); d = normalize(d);
    float far = 0, side = 0; float4 m = z < 90 ? screenHit(p + nn * (.004 + z * .0015), d, r.z, z < 30 ? 8 : 5, clamp(z * .12, .7, 6), far) : 0; float3 L = m.rgb;
    if (m.a < 1) { float3 w = traceWorld(p + nn * .3, d, r.zwx, z < 60 ? 30 : 14, side); if (side > 9999) w *= skyGives(); L = lerp(w, L, m.a); far = lerp(side + .3, far, m.a); }
    float b = lum(L); L *= min(1, 10 / max(b, 1e-4)); if (any((asuint(L) & 0x7f800000) == 0x7f800000)) L = 0; W2[dst][id.xy] = float4(L, min(far, 1000));
}
