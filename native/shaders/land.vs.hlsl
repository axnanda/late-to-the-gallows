#include "land.hlsli"
struct Out { float4 pos : SV_Position; float3 p : P; float inside : I; };
[RootSignature(ROOT)] Out main(uint id : SV_VertexID, uint inst : SV_InstanceID) {
    Tile t = tileAt(inst); float2 g = float2(id % 33, id / 33), w = t.corner + g * t.cell, e = abs(w - eye.xz) / (t.cell * 96); float m = smoothstep(.72, .95, max(e.x, e.y));
    float2 odd = fmod(g, 2); w -= odd * m * t.cell; w = clamp(w, -landMisc.y, landMisc.y);                                       // towards the outside every second point slides onto its neighbour, so the next ring fits
    float q = max(abs(w.x), abs(w.y)), inside = saturate((1023 - q) / 40), h = 0;
    if (inside > 0) { h = t.cell < .9 ? hSmooth(w) : hLinear(w);
#ifndef SUN
        if (t.cell < .7 && inside >= 1) { float2 uv = (w + 1024) / 2048; h += smallShape(w, t.cell, T2[tKindsA].SampleLevel(sClamp, uv, 0), T2[tKindsB].SampleLevel(sClamp, uv, 0)); }
#endif
    }
    if (inside < 1) h = lerp(farSmooth(w), h, inside) + (1 - inside) * (10 + (t.cell > 1.5 ? roofBumps(w, t.cell, m) : 0));                                                      // outside the map the surface is the roof of the wood
    if (t.cell < .4) [loop] for (uint k = 0; k < 4; k++) {                        // the hatches of the halls below: here the ground is not. Its edge hangs down behind the lining of the shaft
        float2 d = w - holeAt[k].xy, a = float2(d.x * holeTurn[k].x - d.y * holeTurn[k].y, d.x * holeTurn[k].y + d.y * holeTurn[k].x);
        if (holeTurn[k].w > 0 && all(abs(a) <= holeAt[k].zw) && h < holeTurn[k].z) h -= 90;
    }
    Out o; o.p = float3(w.x, h, w.y); o.inside = inside;
#ifdef SUN
    o.pos = mul(sunVP, float4(o.p - float3(0, asfloat(lower) + .10 * t.cell, 0), 1));
#else
    o.pos = mul(viewProj, float4(o.p, 1));
#endif
    return o;
}
