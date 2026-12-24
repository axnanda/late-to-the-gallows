// What arrives of the sun (or the moon) at every pixel: soft edges by the true size of the sun, then a short march through the depth picture for what the maps are too coarse for.
#include "frame.hlsli"
cbuffer K : register(b0) { uint depth, normal, dst, best /* Ultra: more reads for the edge */; float4 range /* metres of depth in each map */; };
static const float GOLD = 2.39996323;
float2 disc(uint i, float n, float turn) { float r = sqrt((i + .5) / n), t = i * GOLD + turn, s, c; sincos(t, s, c); return float2(c, s) * r; }
// one map read plainly, six times: what is coarser than the width of the sun, and the other side of the belt where one map goes over into the next
float plain(uint c, float3 w, float3 n, float side, float face, bool leaf, float turn) {
    float t = sunTexel[c], wide = 2 * sunRange[c]; float3 p = mul(sunMat[c], float4(w + n * side * t * 1.2, 1)).xyz; if (any(abs(p.xy - .5) > .499)) return 1; p.z += (leaf ? 1.5 : .5) * t / range[c] + 1.0 / 65535; float2 tilt = leaf ? 0 : -side * float2(dot(n, sunMat[c][0].xyz), dot(n, sunMat[c][1].xyz)) * (wide * wide / (face * range[c]));
    float r = 1.3 * t / wide, lit = 0; for (uint k = 0; k < 6; k++) { float2 o = disc(k, 6, turn) * r; lit += TA[tabB.x].SampleCmpLevelZero(sShadow, float3(p.xy + o, c), p.z + dot(o, tilt)); } return lit / 6; }
[RootSignature(ROOT)][numthreads(8, 8, 1)] void main(uint3 id : SV_DispatchThreadID) {
    if (any(id.xy >= uint2(size.xy))) return; float d = T2[depth][id.xy].x; if (d <= 0) { W2[dst][id.xy] = 1; return; }
    float4 g = T2[normal][id.xy]; float3 n = octDec(g.xy * 2 - 1), L = sun.xyz; float nl = dot(n, L); bool leaf = uint(g.a * 3 + .5) == 1; if ((nl <= 0 && !leaf && uint(g.a * 3 + .5) != 2) || L.y < -.06) { W2[dst][id.xy] = 0; return; }
    float3 w = worldAt((id.xy + .5) * size.zw, d); float vz = viewZ(d), noise = ign(id.xy), turn = noise * 2 * PI; Texture2DArray<float4> maps = TA[tabB.x];
    uint c = 0; float3 p = 0; float belt = 0; for (; c < 4; c++) { p = mul(sunMat[c], float4(w, 1)).xyz; float2 e = abs(p.xy * 2 - 1); float far_ = max(e.x, e.y); if (far_ < .985) { float from = c < 2 ? .74 : .88; belt = c < 3 ? smoothstep(from, .98, far_) : 0; break; } }   // one map goes over into the next in a belt, both are read there: a hard change ran before him over the ground while he walked
    float lit = 1;
    if (c < 4) {
        float t = sunTexel[c], wide = 2 * sunRange[c], side = nl < 0 ? -1 : 1, face = max(abs(nl), .12); p = mul(sunMat[c], float4(w + n * side * t * 1.2, 1)).xyz; p.z += (leaf ? 1.5 : .5) * t / range[c] + 1.0 / 65535;
        float2 tilt = leaf ? 0 : -side * float2(dot(n, sunMat[c][0].xyz), dot(n, sunMat[c][1].xyz)) * (wide * wide / (face * range[c]));                                  // the surface itself runs on under the blur: compare along its plane, or every slope would shade itself
        if (c < 2 + best) {   // a map of Ultra is so fine that the third one shows the width of the sun too
            uint seek = best ? 9 : 6, reads = best ? 18 : 12;
            float reach = .2 / wide, sum = 0, m = 0; for (uint i = 0; i < seek; i++) { float2 o = disc(i, seek, turn) * reach; float z = maps.SampleLevel(sPoint, float3(p.xy + o, c), 0).x, at = p.z + dot(o, tilt); if (z > at) { sum += z - at; m++; } }
            if (m > 0) { float r = min(max(sum / m * range[c] * sun.w, 1.2 * t) / wide, reach); lit = 0; for (uint k = 0; k < reads; k++) { float2 o = disc(k, reads, turn) * r; lit += maps.SampleCmpLevelZero(sShadow, float3(p.xy + o, c), p.z + dot(o, tilt)); } lit /= reads; }
        } else lit = plain(c, w, n, side, face, leaf, turn);
        [branch] if (belt > .01) lit = lerp(lit, plain(c + 1, w, n, side, face, leaf, turn), belt);
    }
    if (lit > 0 && vz < 60) {                                                                              // contact: 10 steps towards the sun on the screen
        float reach = .06 + vz * .012, tol = vz * (.001 + 1.5 * lens.y * size.w / max(dot(n, normalize(eye.xyz - w)), .04)); float3 a = w + n * (.002 + vz * .0008); float4 h0 = mul(viewProj, float4(a, 1)), h1 = mul(viewProj, float4(a + L * reach, 1)); if (h1.w > lens.x) {
            float3 s0 = float3(toUv(h0), h0.z / h0.w), s1 = float3(toUv(h1), h1.z / h1.w); float hit = 0; for (uint i = 0; i < 10; i++) { float3 s = lerp(s0, s1, (i + noise) / 10); if (any(s.xy < 0) || any(s.xy >= 1)) break; float z = T2[depth][uint2(s.xy * size.xy)].x; float zs = viewZ(z), zr = viewZ(s.z); if (zs < zr - tol && zs > zr - tol - (.03 + reach * .6)) { hit = 1; break; } }
            lit *= 1 - hit * saturate((60 - vz) / 15) * .85; }
    }
    W2[dst][id.xy] = lit;
}
