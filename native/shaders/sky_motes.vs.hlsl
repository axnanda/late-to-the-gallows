// Dust that floats: it is seen only where light strikes it, in the beam of a lamp, in the sun that comes in between boards and trunks. A box of dust goes with the eye; each grain keeps its place in the world and drifts there.
// One instance a grain; no table of its own: place, size and way come out of its number. Cost: 1 read of the sun map, 2 to 5 of the light grid, the lamps near it, only for grains before the eye.
#include "ambient.hlsli"
cbuffer K : register(b0) { uint seed; float wide /* half the box, m */; };
struct V { float4 pos : SV_Position; float2 q : Q; nointerpolation float3 c : C; };
[RootSignature(ROOT)] V main(uint v : SV_VertexID, uint i : SV_InstanceID) {
    V o; o.pos = float4(2, 2, 0, 1); o.q = 0; o.c = 0; SkyInfo s = skyInfo(); float3 box = float3(2, 1.1, 2) * wide, r = float3(h01(i * 3 + seed), h01(i * 3 + 1 + seed), h01(i * 3 + 2 + seed)); float t = eye.w, own = h01(i * 7 + 99);
    float3 p = r * box + float3(sin(t * (.11 + .2 * own) + i), .5 * sin(t * (.07 + .13 * r.x) + i * 1.7) - t * .012 * (own + .2), cos(t * (.09 + .17 * r.z) + i * 2.3)) * float3(.35, .3, .35); p = eye.xyz + (frac((p - eye.xyz) / box + .5) - .5) * box;
    float4 c = mul(viewProj, float4(p, 1)); if (c.w < .22 || any(abs(c.xy) > c.w * 1.02)) return o; float3 d = p - eye.xyz; float far_ = length(d); d /= far_;
    Open g = openAt(s, p); float shut = saturate(1 - g.v * 1.5), many = smoothstep(.55, .95, shut) + .22 * smoothstep(.1, .5, shut); if (own * 1.03 > many) return o; many = saturate(wind.w * 3); if (shut < .5 && own < many * .2) return o;   // rooms are full of it, a wood has a little, the open none
    bool below = (tabH.w & 1) != 0; float3 L = (skyUp.rgb * .4 * g.v + g.bounce * (below ? 0 : .8)); float sh = sunMapAt(p); if (sh > 0) L += sunColor.rgb * (sunColor.w * sh * (hg(dot(d, sun.xyz), .55) * .8 + .03));
    if (tabA.z) for (uint k = 0; k < min(count.z, 24); k++) { Lamp l = lampAt(k); float3 D, e = lampLight(l, p, D); if (max(e.r, e.b) * light.x < .002) continue; if (!(l.kind & 3) && l.cosOut < -.99) e *= smoothstep(2.4, .5, length(l.p - p));   /* one sees dust in a beam and right under a lamp, not all over a lit room: there it looked like snow */ L += e * (lampLit(l.shadow, p) * (hg(dot(d, D), .55) * .8 + .03)); }
    float size_ = lerp(.00022, .00062, h01(i * 11 + 5)) * (own > .97 ? 1.5 : 1), pixel = 2 * lens.y * far_ * size.w, w = max(size_, pixel * .55), glint = .6 + .4 * sin(t * (1.3 + 3 * r.y) + i * 4.1);   // a grain turns and flashes
    float a = saturate(sq(size_ / w)) * saturate((wide - far_) / wide * 3) * saturate((far_ - .45) * 2.5) * glint; o.c = min(L * light.x * (a * 9), 1.6); if (max(o.c.r, max(o.c.g, o.c.b)) < .002) { o.c = 0; return o; }
    float2 q = float2(v == 1 || v == 2 || v == 4 ? 1 : -1, v == 2 || v == 4 || v == 5 ? 1 : -1); o.q = q; float2 half_ = w * 1.5 / (lens.y * c.w); o.pos = float4(c.xy / c.w + q * half_ * float2(size.y * size.z, 1), c.z / c.w, 1); return o; }
