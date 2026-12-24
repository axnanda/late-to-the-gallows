// Puts the pictures of the last third of a second together into one of output size. Every inner picture is shifted by a part of a pixel; a pixel of the output remembers those samples that fell near its own middle.
// Ideas: FSR 2 (AMD, MIT): accumulate with a weight per sample, rectify, locks. "High Quality Temporal Supersampling" (Karis 2014): clip toward the mean in YCoCg, squash before filtering. Cubic filter (a = -.65, a little sharper than Catmull-Rom) in five reads (Jimenez 2016).
// Reads per output pixel: 9 inner colours (neighbours share them), 5 history, 1 lock, 2 notes. Writes 9 bytes. No reading of what is written.
#include "post.hlsli"
cbuffer K : register(b0) { uint oColor, oLock; };
float3 history(float2 uv, out float n) { float2 s = uv * outS.xy, c = floor(s - .5) + .5, f = s - c, w0 = -.65 * f * (1 - f) * (1 - f), w1 = 1 + f * f * (-2.35 + 1.35 * f), w2 = f * (.65 + f * (1.7 - 1.35 * f)), w3 = -.65 * f * f * (1 - f), w = w1 + w2, a = (c + w2 / w) * outS.zw, a0 = (c - 1) * outS.zw, a3 = (c + 2) * outS.zw; Texture2D<float4> h = T2[tB.z];
    float4 m = h.SampleLevel(sClamp, a, 0); n = m.a; float t = w.x * w.y; float3 r = m.rgb * t; float k = w.x * w0.y; r += h.SampleLevel(sClamp, float2(a.x, a0.y), 0).rgb * k; t += k; k = w0.x * w.y; r += h.SampleLevel(sClamp, float2(a0.x, a.y), 0).rgb * k; t += k; k = w3.x * w.y; r += h.SampleLevel(sClamp, float2(a3.x, a.y), 0).rgb * k; t += k; k = w.x * w3.y; r += h.SampleLevel(sClamp, float2(a.x, a3.y), 0).rgb * k; t += k; return max(r / t, 0); }
[RootSignature(ROOT)][numthreads(8, 8, 1)] void main(uint3 id : SV_DispatchThreadID) {
    if (any(id.xy >= uint2(outS.xy))) return; int2 S = int2(inS.xy);
    float2 uv = (id.xy + .5) * outS.zw, s = (uv + jit.xy) * inS.xy; int2 c = clamp(int2(floor(s)), 0, S - 1); float2 off = c + .5 - s;                  // off: from here to the middle of the nearest inner pixel
    float2 m = T2[tC.x].Load(int3(c, 0)).xy, was = uv + m; float4 note = T2[tC.y].SampleLevel(sClamp, inUv(uv + jit.xy), 0); float here = T2[tC.y].Load(int3(c, 0)).b, speed = length(m * outS.xy);
    float n = 0; float3 old = 0; bool lost = any(abs(was - .5) >= .5) || expo.w > .5; float gone = lost ? 1 : note.r, smoke = note.g;
    if (!lost) { old = history(was, n); if (abs(expo.y - 1) > .002) old = squash(unsquash(old) * expo.y); }
    n = n * 32 * (1 - gone) * (1 - .85 * smoke);
    // the nine inner samples: close ones count; when nothing is remembered a wider hill hides the grid
    float wide = saturate(1 - n * .5), k = lerp(join.w * up.x * up.x, join2.z, wide), W = 0; float3 sum = 0, a = 0, b = 0, lo = 1e9, hi = -1e9; float near_ = 0, V = 0, U = 0; float3 soft = 0;
    [unroll] for (int y = -1; y <= 1; y++) [unroll] for (int x = -1; x <= 1; x++) { float3 q = toY(squash(max(T2[tA.x].Load(int3(clamp(c + int2(x, y), 0, S - 1), 0)).rgb, 0))); float2 d = off + float2(x, y); float dd = dot(d, d), w = exp(-k * dd); sum += q * w; W += w; float u = exp(-join3.y * dd); soft += q * u; U += u; if (x == 0 && y == 0) near_ = exp(-2 * up.x * up.x * dd); float v = exp(-.7 * dd); a += q * v; b += q * q * v; V += v; lo = min(lo, q); hi = max(hi, q); }
    float3 now = clamp(sum / max(W, 1e-5), lo, hi), mean = a / V, dev = sqrt(max(b / V - mean * mean, 0));
    float lock = 0; if (!lost) { lock = T2[tB.w].SampleLevel(sClamp, was, 0).x; lock = saturate(lock - W * 2.4 * up.y) * (1 - gone) * (1 - smoke) * (1 - saturate(speed / 24)); }
    float keep = max(lock > .02 ? saturate(lock * 1.6 + .25) : 0, 0); lock = max(lock, here * smoothstep(.35, .8, near_) * (1 - smoke));
    // what is remembered must be possible among the neighbours: standing pictures get a loose box, moving ones a tight one
    float loose = lerp(join.x, join.y, saturate(max(speed * join2.x, max(gone, smoke)))); float3 h = toY(old), r = dev * loose + .001, d = h - clamp(mean, lo, hi); float over = max3(abs(d) / r);
    float3 bLo = max(lo - .003, mean - r), bHi = min(hi + .003, mean + r); if (over > 1 || any(h < bLo) || any(h > bHi)) { if (join3.z > 0 && abs(h.x - mean.x) > mean.x * .35 + .002) keep = 0; /* a shot at night: fine lines held the dark (then the light) of the picture before as black and white grains */ float3 fix = clamp(mean + (h - mean) / max(over, 1), min(bLo, bHi), max(bLo, bHi)); float off2 = saturate(length(h - fix) * join2.y / (fix.x + .08)); h = lerp(fix, h, keep); n = min(n, lerp(max(n * (1 - off2), 1.2), n, keep)); }
    float most = lerp(up.z, join.z, saturate(speed * join2.w)); n = min(n, most); { float least = join3.x * saturate(speed * join2.w); if (W < least) { now = lerp(soft / U, now, W / least); W = least; } }   // while things move a pixel without a sample near its middle takes the smooth picture: else every second row kept what stood there before, and edges of trunks got teeth
    if (join3.z > 0 && abs(h.x - now.x) > now.x * .3 + .002) { h = now; n = 0; }   // a flash: beside an edge the dark of the picture before is still among the neighbours and stayed as black dots (found by SHOTS)
    float t = lost ? 1 : W / (n + W); float3 o = fromY(lerp(h, now, max(t, .02))); n = min(n + W, most); if (lost) n = W;
    uint3 bits = asuint(o) & 0x7f800000u; if (any(bits == 0x7f800000u)) o = 0;                                                                                                                 // a single broken number must not spread
    W2[oColor][id.xy] = float4(fair16(clamp(o, 0, .9995), uint3(noiseAt(id.xy).rgb * 8191.99)), n / 32); W2[oLock][id.xy] = lock; }
