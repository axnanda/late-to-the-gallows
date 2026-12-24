// Paint: what colour the sides of the near box model have (ambient.hlsli paintOf). One pixel in 64, another one in every picture, gives its base colour to the side of the cell of half a metre it lies in. It stays there while the player walks on, so walls behind him keep their colour in the light they send.
// Per texel: 4 reads, one atomic read, one write of 4 bytes. 90 thousand texels at 1800 lines.
#include "ambient.hlsli"
cbuffer K : register(b0) { uint color, normal, misc, depth, motion, to; };
[RootSignature(ROOT)][numthreads(8, 8, 1)] void main(uint3 id : SV_DispatchThreadID) {
    uint r = hash(id.x * 73856093 ^ id.y * 19349663 ^ count.x * 83492791); uint2 px = id.xy * 8 + uint2(r & 7, r >> 3 & 7); if (any(px >= uint2(size.xy))) return; float d = T2[depth][px].x; if (d <= 0 || trueDepth(d) != d) return;   // sky; the hands
    float2 uv = (px + .5) * size.zw; float3 p = worldAt(uv, d); if (any(abs(p - eye.xyz) > float3(31, 15, 31))) return; Surf s = unpackG(T2[color][px], T2[normal][px], T2[misc][px]); if (s.kind == 2) return; if (more.w > 0) { float2 still = toUv(mul(prevViewProj, float4(p, 1))) - uv + jitter.xy; if (any(abs(still - T2[motion][px].xy) > .0015)) return; }   // people and what drives by leave no colour
    float3 a = abs(s.n); uint k = a.x > a.y ? (a.x > a.z ? 0 : 2) : (a.y > a.z ? 1 : 2); if (s.kind == 1) { k = 1; s.n = float3(0, 1, 0); } uint face = k * 2 + (s.n[k] < 0); int3 c = int3(floor((p - s.n * .08) * 2)); uint at = paintPlace(c, face), tag = paintTag(c), old; WB[to].InterlockedAdd(at, 0, old);
    float3 now = fromLin(s.metal > .5 ? s.color * .7 : s.color); if (old && old >> 24 == tag) now = lerp(rgba8(old).rgb, now, .12); uint3 q = uint3(saturate(now) * 254 + h01(r)) + 1; q = min(q, 255); WB[to].Store(at, q.x | q.y << 8 | q.z << 16 | tag << 24);
}
