// Sparks, chips, splinters, clods, glass, leaves, drops: small shapes drawn from arithmetic, no pictures.
#include "fx.hlsli"
#include "fx_hard.hlsli"
// The fire before a muzzle, worked out for every pixel, never twice the same: a tongue (x across, y along, from the throat to a torn end) or a star of uneven rays with a white middle. How hot (0..1.6) says the colour: white, yellow, orange. It lasts two pictures, the second one torn further. 7 to 11 noises a pixel
float4 fire(float2 u, bool tongue, float s, float age, float3 c) {
    s = s * .0131 + 1; float q;
    if (tongue) { float v = u.y * .5 + .5; float x = u.x + (vnoise(float2(v * 5 + s * 1.7, u.x * 1.5 + s)) - .5) * 1.1 * v + (vnoise(float2(v * 13 + s * 2.3, u.x * 4 + s * 3)) - .5) * .42 * v, w = (.10 + .62 * smoothstep(0, .45, v)) * (1 - smoothstep(.55, 1, v) * .75);
        float n = .62 * vnoise(float2(x * 5 + s, v * 7 - age * 2 + s * 5)) + .38 * vnoise(float2(x * 13 + s * 3, v * 17 - age * 4 + s)), h = saturate((1 - abs(x) / w) * 1.2 + (n - .5) * (1.7 + 1.2 * age) - smoothstep(.4, 1, v) * (.75 + .5 * n) - .5 * age) * (.25 + 1.1 * n);
        q = (h * .95 + exp(-sq(x / (.16 + .25 * v)) * 2.2) * saturate(1 - v * 1.5) * (1 - age) * .75) * saturate((1 - abs(u.x)) * 8) * saturate((1 - v) * 12); }
    else { u *= .8; float r = length(u), an = atan2(u.y, u.x), sm = 0; for (uint i = 0; i < 7; i++) { float3 d3 = float3(h01(uint(s * 977) + i * 3), h01(uint(s * 1571) + i * 5), h01(uint(s * 2389) + i * 7)); float da = an - (i + d3.x * .9) / 7 * 6.2831853, li = .34 + .66 * d3.y, wi = .09 + .16 * d3.z; if (cos(da) <= 0 || r >= li) continue; float no = vnoise(float2(r * 9 + i * 7 + s, sin(da) * 5 + s)) - .5; sm = max(sm, saturate(1 - abs(sin(da) * r + no * .2 * r) / (wi * (1 - .75 * r / li) + 1e-3)) * saturate((1 - r / li) * 2.2)); }
        float n = .6 * vnoise(u * 7 + float2(s, s * 2)) + .4 * vnoise(u * 17 + s), h = saturate(max(sm * (.55 + .9 * n), saturate(1.15 - r * 3.1 + (n - .5) * 1.1)) - .35 * age) * (.35 + .9 * n); q = (h * .95 + exp(-r * r * 60) * (1 - age)) * saturate((1 - max(abs(u.x), abs(u.y)) / .8) * 8); }
    if (q <= .01) discard; q = min(q, 1.7); return float4(float3(1, (.20 + .62 * saturate(q * .95)) * c.y, (.02 + .60 * sq(saturate(q * .8))) * c.z) * pow(q, 2.1) * c.x, 0);
}
[earlydepthstencil][RootSignature(ROOT)] float4 main(HardV i) : SV_Target {
    float2 u = i.uv; float s = i.s.y, r = length(u), an = atan2(u.y, u.x), m, sh = 1; uint k = i.s.x & 255; if (k >= 7) return fire(u, k == 7, s, (i.s.x >> 8) / 255.0, i.c.rgb);
    if (k == 0) m = sq(saturate(1 - u.x * u.x)) * saturate((1 - abs(u.y)) * 3);                                                   // streak
    else if (k == 1) m = saturate((.72 + .2 * sin(an * 3 + s) + .12 * sin(an * 5 + s * 1.7) - r) * 9);                             // chip, clod
    else if (k == 2) { m = saturate((.8 - abs(u.x + .15 * sin(u.y * 3 + s)) * (1.2 + .8 * u.y)) * 6) * saturate((1 - abs(u.y)) * 6); sh = .8 + .3 * sin(u.x * 14 + s); }   // splinter: fibres
    else if (k == 3) { float2 q = u; float a = an + s, seg = 6.2831853 / 5, w = abs(frac(a / seg) - .5) * seg; m = saturate((.8 * cos(w) * (.75 + .25 * sin(floor(a / seg) * 7 + s)) - r * cos(.3)) * 12); sh = .35 + 1.6 * smoothstep(.55, .75, r); m *= .35 + .4 * smoothstep(.5, .7, r); }      // glass
    else if (k == 4) { float a = abs(u.x), y = u.y; float lobe = .34 + .17 * sin(y * 11 + 1.3) * (1 - y * y) + .22 * sqrt(saturate(1 - y * y)) - .05; m = saturate((lobe * smoothstep(-1, -.55, y) - a) * 10); m = max(m, saturate((.05 - a) * 30) * step(y, -.4)); sh = (.8 + .35 * vnoise(u * 3.1 + s)) * (1 - .35 * saturate(1 - a * 22)) * (.92 + .08 * sin((y + a * .8) * 22)); }   // leaf with lobes and veins
    else if (k == 5) { m = saturate((1 - r) * 5); sh = .55 + 2.2 * saturate(1 - length(u - float2(-.3, .35)) * 2.6) + .5 * saturate(r - .5); }   // drop
    else { m = saturate((1 - abs(u.y)) * 6) * saturate((.35 * (1 - u.y * u.y) - abs(u.x)) * 12); sh = .9 + .2 * sin((u.y + abs(u.x)) * 30); }   // feather, paper strip
    if (m <= .004) discard; return float4(i.c.rgb * sh * m * (k == 0 && i.c.a == 0 ? 1 : i.c.a), i.c.a * m);
}
