#define SUN
#include "forest_far.hlsli"
// The same clumps are gone here as in the picture (forest_far.ps): before, the shade of a tree jumped from bare to full where its far picture took over
[RootSignature(ROOT)] void main(FarOut i) {
    float2 uv = i.mix_.x > .5 ? i.uv.zw : i.uv.xy; float4 a = T2[texB.x].Sample(sClamp, uv); float2 at = float2(i.mix_.z * 6.5, frac(uv.y * 16) * 15) + i.keep.y * float2(311, 173); float rest = saturate((vnoise(at) - .5) * 1.5 + .5); bool ever = i.keep.x >= 2;
    float lost = ever ? (rest < .03 + .30 * sq(i.keep.x - 2)) : smoothstep(-.05, .05, rest - i.keep.x); if (a.a * (1 - lost * (ever ? .60 : .30 + .40 * leafy(a.rgb))) < farCut(i.mix_.y)) discard; }
