// Which objects does each view see, and how fine: one lane per object, one row of groups per view. The visible ones are written into the list of every part they are made of.
#include "scene_cull.hlsli"
#include "cull.hlsli"
bool hidden(float4 r0, float4 r1, float4 r2, float3 mid, float3 h) { float3 c = float3(dot(r0, float4(mid, 1)), dot(r1, float4(mid, 1)), dot(r2, float4(mid, 1))), e = float3(dot(abs(r0.xyz), h), dot(abs(r1.xyz), h), dot(abs(r2.xyz), h)); return boxHidden(c - e, c + e); }   // was its box behind everything in the last picture, at the place where it was then?
[RootSignature(ROOT)][numthreads(64, 1, 1)] void main(uint3 g : SV_GroupID, uint l : SV_GroupIndex) {
    uint o = g.x * 64 + l, v = g.y; if (o >= count.y) return; ByteAddressBuffer O = BB[kObjects]; uint a = o * 128; uint2 mf = O.Load2(a + 96); uint must = views[v].must, bits = views[v].bits; if ((mf.y & must) != must || (mf.y & views[v].mustNot)) return;
    float4 r0 = asfloat(O.Load4(a)), r1 = asfloat(O.Load4(a + 16)), r2 = asfloat(O.Load4(a + 32)); ByteAddressBuffer M = BB[kModels]; uint m = mf.x * 128; float4 ball = asfloat(M.Load4(m)), lo = asfloat(M.Load4(m + 16)), hi = asfloat(M.Load4(m + 32));
    float3 s2 = r0.xyz * r0.xyz + r1.xyz * r1.xyz + r2.xyz * r2.xyz; float s = sqrt(max(s2.x, max(s2.y, s2.z))), r = ball.w * s * hi.w; float4 q = float4(ball.xyz, 1); float3 c = float3(dot(r0, q), dot(r1, q), dot(r2, q));
    if (!(bits & 4) && !(mf.y & 16)) { [unroll] for (int k = 0; k < 6; k++) if (dot(views[v].plane[k].xyz, c) + views[v].plane[k].w < -r) return; }
    float per = bits & 1 ? views[v].eye.w : views[v].eye.w / max(length(c - views[v].eye.xyz) - r, .05); if (r * 2 * per < views[v].smallest && !(bits & 4)) return;
    if ((bits & 2) && !(mf.y & 16)) { float4 q0 = asfloat(O.Load4(a + 48)), q1 = asfloat(O.Load4(a + 64)), q2 = asfloat(O.Load4(a + 80)); float3 mid = (lo.xyz + hi.xyz) * .5, half_ = (hi.xyz - lo.xyz) * .5 * hi.w; if (hidden(q0, q1, q2, mid, half_)) return; }
    uint n = asuint(lo.w), use = 0; for (uint i = 1; i < n; i++) if (asfloat(M.Load(m + 48 + i * 8 + 4)) * s * per <= views[v].fine) use = i; uint pc = M.Load(m + 48 + use * 8), p = pc & 0xfffff, pn = pc >> 20;
    for (uint j = 0; j < pn; j++, p++) { uint at; WB[kCounters].InterlockedAdd((v * MAX_PARTS + p) * 4, 1, at); at += BB[kParts].Load(p * 32 + 16); if (at < MAX_LIST) WB[kList].Store((v * MAX_LIST + at) * 4, o | p << 15); }
}
