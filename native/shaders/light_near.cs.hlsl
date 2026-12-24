// Light that things near by send each other: the red wall on the grass beside it, sunlit litter on the trunk above. Half size, 2 directions x 2 sides x 4 steps: 16 reads each of depth, light and normal (the last two from quarter pictures). Same half circle of 32 bits as the corners.
// Result: the mean brightness (nits, exposed) that arrives from what is near, already with its share of the half ball: add  albedo x this.
#include "corners.hlsli"
cbuffer K : register(b0) { uint metres, normal, last, lastN, dst; float2 n; uint steps /* 4, Ultra 7 */; };
[RootSignature(ROOT)][numthreads(8, 8, 1)] void main(uint3 id : SV_DispatchThreadID) {
    if (any(id.xy >= uint2(n))) return; uint2 at = min(id.xy * 2 + uint2(count.x & 1, count.x >> 1 & 1), uint2(size.xy) - 1); Texture2D<float4> t = T2[metres]; float z = t[at].x; if (z > 250) { W2[dst][id.xy] = 0; return; }
    float2 uv = (at + .5) * size.zw; z *= .9992; float3 p = viewAt(uv, z), v = normalize(-p); float4 g = T2[normal][at]; float3 nw = octDec(g.xy * 2 - 1), nv = mul((float3x3)view, nw); if (uint(g.a * 3 + .5) == 1) nv = normalize(nv * sign(dot(nv, v)) * .3 + v);
    float reach = steps > 4 ? max(4.0, z * .08) : max(2.4, z * .05), px = min(reach * size.y / (2 * lens.y * z), size.y * (steps > 4 ? .4 : .3)); if (px < 3) { W2[dst][id.xy] = 0; return; }
    float thick = .2 + z * .012, far2 = 1 / (reach * reach), sum = 0; float2 r = float2(ign(id.xy + 11), frac(ign(id.yx + 71) + .6180340 * (count.x & 63))); float3 L = 0;
    for (uint s = 0; s < 2; s++) {
        Slice c = sliceOf(nv, v, (s + r.x) * PI / 2); float2 stepUv = float2(c.w.x, -c.w.y) * size.zw; uint bits = 0; sum += c.ln * c.all;
        for (uint k = 0; k < min(steps, 8u); k++) for (int e = -1; e <= 1; e += 2) {
            float f = (k + frac(r.y + s * .5 + k * .381966 + (e > 0 ? .5 : 0))) / steps, o = f * f * px + 2; uint m = clamp(int(log2(o)) - 2, 1, 3); uint2 i = clamp((uv + stepUv * (o * e)) * size.xy, 0, size.xy - 1);
            float3 d = viewAt((i + .5) * size.zw, t.Load(int3(i >> m, m)).x) - p; float d2 = dot(d, d); if (d2 * far2 > 1) continue; uint b = coverOf(c, d, e, thick, frac(r.x * 7 + r.y + k * .618034)), fresh = b & ~bits; bits |= b; if (!fresh) continue;
            float4 q = T2[last].Load(int3(i >> 2, 0)); float3 nq = mul((float3x3)view, octDec(T2[lastN].Load(int3(i >> 2, 0)).xy * 2 - 1)); L += q.rgb * (c.ln * c.all * countbits(fresh) / 32.0 * saturate(.15 - 4 * dot(nq, d) * rsqrt(max(d2, 1e-6))) * saturate(2 - 2 * d2 * far2));   // only what turns its lit side this way
        }
    }
    W2[dst][id.xy] = float4(min(L / max(sum, 1e-3), 60), 1);
}
