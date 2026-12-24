// Rain without a memory: every streak is worked out from its number and the time, wrapped in three boxes round the eye. The last eighth are splashes on the ground.
#include "fx.hlsli"
#include "fx_hard.hlsli"
#include "ambient.hlsli"
[RootSignature(ROOT)] HardV main(uint v : SV_VertexID) {
    uint n = v >> 2, s = hash(n); float2 q = float2(v & 1, (v >> 1) & 1) * 2 - 1; HardV o; float box = (n % 3) == 0 ? 7 : (n % 3) == 1 ? 18 : 42; float3 r = float3(h01(s), h01(s ^ 77), h01(s ^ 991)); float fall = lerp(6.2, 9.2, h01(s ^ 5)), t = fxTime.y; float3 vel = float3(wind.x * .8, -fall, wind.y * .8); float3 sky = (skyUp.rgb * .8 + skyDown.rgb * .2) * light.x; float3 X, Y, p; float al;
    if ((n & 7) != 7) { p = r * box + vel * t; p = eye.xyz + (frac((p - eye.xyz) / box) - .5) * box; float z = dot(p - eye.xyz, fxFwd.xyz); float3 way = vel * .014;   /* seen for a hundredth of a second */ X = normalize(cross(way, p - eye.xyz)); float w = .0016, wide = max(w, fxCam.w * max(z, .1) * 1.0); al = .15 * saturate(w / wide * 1.6) * saturate((z - .5) * 2); X *= wide; Y = way * .5; o.s = uint2(0, 1); }
    else { float life = .16, ph = frac(t / life * lerp(.8, 1.2, r.y) + r.y), sq_ = floor(t / life * lerp(.8, 1.2, r.y) + r.y); float2 xz = float2(h01(s ^ uint(sq_) * 31), h01(s ^ uint(sq_) * 57 ^ 3)) * box; xz = eye.xz + (frac((xz - eye.xz) / box) - .5) * box; float2 g = (xz - landMap.xy) * landMap.z; float y = tabE.x ? T2[tabE.x].SampleLevel(sClamp, g, 0).x : -1000; p = float3(xz.x, y + .015 + .03 * ph, xz.y); X = fxCam.xyz * (.006 + .015 * ph); Y = float3(0, 1, 0) * (.005 + .012 * ph * (1.6 - ph)); al = .09 * (1 - ph) * (box < 20); o.s = uint2(5, s & 255); }
    // Short of time (fineness() under 2): every second one, half as bright again. What is behind the eye, too far or left out (more than half of all) needs no roofs and no sky
    if (fineness() < 2) al *= (n >> 3 & 1) ? 0 : 1.5; if (al <= .001) { o.pos = float4(0, 0, -1, 1); o.uv = q; o.c = 0; return o; }
    [loop] for (uint k = 0; k < 12; k++) { float4 a = fxRoofs[k * 2], b = fxRoofs[k * 2 + 1]; float2 d = p.xz - a.xy, l = float2(a.z * d.x - a.w * d.y, a.w * d.x + a.z * d.y); if (abs(l.x) < b.x + .05 && abs(l.y) < b.y + .05 && p.y < b.z && p.y > b.w - 1) al = 0; }   // dry under a roof
    sky *= lerp(.18, .62, skyThrough(p, float3(0, 1, 0)));                // a drop is as bright as what stands behind and above it: dull under trees
    { float3 d0 = normalize(p - eye.xyz), e = 0; [loop] for (uint sp = 0; sp < fxN.x; sp++) { float3 Ls; float3 es = spotAt(sp, p, Ls, false); e += es * (.10 + 1.6 * pow(saturate(dot(d0, Ls)), 6)); } sky += e * light.x * .55; al = max(al, min(al * 3, al * (1 + lum(e) * light.x))); }   // rain in the beam of a lamp shines, most of all against it
    o.pos = mul(viewProj, float4(p + X * q.x + Y * q.y, 1)); if (al <= .001) o.pos = float4(0, 0, -1, 1); o.uv = q; o.c = float4(sky, max(al, .002)); return o;
}
