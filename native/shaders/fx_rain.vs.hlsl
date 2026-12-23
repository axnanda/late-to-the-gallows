// Rain without a memory: every streak is worked out from its number and the time, wrapped in three boxes round the eye. The last eighth are splashes on the ground.
#include "fx.hlsli"
#include "fx_hard.hlsli"
[RootSignature(ROOT)] HardV main(uint v : SV_VertexID) {
    uint n = v >> 2, s = hash(n); float2 q = float2(v & 1, (v >> 1) & 1) * 2 - 1; HardV o; float box = (n % 3) == 0 ? 7 : (n % 3) == 1 ? 18 : 42; float3 r = float3(h01(s), h01(s ^ 77), h01(s ^ 991)); float fall = lerp(6.2, 9.2, h01(s ^ 5)), t = fxTime.y; float3 vel = float3(wind.x * .8, -fall, wind.y * .8); float3 sky = (skyUp.rgb * .8 + skyDown.rgb * .2) * light.x; float3 X, Y, p; float al;
    if ((n & 7) != 7) { p = r * box + vel * t; p = eye.xyz + (frac((p - eye.xyz) / box) - .5) * box; float z = dot(p - eye.xyz, fxFwd.xyz); float3 way = vel * .018; X = normalize(cross(way, p - eye.xyz)); float w = .0016, wide = max(w, fxCam.w * max(z, .1) * 1.0); al = .34 * saturate(w / wide * 1.6) * saturate((z - .5) * 2); X *= wide; Y = way * .5; o.s = uint2(0, 1); }
    else { float life = .16, ph = frac(t / life * lerp(.8, 1.2, r.y) + r.y), sq_ = floor(t / life * lerp(.8, 1.2, r.y) + r.y); float2 xz = float2(h01(s ^ uint(sq_) * 31), h01(s ^ uint(sq_) * 57 ^ 3)) * box; xz = eye.xz + (frac((xz - eye.xz) / box) - .5) * box; float2 g = (xz - landMap.xy) * landMap.z; float y = tabE.x ? T2[tabE.x].SampleLevel(sClamp, g, 0).x : -1000; p = float3(xz.x, y + .015 + .03 * ph, xz.y); X = fxCam.xyz * (.012 + .03 * ph); Y = float3(0, 1, 0) * (.010 + .022 * ph * (1.6 - ph)); al = .5 * (1 - ph) * (box < 20); o.s = uint2(5, s & 255); }
    o.pos = mul(viewProj, float4(p + X * q.x + Y * q.y, 1)); if (al <= .001) o.pos = float4(0, 0, -1, 1); o.uv = q; o.c = float4(sky, max(al, .002)); return o;
}
