// What lives in the air and needs no memory: moths round a lamp, gnats that dance over wet ground. Every one is worked out from its number and the time.
#include "fx.hlsli"
#include "fx_hard.hlsli"
#include "ambient.hlsli"
[RootSignature(ROOT)] HardV main(uint v : SV_VertexID) {
    uint n = v >> 2; float2 q = float2(v & 1, (v >> 1) & 1) * 2 - 1; HardV o = (HardV)0; o.pos = float4(0, 0, -1, 1); o.uv = q; float t = fxTime.y; float3 X, Y, p, col; float al = 1;
    { uint g = n >> 5, i = n & 31; if (g >= fxN.z) return o; float4 a = fxBugs[g * 2], b = fxBugs[g * 2 + 1]; if (i >= uint(b.y)) return o; uint s = hash(i * 131 + uint(b.w)); float3 r = float3(h01(s), h01(s ^ 77), h01(s ^ 991)), f = float3(h01(s ^ 7), h01(s ^ 9), h01(s ^ 21));
        if (b.x < .5) { // a moth: rounds of uneven width and speed, it darts in, bumps against the lamp and tumbles away
            float w = t * lerp(2.2, 4.6, r.x) * (f.x > .5 ? 1 : -1) + r.y * 6.28, near_ = .35 + .65 * abs(sin(t * (.37 + .5 * f.y) + r.z * 6)); float3 c = float3(cos(w) + .35 * cos(w * 2.7 + r.x * 5), .55 * sin(w * 1.3 + r.y * 6) + .35 * sin(w * 3.1) - .15, sin(w) + .35 * sin(w * 2.3 + r.z * 5)); p = a.xyz + c * a.w * near_ * lerp(.35, 1, r.z) + float3(sin(t * 13 + r.x * 9), sin(t * 17 + r.y * 9), cos(t * 15)) * .025;
            float3 e = skyUp.rgb * .3; [loop] for (uint j = 0; j < fxN.x; j++) { float3 L; e += spotAt(j, p, L, false) * .45; } { float3 d = p - a.xyz; e += float3(1, .82, .58) * b.z * .3 / max(dot(d, d), .03); } /* a bare bulb is none of the spots: without this they were black before it. b.z: its candela */ col = e * float3(.46, .40, .31) * light.x / PI; col /= sqrt(1 + dot(col, col) / 5); float a1 = w + 1.57 + sin(t * 5 + r.x), flap = .25 + .75 * abs(sin(t * lerp(26, 38, f.z) + r.y * 6)); float3 R = fxCam.xyz, U = fxUp.xyz; float sz = .015 * lerp(.7, 1.4, f.y); X = (R * cos(a1) + U * sin(a1)) * sz * flap; Y = (U * cos(a1) - R * sin(a1)) * sz * .8; o.s = uint2(14, s & 255); }
        else { // gnats: a column that rises and falls, each one up and down in its own time
            float w = t * lerp(1.1, 2.4, r.x) + r.y * 6.28; p = a.xyz + float3(sin(w * 1.7 + r.z * 6), 0, cos(w * 1.3 + r.x * 6)) * a.w * lerp(.2, .75, r.z) + float3(0, (sin(w * 2.1) + .6 * sin(w * 5.3 + r.y * 4) + (r.x - .5) * 2) * a.w, 0) + float3(sin(t * 23 + r.y * 9), sin(t * 19 + r.x * 9), sin(t * 21 + r.z * 9)) * .02; float3 V = normalize(p - eye.xyz); float lit = sunAt(p);
            col = (sunColor.rgb * sunColor.w * lit * (.10 + 1.4 * pow(saturate(dot(V, sun.xyz)), 5)) + skyUp.rgb * .3) * float3(.5, .45, .36) * light.x / PI; float z = max(dot(p - eye.xyz, fxFwd.xyz), .1), wide = max(b.z, fxCam.w * z * 1.1); al = saturate(b.z / wide * 1.3); X = fxCam.xyz * wide; Y = fxUp.xyz * wide; o.s = uint2(5, s & 255); } }
    o.pos = mul(viewProj, float4(p + X * q.x + Y * q.y, 1)); o.c = float4(col, al); return o;
}
