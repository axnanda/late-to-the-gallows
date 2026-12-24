// Chips and rust on the paint of cars (material flag MAT_EATEN; tools/cook_cars.py bakes how likely they are, broad and soft: rust in the alpha of the colour picture, chips in the alpha of the surface picture; the edge itself is cut here
// from a scan of rust at its true size, so it is sharp from any distance). skin: rgb the rust, a how early it comes, one metre wide. Two reads.
#ifndef SCENE_PAINT_HLSLI
#define SCENE_PAINT_HLSLI
#define MAT_EATEN 4096u
void eatenPaint(inout float3 col, inout float rough, inout float metal, inout float3 n, uint skin, float3 local, float3 t, float3 b, float2 uv, float rust, float chip) {
    float3 nl = abs(cross(ddx(local), ddy(local))); float2 p = nl.x > max(nl.y, nl.z) ? local.zy : nl.y > nl.z ? local.xz : local.xy;
    float4 k = T2[NU(skin)].Sample(sWrap, p * .96), f = T2[NU(skin)].Sample(sWrap, p * 3.7 + .31); float early = k.a * .62 + f.a * .38; float mpp = max(length(ddx(p)), length(ddy(p)));
    float ru = smoothstep(1.02 - rust, 1.12 - rust, early) * step(.02, rust), halo = smoothstep(.99 - rust * 1.35, 1.10 - rust, early) * (1 - ru) * step(.02, rust), ch = smoothstep(1.01 - chip, 1.05 - chip, f.a * .75 + k.a * .25) * step(.02, chip);
    float3 bare = lerp(float3(.13, .125, .12), k.rgb * .8, smoothstep(.35, .65, k.a)); col = lerp(col, col * float3(.80, .55, .36), halo * .7); rough = lerp(rough, max(rough, .7), halo * .7);
    col = lerp(col, bare, ch); rough = lerp(rough, .72, ch); metal = lerp(metal, .15, ch); col = lerp(col, lerp(k.rgb, f.rgb, .4), ru); rough = lerp(rough, .93, ru); metal *= 1 - ru;
    if (mpp < .003) n = fwStep(n, uv, t, b, (max(ru, ch) * -.0004 + ru * f.a * .0005) * (length(ddx(uv)) + length(ddy(uv))) / max(length(ddx(p)) + length(ddy(p)), 1e-9));   // paint stands higher than what lost it; uv in the picture's own units, so the height is brought to them
}
#endif
