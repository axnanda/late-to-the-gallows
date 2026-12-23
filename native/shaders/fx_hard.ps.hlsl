// Sparks, chips, splinters, clods, glass, leaves, drops: small shapes drawn from arithmetic, no pictures.
#include "fx.hlsli"
#include "fx_hard.hlsli"
[earlydepthstencil][RootSignature(ROOT)] float4 main(HardV i) : SV_Target {
    float2 u = i.uv; float s = i.s.y, r = length(u), an = atan2(u.y, u.x), m, sh = 1; uint k = i.s.x;
    if (k == 0) m = sq(saturate(1 - u.x * u.x)) * saturate((1 - abs(u.y)) * 3);                                                   // streak
    else if (k == 1) m = saturate((.72 + .2 * sin(an * 3 + s) + .12 * sin(an * 5 + s * 1.7) - r) * 9);                             // chip, clod
    else if (k == 2) { m = saturate((.8 - abs(u.x + .15 * sin(u.y * 3 + s)) * (1.2 + .8 * u.y)) * 6) * saturate((1 - abs(u.y)) * 6); sh = .8 + .3 * sin(u.x * 14 + s); }   // splinter: fibres
    else if (k == 3) { float2 q = u; float a = an + s, seg = 6.2831853 / 5, w = abs(frac(a / seg) - .5) * seg; m = saturate((.8 * cos(w) * (.75 + .25 * sin(floor(a / seg) * 7 + s)) - r * cos(.3)) * 12); sh = .35 + 1.6 * smoothstep(.55, .75, r); m *= .35 + .4 * smoothstep(.5, .7, r); }      // glass
    else if (k == 4) { float a = abs(u.x), y = u.y; float lobe = .34 + .17 * sin(y * 11 + 1.3) * (1 - y * y) + .22 * sqrt(saturate(1 - y * y)) - .05; m = saturate((lobe * smoothstep(-1, -.55, y) - a) * 10); m = max(m, saturate((.05 - a) * 30) * step(y, -.4)); sh = (.8 + .35 * vnoise(u * 3.1 + s)) * (1 - .35 * saturate(1 - a * 22)) * (.92 + .08 * sin((y + a * .8) * 22)); }   // leaf with lobes and veins
    else if (k == 5) { m = saturate((1 - r) * 5); sh = .55 + 2.2 * saturate(1 - length(u - float2(-.3, .35)) * 2.6) + .5 * saturate(r - .5); }   // drop
    else { m = saturate((1 - abs(u.y)) * 6) * saturate((.35 * (1 - u.y * u.y) - abs(u.x)) * 12); sh = .9 + .2 * sin((u.y + abs(u.x)) * 30); }   // feather, paper strip
    if (m <= .004) discard; return float4(i.c.rgb * sh * m * (k == 0 && i.c.a == 0 ? 1 : i.c.a), i.c.a * m);
}
