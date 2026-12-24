// Marches through the smoke of one fire at half size: 16 balls say where along the ray it is, then 6 to 24 steps, each with two looks into the clouds' noise for the smoke itself and two towards the sun.
// The noise moves up with the smoke (it is counted in metres that left the fire) and its lumps grow with the width, so it rolls as one body.
#include "fx_plume.hlsli"
struct Place { float3 off; float r, rho, s, way, far_; };
Place whereIn(uint at, float3 p, float3 A, float all_, float3 foot) {
    ByteAddressBuffer b = BB[rows]; Place a; float y = dot(p - foot, A), h = saturate(y / all_), t = sqrt(h) * (LEVELS - 1); uint i = min(uint(t), LEVELS - 2); float2 e = float2(i, i + 1) / (LEVELS - 1); e *= e * all_; float f = (y - e.x) / (e.y - e.x);
    uint o = at + 96 + i * 32; float4 m = asfloat(b.Load4(o)), n = asfloat(b.Load4(o + 32)); float2 u = asfloat(b.Load2(o + 16)), w = asfloat(b.Load2(o + 48)); float3 sl = (n.xyz - m.xyz) / (e.y - e.x); sl -= A * dot(sl, A); sl *= min(1, SLANT / max(length(sl), 1e-3));
    a.off = p - lerp(m.xyz, n.xyz, f); float al = dot(a.off, sl); a.r = lerp(m.w, n.w, f); a.rho = sqrt(max(dot(a.off, a.off) - al * al / (1 + dot(sl, sl)), 0)) / a.r; a.s = lerp(u.x, w.x, f); a.way = lerp(u.y, w.y, f); a.far_ = y; if (y <= 0 || y >= all_) a.rho = 9; return a;
}
float body(Place a, float3 more, float3 A, float seed, uint noise) {     // 0..1 how thick
    float o = log2(max(a.r, .08) * 1.25), i = floor(o), f = o - i; float3 q = (a.off - A * a.way + more) * .25 * exp2(-i) + float3(seed, seed * 1.7, 0); float2 n = lerp(T3[noise].SampleLevel(sWrapSoft, q, 0).xy, T3[noise].SampleLevel(sWrapSoft, q * .5 + float3(.31, .17, .43), 0).xy, f);
    return saturate((n.x * 1.5 + n.y * .5 - .35 - a.rho * a.rho * .8) * 3.2 - .35);
}
[RootSignature(ROOT)] float4 main(PlumeV i) : SV_Target {
    ByteAddressBuffer b = BB[rows]; float4 ax = asfloat(b.Load4(i.at + 16)), fo = asfloat(b.Load4(i.at + 32)), col = asfloat(b.Load4(i.at + 48)), fire = asfloat(b.Load4(i.at + 64)), glow = asfloat(b.Load4(i.at + 80));
    float2 q = i.pos.xy / fxHalf.xy * float2(2, -2) + float2(-1, 1); float3 D = fxFwd.xyz + fxCam.xyz * (q.x / proj[0][0]) + fxUp.xyz * (q.y / proj[1][1]); float slant = length(D); D /= slant; float t0 = 1e9, t1 = 0;
    for (uint k = 0; k < LEVELS; k++) { uint o = i.at + 96 + k * 32; float3 c = asfloat(b.Load3(o)) - eye.xyz; float R = asfloat(b.Load(o + 24)), m = dot(c, D), d = R * R - (dot(c, c) - m * m); if (d > 0) { d = sqrt(d); t0 = min(t0, m - d); t1 = max(t1, m + d); } }
    t0 = max(t0, .1); t1 = min(t1, viewZ(T2[fxTex.z].Load(int3(i.pos.xy, 0)).x) * slant); if (t1 <= t0) discard;
    uint n = clamp(uint(col.w), 6, 24), noise = skyInfo().tab2.z; float dt = (t1 - t0) / n, T = 1; float3 S = 0, sd = sun.xyz; float c = dot(D, sd), look = (.75 + .9 * pow(saturate(c), 8) + .15 * c * c) / (4 * PI) * 2.4, jit = ign(i.pos.xy);
    for (uint j = 0; j < n && T > .02; j++) {
        float3 p = eye.xyz + D * (t0 + (j + jit) * dt); Place a = whereIn(i.at, p, ax.xyz, ax.w, fo.xyz); if (a.rho > 1.3) continue; float foot = saturate(a.far_ / (asfloat(b.Load(i.at + 108)) * 1.6)) * saturate((ax.w - a.far_) / (asfloat(b.Load(i.at + 588)) * 1.1)), den = body(a, 0, ax.xyz, glow.w, noise) * foot;   /* 588: how wide the highest puff is, so that a young column ends round */ if (den < .004) continue;
        float lit = body(a, sd * a.r * .35, ax.xyz, glow.w, noise), st = exp(-den * a.s * dt), m = dot(a.off, sd), through = a.s * (lit * a.r * 1.1 + .4 * max(0, sqrt(max(m * m + a.r * a.r - dot(a.off, a.off), 0)) - m));   // to the sun: this billow, then the rest of the body
        float3 l = i.sun * ((exp(-through) * .75 + exp(-through * .25) * .25) * look) + lerp(i.down, i.up, .5 + .5 * saturate(.5 + (den - lit) * .8)) * (.35 + .65 * exp(-a.s * a.r * (1 - saturate(a.rho)) * .8));
        float3 v = p - fire.xyz; float dd = dot(v, v); l += glow.rgb / ((dd + 5 * fire.w * fire.w) * 4 * PI) * .55 * exp(-max(sqrt(dd) - fire.w, 0) * a.s * .55 * float3(.8, 1, 1.25));   // the fire below: what lies between swallows blue first
        S += l * (T * (1 - st)); T *= st;
    }
    float al = 1 - T; if (al < .003) discard; float3 o = S * col.rgb * light.x * i.hz.a + i.hz.rgb * al; float top = max(o.r, max(o.g, o.b)) / 3; return float4(o / sqrt(1 + top * top), al);
}
