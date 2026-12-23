// Corners: how much of the light from all round is kept off by what is near. 2 directions x 2 sides x 3 steps = 12 reads of depth, into 32 bits per direction (corners.hlsli).
#include "corners.hlsli"
cbuffer K : register(b0) { uint metres, normal, dst, steps; };
[RootSignature(ROOT)][numthreads(8, 8, 1)] void main(uint3 id : SV_DispatchThreadID) {
    if (any(id.xy >= uint2(size.xy))) return; Texture2D<float4> t = T2[metres]; float z = t[id.xy].x; if (z > 900) { W2[dst][id.xy] = 1; return; }
    float2 uv = (id.xy + .5) * size.zw; z *= .9992; float3 p = viewAt(uv, z), v = normalize(-p); float4 g = T2[normal][id.xy]; float3 n = mul((float3x3)view, octDec(g.xy * 2 - 1)); if (uint(g.a * 3 + .5) == 1) n = normalize(n * sign(dot(n, v)) * .3 + v);   // a leaf stands at any angle: its own tilt would only make noise
    float reach = max(1.1, z * .022), px = min(reach * size.y / (2 * lens.y * z), size.y * .22); if (px < 1.5) { W2[dst][id.xy] = 1; return; }
    float thick = .12 + z * .012, far = 1 / reach, seen = 0, sum = 0; float2 r = float2(ign(id.xy), frac(ign(id.yx + 37) + .6180340 * (count.x & 63))); uint N = clamp(steps, 1, 6);
    for (uint s = 0; s < 2; s++) {
        Slice c = sliceOf(n, v, (s + r.x) * PI / 2); float2 stepUv = float2(c.w.x, -c.w.y) * size.zw; uint bits = 0;
        for (uint k = 0; k < N; k++) for (int e = -1; e <= 1; e += 2) {
            float f = (k + frac(r.y + s * .5 + k * .381966 + (e > 0 ? .5 : 0))) / N, o = f * f * px + 1.4; uint m = clamp(int(log2(o)) - 3, 0, 3); uint2 i = clamp((uv + stepUv * (o * e)) * size.xy, 0, size.xy - 1);
            float3 d = viewAt((i + .5) * size.zw, t.Load(int3(i >> m, m)).x) - p; if (dot(d, d) * far * far < 1) bits |= coverOf(c, d, e, thick, frac(r.x * 7 + r.y + k * .618034));
        }
        seen += c.ln * c.all * (1 - countbits(bits) / 32.0); sum += c.ln * c.all;
    }
    W2[dst][id.xy] = lerp(max(seen / max(sum, 1e-4), .03), 1, saturate((z - 700) / 200));
}
