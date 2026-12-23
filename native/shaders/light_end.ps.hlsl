// Until post is there: a plain film curve. And the debug views (--view=...), after post.
#include "ambient.hlsli"
#include "full.hlsli"
cbuffer K : register(b0) { uint color, normal, misc, motion, hdr, depth, ao, mask, show; };
float3 curve(float3 x) { x = max(0, x); x = x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14); return saturate(x); }   // K. Narkowicz's fit of the ACES film curve (CC0)
[RootSignature(ROOT)] float4 main(Full i) : SV_Target {
    int3 p = int3(i.uv * size.xy, 0); float3 c;
    float4 g = T2[color].Load(p), n = T2[normal].Load(p), m = T2[misc].Load(p); float d = T2[depth].Load(p).x;
    if (show == 1) c = toLin(g.rgb); else if (show == 2) c = octDec(n.xy * 2 - 1) * .5 + .5; else if (show == 3) c = float3(n.z, m.r, m.b); else if (show == 4) { float2 v = T2[motion].Load(p).xy * size.xy; c = float3(.2 + v / 20, .2); }
    else if (show == 5) c = T2[ao].Load(p).xxx * g.a; else if (show == 6) c = T2[mask].Load(p).xxx; else if (show == 8) c = frac(log2(max(viewZ(d), .01)).xxx * float3(1, .5, .25)) * (d > 0); else if (show == 9) c = float3(n.a > .5 ? 1 : 0, n.a > .2 && n.a < .5 ? 1 : 0, m.g);
    else if (show == 10) c = tabG.y ? min(T2[tabG.y].Load(int3(p.xy / 2, 0)).rgb * 2, 1) : 0;
    else if (show == 11) { Open o = openAt(skyInfo(), worldAt(i.uv, max(d, 1e-6)) + (octDec(n.xy * 2 - 1)) * .55); c = d > 0 ? float3(o.v, o.pass, lum(o.bounce) * light.x) : 0; }   // red: how much sky the place sees, green: sun that comes through, blue: bounce
    else c = curve(T2[hdr].SampleLevel(sClamp, texUv(i.uv), 0).rgb * 1.1);
    return float4(linToSrgb(c), 1);
}
