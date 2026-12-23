// Brown forest water: what the peat stains dark, a mirror of sky and trees broken by wind or by the run over stones, white water in the steps, leaves that gather at the edges.
#define OWN_DRAW
#include "land.hlsli"
#include "ambient.hlsli"
#include "light.hlsli"
cbuffer Draw : register(b0) { uint tPoints, tDepth; };
float2 slope(float2 uv, float l) { const float e = 1.0 / 256; float a = noiseL(uv, l).r; return float2(noiseL(uv + float2(e, 0), l).r - a, noiseL(uv + float2(0, e), l).r - a); }
float2 slopeS(float2 uv) { const float e = 1.0 / 256; Texture2D<float4> N = T2[tNoise]; float2 x = ddx(uv), y = ddy(uv); float a = N.SampleGrad(sWrap, uv, x, y).r; return float2(N.SampleGrad(sWrap, uv + float2(e, 0), x, y).r - a, N.SampleGrad(sWrap, uv + float2(0, e), x, y).r - a); }
[RootSignature(ROOT)] float4 main(float4 sp : SV_Position, float3 P : P, float2 flow : F, float3 how : H) : SV_Target0 {
    float3 V = eye.xyz - P; float D = length(V); V /= D; bool pond = how.z > 5; float t = landMisc.w, zb = viewZ(T2[tDepth].Load(int3(sp.xy, 0)).r), zw = viewZ(sp.z), under = max(0, zb - zw) * D / zw, deep = under * max(V.y, .06), white = pond ? 0 : saturate(how.x);
    float2 g; float2 W = wind.xy; float ws = length(W), fl = length(flow);
    if (pond) { float cat = smoothstep(.35, .75, noiseL(P.xz / 90 + t * .004, 0).g); float2 d = ws > .1 ? W / ws : float2(1, 0); g = slopeS(P.xz / 5.1 - d * t * .11) * .9 + slopeS(P.zx / 1.9 + d.yx * t * .17) * .55 + slopeS(P.xz / .8 - d * t * .31) * .3; g *= saturate(ws * .16) * lerp(.18, 1, cat) * 1.3; }
    else { float2 a = float2(frac(t * .55), frac(t * .55 + .5)); float2 w = abs(1 - a * 2), n0 = slopeS((P.xz - flow * a.x * 1.2) / float2(1.3, 1.3)) + slopeS((P.xz - flow * a.x * 1.2) / .42 + .4) * .6, n1 = slopeS((P.xz - flow * a.y * 1.2) / 1.3 + .37) + slopeS((P.xz - flow * a.y * 1.2) / .42 + .77) * .6; g = (n0 * (1 - w.x) + n1 * (1 - w.y)) * (.5 + .9 * fl + 2.2 * white) * smoothstep(0, .05, deep + .01); }
    g += slope(P.xz * 1.7 + t * .7, 0) * wet.y * 2; float3 N = normalize(float3(-g.x * 3.2, 1, -g.y * 3.2)); float nv = saturate(dot(N, V)), F = .02 + .98 * pow(1 - nv, 5); F *= 1 - .25 * smoothstep(.3, .0, nv); float3 R = reflect(-V, N); R.y = abs(R.y);
    // what the mirror shows: the sky where the trees leave it open, dark trunks and crowns low over the water
    float line_ = pond ? .10 + .16 * noiseL(R.xz * .8 + 3, 1).g : .35, seen = pond ? smoothstep(line_ - .05, line_ + .06, R.y) : skyThrough(P, R); float3 E = ambient(P, float3(0, 1, 0)), trees = E / PI * float3(.055, .045, .030), mirror = lerp(trees, skyRadiance(R), seen);
    float3 L = sun.xyz, H = normalize(L + V); float a2 = sq(sq(.09 + .12 * white)), cs = cloudShadow(P), shade = pond ? smoothstep(.02, .30, L.y + (noiseL(P.xz / 40, 0).b - .5) * .1) : .15; float3 S = sunColor.rgb * light.x * cs * shade; float3 glint = min(S * (.02 + .98 * pow(1 - saturate(dot(H, V)), 5)) * ggx(a2, saturate(dot(N, H))) * .25, 30);
    // the body: tannin takes blue first
    float3 T = exp(-under * float3(.75, 1.25, 2.3) * (pond ? 1.25 : .8)), body = (E / PI + S * saturate(L.y) / PI * .6) * float3(.030, .021, .011) * (1 - T);
    float tr = dot(T, float3(.4, .4, .2)); float3 col = mirror * F + glint + body * (1 - F); float pass = tr * (1 - F);
    // white water, bubbles that drift, scum in the still corners
    float2 q = P.xz - flow * frac(t * .4) * 1.6; float n = noiseL(q / .55, 0).b * .55 + noiseL(q / .17, 0).a * .15 + noiseL(P.xz / 1.7, 0).g * .4, edge = smoothstep(.06, .0, deep) * (pond ? .15 : .5 + white), foam = smoothstep(.66 - .20 * white, .92 - .20 * white, n) * saturate(white * 1.4 - .12 + edge * fl * .5); float3 fc = (E / PI + S * saturate(L.y) / PI) * .48; col = lerp(col, fc, foam * .85); pass *= 1 - foam * .85;
    // leaves on the water: thick at the lee shore, single ones farther out
    float drift = pond ? smoothstep(.55, .05, deep) * .55 + smoothstep(.62, .80, noiseL(P.xz / 17 + .2, 0).r) * .35 : smoothstep(.75, 1.15, abs(how.z)) * .5 * (1 - white); float2 lq = pond ? P.xz + sin(t * .13 + P.zx * .05) * .05 : P.xz; float4 lh = TA[tRelief].Sample(sWrap, float3(lq / 1.26, 2)); float lf = smoothstep(.0, .06, drift - (1 - lh.b) * .95 + .12) * step(.02, drift) * (1 - foam);
    if (lf > 0) { float3 lc = TA[tColor].Sample(sWrap, float3(lq / 1.26, 2)).rgb * .9; float3 ln = normalize(float3((lh.r * 2 - 1) * .5, 1, (1 - lh.g * 2) * .5)); lc = lc / PI * (E * .9 + S * saturate(dot(ln, L))) + mirror * .03; col = lerp(col, lc, lf); pass *= 1 - lf; }
    float shore = smoothstep(0, .015, deep); float4 hz = hazeAt(sp.xy * size.zw, sp.z); col = col * hz.a + hz.rgb * (1 - pass); return float4(col, 1 - pass) * shore;
}
