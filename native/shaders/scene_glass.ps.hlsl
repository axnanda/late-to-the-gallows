// Panes, bottles, lenses: a thin film that mirrors the sky and the sun, with dust and streaks on it that catch light. Over the lit picture, premultiplied.
#include "scene_surf.hlsli"
#include "ambient.hlsli"
#include "light.hlsli"
#include "mirror.hlsli"
[RootSignature(ROOT)] float4 main(Pix i, bool f : SV_IsFrontFace) : SV_Target {
    Surf s = surfaceAt(i, f, false); Mat m = materialAt(i.id.y); bool hand = i.pos.z > .9 || (i.id.z & OBJ_HANDS) != 0; float2 uv = i.pos.xy * size.zw; float3 p = worldAt(uv, i.pos.z); if (hand) p = eye.xyz + normalize(p - eye.xyz) * .4;
    float3 v = normalize(eye.xyz - p); if (dot(s.n, v) < 0) s.n = -s.n; float nv = saturate(dot(s.n, v)), fr = .04 + .96 * pow(1 - nv, 5); fr = saturate(fr * 2 / (1 + fr)) * saturate(m.spec * 2);   // both faces of the pane; a dial under its hood mirrors the dark seat, not the sky (spec below .5)
    float3 r = reflect(-v, s.n); float3 mir; if (hand || length(eye.xyz - p) < 1.4 + .6 * ign(i.pos.xy) /* a windscreen from inside fills the picture and shows next to nothing of itself: the cheap way */) mir = lerp(skyDown.rgb * light.x * .5, skyRadiance(r), skyThrough(p, r)); else mir = mirrorAll(p, s.n, r, ign(i.pos.xy)); float shade = tabB.y ? T2[tabB.y].Load(int3(i.pos.xy, 0)).x : 1; float3 sunlight = sunColor.rgb * (light.x * cloudShadow(p) * shade);   // the mask of what stands behind the pane: near enough
    float close_ = hand ? 1 : smoothstep(.75, .55, length(eye.xyz - p)); if (close_ > 0) { float own = smoothstep(.70, .95, nv) * close_; fr *= lerp(1, .22, own); mir *= lerp(1, .12, own); sunlight *= lerp(1, .04, own); }      // a sight before the eye: its glass is coated, and what it would mirror is the shooter's own dark face, not the evening sky behind him; nor does the low sun light the dust on it through his head
    float3 h = normalize(v + sun.xyz); float a2 = max(sq(sq(max(s.rough, .06))), 1e-5), nl = saturate(dot(s.n, sun.xyz)); float3 spark = sunlight * min(ggx(a2, saturate(dot(s.n, h))) * visSmith(sqrt(a2), nl, nv) * nl, 60) * .08;
    float film = saturate(noise3(i.local * float3(5, 1.6, 5)) * .5 + noise3(i.local * float3(37, 9, 37)) * .5 - .38) * (.10 + .5 * i.uv.w) + s.wet * .03 + sq(i.uv.w) * (.05 + .26 * lerp(.5, noise3(i.local * float3(140, 90, 140)), saturate(1.6 - i.pos.w * .4)));   // uv.w: how dirty (cook_cars.py film): a grey veil with specks where no wiper goes
    float3 dust = float3(.32, .29, .24) / PI * (ambient(p, s.n) + sunlight * (nl * .6 + .25 * saturate(dot(-v, sun.xyz)))) * film;   // dust lights up against the sun too
    float hold = saturate(rgba8(m.tint).w * (1 - lum(s.color)) * .5 + film + fr); float3 c = mir * fr + spark + dust + s.glow * light.x; if (!hand) { float4 z = hazeAt(uv, i.pos.z); c = c * z.a + z.rgb * hold; } return float4(c, hold);
}
