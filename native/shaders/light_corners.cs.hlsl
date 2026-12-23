// Corners: how much of the sky above a surface is covered by what is near (J. Jimenez et al. 2016, GTAO: the arc between two horizons, solved exactly). 2 directions x 2 sides x 3 steps = 12 reads.
#include "frame.hlsli"
cbuffer K : register(b0) { uint metres, normal, dst, steps; };
float3 at(float2 uv, float z) { return float3((uv.x * 2 - 1) * lens.y * lens.z, (1 - uv.y * 2) * lens.y, -1) * z; }
float acosQuick(float x) { float a = abs(x), r = (-.156583 * a + PI / 2) * sqrt(1 - a); return x >= 0 ? r : PI - r; }                    // S. Lagarde 2014
[RootSignature(ROOT)][numthreads(8, 8, 1)] void main(uint3 id : SV_DispatchThreadID) {
    if (any(id.xy >= uint2(size.xy))) return; Texture2D<float4> t = T2[metres]; float z = t[id.xy].x; if (z > 900) { W2[dst][id.xy] = 1; return; }
    float2 uv = (id.xy + .5) * size.zw; z *= .9992; float3 p = at(uv, z), v = normalize(-p); float4 g = T2[normal][id.xy]; float3 n = mul((float3x3)view, octDec(g.xy * 2 - 1)); if (uint(g.a * 3 + .5) == 1) n = normalize(n * sign(dot(n, v)) * .3 + v);   // a leaf stands at any angle: its own tilt would only make noise
    float reach = max(.7, z * .022), px = min(reach * size.y / (2 * lens.y * z), size.y * .22); if (px < 1.5) { W2[dst][id.xy] = 1; return; }
    float far = 1 / reach, seen = 0; float2 r = float2(ign(id.xy), frac(ign(id.yx + 37) + .6180340 * (count.x & 63)));
    for (uint s = 0; s < 2; s++) {
        float phi = (s + r.x) * PI / 2; float2 w; sincos(phi, w.y, w.x); float3 dir = float3(w, 0), ort = dir - dot(dir, v) * v, axis = normalize(cross(ort, v)), pn = n - axis * dot(n, axis); float ln = length(pn), cn = saturate(dot(pn, v) / max(ln, 1e-5)), a = sign(dot(ort, pn)) * acosQuick(cn), sn = sin(a);
        float2 low = float2(cos(a + PI / 2), cos(a - PI / 2)), h = low; float2 stepUv = float2(w.x, -w.y) * size.zw;
        for (uint k = 0; k < 3; k++) {
            float f = (k + frac(r.y + s * .5 + k * .381966)) / 3; float o = f * f * px + 1.4; uint m = clamp(int(log2(o)) - 3, 0, 3); float2 q = uv + stepUv * o, e = uv - stepUv * o; uint2 iq = clamp(q * size.xy, 0, size.xy - 1), ie = clamp(e * size.xy, 0, size.xy - 1);
            float3 dq = at((iq + .5) * size.zw, t.Load(int3(iq >> m, m)).x) - p, de = at((ie + .5) * size.zw, t.Load(int3(ie >> m, m)).x) - p; float lq = length(dq), le = length(de);
            float wq = saturate(2 - 2 * lq * far), we = saturate(2 - 2 * le * far); h.x = max(h.x, lerp(low.x, dot(dq, v) / lq, wq)); h.y = max(h.y, lerp(low.y, dot(de, v) / le, we));
        }
        float h0 = -acosQuick(h.y), h1 = acosQuick(h.x); seen += ln * ((cn + 2 * h0 * sn - cos(2 * h0 - a)) + (cn + 2 * h1 * sn - cos(2 * h1 - a))) * .25;
    }
    seen = saturate(seen / 2); W2[dst][id.xy] = lerp(max(seen, .03), 1, saturate((z - 700) / 200));
}
