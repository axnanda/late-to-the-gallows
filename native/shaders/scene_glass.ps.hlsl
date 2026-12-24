// Panes, bottles, lenses: a thin film that mirrors the sky and the sun, with dust and streaks on it that catch light. Over the lit picture, premultiplied.
#define NO_LAMPS_ON
#include "scene_surf.hlsli"
#include "ambient.hlsli"
#include "light.hlsli"
#include "mirror.hlsli"
// Broken plane: how far it is from here to the border between two crumbs (in crumbs), and a number of the crumb's own
float shards(float2 p, out float own) {
    int2 c = int2(floor(p)); float a = 9, b = 9; own = 0;
    [unroll] for (int y = -1; y <= 1; y++) [unroll] for (int x = -1; x <= 1; x++) { int2 g = c + int2(x, y); uint h = uint(g.x + 4096) * 7919u + uint(g.y + 4096) * 104729u; float d = length(float2(g) + float2(h01(h), h01(h + 517u)) - p); if (d < a) { b = a; a = d; own = h01(h + 91u); } else b = min(b, d); }
    return b - a;
}
// Struck glass of a car (cars/dent.cpp paneLook writes it into the points). x: how much of the pane is still there, y: how much white crack lies here. at: metres from the blow, or x metres from the rubber
float2 struck(float level, float2 at, float3 local, float px) {
    float w = px * .8 + .0006; float3 turned = cross(ddx(local), ddy(local)), face = abs(turned); float lean = face.y > .25 * face.z ? sign(turned.y * turned.z) : 0; float2 q2 = face.x > .8 * length(face) ? local.zy : float2(local.x, local.y - local.z * lean); q2 += (noise3(local * 40) - .5) * .008;   // the pane laid flat
    float k1, k2; float net = max(saturate(1.25 - shards(q2 / .017, k1) * .0085 / w), .7 * step(.35, k1) * saturate(1.15 - shards(q2 / .0068 + 31, k2) * .0034 / w)); net = max(net, .30 * sq(k1) + .16 * k2);   // crumbs of glass with cracks between them; each stands a little askew and catches the light its own way
    net = net * saturate(1.4 - px * 260) + .42 * saturate(px * 260 - .4);
    if (level < .4) {                                                   // cracked: rays from the blow, rings between them, crushed white in the middle
        float r = length(at), an = atan2(at.y, at.x) / 6.28318 + .5; float k = an * 19 + (noise3(float3(at * 9, 3)) - .5) * .8 * saturate(r * 6), id = floor(k + .5), h = h01(uint(int(id) % 19 + 40) * 7919u), d = abs(k - id) * r * 6.28318 / 19; float ray = saturate(1.35 - d / w) * step(r, .10 + .95 * h * h) * (.55 + .45 * noise3(float3(at * 70, 9)));
        float h2 = h01(uint(int(floor(an * 19)) + 90) * 104729u), q = r / .034 + h2 * .9 + (frac(an * 19) - .5) * (h2 - .5) * .7, rid = floor(q + .5), ring = saturate(1.3 - abs(q - rid) * .034 / w) * step(h01(uint(int(rid) * 31 + int(floor(an * 19)) + 7) * 2654435u), .62 - r * 2.3) * step(.02, r); float mid = smoothstep(.035, .012, r + .010 * noise3(float3(at * 160, 1)));
        return float2(1, saturate(max(max(ray, ring), mid * (.55 + .45 * net)))); }
    float n1 = noise3(local * 13 + 3), n2 = noise3(local * 47 + 11), left = level < .7 ? .055 + .16 * n1 * n1 + .022 * n2 : .003 + .058 * saturate(n1 * 2.1 - .95) + .012 * n2; float in_ = saturate((left - at.x) / max(px, .0004) + .5);
    float edge = saturate(1.6 - (left - at.x) / (w + .0018)); return float2(in_, saturate(max(net * (level < .7 ? 1 : .35), edge * .8)));
}
[RootSignature(ROOT)] float4 main(Pix i, bool f : SV_IsFrontFace) : SV_Target {
    Surf s = surfaceAt(i, f, false); Mat m = materialAt(i.id.y); bool hand = i.pos.z > .9 || (i.id.z & OBJ_HANDS) != 0; float2 uv = i.pos.xy * size.zw; float3 p = worldAt(uv, i.pos.z); if (hand) p = eye.xyz + normalize(p - eye.xyz) * .4;
    float3 v = normalize(eye.xyz - p); if (dot(s.n, v) < 0) s.n = -s.n; float nv = saturate(dot(s.n, v)), fr = .04 + .96 * pow(1 - nv, 5); fr = saturate(fr * 2 / (1 + fr)) * saturate(m.spec * 2);   // both faces of the pane; a dial under its hood mirrors the dark seat, not the sky (spec below .5)
    float3 r = reflect(-v, s.n); float full_ = hand ? 0 : saturate((length(eye.xyz - p) - 1.4) / .6); /* a windscreen from inside fills the picture and shows next to nothing of itself: the cheap way. Between 1.4 and 2 m one goes over into the other smoothly. The .5 below instead of ign(): with chance in every pixel tracePart lets a ray stop in leaves here and pass there, and a pane full of tree tops was full of dots, after 43 pictures still */ float3 mir = full_ < 1 ? lerp(skyDown.rgb * light.x * .5, skyRadiance(r), skyThrough(p, r)) : 0; if (full_ > 0) mir = lerp(mir, mirrorAll(p, s.n, r, .5), full_); float shade = tabB.y ? T2[tabB.y].Load(int3(i.pos.xy, 0)).x : 1; float3 sunlight = sunColor.rgb * (light.x * cloudShadow(p) * shade);   // the mask of what stands behind the pane: near enough
    float close_ = hand ? 1 : smoothstep(.75, .55, length(eye.xyz - p)); if (close_ > 0) { float own = smoothstep(.70, .95, nv) * close_; fr *= lerp(1, .22, own); mir *= lerp(1, .12, own); sunlight *= lerp(1, .04, own); }      // a sight before the eye: its glass is coated, and what it would mirror is the shooter's own dark face, not the evening sky behind him; nor does the low sun light the dust on it through his head
    float3 h = normalize(v + sun.xyz); float a2 = max(sq(sq(max(s.rough, .06))), 1e-5), nl = saturate(dot(s.n, sun.xyz)); float3 spark = sunlight * min(ggx(a2, saturate(dot(s.n, h))) * visSmith(sqrt(a2), nl, nv) * nl, 60) * .08;
    float film = saturate(noise3(i.local * float3(5, 1.6, 5)) * .5 + noise3(i.local * float3(37, 9, 37)) * .5 - .38) * (.10 + .5 * i.uv.w) + s.wet * .03 + sq(i.uv.w) * (.05 + .26 * lerp(.5, noise3(i.local * float3(140, 90, 140)), saturate(1.6 - i.pos.w * .4)));   // uv.w: how dirty (cook_cars.py film): a grey veil with specks where no wiper goes
    if (!hand) film *= lerp(.3, 1, full_);   // he looks through his own windscreen at the road, not at the dust on it: a full veil of it before a low sun bleached the whole wood
    float3 dust = float3(.32, .29, .24) / PI * (ambient(p, s.n) + sunlight * (nl * .6 + .25 * saturate(dot(-v, sun.xyz)))) * film;   // dust lights up against the sun too
    float2 broke = float2(1, 0); { float px = max(length(ddx(i.local)), length(ddy(i.local))); if (i.nrm.w < .004 && i.uv.z > .1) broke = struck(i.uv.z, i.uv.xy, i.local, px); } if (broke.y > 0) dust += float3(.50, .54, .52) / PI * (ambient(p, s.n) + sunlight * (nl * .5 + .5 * saturate(dot(-v, sun.xyz)) + .12)) * broke.y;   // a crack throws light every way
    float hold = saturate(broke.y * .72 + rgba8(m.tint).w * (1 - lum(s.color)) * .5 + film + fr); float3 c = mir * fr + spark + dust + s.glow * light.x; if (!hand) { float4 z = hazeAt(uv, i.pos.z); c = c * z.a + z.rgb * hold; } return float4(c, hold) * broke.x;
}
