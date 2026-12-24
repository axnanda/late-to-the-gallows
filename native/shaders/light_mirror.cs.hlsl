// Mirrors of what is smooth but not sharp (wet boards, tin, glazed and painted things in rain), half the size: a mirror costs up to 18 reads of the depth and a ray of up to 41 steps through the box model, some 100 reads in all.
// What is a little rough shows no sharp picture anyway, so one pixel in four is enough: which one changes from picture to picture (as in light_near), and the upscaler puts them together. What is smoother than
// .12 (paint, tin, puddles) first looks into the picture itself pixel by pixel in light_shade (unless the chip is short of time, fineness()) and takes from here only what the picture does not hold.
// Result: rgb nits exposed, a = metres along the view, 0 = nothing was asked here.
#include "light.hlsli"
#include "mirror.hlsli"
cbuffer K : register(b0) { uint depth, normal, misc, dst; float2 n; float least, most; };   // roughness from .. to
[RootSignature(ROOT)][numthreads(8, 8, 1)] void main(uint3 id : SV_DispatchThreadID) {
    if (any(id.xy >= uint2(n))) return; uint2 at = min(id.xy * 2 + uint2(count.x & 1, count.x >> 1 & 1), uint2(size.xy) - 1); float4 r = 0; float d = T2[depth][at].x, z = viewZ(d);
    if (d > 0 && z < 160) { float4 g = T2[normal][at]; float4 w = T2[misc][at]; float rough = filmRough(g.b, w.b, w.r); if (rough >= least && rough <= most) { float3 p = worldAt((at + .5) * size.zw, d), nn = octDec(g.xy * 2 - 1); r = float4(min(mirrorAll(p, nn, reflect(normalize(p - eye.xyz), nn), ign(id.xy)), 60000), z); if (any((asuint(r.rgb) & 0x7f800000) == 0x7f800000)) r = 0; } }
    W2[dst][id.xy] = r;
}
