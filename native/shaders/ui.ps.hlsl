#include "ui.hlsli"
float round_(float2 p, float2 h, float r) { float2 q = abs(p) - h + r; return length(max(q, 0)) + min(max(q.x, q.y), 0) - r; }   // distance to a rounded box, px
float grain(float2 p) { return frac(52.9829189 * frac(dot(p, float2(.06711056, .00583715)))) - .5; }
[RootSignature(ROOT)] float4 main(Q i) : SV_Target {
    float2 p = i.pos.xy; uint kind = i.kt >> 24, tex = i.kt & 0xffffff; float4 c = i.c0; float2 h = i.box.zw * .5, m = p - i.box.xy - h; float a = 1;
    float2 uv = lerp(i.uv.xy, i.uv.zw, (p - i.box.xy) / i.box.zw), dx = ddx(uv), dy = ddy(uv);
    if (kind == 2) { float d = T2[tex].SampleGrad(sClamp, uv, dx, dy).r - .5; a = saturate(d * i.p.y + .5 + i.p.x); }                               // letters: p.y = pixels from 0 to 1 of the atlas' distance, p.x = heavier
    else if (kind == 0) { float t = i.p.y == 1 ? (p.x - i.box.x) / i.box.z : (p.y - i.box.y) / i.box.w; if (i.p.y > 0) { t = saturate(t); c = lerp(i.c0, i.c1, t * t * (3 - 2 * t)); c.a += grain(p) / 255; } a = saturate(.5 - round_(m, h, i.p.x)); }
    else if (kind == 1) { float d = round_(m, h, i.p.x); a = saturate(.5 - d) * saturate(d + i.p.y + .5); }
    else if (kind == 3) { float4 t = T2[tex].SampleGrad(sClampSharp, uv, dx, dy); t.rgb = select(t.rgb < .0031308, t.rgb * 12.92, 1.055 * pow(abs(t.rgb), 1 / 2.4) - .055); c *= t; a = saturate(.5 - round_(m, h, i.p.x)); }
    else if (kind == 4) { float2 d = i.box.zw - i.box.xy; float l = max(length(d), 1e-4); d /= l; float2 r = p - i.box.xy; float x = dot(r, d), e = length(r - d * clamp(x, 0, l)); a = saturate(i.p.x + .5 - e); if (i.p.y > 0) { float s = fmod(max(x, 0), i.p.y + i.p.z); a *= saturate(i.p.y - s + .5) * saturate(s + .5); } }
    else if (kind == 5) { float2 r = p - i.uv.xy; float l = length(r), g = atan2(r.y, r.x) - i.p.x; g = abs(g - 6.2831853 * round(g / 6.2831853)); float across = i.uv.w + .5 - abs(l - i.uv.z), e = (i.p.y - g) * l; a = saturate(across) * saturate(e + .5); if (i.p.z > 0) c.a *= smoothstep(0, i.p.z, i.p.y - g); }
    else if (kind == 6) { float d = round_(m, h, i.p.x); a = 1 - smoothstep(-i.p.y, i.p.y * 2.2, d); a *= a; }
    c.a = saturate(c.a * a); return float4(c.rgb * c.a, c.a);
}
