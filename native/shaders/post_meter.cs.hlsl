// The meter: 64 x 36 places of the picture, 64 samples each. Counts how often each brightness occurs (128 counters over 32 stops) and, per place, the mean light of each stop (light grid for local exposure). Also burns afterimages into the eye.
// Colour of the light: what a dull surface sends back divided by its own colour (g-buffer) is the light on it. The eye and every camera get used to the mean of that (post_eye.cs).
// Ideas: histogram exposure and bilateral grid as in Unreal's documentation of local exposure; Chen, Paris, Durand 2007.
#include "post.hlsli"
cbuffer K : register(b0) { uint src, oGrid, oBuf, oAfter, oldAfter, oWide; float cab; };
groupshared uint gH[BINS], gS[32], gN[32], gSmoke, gMax, gWhite[3]; groupshared float gL[64];
[RootSignature(ROOT)][numthreads(8, 8, 1)] void main(uint3 id : SV_DispatchThreadID, uint3 g : SV_GroupID, uint i : SV_GroupIndex) {
    gH[i] = gH[i + 64] = 0; if (i < 32) gS[i] = gN[i] = 0; if (i == 0) gSmoke = gMax = gWhite[0] = gWhite[1] = gWhite[2] = 0; GroupMemoryBarrierWithGroupSync();
    float2 uv = (id.xy + .5) / (CELLS.xy * 8); float3 c = T2[src].SampleLevel(sClamp, uv, 0).rgb; float s = log2(max(lum(c), 1e-7) / expo.x), z = binOf(s), k = z * CELLS.z - .5; int a = clamp(int(floor(k)), 0, 30); float f = saturate(k - a); uint v = uint((s + 32) * 64);
    // the middle counts more, and the ground more than the sky: one looks at the ground
    float2 q = uv - float2(.5, .56); uint w = uint(16 * exp(-dot(q, q) * 3.2) * (uv.y < .38 ? .55 : 1) * (cab < 1 && T2[tA.y].SampleLevel(sPoint, inUv(uv), 0).x > .022 ? cab : 1) + .5);   // .022: nearer than 1.8 m
    InterlockedAdd(gH[uint(z * BINS)], w);
    uint wa = uint((1 - f) * 64 + .5), wb = 64 - wa; InterlockedAdd(gS[a], (v * wa) >> 6); InterlockedAdd(gN[a], wa); InterlockedAdd(gS[a + 1], (v * wb) >> 6); InterlockedAdd(gN[a + 1], wb);
    RWByteAddressBuffer B = WB[oBuf]; float2 iu = inUv(uv); if (w && T2[tA.y].SampleLevel(sPoint, iu, 0).x > 0) { float3 a = T2[tB.x].SampleLevel(sPoint, iu, 0).rgb, e = c / (a * a + .02) / expo.x; float lo = min(a.r, min(a.g, a.b)); // not the sky, not metal, not what is nearly black
        if (lo > .12 && T2[tA.w].SampleLevel(sPoint, iu, 0).r < .4 && min(e.r, min(e.g, e.b)) > 1e-6) { uint n = uint(w * 4 * clamp(sqrt(lum(c) / expo.x * exp2(asfloat(B.Load(EYE_NOW)))), .1, 1.4)); uint2 r = uint2((clamp(log2(e.rb / e.g), -3.9, 3.9) + 4) * 64);
            InterlockedAdd(gWhite[0], n); InterlockedAdd(gWhite[1], n * r.x); InterlockedAdd(gWhite[2], n * r.y); } }
    float smoke = T2[tA.x].SampleLevel(sPoint, iu, 0).a; InterlockedAdd(gSmoke, smoke > .5 ? 1 : 0); gL[i] = s; GroupMemoryBarrierWithGroupSync();
    if (i == 0 && gWhite[0]) { B.InterlockedAdd(EYE_WHITE_N, gWhite[0] >> 4); B.InterlockedAdd(EYE_WHITE_R, gWhite[1] >> 4); B.InterlockedAdd(EYE_WHITE_B, gWhite[2] >> 4); }
    [unroll] for (uint j = 0; j < 2; j++) { uint b = i + j * 64, n = gH[b]; if (n) B.InterlockedAdd(HISTO + b * 4, n); }
    if (i < 32) W3[oGrid][uint3(g.xy, i)] = float4(gN[i] ? (gS[i] / 64.0) : 0, gN[i] / 64.0, 0, 0);
    if (i == 0) { float m = 0; for (uint e = 0; e < 64; e++) m += gL[e]; W2[oWide][g.xy] = m / 64; }
    if (i == 0 && gSmoke) B.InterlockedAdd(EYE_SMOKE, gSmoke);
    if (i < 4) { // four afterimage points in each place: what is far brighter than the eye is used to leaves a mark that fades in seconds
        uint2 o = uint2(i & 1, i >> 1); float m = 0; for (uint y = 0; y < 4; y++) for (uint x = 0; x < 4; x++) m += exp2(clamp(gL[(o.y * 4 + y) * 8 + o.x * 4 + x], -14, 18)); m /= 16; float used = asfloat(B.Load(EYE_NOW)), over = m * exp2(used), hit = saturate((log2(max(over, 1e-6)) - 4.5) * .22) * eye.w * expo.z * 9;
        uint2 p = g.xy * 2 + o; float old = expo.w > .5 ? 0 : T2[oldAfter].Load(int3(p, 0)).x; old *= exp(-expo.z * .42); old = max(old - expo.z * .01, 0); float now = saturate(old + hit * (1 - old)); W2[oAfter][p] = now; B.InterlockedMax(EYE_BLEACH, uint(now * 1000)); } }
