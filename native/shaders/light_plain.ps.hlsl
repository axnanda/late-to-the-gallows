#include "frame.hlsli"
struct V { float4 pos : SV_Position; float3 w : W; nointerpolation float3 n : N; nointerpolation uint id : I; };
[RootSignature(ROOT)] GOut main(V i) { Surf s = (Surf)0; float a = vnoise(i.w.xz * 9 + i.w.y * 5) * .5 + vnoise(i.w.xz * 41 + i.w.y * 33) * .5; s.color = i.id ? .22 * (.7 + .6 * a) * lerp(float3(1, .97, .92), float3(.95, 1, 1.05), h01(i.id)) : lerp(float3(.075, .06, .035), float3(.2, .155, .1), a); s.n = normalize(i.n); s.rough = i.id ? .55 + .3 * a : .9; s.occl = 1; s.motion = motionOf(i.w, i.w); return pack(s); }
