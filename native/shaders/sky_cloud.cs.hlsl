// Clouds as a picture of the whole sky (1280 x 1280, the upper half folded into a square), made in 32 strips over 32 pictures and then cross-faded with the one before. So their cost does not depend on where one looks or on
// how large the screen is, a quick turn never shows holes, and nothing has to be guessed from older pictures. (The same idea as Ghost of Tsushima's folded sky; marching after Schneider 2015 and Hillaire 2016.)
// 20 to 36 long steps through the layer, short ones inside cloud (72 at most), 5 towards the light from each of those: 51,200 rays a picture, about 1 million reads for a clear sky, 15 million for a broken one (counted from the code).
#include "sky_air.hlsli"
cbuffer K : register(b0) { uint to, row, side, seed; float2 at /* eye, metres */, drift; float ex /* exposure when the picture was begun */, keep /* exposure of the last finished picture, 0 = none */; float2 shift; uint old; };
float shape(SkyInfo s, float3 p, float lod, bool fine, float foot /* metres that one point of the picture covers: detail smaller than that is taken as its mean, or single points stand there as little squares */) {
    float h = saturate((p.y - s.cloud.y) / (s.cloud.z - s.cloud.y)), more = cloudMap(s, p.xz, lod) - (1 - s.cloud.x) * .92 + .35 * saturate((s.cloud.x - .85) * 6.7) /* a sky of rain has no holes */, grey = saturate((s.cloud.x - .78) * 5);
    float k = saturate(h / max(.06 + .62 * more, .02)), d = saturate(more * 6) * saturate((1 - k * k) * 1.6) * saturate(h * 9);   // heaps: as high as they are strong, one flat level below. The noise eats sides and top, hardly the base
    d = max(d, grey * .55 * saturate((.4 - h) * 5) * (.6 + .8 * saturate(more))); if (d <= 0) return 0;
    float3 q = (p - float3(s.drift.x, 0, s.drift.y)) / 1167; q.y *= 2; float n = T3[s.tab2.z].SampleLevel(sWrapSoft, q, 0).x; n = lerp(n, .52, saturate(foot / 90 - .35)); float eat = lerp(.35, .72, saturate(k * 1.5)) * (1 - .6 * grey * saturate((.45 - h) * 5)); d = saturate((d - (1 - n) * eat) / (1 - eat) * 1.2); if (d <= 0 || !fine) return d;
    float f = T3[s.tab2.z].SampleLevel(sWrapSoft, q * 4.33 + .37, 0).y; f = lerp(lerp(f, 1 - f, saturate(k * 3)), .5, saturate(foot / 26 - .3)); return saturate(d - f * .38 * (1 - d * .6)); }
float fold(float c) { return lerp(hg(c, .72), hg(c, -.15), .35); }
[RootSignature(ROOT)][numthreads(8, 8, 1)] void main(uint3 id : SV_DispatchThreadID) {
    SkyInfo s = skyInfo(); s.drift.xy = drift; uint2 px = uint2(id.x, id.y + row); float2 sub = float2(h01(px.x * 3571 ^ hash(px.y * 5 + seed)), h01(px.y * 2903 ^ hash(px.x * 3 + seed))); float3 d = domeDir((px + .1 + .8 * sub) / side); float4 o = float4(0, 0, 0, 1); if (d.y < .004) { W2[to][px] = o; return; }
    // the layer bends with the earth: far clouds sink behind the hills
    const float R = 6360000; float a = R * d.y, t0 = -a + sqrt(a * a + 2 * R * s.cloud.y), t1 = -a + sqrt(a * a + 2 * R * s.cloud.z); float3 L = 0; float T = 1, seen = 0, weight = 0;
    float3 sky = T2[tabC.x].SampleLevel(sWrapSoft, skyUv(normalize(float3(d.x, max(d.y, .03), d.z))), 0).rgb * (ex / light.x);
    if (t0 < 60000) {
        t1 = min(t1, t0 + 14000); uint plain = tabG.z & 1, n = (uint)lerp(36, 20, saturate(d.y * 1.4)) >> plain; float big = (t1 - t0) / n, fine = big * (plain ? .30 : .20), dt = big, t = t0 + big * h01(px.x * 7919 ^ hash(px.y + seed)), lod = log2(max(1, t0 * .0025 / 27)); float c = dot(d, sun.xyz), ph = fold(c), ph2 = lerp(fold(c * .5), 1 / (4 * PI), .5);
        float dark = light.w;   // a cloud in moonlight is a dim grey thing without drawing, bright only round the moon: less straight light, details as coarse as if it were three times as far
        float3 lit = sunColor.rgb * (ex * lerp(1, .17, dark)), up = shLight(s, float3(0, 1, 0)) / PI * (ex * lerp(1, .36, dark)), down = skyDown.rgb * (ex * lerp(1, .3, dark)); float blur = 1 + 5 * dark; float low = s.cloud.z - s.cloud.y; uint empty = 9;
        // when the sun is under the hills the glow it left over the horizon lights the clouds from that side: without it they lay there as flat grey cards
        float glowK = smoothstep(-.21, -.10, s.sunDir.y) * (1 - smoothstep(-.01, .04, s.sunDir.y)); float3 west = normalize(float3(s.sunDir.x, .10, s.sunDir.z)), way = glowK > .3 ? west : sun.xyz, glow = shLight(s, west) / PI * (ex * glowK * (.75 + 1.6 * fold(dot(d, west)))); up *= lerp(1, .62, glowK); down *= lerp(1, .62, glowK);
        [loop] for (uint i = 0; i < (72u >> plain) && T > .02 && t < t1; i++, t += dt) {                                            // long steps through clear air; at the first cloud one step back and on in short ones, so that edges are drawn and not strewn
            float3 p = d * t; p.y = sqrt(sq(R + p.y) + dot(p.xz, p.xz)) - R; p.xz += at; float k = shape(s, p, lod, true, t * PI / side * blur);
            if (k <= 0) { if (++empty > 7) dt = big; continue; } if (empty > 7) { empty = 0; dt = fine; t -= big; continue; } empty = 0; float e = k * (.10 + .90 * k) * .042;
            float od = 0, step = 38, w = 0; for (uint j = 0; j < 5; j++) { w += step; od += shape(s, p + way * w, lod + 1, j < 2, t * PI / side + w * .12) * step; step *= 1.75; } od *= .034;
            float h = saturate((p.y - s.cloud.y) / low), powder = 1 - .75 * exp(-e * 160);
            float3 S = lit * (ph * exp(-od) + ph2 * .60 * exp(-od * .30) + .045 * exp(-od * .08)) * powder * 1.35 + glow * exp(-od * .5) + lerp(down * .75 + up * .34, up * .90, h) * lerp(.50, 1, h) * 1.05;
            float st = exp(-e * dt); L += T * S * (1 - st); seen += T * (1 - st) * t; weight += T * (1 - st); T *= st; }
    }
    // thin ice clouds at 8 km, drawn out by the wind up there
    float ti = -a + sqrt(a * a + 2 * R * 8200); float2 q = (d.xz * ti + at - s.drift.xy * 1.7) / 26000; float2x2 turn = float2x2(.86, .5, -.5, .86); q = mul(turn, q); float ci = T2[s.tab.z].SampleLevel(sWrapSoft, q * float2(1, .34) + .11, 1).x, cj = T2[s.tab.z].SampleLevel(sWrapSoft, q * float2(4.1, .9) + .53, 0).x; ci = saturate(ci * .7 + cj * .45 - .62) * 1.3; ci *= ci * .55 * saturate(d.y * 7);
    float3 ice = (sunColor.rgb * (hg(dot(d, sun.xyz), .6) + .04) + skyUp.rgb * .4) * (ex * lerp(1, .2, light.w)); float mist = 1 - exp(-ti / 90000); ice = lerp(ice, sky, mist);
    if (weight > 1e-4) { float far = seen / weight, k = exp(-far / 27000); L = lerp(sky * (1 - T), L, k); }
    L += T * ice * ci; T *= 1 - ci; float edge = smoothstep(.004, .03, d.y); o = float4(min(L, 60000) * edge, lerp(1, T, edge));
    if (keep > 0) { float3 q = float3(d.x * s.cloud.y / d.y - shift.x, s.cloud.y, d.z * s.cloud.y / d.y - shift.y); float4 b = T2[old].SampleLevel(sClamp, domeUv(normalize(q)), 0); b.rgb *= ex / keep; o = lerp(o, b, .55 * saturate(1.6 - 2.5 * abs(b.a - o.a) * .4) * saturate(d.y * 40)); }   // the last one, moved on by the wind: every point has been looked at from several places, so edges are soft and still
    W2[to][px] = o;
}
